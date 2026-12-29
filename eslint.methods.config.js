import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";
import { methodModules } from "./eslint-rules/method-modules.ts";
import { ignores } from "./eslint.config.js";

const blind =
  "A search method must not read the golden set, the manifest or the vocabulary (docs/evals/harness.md).";

const sealed =
  "A search method reaches no file, process, network or package: it imports its sibling modules, node:sqlite and node:crypto only.";

export default defineConfig(ignores, {
  files: methodModules,
  languageOptions: { parser: tseslint.parser },
  linterOptions: { noInlineConfig: true },
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          {
            regex: "^(?!\\.{1,2}/|node:sqlite$|node:crypto$)",
            message: sealed,
          },
          {
            regex: "(^|/)(golden/(?!text\\.ts$)|data/|manifest|vocabulary)",
            message: blind,
          },
        ],
      },
    ],
    "no-restricted-globals": [
      "error",
      ...[
        "process",
        "require",
        "module",
        "global",
        "globalThis",
        "fetch",
        "XMLHttpRequest",
        "WebSocket",
        "Worker",
        "WebAssembly",
        "Function",
        "eval",
        "Deno",
        "Bun",
      ].map((name) => ({ name, message: sealed })),
    ],
    "no-restricted-syntax": [
      "error",
      { selector: "ImportExpression", message: sealed },
      { selector: "TSImportEqualsDeclaration", message: sealed },
      { selector: "MetaProperty", message: sealed },
      {
        selector:
          "MemberExpression[property.name=/^(getBuiltinModule|binding|dlopen|mainModule|constructor)$/]",
        message: sealed,
      },
      {
        selector:
          "ImportDeclaration[source.value='node:sqlite'] > :matches(ImportDefaultSpecifier, ImportNamespaceSpecifier, ImportSpecifier:not([imported.name='DatabaseSync'][local.name='DatabaseSync']))",
        message: "From node:sqlite a search method takes DatabaseSync only.",
      },
      {
        selector:
          "NewExpression[callee.name='DatabaseSync']:not([arguments.length=1][arguments.0.value=':memory:'])",
        message:
          "A search method's database lives in memory: new DatabaseSync(':memory:').",
      },
      {
        selector: "Literal[value=/\\battach\\b/i]",
        message: "A search method's database attaches no file.",
      },
      {
        selector: "TemplateElement[value.raw=/\\battach\\b/i]",
        message: "A search method's database attaches no file.",
      },
    ],
  },
});
