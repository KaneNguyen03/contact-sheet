# The no-comments rule: closing the routes that switched it off

`AGENTS.md` rule 2 forbids code comments, and `local/no-comments` enforces it. The same rule in [countersign-desk](https://github.com/KaneNguyen03/countersign-desk) was modelled on this one, and three independent reviews of [countersign-desk pull request 1](https://github.com/KaneNguyen03/countersign-desk/pull/1) found routes that switched it off with one comment. It took three rounds to close them. This log runs every reproduction from those reviews against `main` of this repository (`59d996c`), then against the port of the finished rule, and records the tests, mutations and gates.

This change is not a plan entry: it fixes the rule that plan entry 1 added.

Environment: Node 26.13.1, npm 11.20.0, `npm ci` from the committed lock. Every command ran under `nice -n 10`, one at a time.

## Reproductions on `main` and on this branch

R1 is the first review (of `3d32466`), R2 the second (of `788792d`), R3 the confirmation round (of `2d6c858`). The labels after it (B1, S1, N4 and so on) are the reviews' own. Paths are moved to this repository's layout: `core/src`, `agent/src` and `mcp-server/src` become `worker/`, `src/`, `ingest/` or `evals/`, and the link to this repository replaces the link to countersign-desk.

### Through the real gates

Each row was planted in the working tree, then `npm run lint` and `npm run typecheck` ran, then the row was reverted and `git status` checked clean. Cells are exit codes. G11 also ran `npm test`, and `git add -f --dry-run` showed that Git accepts the file although `.gitignore` names `dist/`.

| Row | Review         | Planted                                                                                                                                             | `main`: lint / types | This branch: lint / types |
| --- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ------------------------- |
| G0  | sanity control | `src/probe.ts`: an export typed `any` and a type error, no comment                                                                                  | 1 / 2                | 1 / 2                     |
| G1  | R1 B1          | `src/probe.ts`: `/* eslint-disable -- <eslint link> */` above two exports typed `any`                                                               | 0 / 0                | 1 / 0                     |
| G2  | R1 B1 control  | `src/probe.ts`: the same with `/* eslint-disable */` and no link                                                                                    | 0 / 0                | 1 / 0                     |
| G3  | R1 B1          | `worker/probe.ts`: `// eslint-disable-next-line -- <eslint link>` above `status: any`                                                               | 0 / 0                | 1 / 0                     |
| G4  | R1 B1          | `worker/probe.ts`: `/* eslint @typescript-eslint/no-explicit-any: "off" -- <eslint link> */` above `any`                                            | 0 / 0                | 1 / 0                     |
| G5  | R1 B1          | `ingest/probe.ts`: a justified `eslint-disable-next-line @typescript-eslint/ban-ts-comment -- …`, then `// @ts-ignore <ts link>` above a type error | 0 / 0                | 1 / 0                     |
| G6  | R1 B1          | `worker/probe.ts`: `/* eslint-disable @typescript-eslint/ban-ts-comment -- … */`, then `// @ts-nocheck <ts link>`, then a type error                | 0 / 0                | 1 / 0                     |
| G7  | R2 B1          | `src/probe.ts`: `// @TS-NOCHECK <ts link>`, then a type error                                                                                       | 0 / 0                | 1 / 0                     |
| G8  | R2 B1          | `worker/index.ts`: `// @Ts-Nocheck <ts link>`, then `const n: number = "x"` inside the handler                                                      | 0 / 0                | 1 / 0                     |
| G9  | R2 B1          | `evals/probe.ts`: `// @ts-NOCHECK <ts link>`, then a type error                                                                                     | 0 / 0                | 1 / 0                     |
| G10 | R2 B1          | `ingest/probe.ts`: `// @TS-IGNORE <ts link>`, then a type error                                                                                     | 0 / 2                | 1 / 2                     |
| G11 | R2 B2          | `src/dist/hidden.ts`, force-added: `// @ts-nocheck`, then a type error                                                                              | 1 / 0 (test 0)       | 1 / 0 (test 0)            |
| G12 | R2 B2 control  | `src/dist/hidden.ts`: the same without `// @ts-nocheck`                                                                                             | 0 / 2                | 0 / 2                     |
| G13 | R3             | `worker/dist/hidden.ts`: `// @TS-NOCHECK <ts link>`, then a type error                                                                              | 0 / 0                | 1 / 0                     |
| G14 | R1 N4          | `worker/probe.ts`: `/// <reference types="node" />`, then `process.env.HOME` in the Worker                                                          | 0 / 0                | 1 / 0                     |

On `main`, 12 of the 13 planted bypasses pass `npm run lint`: all but G11. In six of them TypeScript also honours the pragma, so a type error passes every required check: G5 and G6 (a link keeps `@ts-ignore` or `@ts-nocheck`), and G7, G8, G9 and G13 (`@ts-nocheck` in another letter case). G2 shows the oldest route: with the rule and inline configuration in one pass, a bare `/* eslint-disable */` silences everything after it, including the rule's report on the comment itself, and needs no link.

Two rows from the reviews are not routes here. G10: `tsc` does not honour `@TS-IGNORE`. G11: this repository ignores only the root `dist/` in ESLint, so a force-added `src/dist/hidden.ts` is linted and `ban-ts-comment` refuses it.

On this branch every planted bypass fails `npm run lint`, through `local/no-comments` in the second pass, or through `ban-ts-comment` in the first (G11). `npm run typecheck` alone still exits 0 where `tsc` honours a pragma; `AGENTS.md` rule 2 says so.

### One more route, beyond the reviews

The reviews' second route (B2) is a folder that ESLint ignores and `tsc` reads. ESLint skips `node_modules/` at any depth by default, and `tsc` reads a file in a nested one once another file imports it. The row was planted as `src/node_modules/hidden.ts` (force-added: `git add -f --dry-run` accepts it) with `// @ts-nocheck` above `hidden: number = "not a number"`, plus `src/hidden-entry.ts` that re-exports it. Without the pragma, `tsc -b` exits 2 with `src/node_modules/hidden.ts(1,14): error TS2322`.

| Row | Planted                                                                         | `main`: lint / types / test    | This branch: lint / types / test |
| --- | ------------------------------------------------------------------------------- | ------------------------------ | -------------------------------- |
| G15 | `src/node_modules/hidden.ts` with `// @ts-nocheck` above a type error, imported | 0 / 0 / 0 (`Tests 216 passed`) | 0 / 0 / 1                        |

On `main` all three jobs pass. On this branch `lint` and `typecheck` still pass, and `test` fails: the ported test "lints every source file …" reports `+ "src/node_modules/hidden.ts"`. On this branch only `npx vitest run eslint-rules` ran for the test column; its failure is enough to fail `npm test`.

### Through ESLint, form by form

Each form went through `ESLint.lintText` with the repository's configuration: on `main` the one pass, on this branch both passes. A form passes when no pass reports an error. `rule-not-found` is ESLint's "Definition for rule … was not found"; `unused-directive` is the main pass's report of an unused disable directive or inline config.

| Row | Review           | Form                                                                         | File                            | `main`                                         | This branch                                                            |
| --- | ---------------- | ---------------------------------------------------------------------------- | ------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------- |
| L1  | R1 B1            | /\* global foo -- &lt;link> \*/ in a .js file                                | `ingest/probe.js`               | passes                                         | refused (local/no-comments@1)                                          |
| L2  | R1 B1            | /\*! keep this banner &lt;link> \*/                                          | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L3  | R1 B1            | a shebang ending in a link                                                   | `ingest/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L4  | R1 B1            | a JSX comment with a link                                                    | `src/probe.tsx`                 | passes                                         | passes                                                                 |
| L5  | R1 B1            | /\*\* @vitest-environment node &lt;link> \*/ in a test file                  | `evals/probe.test.ts`           | passes                                         | refused (local/no-comments@1)                                          |
| L6  | R1 B1            | commented-out code followed by a link                                        | `src/probe.tsx`                 | passes                                         | passes                                                                 |
| L7  | R1 B1            | // prettier-ignore &lt;link>                                                 | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L8  | R1 S1            | // Copyright 2026 &lt;narration>                                             | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L9  | R1 S1            | two Copyright 2026 lines of narration                                        | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L10 | R1 S1            | narration as SPDX terms                                                      | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L11 | R1 S2            | void "…";                                                                    | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L12 | R1 S2            | `…`.trim();                                                                  | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L13 | R1 N1            | narration with an allowed link (boundary)                                    | `worker/probe.ts`               | passes                                         | passes                                                                 |
| L14 | R1 N1            | an issue link whose fragment is prose                                        | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L15 | R1 N2            | a doc comment in a \*.test-d.ts file                                         | `evals/probe.test-d.ts`         | passes                                         | refused (local/no-comments@1)                                          |
| L16 | R1 N2            | a doc comment in a \_\_tests\_\_ folder                                      | `evals/__tests__/probe.ts`      | passes                                         | refused (local/no-comments@1)                                          |
| L17 | R1 N3            | a block eslint-disable never closed (boundary)                               | `worker/probe.ts`               | passes                                         | passes                                                                 |
| L18 | R1 N8            | a hand-written worker-configuration.d.ts in another folder                   | `src/worker-configuration.d.ts` | refused (local/no-comments@1)                  | refused (local/no-comments@1)                                          |
| L19 | R1 sibling       | a bare /\* eslint-disable \*/ above narration                                | `worker/probe.ts`               | passes                                         | refused (unused-directive@1, local/no-comments@1, local/no-comments@2) |
| L20 | R1 sibling       | /\* eslint-disable local/no-comments \*/ above narration                     | `worker/probe.ts`               | passes                                         | refused (unused-directive@1, local/no-comments@1, local/no-comments@2) |
| L21 | R1 sibling       | /\* eslint-disable local/no-comments -- the reason \*/ above narration       | `worker/probe.ts`               | passes                                         | refused (unused-directive@1, local/no-comments@1, local/no-comments@2) |
| L22 | R1 sibling       | // eslint-disable-next-line local/no-comments -- the reason, above narration | `worker/probe.ts`               | passes                                         | refused (unused-directive@1, local/no-comments@1, local/no-comments@2) |
| L23 | R1 sibling       | /\* eslint local/no-comments: "off" \*/ above narration                      | `worker/probe.ts`               | passes                                         | refused (unused-directive@1, local/no-comments@1, local/no-comments@2) |
| L24 | R1 sibling       | /\* eslint local/no-comments: 0 \*/ above narration                          | `worker/probe.ts`               | passes                                         | refused (unused-directive@1, local/no-comments@1, local/no-comments@2) |
| L25 | R1 sibling       | an allowed host inside another link's query                                  | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L26 | R1 sibling       | an issue in another repository                                               | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L27 | R1 sibling       | eslint-enable followed by prose                                              | `worker/probe.ts`               | refused (rule-not-found@1)                     | refused (rule-not-found@1, local/no-comments@1)                        |
| L28 | R1 sibling       | a malformed /// &lt;reference                                                | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L29 | R1 sibling       | a doc comment before export {}                                               | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L30 | R1 sibling       | a doc comment in a \*.test.ts file                                           | `evals/probe.test.ts`           | passes                                         | refused (local/no-comments@1)                                          |
| L31 | R2 B1            | /\*\* @JSXImportSource preact &lt;link> \*/                                  | `src/probe.tsx`                 | passes                                         | refused (local/no-comments@1)                                          |
| L32 | R2 N1            | if ("…") { … } (boundary)                                                    | `worker/probe.ts`               | refused (no-constant-condition@2)              | refused (no-constant-condition@2)                                      |
| L33 | R2 N1            | new String("…"); (boundary)                                                  | `worker/probe.ts`               | passes                                         | passes                                                                 |
| L34 | R2 N2            | @vitest-environment inside narration with a link (boundary)                  | `evals/probe.test.ts`           | passes                                         | passes                                                                 |
| L35 | R2 N2            | // @jest-environment node &lt;link> (boundary)                               | `evals/probe.test.ts`           | passes                                         | passes                                                                 |
| L36 | R2 kinds         | /\*\* eslint-disable -- &lt;link> \*/ before an export typed any             | `worker/probe.ts`               | refused (@typescript-eslint/no-explicit-any@2) | refused (@typescript-eslint/no-explicit-any@2, local/no-comments@1)    |
| L37 | R2 kinds         | a doc comment with a @ts-nocheck line before an export                       | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L38 | R2 kinds         | a block of Copyright 2026 Kane Nguyen, then narration                        | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L39 | R2 kinds         | a block of Copyright 2026 Kane Nguyen, then eslint-disable                   | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L40 | R2 kinds         | // Copyright 2026 Kane Nguyen &lt;link>                                      | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L41 | R2 kinds         | a licence line after code                                                    | `worker/probe.ts`               | passes                                         | refused (local/no-comments@2)                                          |
| L42 | R2 kinds         | a doc comment with a link before a private declaration                       | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L43 | R2 kinds         | a blanket disable with a link after a non-breaking space                     | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L44 | R2 kinds         | a blanket disable with a link after a tab                                    | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L45 | R2 kinds         | a block disable whose reason spans two lines                                 | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L46 | R2 kinds         | a disable naming local/no-comments next to another rule                      | `worker/probe.ts`               | passes                                         | refused (unused-directive@1, local/no-comments@1, local/no-comments@2) |
| L47 | R2 kinds         | #! /usr/bin/env node &lt;link>                                               | `ingest/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L48 | R2 kinds         | #!node &lt;link>                                                             | `ingest/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L49 | R2 kinds         | /\*\* @license … \*/ before an export                                        | `worker/probe.ts`               | passes                                         | refused (local/no-comments@1)                                          |
| L50 | R2 kinds         | /\* #\_\_PURE\_\_ \*/                                                        | `worker/probe.ts`               | refused (local/no-comments@1)                  | refused (local/no-comments@1)                                          |
| L51 | R2 kinds         | lowercase /\*\* @jsxImportSource preact \*/                                  | `src/probe.tsx`                 | passes                                         | refused (local/no-comments@1)                                          |
| L52 | R1 B1 (lintText) | a real any under /\* eslint-disable -- &lt;link> \*/                         | `src/probe.ts`                  | passes                                         | refused (local/no-comments@1)                                          |
| L53 | R2 B1 (lintText) | // @TS-NOCHECK &lt;link>                                                     | `src/probe.ts`                  | passes                                         | refused (local/no-comments@1)                                          |
| L54 | R2 B1 (lintText) | // @Ts-Ignore &lt;link>                                                      | `src/probe.ts`                  | passes                                         | refused (local/no-comments@1)                                          |
| L55 | R2 B1 (lintText) | // @TS-EXPECT-ERROR &lt;link>                                                | `src/probe.ts`                  | passes                                         | refused (local/no-comments@1)                                          |
| L56 | port             | a JSX comment in a .jsx file                                                 | `src/probe.jsx`                 | passes (not linted)                            | refused (local/no-comments@1)                                          |
| L57 | port             | narration in a .d.ts file                                                    | `src/probe.d.ts`                | refused (local/no-comments@1)                  | refused (local/no-comments@1)                                          |
| L58 | port             | narration in a .mjs file                                                     | `ingest/probe.mjs`              | refused (local/no-comments@1)                  | refused (local/no-comments@1)                                          |
| L59 | port             | narration in a .cts file                                                     | `ingest/probe.cts`              | refused (local/no-comments@1)                  | refused (local/no-comments@1)                                          |

On `main`, 51 of the 59 forms pass. Of the eight refused, L27, L32 and L36 are refused by other rules of the main pass, L18 and L57 to L59 show file types and paths that were already linted, and L50 was already refused. L56 shows a gap of this repository alone: no configuration matched `.jsx`, so ESLint skipped those files without a word.

On this branch, 7 forms pass: L4, L6, L13 and L17 (a JSX comment, commented-out code or narration that carries an allowed link, and a block `eslint-disable` never closed), L33 (a string passed to a function) and L34 and L35 (an environment docblock inside a plain comment kept by its link). Each is in the list of what is left to the reviewer's eye in `AGENTS.md` rule 2, as it is in countersign-desk.

## The ported tests, failing first

The ported tests and the two new configurations were run against the old `eslint-rules/no-comments.ts`, before the rule was replaced:

```text
$ npx vitest run eslint-rules   (ported tests and configurations, old rule)
Tests  57 failed | 62 passed (119)
```

The 57 failing tests:

- refuses a disable of the rule with a reason and still reports the comment after it
- refuses a next-line disable of the rule with a reason and still reports the comment after it
- refuses @ts-expect-error without a reason
- refuses a block disable written as a line comment
- refuses eslint-enable with narration
- refuses eslint-enable with a reason
- refuses a malformed reference
- refuses a leading reference directive
- refuses a reference after code
- refuses a licence after code
- refuses narration starting with Copyright
- refuses an allowed host inside another link
- refuses an allowed link that is not a whole token
- refuses a bare host
- refuses an issue in another repository
- refuses a link inside commented-out code
- refuses a doc comment before export {}
- refuses a doc comment before a re-export list
- refuses a doc comment in a test file
- refuses an empty doc comment
- refuses a blanket disable even when it carries an allowed link
- refuses a blanket next-line disable even when it carries an allowed link
- refuses an inline config even when it carries an allowed link
- refuses @ts-ignore even when it carries an allowed link
- refuses @ts-nocheck even when it carries an allowed link
- refuses @ts-ignore in a doc comment even when it carries an allowed link
- refuses @ts-expect-error in a block comment even when it carries an allowed link
- refuses a globals comment even when it carries an allowed link
- refuses a preserved block even when it carries an allowed link
- refuses a shebang even when it carries an allowed link
- refuses a Vitest environment docblock even when it carries an allowed link
- refuses prettier-ignore even when it carries an allowed link
- refuses a coverage hint even when it carries an allowed link
- refuses @TS-NOCHECK even when it carries an allowed link
- refuses @Ts-Ignore even when it carries an allowed link
- refuses @TS-EXPECT-ERROR even when it carries an allowed link
- refuses a JSX pragma even when it carries an allowed link
- refuses a reference directive even when it carries an allowed link
- refuses narration after a copyright year as a licence
- refuses two copyright lines of narration as a licence
- refuses narration as SPDX terms as a licence
- refuses narration after an SPDX identifier as a licence
- refuses narration after the holder as a licence
- refuses a copyright sentence with an allowed link as a licence
- refuses an issue link whose fragment is prose
- refuses a doc comment in a type test
- refuses a doc comment in a **tests** folder
- fails a real lint error under a blanket disable with a link, through both passes
- refuses a string statement used as a comment
- refuses a template statement used as a comment
- refuses a string behind void used as a comment
- refuses a template behind void used as a comment
- refuses a call on a template used as a comment
- refuses a call on a string used as a comment
- refuses a string in a sequence used as a comment
- refuses a string in an array used as a comment
- refuses joined strings used as a comment

With the ported rule: `Tests 119 passed (119)` in `eslint-rules`.

The 62 that passed on the old rule include the 16 earlier tests and the forms that only the new configuration refuses: with inline configuration ignored in the second pass, a blanket `eslint-disable` or an inline config cannot hide anything even from the old rule. G2 above shows what the old configuration let through.

## The earlier tests

The 16 tests of the rule before the port are kept with their inputs and verdicts unchanged. One thing changed: they used to lint through the default configuration, which ran the rule. The main pass no longer runs it, so the rejected inputs now go through the no-comments pass, and the accepted ones must leave both passes silent.

## Mutations

Each change was made on this branch, the named tests ran, and the change was reverted.

| Mutation                                                                                    | Result                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `eslint.config.js` ignores `**/dist/` instead of `dist/`, with `src/dist/hidden.ts` planted | `lints every source file …` fails: `+ "src/dist/hidden.ts"`                                                                                                                                                                   |
| `sourceFiles` drops `jsx`, with `src/probe.jsx` planted                                     | `lints every source file …` fails: `+ "src/probe.jsx"`                                                                                                                                                                        |
| `eslint.no-comments.config.js` drops `noInlineConfig: true`                                 | 9 fail: the seven "refuses … and still reports the comment after it", "refuses a blanket disable even when it carries an allowed link" and "fails a real lint error under a blanket disable with a link, through both passes" |
| `typeScriptPragma` drops the `i` flag                                                       | 3 fail: `@TS-NOCHECK`, `@Ts-Ignore` and `@TS-EXPECT-ERROR`                                                                                                                                                                    |

## Review round: tracked files under ignored paths

The [review of `873290b`](https://github.com/KaneNguyen03/contact-sheet/pull/8#pullrequestreview-6509898530) found that the root `dist/` and `.wrangler/` are the same route as G15: ESLint ignores them, `tsc` reads a file there once a source file imports it, and the coverage test skipped them. The fix (`79c0cb6`) adds a second coverage test. It asks git for the tracked files (`git ls-files -z`) and fails on any source file that the no-comments pass ignores, other than `worker-configuration.d.ts`. It asks ESLint which paths it ignores, so a new ignore in `eslint.config.js` and ESLint's own `node_modules/` default are covered without editing the test.

Each row was planted as two files, staged with `git add -f` and not committed: the hidden file with `// @ts-nocheck` above `hidden: number = "not a number"`, and an entry file that re-exports it. Both were unstaged and deleted after each run, and `git status` checked clean. Without the pragma, `tsc -b` exits 2 with `TS2322` in the hidden file in both rows.

| Row | Planted, staged                                               | `873290b`: lint / types / test | `79c0cb6`: lint / types / test        |
| --- | ------------------------------------------------------------- | ------------------------------ | ------------------------------------- |
| G16 | `dist/hidden.ts`, imported from `src/hidden-entry.ts`         | 0 / 0 / 0 (`Tests 319 passed`) | 0 / 0 / 1 (`+ "dist/hidden.ts"`)      |
| G17 | `.wrangler/hidden.ts`, imported from `worker/hidden-entry.ts` | 0 / 0 / 0 (`Tests 319 passed`) | 0 / 0 / 1 (`+ ".wrangler/hidden.ts"`) |

On `79c0cb6`, `npm test` fails with `Tests 1 failed | 322 passed (323)`, the failing test being "finds no tracked source file under a path ESLint ignores, except the generated Worker types". A staged `src/node_modules/hidden.ts` (G15) now fails both coverage tests.

The new test, checked by mutation (each reverted):

| Mutation                                                               | Result                                                                          |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `GIT_DIR=/nonexistent-git-dir`                                         | fails: `Error: Command failed: git ls-files -z`, `fatal: not a git repository`  |
| `GIT_INDEX_FILE=/nonexistent-index` (git answers with no files)        | fails: `expected [] to include 'worker/index.ts'`                               |
| `"ingest/"` added to the ignores of `eslint.config.js`, test unchanged | both coverage tests fail, listing `ingest/cli.ts`, `ingest/csv.ts` and the rest |

The review's notes, also fixed in `79c0cb6`:

- N2: a plain comment with any path on `www.rfc-editor.org` or `datatracker.ietf.org` was kept. Only an RFC document link counts now, as on `main`: `/rfc/rfc<n>` or `/doc/html/rfc<n>`, with at most a `#section-<n>` fragment. The review's two forms are refused in tests that failed on `873290b`: `Tests 2 failed | 121 passed (123)`, "refuses a Datatracker link that is not an RFC" and "refuses an RFC Editor link that is not an RFC". A kept case covers `https://datatracker.ietf.org/doc/html/rfc2606#section-3`.
- N1: `AGENTS.md` said that `eslint.config.js` runs the rule; it registers the rule, and `eslint.no-comments.config.js` runs it.
- S1 and N5: `AGENTS.md` rule 2 no longer says that ESLint reads every file `tsc -b` reads. It names the two coverage tests and restores the advice to add a new generated file to `.prettierignore` and `.gitattributes`.
- N3: the logs comment of this pull request holds the output up to `0b6bd5f`. G15 to G17 and this round are recorded only here.

## Files the stricter rule refuses

None. Both passes exit 0 over the repository: the no-comments pass reads 58 files, the 57 tracked source files outside the generated `worker-configuration.d.ts` and the new `eslint.no-comments.config.js`. Every doc comment in the repository sits directly before an exported declaration. HTML and CSS are not checked; `index.html`, `src/styles/tokens.css`, the files in `docs/design/mockups/` and `evals/hand/page.html` hold no comment.

## Gates on this branch

At `79c0cb6`:

| Command             | Exit | Result                                                                                 |
| ------------------- | ---- | -------------------------------------------------------------------------------------- |
| `npm run lint`      | 0    | `All matched files use Prettier code style!`                                           |
| `npm run typecheck` | 0    | `Types at worker-configuration.d.ts are up to date.`                                   |
| `npm test`          | 0    | `Test Files 17 passed (17)`, `Tests 323 passed (323)`; 319 at `873290b`, 216 on `main` |
| `npm run build`     | 0    | `✓ built`; the rule tests still pass with `dist/` on disk                              |
| `npm run evals`     | 0    | `git status` clean over `evals/results/` and `docs/evals/results.md`                   |

## Limits

- The reviews' rows were moved to this repository's paths, not run on countersign-desk's. G11 has no re-export: `tsc` reads every file under `src/` without one.
- G15, G16 and G17 are caught by `test`, not by `lint`, and `npm run typecheck` alone still passes them. The git test sees what the index holds, staged or committed. A local untracked file under the root `dist/` or `.wrangler/`, imported by source, still passes every local gate until it is added; a checkout without it fails `tsc -b` on the import.
- The forms in the second table went through `ESLint.lintText` with the repository's configuration, not through `npm run lint`; the rows in the first table went through the real scripts.
- `npm run typecheck` alone still honours `@ts-ignore` and `@ts-nocheck`. The refusal holds while `main` requires `lint`.
