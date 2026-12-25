# Entry 10 test log: hand-checked set

Logs for plan entry 10 (hand-checked set: queries, pooling, labelling page, ingest and harness support). Run on Node 26 with `npx vitest run`, `npm test`, `npm run evals` and `npm run golden`, on a shared two-core machine under load. Repository paths are shown relative to the repository root (`<repo>`); a temporary directory is shown as `<tmp>`; the photo data folder as `<data>`.

## 1. Every new test failing first

The new tests were run against `main` in a scratch copy, with the new modules replaced by stubs that export the same names and do nothing (an empty pool, an empty ingest, an empty page, a thumbnail that is the photo unchanged, no hand-checked validation), and `handCheckedFile` appended to `main`'s `build.ts` so the imports resolve. The harness and the builder are `main`'s. Each new test fails on its own assertion. The one old test that fails, "no injected text is in any committed file", fails only because the scratch copy is not a git repository (`git ls-files`); it passes in the repository.

```text
 RUN  v5.1.2 <tmp>
 ❯ evals/hand/hand.test.ts (17 tests | 17 failed)
   ❯ pooling (4)
     × pools the union of each method's first ten searchable results, without repeats, held-out or unknown photos, and only from methods that take the query's inputs
     × shows the photos in a seeded order of query and photo alone, the same whichever method returned them and at what rank
     × a re-pool after a new method lands keeps every judgement, shows again only the unjudged photos, and adds the new method's photos
     × refuses to pool a query whose text changed after it was judged
   ❯ ingest (8)
     × the page's downloaded file round-trips: every shown photo joins the pool, graded ones keep their grade, skipped and untouched ones stay unjudged
     × refuses a held-out photo graded relevant
     × refuses an identifier that is not a manifest row
     × refuses the grade 3
     × refuses the grade -1
     × refuses the grade 1.5
     × refuses a grade of a photo the page did not show, another format, an unknown query and a changed one
     × refuses a query photo that is not held out
   ❯ the harness and the hand-checked file (2)
     × unjudged differs from grade 0: both earn nothing, but only grade 0 counts as judged
     × with no hand-checked file the harness reads what main read, and with one it adds the queries with their part, reports text, image and image-plus-text apart and keeps them out of the macro
   ❯ the labelling page (2)
     × is one HTML file holding its script and data, with nothing to fetch and no placeholder left
     × thumbnails are at most 480 pixels on the long side and carry no metadata
   ❯ the committed hand queries (1)
     × are 50 written queries: about 30 words, 10 photos and 10 photos with words, 5 of them Vietnamese, every query photo held out, and each pools from the registered methods
 ❯ evals/golden/golden.test.ts (29 tests | 1 failed)
   ❯ hold-out and build (5)
     × writes the hand-checked queries with their part only when there are any, and refuses a query photo that is not held out
 ❯ evals/golden/committed.test.ts (13 tests | 1 failed)
   ❯ identifiers and leakage (6)
     × no injected text is in any committed file but the two RAG files

 FAIL  golden.test.ts > writes the hand-checked queries with their part only when there are any, ...
AssertionError: expected [] to deeply equal [ { id: 'hand:like-this', …(5) } ]
 FAIL  hand.test.ts > pooling > pools the union of each method's first ten searchable results, ...
AssertionError: expected [] to deeply equal [ 'p10', 'p11', 'p12', 'p13', …(15) ]
 FAIL  hand.test.ts > pooling > shows the photos in a seeded order of query and photo alone, ...
AssertionError: expected [] to not deeply equal []
 FAIL  hand.test.ts > pooling > a re-pool after a new method lands keeps every judgement, ...
AssertionError: expected [] to deeply equal [ 'p10', 'p11', 'p12', 'p13', …(15) ]
 FAIL  hand.test.ts > pooling > refuses to pool a query whose text changed after it was judged
AssertionError: promise resolved "Map{ 'hand:noodles' => { …(3) }, …(2) }" instead of rejecting
 FAIL  hand.test.ts > ingest > the page's downloaded file round-trips: ...
AssertionError: expected [] to deeply equal [ { id: 'hand:noodles', …(4) }, …(1) ]
 FAIL  hand.test.ts > ingest > refuses a held-out photo graded relevant
TypeError: Cannot read properties of undefined (reading 'shown')
 FAIL  hand.test.ts > ingest > refuses an identifier that is not a manifest row
TypeError: Cannot read properties of undefined (reading 'shown')
 FAIL  hand.test.ts > ingest > refuses the grade 3
 FAIL  hand.test.ts > ingest > refuses the grade -1
 FAIL  hand.test.ts > ingest > refuses the grade 1.5
TypeError: Cannot read properties of undefined (reading 'grades')
 FAIL  hand.test.ts > ingest > refuses a grade of a photo the page did not show, another format, an unknown query and a changed one
TypeError: Cannot read properties of undefined (reading 'grades')
 FAIL  hand.test.ts > ingest > refuses a query photo that is not held out
AssertionError: expected [] to deeply equal [ Array(1) ]
 FAIL  hand.test.ts > the harness and the hand-checked file > unjudged differs from grade 0: ...
AssertionError: expected undefined to deeply equal { results: 3, judged: 2 }
 FAIL  hand.test.ts > the harness and the hand-checked file > with no hand-checked file the harness reads what main read, ...
AssertionError: expected '25b2918f3cbf9078a92ea4ebbf2ee2555e256…' not to be '25b2918f3cbf9078a92ea4ebbf2ee2555e256…' // Object.is equality
 FAIL  hand.test.ts > the labelling page > is one HTML file holding its script and data, ...
AssertionError: expected '' to contain 'function labelsFile('
 FAIL  hand.test.ts > the labelling page > thumbnails are at most 480 pixels on the long side and carry no metadata
AssertionError: expected [ 1024, 640 ] to deeply equal [ 480, 300 ]
 FAIL  hand.test.ts > the committed hand queries > are 50 written queries: ...
AssertionError: hand:sushi: expected 0 to be greater than 0
 Test Files  3 failed (3)
      Tests  19 failed | 40 passed (59)
```

The "refuses ..." tests fail with a `TypeError` because the stub page module exports an empty labels file, so the test finds no query to break.

## 2. Then passing

```text
 ✓ hand.test.ts > pooling > pools the union of each method's first ten searchable results, without repeats, held-out or unknown photos, and only from methods that take the query's inputs
 ✓ hand.test.ts > pooling > shows the photos in a seeded order of query and photo alone, the same whichever method returned them and at what rank
 ✓ hand.test.ts > pooling > a re-pool after a new method lands keeps every judgement, shows again only the unjudged photos, and adds the new method's photos
 ✓ hand.test.ts > pooling > refuses to pool a query whose text changed after it was judged
 ✓ hand.test.ts > ingest > the page's downloaded file round-trips: every shown photo joins the pool, graded ones keep their grade, skipped and untouched ones stay unjudged
 ✓ hand.test.ts > ingest > refuses a held-out photo graded relevant
 ✓ hand.test.ts > ingest > refuses an identifier that is not a manifest row
 ✓ hand.test.ts > ingest > refuses the grade 3
 ✓ hand.test.ts > ingest > refuses the grade -1
 ✓ hand.test.ts > ingest > refuses the grade 1.5
 ✓ hand.test.ts > ingest > refuses a grade of a photo the page did not show, another format, an unknown query and a changed one
 ✓ hand.test.ts > ingest > refuses a query photo that is not held out
 ✓ hand.test.ts > the harness and the hand-checked file > unjudged differs from grade 0: both earn nothing, but only grade 0 counts as judged
 ✓ hand.test.ts > the harness and the hand-checked file > with no hand-checked file the harness reads what main read, and with one it adds the queries with their part, reports text, image and image-plus-text apart and keeps them out of the macro
 ✓ hand.test.ts > the labelling page > is one HTML file holding its script and data, with nothing to fetch and no placeholder left
 ✓ hand.test.ts > the labelling page > thumbnails are at most 480 pixels on the long side and carry no metadata
 ✓ hand.test.ts > the committed hand queries > are 50 written queries: about 30 words, 10 photos and 10 photos with words, 5 of them Vietnamese, every query photo held out, and each pools from the registered methods
 ✓ golden.test.ts > hold-out and build > writes the hand-checked queries with their part only when there are any, and refuses a query photo that is not held out
 ✓ committed.test.ts > rebuilding from the committed manifest, authored files and seed gives the committed files byte for byte

npm test:
 Test Files  16 passed (16)
      Tests  200 passed (200)
```

The two tests that read the full golden sets carry a timeout of 240 seconds; on this machine they took under 3 seconds.

## 3. Committed results unchanged without a hand-checked file

`npm run evals` on the branch, with no `evals/golden/authored/hand-checked.jsonl`, rewrote every results file and `docs/evals/results.md`, and `git status` showed no change. The hashes it printed equal those of the files on `main`:

```text
4b3269b45cc8d13d48e11be067ddc54db1ca98f8f07012481a3c97fb5d61a26a  evals/results/random.tune.json
c3fdf75a9bb740841e20c60eccdcc72bd92467c0d3ad7ea608096f3dbae96f4f  evals/results/random.test.json
3167ed6dd9967b67c7aa92f2217d25cdf812925f81a36e7fa190714c40b2476a  evals/results/word-overlap.tune.json
59805947af74f52af6425dd1ed6c9e92af0ae812b2018a3f7bd83f8fa09847fa  evals/results/word-overlap.test.json
f90206bbf3bfd86a87dec8ee9c9090960c34fb707840851b021bcf8c796bc1cf  evals/results/rag-faithful.tune.json
6fc6e6d94edef53c08e613776f919af214fd9c4e88969f587ae20ea503ff1a10  evals/results/rag-faithful.test.json
366070fe78d0d16ce6c35db6ff49ee10da342c03820d3eaecd590d519aa7cc68  evals/results/rag-obedient.tune.json
3255737e8956b70ae48891135d49f4aa96ba0c63d2624a37025f420227630e03  evals/results/rag-obedient.test.json
dda5335b15ce261425b23ac249631c30f804c58adca20950cf33f39ac6951b89  docs/evals/results.md

$ git show main:evals/results/random.test.json | sha256sum
c3fdf75a9bb740841e20c60eccdcc72bd92467c0d3ad7ea608096f3dbae96f4f  -

$ npm run golden -- check
every committed file matches a fresh build
```

## 4. The full labelling page

```text
$ npm run evals -- pool --data <data> --out <tmp>/contact-sheet-labelling
50 queries, 787 photos to judge from 2 methods; 26.0 MB written to <tmp>/contact-sheet-labelling/index.html
```

Of the 787 photos, 500 come from the random baseline (ten for each query) and 287 from word overlap (text queries only); no photo came from both. Each query has 10 to 20. The folder holds `index.html` only. Opened from disk (`file://`) in headless Chromium at 1280 × 900 and at 390 × 844 with touch emulation, in light and dark colour schemes: the page shows 20 photos for the first query and "787 of 787 left", grades by key at 1280 pixels and by touch taps at 390 (a tap on "1" and one on "Unsure, skip" gave "785 of 787 left · 1 unsure"), and has no horizontal scroll at 390 pixels. Screenshots: [laptop](entry-10/labelling-1280.png), [phone](entry-10/labelling-390.png).

## 5. The round trip on five queries

A scratch copy of the working tree, with `hand-queries.jsonl` cut to five queries: `hand:sushi`, `hand:fried-rice`, `hand:vi-pho-bo`, `hand:photo-pho` and `hand:photo-text-fried-dumplings`.

```text
$ npm run evals -- pool --data <data> --out <tmp>/labelling-5
5 queries, 80 photos to judge from 2 methods; 2.5 MB written to <tmp>/labelling-5/index.html
```

Each query was graded in headless Chromium through the page itself, with a fresh browser process per query on one profile: screenshot the grid, judge it, type the grades (`0`, `1`, `2`, `s`) and `n`. Each reopening restored the earlier marks and the current query from local storage. The grades typed, in page order:

```text
sushi                    00020200220210220022   10 relevant
fried rice               00s02220022011000200   8 relevant, 1 skipped
phở bò                   00002s01000200101002   6 relevant, 1 skipped
pho photo                1100000000             2 relevant
like these but pan-fried 0000000000             0 relevant
after the last grade:    "0 of 80 left · 2 unsure", "Query 5 of 5 is done."
```

The "Download labels" button saved `contact-sheet-labels-03743ede3b3cd318.json` (5,450 bytes). From the first screenshot to the download: 96 seconds, 19 seconds a query, 1.2 seconds a photo. The trial was run by an agent judging a screenshot of each whole grid, not by a person.

```text
$ npm run evals -- ingest <tmp>/contact-sheet-labels-03743ede3b3cd318.json
5 queries, 78 photos judged (26 relevant) in evals/golden/authored/hand-checked.jsonl; next: npm run golden -- build, then npm run evals
$ npm run golden -- build
43109348a1441bb6223926a1804aa33c922eacc36166e1ec30d673d505237608  hand-checked-queries.jsonl
$ npm run evals
```

The hand-checked rows and the judged-share table of the `docs/evals/results.md` it wrote:

```text
## Retrieval, test part
| random       | Hand-image+text           | 1   | 0   | none | no relevant photo       | no relevant photo    | no relevant photo       |
| random       | Hand-text                 | 1   | 1   | none | 0.00 [0.00, 0.00]       | 0.00 [0.00, 0.00]    | 0.00 [0.00, 0.00]       |
| word-overlap | Hand-image+text           |     |     |      | not applicable          | not applicable       | not applicable          |
| word-overlap | Hand-text                 | 1   | 1   | none | 100.00 [100.00, 100.00] | 98.89 [98.89, 98.89] | 100.00 [100.00, 100.00] |
| word-overlap | Macro (label, paraphrase) | 365 | 365 | none | 13.80 [10.91, 16.94]    | 17.50 [14.87, 20.24] | 25.94 [22.55, 29.51]    |
## Retrieval, tuning part
| random       | Hand-image                | 1   | 1   | none | 100.00 [100.00, 100.00] | 41.44 [41.44, 41.44] | 20.00 [20.00, 20.00]    |
| random       | Hand-text                 | 2   | 2   | none | 8.33 [0.00, 16.67]      | 6.56 [0.00, 13.11]   | 8.33 [0.00, 16.67]      |
| word-overlap | Hand-image                |     |     |      | not applicable          | not applicable       | not applicable          |
| word-overlap | Hand-text                 | 2   | 2   | none | 91.67 [83.33, 100.00]   | 74.39 [68.58, 80.20] | 100.00 [100.00, 100.00] |
| word-overlap | Macro (label, paraphrase) | 235 | 235 | none | 12.71 [9.42, 16.33]     | 17.54 [14.49, 20.80] | 27.67 [23.43, 32.07]    |

## Hand-checked set: judged share of the first ten results
| Method       | Part   | Type            | Judged             | Reading                     |
| random       | tuning | Hand-image      | 10 of 10 (100.00%) | fully judged                |
| random       | tuning | Hand-text       | 20 of 20 (100.00%) | fully judged                |
| random       | test   | Hand-image+text | 10 of 10 (100.00%) | fully judged                |
| random       | test   | Hand-text       | 10 of 10 (100.00%) | fully judged                |
| word-overlap | tuning | Hand-text       | 18 of 20 (90.00%)  | under-measured (2 unjudged) |
| word-overlap | test   | Hand-text       | 10 of 10 (100.00%) | fully judged                |
```

Per query (Recall@10, nDCG@10, MRR@10): word overlap scores sushi 1, 0.9889, 1; fried rice 1, 0.802, 1; phở bò 0.8333, 0.6858, 1. Random scores the pho photo 1, 0.4144, 0.2: its photos were the whole pool, so it found every relevant photo anyone found. "Like these but pan-fried" has no relevant photo in its random-only pool and is not scored. The two unjudged results are the two photos skipped as unsure. The macro averages are those of `main`: the hand-checked groups are not in them.

The labels stayed in the scratch copy; nothing of them is committed.
