import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";
import noComments from "./eslint-rules/no-comments.ts";

export default defineConfig(
  globalIgnores(["dist/", ".wrangler/", "worker-configuration.d.ts"]),
  js.configs.recommended,
  tseslint.configs.strict,
  {
    plugins: { local: { rules: { "no-comments": noComments } } },
    rules: { "local/no-comments": "error" },
    linterOptions: { reportUnusedDisableDirectives: "error" },
  },
);
