# AGENTS.md

Contact Sheet is built one plan entry at a time. The plan is [docs/plan.md](docs/plan.md); section 7 lists the entries. All documentation is indexed in [docs/README.md](docs/README.md).

## Commands

Use Node 26 and npm.

- Install: `npm ci`
- Lint: `npm run lint`. It runs ESLint, then ESLint again with only `local/no-comments` and with inline configuration ignored, then the guard on search methods (`eslint.methods.config.js`), also with inline configuration ignored, then `prettier --check`. Fix formatting with `npm run format`.
- Type-check (Worker types up to date, then `tsc -b`): `npm run typecheck`
- Test: `npm test`
- Build the front end and the Worker: `npm run build`
- Evals (every registered method and the RAG checks; rewrites `evals/results/` and `docs/evals/results.md`): `npm run evals`. Compare two results files: `npm run evals -- compare <committed.json> <new.json>`.
- Seed the local D1 database and R2 bucket from the committed manifest (applies the migrations first; needs the ingestion's data folder): `npm run seed -- --data <data folder>`. [docs/data-model.md](docs/data-model.md) says what it writes and costs.

After a change to `wrangler.jsonc`, run `WRANGLER_SEND_METRICS=false npx wrangler types` and commit `worker-configuration.d.ts`.

Run every Wrangler command with `WRANGLER_SEND_METRICS=false`, as the `typecheck` script and CI do. `send_metrics: false` in `wrangler.jsonc` does not stop `wrangler types` or the `autoconfig` events of `wrangler deploy --dry-run` from sending telemetry.

## Layout

- `worker/`: the Cloudflare Worker (Hono) that answers `/api/*`. `worker/test/` holds the tests that run it on the local `workerd` runtime through Wrangler's `createTestHarness`; they run in Node and are type-checked by `tsconfig.node.json`.
- `migrations/`: the D1 schema as SQL migrations, applied in order by Wrangler.
- `seed/`: the seed of the local database and bucket (`npm run seed`) and its tests.
- `src/`: the React single-page application, served as Workers static assets.
- `qa/browser/`: the end-to-end checks of entry 7, run by the CI job `browser` on every pull request: `cdp.ts` drives a Chrome over its debugging port with Node's own WebSocket (no package), `checks.ts` holds every check and compares pages with the reference pictures in `pictures/`, and `seed.ts` seeds the photos whose pictures are committed. Locally: `npm run build`, `npm run seed:browser` (it replaces the local collection; `--persist-to <folder>` writes elsewhere), serve the build, then `CHROME=<a Chrome binary> npm run test:browser [group…]`, with `BASE` for another address than `vite preview`'s. [docs/qa/entry-07-browser.md](docs/qa/entry-07-browser.md) says how a picture is updated and what a failed run leaves.
- `eslint-rules/`: the local ESLint rule `no-comments` and its tests, and `method-modules.ts`, the modules the search methods are built from. At the root, `eslint.no-comments.config.js` runs the rule, `eslint.methods.config.js` refuses files, processes, network, packages and the golden set in those modules ([docs/evals/harness.md](docs/evals/harness.md)), and `eslint.config.js` registers the rule and holds the ignores the passes share.
- `ingest/`: the offline dataset ingestion script (`npm run ingest`).
- `evals/golden/`: the golden dataset builder (`npm run golden`), its written inputs (`authored/`) and the files it builds (`data/`).
- `evals/harness/`: the eval harness, metrics, baselines and RAG checks (`npm run evals`); `evals/results/`: the committed results files.
- `evals/hand/`: the hand-checked set's pooling, labelling page and ingest (`npm run evals -- pool`, `npm run evals -- ingest`).
- `docs/`: all documentation.

## Rules for every pull request

1. One plan entry per pull request. Build exactly that entry.
2. No code comments. Make the code say it through names, types and structure. `npm run lint` fails on any comment outside the keep list below.
   - The boundary of the check:
     - Checked: every `.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.mts`, `.cts` and `.tsx` file, `.d.ts` included, by the ESLint rule `local/no-comments` (`eslint-rules/no-comments.ts`). It runs in its own pass (`eslint.no-comments.config.js`) that ignores inline configuration, so no comment can switch it off. The main ESLint pass reports an unused disable directive or an unused inline config as an error.
     - Excluded from ESLint, and only these paths: `node_modules/` at any depth, which ESLint skips by default, and at the repository root the build output `dist/`, the Wrangler folder `.wrangler/` and the generated `worker-configuration.d.ts`. `tsc -b` reads the generated file, and reads a file in any of these folders once a source file imports it. Two tests in `eslint-rules/no-comments.test.ts` close that route for every tracked file except the generated one. The first fails when git tracks a source file under any path ESLint ignores, other than `worker-configuration.d.ts`; it asks ESLint which paths it ignores, and fails if git gives no answer. The second fails when a source file on disk is not linted, outside the root `node_modules/`, `dist/` and `.wrangler/` and the generated file. A new output folder or generated file goes into the ignores of `eslint.config.js` and into the excludes of the second test; a generated file also goes into the exception of the first test and into `.prettierignore` and `.gitattributes`.
     - Not checked: HTML, CSS, Markdown, JSON, JSON Lines and JSON with comments (`tsconfig*.json`, `wrangler.jsonc`), YAML and every other file type. That covers the SQL of `migrations/`, `index.html`, `src/styles/tokens.css`, the mock-ups and `mockups.css` in `docs/design/mockups/`, and the template and inline `<style>` of `evals/hand/page.html`, whose script is built from the checked `evals/hand/page.ts` and `evals/hand/labels.ts`. None holds a comment today. A change that adds code to such files either extends the check to them or keeps them free of comments.
     - Left to the reviewer's eye: whether a plain comment kept by its link states a rule of a dependency, platform, vendor or protocol (narration, a JSX comment or commented-out code that carries an allowed link passes lint); the wording of a doc comment and of a suppression's reason; that a block `eslint-disable` is closed by its `eslint-enable`; a string passed to a function, assigned to a name, cast with `as` or tagged (`String.raw`), or used in a test that is not constant, such as `if (ready && "…") { … }` (the main pass's `no-constant-condition` refuses `if ("…")`); JSX used as a statement; an environment docblock in the middle of a plain comment kept by its link, which Vitest reads anywhere in a file as `@vitest-environment` or `@jest-environment` (only the `node` environment is installed today); a project's own `.d.ts` files, which `tsc` does not type-check because `skipLibCheck` is on; and comments in the file types not checked.
     - `npm run typecheck` on its own still honours `@ts-ignore` and `@ts-nocheck`; only the `lint` job refuses them, so the refusal holds while `main` requires `lint`.
   - The rule sorts each comment into exactly one kind, in this order, and applies only that kind's rule. A link never keeps a directive, a licence comment or a doc comment.
     1. Tool directive: a shebang, a `/*! … */` block, a `///` comment, a comment that mentions `@ts-` or `@jsx` anywhere and in any letter case, as TypeScript reads pragma names, or a comment with a line that starts with `eslint`, `global`, `globals`, `exported`, `jshint`, `jslint`, `istanbul`, `c8`, `v8`, `prettier-ignore`, `@vitest-environment`, `@vite-ignore`, `@flow`, `@license`, `@preserve`, `#__`, `@__` or `webpack`. Allowed only in these exact forms, each with a reason and never naming `local/no-comments`: `// eslint-disable-next-line <rules> -- <reason>`, `// eslint-disable-line <rules> -- <reason>`, `/* eslint-disable <rules> -- <reason> */` with its `/* eslint-enable <rules> */`, and `// @ts-expect-error <reason>`. Separate rule names with `, `. Every other directive is refused outright: a blanket `eslint-disable` or `eslint-enable`, any `/* eslint … */` inline config, `eslint-env`, `global`, `exported`, `@ts-ignore` (write `// @ts-expect-error <reason>`), `@ts-nocheck`, `@ts-check`, triple-slash directives (use `types` or `lib` in a `tsconfig*.json`), `prettier-ignore`, `@vitest-environment` (use `test.projects` in `vitest.config.ts`), JSX pragmas, coverage hints, bundler annotations, shebangs and `/*!` blocks.
     2. Licence comment: its first line starts with `SPDX-License-Identifier` or `Copyright`. Kept only in the leading comment block of a file, and only if every line is exactly `SPDX-License-Identifier: MIT`, `SPDX-License-Identifier: Apache-2.0`, or `Copyright`, an optional `(c)`, a year or a range of years, and `Kane Nguyen`, the holder in `LICENSE`, with nothing after it.
     3. Doc comment `/** … */`: kept only directly before `export` with a declaration, or before `export default`, and never in a test file (`*.test.*`, `*.spec.*`, `*.test-d.*`, or a file under `__tests__/`).
     4. Plain comment, which is every other comment: kept only if it holds a link as a whole whitespace-separated token `https://<host>/<path>`, where the host is exactly one of `documentationHosts` in `eslint-rules/no-comments.ts`: the documentation of the tools and platform in use. Add a host there when a new dependency needs one. An RFC counts only as `https://www.rfc-editor.org/rfc/rfc<number>` or `https://datatracker.ietf.org/doc/html/rfc<number>`, with at most a `#section-<number>` fragment such as `#section-4.1`. On GitHub, only an issue or pull request of this repository counts: `https://github.com/KaneNguyen03/contact-sheet/issues/<number>` or `/pull/<number>`, with at most an `#issuecomment-<number>` or `#pullrequestreview-<number>` fragment.
   - A statement used as a comment counts as a comment: an expression statement that holds a string or template literal and nothing else but literals, operators, `void`, `typeof`, `await` and member calls on them, such as `"…";`, `void "…";` or `` `…`.trim(); ``.

3. Title: `type(scope): subject`. Body: at most 40 lines, with these `##` headings in this order, empty ones dropped: `Why`, `What changed`, `Scope`, `Tradeoffs`, `Blast Radius`, `Verification`. Put long logs in a pull request comment and link them.
4. Nothing internal in public: no private server address or port, private link, machine name or credential in code, a commit message, a pull request, a comment or a saved log. Every pushed commit is public for good.
5. Keep test logs under `docs/qa/` or as CI artefacts.
6. CI runs the jobs `lint`, `types`, `test`, `evals` and `browser`. All must pass.
