import { readFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { getPlatformProxy } from "wrangler";
import { entriesOf } from "./entries.ts";
import { readHeldOut, readManifest, seedable } from "./manifest.ts";
import {
  defaultPhotosPerBatch,
  firstPhotoCostBound,
  seed,
  type SeedBindings,
} from "./store.ts";

const usage = `Usage: npm run seed -- --data <folder outside the repository> [--budget <rows>]

Applies the migrations to the local D1 database, then brings it and the local
R2 bucket to the committed manifest, leaving out the golden dataset's held-out
photos. Pictures are read from <data>/photos/.

Options:
  --budget   rows the run may write before it stops (default: 80000, 80 percent
             of the free plan's 100,000 a day); run again to continue`;

const count = (value: number) => value.toLocaleString("en-US");

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      data: { type: "string" },
      budget: { type: "string", default: "80000" },
    },
  });
  if (!values.data) {
    console.error(usage);
    return 2;
  }
  const repository = resolve(import.meta.dirname, "..");
  const dataDir = resolve(values.data);
  if (dataDir === repository || dataDir.startsWith(repository + sep)) {
    console.error("--data must be outside the repository.");
    return 2;
  }
  const budget = Number(values.budget);
  const smallestBudget = defaultPhotosPerBatch * firstPhotoCostBound;
  if (!Number.isInteger(budget) || budget < smallestBudget) {
    console.error(
      `--budget must be at least ${count(smallestBudget)}: a batch holds up to ${defaultPhotosPerBatch} photos, each assumed to cost up to ${firstPhotoCostBound} rows written, so a smaller budget could never write one.`,
    );
    return 2;
  }

  const started = Date.now();
  const manifest = readManifest(
    await readFile(join(repository, "docs/data/manifest.jsonl"), "utf8"),
  );
  const heldOut = readHeldOut(
    await readFile(
      join(repository, "evals/golden/data/held-out-photos.txt"),
      "utf8",
    ),
  );
  const photos = seedable(manifest.photos, heldOut.ids);
  sharp.concurrency(1);
  const files = await entriesOf(photos, join(dataDir, "photos"));
  const problems = [
    ...manifest.problems,
    ...heldOut.problems,
    ...files.problems,
  ];
  if (problems.length) {
    console.error(
      `The seed wrote nothing. ${count(problems.length)} problems:`,
    );
    for (const problem of problems) console.error(`- ${problem}`);
    return 1;
  }
  console.log(
    `Checked ${count(manifest.photos.length)} manifest lines: ${count(photos.length)} photos to seed, ${count(manifest.photos.length - photos.length)} held out.`,
  );

  const proxy = await getPlatformProxy<SeedBindings>({
    configPath: join(repository, "wrangler.jsonc"),
    persist: true,
    remoteBindings: false,
  });
  try {
    const report = await seed(proxy.env, files.entries, { budget });
    console.log(
      `Photos: ${count(report.added)} added, ${count(report.changed)} changed, ${count(report.unchanged)} unchanged, ${count(report.removed)} removed.`,
    );
    console.log(
      `Pictures: ${count(report.picturesWritten)} written, ${count(report.picturesKept)} kept, ${count(report.picturesRemoved)} removed; ${count(report.listings)} bucket listings.`,
    );
    console.log(
      `D1: ${count(report.rowsWritten)} rows written in ${count(report.batches)} batches, ${count(report.rowsRead)} rows read; at most ${count(report.mostRowsPerPhoto)} rows written per photo in a batch.`,
    );
    console.log(`Took ${count(Math.round((Date.now() - started) / 1000))} s.`);
    if (report.stopped) {
      console.log(
        `Stopped before passing the budget of ${count(budget)} rows written. Run again after 00:00 UTC to continue.`,
      );
      return 3;
    }
    return 0;
  } finally {
    await proxy.dispose();
  }
}

process.exitCode = await main();
