import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { parseJsonLines, type ManifestRow } from "../../ingest/manifest.ts";
import {
  buildGolden,
  defaultRules,
  goldenFiles,
  GoldenProblems,
  goldenSeed,
  handCheckedFile,
  holdOut,
} from "./build.ts";
import { countsFromFiles, countsMarkdown } from "./counts.ts";
import type { HandCheckedQuery } from "./hand.ts";
import { paraphraseSources, type AuthoredParaphrase } from "./paraphrases.ts";
import type { AuthoredRagItem } from "./rag.ts";
import { vocabulary } from "./vocabulary.ts";

const usage = `Usage: npm run golden -- <command>

Commands:
  build     write the golden dataset files to evals/golden/data/ and print their counts
  check     rebuild and fail if any committed file differs
  sources   print the photos chosen for paraphrasing, with title and caption, as JSON Lines`;

const { positionals } = parseArgs({ allowPositionals: true });
const [command] = positionals;

const repository = resolve(import.meta.dirname, "../..");
const dataDir = join(repository, "evals/golden/data");
const readText = (path: string) =>
  readFile(join(repository, path), "utf8").catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return "";
    throw error;
  });

const manifest = parseJsonLines<ManifestRow>(
  await readText("docs/data/manifest.jsonl"),
);
const inputs = {
  manifest,
  vocabulary,
  paraphrases: parseJsonLines<AuthoredParaphrase>(
    await readText("evals/golden/authored/paraphrases.jsonl"),
  ),
  rag: parseJsonLines<AuthoredRagItem>(
    await readText("evals/golden/authored/rag.jsonl"),
  ),
  handChecked: parseJsonLines<HandCheckedQuery>(
    await readText("evals/golden/authored/hand-checked.jsonl"),
  ),
  seed: goldenSeed,
};
const builtFiles = [...goldenFiles, handCheckedFile] as const;

const hash = (text: string) => createHash("sha256").update(text).digest("hex");

function build() {
  try {
    return buildGolden(inputs).files;
  } catch (error) {
    if (!(error instanceof GoldenProblems)) throw error;
    for (const problem of error.problems) console.error(problem);
    console.error(`${error.problems.length} problems`);
    process.exit(1);
  }
}

switch (command) {
  case "build": {
    const files = build();
    await mkdir(dataDir, { recursive: true });
    for (const name of builtFiles) {
      const text = files[name];
      if (text === undefined) {
        await rm(join(dataDir, name), { force: true });
        continue;
      }
      await writeFile(join(dataDir, name), text);
      console.log(`${hash(text)}  ${name}`);
    }
    console.log(`\n${countsMarkdown(countsFromFiles(files))}`);
    break;
  }
  case "check": {
    const files = build();
    const stale: string[] = [];
    for (const name of builtFiles) {
      if (
        (await readText(`evals/golden/data/${name}`)) !== (files[name] ?? "")
      ) {
        stale.push(name);
      }
    }
    for (const name of stale) console.error(`differs: ${name}`);
    console.log(
      stale.length === 0
        ? "every committed file matches a fresh build"
        : `${stale.length} files differ; run npm run golden -- build`,
    );
    process.exitCode = stale.length === 0 ? 0 : 1;
    break;
  }
  case "sources": {
    const { corpus } = holdOut(inputs);
    for (const row of paraphraseSources(
      corpus,
      defaultRules.paraphrases,
      goldenSeed,
    )) {
      console.log(
        JSON.stringify({
          imageId: row.imageId,
          tier: row.tier,
          title: row.title,
          caption: row.caption,
        }),
      );
    }
    break;
  }
  default:
    console.error(usage);
    process.exit(2);
}
