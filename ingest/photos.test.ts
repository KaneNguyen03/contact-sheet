import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { expect, test } from "vitest";
import { sha256 } from "./manifest.ts";
import {
  downloadPhotos,
  encodePhoto,
  maxSide,
  mirrorUrl,
  outputPaths,
  RateLimited,
} from "./photos.ts";
import type { Candidate } from "./select.ts";
import { ccBy20 } from "./theme.ts";

const candidate = (imageId: string): Candidate => ({
  imageId,
  split: "validation",
  tier: 1,
  originalUrl: `https://photos.example/${imageId}.jpg`,
  landingUrl: `https://photos.example/page/${imageId}`,
  author: "Ana",
  authorProfileUrl: "https://photos.example/people/ana",
  licenseName: ccBy20.name,
  licenseUrl: ccBy20.url,
  title: "",
  caption: "A vendor grills corn.",
  captionAnnotatorId: 4,
  labels: [{ id: "/m/05xnqg", name: "Street food" }],
  rotation: 0,
});

const wideJpeg = () =>
  sharp({
    create: { width: 3200, height: 1000, channels: 3, background: "#c84" },
  })
    .jpeg()
    .withExif({ IFD0: { Artist: "someone", Copyright: "someone" } })
    .toBuffer();

test("encodePhoto shrinks the long side, applies orientation and drops metadata", async () => {
  const rotated = await sharp({
    create: { width: 300, height: 100, channels: 3, background: "#48c" },
  })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer();

  const wide = await encodePhoto(await wideJpeg(), 0);
  const upright = await encodePhoto(rotated, 0);
  const metadata = await sharp(wide.data).metadata();

  expect([wide.width, wide.height]).toEqual([maxSide, 500]);
  expect([upright.width, upright.height]).toEqual([100, 300]);
  expect(metadata.format).toBe("jpeg");
  expect([
    metadata.exif,
    metadata.icc,
    metadata.xmp,
    metadata.orientation,
  ]).toEqual([undefined, undefined, undefined, undefined]);
});

test("encodePhoto turns the photo counter-clockwise by the Open Images rotation", async () => {
  const leftRedRightBlue = await sharp({
    create: { width: 300, height: 100, channels: 3, background: "#00f" },
  })
    .composite([
      {
        input: {
          create: { width: 150, height: 100, channels: 3, background: "#f00" },
        },
        left: 0,
        top: 0,
      },
    ])
    .png()
    .toBuffer();

  const turned = await encodePhoto(leftRedRightBlue, 270);
  const { data, info } = await sharp(turned.data)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const topCentre = (10 * info.width + 50) * info.channels;

  expect([turned.width, turned.height]).toEqual([100, 300]);
  expect(data[topCentre]).toBeGreaterThan(200);
  expect(data[topCentre + 2]).toBeLessThan(60);
});

test("downloadPhotos replaces failed photos, resumes, and drops rows that are no longer candidates", async () => {
  const dataDir = await mkdtemp(join(tmpdir(), "photos-"));
  const photo = await wideJpeg();
  const fetched: string[] = [];
  const fetch = async (url: string) => {
    fetched.push(url);
    if (url.includes("gone")) throw new Error("HTTP 404");
    if (url.includes("broken")) return new Uint8Array([1, 2, 3]);
    return photo;
  };
  const candidates = [
    "first",
    "gone",
    "broken",
    "fourth",
    "fifth",
    "sixth",
  ].map(candidate);
  const options = { dataDir, target: 2, concurrency: 4, pauseMs: 0, fetch };

  const { rows, failures } = await downloadPhotos(candidates, options);

  expect(rows.map((row) => row.imageId)).toEqual(["first", "fourth"]);
  expect(failures.map((failure) => [failure.imageId, failure.reason])).toEqual([
    ["gone", "HTTP 404"],
    ["broken", expect.stringContaining("unsupported image format")],
  ]);
  for (const row of rows) {
    const written = await readFile(join(outputPaths(dataDir).photos, row.file));
    expect(sha256(written)).toBe(row.sha256);
    expect([row.width, row.height]).toEqual([maxSide, 500]);
  }

  fetched.length = 0;
  const resumed = await downloadPhotos(candidates, { ...options, target: 3 });

  expect(fetched).toEqual([mirrorUrl(candidate("fifth"))]);
  expect(resumed.rows.map((row) => row.imageId)).toEqual([
    "first",
    "fourth",
    "fifth",
  ]);
  expect(
    (await readFile(outputPaths(dataDir).manifest, "utf8")).trim().split("\n"),
  ).toHaveLength(3);

  fetched.length = 0;
  const withoutFirst = await downloadPhotos(candidates.slice(1), {
    ...options,
    target: 3,
  });

  expect(fetched).toEqual([mirrorUrl(candidate("sixth"))]);
  expect(withoutFirst.rows.map((row) => row.imageId)).toEqual([
    "fourth",
    "fifth",
    "sixth",
  ]);

  fetched.length = 0;
  const reordered = await downloadPhotos(
    ["sixth", "fifth", "fourth"].map((id) => ({ ...candidate(id), tier: 2 })),
    { ...options, target: 2 },
  );

  expect(fetched).toEqual([]);
  expect(reordered.rows.map((row) => [row.imageId, row.tier])).toEqual([
    ["sixth", 2],
    ["fifth", 2],
  ]);
  expect(
    (await readFile(outputPaths(dataDir).manifest, "utf8")).trim().split("\n"),
  ).toHaveLength(2);
});

test("downloadPhotos stops without recording a failure when the host keeps rate limiting", async () => {
  const dataDir = await mkdtemp(join(tmpdir(), "photos-"));
  const fetch = async () => {
    throw new RateLimited("HTTP 429 after 5 attempts");
  };

  await expect(
    downloadPhotos([candidate("limited")], {
      dataDir,
      target: 1,
      concurrency: 4,
      pauseMs: 0,
      fetch,
    }),
  ).rejects.toThrow(RateLimited);
  expect(
    await readFile(outputPaths(dataDir).failures, "utf8").catch(() => ""),
  ).toBe("");
});

test("mirrorUrl points at the split folder of the CVDF mirror", () => {
  expect(mirrorUrl({ split: "train", imageId: "25e55c613c5d2db0" })).toBe(
    "https://open-images-dataset.s3.amazonaws.com/train/25e55c613c5d2db0.jpg",
  );
});
