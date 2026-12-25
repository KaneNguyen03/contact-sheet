import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import {
  expectedRandomScores,
  randomBaseline,
  wordOverlapBaseline,
} from "./baselines.ts";
import { groupOf, loadGolden } from "./harness.ts";
import { metricNames, scoreRanking } from "./metrics.ts";
import type { CorpusPhoto } from "./method.ts";

const repository = fileURLToPath(new URL("../../", import.meta.url));

const photos = (count: number): CorpusPhoto[] =>
  Array.from({ length: count }, (_, i) => ({
    imageId: `p${String(i).padStart(2, "0")}`,
    title: "",
    caption: "",
  }));

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map(
      (rest) => [item, ...rest],
    ),
  );
}

describe("the random baseline", () => {
  test("returns ten distinct searchable photos, the same for the same query and seed", async () => {
    const corpus = photos(50);
    const ids = new Set(corpus.map((photo) => photo.imageId));
    const method = randomBaseline(corpus, "seed");
    const first = (await method.search({ text: "noodle" })).map(
      (result) => result.imageId,
    );
    expect(first).toHaveLength(10);
    expect(new Set(first).size).toBe(10);
    expect(first.every((imageId) => ids.has(imageId))).toBe(true);
    expect(
      (await method.search({ text: "noodle" })).map((r) => r.imageId),
    ).toEqual(first);
    expect(
      (await randomBaseline(corpus, "other").search({ text: "noodle" })).map(
        (r) => r.imageId,
      ),
    ).not.toEqual(first);
    expect(method.inputs).toEqual(["text", "image"]);
  });

  test("on 3,850 photos and one relevant photo the expected scores are Recall@10 = 10/3850 = 0.0026, nDCG@10 = 4.5436/3850 = 0.00118, MRR@10 = (1 + 1/2 + … + 1/10)/3850 = 2.9290/3850 = 0.00076", () => {
    const expected = expectedRandomScores({ a: 1 }, 3850);
    expect(expected?.["recall@10"]).toBeCloseTo(10 / 3850, 8);
    expect(expected?.["ndcg@10"]).toBeCloseTo(4.543559 / 3850, 8);
    expect(expected?.["mrr@10"]).toBeCloseTo(2.928968 / 3850, 8);
  });

  test("with ten or more relevant photos of grade 1, the expected nDCG@10 is relevant / corpus: 41/3850 = 0.0106", () => {
    const relevant = Object.fromEntries(
      Array.from({ length: 41 }, (_, i) => [`r${i}`, 1]),
    );
    expect(expectedRandomScores(relevant, 3850)?.["ndcg@10"]).toBeCloseTo(
      41 / 3850,
      10,
    );
  });

  test.each([
    [{ p00: 1 }, 4],
    [{ p00: 2, p01: 1 }, 5],
    [{ p00: 3, p01: 1, p02: 1 }, 6],
  ])(
    "the expected scores for %o in a corpus of %i equal the mean over every ordering",
    (relevant, size) => {
      const all = permutations(photos(size).map((photo) => photo.imageId));
      const expected = expectedRandomScores(relevant, size);
      for (const name of metricNames) {
        const mean =
          all.reduce(
            (sum, ranking) =>
              sum + (scoreRanking(ranking, relevant)?.[name] ?? 0),
            0,
          ) / all.length;
        expect(expected?.[name], name).toBeCloseTo(mean, 12);
      }
    },
  );

  test("a query with no relevant photo has no expected score", () => {
    expect(expectedRandomScores({}, 3850)).toBeNull();
  });

  test("averaged over 100 seeds on the golden test part, the measured means agree with the expected means of every type", async () => {
    const golden = await loadGolden(repository);
    const queries = golden.queries.filter((query) => query.split === "test");
    const seeds = Array.from({ length: 100 }, (_, i) => `convergence-${i}`);
    for (const type of ["label", "paraphrase", "image"]) {
      const ofType = queries.filter((query) => groupOf(query) === type);
      const expected = ofType.map((query) =>
        expectedRandomScores(query.relevant, golden.corpus.length),
      );
      for (const name of metricNames) {
        const expectedMean =
          expected.reduce((sum, scores) => sum + (scores?.[name] ?? 0), 0) /
          ofType.length;
        const seedMeans: number[] = [];
        for (const seed of seeds) {
          const method = randomBaseline(golden.corpus, seed);
          let sum = 0;
          for (const query of ofType) {
            const ranking = (
              await method.search({
                ...(query.text === undefined ? {} : { text: query.text }),
                ...(query.queryImageId === undefined
                  ? {}
                  : { queryImageId: query.queryImageId }),
              })
            ).map((result) => result.imageId);
            sum += scoreRanking(ranking, query.relevant)?.[name] ?? 0;
          }
          seedMeans.push(sum / ofType.length);
        }
        const mean = seedMeans.reduce((a, b) => a + b, 0) / seeds.length;
        const variance =
          seedMeans.reduce((a, b) => a + (b - mean) ** 2, 0) /
          (seeds.length - 1);
        const standardError = Math.sqrt(variance / seeds.length);
        expect(
          Math.abs(mean - expectedMean),
          `${type} ${name}: measured ${mean}, expected ${expectedMean}, standard error ${standardError}`,
        ).toBeLessThanOrEqual(4 * standardError);
      }
    }
  }, 180_000);
});

describe("the word-overlap baseline", () => {
  const corpus: CorpusPhoto[] = [
    { imageId: "w1", title: "Grilled corn", caption: "a man grilling corn" },
    { imageId: "w2", title: "Corn soup", caption: "" },
    { imageId: "w3", title: "Noodles", caption: "noodle soup on a table" },
  ];
  const ranking = async (text: string) =>
    (await wordOverlapBaseline(corpus, "seed").search({ text })).map(
      (result) => [result.imageId, result.score],
    );

  test("ranks by shared content-word stems of title and caption: grilled corn finds w1 (2 stems) before w2 (1)", async () => {
    expect(await ranking("grilled corn")).toEqual([
      ["w1", 2],
      ["w2", 1],
    ]);
  });

  test("breaks ties by identifier and leaves out photos that share nothing", async () => {
    expect(await ranking("soup")).toEqual([
      ["w2", 1],
      ["w3", 1],
    ]);
    expect(await ranking("violin")).toEqual([]);
    expect(await ranking("the and of")).toEqual([]);
  });

  test("returns at most ten photos and takes text only", async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      imageId: `c${String(i).padStart(2, "0")}`,
      title: "corn",
      caption: "",
    }));
    const method = wordOverlapBaseline(many, "seed");
    expect(await method.search({ text: "corn" })).toHaveLength(10);
    expect(method.inputs).toEqual(["text"]);
  });
});
