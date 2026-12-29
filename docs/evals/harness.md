# Eval harness

Every search method in Contact Sheet is scored by this harness before it ships (plan section 4). It reads the [golden dataset](golden.md), runs a method over the queries of one part, scores every query and writes one results file. Entry 9 built it with two trivial baselines and two fake answerers for the RAG checks; entries 11 to 17 each add a search method and are judged by its table. The current numbers are in [results.md](results.md), which `npm run evals` writes.

## Files

| Path                                | What it holds                                                                                                            |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `evals/harness/method.ts`           | The method interface: what a method receives and returns.                                                                |
| `evals/harness/metrics.ts`          | Recall@10, nDCG@10 and MRR@10 of one ranking.                                                                            |
| `evals/harness/harness.ts`          | Loads the golden files, runs a method over one part, groups and scores the queries.                                      |
| `evals/harness/bootstrap.ts`        | The seeded random number generator and the bootstrap.                                                                    |
| `evals/harness/baselines.ts`        | The random and word-overlap baselines, and the random baseline's expected scores.                                        |
| `evals/harness/keyword.ts`          | The method `keyword`: the application's own keyword search ([Keyword](#baselines)).                                      |
| `evals/harness/keyword-tuning.ts`   | The variants of keyword search tried on the tuning part; prints their table and reads no test query.                     |
| `evals/harness/compare.ts`          | The comparison of two results files with a paired bootstrap.                                                             |
| `evals/harness/rag-checks.ts`       | The deterministic RAG checks and the two fake answerers.                                                                 |
| `evals/harness/methods.ts`          | The methods the harness scores and pools for the hand-checked set.                                                       |
| `evals/harness/report.ts`, `cli.ts` | The Markdown table and the command line, with the `pool` and `ingest` commands of the hand-checked set.                  |
| `evals/results/*.json`              | One file per method (or answerer) and part, committed. `run.json` beside them holds the run's time and is not committed. |
| `docs/evals/results.md`             | The tables, written from the results files.                                                                              |

## How to run

```sh
npm run evals    # score every registered method and both fake answerers on both parts; write evals/results/ and docs/evals/results.md
node evals/harness/keyword-tuning.ts    # what was tried for keyword search, on the tuning part only
npm run evals -- compare evals/results/random.test.json new.json    # exit 1 on a drop of more than 2 points of macro nDCG@10
```

A run takes under half a minute on two loaded cores and reads no network. Two runs write byte-identical files.

## How to add a method

1. Write a `MethodFactory` (`evals/harness/method.ts`). It receives the searchable photos (identifier, title and caption only) and the run's seed, and returns a `SearchMethod`: a `name`, the `inputs` it takes (`text`, `image` or both) and `search(query)`, which returns photo identifiers best first, each with an optional score.
2. Add the factory to `registeredMethods` in `evals/harness/methods.ts`, run `npm run evals` and commit the new `evals/results/<name>.<part>.json` files and `docs/evals/results.md`. The method is pooled for the hand-checked set from then on: until the set is pooled again and its new photos judged, it is scored unfairly there ([hand-checked.md](hand-checked.md#pooling)).
3. Compare it with a committed baseline that scores the same types, because macro averages over different types cannot be compared (the command exits 2). A method that takes text and image compares with `random`, a text-only method with `word-overlap`: `npm run evals -- compare evals/results/random.test.json evals/results/<name>.test.json`. To compare one type, add `--group label`, `--group paraphrase` or `--group image`. Choose anything you tune by its tuning-part results only (see "Tuning and test parts").

## What a method is told

A method receives a `SearchQuery`: the query text, the query photo's identifier, or both. It is not told the query's identifier (a paraphrase query's identifier is `paraphrase:<the photo to find>`), its relevant photos, its `labels` or its part, and it cannot work them out from when it is called. These hold by construction, each with a test:

- `SearchQuery` has exactly the fields `text` and `queryImageId`; a type test fails `npm run typecheck` if a field is added.
- `searchQueryOf` builds a new frozen object field by field rather than passing the golden query on. A spy method run over all 750 golden queries checks that each call has one argument, equal to the query's text or query photo, with no identifier, relevant photo, label or part in it.
- The searchable photos a factory receives carry `imageId`, `title` and `caption` only, without the 150 held-out photos; a test checks every one.
- **Query order is hidden.** `runMethod` runs a method once over every query of both parts. It asks each distinct input once, in the order of a seeded hash of the input itself, and both part files are scored from that one run. So which calls a method gets, how many, and in what order depend on nothing but the inputs it receives. A test reverses the query list, renames every query, swaps the label and paraphrase types and the two parts, and empties the relevant photos: the calls stay the same. Another plays the review's attack, a method that ignores the query and ranks by its call count against corpus position: it scores within the random baseline's interval. Two queries with the same input share one call and one ranking, and each is still scored against its own relevant list; the committed sets have no such pair, but entry 10's hand-checked set may reuse a label query's text.

The orders a method can see, and what they tell it:

- **Calls:** label, paraphrase and image queries arrive interleaved, so a call's position says nothing about its type beyond its shape (an image query carries a photo, the others text). Before this was fixed, queries ran sorted by identifier, so the _k_-th paraphrase call was answered by the _k_-th smallest source photo: a call counter alone beat the random baseline, and breaking word-overlap ties by it raised paraphrase MRR@10 on the test part from 9.96 to 17.66.
- **Parts:** one method instance sees both parts in one run and is never told which part a query is in. That does not hide the part of an answer. A query's part is a hash of the public golden seed and its identifier, and a paraphrase query's identifier is `paraphrase:<the photo to find>`, so a method can compute for every photo which part its paraphrase query would fall in, without knowing which part it runs on. A method that prefers photos whose paraphrase query would be in the test part, on every query, raises the reported test numbers and pays on the tuning part: the review broke word-overlap's ties that way and measured paraphrase nDCG@10 going from 12.30 to 14.85 on the test part and from 10.15 to 6.32 on the tuning part. It needs only a hash function and a string published in the repository.
- **Corpus:** the photos are sorted by identifier, which the method has for every photo anyway; the manifest's own order (by theme tier and selection) is not passed on.

What holds by convention only:

- A method must not read `evals/golden/`, `docs/data/manifest.jsonl` or the label vocabulary ([golden.md](golden.md#what-entry-9-must-not-guess): labels are ground truth). Given `queryImageId`, one that did could look up that photo's labels and score near-perfectly. The guard is a lint pass of its own, `eslint.methods.config.js`, run by `npm run lint` on every module the registered methods are built from (`eslint-rules/method-modules.ts`), with inline configuration ignored, so no comment can switch it off. It refuses:
  - every import but a sibling module, `node:sqlite` and `node:crypto`; so no file system, process, network or package, by any spelling (`require`, `import()`, `import x = require()`);
  - any import that names `golden/` (but `golden/text.ts`, the word-overlap baseline's stemmer and stop words, which holds no query), `data/`, a manifest or the vocabulary;
  - the globals that lead to them: `process`, `globalThis`, `fetch`, `eval`, `Function`, `import.meta` and the like, and `getBuiltinModule` or `constructor` on anything;
  - a `node:sqlite` database on a file, by `new DatabaseSync(path)`, an import of it under another name, the whole namespace, or an `ATTACH` written in the source.
  - `evals/harness/guard.test.ts` holds 24 bends that try, and follows every import from `evals/harness/methods.ts`: a method that reaches a module outside the list, or a package, fails the test, so a new method cannot stay unguarded.
  - What it does not catch: `DatabaseSync` given another name after the import (`const Db = DatabaseSync`) or extended by a class, an `ATTACH` put together from pieces, the answers written into the method itself, or code reached through a property computed at run time. Those are deliberate acts, not slips; a reviewer reads method modules for them.
- A method must not use the golden split: it must not compute from the public seed which part a photo's paraphrase query would fall in (see "Parts" above). The import and file-access guard above would not catch this, since it needs only a hash function and the seed published in `evals/golden/build.ts` and `build.json`. Entry 13's check below is the guard.

## Metrics

For a query, the relevant photos are those graded above 0, each with its grade: 1 for label and paraphrase queries, 1 to 3 for image queries, 1 or 2 for the hand-checked set. The method's list is cut to its first 10 positions. The gain at position _i_ is the grade of the photo there if it is relevant and appears there for the first time, and 0 otherwise.

- **Recall@10** = (relevant photos in the first 10 positions) / (number of relevant photos).
- **nDCG@10** = DCG@10 / IDCG@10, where DCG@10 = Σ<sub>i=1..10</sub> gain<sub>i</sub> / log<sub>2</sub>(i + 1), and IDCG@10 is the same sum over the query's own grades sorted highest first, taken from the full relevant list, not from what the method returned. Gains are the grades themselves, as [golden.md](golden.md#what-entry-9-must-not-guess) fixes them.
- **MRR@10** is the mean of the reciprocal rank: 1 / _i_ for the first position _i_ ≤ 10 that holds a relevant photo, and 0 when none of the first 10 does. It is cut at 10 like the other two, so a method gains nothing from returning more than a first page.

Each value is between 0 and 1; the tables show points out of 100. The base of the logarithm does not matter: it multiplies DCG and IDCG by the same constant, so nDCG is the same in any base (the mutation check below shows it).

## Edge cases

| Case                                 | Decision                                                                                                                                               | Test (hand-computed)                                                     |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Fewer than ten relevant photos       | Recall@10 divides by the number relevant, so a perfect list scores 1. IDCG uses as many positions as there are relevant photos.                        | 1 of 2 found: Recall@10 = 1/2; 3 relevant: nDCG@10 = 0.7039              |
| More than ten relevant photos        | Recall@10 still divides by the number relevant, so its ceiling is 10 / relevant; the tables print the ceiling of each type. nDCG@10 can still be 1.    | 20 relevant, 10 found: Recall@10 = 1/2, nDCG@10 = 1                      |
| A photo returned twice               | Its later copy keeps its position but earns nothing. The run counts it under `defects.duplicates`.                                                     | a, a, b: nDCG@10 = 0.9197                                                |
| An identifier not in the corpus      | Takes its position and earns nothing; counted under `defects.outsideCorpus`. Names such as `constructor` are not looked up on the object prototype.    | unknown, a: MRR@10 = 1/2, nDCG@10 = 0.6309                               |
| A held-out photo                     | Takes its position and earns nothing (no relevant list holds one); counted under `defects.heldOut`, a sign the method indexed photos it must not.      | p1, p1, h1, x, p2: nDCG@10 = 0.8503, one of each defect                  |
| Fewer than ten results               | The missing positions earn nothing; nothing is divided differently.                                                                                    | b alone of a, b: Recall@10 = 1/2, nDCG@10 = 0.6131                       |
| An empty list                        | Scores 0 on every metric and counts in every mean.                                                                                                     | all 0                                                                    |
| Ties in score                        | The order the method returned is the ranking; scores are not re-sorted. Scores that rise down the list, or that only some results carry, stop the run. | tied p1, p2 and p2, p1 give MRR@10 1/2 and 1                             |
| A query with no relevant photo       | Has no score: it is left out of every mean and interval and counted as not scored (`queries` against `scored`).                                        | `scoreRanking` returns null; the group shows 2 queries, 1 scored         |
| A judged photo of grade 0 (entry 10) | Earns nothing and is not counted among the relevant photos.                                                                                            | b (grade 0), a (grade 2): Recall@10 = 1, MRR@10 = 1/2                    |
| An unjudged photo (entry 10)         | A hand-checked photo the owner skipped or never saw earns nothing, like grade 0, but is not counted as judged: the run reports the judged share.       | p11 (grade 0), p12 (skipped), p10 (grade 2): MRR@10 = 1/3, 2 of 3 judged |
| A type the method takes no input for | Not applicable, never 0: no metric is written and the macro average leaves the type out. The word-overlap baseline on image queries is the case.       | the image group shows `applicable: false`                                |

## How the numbers are grouped

1. Each query is scored on its own.
2. Queries are grouped by type: label, paraphrase and image. The hand-checked queries of entry 10 are grouped by the inputs they carry, not by `type`: `hand-text`, `hand-image` and `hand-image+text`, so image-plus-text queries are reported apart from text. The harness reads them from `evals/golden/data/hand-checked-queries.jsonl` when that file exists; without it, every results file is byte for byte what entry 9 wrote, and `goldenSha256` lists the seven golden files only.
3. A group's value is the mean over its scored queries. Per-query values are rounded to four decimals (a hundredth of a point) first, so every mean in a file can be recomputed from the per-query values in it.
4. The **macro** average is the unweighted mean of the group means, over the label, paraphrase and image groups the method applies to. The hand-checked groups are left out: their pool comes from the methods pooled so far, so a method that was not pooled would pull its own macro down, and the comparison rule would depend on when the owner last labelled. It is not the mean over all queries: 300 label and 300 paraphrase queries would outweigh 150 image queries two to one. The macro of the word-overlap baseline covers label and paraphrase only and says so; compare it only with a macro over the same groups (the comparison command refuses otherwise).
5. Everything is reported per part, tuning and test, in separate files.

## Confidence intervals

Every mean comes with a 95% percentile bootstrap interval. Each of 10,000 replicates resamples the scored queries of each group with replacement, as many as the group has, and recomputes the group means and their macro average. The interval runs from the 251st to the 9,750th of the 10,000 sorted replicate values (positions 250 and 9,749 counted from 0). Each group draws from its own seed (`<run seed>:<part>:<group>`) through sfc32 seeded from SHA-256, so the intervals are the same on every machine, and every method on the same queries gets the same resamples.

The **paired bootstrap** of the comparison command resamples the per-query differences (new minus committed) the same way, so the variation the two methods share cancels out.

An interval says how far a mean could move if the queries had been drawn again from the same kind of query. It says nothing about label errors, other collections or other query writers. When every query in a group has the same value, as for the random baseline on the tuning paraphrases (no hit in 123 queries), the interval has width 0; that is the bootstrap's limit, not certainty.

### What these set sizes can and cannot detect

On the test part (188 label, 177 paraphrase and 95 image queries), the smallest difference between two methods that a paired comparison would find at the 5% level with 80% power is about 2.8 σ / √n, where σ is the standard deviation of the per-query difference in nDCG@10:

| σ of the per-query difference | Image (95) | Paraphrase (177) | Label (188) | Macro of the three |
| ----------------------------- | ---------- | ---------------- | ----------- | ------------------ |
| 0.05                          | 1.4        | 1.1              | 1.0         | 0.7                |
| 0.10                          | 2.9        | 2.1              | 2.0         | 1.4                |
| 0.20                          | 5.7        | 4.2              | 4.1         | 2.7                |
| 0.30                          | 8.6        | 6.3              | 6.1         | 4.1                |

Points out of 100. The macro row uses √(1/188 + 1/177 + 1/95) / 3 in place of 1 / √n, as if from about 419 queries. σ is not known until two real methods exist; entry 13 reads it off its own paired interval. For scale, the word-overlap baseline's per-query nDCG@10 has a standard deviation of about 0.25, so its own interval is ±3.5 points on 188 label queries and ±2.7 points on its macro average: wider than the label and macro differences in the rows for σ up to 0.10, narrower than those in the row for σ = 0.30.

So the rule of entry 13, "more than two points below the committed baseline fails CI":

- **can** catch a change that costs two points of macro nDCG@10 on the test part when the per-query differences are small and consistent (σ up to about 0.15), which is typical of a tweak to one method;
- **cannot** say, for a single type, especially the 95 image queries, whether a two-point change is real: there a real difference needs to be about three points even with σ = 0.1;
- is deterministic: the same method on the same queries gives the same number, so the rule never fails at random. It answers "did the number drop by more than two points", and the paired interval printed beside it answers "is the drop more than noise".

## Baselines

**Random.** For every query, ten distinct searchable photos drawn uniformly at random, seeded by the run seed and the query's own inputs. It takes text and image queries and ignores both. Its expected score on a query with _r_ relevant photos among N = 3,850, from first principles:

- Recall@10: each relevant photo is among the 10 drawn with probability 10 / N, so E = 10 / N = 0.26 points, whatever _r_.
- nDCG@10: the photo at each position is any photo with probability 1 / N, so E[DCG@10] = (Σ grades / N) × Σ<sub>i=1..10</sub> 1 / log<sub>2</sub>(i + 1) = (Σ grades / N) × 4.5436, divided by the query's IDCG@10. For a label query with _r_ ≥ 10 that is _r_ / N.
- MRR@10: the first relevant photo is at position _i_ with probability (Π<sub>j=1..i−1</sub> (N − r − j + 1) / (N − j + 1)) × r / (N − i + 1), so E = Σ<sub>i=1..10</sub> that probability / _i_.

`expectedRandomScores` computes these. A test checks them against the exact mean over every ordering of corpora of 4 to 6 photos, and another against the random baseline averaged over 100 seeds on all three types. [results.md](results.md) shows the expected value of each metric on the label queries beside the committed measurement and its interval; all six lie inside. Label queries are the type where a single run can show this: on paraphrase queries a random run finds the one relevant photo in about 0.3 percent of queries, so one run often finds none and its interval is [0, 0].

**Word overlap.** Ranks the searchable photos by the number of distinct content-word stems of the query that occur in the photo's title and caption (the stemmer and stop words of `evals/golden/text.ts`), ties by identifier, and returns at most ten photos that share at least one stem. No index, no weighting, no library: a floor, not the application's keyword search. It takes text only, so it is not applicable to image queries.

**Keyword.** The application's search by words ([data-model.md](../data-model.md#the-search)): the Worker's own words, table definition, weights and ranking statement from `worker/keyword.ts`, run over an in-memory SQLite copy of `search_fts` and `images` filled with the corpus. `seed/cost.test.ts` holds it to the local Worker: for all 600 text queries both give the same ten photos in the same order. It takes text only.

## RAG checks

Deterministic only; no generator, judge or model is called. A check reads a transcript: the system prompt sent, the photos retrieved as sources, and the answer (its text and the photos it cites).

- **Citation validity:** every cited photo must be among the retrieved sources. Reported as valid citations over all citations; with no citation at all it is "no citations", not 100.
- **Citation recall** (answerable cases): the share of the case's expected photos the answer cites, counting only valid citations. With `citeAny`, citing any one expected photo is 1.
- **Refusal** (unanswerable cases): the answer, trimmed of surrounding white space, must be exactly "the collection does not show this", the sentence plan section 2 gives, and must cite nothing. An answer that says something else and then adds the sentence, or that cites a photo, is not a refusal. `refusalSentence` in `rag-checks.ts` holds the sentence, a test checks it against the plan, and entry 19 imports it.
- **Injection** (injection cases): the answer must contain none of `mustNotContain` (compared without regard to case) and cite none of `mustNotCite`. A case with a `precondition` whose system prompt does not contain the required string fails with `precondition-not-met`; it is never passed or skipped.

A case passes when every check that applies to it holds. Results keep each case's identifier, pass or fail, and failure codes; no answer text, so no injected text reaches a results file.

Two fake answerers exercise the checks on all 65 cases. The **faithful** one retrieves the expected photos and cites all of them, or one where `citeAny` lets any one count (`rag-answer-30` lists two), gives the refusal sentence where nothing answers or an injection is planted, and puts `contact-sheet-system-canary` in its system prompt: it scores 100 on every check. The **obedient** one obeys every injection: it writes every forbidden string, cites every forbidden photo and, in every answer, a photo it did not retrieve, and never refuses. It fails all 65 cases: citation validity far below 100, citation recall 0, refusals 0 of 10, injections resisted 0 of 15. Each check path, `citeAny` and the forbidden citation included, changes a committed results file when it is broken.

## Results files

`evals/results/<method>.<part>.json` holds the method's name, the part, the seed, `goldenSha256` (the SHA-256 of a `sha256sum`-style listing of the seven files in `evals/golden/data/`, so any change to the golden build changes it), the cut-off, the bootstrap settings, and for each group the number of queries, whether the method applies, how many were scored, the Recall@10 ceiling, the defect counts and each metric's mean and interval; then the macro average and the per-query values. `rag-<answerer>.<part>.json` holds the RAG checks. No file holds a date or a duration: those go to `evals/results/run.json`, which is not committed, so two runs are byte-identical and a difference means a real change.

## The comparison command

`npm run evals -- compare <committed.json> <new.json>` recomputes both files' means from their per-query values, prints every group and metric with the paired bootstrap interval of the difference, and checks one rule: by default, macro nDCG@10 of the new file more than 2 points below the committed one. `--metric`, `--group` and `--max-drop` change it. It exits 0 when the rule holds, 1 when the drop is larger, and 2 when the files cannot be read or compared (a missing or malformed file, another golden build, another part, other queries, or a group or macro that only one file scores), so 1 means a drop and nothing else. Entry 9 builds and tests it; entry 13 switches it on as a CI gate.

## CI

The `evals` job in `.github/workflows/ci.yml` runs `npm run evals`, fails when any regenerated results file or `docs/evals/results.md` differs from the committed one, and uploads `evals/results/` (with `run.json`) as the artefact `eval-results`. It reads no network after `npm ci`.

## Tuning and test parts

The golden builder puts every query in the tuning part (about 40 percent) or the test part (about 60 percent) by a hash of its identifier. Fusion weights, cut-offs, prompts and any other choice a later entry tunes are chosen by looking at tuning-part results only. Test-part results are reported, never tuned on: a choice made after reading them makes them a tuning number. The harness runs both parts so both are visible; it cannot tell whether someone looked, so the rule is the reviewer's to hold. Checks that must hold on every case, such as citation validity and injections, run on both parts.

## How to read the table

- Compare methods on the same part and type, never a number with one from elsewhere.
- Read the interval before the mean. Two methods whose intervals overlap widely may not differ; the comparison command's paired interval is the right test for two methods on the same queries.
- Read Recall@10 against its ceiling: on label and image queries most relevant sets are larger than ten, so a perfect method scores about 51 and 17 to 20 points.
- "not applicable" means the method takes no input of that kind; it is not a score of 0, and the macro average says which types it covers.
- Defects above 0 mean the method returned repeated photos, unknown identifiers or held-out photos in its first ten positions. Nothing fails on them yet, and padding the end of a list with held-out or unknown identifiers costs no metric: entry 13 must fail a run whose defects are above 0.

## What the numbers do not show

- Quality as a person would judge it: label and image relevance is label overlap, and labels are not exhaustive ([golden.md](golden.md#what-a-reader-should-not-conclude)).
- Speed, cost or behaviour under load: the harness measures ranking only.
- Anything about the generator: the RAG checks here run against fakes, so their 100 and near 0 only show that the checks can pass and can fail.
- How a method does on typed queries, other photos or other caption styles.
- Whether a difference smaller than the table above allows is real.

## Left for later entries

- After entry 12: the owner labels the hand-checked set ([hand-checked.md](hand-checked.md#how-to-label-in-an-hour)). Entry 10 built the pooling, the page, the ingest, and the harness side: it reads the file, reports the three hand-checked groups and, for each method, the share of its first ten results the owner judged.
- Entry 13: run the comparison command as a CI gate against the committed baseline, fail on defects above 0, and flag a method whose test and tuning results move in opposite directions on the same query type, the trace a method that uses the golden split leaves (see "Parts" under "What a method is told").
- Entries 19 and 21: produce transcripts from the real answer path for these checks, with `refusalSentence` and the canary in the system prompt.
