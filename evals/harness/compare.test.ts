import { spawnSync } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { compareResults, IncompatibleResults } from "./compare.ts";
import { evaluate, type EvalQuery, type Golden } from "./harness.ts";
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

describe("the compare command", () => {
  const command = (...args: string[]) =>
    spawnSync(process.execPath, ["evals/harness/cli.ts", "compare", ...args], {
      cwd: repository,
      encoding: "utf8",
    });

  test("exits 0 on an equal file, 1 on a drop of more than two points and 2 on files it cannot compare", async () => {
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
  }, 60_000);
});
