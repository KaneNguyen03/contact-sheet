import { sha256, type ManifestRow } from "../../ingest/manifest.ts";
import {
  handCheckedProblems,
  handCheckedWithSplit,
  type HandCheckedQuery,
} from "./hand.ts";
import { chooseHoldOut, imageQueries, type ImageRules } from "./images.ts";
import {
  labelQueries,
  labelText,
  queryLabels,
  type LabelRules,
  type UnsplitQuery,
} from "./labels.ts";
import {
  paraphraseProblems,
  paraphraseQueries,
  paraphraseSources,
  readingSampleCsv,
  roundedOverlap,
  type AuthoredParaphrase,
  type ParaphraseRules,
} from "./paraphrases.ts";
import { byId, type GoldenQuery } from "./queries.ts";
import { ragDataset, ragProblems, type AuthoredRagItem } from "./rag.ts";
import { splitOf } from "./seeded.ts";

/** Every rule the builder applies, in one place so build.json can record it. */
export interface GoldenRules {
  readonly labels: LabelRules;
  readonly images: ImageRules;
  readonly paraphrases: ParaphraseRules;
  readonly tuneShare: number;
}

/** The seed every committed file was built with. */
export const goldenSeed = "contact-sheet-golden";

/** The rules of the committed golden dataset; docs/evals/golden.md explains each. */
export const defaultRules: GoldenRules = {
  labels: {
    minRelevant: 10,
    maxShare: 0.1,
    collisionShare: 0.4,
    pairNarrowing: 0.5,
    maxPairsPerLabel: 12,
    count: 300,
  },
  images: { count: 150, minQueryLabels: 3, minShared: 2, minRelevant: 5 },
  paraphrases: {
    count: 300,
    minDescriptiveWords: 6,
    maxOverlap: 0.5,
    maxWords: 8,
    maxCharacters: 60,
    minContentWords: 2,
    readingShare: 0.1,
  },
  tuneShare: 0.4,
};

/** The files the builder writes, by name. */
export const goldenFiles = [
  "build.json",
  "held-out-photos.txt",
  "image-queries.jsonl",
  "label-queries.jsonl",
  "paraphrase-queries.jsonl",
  "paraphrase-reading-sample.csv",
  "rag.jsonl",
] as const;

/** The file the builder writes only when the owner's hand-checked file exists. */
export const handCheckedFile = "hand-checked-queries.jsonl";

/** Every file a build writes: the golden files, and the hand-checked queries when there are any. */
export type GoldenBuildFiles = Record<(typeof goldenFiles)[number], string> &
  Partial<Record<typeof handCheckedFile, string>>;

/** What the builder reads. */
export interface GoldenInputs {
  readonly manifest: readonly ManifestRow[];
  readonly vocabulary: readonly string[];
  readonly paraphrases: readonly AuthoredParaphrase[];
  readonly rag: readonly AuthoredRagItem[];
  readonly handChecked?: readonly HandCheckedQuery[];
  readonly seed: string;
}

/** Thrown when the inputs break a rule; lists every broken rule. */
export class GoldenProblems extends Error {
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(`${problems.length} problems:\n${problems.join("\n")}`);
    this.problems = problems;
  }
}

/** The held-out photo identifiers and the searchable photos left. */
export function holdOut(
  inputs: Pick<GoldenInputs, "manifest" | "vocabulary" | "seed">,
  rules: GoldenRules = defaultRules,
): { heldOut: string[]; corpus: ManifestRow[] } {
  const heldOut = chooseHoldOut(
    inputs.manifest,
    inputs.vocabulary,
    rules,
    inputs.seed,
  );
  const held = new Set(heldOut);
  return {
    heldOut,
    corpus: inputs.manifest.filter((row) => !held.has(row.imageId)),
  };
}

function leakageProblems(
  queries: readonly UnsplitQuery[],
  heldOut: ReadonlySet<string>,
  corpus: ReadonlySet<string>,
): string[] {
  return queries.flatMap((query) => [
    ...Object.keys(query.relevant).flatMap((imageId) =>
      heldOut.has(imageId)
        ? [`${query.id}: relevant photo ${imageId} is held out`]
        : corpus.has(imageId)
          ? []
          : [`${query.id}: relevant photo ${imageId} is not searchable`],
    ),
    ...(query.queryImageId && query.relevant[query.queryImageId]
      ? [`${query.id}: its query photo is also relevant`]
      : []),
  ]);
}

const jsonLines = (items: readonly unknown[]) =>
  items.map((item) => `${JSON.stringify(item)}\n`).join("");

/**
 * Builds every golden dataset file from the manifest, the written
 * paraphrases and RAG cases, and the seed. Pure: the same inputs give the
 * same bytes.
 */
export function buildGolden(
  inputs: GoldenInputs,
  rules: GoldenRules = defaultRules,
): { files: GoldenBuildFiles } {
  const { manifest, vocabulary, seed } = inputs;
  const { heldOut, corpus } = holdOut(inputs, rules);
  const held = new Set(heldOut);
  const corpusIds = new Set(corpus.map((row) => row.imageId));

  const labels = labelQueries(manifest, vocabulary, rules.labels, seed, held);
  const images = imageQueries(manifest, held, vocabulary, rules);
  const sources = paraphraseSources(corpus, rules.paraphrases, seed);
  const paraphrases = paraphraseQueries(inputs.paraphrases);
  const handChecked = inputs.handChecked ?? [];
  const problems = [
    ...images.problems,
    ...paraphraseProblems(inputs.paraphrases, sources, rules.paraphrases),
    ...ragProblems(inputs.rag, manifest, corpusIds),
    ...leakageProblems(
      [...labels, ...images.queries, ...paraphrases],
      held,
      corpusIds,
    ),
    ...handCheckedProblems(handChecked, {
      searchable: corpusIds,
      heldOut: held,
    }),
  ];
  if (problems.length > 0) throw new GoldenProblems(problems);

  const withSplit = (queries: readonly UnsplitQuery[]): GoldenQuery[] =>
    queries
      .map((query) => ({
        id: query.id,
        type: query.type,
        split: splitOf(seed, query.id, rules.tuneShare),
        ...(query.text === undefined ? {} : { text: query.text }),
        ...(query.queryImageId === undefined
          ? {}
          : { queryImageId: query.queryImageId }),
        ...(query.labels === undefined ? {} : { labels: query.labels }),
        relevant: query.relevant,
      }))
      .sort(byId);

  const sourceById = new Map(sources.map((row) => [row.imageId, row]));
  const overlap: Record<string, number> = {};
  for (const entry of inputs.paraphrases) {
    const source = sourceById.get(entry.imageId);
    if (source) {
      const share = roundedOverlap(entry, source);
      overlap[share] = (overlap[share] ?? 0) + 1;
    }
  }
  const { kept, dropped } = queryLabels(manifest, vocabulary, rules.labels);
  const record = {
    seed,
    manifestRows: manifest.length,
    manifestSha256: sha256(
      new TextEncoder().encode(
        manifest.map((row) => `${JSON.stringify(row)}\n`).join(""),
      ),
    ),
    rules,
    queryLabels: kept.map((label) => ({
      name: label.name,
      text: labelText(label.name),
      photos: label.photos.size,
      searchablePhotos: [...label.photos].filter((id) => corpusIds.has(id))
        .length,
    })),
    droppedLabels: dropped,
    paraphraseOverlap: Object.fromEntries(
      Object.entries(overlap).sort(([a], [b]) => Number(a) - Number(b)),
    ),
  };

  return {
    files: {
      "build.json": `${JSON.stringify(record, null, 2)}\n`,
      "held-out-photos.txt": heldOut.map((imageId) => `${imageId}\n`).join(""),
      "image-queries.jsonl": jsonLines(withSplit(images.queries)),
      "label-queries.jsonl": jsonLines(withSplit(labels)),
      "paraphrase-queries.jsonl": jsonLines(withSplit(paraphrases)),
      "paraphrase-reading-sample.csv": readingSampleCsv(
        inputs.paraphrases,
        sources,
        rules.paraphrases,
        seed,
      ),
      "rag.jsonl": jsonLines(
        ragDataset(inputs.rag, seed, rules.tuneShare).sort(byId),
      ),
      ...(handChecked.length === 0
        ? {}
        : {
            [handCheckedFile]: jsonLines(
              handCheckedWithSplit(handChecked, seed, rules.tuneShare),
            ),
          }),
    },
  };
}
