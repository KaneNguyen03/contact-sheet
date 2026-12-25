import { bootstrap, type Estimate } from "./bootstrap.ts";
import { isHandGroup, rounded, type RetrievalResults } from "./harness.ts";
import { metricNames, type MetricName } from "./metrics.ts";

/** The drop that fails a comparison: `metric` of `group` (or `macro`) more than `maxDrop` points lower. */
export interface ComparisonRule {
  readonly metric: MetricName;
  readonly group: string;
  readonly maxDrop: number;
}

/** The rule of plan section 4: macro nDCG@10 more than two points below the committed results. */
export const defaultRule: ComparisonRule = {
  metric: "ndcg@10",
  group: "macro",
  maxDrop: 2,
};

/** Thrown when two results files do not score the same queries the same way. */
export class IncompatibleResults extends Error {}

/** One metric of one group in both files, and the paired bootstrap of new minus committed. */
export interface ComparisonRow {
  readonly group: string;
  readonly metric: MetricName;
  readonly committed: number;
  readonly candidate: number;
  readonly difference: Estimate;
}

/** Every row both files can be compared on, the row the rule checks, and whether it failed. */
export interface Comparison {
  readonly rows: readonly ComparisonRow[];
  readonly checked: ComparisonRow;
  readonly failed: boolean;
}

/**
 * Compares a new results file with a committed one on the queries both
 * scored. Means are recomputed from the per-query values; the interval of
 * each difference is a paired bootstrap over the same queries.
 */
export function compareResults(
  committed: RetrievalResults,
  candidate: RetrievalResults,
  rule: ComparisonRule = defaultRule,
): Comparison {
  const refuse = (reason: string) => {
    throw new IncompatibleResults(reason);
  };
  if (committed.goldenSha256 !== candidate.goldenSha256) {
    refuse("the files come from different golden builds");
  }
  if (committed.split !== candidate.split) {
    refuse(
      `one file scores the ${committed.split} part, the other ${candidate.split}`,
    );
  }
  if (
    committed.cutoff !== candidate.cutoff ||
    committed.perQueryMetrics.join() !== metricNames.join() ||
    candidate.perQueryMetrics.join() !== metricNames.join()
  ) {
    refuse("the files do not score the same metrics");
  }

  const groups = Object.keys(committed.perQuery).filter(
    (group) => candidate.perQuery[group] !== undefined,
  );
  const means = new Map<string, { committed: number[]; candidate: number[] }>();
  const differences = new Map<string, number[][]>();
  for (const group of groups) {
    const before = committed.perQuery[group] ?? {};
    const after = candidate.perQuery[group] ?? {};
    const ids = Object.keys(before);
    if (ids.sort().join() !== Object.keys(after).sort().join()) {
      refuse(`the files score different ${group} queries`);
    }
    const pairs = ids.flatMap((id) => {
      const [a, b] = [before[id], after[id]];
      return a && b ? [{ a, b }] : [];
    });
    if (pairs.length === 0) continue;
    const meanOf = (
      pick: (pair: (typeof pairs)[number]) => readonly number[],
    ) =>
      metricNames.map(
        (_, metric) =>
          pairs.reduce((sum, pair) => sum + (pick(pair)[metric] ?? 0), 0) /
          pairs.length,
      );
    means.set(group, {
      committed: meanOf((pair) => pair.a),
      candidate: meanOf((pair) => pair.b),
    });
    differences.set(
      group,
      pairs.map(({ a, b }) =>
        metricNames.map((_, metric) => (b[metric] ?? 0) - (a[metric] ?? 0)),
      ),
    );
  }

  const drawn = bootstrap(
    differences,
    `${committed.seed}:compare:${committed.split}`,
    committed.bootstrap,
  );
  const row = (
    group: string,
    metric: number,
    before: number,
    after: number,
    difference: Estimate | undefined,
  ): ComparisonRow => ({
    group,
    metric: metricNames[metric] ?? "ndcg@10",
    committed: rounded(before),
    candidate: rounded(after),
    difference: {
      mean: rounded(difference?.mean ?? 0),
      low: rounded(difference?.low ?? 0),
      high: rounded(difference?.high ?? 0),
    },
  });
  const rows = [...means].flatMap(([group, mean]) =>
    metricNames.map((_, metric) =>
      row(
        group,
        metric,
        mean.committed[metric] ?? 0,
        mean.candidate[metric] ?? 0,
        drawn.groups.get(group)?.[metric],
      ),
    ),
  );
  const macroGroups = [...means.keys()].filter((group) => !isHandGroup(group));
  const sameMacro = [committed, candidate].every(
    (results) => results.macro.groups.join() === macroGroups.join(),
  );
  const macro = bootstrap(
    new Map(macroGroups.map((group) => [group, differences.get(group) ?? []])),
    `${committed.seed}:compare:${committed.split}`,
    committed.bootstrap,
  ).macro;
  if (sameMacro && macro) {
    const average = (side: "committed" | "candidate", metric: number) =>
      macroGroups.reduce(
        (sum, group) => sum + (means.get(group)?.[side][metric] ?? 0),
        0,
      ) / macroGroups.length;
    metricNames.forEach((_, metric) =>
      rows.push(
        row(
          "macro",
          metric,
          average("committed", metric),
          average("candidate", metric),
          macro[metric],
        ),
      ),
    );
  }
  const checked = rows.find(
    (each) => each.group === rule.group && each.metric === rule.metric,
  );
  if (!checked) {
    return refuse(
      `both files must score ${rule.metric} on ${rule.group} over the same queries`,
    );
  }
  return {
    rows,
    checked,
    failed: checked.difference.mean < -rule.maxDrop / 100,
  };
}
