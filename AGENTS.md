# AGENTS.md

Contact Sheet is built one plan entry at a time. The plan is [docs/plan.md](docs/plan.md); section 7 lists the entries. All documentation is indexed in [docs/README.md](docs/README.md).

## Commands

Use Node 26 and npm.

- Install: `npm ci`
- Lint (ESLint and Prettier): `npm run lint`. Fix formatting with `npm run format`.
- Type-check (Worker types up to date, then `tsc -b`): `npm run typecheck`
- Test: `npm test`
- Build the front end and the Worker: `npm run build`
- Evals (both baselines and the RAG checks; rewrites `evals/results/` and `docs/evals/results.md`): `npm run evals`. Compare two results files: `npm run evals -- compare <committed.json> <new.json>`.

After a change to `wrangler.jsonc`, run `WRANGLER_SEND_METRICS=false npx wrangler types` and commit `worker-configuration.d.ts`.

Run every Wrangler command with `WRANGLER_SEND_METRICS=false`, as the `typecheck` script and CI do. `send_metrics: false` in `wrangler.jsonc` does not stop `wrangler types` or the `autoconfig` events of `wrangler deploy --dry-run` from sending telemetry.

## Layout

- `worker/`: the Cloudflare Worker (Hono) that answers `/api/*`.
- `src/`: the React single-page application, served as Workers static assets.
- `eslint-rules/`: local ESLint rules.
- `ingest/`: the offline dataset ingestion script (`npm run ingest`).
- `evals/golden/`: the golden dataset builder (`npm run golden`), its written inputs (`authored/`) and the files it builds (`data/`).
- `evals/harness/`: the eval harness, metrics, baselines and RAG checks (`npm run evals`); `evals/results/`: the committed results files.
- `evals/hand/`: the hand-checked set's pooling, labelling page and ingest (`npm run evals -- pool`, `npm run evals -- ingest`).
- `docs/`: all documentation.

## Rules for every pull request

1. One plan entry per pull request. Build exactly that entry.
2. No code comments. Make the code say it through names, types and structure. The `local/no-comments` lint rule allows only these:
   - a licence header (`SPDX-License-Identifier:` or `Copyright`);
   - a rule forced by a dependency, platform, vendor or protocol, with a link to its documentation on a host in `documentationHosts` (`eslint-rules/no-comments.ts`); add a host there when a new dependency needs one;
   - a GitHub issue or pull request link, or an RFC link (RFC Editor or IETF Datatracker), for a constraint the code cannot express;
   - a lint suppression with its reason: `eslint-disable-next-line <rule> -- <reason>`;
   - `@ts-expect-error` with a description, and `/// <reference>` directives;
   - a doc comment (`/** … */`) directly on an exported declaration.

   A link to any other address does not keep a comment.

3. Title: `type(scope): subject`. Body: at most 40 lines, with these `##` headings in this order, empty ones dropped: `Why`, `What changed`, `Scope`, `Tradeoffs`, `Blast Radius`, `Verification`. Put long logs in a pull request comment and link them.
4. Nothing internal in public: no private server address or port, private link, machine name or credential in code, a commit message, a pull request, a comment or a saved log. Every pushed commit is public for good.
5. Keep test logs under `docs/qa/` or as CI artefacts.
6. CI runs the jobs `lint`, `types` and `test`. All three must pass.
