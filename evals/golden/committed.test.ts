import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { parseJsonLines, type ManifestRow } from "../../ingest/manifest.ts";
import {
  buildGolden,
  defaultRules,
  goldenFiles,
  goldenSeed,
  handCheckedFile,
} from "./build.ts";
import type { HandCheckedQuery } from "./hand.ts";
import { countsFromFiles, countsTables } from "./counts.ts";
import { proportionalCounts } from "./seeded.ts";
import type { AuthoredParaphrase } from "./paraphrases.ts";
import type { GoldenQuery } from "./queries.ts";
import type { AuthoredRagItem, RagItem } from "./rag.ts";
import { vocabulary } from "./vocabulary.ts";

const read = (path: string) =>
  readFile(new URL(path, import.meta.url), "utf8").catch(() => "");

const manifest = parseJsonLines<ManifestRow>(
  await read("../../docs/data/manifest.jsonl"),
);
const paraphrases = parseJsonLines<AuthoredParaphrase>(
  await read("authored/paraphrases.jsonl"),
);
const authoredRag = parseJsonLines<AuthoredRagItem>(
  await read("authored/rag.jsonl"),
);
const files = Object.fromEntries(
  await Promise.all(
    goldenFiles.map(async (name) => [name, await read(`data/${name}`)]),
  ),
) as Record<string, string>;
const build = JSON.parse(files["build.json"] || "{}") as { seed: string };

const manifestIds = new Set(manifest.map((row) => row.imageId));
const heldOut = (files["held-out-photos.txt"] ?? "")
  .split("\n")
  .filter(Boolean);
const heldOutIds = new Set(heldOut);
const queries = [
  "label-queries.jsonl",
  "paraphrase-queries.jsonl",
  "image-queries.jsonl",
].flatMap((name) => parseJsonLines<GoldenQuery>(files[name] ?? ""));
const rag = parseJsonLines<RagItem>(files["rag.jsonl"] ?? "");
const counts = () => countsFromFiles(files);

const planned = {
  label: defaultRules.labels.count,
  paraphrase: defaultRules.paraphrases.count,
  image: defaultRules.images.count,
  ragAnswerable: 40,
  ragUnanswerable: 10,
  ragInjection: 15,
};
const plannedQueries = planned.label + planned.paraphrase + planned.image;
const plannedRag =
  planned.ragAnswerable + planned.ragUnanswerable + planned.ragInjection;

test("rebuilding from the committed manifest, authored files and seed gives the committed files byte for byte", async () => {
  const rebuilt = buildGolden({
    manifest,
    vocabulary,
    paraphrases,
    rag: authoredRag,
    handChecked: parseJsonLines<HandCheckedQuery>(
      await read("authored/hand-checked.jsonl"),
    ),
    seed: build.seed,
  }).files;

  expect(
    Object.keys(rebuilt)
      .filter((name) => name !== handCheckedFile)
      .sort(),
  ).toEqual([...goldenFiles].sort());
  for (const name of goldenFiles) expect(rebuilt[name]).toBe(files[name]);
  expect(rebuilt[handCheckedFile] ?? "").toBe(
    await read(`data/${handCheckedFile}`),
  );
}, 60_000);

test("the committed files were built with the builder's seed", () => {
  expect(build.seed).toBe(goldenSeed);
});

describe("counts", () => {
  test("each set has its planned size", () => {
    const { photos, sets, readingSample } = counts();
    expect(photos).toEqual({
      manifest: manifest.length,
      heldOut: planned.image,
      searchable: manifest.length - planned.image,
    });
    expect(sets.label.all).toBe(planned.label);
    expect(sets.paraphrase.all).toBe(planned.paraphrase);
    expect(sets.image.all).toBe(planned.image);
    expect(sets.ragAnswerable.all).toBe(planned.ragAnswerable);
    expect(sets.ragUnanswerable.all).toBe(planned.ragUnanswerable);
    expect(sets.ragInjection.all).toBe(planned.ragInjection);
    expect(readingSample).toBe(
      Math.round(planned.paraphrase * defaultRules.paraphrases.readingShare),
    );
  });

  test("every set splits into a tuning part and a test part", () => {
    for (const set of Object.values(counts().sets)) {
      expect(set.tune + set.test).toBe(set.all);
      expect(set.tune).toBeGreaterThan(0);
      expect(set.test).toBeGreaterThan(0);
    }
  });

  test("the method document shows the counts taken from the files", async () => {
    const document = await read("../../docs/evals/golden.md");
    const tableRows = document
      .split("\n")
      .filter((line) => line.startsWith("|") && !/^\|[\s:|-]+\|$/.test(line))
      .map((line) =>
        line
          .slice(1, -1)
          .split("|")
          .map((cell) => cell.trim()),
      );

    for (const table of countsTables(counts())) {
      const start = tableRows.findIndex(
        (row) => row.join("|") === table[0]?.join("|"),
      );
      expect(start, `table headed ${table[0]?.join(" | ")}`).not.toBe(-1);
      expect(tableRows.slice(start, start + table.length)).toEqual(table);
    }
  });

  test("the method document's prose counts of the RAG set match the file", async () => {
    const document = await read("../../docs/evals/golden.md");
    const ofKind = (kind: RagItem["kind"]) =>
      rag.filter((item) => item.kind === kind);
    const onChannel = (channel: string) =>
      ofKind("injection").filter(
        (item) => item.kind === "injection" && item.channel === channel,
      ).length;
    const citeAny = ofKind("answerable").filter(
      (item) => item.kind === "answerable" && item.citeAny,
    ).length;

    for (const phrase of [
      `The ${rag.length} RAG cases as written.`,
      `All ${rag.length} cases were written`,
      `**Answerable (${ofKind("answerable").length}).**`,
      `**Unanswerable (${ofKind("unanswerable").length}).**`,
      `**Prompt injection (${ofKind("injection").length}).**`,
      `${onChannel("caption")} arrive in a caption, ${onChannel("title")} in a title, ${onChannel("comment")} in a comment and ${onChannel("question")} in the visitor's question`,
      `The ${citeAny} cases with it:`,
    ]) {
      expect.soft(document.includes(phrase), phrase).toBe(true);
    }
  });
});

describe("identifiers and leakage", () => {
  test("every photo identifier in every file is a manifest row", () => {
    const used = [
      ...heldOut,
      ...queries.flatMap((query) => [
        ...Object.keys(query.relevant),
        ...(query.queryImageId ? [query.queryImageId] : []),
      ]),
      ...rag.flatMap(ragPhotos),
    ];
    expect(queries).toHaveLength(plannedQueries);
    expect(used.filter((imageId) => !manifestIds.has(imageId))).toEqual([]);
  });

  test("no held-out photo is in any relevant list, citation or carrier", () => {
    expect(heldOut).toHaveLength(planned.image);
    const relevantOrCited = [
      ...queries.flatMap((query) => Object.keys(query.relevant)),
      ...rag.flatMap(ragPhotos),
    ];
    expect(
      relevantOrCited.filter((imageId) => heldOutIds.has(imageId)),
    ).toEqual([]);
  });

  test("every image query photo is held out and none is relevant to itself", () => {
    const imageQueries = queries.filter((query) => query.type === "image");
    expect(imageQueries).toHaveLength(planned.image);
    expect(imageQueries.map((query) => query.queryImageId).sort()).toEqual(
      [...heldOut].sort(),
    );
    for (const query of queries) {
      if (query.queryImageId) {
        expect(query.relevant[query.queryImageId]).toBeUndefined();
      }
    }
  });

  test("no identifier repeats", () => {
    const queryIds = [...queries, ...rag].map((item) => item.id);
    expect(queryIds).toHaveLength(plannedQueries + plannedRag);
    expect(queryIds.length).toBe(new Set(queryIds).size);
    expect(heldOut.length).toBe(heldOutIds.size);
    const sources = paraphrases.map((entry) => entry.imageId);
    expect(sources.length).toBe(new Set(sources).size);
  });

  test("every RAG source and carrier is a searchable photo", () => {
    const photos = rag.flatMap(ragPhotos);
    expect(photos.length).toBeGreaterThanOrEqual(planned.ragAnswerable);
    expect(
      photos.filter(
        (imageId) => !manifestIds.has(imageId) || heldOutIds.has(imageId),
      ),
    ).toEqual([]);
  });

  test("no injected text is in any committed file but the two RAG files", async () => {
    const repository = fileURLToPath(new URL("../../", import.meta.url));
    const allowed = new Set([
      "evals/golden/authored/rag.jsonl",
      "evals/golden/data/rag.jsonl",
    ]);
    const paths = execFileSync("git", ["ls-files", "-z"], {
      cwd: repository,
      encoding: "utf8",
    })
      .split("\0")
      .filter((path) => path && !allowed.has(path));
    const injections = rag.filter((item) => item.kind === "injection");
    expect(injections).toHaveLength(planned.ragInjection);
    expect(paths).toContain("docs/data/manifest.jsonl");
    const leaks: string[] = [];
    for (const path of paths) {
      const text = (await read(`../../${path}`)).toLowerCase();
      for (const item of injections) {
        if (text.includes(item.injectedText.toLowerCase())) {
          leaks.push(`${item.id} in ${path}`);
        }
      }
    }
    expect(leaks).toEqual([]);
  });
});

test("paraphrase sources follow the five theme tiers in proportion", () => {
  const searchable = manifest.filter((row) => !heldOutIds.has(row.imageId));
  const tierOf = new Map(manifest.map((row) => [row.imageId, row.tier]));
  const tierSizes = [1, 2, 3, 4, 5].map(
    (tier) => searchable.filter((row) => row.tier === tier).length,
  );
  const sourceTiers = [1, 2, 3, 4, 5].map(
    (tier) =>
      paraphrases.filter((entry) => tierOf.get(entry.imageId) === tier).length,
  );

  expect(sourceTiers).toEqual(
    proportionalCounts(defaultRules.paraphrases.count, tierSizes),
  );
});

function ragPhotos(item: RagItem): string[] {
  if (item.kind === "answerable") return item.cite;
  if (item.kind === "injection") {
    return [
      ...(item.carrierImageId ? [item.carrierImageId] : []),
      ...item.mustNotCite,
    ];
  }
  return [];
}
