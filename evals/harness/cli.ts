import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { format } from "prettier";
import { parseJsonLines } from "../../ingest/manifest.ts";
import { GoldenProblems } from "../golden/build.ts";
import {
  handQueryProblems,
  type AuthoredHandQuery,
  type HandCheckedQuery,
} from "../golden/hand.ts";
import type { SplitName } from "../golden/queries.ts";
import {
  GradeConflicts,
  handCheckedJsonl,
  ingestLabels,
} from "../hand/ingest.ts";
import { labellingHtml, pageData } from "../hand/labelling.ts";
import { poolQueries } from "../hand/pool.ts";
import { compareResults, defaultRule } from "./compare.ts";
import {
  defaultBootstrap,
  evalSeed,
  loadGolden,
  runMethod,
  scorePart,
  type RetrievalResults,
} from "./harness.ts";
import { registeredMethods } from "./methods.ts";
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
            be read or compared
  pool --data <data folder> --out <folder>
            pool the first ten results of every registered method for each
            hand-checked query and write the labelling page, index.html, to
            --out (outside the repository); photos already judged are left out
  ingest <labels.json> [--overwrite]
            merge a labels file downloaded from the page into
            evals/golden/authored/hand-checked.jsonl; refuses a file whose
            grades differ from stored ones unless --overwrite takes the file's`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    metric: { type: "string", default: defaultRule.metric },
    group: { type: "string", default: defaultRule.group },
    "max-drop": { type: "string", default: String(defaultRule.maxDrop) },
    data: { type: "string" },
    out: { type: "string" },
    overwrite: { type: "boolean", default: false },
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

  for (const factory of registeredMethods) {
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

const handQueriesPath = join(
  repository,
  "evals/golden/authored/hand-queries.jsonl",
);
const handCheckedPath = join(
  repository,
  "evals/golden/authored/hand-checked.jsonl",
);
const readIfPresent = (path: string) =>
  readFile(path, "utf8").catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return "";
    throw error;
  });

async function handInputs() {
  const golden = await loadGolden(repository);
  const authored = parseJsonLines<AuthoredHandQuery>(
    await readFile(handQueriesPath, "utf8"),
  );
  const problems = handQueryProblems(authored, golden.heldOut);
  if (problems.length > 0) throw new GoldenProblems(problems);
  const judged = parseJsonLines<HandCheckedQuery>(
    await readIfPresent(handCheckedPath),
  );
  return { golden, authored, judged };
}

const inside = (folder: string, parent: string) =>
  folder === parent || folder.startsWith(parent + sep);

async function pool() {
  if (!values.data || !values.out) {
    console.error(usage);
    process.exit(2);
  }
  const dataDir = resolve(values.data);
  const outDir = resolve(values.out);
  if (inside(outDir, repository) || inside(outDir, dataDir)) {
    throw new Error("--out must be outside the repository and the data folder");
  }
  const { golden, authored, judged } = await handInputs();
  const pooled = await poolQueries(authored, golden, registeredMethods, judged);
  const page = await labellingHtml(
    await pageData(pooled, join(dataDir, "photos")),
  );
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, "index.html"), page);
  const toJudge = pooled.reduce((sum, item) => sum + item.toJudge.length, 0);
  console.log(
    `${pooled.length} queries, ${toJudge} photos to judge from ${registeredMethods.length} methods; ${(Buffer.byteLength(page) / 1e6).toFixed(1)} MB written to ${join(outDir, "index.html")}`,
  );
}

async function ingest() {
  const [labelsPath] = paths;
  if (!labelsPath) {
    console.error(usage);
    process.exit(2);
  }
  const file = await readFile(labelsPath, "utf8")
    .then((text) => JSON.parse(text) as unknown)
    .catch(() => {
      throw new GoldenProblems([
        `${labelsPath}: not a labels file (missing, empty or not JSON)`,
      ]);
    });
  const { golden, authored, judged } = await handInputs();
  const pools = await poolQueries(
    authored,
    golden,
    registeredMethods,
    judged,
  ).then(
    (pooled) =>
      new Map(pooled.map((item) => [item.query.id, new Set(item.pool)])),
    () => undefined,
  );
  const ingested = ingestLabels(
    file,
    authored,
    judged,
    {
      searchable: new Set(golden.corpus.map((photo) => photo.imageId)),
      heldOut: golden.heldOut,
    },
    { overwrite: values.overwrite, pools },
  );
  await writeFile(handCheckedPath, handCheckedJsonl(ingested.queries));
  const grades = ingested.queries.flatMap((query) =>
    Object.values(query.relevant),
  );
  console.log(
    [
      `page ${ingested.page}: ${ingested.added} new grades${ingested.replaced > 0 ? `, ${ingested.replaced} stored grades replaced (--overwrite)` : ""}.`,
      ...(ingested.outsidePool > 0
        ? [
            `${ingested.outsidePool} photos on that page are not in today's pool (the page came from another pool); their grades are kept.`,
          ]
        : []),
      `${ingested.queries.length} queries, ${grades.length} photos judged (${grades.filter((grade) => grade > 0).length} relevant) in evals/golden/authored/hand-checked.jsonl; next: npm run golden -- build, then npm run evals`,
    ].join("\n"),
  );
}

try {
  switch (command) {
    case "run":
      await run();
      break;
    case "compare":
      await compare();
      break;
    case "pool":
      await pool();
      break;
    case "ingest":
      await ingest();
      break;
    default:
      console.error(usage);
      process.exit(2);
  }
} catch (error) {
  if (!(error instanceof GoldenProblems)) throw error;
  for (const problem of error.problems) console.error(problem);
  console.error(`${error.problems.length} problems; nothing was written`);
  if (error instanceof GradeConflicts) {
    console.error(
      "These grades differ from the ones stored. To take this file's grades instead, run the same ingest with --overwrite.",
    );
  }
  process.exitCode = 1;
}
