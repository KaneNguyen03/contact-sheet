import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import { searchTable, searchWords } from "../../worker/keyword.ts";
import {
  evalSeed,
  loadGolden,
  runMethod,
  scorePart,
  type Golden,
} from "./harness.ts";
import { cutoff, type MetricName } from "./metrics.ts";
import type { SearchMethod } from "./method.ts";

interface Variant {
  readonly name: string;
  readonly tokenize: string;
  readonly join: "any" | "every" | "every first";
  readonly common: "left out" | "searched";
  readonly titleWeight: number;
}

const porter = "porter unicode61 remove_diacritics 2";
const plain = "unicode61 remove_diacritics 2";

const variants: readonly Variant[] = [
  ...[0, 0.1, 0.25, 0.5, 0.75, 1, 2, 4, 8].map((titleWeight) => ({
    name: `any word, title ${titleWeight}`,
    tokenize: porter,
    join: "any" as const,
    common: "left out" as const,
    titleWeight,
  })),
  {
    name: "every word, title 1",
    tokenize: porter,
    join: "every",
    common: "left out",
    titleWeight: 1,
  },
  ...[0.25, 0.5, 4].map((titleWeight) => ({
    name: `every word first, title ${titleWeight}`,
    tokenize: porter,
    join: "every first" as const,
    common: "left out" as const,
    titleWeight,
  })),
  {
    name: "any word, common words searched, title 1",
    tokenize: porter,
    join: "any",
    common: "searched",
    titleWeight: 1,
  },
  {
    name: "any word, no stemming, title 1",
    tokenize: plain,
    join: "any",
    common: "left out",
    titleWeight: 1,
  },
];

function variantMethod(golden: Golden, variant: Variant): SearchMethod {
  const db = new DatabaseSync(":memory:");
  db.exec(searchTable.replace(porter, variant.tokenize));
  db.exec("CREATE TABLE images (position INTEGER PRIMARY KEY, id TEXT)");
  golden.corpus.forEach((photo, index) => {
    db.prepare("INSERT INTO images VALUES (?, ?)").run(
      index + 1,
      photo.imageId,
    );
    db.prepare(
      "INSERT INTO search_fts (rowid, title, caption, comments) VALUES (?, ?, ?, '')",
    ).run(index + 1, photo.title, photo.caption);
  });
  const score = `round(bm25(search_fts, ${variant.titleWeight}, 1, 1), 6), i.id`;
  const first =
    variant.join === "every first" ? "search_fts.rowid IN every DESC, " : "";
  const ranked = db.prepare(
    `WITH every AS (SELECT rowid FROM search_fts WHERE search_fts MATCH ?2)
     SELECT i.id FROM search_fts JOIN images i ON i.position = search_fts.rowid
     WHERE search_fts MATCH ?1 ORDER BY ${first}${score} LIMIT ${cutoff}`,
  );
  return {
    name: variant.name,
    inputs: ["text"],
    search: ({ text = "" }) => {
      const found = searchWords(text);
      const words =
        variant.common === "searched"
          ? [...found.words, ...found.ignored]
          : found.words;
      if (words.length === 0) return [];
      const quoted = words.map((word) => `"${word}"`);
      const every = quoted.join(" AND ");
      return ranked
        .all(variant.join === "every" ? every : quoted.join(" OR "), every)
        .map((row) => ({ imageId: String(row.id) }));
    },
  };
}

const repository = resolve(import.meta.dirname, "../..");
const all = await loadGolden(repository);
const golden: Golden = {
  ...all,
  queries: all.queries.filter(
    (query) => query.split === "tune" && query.text !== undefined,
  ),
};
const points = (
  metrics: Readonly<Record<MetricName, { mean: number }>> | undefined,
  name: MetricName,
) => (metrics ? (metrics[name].mean * 100).toFixed(2) : "");

console.log(
  `Tuning part only: ${golden.queries.length} text queries.\n\n| Variant | Label nDCG@10 | Label Recall@10 | Paraphrase nDCG@10 | Paraphrase MRR@10 | Macro nDCG@10 |\n| --- | --- | --- | --- | --- | --- |`,
);
for (const variant of variants) {
  const method = variantMethod(golden, variant);
  const result = scorePart(
    method,
    await runMethod(method, golden, evalSeed),
    golden,
    "tune",
    { seed: evalSeed, bootstrap: { replicates: 100, confidence: 0.95 } },
  );
  const label = result.groups.label?.metrics;
  const paraphrase = result.groups.paraphrase?.metrics;
  console.log(
    `| ${variant.name} | ${points(label, "ndcg@10")} | ${points(label, "recall@10")} | ${points(paraphrase, "ndcg@10")} | ${points(paraphrase, "mrr@10")} | ${points(result.macro.metrics ?? undefined, "ndcg@10")} |`,
  );
}
