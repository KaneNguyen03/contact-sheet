import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { format } from "prettier";
import type { SplitName } from "../golden/queries.ts";
import { randomBaseline, wordOverlapBaseline } from "./baselines.ts";
import { compareResults, defaultRule } from "./compare.ts";
import {
  defaultBootstrap,
  evalSeed,
  loadGolden,
  runMethod,
  scorePart,
  type RetrievalResults,
} from "./harness.ts";
import { metricNames, type MetricName } from "./metrics.ts";
import {
  checkRag,
  faithfulAnswerer,
  obedientAnswerer,
  type RagResults,
} from "./rag-checks.ts";
import { comparisonMarkdown, resultsMarkdown } from "./report.ts";

const usage = `Usage: npm run evals -- [command]

Commands:
  run       (the default) score both baselines and both fake answerers on
            both parts; write evals/results/ and docs/evals/results.md
  compare <committed.json> <new.json> [--metric ndcg@10] [--group macro] [--max-drop 2]
            exit 1 when the new file is more than --max-drop points below the
            committed one on that metric and group, 2 when the files cannot
            be read or compared`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    metric: { type: "string", default: defaultRule.metric },
    group: { type: "string", default: defaultRule.group },
    "max-drop": { type: "string", default: String(defaultRule.maxDrop) },
  },
});
const [command = "run", ...paths] = positionals;
const repository = resolve(import.meta.dirname, "../..");
const resultsDir = join(repository, "evals/results");
const splits: readonly SplitName[] = ["tune", "test"];

const hash = (text: string) => createHash("sha256").update(text).digest("hex");

async function run() {
  const started = new Date();
  const durations: Record<string, number> = {};
  const golden = await loadGolden(repository);
  const outputs: Record<string, string> = {};
  const retrieval: RetrievalResults[] = [];
  const rag: RagResults[] = [];
  const timed = async <T>(name: string, work: () => Promise<T> | T) => {
    const start = performance.now();
    const value = await work();
    durations[name] = Math.round(performance.now() - start);
    outputs[name] = await format(JSON.stringify(value), { parser: "json" });
    return value;
  };

  for (const factory of [randomBaseline, wordOverlapBaseline]) {
    const method = factory(golden.corpus, evalSeed);
    const start = performance.now();
    const rankings = await runMethod(method, golden, evalSeed);
    durations[`${method.name} run`] = Math.round(performance.now() - start);
    for (const split of splits) {
      retrieval.push(
        await timed(`${method.name}.${split}.json`, () =>
          scorePart(method, rankings, golden, split, {
            seed: evalSeed,
            bootstrap: defaultBootstrap,
          }),
        ),
      );
    }
  }
  for (const [name, answerer] of [
    ["faithful", faithfulAnswerer],
    ["obedient", obedientAnswerer],
  ] as const) {
    for (const split of splits) {
      rag.push(
        await timed(`rag-${name}.${split}.json`, () =>
          checkRag(name, answerer, golden.rag, split, golden.sha256),
        ),
      );
    }
  }

  await mkdir(resultsDir, { recursive: true });
  for (const [name, text] of Object.entries(outputs)) {
    await writeFile(join(resultsDir, name), text);
    console.log(`${hash(text)}  evals/results/${name}`);
  }
  const page = await format(resultsMarkdown(golden, retrieval, rag), {
    parser: "markdown",
  });
  await writeFile(join(repository, "docs/evals/results.md"), page);
  console.log(`${hash(page)}  docs/evals/results.md`);
  await writeFile(
    join(resultsDir, "run.json"),
    `${JSON.stringify(
      {
        startedAt: started.toISOString(),
        node: process.version,
        durationsMs: durations,
      },
      null,
      2,
    )}\n`,
  );
}

async function compare() {
  const [committedPath, candidatePath] = paths;
  const maxDrop = Number(values["max-drop"]);
  if (
    !committedPath ||
    !candidatePath ||
    !metricNames.includes(values.metric as MetricName) ||
    !Number.isFinite(maxDrop)
  ) {
    console.error(usage);
    process.exit(2);
  }
  const read = async (path: string) => {
    try {
      return JSON.parse(await readFile(path, "utf8")) as RetrievalResults;
    } catch (error) {
      throw new Error(`cannot read ${path}: ${(error as Error).message}`, {
        cause: error,
      });
    }
  };
  try {
    const comparison = compareResults(
      await read(committedPath),
      await read(candidatePath),
      { metric: values.metric as MetricName, group: values.group, maxDrop },
    );
    console.log(comparisonMarkdown(comparison));
    const { checked } = comparison;
    console.log(
      `\n${checked.metric} of ${checked.group}: ${(checked.difference.mean * 100).toFixed(2)} points; the limit is a drop of more than ${maxDrop}. ${comparison.failed ? "FAILED" : "passed"}`,
    );
    process.exitCode = comparison.failed ? 1 : 0;
  } catch (error) {
    console.error(
      `cannot compare: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 2;
  }
}

switch (command) {
  case "run":
    await run();
    break;
  case "compare":
    await compare();
    break;
  default:
    console.error(usage);
    process.exit(2);
}
