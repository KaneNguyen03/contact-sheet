import { parse } from "csv-parse/sync";
import { parseJsonLines } from "../../ingest/manifest.ts";
import type { GoldenQuery } from "./queries.ts";
import type { RagItem } from "./rag.ts";

/** How many items of a set are in each part. */
export interface SetCounts {
  readonly tune: number;
  readonly test: number;
  readonly all: number;
}

/** Fewest, median and most relevant photos per query in a set. */
export interface RelevanceSpread {
  readonly fewest: number;
  readonly median: number;
  readonly most: number;
}

/** Counts read back from the golden dataset files. */
export interface GoldenCounts {
  readonly photos: {
    readonly manifest: number;
    readonly heldOut: number;
    readonly searchable: number;
  };
  readonly sets: {
    readonly label: SetCounts;
    readonly labelSingle: SetCounts;
    readonly labelPair: SetCounts;
    readonly paraphrase: SetCounts;
    readonly image: SetCounts;
    readonly ragAnswerable: SetCounts;
    readonly ragUnanswerable: SetCounts;
    readonly ragInjection: SetCounts;
  };
  readonly readingSample: number;
  readonly relevance: {
    readonly labelSingle: RelevanceSpread;
    readonly labelPair: RelevanceSpread;
    readonly image: RelevanceSpread;
  };
  readonly imageGrades: readonly number[];
  readonly paraphraseOverlap: Readonly<Record<string, number>>;
}

function spread(queries: readonly GoldenQuery[]): RelevanceSpread {
  const sizes = queries
    .map((query) => Object.keys(query.relevant).length)
    .sort((a, b) => a - b);
  return {
    fewest: sizes[0] ?? 0,
    median: sizes[Math.floor(sizes.length / 2)] ?? 0,
    most: sizes.at(-1) ?? 0,
  };
}

function setCounts(items: readonly { split: string }[]): SetCounts {
  const tune = items.filter((item) => item.split === "tune").length;
  return { tune, test: items.length - tune, all: items.length };
}

/** Counts every set and part from the file contents alone. */
export function countsFromFiles(
  files: Readonly<Record<string, string>>,
): GoldenCounts {
  const queries = (name: string) =>
    parseJsonLines<GoldenQuery>(files[name] ?? "");
  const labels = queries("label-queries.jsonl");
  const rag = parseJsonLines<RagItem>(files["rag.jsonl"] ?? "");
  const heldOut = (files["held-out-photos.txt"] ?? "")
    .split("\n")
    .filter(Boolean).length;
  const images = queries("image-queries.jsonl");
  const record = JSON.parse(files["build.json"] || "{}") as {
    manifestRows?: number;
    paraphraseOverlap?: Record<string, number>;
  };
  const manifest = record.manifestRows ?? 0;
  const imageGrades = [1, 2, 3].map(
    (grade) =>
      images.flatMap((query) =>
        Object.values(query.relevant).filter((value) => value === grade),
      ).length,
  );
  const singles = labels.filter((q) => q.labels?.length === 1);
  const pairs = labels.filter((q) => q.labels?.length === 2);
  const readingRows = parse(files["paraphrase-reading-sample.csv"] ?? "", {
    columns: true,
  }) as unknown[];
  return {
    photos: { manifest, heldOut, searchable: manifest - heldOut },
    sets: {
      label: setCounts(labels),
      labelSingle: setCounts(singles),
      labelPair: setCounts(pairs),
      paraphrase: setCounts(queries("paraphrase-queries.jsonl")),
      image: setCounts(images),
      ragAnswerable: setCounts(
        rag.filter((item) => item.kind === "answerable"),
      ),
      ragUnanswerable: setCounts(
        rag.filter((item) => item.kind === "unanswerable"),
      ),
      ragInjection: setCounts(rag.filter((item) => item.kind === "injection")),
    },
    readingSample: readingRows.length,
    relevance: {
      labelSingle: spread(singles),
      labelPair: spread(pairs),
      image: spread(images),
    },
    imageGrades,
    paraphraseOverlap: record.paraphraseOverlap ?? {},
  };
}

const number = new Intl.NumberFormat("en-US");

/** The count tables of docs/evals/golden.md, header row first, as cell text. */
export function countsTables(counts: GoldenCounts): string[][][] {
  const row = (name: string, set: SetCounts) =>
    [name, set.tune, set.test, set.all].map((cell) =>
      typeof cell === "number" ? number.format(cell) : cell,
    );
  const { sets, photos, relevance } = counts;
  const format = (cells: readonly (string | number)[]) =>
    cells.map((cell) =>
      typeof cell === "number" ? number.format(cell) : cell,
    );
  const spreadRow = (name: string, { fewest, median, most }: RelevanceSpread) =>
    format([name, fewest, median, most]);
  return [
    [
      ["Set", "Tune", "Test", "All"],
      row("Label queries", sets.label),
      row("Label queries: one label", sets.labelSingle),
      row("Label queries: two labels", sets.labelPair),
      row("Paraphrased known-item queries", sets.paraphrase),
      row("Image queries", sets.image),
      row("RAG: answerable", sets.ragAnswerable),
      row("RAG: unanswerable", sets.ragUnanswerable),
      row("RAG: prompt injection", sets.ragInjection),
    ],
    [
      ["Photos", "Count"],
      ["In the manifest", number.format(photos.manifest)],
      ["Held out as image queries", number.format(photos.heldOut)],
      ["Searchable", number.format(photos.searchable)],
      [
        "Paraphrases in the reading sample",
        number.format(counts.readingSample),
      ],
    ],
    [
      ["Relevant photos per query", "Fewest", "Median", "Most"],
      spreadRow("Label queries: one label", relevance.labelSingle),
      spreadRow("Label queries: two labels", relevance.labelPair),
      spreadRow("Image queries", relevance.image),
    ],
    [
      ["Image query grade", "Labels shared", "Relevant photos, all queries"],
      ...counts.imageGrades.map((total, index) =>
        format([index + 1, index === 2 ? "4 or more" : index + 2, total]),
      ),
    ],
    [
      ["Content-word overlap with source", "Paraphrases"],
      ...Object.entries(counts.paraphraseOverlap).map(([share, total]) =>
        format([share, total]),
      ),
    ],
  ];
}

/** The count tables as Markdown, for the builder to print. */
export function countsMarkdown(counts: GoldenCounts): string {
  return countsTables(counts)
    .map((table) =>
      table
        .map((cells, index) => {
          const line = `| ${cells.join(" | ")} |`;
          return index === 0
            ? `${line}\n|${cells.map(() => " --- ").join("|")}|`
            : line;
        })
        .join("\n"),
    )
    .join("\n\n");
}
