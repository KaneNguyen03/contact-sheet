# Contact Sheet

A collection of 4,000 openly licensed street-food photographs that people will search by words, by an example photo or by both, and question in plain language, with answers that cite the photos they draw on. It is built in the open, one pull request per plan entry, and the measuring comes first: the dataset, the eval sets and the harness exist, and no search method does yet.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/design/screenshots/03-home-1440-dark.png">
  <img src="docs/design/screenshots/02-home-1440-light.png" width="480" alt="Mock-up of the home page: a search box that takes words, a photo or both, a film strip of grill photos, and a grid of street-food photos with the label each matched on.">
</picture>

<sub>A mock-up of the home page, approved in plan entry 2; the application does not draw it yet. The photos in it are CC BY 2.0, credited in <a href="docs/design/mockups/CREDITS.md">CREDITS.md</a>.</sub>

## What works today

- **The dataset.** 4,000 photos from Open Images V7, each with a human caption from Localized Narratives and its human-verified labels. [`manifest.jsonl`](docs/data/manifest.jsonl) holds one row per photo with its author, licence, source links, caption, labels and SHA-256, and a test fails on a row that lacks an attribution field, a caption or a label name.
- **The golden set.** 300 label queries, 300 paraphrased known-item queries, 150 image queries and 65 RAG cases (40 answerable, 10 unanswerable, 15 prompt injections), built from the manifest, two files a language model wrote, and a recorded seed. The 150 query photos are held out, so the searchable collection is 3,850 photos.
- **The eval harness.** Recall@10, nDCG@10 and MRR@10 with 95% bootstrap intervals, two baselines, deterministic RAG checks, and a command that compares two results files with a paired interval. CI runs it and fails when a regenerated results file differs from the committed one.
- **The hand-checked set's tools.** 50 queries written as a visitor would type them, 5 of them in Vietnamese and 20 with a query photo; pooling of every method's first ten results; a labelling page in one HTML file that needs no server or network; and the ingest of its labels.
- A Cloudflare Worker that answers `/api/health`, and a page that shows the application's name.

## Not built yet

- Search of any kind: no keyword index, no embeddings, no vector search, no fusion (plan entries 11 to 13).
- Answers: no language model is called anywhere. The RAG checks have only run against two fake answerers.
- Labels for the 50 hand-checked queries. Labelling waits for vector search, because today's pool comes from the two baselines and is mostly noise.
- The platform spike (entry 4): the embedding model's retrieval quality, latency and CPU time on Workers are unknown.
- A database, stored images, sign-in, uploads, comments and moderation. Nothing is deployed.

## How it works

```mermaid
flowchart LR
  OI[Open Images V7 and Localized Narratives] --> ING[ingest]
  ING --> MAN[manifest: 4,000 photos]
  MAN --> GB[golden builder]
  AU[written paraphrases and RAG cases] --> GB
  GB --> SETS[label, paraphrase, image and RAG sets]
  SETS --> H[eval harness]
  B[random and word-overlap baselines] --> H
  H --> R[results files]
  H --> P[pool] --> LP[labelling page] --> LI[label ingest]
```

The offline ingest picks photos by their verified labels in five themed tiers, drops every photo labelled with a face, a child or another excluded class, downloads the rest from the dataset's mirror and writes the manifest. The golden builder turns the manifest into eval sets. The harness runs every registered method over them with one seed and writes results files that hold no date, so two runs give the same bytes.

## What is measured

Only the baselines. Test part, points out of 100, the mean and its 95% bootstrap interval:

| Measure                           | Value                                         | Sample                                  | File                                                             |
| --------------------------------- | --------------------------------------------- | --------------------------------------- | ---------------------------------------------------------------- |
| Word overlap, macro nDCG@10       | 17.50 [14.87, 20.24]                          | 365 label and paraphrase queries        | [`word-overlap.test.json`](evals/results/word-overlap.test.json) |
| Random, macro nDCG@10             | 0.90 [0.61, 1.23]                             | 460 label, paraphrase and image queries | [`random.test.json`](evals/results/random.test.json)             |
| Random against its expected value | 6 of 6 inside the interval                    | label queries, both parts               | [`results.md`](docs/evals/results.md)                            |
| RAG checks                        | faithful fake 65 of 65, obedient fake 0 of 65 | 65 cases, both parts                    | [`evals/results/`](evals/results)                                |

Not measured: any real search method, any answer from a language model, quality as a person would judge it (label overlap stands in for it), speed and cost. The RAG row shows only that the checks can pass and can fail. [harness.md](docs/evals/harness.md#what-the-numbers-do-not-show) gives the limits and the smallest difference these set sizes can detect.

## Decisions worth reading

- **Open Images V7 with Localized Narratives**, over PD12M and WIT: human captions and verified labels give evals without mass hand-labelling. Unsplash Lite was rejected because its terms forbid publishing the data. [plan.md, section 8](docs/plan.md#8-owner-decisions)
- **Photos from the dataset's mirror, not Flickr.** Flickr answered HTTP 429 after about 90 requests in a minute, and 20 of the 132 photos tried there were gone. [data/README.md](docs/data/README.md#source)
- **150 photos held out of the index**, so an image query cannot find itself first. [golden.md](docs/evals/golden.md#the-searchable-collection-is-3850-photos)
- **The labelling page orders photos by a hash**, so the labeller cannot tell which method returned a photo or at what rank. [hand-checked.md](docs/evals/hand-checked.md#pooling)

## Run the checks

Needs Node 26 and npm.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run evals
```

`npm run evals` rewrites `evals/results/` and `docs/evals/results.md`; `git diff` should then show nothing. [AGENTS.md](AGENTS.md) lists the commands and the rules every pull request follows, [docs/README.md](docs/README.md) indexes the documents, and section 7 of the [plan](docs/plan.md) lists the entries.

## Licences

- Code: [MIT](LICENSE).
- Photos: each listed by Open Images as [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/), by the author its manifest row names; Open Images gives no warranty on any photo's licence. The collection's files are not in the repository: `npm run ingest` downloads them. The 29 photos the mock-ups use are, credited in [CREDITS.md](docs/design/mockups/CREDITS.md).
- Captions (Localized Narratives) and labels (Open Images V7): [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), Google LLC.
- Fonts: Be Vietnam Pro and IBM Plex Mono under the SIL Open Font License, each with its licence text in `src/styles/fonts/`.

[data/README.md](docs/data/README.md#attribution-the-application-must-show) gives the credit lines the application must show.
