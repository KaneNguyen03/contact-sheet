import { spawnSync } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { compareResults, IncompatibleResults } from "./compare.ts";
import {
  evaluate,
  type EvalQuery,
  type Golden,
  type RetrievalResults,
} from "./harness.ts";
import type { SearchMethod } from "./method.ts";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const settings = {
  seed: "compare-test",
  bootstrap: { replicates: 500, confidence: 0.95 },
};
const ids = Array.from({ length: 50 }, (_, i) => String(i).padStart(2, "0"));

const golden = (sha256 = "fixture"): Golden => ({
  queries: ids.map((id): EvalQuery => ({
    id: `q${id}`,
    type: "label",
    split: "test",
    text: `q${id}`,
    relevant: { [`p${id}`]: 1 },
  })),
  corpus: ids.map((id) => ({ imageId: `p${id}`, title: "", caption: "" })),
  heldOut: new Set(),
  rag: [],
  sha256,
});

const missing = (count: number): SearchMethod => ({
  name: `misses-${count}`,
  inputs: ["text"],
  search: ({ text = "" }) =>
    Number(text.slice(1)) < count ? [] : [{ imageId: `p${text.slice(1)}` }],
});

const run = (count: number, sha256?: string) =>
  evaluate(missing(count), golden(sha256), "test", settings);

const withHand = (): Golden => ({
  ...golden(),
  queries: [
    ...golden().queries,
    ...ids.slice(0, 10).map((id): EvalQuery => ({
      id: `hand:${id}`,
      type: "hand",
      split: "test",
      text: `h${id}`,
      relevant: { [`p${id}`]: 2, [`p${ids[49 - Number(id)]}`]: 0 },
    })),
  ],
});

const runWithHand = (count: number) =>
  evaluate(missing(count), withHand(), "test", settings);

describe("comparing two results files", () => {
  test("an identical file passes with a difference of exactly 0", async () => {
    const base = await run(0);
    const comparison = compareResults(base, base);
    expect(comparison.failed).toBe(false);
    expect(comparison.checked).toMatchObject({
      group: "macro",
      metric: "ndcg@10",
      committed: 1,
      candidate: 1,
      difference: { mean: 0, low: 0, high: 0 },
    });
    expect(comparison.rows).toHaveLength(6);
  });

  test("one query of 50 lost is a drop of exactly 2 points and passes; two lost is 4 points and fails", async () => {
    const base = await run(0);
    const two = compareResults(base, await run(1));
    expect(two.checked.difference.mean).toBeCloseTo(-0.02, 10);
    expect(two.failed).toBe(false);
    const four = compareResults(base, await run(2));
    expect(four.checked.difference.mean).toBeCloseTo(-0.04, 10);
    expect(four.checked.difference.low).toBeLessThan(-0.04);
    expect(four.checked.difference.high).toBeLessThanOrEqual(0);
    expect(four.failed).toBe(true);
  });

  test("a gain never fails, and the rule can name another group, metric and limit", async () => {
    const worse = await run(2);
    expect(compareResults(worse, await run(0)).failed).toBe(false);
    expect(
      compareResults(await run(0), worse, {
        metric: "recall@10",
        group: "label",
        maxDrop: 5,
      }).failed,
    ).toBe(false);
  });

  test("files from another golden build, another part or other queries cannot be compared", async () => {
    const base = await run(0);
    expect(() => compareResults(base, { ...base, goldenSha256: "x" })).toThrow(
      IncompatibleResults,
    );
    expect(() => compareResults(base, { ...base, split: "tune" })).toThrow(
      IncompatibleResults,
    );
    const fewer = Object.fromEntries(
      Object.entries(base.perQuery.label ?? {}).slice(1),
    );
    expect(() =>
      compareResults(base, { ...base, perQuery: { label: fewer } }),
    ).toThrow(IncompatibleResults);
    expect(() =>
      compareResults(base, base, {
        metric: "ndcg@10",
        group: "image",
        maxDrop: 2,
      }),
    ).toThrow(IncompatibleResults);
  });
});

describe("comparing files that hold hand-checked groups", () => {
  test("a file with hand groups compared with itself passes the default macro rule with a difference of exactly 0, and the macro is the label group alone", async () => {
    const base = await runWithHand(0);
    expect(Object.keys(base.perQuery).sort()).toEqual(["hand-text", "label"]);
    expect(base.macro.groups).toEqual(["label"]);
    const comparison = compareResults(base, base);
    expect(comparison.failed).toBe(false);
    expect(comparison.checked).toMatchObject({
      group: "macro",
      committed: 1,
      candidate: 1,
      difference: { mean: 0, low: 0, high: 0 },
    });
    expect(comparison.rows.map((row) => row.group)).toContain("hand-text");
  });

  test("a drop on a macro group fails as before, and a hand group can still be compared by name", async () => {
    const comparison = compareResults(
      await runWithHand(0),
      await runWithHand(2),
    );
    expect(comparison.checked.difference.mean).toBeCloseTo(-0.04, 10);
    expect(comparison.failed).toBe(true);
    const hand = compareResults(await runWithHand(0), await runWithHand(2), {
      metric: "ndcg@10",
      group: "hand-text",
      maxDrop: 2,
    });
    expect(hand.checked.difference.mean).toBeCloseTo(-0.2, 10);
    expect(hand.failed).toBe(true);
  });

  test("two files whose macro groups differ still cannot be compared on the macro", async () => {
    const base = await runWithHand(0);
    expect(() =>
      compareResults(base, {
        ...base,
        macro: { ...base.macro, groups: ["label", "image"] },
      }),
    ).toThrow(IncompatibleResults);
  });
});

describe("pairs", () => {
  const varied: SearchMethod = {
    name: "varied",
    inputs: ["text"],
    search: ({ text = "" }) => {
      const index = Number(text.slice(1));
      if (index % 7 === 0) return [];
      return [
        ...Array.from({ length: index % 10 }, (_, rank) => ({
          imageId: `x${rank}`,
        })),
        { imageId: `p${text.slice(1)}` },
      ];
    },
  };
  const shifted = (
    results: RetrievalResults,
    by: number,
  ): RetrievalResults => ({
    ...results,
    perQuery: Object.fromEntries(
      Object.entries(results.perQuery).map(([group, values]) => [
        group,
        Object.fromEntries(
          Object.entries(values).map(([id, value]) => [
            id,
            value && value.map((metric) => metric + by),
          ]),
        ),
      ]),
    ),
  });

  test("a run whose values vary per query, compared with itself, gives 0 [0, 0] on every row", async () => {
    const base = await evaluate(varied, golden(), "test", settings);
    const ndcg = Object.values(base.perQuery.label ?? {}).map(
      (value) => value?.[1],
    );
    expect(new Set(ndcg).size).toBeGreaterThan(5);
    for (const row of compareResults(base, base).rows) {
      expect(row.difference, `${row.group} ${row.metric}`).toEqual({
        mean: 0,
        low: 0,
        high: 0,
      });
    }
  });

  test("the same run against a copy shifted up by 0.1 on every query gives 10 [10, 10] points on every row", async () => {
    const base = await evaluate(varied, golden(), "test", settings);
    for (const row of compareResults(base, shifted(base, 0.1)).rows) {
      expect(row.difference, `${row.group} ${row.metric}`).toEqual({
        mean: 0.1,
        low: 0.1,
        high: 0.1,
      });
    }
  });
});

describe("the compare command", () => {
  const command = (...args: string[]) =>
    spawnSync(process.execPath, ["evals/harness/cli.ts", "compare", ...args], {
      cwd: repository,
      encoding: "utf8",
    });

  test("exits 0 on an equal file, 1 on a drop of more than two points and 2 on files it cannot compare or cannot read", async () => {
    const directory = await mkdtemp(join(tmpdir(), "evals-compare-"));
    const write = async (name: string, value: unknown) => {
      const path = join(directory, name);
      await writeFile(path, JSON.stringify(value));
      return path;
    };
    const base = await write("base.json", await run(0));
    const dropped = await write("dropped.json", await run(2));
    const other = await write("other.json", await run(0, "another build"));

    const equal = command(base, base);
    expect(equal.status, equal.stderr).toBe(0);
    expect(equal.stdout).toContain("macro");

    const drop = command(base, dropped);
    expect(drop.status, drop.stderr).toBe(1);
    expect(drop.stdout).toContain("-4.00");

    expect(command(base, dropped, "--max-drop", "5").status).toBe(0);
    expect(command(base, other).status).toBe(2);
    expect(command(base).status).toBe(2);

    const hand = await write("hand.json", await runWithHand(0));
    const handDropped = await write("hand-dropped.json", await runWithHand(2));
    const handEqual = command(hand, hand);
    expect(handEqual.status, handEqual.stderr).toBe(0);
    expect(handEqual.stdout).toContain("macro: 0.00 points");
    expect(command(hand, handDropped).status).toBe(1);
    expect(command(hand, hand, "--group", "hand-text").status).toBe(0);
    const otherMacro = await write("other-macro.json", {
      ...(await runWithHand(0)),
      macro: { groups: ["label", "image"], metrics: null },
    });
    expect(command(hand, otherMacro).status).toBe(2);

    const broken = join(directory, "broken.json");
    await writeFile(broken, "{ not json");
    for (const unreadable of [join(directory, "missing.json"), broken]) {
      const result = command(base, unreadable);
      expect(result.status, unreadable).toBe(2);
      expect(result.stderr).toContain("cannot compare");
      expect(result.stderr).not.toMatch(/\n\s+at /);
    }
  }, 120_000);
});
