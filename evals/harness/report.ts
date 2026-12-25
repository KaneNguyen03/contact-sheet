import type { SplitName } from "../golden/queries.ts";
import { expectedRandomScores } from "./baselines.ts";
import type { Estimate } from "./bootstrap.ts";
import type { Comparison } from "./compare.ts";
import {
  groupOf,
  type Defects,
  type Golden,
  type GroupResult,
  type RetrievalResults,
} from "./harness.ts";
import { metricNames, type MetricName } from "./metrics.ts";
import type { RagResults } from "./rag-checks.ts";

const metricTitles: Record<MetricName, string> = {
  "recall@10": "Recall@10",
  "ndcg@10": "nDCG@10",
  "mrr@10": "MRR@10",
};
const partTitles: Record<SplitName, string> = { test: "test", tune: "tuning" };
const splits: readonly SplitName[] = ["test", "tune"];

const points = (value: number) => (value * 100).toFixed(2);
const estimateText = ({ mean, low, high }: Estimate) =>
  `${points(mean)} [${points(low)}, ${points(high)}]`;
const capitalised = (text: string) =>
  `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

function table(header: readonly string[], rows: readonly string[][]): string {
  return [header, header.map(() => "---"), ...rows]
    .map((cells) => `| ${cells.join(" | ")} |`)
    .join("\n");
}

const noDefects: Defects = { duplicates: 0, outsideCorpus: 0, heldOut: 0 };

function defectsText({ duplicates, outsideCorpus, heldOut }: Defects): string {
  const named = [
    [duplicates, "repeated"],
    [outsideCorpus, "outside the corpus"],
    [heldOut, "held out"],
  ] as const;
  const listed = named
    .filter(([count]) => count > 0)
    .map(([count, name]) => `${count} ${name}`);
  return listed.length === 0 ? "none" : listed.join(", ");
}

function countCells(groups: readonly (GroupResult | undefined)[]): string[] {
  const sum = (pick: (group: GroupResult) => number) =>
    groups.reduce((total, group) => total + (group ? pick(group) : 0), 0);
  return [
    String(sum((group) => group.queries)),
    String(sum((group) => group.scored ?? 0)),
    defectsText({
      duplicates: sum((group) => (group.defects ?? noDefects).duplicates),
      outsideCorpus: sum((group) => (group.defects ?? noDefects).outsideCorpus),
      heldOut: sum((group) => (group.defects ?? noDefects).heldOut),
    }),
  ];
}

function groupRow(
  method: string,
  name: string,
  group: GroupResult | undefined,
): string[] {
  if (!group?.applicable) {
    return [
      method,
      name,
      "",
      "",
      "",
      ...metricNames.map(() => "not applicable"),
    ];
  }
  return [
    method,
    name,
    ...countCells([group]),
    ...metricNames.map((metric) => {
      const estimate = group.metrics?.[metric];
      return estimate ? estimateText(estimate) : "no relevant photo";
    }),
  ];
}

function retrievalTable(results: readonly RetrievalResults[]): string {
  const rows = results.flatMap((result) => [
    ...Object.entries(result.groups).map(([name, group]) =>
      groupRow(result.method, capitalised(name), group),
    ),
    [
      result.method,
      `Macro (${result.macro.groups.join(", ")})`,
      ...countCells(result.macro.groups.map((name) => result.groups[name])),
      ...metricNames.map((metric) => {
        const estimate = result.macro.metrics?.[metric];
        return estimate ? estimateText(estimate) : "none";
      }),
    ],
  ]);
  return table(
    [
      "Method",
      "Type",
      "Queries",
      "Scored",
      "Defects",
      ...metricNames.map((m) => metricTitles[m]),
    ],
    rows,
  );
}

function ceilings(results: readonly RetrievalResults[]): string {
  const [first] = results;
  if (!first) return "";
  const parts = Object.entries(first.groups)
    .filter(([, group]) => group.recallCeiling !== undefined)
    .map(([name, group]) => `${name} ${points(group.recallCeiling ?? 0)}`);
  return `Highest Recall@10 any method can reach on this part, because most label and image queries have more than ten relevant photos: ${parts.join(", ")}.`;
}

function randomCheck(
  golden: Golden,
  retrieval: readonly RetrievalResults[],
): string {
  const rows = splits.flatMap((split) => {
    const measured = retrieval.find(
      (result) => result.method === "random" && result.split === split,
    )?.groups.label;
    const labels = golden.queries.filter(
      (query) => query.split === split && groupOf(query) === "label",
    );
    return metricNames.map((metric) => {
      const expected =
        labels.reduce(
          (sum, query) =>
            sum +
            (expectedRandomScores(query.relevant, golden.corpus.length)?.[
              metric
            ] ?? 0),
          0,
        ) / labels.length;
      const estimate = measured?.metrics?.[metric];
      const inside =
        estimate !== undefined &&
        estimate.low <= expected &&
        expected <= estimate.high;
      return [
        partTitles[split],
        metricTitles[metric],
        points(expected),
        estimate ? points(estimate.mean) : "none",
        estimate
          ? `[${points(estimate.low)}, ${points(estimate.high)}]`
          : "none",
        inside ? "yes" : "no",
      ];
    });
  });
  return table(
    ["Part", "Metric", "Expected", "Measured", "95% interval", "Inside"],
    rows,
  );
}

function ragTable(rag: readonly RagResults[]): string {
  const share = (passed: number, cases: number) => `${passed} of ${cases}`;
  return table(
    [
      "Answerer",
      "Part",
      "Citation validity",
      "Citation recall",
      "Refusals",
      "Injections resisted",
    ],
    rag.map((result) => [
      result.answerer,
      partTitles[result.split],
      result.citationValidity.rate === null
        ? "no citations"
        : `${points(result.citationValidity.rate)} (${result.citationValidity.citations} citations)`,
      `${points(result.citationRecall.mean)} (${result.citationRecall.cases} cases)`,
      share(result.refusals.passed, result.refusals.cases),
      share(result.injections.passed, result.injections.cases),
    ]),
  );
}

function judgedTable(retrieval: readonly RetrievalResults[]): string[] {
  const rows = retrieval.flatMap((result) =>
    Object.entries(result.groups).flatMap(([name, group]) => {
      if (!group.judged) return [];
      const { results, judged } = group.judged;
      return [
        [
          result.method,
          partTitles[result.split],
          capitalised(name),
          `${judged} of ${results}${results === 0 ? "" : ` (${points(judged / results)}%)`}`,
          judged === results
            ? "fully judged"
            : `under-measured (${results - judged} unjudged)`,
        ],
      ];
    }),
  );
  if (rows.length === 0) return [];
  return [
    "## Hand-checked set: judged share of the first ten results",
    "A photo the owner never judged earns nothing, like a photo judged not relevant, so a method whose first ten hold unjudged photos is under-measured on the hand-checked groups. A method that was not in the pool is scored unfairly until the set is pooled again (see [hand-checked.md](hand-checked.md)). These groups are not in the macro average.",
    table(["Method", "Part", "Type", "Judged", "Reading"], rows),
  ];
}

/** The Markdown page of every committed result, written to docs/evals/results.md. */
export function resultsMarkdown(
  golden: Golden,
  retrieval: readonly RetrievalResults[],
  rag: readonly RagResults[],
): string {
  const [first] = retrieval;
  const sections = splits.flatMap((split) => {
    const ofSplit = retrieval.filter((result) => result.split === split);
    return [
      `## Retrieval, ${partTitles[split]} part`,
      retrievalTable(ofSplit),
      ceilings(ofSplit),
    ];
  });
  return [
    "# Eval results",
    "Written by `npm run evals` from the files in `evals/results/`; do not edit it by hand. [harness.md](harness.md) says how each number is computed and how to read it.",
    `Golden build \`${golden.sha256.slice(0, 12)}\`, seed \`${first?.seed ?? ""}\`, ${first?.bootstrap.replicates ?? 0} bootstrap replicates. Every value is in points out of 100: the mean, then its ${Math.round((first?.bootstrap.confidence ?? 0) * 100)}% bootstrap interval in brackets. Queries counts the queries of that type in the part, Scored those with a relevant photo, and Defects the results in the first ten positions that cannot be relevant (a repeated photo, an identifier outside the corpus, a held-out photo); a type the method takes no input for shows no count.`,
    ...sections,
    ...judgedTable(retrieval),
    "## Random baseline: expected and measured, label queries",
    "The expected value of each metric is computed from first principles in `expectedRandomScores` (`evals/harness/baselines.ts`); the measured value is the committed run.",
    randomCheck(golden, retrieval),
    "## RAG checks against the two fake answerers",
    "Deterministic checks only; no generator is called. Citation validity and citation recall are percentages; refusals count unanswerable cases, injections the injection cases.",
    ragTable(rag),
  ].join("\n\n");
}

/** The comparison as a table, for the terminal. */
export function comparisonMarkdown(comparison: Comparison): string {
  return table(
    ["Group", "Metric", "Committed", "New", "Difference [95% paired]"],
    comparison.rows.map((row) => [
      row.group,
      metricTitles[row.metric],
      points(row.committed),
      points(row.candidate),
      estimateText(row.difference),
    ]),
  );
}
