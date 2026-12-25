# Entry 10 test log: hand-checked set

Logs for plan entry 10 (hand-checked set: queries, pooling, labelling page, ingest and harness support). Run on Node 26 with `npx vitest run`, `npm test`, `npm run evals` and `npm run golden`, on a shared two-core machine under load. Repository paths are shown relative to the repository root (`<repo>`); a temporary directory is shown as `<tmp>`; the photo data folder as `<data>`.

## 1. Every new test failing first

The new tests were run against `main` in a scratch copy, with the new modules replaced by stubs that export the same names and do nothing (an empty pool, an empty ingest, an empty page, a thumbnail that is the photo unchanged, no hand-checked validation), and `handCheckedFile` appended to `main`'s `build.ts` so the imports resolve. The harness and the builder are `main`'s. Every new test fails: twelve on their own assertion, and the six "refuses ..." tests (held-out photo, unknown identifier, the three grades, and the four refusals in one) on a `TypeError` from the stub, explained below the listing. The one old test that fails, "no injected text is in any committed file", fails only because the scratch copy is not a git repository (`git ls-files`); it passes in the repository.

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

The "refuses ..." tests fail with a `TypeError` because the stub page module exports an empty labels file, so the test finds no query to break. They are not shown failing on an assertion here; the review's mutation that lets ingest accept a held-out photo made the held-out test fail on its assertion.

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

Of the 787 photos, 500 come from the random baseline (ten for each query) and 287 from word overlap (text queries only); no photo came from both. Each query has 10 to 20. The folder holds `index.html` only. Opened from disk (`file://`) in headless Chromium at 1280 × 900 and at 390 × 844 with touch emulation, in light and dark colour schemes: the page shows 20 photos for the first query and "787 of 787 left", grades by key at 1280 pixels and by touch taps at 390 (a tap on "1" and one on "Unsure, skip" gave "785 of 787 left · 1 unsure"), and has no horizontal scroll at 390 pixels. Screenshots: [laptop](entry-10/labelling-1280.png), [phone](entry-10/labelling-390.png), retaken in the review round; photo credits in [entry-10/CREDITS.md](entry-10/CREDITS.md).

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

# Review round

The independent review of `e787c9a` failed the pull request with two blockers (B1, B2) and three should-fixes (S1 to S3). Sections 6 to 13 log the fixes. The ten-query round trip and the scroll checks ran in one headless Chromium process and one page for the whole session, with a reload in the middle; the viewport switched between 1280 × 900 and 390 × 844 (touch) on the same page.

## 6. New tests failing first, against `e787c9a`

A scratch copy of `e787c9a` with the new test files, and with neutral stubs appended so the imports resolve: `keyAction` returns nothing, `restoredState` an empty state, `stateText`, `storageKeyOf` and `labelsDownload` empty strings, `firstOpen` 0, `inSight` true, and `GradeConflicts` an empty subclass. `compare.ts` and `ingest.ts` are those of `e787c9a`.

```text
 Test Files  3 failed (3)
      Tests  19 failed | 21 passed (40)

hand.test.ts > pooling > a re-pool after a new method lands keeps every judgement, ...         (changed: uses the new ingest result)
    AssertionError: expected [ 'p10', 'p11', 'p12', 'p13', …(15) ] to deeply equal [ 'p12', 'p13', 'p14', 'p15', …(13) ]
hand.test.ts > ingest > the page's downloaded file round-trips: ...                             (changed: checks the page key)
    AssertionError: expected undefined to be 'test-page'
hand.test.ts > ingest > refuses a grade of a photo the page did not show, ... and a changed one (changed: the new message)
    AssertionError: expected 'hand:noodles: its text or query photo…' to match /^hand:noodles: the query in hand-quer…/
hand.test.ts > ingest > the same file twice changes nothing; a file that would change a stored grade is refused ...
    TypeError: Cannot read properties of undefined (reading 'map')
hand.test.ts > ingest > refuses a query that appears twice in one file
    AssertionError: expected 'accepted' to match /^hand:noodles: appears more than onc…/m
hand.test.ts > ingest > names every edited query in one refusal and says how to recover
    AssertionError: expected [ …(2) ] to have a length of 1 but got 2
hand.test.ts > ingest > accepts a file from another pool, ... counts the photos it shows that today's pool does not hold
    AssertionError: expected undefined to be 2
hand.test.ts > ingest > refuses a file with no page key, and a grade of a photo outside the pool in a stored file
    AssertionError: expected 'accepted' to be 'the file names no page'
hand.test.ts > the harness and the hand-checked file > unjudged differs from grade 0: ...      (changed: uses the new ingest result)
    TypeError: Cannot read properties of undefined (reading 'map')
labels.test.ts > keys > 0, 1 and 2 grade, S in either case marks unsure, arrows move, N and P change query, and nothing else acts
    AssertionError: expected [ undefined, undefined, …(3) ] to deeply equal [ { mark: +0 }, { mark: 1 }, …(3) ]
labels.test.ts > saved progress > what the page saves is what it resumes with: ...
    AssertionError: expected { marks: {}, query: +0, …(1) } to deeply equal { marks: { …(2) }, query: 2, …(1) }
labels.test.ts > saved progress > a first visit, an unreadable save and an out-of-range query start clean, ...
    AssertionError: expected { marks: {}, query: +0, …(1) } to deeply equal { …(3) }
labels.test.ts > saved progress > each pool saves under its own key
    AssertionError: expected '' to be 'contact-sheet-labels:page-key'
labels.test.ts > the download > names the file after the pool and holds every query of the page, the last one included, ...
    AssertionError: expected '' to be 'contact-sheet-labels-page-key.json'
labels.test.ts > which photo a key reaches > a query opens on its first photo without a choice, ...
    AssertionError: expected +0 to be 1
labels.test.ts > which photo a key reaches > a key marks a photo only when its top edge shows below the sticky header ...
    AssertionError: expected true to be false
compare.test.ts > comparing files that hold hand-checked groups > a file with hand groups compared with itself passes ...
    Error: both files must score ndcg@10 on macro over the same queries
compare.test.ts > comparing files that hold hand-checked groups > a drop on a macro group fails as before, ...
    Error: both files must score ndcg@10 on macro over the same queries
compare.test.ts > the compare command > exits 0 on an equal file, 1 on a drop of more than two points and 2 on files ... (changed)
    AssertionError: cannot compare: both files must score ndcg@10 on macro over the same queries
```

Nineteen fail: fourteen new tests, and five old ones changed for the new behaviour (marked "changed"; the compare command test gained the hand-group cases). Two fail on a `TypeError` because the old `ingestLabels` returns a list where the new one returns an object: the new "same file twice" test and the changed "unjudged" test. The other seventeen fail on their own assertion. Two new tests pass on `e787c9a` on purpose: "a re-pool keeps photos pooled earlier that no method returns any more" and "two files whose macro groups differ still cannot be compared" guard behaviour that was already right (the review's uncaught mutation M2b, and the refusal B1 must keep).

## 7. Then passing, five times under load

```text
run 1:       Tests  216 passed (216) (38 s, load 6.89)
run 2:       Tests  216 passed (216) (42 s, load 7.35)
run 3:       Tests  216 passed (216) (41 s, load 7.05)
run 4:       Tests  216 passed (216) (37 s, load 7.91)
run 5:       Tests  216 passed (216) (30 s, load 7.23)
```

`npm run lint` and `npm run typecheck` pass.

## 8. The review's three surviving mutations now fail

Each applied alone to `evals/hand/labels.ts`, then the file restored (`cmp` equal):

```text
## M7: the download leaves out the last query
     × names the file after the pool and holds every query of the page, the last one included, with its graded photos only
      Tests  1 failed | 6 passed (7)
## M8: resume ignores local storage
     × what the page saves is what it resumes with: every grade, every unsure, the open query and the choices since the last download
     × a first visit, an unreadable save and an out-of-range query start clean, and a value that is not a choice is dropped
      Tests  2 failed | 5 passed (7)
## M19: the S key stores grade 0
     × 0, 1 and 2 grade, S in either case marks unsure, arrows move, N and P change query, and nothing else acts
      Tests  1 failed | 6 passed (7)
```

The page now calls these functions directly; what stays in `page.ts` is reading the DOM and scrolling, checked in the browser (sections 10 and 11).

## 9. Committed results unchanged without a hand-checked file

```text
$ npm run evals            # no evals/golden/authored/hand-checked.jsonl
4b3269b45cc8d13d48e11be067ddc54db1ca98f8f07012481a3c97fb5d61a26a  evals/results/random.tune.json
c3fdf75a9bb740841e20c60eccdcc72bd92467c0d3ad7ea608096f3dbae96f4f  evals/results/random.test.json
3167ed6dd9967b67c7aa92f2217d25cdf812925f81a36e7fa190714c40b2476a  evals/results/word-overlap.tune.json
59805947af74f52af6425dd1ed6c9e92af0ae812b2018a3f7bd83f8fa09847fa  evals/results/word-overlap.test.json
f90206bbf3bfd86a87dec8ee9c9090960c34fb707840851b021bcf8c796bc1cf  evals/results/rag-faithful.tune.json
6fc6e6d94edef53c08e613776f919af214fd9c4e88969f587ae20ea503ff1a10  evals/results/rag-faithful.test.json
366070fe78d0d16ce6c35db6ff49ee10da342c03820d3eaecd590d519aa7cc68  evals/results/rag-obedient.tune.json
3255737e8956b70ae48891135d49f4aa96ba0c63d2624a37025f420227630e03  evals/results/rag-obedient.test.json
dda5335b15ce261425b23ac249631c30f804c58adca20950cf33f39ac6951b89  docs/evals/results.md
$ git status --porcelain -- evals/results docs/evals/results.md     # empty
$ git show main:docs/evals/results.md | sha256sum
dda5335b15ce261425b23ac249631c30f804c58adca20950cf33f39ac6951b89  -
$ npm run golden -- check
every committed file matches a fresh build
```

## 10. S1: the photo a key grades is the one on screen

The 50-query page (786 photos after the query changes), storage cleared, one browser. "Top" is the current card's top edge and "header" the sticky header's bottom edge, both in pixels from the top of the window; each change of query was made from the bottom of a long page.

| Width | Step                                     | Query                                | Top   | Header | Count after          |
| ----- | ---------------------------------------- | ------------------------------------ | ----- | ------ | -------------------- |
| 1280  | scrolled to the bottom                   | sushi                                | −2037 | 190    | 782 of 786 left      |
| 1280  | key 0 with the current card out of sight | sushi                                | 198   | 190    | 782 (nothing graded) |
| 1280  | key `n`                                  | barbecue                             | 198   | 190    |                      |
| 1280  | "Next query" button (mouse)              | coffee                               | 198   | 190    |                      |
| 1280  | select query 10                          | eating on plastic stools at night    | 488   | 412    |                      |
| 1280  | key 2                                    | graded card 1 of 20, the one on view |       |        | 781                  |
| 390   | scrolled to the bottom                   | eating on plastic stools at night    | −6519 | 304    |                      |
| 390   | key 0 with the current card out of sight |                                      | 312   | 304    | 781 (nothing graded) |
| 390   | key 0 again                              | graded the card now on view          |       |        | 780                  |
| 390   | key `n`                                  | where can I get a good burger?       | 266   | 258    |                      |
| 390   | "Next query" button                      | something with tofu                  | 284   | 276    |                      |
| 390   | select query 21                          | steamed dumplings in a bamboo basket | 464   | 388    |                      |
| 390   | key 1                                    | graded card 1 of 20, the one on view |       |        | 779                  |

The first run of this check found a defect, fixed before the run above: after the width changed from 1280 to 390, the header margin the page scrolls by was the old 190 pixels against a real 304, so "bring into view" parked the card under the header and the next key refused to grade it. The page now measures the header each time it scrolls.

## 11. The round trip on ten queries, one session

Five queries graded by key at 1280, then a reload, then five by tap at 390. Each grid was judged from a screenshot of the whole grid.

```text
barbecue                   keys  20202021020221100202
coffee                     keys  00121200s10100000000
something with tofu        keys  020ss0000000000s0000
churros with hot chocolate keys  02000000000022200022
fresh oysters              keys  00s00000000201s00000
reload: same query (17. fresh oysters), all 20 of its marks, help folded, "686 of 786 left · 6 unsure · 100 not downloaded"
tandoori chicken           taps  00000000s00000000000
gỏi cuốn                   taps  00200000000
the ramen photo            taps  0001100100
the calamari photo         taps  0000000000
same but with fish         taps  0000000000
Download labels -> contact-sheet-labels-f3b7e9f8f6a056b0.json (33,901 bytes)
page: "Sent to your downloads: contact-sheet-labels-f3b7e9f8f6a056b0.json (154 grades, 7 unsure)"; count "0 not downloaded"
"No file? Copy it as text": text box under the header (top 363, header 355), 33,880 characters selected, 50 queries
time from the first screenshot to the download: 179 s for 161 photos (an agent's pace)
```

The ingest chain, on a scratch copy of the working tree:

```text
## 1. first ingest
page f3b7e9f8f6a056b0: 154 new grades.
50 queries, 154 photos judged (31 relevant) in evals/golden/authored/hand-checked.jsonl; next: npm run golden -- build, then npm run evals
exit 0   912e75b5…bad1e  hand-checked.jsonl
## 2. the same file again
page f3b7e9f8f6a056b0: 0 new grades.
exit 0   912e75b5…bad1e  hand-checked.jsonl
## 3. an edited copy: two grades changed
hand:barbecue 0ce3a7cc54814851: stored grade 2, this file 0
hand:coffee 017bfa21979b477a: stored grade 2, this file 1
2 problems; nothing was written
These grades differ from the ones stored. To take this file's grades instead, run the same ingest with --overwrite.
exit 1   912e75b5…bad1e  hand-checked.jsonl
## 4. a query twice in one file
hand:sushi: appears more than once in the file
1 problems; nothing was written
exit 1
## 5. an empty file
<tmp>/empty.json: not a labels file (missing, empty or not JSON)
1 problems; nothing was written
exit 1   912e75b5…bad1e  hand-checked.jsonl
## 6. the edited copy with --overwrite, then the original with --overwrite
page f3b7e9f8f6a056b0: 0 new grades, 2 stored grades replaced (--overwrite).
exit 0   0db3db99…d3427  hand-checked.jsonl
page f3b7e9f8f6a056b0: 0 new grades, 2 stored grades replaced (--overwrite).
exit 0   912e75b5…bad1e  hand-checked.jsonl
## 7. build, score, compare
$ npm run golden -- build      ->  e4845bb5…dc4  hand-checked-queries.jsonl
$ npm run evals
$ npm run evals -- compare evals/results/random.test.json evals/results/random.test.json
ndcg@10 of macro: 0.00 points; the limit is a drop of more than 2. passed            exit 0
$ npm run evals -- compare evals/results/word-overlap.tune.json evals/results/word-overlap.tune.json
ndcg@10 of macro: 0.00 points; the limit is a drop of more than 2. passed            exit 0
$ npm run evals -- compare evals/results/random.test.json evals/results/word-overlap.test.json
cannot compare: both files must score ndcg@10 on macro over the same queries         exit 2
$ npm run evals -- compare evals/results/word-overlap.test.json evals/results/word-overlap.test.json --group hand-text
ndcg@10 of hand-text: 0.00 points; the limit is a drop of more than 2. passed        exit 0
```

The hand-checked rows and the judged-share table of the `results.md` it wrote:

```text
## Retrieval, test part
| random       | Hand-image                       | 4   | 0   | none | no relevant photo       | no relevant photo       | no relevant photo       |
| random       | Hand-image+text                  | 6   | 0   | none | no relevant photo       | no relevant photo       | no relevant photo       |
| random       | Hand-text                        | 15  | 3   | none | 0.00 [0.00, 0.00]       | 0.00 [0.00, 0.00]       | 0.00 [0.00, 0.00]       |
| random       | Macro (label, paraphrase, image) | 460 | 460 | none | 0.39 [0.14, 0.82]       | 0.90 [0.61, 1.23]       | 3.14 [1.95, 4.57]       |
| word-overlap | Hand-text                        | 15  | 3   | none | 100.00 [100.00, 100.00] | 100.00 [100.00, 100.00] | 100.00 [100.00, 100.00] |
| word-overlap | Macro (label, paraphrase)        | 365 | 365 | none | 13.80 [10.91, 16.94]    | 17.50 [14.87, 20.24]    | 25.94 [22.55, 29.51]    |
## Retrieval, tuning part
| random       | Hand-image                       | 6   | 1   | none | 100.00 [100.00, 100.00] | 53.91 [53.91, 53.91]    | 33.33 [33.33, 33.33]    |
| random       | Hand-image+text                  | 4   | 0   | none | no relevant photo       | no relevant photo       | no relevant photo       |
| random       | Hand-text                        | 15  | 3   | none | 5.56 [0.00, 16.67]      | 2.44 [0.00, 7.33]       | 5.56 [0.00, 16.67]      |
| random       | Macro (label, paraphrase, image) | 290 | 290 | none | 0.18 [0.10, 0.28]       | 0.79 [0.47, 1.15]       | 3.17 [1.58, 5.05]       |
| word-overlap | Hand-text                        | 15  | 3   | none | 94.44 [83.33, 100.00]   | 58.24 [28.91, 99.86]    | 53.33 [10.00, 100.00]   |
| word-overlap | Macro (label, paraphrase)        | 235 | 235 | none | 12.71 [9.42, 16.33]     | 17.54 [14.49, 20.80]    | 27.67 [23.43, 32.07]    |
## Hand-checked set: judged share of the first ten results
| random       | tuning | Hand-image      | 10 of 60 (16.67%)  | under-measured (50 unjudged)  |
| random       | tuning | Hand-image+text | 0 of 40 (0.00%)    | under-measured (40 unjudged)  |
| random       | tuning | Hand-text       | 30 of 150 (20.00%) | under-measured (120 unjudged) |
| random       | test   | Hand-image      | 10 of 40 (25.00%)  | under-measured (30 unjudged)  |
| random       | test   | Hand-image+text | 10 of 60 (16.67%)  | under-measured (50 unjudged)  |
| random       | test   | Hand-text       | 40 of 150 (26.67%) | under-measured (110 unjudged) |
| word-overlap | tuning | Hand-text       | 25 of 145 (17.24%) | under-measured (120 unjudged) |
| word-overlap | test   | Hand-text       | 29 of 141 (20.57%) | under-measured (112 unjudged) |
```

The macro rows equal the committed ones. Ten of 50 queries were labelled, so most first-ten results are unjudged and the table says so.

## 12. Queries replaced

Each new query was checked by a search of the searchable titles, captions and labels before it was settled (counts: photos whose title or caption match, then photos whose labels match).

| Old                                                       | New                                                          | Search                                                |
| --------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------- |
| `hand:vegetarian` "is there anything vegetarian?"         | `hand:tofu` "something with tofu"                            | tofu: 15 text, 5 labels                               |
| `hand:sweet-street` "something sweet from a street stall" | `hand:churros-chocolate` "churros with hot chocolate"        | churro: 12 text, 30 labels                            |
| `hand:queue` "people queuing for street food"             | `hand:fresh-oysters` "fresh oysters"                         | oyster: 10 text, 21 labels                            |
| `hand:fish-and-chips` "fish and chips" (a label query)    | `hand:tandoori-chicken` "tandoori chicken" (a dropped class) | tandoori: 1 text, 31 labels                           |
| `hand:vi-quan-via-he` "quán ăn vỉa hè buổi tối"           | `hand:vi-goi-cuon` "gỏi cuốn"                                | gỏi cuốn, summer or rice-paper roll: 4 text, 4 labels |
| `hand:photo-floating-market` photo `01306446506e295e`     | `hand:photo-calamari` photo `65f857604188e814`               | calamari or squid: 14 text, 11 labels                 |

None of the new texts is a label query's text. `hand:plastic-stools` stays as it was. The counts by kind and part are unchanged: text 15 and 15 (Vietnamese 3 and 2), image 6 and 4, image plus text 4 and 6.

## 13. Screenshots

Retaken from the final page: [laptop](entry-10/labelling-1280.png) and [phone](entry-10/labelling-390.png). They show the same three collection photos as before, credited in [entry-10/CREDITS.md](entry-10/CREDITS.md).
