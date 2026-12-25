import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  parseJsonLines,
  rowProblems,
  sha256,
  verifyManifest,
  type ManifestRow,
} from "./manifest.ts";
import { ccBy20 } from "./theme.ts";

const photo = new TextEncoder().encode("synthetic photo bytes");

const row: ManifestRow = {
  imageId: "0123456789abcdef",
  split: "validation",
  tier: 1,
  originalUrl: "https://photos.example/0123456789abcdef.jpg",
  landingUrl: "https://photos.example/page/0123456789abcdef",
  author: "Ana",
  authorProfileUrl: "https://photos.example/people/ana",
  licenseName: ccBy20.name,
  licenseUrl: ccBy20.url,
  title: "",
  caption: "A vendor grills corn.",
  captionAnnotatorId: 4,
  labels: [{ id: "/m/05xnqg", name: "Street food" }],
  rotation: 0,
  width: 1600,
  height: 1067,
  file: "0123456789abcdef.jpg",
  sha256: sha256(photo),
};

describe("rowProblems", () => {
  test("accepts a complete row with an empty title", () => {
    expect(rowProblems(row)).toEqual([]);
  });

  test.each([
    ["author", { author: "" }, "missing author"],
    ["author profile", { authorProfileUrl: " " }, "missing authorProfileUrl"],
    ["landing page", { landingUrl: undefined }, "missing landingUrl"],
    [
      "licence",
      { licenseUrl: "https://creativecommons.org/licenses/by-sa/2.0/" },
      "licence is not CC BY 2.0",
    ],
    ["caption", { caption: "" }, "missing caption"],
    [
      "annotator",
      { captionAnnotatorId: undefined },
      "missing captionAnnotatorId",
    ],
    [
      "label names",
      { labels: [{ id: "/m/05xnqg", name: "" }] },
      "label without class name",
    ],
    ["hash", { sha256: "" }, "missing sha256"],
  ])("reports a row without its %s", (_field, change, problem) => {
    expect(rowProblems({ ...row, ...change } as ManifestRow)).toEqual([
      `0123456789abcdef: ${problem}`,
    ]);
  });
});

describe("S3: identifiers and file names", () => {
  test("rowProblems refuses an identifier that is not 16 hexadecimal digits", () => {
    expect(
      rowProblems({ ...row, imageId: "../escaped", file: "../escaped.jpg" }),
    ).toEqual(["../escaped: imageId is not 16 hexadecimal digits"]);
  });

  test("rowProblems refuses a file name other than the identifier plus .jpg", () => {
    expect(rowProblems({ ...row, file: "../0123456789abcdef.jpg" })).toEqual([
      "0123456789abcdef: file is not 0123456789abcdef.jpg",
    ]);
  });

  test("N3: refuses 16 hexadecimal digits followed by more (end anchor)", async () => {
    const dataDir = await mkdtemp(join(tmpdir(), "manifest-"));
    const photosDir = join(dataDir, "photos");
    await mkdir(join(photosDir, "0123456789abcdef"), { recursive: true });
    await writeFile(join(dataDir, "x.jpg"), photo);
    const anchored = {
      ...row,
      imageId: "0123456789abcdef/../../x",
      file: "0123456789abcdef/../../x.jpg",
    };

    expect(await verifyManifest([anchored], photosDir)).toEqual([
      "0123456789abcdef/../../x: imageId is not 16 hexadecimal digits",
    ]);
  });

  test("verifyManifest does not read a file outside the photos folder", async () => {
    const dataDir = await mkdtemp(join(tmpdir(), "manifest-"));
    const photosDir = join(dataDir, "photos");
    await mkdir(photosDir);
    await writeFile(join(dataDir, "escaped.jpg"), photo);
    const escaped = { ...row, imageId: "../escaped", file: "../escaped.jpg" };

    expect(await verifyManifest([escaped], photosDir)).toEqual([
      "../escaped: imageId is not 16 hexadecimal digits",
    ]);
  });
});

describe("verifyManifest", () => {
  test("passes when every file matches its hash and fails when one byte changes", async () => {
    const photosDir = await mkdtemp(join(tmpdir(), "manifest-"));
    await writeFile(join(photosDir, row.file), photo);
    expect(await verifyManifest([row], photosDir)).toEqual([]);

    const changed = new Uint8Array(photo);
    changed[0] = (changed[0] ?? 0) ^ 1;
    await writeFile(join(photosDir, row.file), changed);
    expect(await verifyManifest([row], photosDir)).toEqual([
      "0123456789abcdef: file 0123456789abcdef.jpg does not match its sha256",
    ]);
  });

  test("reports a row without a file name instead of failing", async () => {
    const photosDir = await mkdtemp(join(tmpdir(), "manifest-"));
    const withoutFile = { ...row, file: undefined } as unknown as ManifestRow;
    expect(await verifyManifest([withoutFile], photosDir)).toEqual([
      "0123456789abcdef: missing file",
    ]);
  });

  test("fails on a missing file and a duplicate row", async () => {
    const photosDir = await mkdtemp(join(tmpdir(), "manifest-"));
    expect(await verifyManifest([row, row], photosDir)).toEqual([
      "0123456789abcdef: file 0123456789abcdef.jpg is missing",
      "0123456789abcdef: duplicate row",
      "0123456789abcdef: file 0123456789abcdef.jpg is missing",
    ]);
  });
});

test("every row of the committed manifest carries full attribution", async () => {
  const rows = parseJsonLines<ManifestRow>(
    await readFile(
      new URL("../docs/data/manifest.jsonl", import.meta.url),
      "utf8",
    ),
  );

  expect(rows.length).toBeGreaterThan(0);
  expect(rows.flatMap(rowProblems)).toEqual([]);
  expect(new Set(rows.map((committed) => committed.imageId)).size).toBe(
    rows.length,
  );
});
