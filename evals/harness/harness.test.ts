import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { describe, expect, expectTypeOf, test } from "vitest";
import { byId, type SplitName } from "../golden/queries.ts";
import {
  evaluate,
  groupOf,
  loadGolden,
  searchQueryOf,
  type EvalQuery,
  type Golden,
  type RetrievalResults,
} from "./harness.ts";
import { metricNames } from "./metrics.ts";
import type { RankedPhoto, SearchMethod, SearchQuery } from "./method.ts";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const settings = {
  seed: "harness-test",
  bootstrap: { replicates: 200, confidence: 0.95 },
};

const query = (
  id: string,
  change: Partial<EvalQuery> & Pick<EvalQuery, "relevant">,
): EvalQuery => ({ id, type: "label", split: "test", text: id, ...change });

const fixture = (queries: EvalQuery[]): Golden => ({
  queries,
  corpus: ["p1", "p2", "p3", "p4", "p5", "p6"].map((imageId) => ({
    imageId,
    title: "",
    caption: "",
  })),
  heldOut: new Set(["h1"]),
  rag: [],
  sha256: "fixture",
});

const scripted = (
  lists: Record<string, readonly (string | RankedPhoto)[]>,
  inputs: SearchMethod["inputs"] = ["text", "image"],
): SearchMethod => ({
  name: "scripted",
  inputs,
  search: ({ text, queryImageId }) =>
    (lists[text ?? queryImageId ?? ""] ?? []).map((item) =>
      typeof item === "string" ? { imageId: item } : item,
    ),
});

const callsOf = async (golden: Golden, split: SplitName) => {
  const received: unknown[][] = [];
  const spy: SearchMethod = {
    name: "spy",
    inputs: ["text", "image"],
    search: (...args: unknown[]) => {
      received.push(args);
      return [];
    },
  };
  await evaluate(spy, golden, split, settings);
  return received;
};

describe("what a method is told", () => {
  test("by type: a method's only argument is a query of text and query photo", () => {
    expectTypeOf<Parameters<SearchMethod["search"]>>().toEqualTypeOf<
      [SearchQuery]
    >();
    expectTypeOf<keyof SearchQuery>().toEqualTypeOf<"text" | "queryImageId">();
  });

  test("on every golden query of both parts, a method receives only the text or query photo: no identifier, relevant photo, label or part", async () => {
    const golden = await loadGolden(repository);
    const received = await callsOf(golden, "test");
    expect(received.every((args) => args.length === 1)).toBe(true);
    const asked = new Map(
      received.map(([argument]) => [JSON.stringify(argument), argument]),
    );
    expect(asked.size).toBe(received.length);
    expect(golden.queries).toHaveLength(750);
    for (const item of golden.queries) {
      const input = searchQueryOf(item);
      const argument = asked.get(JSON.stringify(input));
      expect(argument, item.id).toEqual({
        ...(item.text === undefined ? {} : { text: item.text }),
        ...(item.queryImageId === undefined
          ? {}
          : { queryImageId: item.queryImageId }),
      });
      const serialised = JSON.stringify(argument);
      expect(serialised).not.toContain(item.id);
      for (const imageId of Object.keys(item.relevant)) {
        expect(serialised).not.toContain(imageId);
      }
      expect(Object.keys(argument as object)).not.toContain("labels");
      expect(Object.keys(argument as object)).not.toContain("split");
    }
  }, 120_000);

  test("the searchable photos a method indexes carry title and caption only, and no held-out photo", async () => {
    const golden = await loadGolden(repository);
    expect(golden.corpus).toHaveLength(3850);
    expect(golden.heldOut.size).toBe(150);
    for (const photo of golden.corpus) {
      expect(Object.keys(photo).sort()).toEqual([
        "caption",
        "imageId",
        "title",
      ]);
      expect(golden.heldOut.has(photo.imageId)).toBe(false);
    }
  }, 60_000);

  test("searchQueryOf copies only the text and the query photo", () => {
    const withExtras = {
      ...query("label:noodle", { relevant: { p1: 1 } }),
      labels: ["Noodle"],
    };
    expect(searchQueryOf(withExtras)).toEqual({ text: "label:noodle" });
    expect(
      searchQueryOf({
        id: "image:h1",
        type: "image",
        split: "tune",
        queryImageId: "h1",
        relevant: { p1: 2 },
      }),
    ).toEqual({ queryImageId: "h1" });
  });
});

describe("what a method can learn from when it is called", () => {
  test("every query of both parts is asked once per run, in the same order whichever part is scored", async () => {
    const golden = await loadGolden(repository);
    const tune = await callsOf(golden, "tune");
    expect(tune).toHaveLength(750);
    expect(await callsOf(golden, "test")).toEqual(tune);
  }, 120_000);

  test("the calls depend on the inputs alone: reversed query order, new identifiers, swapped types and parts and no relevant photos leave them unchanged, and they are not in identifier order", async () => {
    const golden = await loadGolden(repository);
    const calls = await callsOf(golden, "test");
    const disguised: Golden = {
      ...golden,
      queries: golden.queries.toReversed().map((item, index) => ({
        ...item,
        id: `q${String(golden.queries.length - index).padStart(4, "0")}`,
        type:
          item.type === "label"
            ? "paraphrase"
            : item.type === "paraphrase"
              ? "label"
              : item.type,
        split: item.split === "tune" ? "test" : "tune",
        relevant: {},
      })),
    };
    expect(await callsOf(disguised, "tune")).toEqual(calls);
    const inIdentifierOrder = [...golden.queries]
      .sort(byId)
      .map((item) => [searchQueryOf(item)]);
    expect(calls).not.toEqual(inIdentifierOrder);
  }, 120_000);

  test("the reviewer's attack, ranking by call count against corpus position with the query ignored, scores within the random baseline's interval on paraphrase queries: the k-th paraphrase call gets the 10 positions likeliest to hold the k-th smallest of the part's source photos", async () => {
    const golden = await loadGolden(repository);
    const random = JSON.parse(
      await readFile(
        new URL("../results/random.test.json", import.meta.url),
        "utf8",
      ),
    ) as RetrievalResults;
    const tested = golden.queries.filter((item) => item.split === "test");
    const before = tested.filter((item) => item.type !== "paraphrase").length;
    const paraphrases = tested.length - before;
    const corpus = golden.corpus.map((photo) => photo.imageId);
    const likeliestPositions = (k: number) => {
      const weights: [number, number][] = [];
      let logWeight = 0;
      for (let j = k; j <= corpus.length - paraphrases + k; j += 1) {
        weights.push([j, logWeight]);
        logWeight +=
          Math.log((j + 1) / (j + 1 - k)) +
          Math.log(
            (corpus.length - 1 - j - (paraphrases - 1 - k)) /
              (corpus.length - 1 - j),
          );
      }
      return weights.sort((a, b) => b[1] - a[1]).slice(0, 10);
    };
    let calls = 0;
    const attack: SearchMethod = {
      name: "call-order-attack",
      inputs: ["text", "image"],
      search: () => {
        const k = calls - before;
        calls += 1;
        if (k < 0 || k >= paraphrases) return [];
        return likeliestPositions(k).map(([position]) => ({
          imageId: corpus[position] ?? "",
        }));
      },
    };
    const results = await evaluate(attack, golden, "test", settings);
    for (const metric of metricNames) {
      const measured = results.groups.paraphrase?.metrics?.[metric].mean;
      const interval = random.groups.paraphrase?.metrics?.[metric];
      expect(measured, metric).toBeGreaterThanOrEqual(interval?.low ?? 1);
      expect(measured, metric).toBeLessThanOrEqual(interval?.high ?? -1);
    }
  }, 120_000);
});

describe("groups", () => {
  test("queries are grouped by type, and hand-checked ones by the inputs they carry", () => {
    const relevant = { p1: 1 };
    expect(groupOf(query("a", { relevant }))).toBe("label");
    expect(groupOf(query("b", { type: "paraphrase", relevant }))).toBe(
      "paraphrase",
    );
    expect(
      groupOf(
        query("c", {
          type: "image",
          text: undefined,
          queryImageId: "h1",
          relevant,
        }),
      ),
    ).toBe("image");
    expect(groupOf(query("d", { type: "hand", relevant }))).toBe("hand-text");
    expect(
      groupOf(
        query("e", {
          type: "hand",
          text: undefined,
          queryImageId: "h1",
          relevant,
        }),
      ),
    ).toBe("hand-image");
    expect(
      groupOf(query("f", { type: "hand", queryImageId: "h1", relevant })),
    ).toBe("hand-image+text");
  });

  test("a type whose input a method cannot take is not applicable, never scored 0, and the macro average leaves it out", async () => {
    const golden = fixture([
      query("noodle", { relevant: { p1: 1 } }),
      query("image:h1", {
        type: "image",
        text: undefined,
        queryImageId: "h1",
        relevant: { p2: 1 },
      }),
    ]);
    const asked: SearchQuery[] = [];
    const textOnly: SearchMethod = {
      name: "text-only",
      inputs: ["text"],
      search: (searchQuery) => {
        asked.push(searchQuery);
        return [{ imageId: "p1" }];
      },
    };
    const results = await evaluate(textOnly, golden, "test", settings);

    expect(asked).toEqual([{ text: "noodle" }]);
    expect(results.groups.image).toEqual({ queries: 1, applicable: false });
    expect(results.groups.label?.metrics?.["ndcg@10"].mean).toBe(1);
    expect(results.macro.groups).toEqual(["label"]);
    expect(results.macro.metrics?.["ndcg@10"].mean).toBe(1);
    expect(results.perQuery).toEqual({ label: { noodle: [1, 1, 1] } });
  });

  test("the macro average weighs each type equally: label 1 on two queries and paraphrase 0 on one give 1/2, not 2/3", async () => {
    const golden = fixture([
      query("one", { relevant: { p1: 1 } }),
      query("two", { relevant: { p2: 1 } }),
      query("three", { type: "paraphrase", relevant: { p3: 1 } }),
    ]);
    const results = await evaluate(
      scripted({ one: ["p1"], two: ["p2"], three: [] }),
      golden,
      "test",
      settings,
    );
    expect(results.groups.label?.metrics?.["mrr@10"].mean).toBe(1);
    expect(results.groups.paraphrase?.metrics?.["mrr@10"].mean).toBe(0);
    expect(results.macro.metrics?.["mrr@10"].mean).toBe(0.5);
  });

  test("only the queries of the requested part are scored", async () => {
    const golden = fixture([
      query("tuned", { split: "tune", relevant: { p1: 1 } }),
      query("tested", { relevant: { p2: 1 } }),
    ]);
    const results = await evaluate(scripted({}), golden, "tune", settings);
    expect(results.split).toBe("tune");
    expect(results.perQuery).toEqual({ label: { tuned: [0, 0, 0] } });
  });
});

describe("edge cases in a run", () => {
  test("duplicates, identifiers outside the corpus and held-out photos are counted and earn nothing: p1, p1, h1, x, p2 gives nDCG@10 = (1 + 1/log2 6) / (1 + 1/log2 3) = 0.8503", async () => {
    const golden = fixture([query("noodle", { relevant: { p1: 1, p2: 1 } })]);
    const results = await evaluate(
      scripted({ noodle: ["p1", "p1", "h1", "x", "p2"] }),
      golden,
      "test",
      settings,
    );
    const label = results.groups.label;
    expect(label?.defects).toEqual({
      duplicates: 1,
      outsideCorpus: 1,
      heldOut: 1,
    });
    expect(label?.metrics?.["recall@10"].mean).toBe(1);
    expect(label?.metrics?.["ndcg@10"].mean).toBeCloseTo(0.8503, 4);
  });

  test("tied scores keep the order the method returned", async () => {
    const golden = fixture([query("noodle", { relevant: { p2: 1 } })]);
    const tied = async (order: string[]) =>
      (
        await evaluate(
          scripted({
            noodle: order.map((imageId) => ({ imageId, score: 0.5 })),
          }),
          golden,
          "test",
          settings,
        )
      ).groups.label?.metrics?.["mrr@10"].mean;
    expect(await tied(["p1", "p2"])).toBe(0.5);
    expect(await tied(["p2", "p1"])).toBe(1);
  });

  test("scores that rise down the list, or that only some results carry, are an error", async () => {
    const golden = fixture([query("noodle", { relevant: { p1: 1 } })]);
    await expect(
      evaluate(
        scripted({
          noodle: [
            { imageId: "p1", score: 0.1 },
            { imageId: "p2", score: 0.9 },
          ],
        }),
        golden,
        "test",
        settings,
      ),
    ).rejects.toThrow(/scores rise/);
    await expect(
      evaluate(
        scripted({ noodle: [{ imageId: "p1", score: 0.9 }, "p2"] }),
        golden,
        "test",
        settings,
      ),
    ).rejects.toThrow(/every result or none/);
  });

  test("a query with no relevant photo is left out of every mean and counted as not scored", async () => {
    const golden = fixture([
      query("judged", { type: "hand", relevant: { p1: 2 } }),
      query("empty", { type: "hand", relevant: { p2: 0 } }),
    ]);
    const results = await evaluate(
      scripted({ judged: ["p1"], empty: ["p2"] }),
      golden,
      "test",
      settings,
    );
    const hand = results.groups["hand-text"];
    expect(hand?.queries).toBe(2);
    expect(hand?.scored).toBe(1);
    expect(hand?.metrics?.["ndcg@10"].mean).toBe(1);
    expect(results.perQuery["hand-text"]?.empty).toBeNull();
  });

  test("the Recall@10 ceiling is the mean of min(1, 10 / relevant): queries with 1 and 20 relevant photos give (1 + 1/2) / 2 = 0.75", async () => {
    const many = Object.fromEntries(
      Array.from({ length: 20 }, (_, i) => [`r${i}`, 1]),
    );
    const golden = fixture([
      query("one", { relevant: { p1: 1 } }),
      query("many", { relevant: many }),
    ]);
    const results = await evaluate(scripted({}), golden, "test", settings);
    expect(results.groups.label?.recallCeiling).toBe(0.75);
  });
});

describe("results files", () => {
  test("a run records the method, part, seed, golden hash, cut-off and bootstrap, and each metric's interval and query count", async () => {
    const golden = fixture([
      query("one", { relevant: { p1: 1 } }),
      query("two", { relevant: { p2: 1 } }),
    ]);
    const results = await evaluate(
      scripted({ one: ["p1"], two: ["p3", "p2"] }),
      golden,
      "test",
      settings,
    );
    expect(results).toMatchObject({
      method: "scripted",
      split: "test",
      seed: "harness-test",
      goldenSha256: "fixture",
      cutoff: 10,
      bootstrap: settings.bootstrap,
      perQueryMetrics: ["recall@10", "ndcg@10", "mrr@10"],
    });
    expect(results.groups.label).toMatchObject({
      queries: 2,
      applicable: true,
      scored: 2,
    });
    const mrr = results.groups.label?.metrics?.["mrr@10"];
    expect(mrr?.mean).toBe(0.75);
    expect(mrr?.low).toBeGreaterThanOrEqual(0.5);
    expect(mrr?.high).toBeLessThanOrEqual(1);
    expect(results.perQuery).toEqual({
      label: { one: [1, 1, 1], two: [1, 0.6309, 0.5] },
    });
  });

  test("two runs of the same method on the golden set give identical results, and another seed gives other intervals", async () => {
    const golden = await loadGolden(repository);
    const { randomBaseline } = await import("./baselines.ts");
    const run = (seed: string) =>
      evaluate(randomBaseline(golden.corpus, seed), golden, "test", {
        seed,
        bootstrap: { replicates: 1000, confidence: 0.95 },
      });
    const first = JSON.stringify(await run("one"));
    expect(JSON.stringify(await run("one"))).toBe(first);
    expect(JSON.stringify(await run("two"))).not.toBe(first);
  }, 120_000);
});
