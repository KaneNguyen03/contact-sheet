import { createHash } from "node:crypto";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";
import {
  parseJsonLines,
  verifyManifest,
  type ManifestRow,
} from "./manifest.ts";
import { downloadPhotos, fetchImage, outputPaths } from "./photos.ts";
import { selectCandidates, type Candidate } from "./select.ts";
import { fetchSources, splits, type Split } from "./sources.ts";
import { themeTiers } from "./theme.ts";

const usage = `Usage: npm run ingest -- <step> --data <folder outside the repository> [options]

Steps, in order:
  sources   read the published metadata into <data>/sources
  select    write every fitting photo, in selection order, to <data>/candidates.jsonl
  photos    download, resize and record photos until --target are written
  verify    check every manifest row's attribution and file hash

Options:
  --splits     comma-separated, from ${splits.join(", ")} (default: all)
  --seed       selection order seed (default: contact-sheet)
  --target     photos to write (default: 4000)
  --manifest   manifest to verify (default: <data>/manifest.jsonl)`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    data: { type: "string" },
    splits: { type: "string", default: splits.join(",") },
    seed: { type: "string", default: "contact-sheet" },
    target: { type: "string", default: "4000" },
    manifest: { type: "string" },
  },
});

const [step] = positionals;
if (!values.data || !step) {
  console.error(usage);
  process.exit(2);
}

const repository = resolve(import.meta.dirname, "..");
const dataDir = resolve(values.data);
if (dataDir === repository || dataDir.startsWith(repository + sep)) {
  throw new Error("--data must be outside the repository");
}

const chosenSplits = values.splits.split(",").map((name) => {
  if (!splits.includes(name as Split)) throw new Error(`unknown split ${name}`);
  return name as Split;
});
const target = Number(values.target);
if (!Number.isInteger(target) || target < 1) {
  throw new Error("--target must be a positive whole number");
}
const removedListPath = "docs/data/removed-image-ids.txt";
const sourcesDir = join(dataDir, "sources");
const candidatesPath = join(dataDir, "candidates.jsonl");
const paths = outputPaths(dataDir);
sharp.concurrency(1);

function themeClassCounts(
  rows: readonly ManifestRow[],
): Record<string, number> {
  const counts: Record<string, number> = {};
  const themeIds = new Set(
    themeTiers
      .flatMap((tier) => tier.requiresOneOfEach.flat())
      .map((label) => label.id),
  );
  for (const row of rows) {
    for (const label of row.labels) {
      if (themeIds.has(label.id))
        counts[label.name] = (counts[label.name] ?? 0) + 1;
    }
  }
  return Object.fromEntries(
    Object.entries(counts).sort(([, a], [, b]) => b - a),
  );
}

function tierCounts(rows: readonly Candidate[]): Record<string, number> {
  return Object.fromEntries(
    themeTiers.map((tier, index) => [
      tier.name,
      rows.filter((row) => row.tier === index + 1).length,
    ]),
  );
}

async function folderBytes(folder: string): Promise<number> {
  let total = 0;
  for (const name of await readdir(folder))
    total += (await stat(join(folder, name))).size;
  return total;
}

switch (step) {
  case "sources": {
    const records = await fetchSources(sourcesDir, chosenSplits);
    console.log(JSON.stringify(records, null, 2));
    break;
  }
  case "select": {
    const removedList = await readFile(
      join(repository, removedListPath),
      "utf8",
    ).catch(() => "");
    const { candidates, counts } = await selectCandidates(sourcesDir, {
      splits: chosenSplits,
      seed: values.seed,
      removedOnRequest: new Set(
        removedList
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean),
      ),
    });
    const text = candidates
      .map((candidate) => `${JSON.stringify(candidate)}\n`)
      .join("");
    await writeFile(candidatesPath, text);
    console.log(
      JSON.stringify(
        {
          candidates: candidates.length,
          sha256: createHash("sha256").update(text).digest("hex"),
          perTier: tierCounts(candidates),
          ...counts,
        },
        null,
        2,
      ),
    );
    break;
  }
  case "photos": {
    const started = Date.now();
    const candidates = parseJsonLines<Candidate>(
      await readFile(candidatesPath, "utf8"),
    );
    const { rows, failures } = await downloadPhotos(candidates, {
      dataDir,
      target,
      concurrency: 4,
      pauseMs: 1_000,
      fetch: fetchImage,
    });
    console.log(
      JSON.stringify(
        {
          photos: rows.length,
          failuresReplaced: failures.length,
          failureReasons: Object.fromEntries(
            [...new Set(failures.map((failure) => failure.reason))].map(
              (reason) => [
                reason,
                failures.filter((failure) => failure.reason === reason).length,
              ],
            ),
          ),
          photoBytes: await folderBytes(paths.photos),
          secondsThisRun: Math.round((Date.now() - started) / 1000),
          perTier: tierCounts(rows),
          perThemeClass: themeClassCounts(rows),
        },
        null,
        2,
      ),
    );
    break;
  }
  case "verify": {
    const manifestPath = values.manifest
      ? resolve(values.manifest)
      : paths.manifest;
    const rows = parseJsonLines<ManifestRow>(
      await readFile(manifestPath, "utf8"),
    );
    const problems = await verifyManifest(rows, paths.photos);
    for (const problem of problems) console.error(problem);
    console.log(`${rows.length} rows, ${problems.length} problems`);
    process.exitCode = problems.length > 0 ? 1 : 0;
    break;
  }
  default:
    console.error(usage);
    process.exit(2);
}
