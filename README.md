# Contact Sheet

A collection of 4,000 openly licensed street-food photographs that people will search by words, by an example photo or by both, and question in plain language, with answers that cite the photos they draw on. It is built in the open, one pull request per plan entry, and the measuring comes first: the dataset, the eval sets and the harness came first, and the first search method, by words, is scored in them and works on the page.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/design/screenshots/app/gallery-1440-dark.png">
  <img src="docs/design/screenshots/app/gallery-1440-light.png" width="360" alt="The gallery: the headline, a search box, a film strip, filter chips with their counts, and a numbered grid of street-food photos.">
</picture>

<sub>The gallery with the search box of plan entry 11, on the local runtime with the seeded collection; what is still being built stands dashed. Its photos are CC BY 2.0, credited in <a href="docs/design/screenshots/app/CREDITS.md">CREDITS.md</a>.</sub>

## What works today

- **The dataset.** 4,000 photos from Open Images V7, each with a human caption from Localized Narratives and its human-verified labels. [`manifest.jsonl`](docs/data/manifest.jsonl) holds one row per photo with its author, licence, links, caption, labels and SHA-256; a test fails on a row without an attribution field, a caption or a label name.
- **The golden set.** 300 label queries, 300 paraphrased known-item queries, 150 image queries and 65 RAG cases (40 answerable, 10 unanswerable, 15 prompt injections), built from the manifest, two files a language model wrote, and a recorded seed. The 150 query photos are held out, so 3,850 photos are searchable.
- **The eval harness.** Recall@10, nDCG@10 and MRR@10 with 95% bootstrap intervals, three methods (two baselines and keyword search), deterministic RAG checks, and a command that compares two results files with a paired interval. CI fails when a regenerated results file differs from the committed one.
- **The hand-checked set's tools.** 50 queries written as a visitor would type them, 5 in Vietnamese and 20 with a query photo; pooling; a labelling page in one HTML file that needs no server; and the ingest of its labels.
- **The database and the pictures behind an API.** A D1 schema whose checks, foreign keys and triggers refuse a wrong row on their own, a seed that puts the 3,850 searchable photos into D1 and their pictures into R2 (26,738 rows written; a second run writes nothing), and a read-only API: gallery pages with filters and counts, one photo with its attribution, and the pictures with caching, conditional and range requests. It runs on the local `workerd` runtime; no Cloudflare account is used yet. [data-model.md](docs/data-model.md)
- **The gallery and the photo page.** The collection in numbered frames, 18 a page, with the nine filter chips and their counts; the next page by a button; each photo with the credit line its licence asks for, its facts, caption and labels; every loading, empty, failed and offline state said in words; back, forward and reload keep the place in the list. No router package. [front-end.md](docs/front-end.md), [screenshots](docs/design/screenshots/app/README.md)
- **Search by words.** Type words and find photos: full-text search (SQLite FTS5, `bm25()`) over titles, captions and comments, the number found, the words left out, and where in each photo the words are. Marks and endings fold ("pho" finds "phở", "taco" finds "tacos"); nothing found, too long and failed each say so. The Worker and the eval harness run the same words, table and ranking, and a test holds them to the same photos in the same order. [data-model.md](docs/data-model.md#the-search), [screenshots](docs/design/screenshots/app/README.md#search-entry-11), [QA log](docs/qa/entry-11-keyword-search.md)
- **Tested as a visitor uses it.** Every pull request runs the site in a real Chrome on the local `workerd` runtime: every path at 390 and 1440 pixels by mouse and by keyboard, back, forward and reload, the network gone and back, search from the box to the photo and back, what is announced, the accessibility rules a program can check, and fifteen pages compared with reference pictures. A console error, a failed request or a request to another host fails the run. A failed run leaves a picture of the moment, the console and the requests. [QA log](docs/qa/entry-07-browser.md)

## Not built yet

- Search by meaning or by picture: no embeddings, no vector search, no fusion (plan entries 12 to 17). A slip in a word is not corrected.
- Answers: no language model is called anywhere. The RAG checks have only run against two fake answerers.
- Labels for the 50 hand-checked queries. Labelling waits for vector search, because today's pool comes from the two baselines and keyword search, and misses what neither finds.
- The platform spike (entry 4): the embedding model's retrieval quality, latency and CPU time on Workers are unknown.
- The application's pages beyond the gallery and the photo page: `/evals`, `/status` and the attribution page (entries 18, 24 and 31); tracing and the budget guard (entries 22 and 24).
- Sign-in, uploads, comments and moderation. Nothing is deployed.

## How it works

```mermaid
flowchart TB
  ING[ingest: Open Images V7 to manifest] --> GB[golden builder]
  AU[written paraphrases and RAG cases] --> GB
  GB --> H[eval harness]
  B[random and word-overlap baselines] --> H
  K[keyword search: words, table, ranking] --> H
  K --> W[Worker: /api/search]
  W --> V[visitor]
  H --> R[results files]
  H --> P[pool and labelling page]
```

The ingest picks photos by their verified labels in five themed tiers, drops every photo labelled with a face, a child or another excluded class, and downloads the rest from the dataset's mirror. The harness runs every registered method with one seed and writes results files that hold no date, so two runs give the same bytes.

## What is measured

Two baselines and keyword search. Points out of 100, the mean and its 95% bootstrap interval; the first four rows are the test part, the last two cover both parts:

| Measure                                   | Value                                                                             | Sample                                  | File                                                             |
| ----------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------- | ---------------------------------------------------------------- |
| Keyword search, macro nDCG@10             | 19.89 [17.04, 22.78]                                                              | 365 label and paraphrase queries        | [`keyword.test.json`](evals/results/keyword.test.json)           |
| Keyword minus word overlap, macro nDCG@10 | 2.39 [0.47, 4.34], paired: label 3.61 [1.61, 5.66], paraphrase 1.17 [−2.04, 4.53] | the same 365                            | [QA log](docs/qa/entry-11-keyword-search.md#the-eval-row)        |
| Word overlap, macro nDCG@10               | 17.50 [14.87, 20.24]                                                              | 365 label and paraphrase queries        | [`word-overlap.test.json`](evals/results/word-overlap.test.json) |
| Random, macro nDCG@10                     | 0.90 [0.61, 1.23]                                                                 | 460 label, paraphrase and image queries | [`random.test.json`](evals/results/random.test.json)             |
| Random against its expected value         | 6 of 6 inside the interval                                                        | label queries, both parts               | [`results.md`](docs/evals/results.md)                            |
| RAG checks                                | faithful fake 65 of 65, obedient fake 0 of 65                                     | 65 cases, both parts                    | [`evals/results/`](evals/results)                                |

Beside the table, forty searches written and judged by an agent, not by people: for 33 of them it accepted at least one of the first ten photos, for 19 the very first; they tuned nothing ([QA log](docs/qa/entry-11-keyword-search.md#forty-searches-by-an-agent)). Not measured: search by meaning or picture, any answer from a language model, what real visitors type, and speed and cost on an account. The RAG row shows only that the checks can pass and can fail. [harness.md](docs/evals/harness.md#what-the-numbers-do-not-show) gives the limits and the smallest difference these set sizes can detect.

## Decisions worth reading

- **Open Images V7 with Localized Narratives**, over PD12M and WIT: human captions and verified labels give evals without mass hand-labelling. Unsplash Lite was rejected because its terms forbid publishing the data. [plan.md, section 8](docs/plan.md#8-owner-decisions)
- **Photos from the dataset's mirror, not Flickr.** Flickr answered HTTP 429 after about 90 requests in a minute, and 20 of the 132 photos tried there were gone. [data/README.md](docs/data/README.md#source)
- **150 photos held out of the index**, so an image query cannot find itself first. [golden.md](docs/evals/golden.md#the-searchable-collection-is-3850-photos)
- **The labelling page orders photos by a hash**, so the labeller cannot tell which method returned a photo or at what rank. [hand-checked.md](docs/evals/hand-checked.md#pooling)

## Run the checks

Needs Node 26 and npm. `npm run evals` rewrites `evals/results/` and `docs/evals/results.md`, and `git diff` should then show nothing.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run evals
```

[AGENTS.md](AGENTS.md) lists the commands and the rules every pull request follows, [docs/README.md](docs/README.md) indexes the documents, and section 7 of the [plan](docs/plan.md) lists the entries.

## Licences

- Code: [MIT](LICENSE).
- Photos: each listed by Open Images as [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/), by the author its manifest row names; Open Images gives no warranty on any photo's licence. `npm run ingest` downloads them. The repository holds only the 29 the mock-ups use, credited in [CREDITS.md](docs/design/mockups/CREDITS.md), and three more inside two screenshots of the labelling page, credited in [`docs/qa/entry-10/CREDITS.md`](docs/qa/entry-10/CREDITS.md). [data/README.md](docs/data/README.md#attribution-the-application-must-show) gives the credit line each photo needs.
- Captions (Localized Narratives) and labels (Open Images V7): [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), Google LLC.
- Fonts: Be Vietnam Pro and IBM Plex Mono under the SIL Open Font License, each with its licence text in `src/styles/fonts/`.
- Test only: [axe-core](https://github.com/dequelabs/axe-core) 4.14.1, under the Mozilla Public License 2.0, a development dependency injected into the browser checks; nothing of it reaches the built site, and a check says so.
