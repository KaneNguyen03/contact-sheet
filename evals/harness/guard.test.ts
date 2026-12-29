import { ESLint } from "eslint";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { methodModules } from "../../eslint-rules/method-modules.ts";

const repository = resolve(import.meta.dirname, "../..");
const guard = new ESLint({ overrideConfigFile: "eslint.methods.config.js" });

const refusals = async (code: string, filePath = "evals/harness/keyword.ts") =>
  (await guard.lintText(code, { filePath }))
    .flatMap((result) => result.messages)
    .filter((message) => message.severity === 2)
    .map((message) => `${message.ruleId}: ${message.message}`);

const memory = 'import { DatabaseSync } from "node:sqlite";\n';

describe("the guard on search methods", { timeout: 30_000 }, () => {
  it.each([
    ["the file system", 'import { readFileSync } from "node:fs";\n'],
    ["the file system's promises", 'import { readFile } from "fs/promises";\n'],
    ["a child process", 'import { execSync } from "node:child_process";\n'],
    ["require", 'import { createRequire } from "node:module";\n'],
    ["a package", 'import sharp from "sharp";\n'],
    [
      "the golden labels",
      'import { labelQueries } from "../golden/labels.ts";\n',
    ],
    [
      "the vocabulary",
      'import { vocabulary } from "../golden/vocabulary.ts";\n',
    ],
    [
      "the golden set's data",
      'import queries from "../golden/data/queries.jsonl";\n',
    ],
    ["the manifest", 'import rows from "../../docs/data/manifest.jsonl";\n'],
    [
      "the seed's manifest reader",
      'import { readManifest } from "../../seed/manifest.ts";\n',
    ],
    [
      "a re-export of the golden set",
      'export { words } from "../golden/paraphrases.ts";\n',
    ],
    ["a dynamic import", 'export const fs = await import("node:fs");\n'],
    ["a TypeScript require", 'import fs = require("fs");\nexport { fs };\n'],
    ["process", 'export const fs = process.getBuiltinModule("node:fs");\n'],
    ["globalThis", "export const p = globalThis.process;\n"],
    ["fetch", 'export const page = await fetch("https://example.com/q");\n'],
    ["import.meta", "export const here = import.meta.dirname;\n"],
    [
      "a function built from text",
      'export const p = (() => 0).constructor("return process")();\n',
    ],
    [
      "a database opened on a file",
      `${memory}export const db = new DatabaseSync("evals/golden/data/x.sqlite");\n`,
    ],
    [
      "a database renamed to dodge the check",
      'import { DatabaseSync as Db } from "node:sqlite";\nexport const db = new Db("x.sqlite");\n',
    ],
    [
      "the whole of node:sqlite",
      'import * as sqlite from "node:sqlite";\nexport const db = new sqlite.DatabaseSync("x");\n',
    ],
    [
      "an attached database file",
      `${memory}const db = new DatabaseSync(":memory:");\ndb.exec("ATTACH DATABASE 'x.sqlite' AS x");\n`,
    ],
    [
      "an inline config that turns the guard off",
      '/* eslint no-restricted-imports: "off" */\nimport { readFileSync } from "node:fs";\nexport { readFileSync };\n',
    ],
    [
      "a disable comment with a reason",
      '// eslint-disable-next-line no-restricted-imports -- only this once\nimport { readFileSync } from "node:fs";\nexport { readFileSync };\n',
    ],
  ])("refuses %s in a method module", async (_, code) => {
    expect(await refusals(code)).not.toEqual([]);
  });

  it("guards the shared search module as it guards the methods", async () => {
    expect(
      await refusals(
        'import { readFileSync } from "node:fs";\n',
        "worker/keyword.ts",
      ),
    ).not.toEqual([]);
  });

  it("lets every method module as committed pass", async () => {
    const results = await guard.lintFiles(methodModules);
    expect(
      results.flatMap((result) =>
        result.messages.map(
          (message) =>
            `${relative(repository, result.filePath)}:${message.line} ${message.message}`,
        ),
      ),
    ).toEqual([]);
    expect(
      results.map((result) => relative(repository, result.filePath)).sort(),
    ).toEqual([...methodModules].sort());
  });

  it("covers every module the registered methods are built from, and nothing they import is outside it", () => {
    const reached = new Set<string>();
    const builtins = new Set<string>();
    const visit = (path: string) => {
      if (reached.has(path)) return;
      reached.add(path);
      const source = readFileSync(join(repository, path), "utf8");
      for (const [, specifier = ""] of source.matchAll(
        /(?:^|\n)\s*(?:import|export)\b[^;]*?from\s*["']([^"']+)["']|(?:^|\n)\s*import\s*["']([^"']+)["']/g,
      )) {
        if (!specifier.startsWith(".")) {
          builtins.add(specifier);
          continue;
        }
        const target = relative(
          repository,
          resolve(repository, dirname(path), specifier),
        );
        expect(existsSync(join(repository, target)), target).toBe(true);
        visit(target);
      }
    };
    visit("evals/harness/methods.ts");
    expect([...reached].sort()).toEqual([...methodModules].sort());
    expect([...builtins].sort()).toEqual(["node:crypto", "node:sqlite"]);
  });
});
