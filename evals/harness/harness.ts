import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseJsonLines, type ManifestRow } from "../../ingest/manifest.ts";
import { goldenFiles, handCheckedFile } from "../golden/build.ts";
import type { SplitHandCheckedQuery } from "../golden/hand.ts";
import { byId, type GoldenQuery, type SplitName } from "../golden/queries.ts";
import { seededOrder } from "../golden/seeded.ts";
import type { RagItem } from "../golden/rag.ts";
import {
  bootstrap,
  type BootstrapSettings,
  type Estimate,
} from "./bootstrap.ts";
import {
  cutoff,
  metricNames,
  scoreRanking,
  type MetricName,
} from "./metrics.ts";
import type {
  CorpusPhoto,
  InputKind,
  RankedPhoto,
  SearchMethod,
  SearchQuery,
} from "./method.ts";

/** The seed of every committed results file: the random baseline and the bootstrap draw from it. */
export const evalSeed = "contact-sheet-evals";

/** The bootstrap behind every committed interval. */
export const defaultBootstrap: BootstrapSettings = {
  replicates: 10_000,
  confidence: 0.95,
};

/**
 * A query as the harness reads it. The hand-checked set of entry 10 has the
 * type `hand` and is reported by the inputs it carries.
 */
export interface EvalQuery {
  readonly id: string;
  readonly type: GoldenQuery["type"] | "hand";
  readonly split: SplitName;
  readonly text?: string;
  readonly queryImageId?: string;
  readonly relevant: Readonly<Record<string, number>>;
}

/** The golden dataset as the harness reads it. */
export interface Golden {
  readonly queries: readonly EvalQuery[];
  readonly corpus: readonly CorpusPhoto[];
  readonly heldOut: ReadonlySet<string>;
  readonly rag: readonly RagItem[];
  readonly sha256: string;
}

/** Results a method returned that cannot be relevant, counted over the first ten positions. */
export interface Defects {
  readonly duplicates: number;
  readonly outsideCorpus: number;
  readonly heldOut: number;
}

/**
 * How many of a method's results in the first ten positions the owner
 * judged, summed over a hand-checked group. The rest are unjudged: they earn
 * nothing, so a method with unjudged results is under-measured.
 */
export interface JudgedShare {
  readonly results: number;
  readonly judged: number;
}

/** One query type in one part. */
export interface GroupResult {
  readonly queries: number;
  readonly applicable: boolean;
  readonly scored?: number;
  readonly recallCeiling?: number;
  readonly defects?: Defects;
  readonly judged?: JudgedShare;
  readonly metrics?: Readonly<Record<MetricName, Estimate>>;
}

/** Everything one run of one method on one part produced; no time or date, so reruns are byte-identical. */
export interface RetrievalResults {
  readonly method: string;
  readonly split: SplitName;
  readonly seed: string;
  readonly goldenSha256: string;
  readonly cutoff: number;
  readonly bootstrap: BootstrapSettings;
  readonly groups: Readonly<Record<string, GroupResult>>;
  readonly macro: {
    readonly groups: readonly string[];
    readonly metrics: Readonly<Record<MetricName, Estimate>> | null;
  };
  readonly perQueryMetrics: readonly MetricName[];
  readonly perQuery: Readonly<
    Record<string, Readonly<Record<string, readonly number[] | null>>>
  >;
}

/** Rounds to four decimals, a hundredth of a point, so results files do not carry floating-point noise. */
export const rounded = (value: number) => Math.round(value * 10_000) / 10_000;

/** The inputs a query carries. */
export function inputsOf(query: EvalQuery): InputKind[] {
  return [
    ...(query.queryImageId === undefined ? [] : (["image"] as const)),
    ...(query.text === undefined ? [] : (["text"] as const)),
  ];
}

/**
 * The group a query is reported in: its type, or for a hand-checked query
 * the inputs it carries (`hand-text`, `hand-image`, `hand-image+text`).
 */
export function groupOf(query: EvalQuery): string {
  return query.type === "hand"
    ? `hand-${inputsOf(query).join("+")}`
    : query.type;
}

/**
 * Whether a group holds hand-checked queries. These are reported apart and
 * left out of the macro average: their pool comes from the methods pooled
 * so far, so they would score other methods unfairly.
 */
export const isHandGroup = (group: string) => group.startsWith("hand-");

const groupOrder = ["label", "paraphrase", "image"];

/** Orders groups as reports list them: label, paraphrase, image, then the rest by name. */
export function byGroup(a: string, b: string): number {
  const rank = (group: string) =>
    groupOrder.includes(group) ? groupOrder.indexOf(group) : groupOrder.length;
  return rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0);
}

/** What a method is told about a query: its text and query photo, nothing else. */
export function searchQueryOf(query: EvalQuery): SearchQuery {
  return Object.freeze({
    ...(query.text === undefined ? {} : { text: query.text }),
    ...(query.queryImageId === undefined
      ? {}
      : { queryImageId: query.queryImageId }),
  });
}

function rankingOf(
  method: Pick<SearchMethod, "name">,
  query: EvalQuery,
  results: readonly RankedPhoto[],
): string[] {
  const withScore = results.filter((result) => result.score !== undefined);
  if (withScore.length !== 0 && withScore.length !== results.length) {
    throw new Error(
      `${method.name} on ${query.id}: give a score to every result or none`,
    );
  }
  results.forEach((result, index) => {
    const previous = results[index - 1]?.score;
    if (previous !== undefined && (result.score ?? 0) > previous) {
      throw new Error(
        `${method.name} on ${query.id}: scores rise from position ${index} to ${index + 1}`,
      );
    }
  });
  return results.map((result) => result.imageId);
}

interface Tally {
  queries: number;
  values: Record<string, number[] | null>;
  samples: number[][];
  ceilings: number[];
  defects: { duplicates: number; outsideCorpus: number; heldOut: number };
  judged: { results: number; judged: number };
}

const estimates = (values: readonly Estimate[]) =>
  Object.fromEntries(
    metricNames.map((name, index) => {
      const estimate = values[index] ?? { mean: 0, low: 0, high: 0 };
      return [
        name,
        {
          mean: rounded(estimate.mean),
          low: rounded(estimate.low),
          high: rounded(estimate.high),
        },
      ];
    }),
  ) as Record<MetricName, Estimate>;

/** What one run of a method returned, by query identifier; a query whose inputs the method cannot take is absent. */
export type Rankings = ReadonlyMap<string, readonly RankedPhoto[]>;

/**
 * Runs a method once over every query of both parts. Each distinct input is
 * asked once, in the order of a seeded hash of the input itself, so when and
 * how often a method is called depends on nothing but the inputs it already
 * receives: not on a query's identifier, type, part or relevant photos.
 */
export async function runMethod(
  method: SearchMethod,
  golden: Golden,
  seed: string,
): Promise<Rankings> {
  const inputs = new Map<string, SearchQuery>();
  const keyOf = (query: EvalQuery) => JSON.stringify(searchQueryOf(query));
  const applicable = golden.queries.filter((query) =>
    inputsOf(query).every((input) => method.inputs.includes(input)),
  );
  for (const query of applicable) {
    inputs.set(keyOf(query), searchQueryOf(query));
  }
  const answers = new Map<string, readonly RankedPhoto[]>();
  for (const key of seededOrder(
    [...inputs.keys()],
    `${seed}:order`,
    (k) => k,
  )) {
    answers.set(key, await method.search(inputs.get(key) ?? {}));
  }
  return new Map(
    applicable.map((query) => [query.id, answers.get(keyOf(query)) ?? []]),
  );
}

/** Scores one part of a run. */
export function scorePart(
  method: Pick<SearchMethod, "name">,
  rankings: Rankings,
  golden: Golden,
  split: SplitName,
  options: { seed: string; bootstrap: BootstrapSettings },
): RetrievalResults {
  const corpus = new Set(golden.corpus.map((photo) => photo.imageId));
  const tallies = new Map<string, Tally>();
  const queries = golden.queries
    .filter((query) => query.split === split)
    .sort(byId);
  for (const query of queries) {
    const group = groupOf(query);
    const tally = tallies.get(group) ?? {
      queries: 0,
      values: {},
      samples: [],
      ceilings: [],
      defects: { duplicates: 0, outsideCorpus: 0, heldOut: 0 },
      judged: { results: 0, judged: 0 },
    };
    tallies.set(group, tally);
    tally.queries += 1;
    const returned = rankings.get(query.id);
    if (!returned) continue;
    const ranking = rankingOf(method, query, returned);
    const seen = new Set<string>();
    for (const imageId of ranking.slice(0, cutoff)) {
      tally.judged.results += 1;
      if (Object.hasOwn(query.relevant, imageId)) tally.judged.judged += 1;
      if (seen.has(imageId)) tally.defects.duplicates += 1;
      else if (golden.heldOut.has(imageId)) tally.defects.heldOut += 1;
      else if (!corpus.has(imageId)) tally.defects.outsideCorpus += 1;
      seen.add(imageId);
    }
    const scores = scoreRanking(ranking, query.relevant);
    const values = scores && metricNames.map((name) => rounded(scores[name]));
    tally.values[query.id] = values;
    if (values) {
      tally.samples.push(values);
      const relevant = Object.values(query.relevant).filter((g) => g > 0);
      tally.ceilings.push(Math.min(1, cutoff / relevant.length));
    }
  }

  const names = [...tallies.keys()].sort(byGroup);
  const drawnOf = (groups: readonly string[]) =>
    bootstrap(
      new Map(groups.map((name) => [name, tallies.get(name)?.samples ?? []])),
      `${options.seed}:${split}`,
      options.bootstrap,
    );
  const drawn = drawnOf(names.filter((name) => !isHandGroup(name)));
  const handDrawn = drawnOf(names.filter(isHandGroup));
  const groups: Record<string, GroupResult> = {};
  const perQuery: Record<string, Record<string, number[] | null>> = {};
  for (const name of names) {
    const tally = tallies.get(name);
    if (!tally) continue;
    if (Object.keys(tally.values).length === 0) {
      groups[name] = { queries: tally.queries, applicable: false };
      continue;
    }
    const estimate = drawn.groups.get(name) ?? handDrawn.groups.get(name);
    groups[name] = {
      queries: tally.queries,
      applicable: true,
      scored: tally.samples.length,
      ...(tally.ceilings.length === 0
        ? {}
        : {
            recallCeiling: rounded(
              tally.ceilings.reduce((a, b) => a + b, 0) / tally.ceilings.length,
            ),
          }),
      defects: tally.defects,
      ...(isHandGroup(name) ? { judged: tally.judged } : {}),
      ...(estimate ? { metrics: estimates(estimate) } : {}),
    };
    perQuery[name] = tally.values;
  }
  return {
    method: method.name,
    split,
    seed: options.seed,
    goldenSha256: golden.sha256,
    cutoff,
    bootstrap: options.bootstrap,
    groups,
    macro: {
      groups: names.filter((name) => drawn.groups.has(name)),
      metrics: drawn.macro ? estimates(drawn.macro) : null,
    },
    perQueryMetrics: metricNames,
    perQuery,
  };
}

/** Runs a method over every query and scores one part: `runMethod`, then `scorePart`. */
export async function evaluate(
  method: SearchMethod,
  golden: Golden,
  split: SplitName,
  options: { seed: string; bootstrap: BootstrapSettings } = {
    seed: evalSeed,
    bootstrap: defaultBootstrap,
  },
): Promise<RetrievalResults> {
  const rankings = await runMethod(method, golden, options.seed);
  return scorePart(method, rankings, golden, split, options);
}

/** Reads the golden dataset and the searchable photos from a repository checkout. */
export async function loadGolden(repository: string): Promise<Golden> {
  const read = (path: string) => readFile(join(repository, path), "utf8");
  const files = new Map(
    await Promise.all(
      goldenFiles.map(
        async (name) =>
          [name, await read(`evals/golden/data/${name}`)] as const,
      ),
    ),
  );
  const file = (name: (typeof goldenFiles)[number]) => files.get(name) ?? "";
  const handChecked = await read(`evals/golden/data/${handCheckedFile}`).catch(
    (error: unknown) => {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    },
  );
  const heldOut = new Set(
    file("held-out-photos.txt").split("\n").filter(Boolean),
  );
  const manifest = parseJsonLines<ManifestRow>(
    await read("docs/data/manifest.jsonl"),
  );
  const hash = (text: string) =>
    createHash("sha256").update(text).digest("hex");
  const listing = [
    ...goldenFiles.map((name) => [name, file(name)] as const),
    ...(handChecked === undefined
      ? []
      : [[handCheckedFile, handChecked] as const]),
  ];
  return {
    queries: [
      ...(
        [
          "label-queries.jsonl",
          "paraphrase-queries.jsonl",
          "image-queries.jsonl",
        ] as const
      ).flatMap((name) => parseJsonLines<GoldenQuery>(file(name))),
      ...parseJsonLines<SplitHandCheckedQuery>(handChecked ?? ""),
    ],
    corpus: manifest
      .filter((row) => !heldOut.has(row.imageId))
      .map(({ imageId, title, caption }) => ({ imageId, title, caption }))
      .sort((a, b) => (a.imageId < b.imageId ? -1 : 1)),
    heldOut,
    rag: parseJsonLines<RagItem>(file("rag.jsonl")),
    sha256: hash(
      listing.map(([name, text]) => `${hash(text)}  ${name}\n`).join(""),
    ),
  };
}
