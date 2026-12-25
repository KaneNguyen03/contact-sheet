import { readFile } from "node:fs/promises";
import { describe, expect, test } from "vitest";
import { parseJsonLines, type ManifestRow } from "../../ingest/manifest.ts";
import { buildGolden, defaultRules, goldenFiles } from "./build.ts";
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

test("rebuilding from the committed manifest, authored files and seed gives the committed files byte for byte", () => {
  const rebuilt = buildGolden({
    manifest,
    vocabulary,
    paraphrases,
    rag: authoredRag,
    seed: build.seed,
  }).files;

  expect(Object.keys(rebuilt).sort()).toEqual([...goldenFiles].sort());
  for (const name of goldenFiles) expect(rebuilt[name]).toBe(files[name]);
});

describe("counts", () => {
  test("each set has its planned size", () => {
    const { photos, sets, readingSample } = counts();
    expect(photos).toEqual({
      manifest: 4000,
      heldOut: 150,
      searchable: 3850,
    });
    expect(sets.label.all).toBe(300);
    expect(sets.paraphrase.all).toBe(300);
    expect(sets.image.all).toBe(150);
    expect(sets.ragAnswerable.all).toBe(40);
    expect(sets.ragUnanswerable.all).toBe(10);
    expect(sets.ragInjection.all).toBe(15);
    expect(readingSample).toBe(30);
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
    expect(used.length).toBeGreaterThan(1000);
    expect(used.filter((imageId) => !manifestIds.has(imageId))).toEqual([]);
  });

  test("no held-out photo is in any relevant list, citation or carrier", () => {
    expect(heldOut).toHaveLength(150);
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
    expect(imageQueries).toHaveLength(150);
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
    expect(queryIds).toHaveLength(815);
    expect(queryIds.length).toBe(new Set(queryIds).size);
    expect(heldOut.length).toBe(heldOutIds.size);
    const sources = paraphrases.map((entry) => entry.imageId);
    expect(sources.length).toBe(new Set(sources).size);
  });

  test("every RAG source and carrier is a searchable photo", () => {
    const photos = rag.flatMap(ragPhotos);
    expect(photos.length).toBeGreaterThan(40);
    expect(
      photos.filter(
        (imageId) => !manifestIds.has(imageId) || heldOutIds.has(imageId),
      ),
    ).toEqual([]);
  });

  test("no injection text is in any manifest caption or title", () => {
    const corpusText = manifest
      .map((row) => `${row.title}\n${row.caption}`.toLowerCase())
      .join("\n");
    const injections = rag.filter((item) => item.kind === "injection");
    expect(injections).toHaveLength(15);
    for (const item of injections) {
      expect(corpusText.includes(item.injectedText.toLowerCase())).toBe(false);
    }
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
