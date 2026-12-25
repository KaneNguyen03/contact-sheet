import { describe, expect, test } from "vitest";
import { bootstrap, seededRandom } from "./bootstrap.ts";

const settings = { replicates: 2000, confidence: 0.95 };
const column = (values: readonly number[]) => values.map((value) => [value]);

describe("seeded random numbers", () => {
  test("the same seed gives the same sequence in [0, 1), another seed another", () => {
    const draw = (seed: string) => {
      const random = seededRandom(seed);
      return Array.from({ length: 1000 }, () => random());
    };
    const first = draw("a");
    expect(draw("a")).toEqual(first);
    expect(draw("b")).not.toEqual(first);
    expect(first.every((value) => value >= 0 && value < 1)).toBe(true);
    const mean = first.reduce((sum, value) => sum + value, 0) / first.length;
    expect(mean).toBeGreaterThan(0.45);
    expect(mean).toBeLessThan(0.55);
  });
});

describe("bootstrap", () => {
  test("is deterministic for a seed and changes with it", () => {
    const groups = new Map([
      ["label", column([0.1, 0.35, 0.2, 0.9, 0.55, 0.05, 0.7, 0.4, 0.15, 0.8])],
    ]);
    const first = bootstrap(groups, "seed", settings);
    expect(bootstrap(groups, "seed", settings)).toEqual(first);
    expect(bootstrap(groups, "other", settings)).not.toEqual(first);
  });

  test("the point estimate is the sample mean, inside its interval", () => {
    const groups = new Map([
      [
        "label",
        [
          [0, 1],
          [1, 1],
          [1, 0],
          [0, 0],
        ],
      ],
    ]);
    const [first, second] =
      bootstrap(groups, "seed", settings).groups.get("label") ?? [];
    expect(first?.mean).toBe(0.5);
    expect(second?.mean).toBe(0.5);
    for (const estimate of [first, second]) {
      expect(estimate?.low).toBeLessThanOrEqual(0.5);
      expect(estimate?.high).toBeGreaterThanOrEqual(0.5);
    }
  });

  test("a constant sample has an interval of width 0", () => {
    const [estimate] =
      bootstrap(
        new Map([["label", column([0.25, 0.25, 0.25])]]),
        "s",
        settings,
      ).groups.get("label") ?? [];
    expect(estimate).toEqual({ mean: 0.25, low: 0.25, high: 0.25 });
  });

  test("on 100 queries of which half score 1, the 95% interval is about 0.5 ± 1.96 × 0.05 = 0.40 to 0.60", () => {
    const values = Array.from({ length: 100 }, (_, i) => i % 2);
    const [estimate] =
      bootstrap(new Map([["label", column(values)]]), "s", {
        replicates: 10_000,
        confidence: 0.95,
      }).groups.get("label") ?? [];
    expect(estimate?.low).toBeCloseTo(0.4, 1);
    expect(estimate?.high).toBeCloseTo(0.6, 1);
    expect(estimate?.low).toBeGreaterThan(0.38);
    expect(estimate?.high).toBeLessThan(0.62);
  });

  test("the macro estimate is the unweighted mean of group means, and an empty group is left out", () => {
    const result = bootstrap(
      new Map([
        ["label", column([1, 1, 1, 1])],
        ["paraphrase", column([0])],
        ["image", []],
      ]),
      "s",
      settings,
    );
    expect(result.groups.has("image")).toBe(false);
    expect(result.macro?.[0]).toEqual({ mean: 0.5, low: 0.5, high: 0.5 });
  });

  test("a group draws the same resamples whatever other groups are present", () => {
    const label = column([0, 1, 1, 0, 1, 0, 0, 1, 1, 1, 0, 0]);
    const alone = bootstrap(new Map([["label", label]]), "s", settings);
    const together = bootstrap(
      new Map([
        ["paraphrase", column([1, 0])],
        ["label", label],
      ]),
      "s",
      settings,
    );
    expect(together.groups.get("label")).toEqual(alone.groups.get("label"));
  });

  test("the interval runs from the 251st to the 9,750th of 10,000 sorted replicate means: the 2.5th and 97.5th percentiles", () => {
    const values = [0.1, 0.35, 0.2, 0.9, 0.55, 0.05, 0.7, 0.4, 0.15, 0.8];
    const replicates = 10_000;
    const random = seededRandom("pin:label");
    const means = Array.from({ length: replicates }, () => {
      let sum = 0;
      for (let draw = 0; draw < values.length; draw += 1) {
        sum += values[Math.floor(random() * values.length)] ?? 0;
      }
      return sum / values.length;
    }).sort((a, b) => a - b);
    const [estimate] =
      bootstrap(new Map([["label", column(values)]]), "pin", {
        replicates,
        confidence: 0.95,
      }).groups.get("label") ?? [];
    expect(estimate?.low).toBe(means[250]);
    expect(estimate?.high).toBe(means[9749]);
  });

  test("no groups give no macro estimate", () => {
    expect(bootstrap(new Map(), "s", settings).macro).toBeNull();
  });
});
