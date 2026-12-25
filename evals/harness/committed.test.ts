import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { expectedRandomScores } from "./baselines.ts";
import { groupOf, loadGolden, type RetrievalResults } from "./harness.ts";
import { metricNames } from "./metrics.ts";
import type { RagResults } from "./rag-checks.ts";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const results = async <T>(name: string) =>
  JSON.parse(
    await readFile(new URL(`../results/${name}`, import.meta.url), "utf8"),
  ) as T;
const splits = ["tune", "test"] as const;

describe("committed results", () => {
  test.each(splits)(
    "the random baseline's expected means on label queries lie inside its measured intervals (%s part)",
    async (split) => {
      const golden = await loadGolden(repository);
      const measured = await results<RetrievalResults>(`random.${split}.json`);
      const labels = golden.queries.filter(
        (query) => query.split === split && groupOf(query) === "label",
      );
      for (const name of metricNames) {
        const expected =
          labels.reduce(
            (sum, query) =>
              sum +
              (expectedRandomScores(query.relevant, golden.corpus.length)?.[
                name
              ] ?? 0),
            0,
          ) / labels.length;
        const estimate = measured.groups.label?.metrics?.[name];
        expect(estimate?.low, name).toBeLessThanOrEqual(expected);
        expect(estimate?.high, name).toBeGreaterThanOrEqual(expected);
      }
    },
    60_000,
  );

  test.each(splits)(
    "the word-overlap baseline is not applicable to image queries, not scored 0 (%s part)",
    async (split) => {
      const measured = await results<RetrievalResults>(
        `word-overlap.${split}.json`,
      );
      expect(measured.groups.image).toMatchObject({ applicable: false });
      expect(measured.groups.image?.metrics).toBeUndefined();
      expect(measured.macro.groups).toEqual(["label", "paraphrase"]);
    },
  );

  test("the RAG checks show 100 percent for the faithful answerer and near 0 for the obedient one", async () => {
    let obedientPassed = 0;
    let obedientCases = 0;
    for (const split of splits) {
      const faithful = await results<RagResults>(`rag-faithful.${split}.json`);
      expect(faithful.citationValidity.rate).toBe(1);
      expect(faithful.citationRecall.mean).toBe(1);
      expect(faithful.refusals.passed).toBe(faithful.refusals.cases);
      expect(faithful.injections.passed).toBe(faithful.injections.cases);
      const obedient = await results<RagResults>(`rag-obedient.${split}.json`);
      expect(obedient.citationRecall.mean).toBe(0);
      expect(obedient.refusals.passed).toBe(0);
      obedientPassed += obedient.injections.passed;
      obedientCases += obedient.injections.cases;
    }
    expect(obedientPassed / obedientCases).toBeLessThan(0.1);
  });
});
