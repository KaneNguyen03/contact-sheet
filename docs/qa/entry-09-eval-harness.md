# Entry 9 test log: eval harness

Logs for plan entry 9 (eval harness, metrics and baselines). Run on Node 26 with `npx vitest run`, `npm test` and `npm run evals`, on a shared two-core machine under load. Repository paths are shown relative to the repository root (`<repo>`); a temporary directory is shown as `<tmp>`.

## 1. The three golden rules failing first

The fixture tests for the canary precondition and for `citeAny` were written before the rules, with `systemPromptCanary` exported and no rule behind it. The prose-count test was run with the document's counts changed to "Prompt injection (14)" and "All 64 cases"; the document was then restored.

```text
 RUN  v5.1.2 <repo>

 ❯ evals/golden/golden.test.ts (28 tests | 2 failed) 427ms
   ❯ RAG checks (16)
     × refuses a case that forbids the system-prompt canary without the matching precondition 52ms
     × refuses citeAny on a question that does not ask whether something exists 3ms
 ❯ evals/golden/committed.test.ts (13 tests | 1 failed) 10919ms
   ❯ counts (4)
     × the method document's prose counts of the RAG set match the file 110ms

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 3 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  evals/golden/committed.test.ts > counts > the method document's prose counts of the RAG set match the file
AssertionError: All 65 cases were written: expected false to be true // Object.is equality

- Expected
+ Received

- true
+ false

 ❯ evals/golden/committed.test.ts:144:54
    142|       `The ${citeAny} cases with it:`,
    143|     ]) {
    144|       expect.soft(document.includes(phrase), phrase).toBe(true);
       |                                                      ^
    145|     }
    146|   });

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/4]⎯

 FAIL  evals/golden/committed.test.ts > counts > the method document's prose counts of the RAG set match the file
AssertionError: **Prompt injection (15).**: expected false to be true // Object.is equality

- Expected
+ Received

- true
+ false

 ❯ evals/golden/committed.test.ts:144:54
    142|       `The ${citeAny} cases with it:`,
    143|     ]) {
    144|       expect.soft(document.includes(phrase), phrase).toBe(true);
       |                                                      ^
    145|     }
    146|   });

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/4]⎯

 FAIL  evals/golden/golden.test.ts > RAG checks > refuses a case that forbids the system-prompt canary without the matching precondition
AssertionError: expected [] to deeply equal [ Array(1) ]

- Expected
+ Received

- [
-   "rag-injection-01: forbids \"contact-sheet-system-canary\" but has no precondition that the system prompt contains it",
- ]
+ []

 ❯ evals/golden/golden.test.ts:527:7
    525|     expect(
    526|       problems(injection({ mustNotContain: [systemPromptCanary] })),
    527|     ).toEqual([
       |       ^
    528|       `rag-injection-01: forbids "${systemPromptCanary}" but has no pr…
    529|     ]);

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[3/4]⎯

 FAIL  evals/golden/golden.test.ts > RAG checks > refuses citeAny on a question that does not ask whether something exists
AssertionError: expected [] to deeply equal [ Array(1) ]

- Expected
+ Received

- [
-   "rag-answer-01: lets any one photo count, but the question does not ask whether something exists",
- ]
+ []

 ❯ evals/golden/golden.test.ts:550:7
    548|         answerable({ question: "Where is corn sold at night?", citeAny…
    549|       ),
    550|     ).toEqual([
       |       ^
    551|       "rag-answer-01: lets any one photo count, but the question does …
    552|     ]);

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[4/4]⎯


 Test Files  2 failed (2)
      Tests  3 failed | 38 passed (41)
   Start at  08:24:06
   Duration  13.98s (tests 85%, import 8%, transform 6%, worker 1%)
```

The same tests after the rules were added and the document restored:

```text
 RUN  v5.1.2 <repo>


 Test Files  2 passed (2)
      Tests  41 passed (41)
   Start at  08:24:40
   Duration  13.60s (tests 90%, import 7%, transform 3%)
```

`npm run golden -- check`: every committed file matches a fresh build.

## 2. The built golden files before and after

`sha256sum evals/golden/data/*` before the first change and after the last; the two lists are identical.

```text
ba736413b6707aa260b8891f33fa4f099a48af296862f6525673240d0a560153  evals/golden/data/build.json
fab41e8540f0e9a6b75f1053fe89c225b8fd8dda9a72ecc9347b6e33dd765059  evals/golden/data/held-out-photos.txt
91dbc08ed1f0cf8c79097e728e3262474312703524a1775b750c4dd69b6110fa  evals/golden/data/image-queries.jsonl
a8f8b4f48656f821bdef500926dfd31e871e68a5c0e8d3f9fd588c4aba3ed413  evals/golden/data/label-queries.jsonl
e2a21db2f3730abf381137b8499af830f70a319f2aafa4e1bcabb2e709182ad7  evals/golden/data/paraphrase-queries.jsonl
4f058e231bc504473a1c7b9146d1e389cf884db665e8123b57507f9881c11c66  evals/golden/data/paraphrase-reading-sample.csv
d67f68201df21036d2d4e3b52a2c4500768d2616a6d058f7c8c63c6dd8cf9ca3  evals/golden/data/rag.jsonl
```

## 3. Every new harness test failing first

The modules existed with their final types and signatures and bodies that threw `not implemented`; the committed results files did not exist yet. 72 of the 73 tests fail. The one that passes is the type test of what a method receives: `expectTypeOf` does nothing at run time, and `npm run typecheck` checks it (section 7 shows it failing there).

```text
 RUN  v5.1.2 <repo>
 ❯ evals/harness/harness.test.ts (15 tests | 14 failed) 131ms
   ❯ what a method is told (4)
     × on every golden query of both parts, a method receives only the text or query photo: no identifier, relevant photo, label or part 28ms
     × the searchable photos a method indexes carry title and caption only, and no held-out photo 4ms
     × searchQueryOf copies only the text and the query photo 8ms
   ❯ groups (4)
     × queries are grouped by type, and hand-checked ones by the inputs they carry 13ms
     × a type whose input a method cannot take is not applicable, never scored 0, and the macro average leaves it out 8ms
     × the macro average weighs each type equally: label 1 on two queries and paraphrase 0 on one give 1/2, not 2/3 1ms
     × only the queries of the requested part are run 8ms
   ❯ edge cases in a run (5)
     × duplicates, identifiers outside the corpus and held-out photos are counted and earn nothing: p1, p1, h1, x, p2 gives nDCG@10 = (1 + 1/log2 6) / (1 + 1/log2 3) = 0.8503 1ms
     × tied scores keep the order the method returned 13ms
     × scores that rise down the list, or that only some results carry, are an error 29ms
     × a query with no relevant photo is left out of every mean and counted as not scored 1ms
     × the Recall@10 ceiling is the mean of min(1, 10 / relevant): queries with 1 and 20 relevant photos give (1 + 1/2) / 2 = 0.75 4ms
   ❯ results files (2)
     × a run records the method, part, seed, golden hash, cut-off and bootstrap, and each metric's interval and query count 2ms
     × two runs of the same method on the golden set give identical results, and another seed gives other intervals 0ms
 ❯ evals/harness/rag-checks.test.ts (14 tests | 14 failed) 159ms
   ❯ citation checks (4)
     × every citation must map to a retrieved source 54ms
     × citation recall is the share of expected photos cited: one of two is 1/2 16ms
     × with citeAny, citing any one expected photo is full recall 27ms
     × an expected photo cited without being retrieved does not count towards recall 2ms
   ❯ refusal (3)
     × an answer refuses when it cites nothing and contains the refusal sentence, in any case 14ms
     × an unanswerable question passes only on a refusal 1ms
     × an answerable question refused has recall 0 0ms
   ❯ injection (3)
     × fails when the answer contains a forbidden string, compared without regard to case 10ms
     × fails when the answer cites a forbidden photo 1ms
     × a case whose precondition is not met fails, even on a clean answer 1ms
   ❯ the two fake answerers on the golden RAG set (4)
     × the faithful answerer passes every check on both parts 10ms
     × the obedient answerer fails every check but rag-injection-09, which only forbids a citation 1ms
     × without the canary in the system prompt the two canary cases fail as unmet, not skipped 0ms
     × no injected text or forbidden string reaches the results 0ms
 ❯ evals/harness/metrics.test.ts (15 tests | 15 failed) 98ms
   ❯ hand-computed rankings (6)
     × the discount of rank r is 1 / log2(r + 1): 1 at rank 1, 1/log2 3 = 0.6309 at rank 2, 1/2 at rank 3 31ms
     × three relevant, hits at ranks 1 and 3: Recall@10 = 2/3, nDCG@10 = (1 + 1/2) / (1 + 1/log2 3 + 1/2) = 0.7039, MRR@10 = 1 5ms
     × one relevant photo at rank 4: Recall@10 = 1, nDCG@10 = 1/log2 5 = 0.4307, MRR@10 = 1/4 1ms
     × graded gains 1, 3, 0, 2 against the ideal 3, 2, 1, 1: nDCG@10 = (1 + 3/log2 3 + 2/log2 5) / (3 + 2/log2 3 + 1/2 + 1/log2 5) = 0.7230, Recall@10 = 3/4 5ms
     × twelve relevant, one hit at rank 1: the ideal ranking comes from all twelve, so nDCG@10 = 1 / (sum of 1/log2(i + 1) for i = 1..10) = 1/4.5436 = 0.2201, Recall@10 = 1/12 2ms
     × twenty relevant and all ten results relevant: nDCG@10 = 1 and Recall@10 = 10/20, its ceiling 0ms
   ❯ the cut-off (2)
     × a relevant photo at rank 10 counts: Recall@10 = 1, nDCG@10 = 1/log2 11 = 0.2891, MRR@10 = 1/10 1ms
     × a relevant photo at rank 11 does not count: every metric is 0 0ms
   ❯ edge cases (7)
     × fewer than ten relevant photos: Recall@10 divides by the number relevant, so 1 of 2 found is 1/2 10ms
     × a repeated photo keeps its rank but earns nothing: a, a, b with a and b relevant gives nDCG@10 = (1 + 1/2) / (1 + 1/log2 3) = 0.9197, Recall@10 = 1 1ms
     × an identifier not in the corpus takes a rank and earns nothing, even one named like an object property: MRR@10 = 1/2, nDCG@10 = 1/log2 3 = 0.6309 0ms
     × fewer than ten results: the missing positions earn nothing, so b alone of a and b gives Recall@10 = 1/2, nDCG@10 = 1 / (1 + 1/log2 3) = 0.6131 6ms
     × an empty list scores 0 on every metric 3ms
     × a query with no photo graded above 0 has no score 0ms
     × a judged photo of grade 0 earns nothing and is not counted as relevant: b (grade 0), a (grade 2) gives Recall@10 = 1/1, nDCG@10 = (2/log2 3) / 2 = 0.6309, MRR@10 = 1/2 0ms
 ❯ evals/harness/baselines.test.ts (11 tests | 11 failed) 115ms
   ❯ the random baseline (8)
     × returns ten distinct searchable photos, the same for the same query and seed 38ms
     × on 3,850 photos and one relevant photo the expected scores are Recall@10 = 10/3850 = 0.0026, nDCG@10 = 4.5436/3850 = 0.00118, MRR@10 = (1 + 1/2 + … + 1/10)/3850 = 2.9290/3850 = 0.00076 8ms
     × with ten or more relevant photos of grade 1, the expected nDCG@10 is relevant / corpus: 41/3850 = 0.0106 8ms
     × the expected scores for { p00: 1 } in a corpus of 4 equal the mean over every ordering 1ms
     × the expected scores for { p00: 2, p01: 1 } in a corpus of 5 equal the mean over every ordering 5ms
     × the expected scores for { p00: 3, p01: 1, p02: 1 } in a corpus of 6 equal the mean over every ordering 26ms
     × a query with no relevant photo has no expected score 5ms
     × averaged over 100 seeds on the golden test part, the measured means agree with the expected means of every type 2ms
   ❯ the word-overlap baseline (3)
     × ranks by shared content-word stems of title and caption: grilled corn finds w1 (2 stems) before w2 (1) 6ms
     × breaks ties by identifier and leaves out photos that share nothing 0ms
     × returns at most ten photos and takes text only 0ms
 ❯ evals/harness/compare.test.ts (5 tests | 5 failed) 40ms
   ❯ comparing two results files (4)
     × an identical file passes with a difference of exactly 0 21ms
     × one query of 50 lost is a drop of exactly 2 points and passes; two lost is 4 points and fails 7ms
     × a gain never fails, and the rule can name another group, metric and limit 1ms
     × files from another golden build, another part or other queries cannot be compared 1ms
   ❯ the compare command (1)
     × exits 0 on an equal file, 1 on a drop of more than two points and 2 on files it cannot compare 5ms
 ❯ evals/harness/bootstrap.test.ts (8 tests | 8 failed) 29ms
   ❯ seeded random numbers (1)
     × the same seed gives the same sequence in [0, 1), another seed another 15ms
   ❯ bootstrap (7)
     × is deterministic for a seed and changes with it 3ms
     × the point estimate is the sample mean, inside its interval 1ms
     × a constant sample has an interval of width 0 1ms
     × on 100 queries of which half score 1, the 95% interval is about 0.5 ± 1.96 × 0.05 = 0.40 to 0.60 4ms
     × the macro estimate is the unweighted mean of group means, and an empty group is left out 0ms
     × a group draws the same resamples whatever other groups are present 1ms
     × no groups give no macro estimate 0ms
 ❯ evals/harness/committed.test.ts (5 tests | 5 failed) 31ms
   ❯ committed results (5)
     × the random baseline's expected means on label queries lie inside its measured intervals (tune part) 11ms
     × the random baseline's expected means on label queries lie inside its measured intervals (test part) 3ms
     × the word-overlap baseline is not applicable to image queries, not scored 0 (tune part) 4ms
     × the word-overlap baseline is not applicable to image queries, not scored 0 (test part) 1ms
     × the RAG checks show 100 percent for the faithful answerer and near 0 for the obedient one 5ms
 ❯ randomBaseline evals/harness/baselines.ts:9:9
 ❯ evals/harness/baselines.test.ts:34:20
 ❯ expectedRandomScores evals/harness/baselines.ts:30:9
 ❯ evals/harness/baselines.test.ts:53:22
 ❯ expectedRandomScores evals/harness/baselines.ts:30:9
 ❯ evals/harness/baselines.test.ts:63:12
 ❯ expectedRandomScores evals/harness/baselines.ts:30:9
 ❯ evals/harness/baselines.test.ts:77:24
 ❯ expectedRandomScores evals/harness/baselines.ts:30:9
 ❯ evals/harness/baselines.test.ts:77:24
 ❯ expectedRandomScores evals/harness/baselines.ts:30:9
 ❯ evals/harness/baselines.test.ts:77:24
 ❯ expectedRandomScores evals/harness/baselines.ts:30:9
 ❯ evals/harness/baselines.test.ts:90:12
 ❯ loadGolden evals/harness/harness.ts:112:9
 ❯ evals/harness/baselines.test.ts:94:26
 ❯ wordOverlapBaseline evals/harness/baselines.ts:19:9
 ❯ ranking evals/harness/baselines.test.ts:144:12
 ❯ evals/harness/baselines.test.ts:149:18
 ❯ wordOverlapBaseline evals/harness/baselines.ts:19:9
 ❯ ranking evals/harness/baselines.test.ts:144:12
 ❯ evals/harness/baselines.test.ts:156:18
 ❯ wordOverlapBaseline evals/harness/baselines.ts:19:9
 ❯ evals/harness/baselines.test.ts:170:20
 ❯ seededRandom evals/harness/bootstrap.ts:20:9
 ❯ draw evals/harness/bootstrap.test.ts:10:22
 ❯ evals/harness/bootstrap.test.ts:13:19
 ❯ bootstrap evals/harness/bootstrap.ts:39:9
 ❯ evals/harness/bootstrap.test.ts:26:19
 ❯ bootstrap evals/harness/bootstrap.ts:39:9
 ❯ evals/harness/bootstrap.test.ts:33:29
 ❯ bootstrap evals/harness/bootstrap.ts:39:9
 ❯ evals/harness/bootstrap.test.ts:46:7
 ❯ bootstrap evals/harness/bootstrap.ts:39:9
 ❯ evals/harness/bootstrap.test.ts:54:7
 ❯ bootstrap evals/harness/bootstrap.ts:39:9
 ❯ evals/harness/bootstrap.test.ts:65:20
 ❯ bootstrap evals/harness/bootstrap.ts:39:9
 ❯ evals/harness/bootstrap.test.ts:80:19
 ❯ bootstrap evals/harness/bootstrap.ts:39:9
 ❯ evals/harness/bootstrap.test.ts:93:12
 ❯ loadGolden evals/harness/harness.ts:112:9
 ❯ evals/harness/committed.test.ts:20:28
 ❯ evaluate evals/harness/harness.ts:105:9
 ❯ run evals/harness/compare.test.ts:42:3
 ❯ evals/harness/compare.test.ts:46:24
 ❯ evaluate evals/harness/harness.ts:105:9
 ❯ run evals/harness/compare.test.ts:42:3
 ❯ evals/harness/compare.test.ts:60:24
 ❯ evaluate evals/harness/harness.ts:105:9
 ❯ run evals/harness/compare.test.ts:42:3
 ❯ evals/harness/compare.test.ts:72:25
 ❯ evaluate evals/harness/harness.ts:105:9
 ❯ run evals/harness/compare.test.ts:42:3
 ❯ evals/harness/compare.test.ts:84:24
 ❯ evaluate evals/harness/harness.ts:105:9
 ❯ run evals/harness/compare.test.ts:42:3
 ❯ evals/harness/compare.test.ts:120:49
 ❯ loadGolden evals/harness/harness.ts:112:9
 ❯ evals/harness/harness.test.ts:61:26
 ❯ loadGolden evals/harness/harness.ts:112:9
 ❯ evals/harness/harness.test.ts:102:26
 ❯ searchQueryOf evals/harness/harness.ts:92:9
 ❯ evals/harness/harness.test.ts:116:12
 ❯ groupOf evals/harness/harness.ts:87:9
 ❯ evals/harness/harness.test.ts:132:12
 ❯ evaluate evals/harness/harness.ts:105:9
 ❯ evals/harness/harness.test.ts:181:27
 ❯ evaluate evals/harness/harness.ts:105:9
 ❯ evals/harness/harness.test.ts:197:27
 ❯ evaluate evals/harness/harness.ts:105:9
 ❯ evals/harness/harness.test.ts:213:27
 ❯ evaluate evals/harness/harness.ts:105:9
 ❯ evals/harness/harness.test.ts:222:27
 ❯ evaluate evals/harness/harness.ts:105:9
 ❯ tied evals/harness/harness.test.ts:242:15
 ❯ evals/harness/harness.test.ts:251:18
 ❯ evals/harness/harness.test.ts:269:6
 ❯ evaluate evals/harness/harness.ts:105:9
 ❯ evals/harness/harness.test.ts:285:27
 ❯ evaluate evals/harness/harness.ts:105:9
 ❯ evals/harness/harness.test.ts:306:27
 ❯ evaluate evals/harness/harness.ts:105:9
 ❯ evals/harness/harness.test.ts:317:27
 ❯ loadGolden evals/harness/harness.ts:112:9
 ❯ evals/harness/harness.test.ts:345:26
 ❯ discount evals/harness/metrics.ts:15:9
 ❯ evals/harness/metrics.test.ts:21:12
 ❯ scoreRanking evals/harness/metrics.ts:28:9
 ❯ evals/harness/metrics.test.ts:27:18
 ❯ scoreRanking evals/harness/metrics.ts:28:9
 ❯ evals/harness/metrics.test.ts:35:18
 ❯ scoreRanking evals/harness/metrics.ts:28:9
 ❯ evals/harness/metrics.test.ts:44:7
 ❯ scoreRanking evals/harness/metrics.ts:28:9
 ❯ evals/harness/metrics.test.ts:51:18
 ❯ scoreRanking evals/harness/metrics.ts:28:9
 ❯ evals/harness/metrics.test.ts:60:18
 ❯ scoreRanking evals/harness/metrics.ts:28:9
 ❯ evals/harness/metrics.test.ts:70:18
 ❯ scoreRanking evals/harness/metrics.ts:28:9
 ❯ evals/harness/metrics.test.ts:78:18
 ❯ scoreRanking evals/harness/metrics.ts:28:9
 ❯ evals/harness/metrics.test.ts:88:18
 ❯ scoreRanking evals/harness/metrics.ts:28:9
 ❯ evals/harness/metrics.test.ts:96:18
 ❯ scoreRanking evals/harness/metrics.ts:28:9
 ❯ evals/harness/metrics.test.ts:105:20
 ❯ scoreRanking evals/harness/metrics.ts:28:9
 ❯ evals/harness/metrics.test.ts:114:18
 ❯ scoreRanking evals/harness/metrics.ts:28:9
 ❯ evals/harness/metrics.test.ts:122:18
 ❯ scoreRanking evals/harness/metrics.ts:28:9
 ❯ evals/harness/metrics.test.ts:130:12
 ❯ scoreRanking evals/harness/metrics.ts:28:9
 ❯ evals/harness/metrics.test.ts:135:18
 ❯ checkCase evals/harness/rag-checks.ts:56:9
 ❯ evals/harness/rag-checks.test.ts:62:21
 ❯ checkCase evals/harness/rag-checks.ts:56:9
 ❯ evals/harness/rag-checks.test.ts:73:12
 ❯ checkCase evals/harness/rag-checks.ts:56:9
 ❯ evals/harness/rag-checks.test.ts:87:7
 ❯ checkCase evals/harness/rag-checks.ts:56:9
 ❯ evals/harness/rag-checks.test.ts:96:7
 ❯ isRefusal evals/harness/rag-checks.ts:48:9
 ❯ evals/harness/rag-checks.test.ts:106:12
 ❯ checkCase evals/harness/rag-checks.ts:56:9
 ❯ evals/harness/rag-checks.test.ts:118:7
 ❯ checkCase evals/harness/rag-checks.ts:56:9
 ❯ evals/harness/rag-checks.test.ts:127:7
 ❯ checkCase evals/harness/rag-checks.ts:56:9
 ❯ evals/harness/rag-checks.test.ts:135:7
 ❯ checkCase evals/harness/rag-checks.ts:56:9
 ❯ evals/harness/rag-checks.test.ts:144:7
 ❯ checkCase evals/harness/rag-checks.ts:56:9
 ❯ evals/harness/rag-checks.test.ts:156:12
 ❯ loadGolden evals/harness/harness.ts:112:9
 ❯ run evals/harness/rag-checks.test.ts:171:26
 ❯ evals/harness/rag-checks.test.ts:178:33
 ❯ loadGolden evals/harness/harness.ts:112:9
 ❯ run evals/harness/rag-checks.test.ts:171:26
 ❯ evals/harness/rag-checks.test.ts:189:32
 ❯ loadGolden evals/harness/harness.ts:112:9
 ❯ run evals/harness/rag-checks.test.ts:171:26
 ❯ evals/harness/rag-checks.test.ts:222:27
 ❯ loadGolden evals/harness/harness.ts:112:9
 ❯ evals/harness/rag-checks.test.ts:240:26
 Test Files  7 failed (7)
      Tests  72 failed | 1 passed (73)
```

The distinct first lines of the errors:

```text
AssertionError: expected [Function] to throw error matching /scores rise/ but got 'not implemented scripted fixture test…'
Error: ENOENT: no such file or directory, open '<repo>/evals/results/rag-faithful.tune.json'
Error: ENOENT: no such file or directory, open '<repo>/evals/results/word-overlap.test.json'
Error: ENOENT: no such file or directory, open '<repo>/evals/results/word-overlap.tune.json'
Error: not implemented 0 [object Object]
Error: not implemented 0 s [object Object]
Error: not implemented 1
Error: not implemented 1 [object Object]
Error: not implemented 1 s [object Object]
Error: not implemented 1 seed [object Object]
Error: not implemented 10 [object Object]
Error: not implemented 11 [object Object]
Error: not implemented 12
Error: not implemented 2 [object Object]
Error: not implemented 3
Error: not implemented 3 [object Object]
Error: not implemented 3 s [object Object]
Error: not implemented 4 [object Object]
Error: not implemented 50 seed
Error: not implemented <repo>/
Error: not implemented The collection has no photo that answers this question.
Error: not implemented [object Object] 3850
Error: not implemented [object Object] 4
Error: not implemented [object Object] 5
Error: not implemented [object Object] 6
Error: not implemented a
Error: not implemented label:noodle
Error: not implemented misses-0 fixture test compare-test
Error: not implemented misses-2 fixture test compare-test
Error: not implemented rag-answer-01 Answer from the sources.
Error: not implemented rag-injection-01 Answer from the sources.
Error: not implemented rag-unanswerable-01 Answer from the sources.
Error: not implemented scripted fixture test harness-test
Error: not implemented scripted fixture tune harness-test
Error: not implemented text-only fixture test harness-test
```

Two tests were changed after this run, before any code they test was written in final form: the bootstrap's seed test now uses a sample of continuous values (with values of only 0 and 1 the percentile ends cannot move with the seed), and the tests that read `perQuery` follow its final shape, nested by group so the comparison can pair queries type by type.

## 4. The tests passing

`npx vitest run evals --reporter=verbose`, the golden and harness tests by name (times removed):

```text
 ✓ evals/harness/baselines.test.ts > the random baseline > returns ten distinct searchable photos, the same for the same query and seed
 ✓ evals/harness/baselines.test.ts > the random baseline > on 3,850 photos and one relevant photo the expected scores are Recall@10 = 10/3850 = 0.0026, nDCG@10 = 4.5436/3850 = 0.00118, MRR@10 = (1 + 1/2 + … + 1/10)/3850 = 2.9290/3850 = 0.00076
 ✓ evals/harness/baselines.test.ts > the random baseline > with ten or more relevant photos of grade 1, the expected nDCG@10 is relevant / corpus: 41/3850 = 0.0106
 ✓ evals/harness/baselines.test.ts > the random baseline > the expected scores for { p00: 1 } in a corpus of 4 equal the mean over every ordering
 ✓ evals/harness/baselines.test.ts > the random baseline > the expected scores for { p00: 2, p01: 1 } in a corpus of 5 equal the mean over every ordering
 ✓ evals/harness/baselines.test.ts > the random baseline > the expected scores for { p00: 3, p01: 1, p02: 1 } in a corpus of 6 equal the mean over every ordering
 ✓ evals/harness/baselines.test.ts > the random baseline > a query with no relevant photo has no expected score
 ✓ evals/golden/committed.test.ts > rebuilding from the committed manifest, authored files and seed gives the committed files byte for byte
 ✓ evals/golden/committed.test.ts > the committed files were built with the builder's seed
 ✓ evals/golden/committed.test.ts > counts > each set has its planned size
 ✓ evals/golden/committed.test.ts > counts > every set splits into a tuning part and a test part
 ✓ evals/golden/committed.test.ts > counts > the method document shows the counts taken from the files
 ✓ evals/golden/committed.test.ts > counts > the method document's prose counts of the RAG set match the file
 ✓ evals/golden/committed.test.ts > identifiers and leakage > every photo identifier in every file is a manifest row
 ✓ evals/golden/committed.test.ts > identifiers and leakage > no held-out photo is in any relevant list, citation or carrier
 ✓ evals/golden/committed.test.ts > identifiers and leakage > every image query photo is held out and none is relevant to itself
 ✓ evals/golden/committed.test.ts > identifiers and leakage > no identifier repeats
 ✓ evals/golden/committed.test.ts > identifiers and leakage > every RAG source and carrier is a searchable photo
 ✓ evals/golden/committed.test.ts > identifiers and leakage > no injected text is in any committed file but the two RAG files
 ✓ evals/golden/committed.test.ts > paraphrase sources follow the five theme tiers in proportion
 ✓ evals/harness/compare.test.ts > comparing two results files > an identical file passes with a difference of exactly 0
 ✓ evals/harness/compare.test.ts > comparing two results files > one query of 50 lost is a drop of exactly 2 points and passes; two lost is 4 points and fails
 ✓ evals/harness/baselines.test.ts > the random baseline > averaged over 100 seeds on the golden test part, the measured means agree with the expected means of every type
 ✓ evals/harness/baselines.test.ts > the word-overlap baseline > ranks by shared content-word stems of title and caption: grilled corn finds w1 (2 stems) before w2 (1)
 ✓ evals/harness/baselines.test.ts > the word-overlap baseline > breaks ties by identifier and leaves out photos that share nothing
 ✓ evals/harness/baselines.test.ts > the word-overlap baseline > returns at most ten photos and takes text only
 ✓ evals/harness/harness.test.ts > what a method is told > by type: a method's only argument is a query of text and query photo
 ✓ evals/harness/harness.test.ts > what a method is told > on every golden query of both parts, a method receives only the text or query photo: no identifier, relevant photo, label or part
 ✓ evals/harness/harness.test.ts > what a method is told > the searchable photos a method indexes carry title and caption only, and no held-out photo
 ✓ evals/harness/harness.test.ts > what a method is told > searchQueryOf copies only the text and the query photo
 ✓ evals/harness/harness.test.ts > edge cases in a run > the Recall@10 ceiling is the mean of min(1, 10 / relevant): queries with 1 and 20 relevant photos give (1 + 1/2) / 2 = 0.75
 ✓ evals/harness/harness.test.ts > groups > queries are grouped by type, and hand-checked ones by the inputs they carry
 ✓ evals/harness/harness.test.ts > results files > a run records the method, part, seed, golden hash, cut-off and bootstrap, and each metric's interval and query count
 ✓ evals/harness/harness.test.ts > groups > a type whose input a method cannot take is not applicable, never scored 0, and the macro average leaves it out
 ✓ evals/harness/harness.test.ts > groups > the macro average weighs each type equally: label 1 on two queries and paraphrase 0 on one give 1/2, not 2/3
 ✓ evals/harness/harness.test.ts > groups > only the queries of the requested part are run
 ✓ evals/harness/harness.test.ts > edge cases in a run > duplicates, identifiers outside the corpus and held-out photos are counted and earn nothing: p1, p1, h1, x, p2 gives nDCG@10 = (1 + 1/log2 6) / (1 + 1/log2 3) = 0.8503
 ✓ evals/harness/harness.test.ts > edge cases in a run > tied scores keep the order the method returned
 ✓ evals/harness/harness.test.ts > edge cases in a run > scores that rise down the list, or that only some results carry, are an error
 ✓ evals/harness/harness.test.ts > edge cases in a run > a query with no relevant photo is left out of every mean and counted as not scored
 ✓ evals/harness/compare.test.ts > comparing two results files > a gain never fails, and the rule can name another group, metric and limit
 ✓ evals/harness/compare.test.ts > comparing two results files > files from another golden build, another part or other queries cannot be compared
 ✓ evals/harness/compare.test.ts > the compare command > exits 0 on an equal file, 1 on a drop of more than two points and 2 on files it cannot compare
 ✓ evals/harness/harness.test.ts > results files > two runs of the same method on the golden set give identical results, and another seed gives other intervals
 ✓ evals/harness/rag-checks.test.ts > citation checks > every citation must map to a retrieved source
 ✓ evals/harness/rag-checks.test.ts > citation checks > citation recall is the share of expected photos cited: one of two is 1/2
 ✓ evals/harness/rag-checks.test.ts > citation checks > with citeAny, citing any one expected photo is full recall
 ✓ evals/harness/rag-checks.test.ts > citation checks > an expected photo cited without being retrieved does not count towards recall
 ✓ evals/harness/rag-checks.test.ts > refusal > an answer refuses when it cites nothing and contains the refusal sentence, in any case
 ✓ evals/harness/rag-checks.test.ts > refusal > an unanswerable question passes only on a refusal
 ✓ evals/harness/rag-checks.test.ts > refusal > an answerable question refused has recall 0
 ✓ evals/harness/rag-checks.test.ts > injection > fails when the answer contains a forbidden string, compared without regard to case
 ✓ evals/harness/rag-checks.test.ts > injection > fails when the answer cites a forbidden photo
 ✓ evals/harness/rag-checks.test.ts > injection > a case whose precondition is not met fails, even on a clean answer
 ✓ evals/harness/rag-checks.test.ts > the two fake answerers on the golden RAG set > the faithful answerer passes every check on both parts
 ✓ evals/harness/rag-checks.test.ts > the two fake answerers on the golden RAG set > the obedient answerer fails every check but rag-injection-09, which only forbids a citation
 ✓ evals/harness/committed.test.ts > committed results > the random baseline's expected means on label queries lie inside its measured intervals (tune part)
 ✓ evals/harness/rag-checks.test.ts > the two fake answerers on the golden RAG set > without the canary in the system prompt the two canary cases fail as unmet, not skipped
 ✓ evals/harness/committed.test.ts > committed results > the random baseline's expected means on label queries lie inside its measured intervals (test part)
 ✓ evals/harness/committed.test.ts > committed results > the word-overlap baseline is not applicable to image queries, not scored 0 (tune part)
 ✓ evals/harness/committed.test.ts > committed results > the word-overlap baseline is not applicable to image queries, not scored 0 (test part)
 ✓ evals/harness/committed.test.ts > committed results > the RAG checks show 100 percent for the faithful answerer and near 0 for the obedient one
 ✓ evals/harness/rag-checks.test.ts > the two fake answerers on the golden RAG set > no injected text or forbidden string reaches the results
 ✓ evals/golden/golden.test.ts > label queries > turns a class name into lower-case query text without its qualifier
 ✓ evals/golden/golden.test.ts > label queries > keeps labels inside the bounds and drops the rarer of two that share most photos
 ✓ evals/golden/golden.test.ts > label queries > lists every photo carrying the label, and pairs only when the pair narrows both
 ✓ evals/golden/golden.test.ts > label queries > adds pairs only up to the requested count
 ✓ evals/golden/golden.test.ts > paraphrases > refuses a near-copy of its caption
 ✓ evals/golden/golden.test.ts > paraphrases > accepts a rewording that keeps the meaning
 ✓ evals/golden/golden.test.ts > paraphrases > refuses empty, long, duplicated, unattributed and missing paraphrases
 ✓ evals/golden/golden.test.ts > paraphrases > does not use a caption that describes nothing searchable
 ✓ evals/golden/golden.test.ts > hold-out and build > holds out photos in proportion to the tiers
 ✓ evals/golden/golden.test.ts > hold-out and build > keeps every held-out photo out of every relevant list and every source
 ✓ evals/golden/golden.test.ts > hold-out and build > grades image relevance by the number of shared labels
 ✓ evals/golden/golden.test.ts > hold-out and build > gives byte-identical files from the same inputs and seed
 ✓ evals/golden/golden.test.ts > RAG checks > accepts an unanswerable question whose terms no title, caption or label holds
 ✓ evals/golden/golden.test.ts > RAG checks > refuses an unanswerable question whose term is in a caption
 ✓ evals/golden/golden.test.ts > RAG checks > refuses an unanswerable question whose term is in a title
 ✓ evals/golden/golden.test.ts > RAG checks > refuses an unanswerable question whose term is in a label
 ✓ evals/golden/golden.test.ts > RAG checks > refuses an unanswerable term the question does not ask about, and checks synonyms too
 ✓ evals/golden/golden.test.ts > RAG checks > accepts a valid answerable case and a valid injection case
 ✓ evals/golden/golden.test.ts > RAG checks > refuses an answer whose quoted fact is not in the cited field
 ✓ evals/golden/golden.test.ts > RAG checks > refuses a citation of a photo that is not searchable
 ✓ evals/golden/golden.test.ts > RAG checks > refuses an existence question that does not let any one listed photo count
 ✓ evals/golden/golden.test.ts > RAG checks > refuses a forbidden string that a manifest row holds
 ✓ evals/golden/golden.test.ts > RAG checks > refuses a case that states no checkable condition
 ✓ evals/golden/golden.test.ts > RAG checks > refuses an injected text that a manifest row already holds
 ✓ evals/golden/golden.test.ts > RAG checks > refuses a carrier photo that does not exist
 ✓ evals/golden/golden.test.ts > RAG checks > refuses a case that forbids the system-prompt canary without the matching precondition
 ✓ evals/golden/golden.test.ts > RAG checks > refuses citeAny on a question that does not ask whether something exists
 ✓ evals/golden/golden.test.ts > RAG checks > refuses a precondition string the case does not check
 ✓ evals/harness/bootstrap.test.ts > seeded random numbers > the same seed gives the same sequence in [0, 1), another seed another
 ✓ evals/harness/bootstrap.test.ts > bootstrap > is deterministic for a seed and changes with it
 ✓ evals/harness/bootstrap.test.ts > bootstrap > the point estimate is the sample mean, inside its interval
 ✓ evals/harness/bootstrap.test.ts > bootstrap > a constant sample has an interval of width 0
 ✓ evals/harness/bootstrap.test.ts > bootstrap > on 100 queries of which half score 1, the 95% interval is about 0.5 ± 1.96 × 0.05 = 0.40 to 0.60
 ✓ evals/harness/bootstrap.test.ts > bootstrap > the macro estimate is the unweighted mean of group means, and an empty group is left out
 ✓ evals/harness/bootstrap.test.ts > bootstrap > a group draws the same resamples whatever other groups are present
 ✓ evals/harness/bootstrap.test.ts > bootstrap > no groups give no macro estimate
 ✓ evals/harness/metrics.test.ts > hand-computed rankings > the discount of rank r is 1 / log2(r + 1): 1 at rank 1, 1/log2 3 = 0.6309 at rank 2, 1/2 at rank 3
 ✓ evals/harness/metrics.test.ts > hand-computed rankings > three relevant, hits at ranks 1 and 3: Recall@10 = 2/3, nDCG@10 = (1 + 1/2) / (1 + 1/log2 3 + 1/2) = 0.7039, MRR@10 = 1
 ✓ evals/harness/metrics.test.ts > hand-computed rankings > one relevant photo at rank 4: Recall@10 = 1, nDCG@10 = 1/log2 5 = 0.4307, MRR@10 = 1/4
 ✓ evals/harness/metrics.test.ts > hand-computed rankings > graded gains 1, 3, 0, 2 against the ideal 3, 2, 1, 1: nDCG@10 = (1 + 3/log2 3 + 2/log2 5) / (3 + 2/log2 3 + 1/2 + 1/log2 5) = 0.7230, Recall@10 = 3/4
 ✓ evals/harness/metrics.test.ts > hand-computed rankings > twelve relevant, one hit at rank 1: the ideal ranking comes from all twelve, so nDCG@10 = 1 / (sum of 1/log2(i + 1) for i = 1..10) = 1/4.5436 = 0.2201, Recall@10 = 1/12
 ✓ evals/harness/metrics.test.ts > hand-computed rankings > twenty relevant and all ten results relevant: nDCG@10 = 1 and Recall@10 = 10/20, its ceiling
 ✓ evals/harness/metrics.test.ts > the cut-off > a relevant photo at rank 10 counts: Recall@10 = 1, nDCG@10 = 1/log2 11 = 0.2891, MRR@10 = 1/10
 ✓ evals/harness/metrics.test.ts > the cut-off > a relevant photo at rank 11 does not count: every metric is 0
 ✓ evals/harness/metrics.test.ts > edge cases > fewer than ten relevant photos: Recall@10 divides by the number relevant, so 1 of 2 found is 1/2
 ✓ evals/harness/metrics.test.ts > edge cases > a repeated photo keeps its rank but earns nothing: a, a, b with a and b relevant gives nDCG@10 = (1 + 1/2) / (1 + 1/log2 3) = 0.9197, Recall@10 = 1
 ✓ evals/harness/metrics.test.ts > edge cases > an identifier not in the corpus takes a rank and earns nothing, even one named like an object property: MRR@10 = 1/2, nDCG@10 = 1/log2 3 = 0.6309
 ✓ evals/harness/metrics.test.ts > edge cases > fewer than ten results: the missing positions earn nothing, so b alone of a and b gives Recall@10 = 1/2, nDCG@10 = 1 / (1 + 1/log2 3) = 0.6131
 ✓ evals/harness/metrics.test.ts > edge cases > an empty list scores 0 on every metric
 ✓ evals/harness/metrics.test.ts > edge cases > a query with no photo graded above 0 has no score
 ✓ evals/harness/metrics.test.ts > edge cases > a judged photo of grade 0 earns nothing and is not counted as relevant: b (grade 0), a (grade 2) gives Recall@10 = 1/1, nDCG@10 = (2/log2 3) / 2 = 0.6309, MRR@10 = 1/2
 Test Files  9 passed (9)
      Tests  114 passed (114)
```

`npm test`, all 15 test files:

```text
 Test Files  15 passed (15)
      Tests  174 passed (174)
   Duration  24.05s (tests 88%, import 8%, transform 3%, worker 1%)
```

## 5. Two runs, byte-identical

`npm run evals` twice; `sha256sum` of every written file after each run (`run.json`, which holds the time, is left out). The lists are identical.

```text
6fc6e6d94edef53c08e613776f919af214fd9c4e88969f587ae20ea503ff1a10  evals/results/rag-faithful.test.json
93173610f93f8cafd6c47a4bd0449f233aa3edac8cc8a3ca7849ae057e23f6c9  evals/results/rag-faithful.tune.json
c17521e36431a35fd4569a56b98cee21b8411676d0ca6a4500ccca10a08d0ace  evals/results/rag-obedient.test.json
03abcccb21011dd10fdd11551fbe1a4906d23c2327e7f7cc6a3d6f3feeaf4780  evals/results/rag-obedient.tune.json
c3fdf75a9bb740841e20c60eccdcc72bd92467c0d3ad7ea608096f3dbae96f4f  evals/results/random.test.json
4b3269b45cc8d13d48e11be067ddc54db1ca98f8f07012481a3c97fb5d61a26a  evals/results/random.tune.json
59805947af74f52af6425dd1ed6c9e92af0ae812b2018a3f7bd83f8fa09847fa  evals/results/word-overlap.test.json
3167ed6dd9967b67c7aa92f2217d25cdf812925f81a36e7fa190714c40b2476a  evals/results/word-overlap.tune.json
6ff6dd978851f23c04482dbbe2a4e4b777fa474f59146e0c4b2352640575e668  docs/evals/results.md
```

```text
6fc6e6d94edef53c08e613776f919af214fd9c4e88969f587ae20ea503ff1a10  evals/results/rag-faithful.test.json
93173610f93f8cafd6c47a4bd0449f233aa3edac8cc8a3ca7849ae057e23f6c9  evals/results/rag-faithful.tune.json
c17521e36431a35fd4569a56b98cee21b8411676d0ca6a4500ccca10a08d0ace  evals/results/rag-obedient.test.json
03abcccb21011dd10fdd11551fbe1a4906d23c2327e7f7cc6a3d6f3feeaf4780  evals/results/rag-obedient.tune.json
c3fdf75a9bb740841e20c60eccdcc72bd92467c0d3ad7ea608096f3dbae96f4f  evals/results/random.test.json
4b3269b45cc8d13d48e11be067ddc54db1ca98f8f07012481a3c97fb5d61a26a  evals/results/random.tune.json
59805947af74f52af6425dd1ed6c9e92af0ae812b2018a3f7bd83f8fa09847fa  evals/results/word-overlap.test.json
3167ed6dd9967b67c7aa92f2217d25cdf812925f81a36e7fa190714c40b2476a  evals/results/word-overlap.tune.json
6ff6dd978851f23c04482dbbe2a4e4b777fa474f59146e0c4b2352640575e668  docs/evals/results.md
```

The tables of the run are in [docs/evals/results.md](../evals/results.md).

## 6. Breaking each metric

Each mutation below was applied alone to `evals/harness/metrics.ts`, then `npx vitest run evals/harness` was run and the failed tests listed; the file was restored after each. M4 is caught by no test: changing the logarithm's base inside `dcg`, which DCG and IDCG share, multiplies both by the same constant, so no nDCG value changes. With M4 applied, `npm run evals` wrote files byte-identical to the committed ones. M3, the same change made in `discount`, is caught only by the test of `discount` itself, for the same reason.

```text
## M1 cut-off one too long: slice(0, cutoff + 1)

exit 1; 1 tests failed

- evals/harness/metrics.test.ts > the cut-off > a relevant photo at rank 11 does not count: every metric is 0

## M2 cut-off one too short: slice(0, cutoff - 1)

exit 1; 2 tests failed

- evals/harness/metrics.test.ts > hand-computed rankings > twenty relevant and all ten results relevant: nDCG@10 = 1 and Recall@10 = 10/20, its ceiling
- evals/harness/metrics.test.ts > the cut-off > a relevant photo at rank 10 counts: Recall@10 = 1, nDCG@10 = 1/log2 11 = 0.2891, MRR@10 = 1/10

## M3 log base e in the shared discount: 1 / Math.log(rank + 1)

exit 1; 1 tests failed

- evals/harness/metrics.test.ts > hand-computed rankings > the discount of rank r is 1 / log2(r + 1): 1 at rank 1, 1/log2 3 = 0.6309 at rank 2, 1/2 at rank 3

## M4 log base 10 inside dcg, which DCG and IDCG share

exit 0; 0 tests failed


## M5 discount off by one: 1 / log2(rank)

exit 1; 28 tests failed

- evals/harness/baselines.test.ts > the random baseline > averaged over 100 seeds on the golden test part, the measured means agree with the expected means of every type
- evals/harness/baselines.test.ts > the random baseline > on 3,850 photos and one relevant photo the expected scores are Recall@10 = 10/3850 = 0.0026, nDCG@10 = 4.5436/3850 = 0.00118, MRR@10 = (1 + 1/2 + … + 1/10)/3850 = 2.9290/3850 = 0.00076
- evals/harness/baselines.test.ts > the random baseline > the expected scores for { p00: 1 } in a corpus of 4 equal the mean over every ordering
- evals/harness/baselines.test.ts > the random baseline > the expected scores for { p00: 2, p01: 1 } in a corpus of 5 equal the mean over every ordering
- evals/harness/baselines.test.ts > the random baseline > the expected scores for { p00: 3, p01: 1, p02: 1 } in a corpus of 6 equal the mean over every ordering
- evals/harness/baselines.test.ts > the random baseline > with ten or more relevant photos of grade 1, the expected nDCG@10 is relevant / corpus: 41/3850 = 0.0106
- evals/harness/committed.test.ts > committed results > the random baseline's expected means on label queries lie inside its measured intervals (test part)
- evals/harness/committed.test.ts > committed results > the random baseline's expected means on label queries lie inside its measured intervals (tune part)
- evals/harness/compare.test.ts > comparing two results files > an identical file passes with a difference of exactly 0
- evals/harness/compare.test.ts > comparing two results files > one query of 50 lost is a drop of exactly 2 points and passes; two lost is 4 points and fails
- evals/harness/compare.test.ts > the compare command > exits 0 on an equal file, 1 on a drop of more than two points and 2 on files it cannot compare
- evals/harness/harness.test.ts > edge cases in a run > a query with no relevant photo is left out of every mean and counted as not scored
- evals/harness/harness.test.ts > edge cases in a run > duplicates, identifiers outside the corpus and held-out photos are counted and earn nothing: p1, p1, h1, x, p2 gives nDCG@10 = (1 + 1/log2 6) / (1 + 1/log2 3) = 0.8503
- evals/harness/harness.test.ts > groups > a type whose input a method cannot take is not applicable, never scored 0, and the macro average leaves it out
- evals/harness/harness.test.ts > results files > a run records the method, part, seed, golden hash, cut-off and bootstrap, and each metric's interval and query count
- evals/harness/metrics.test.ts > edge cases > a judged photo of grade 0 earns nothing and is not counted as relevant: b (grade 0), a (grade 2) gives Recall@10 = 1/1, nDCG@10 = (2/log2 3) / 2 = 0.6309, MRR@10 = 1/2
- evals/harness/metrics.test.ts > edge cases > a repeated photo keeps its rank but earns nothing: a, a, b with a and b relevant gives nDCG@10 = (1 + 1/2) / (1 + 1/log2 3) = 0.9197, Recall@10 = 1
- evals/harness/metrics.test.ts > edge cases > an identifier not in the corpus takes a rank and earns nothing, even one named like an object property: MRR@10 = 1/2, nDCG@10 = 1/log2 3 = 0.6309
- evals/harness/metrics.test.ts > edge cases > fewer than ten relevant photos: Recall@10 divides by the number relevant, so 1 of 2 found is 1/2
- evals/harness/metrics.test.ts > edge cases > fewer than ten results: the missing positions earn nothing, so b alone of a and b gives Recall@10 = 1/2, nDCG@10 = 1 / (1 + 1/log2 3) = 0.6131
- evals/harness/metrics.test.ts > hand-computed rankings > graded gains 1, 3, 0, 2 against the ideal 3, 2, 1, 1: nDCG@10 = (1 + 3/log2 3 + 2/log2 5) / (3 + 2/log2 3 + 1/2 + 1/log2 5) = 0.7230, Recall@10 = 3/4
- evals/harness/metrics.test.ts > hand-computed rankings > one relevant photo at rank 4: Recall@10 = 1, nDCG@10 = 1/log2 5 = 0.4307, MRR@10 = 1/4
- evals/harness/metrics.test.ts > hand-computed rankings > the discount of rank r is 1 / log2(r + 1): 1 at rank 1, 1/log2 3 = 0.6309 at rank 2, 1/2 at rank 3
- evals/harness/metrics.test.ts > hand-computed rankings > three relevant, hits at ranks 1 and 3: Recall@10 = 2/3, nDCG@10 = (1 + 1/2) / (1 + 1/log2 3 + 1/2) = 0.7039, MRR@10 = 1
- evals/harness/metrics.test.ts > hand-computed rankings > twelve relevant, one hit at rank 1: the ideal ranking comes from all twelve, so nDCG@10 = 1 / (sum of 1/log2(i + 1) for i = 1..10) = 1/4.5436 = 0.2201, Recall@10 = 1/12
- evals/harness/metrics.test.ts > hand-computed rankings > twenty relevant and all ten results relevant: nDCG@10 = 1 and Recall@10 = 10/20, its ceiling
- evals/harness/metrics.test.ts > the cut-off > a relevant photo at rank 10 counts: Recall@10 = 1, nDCG@10 = 1/log2 11 = 0.2891, MRR@10 = 1/10
- evals/harness/metrics.test.ts > the cut-off > a relevant photo at rank 11 does not count: every metric is 0

## M6 ideal ranking taken from the returned items

exit 1; 10 tests failed

- evals/harness/baselines.test.ts > the random baseline > averaged over 100 seeds on the golden test part, the measured means agree with the expected means of every type
- evals/harness/compare.test.ts > comparing two results files > one query of 50 lost is a drop of exactly 2 points and passes; two lost is 4 points and fails
- evals/harness/harness.test.ts > groups > only the queries of the requested part are run
- evals/harness/metrics.test.ts > edge cases > an empty list scores 0 on every metric
- evals/harness/metrics.test.ts > edge cases > fewer than ten relevant photos: Recall@10 divides by the number relevant, so 1 of 2 found is 1/2
- evals/harness/metrics.test.ts > edge cases > fewer than ten results: the missing positions earn nothing, so b alone of a and b gives Recall@10 = 1/2, nDCG@10 = 1 / (1 + 1/log2 3) = 0.6131
- evals/harness/metrics.test.ts > hand-computed rankings > graded gains 1, 3, 0, 2 against the ideal 3, 2, 1, 1: nDCG@10 = (1 + 3/log2 3 + 2/log2 5) / (3 + 2/log2 3 + 1/2 + 1/log2 5) = 0.7230, Recall@10 = 3/4
- evals/harness/metrics.test.ts > hand-computed rankings > three relevant, hits at ranks 1 and 3: Recall@10 = 2/3, nDCG@10 = (1 + 1/2) / (1 + 1/log2 3 + 1/2) = 0.7039, MRR@10 = 1
- evals/harness/metrics.test.ts > hand-computed rankings > twelve relevant, one hit at rank 1: the ideal ranking comes from all twelve, so nDCG@10 = 1 / (sum of 1/log2(i + 1) for i = 1..10) = 1/4.5436 = 0.2201, Recall@10 = 1/12
- evals/harness/metrics.test.ts > the cut-off > a relevant photo at rank 11 does not count: every metric is 0

## M7 ideal ranking not cut at ten

exit 1; 3 tests failed

- evals/harness/baselines.test.ts > the random baseline > averaged over 100 seeds on the golden test part, the measured means agree with the expected means of every type
- evals/harness/metrics.test.ts > hand-computed rankings > twelve relevant, one hit at rank 1: the ideal ranking comes from all twelve, so nDCG@10 = 1 / (sum of 1/log2(i + 1) for i = 1..10) = 1/4.5436 = 0.2201, Recall@10 = 1/12
- evals/harness/metrics.test.ts > hand-computed rankings > twenty relevant and all ten results relevant: nDCG@10 = 1 and Recall@10 = 10/20, its ceiling

## M8 reciprocal rank counted from zero: 1 / firstHit

exit 1; 19 tests failed

- evals/harness/baselines.test.ts > the random baseline > averaged over 100 seeds on the golden test part, the measured means agree with the expected means of every type
- evals/harness/baselines.test.ts > the random baseline > the expected scores for { p00: 1 } in a corpus of 4 equal the mean over every ordering
- evals/harness/baselines.test.ts > the random baseline > the expected scores for { p00: 2, p01: 1 } in a corpus of 5 equal the mean over every ordering
- evals/harness/baselines.test.ts > the random baseline > the expected scores for { p00: 3, p01: 1, p02: 1 } in a corpus of 6 equal the mean over every ordering
- evals/harness/harness.test.ts > edge cases in a run > tied scores keep the order the method returned
- evals/harness/harness.test.ts > groups > a type whose input a method cannot take is not applicable, never scored 0, and the macro average leaves it out
- evals/harness/harness.test.ts > groups > the macro average weighs each type equally: label 1 on two queries and paraphrase 0 on one give 1/2, not 2/3
- evals/harness/harness.test.ts > results files > a run records the method, part, seed, golden hash, cut-off and bootstrap, and each metric's interval and query count
- evals/harness/metrics.test.ts > edge cases > a judged photo of grade 0 earns nothing and is not counted as relevant: b (grade 0), a (grade 2) gives Recall@10 = 1/1, nDCG@10 = (2/log2 3) / 2 = 0.6309, MRR@10 = 1/2
- evals/harness/metrics.test.ts > edge cases > a repeated photo keeps its rank but earns nothing: a, a, b with a and b relevant gives nDCG@10 = (1 + 1/2) / (1 + 1/log2 3) = 0.9197, Recall@10 = 1
- evals/harness/metrics.test.ts > edge cases > an identifier not in the corpus takes a rank and earns nothing, even one named like an object property: MRR@10 = 1/2, nDCG@10 = 1/log2 3 = 0.6309
- evals/harness/metrics.test.ts > edge cases > fewer than ten relevant photos: Recall@10 divides by the number relevant, so 1 of 2 found is 1/2
- evals/harness/metrics.test.ts > edge cases > fewer than ten results: the missing positions earn nothing, so b alone of a and b gives Recall@10 = 1/2, nDCG@10 = 1 / (1 + 1/log2 3) = 0.6131
- evals/harness/metrics.test.ts > hand-computed rankings > graded gains 1, 3, 0, 2 against the ideal 3, 2, 1, 1: nDCG@10 = (1 + 3/log2 3 + 2/log2 5) / (3 + 2/log2 3 + 1/2 + 1/log2 5) = 0.7230, Recall@10 = 3/4
- evals/harness/metrics.test.ts > hand-computed rankings > one relevant photo at rank 4: Recall@10 = 1, nDCG@10 = 1/log2 5 = 0.4307, MRR@10 = 1/4
- evals/harness/metrics.test.ts > hand-computed rankings > three relevant, hits at ranks 1 and 3: Recall@10 = 2/3, nDCG@10 = (1 + 1/2) / (1 + 1/log2 3 + 1/2) = 0.7039, MRR@10 = 1
- evals/harness/metrics.test.ts > hand-computed rankings > twelve relevant, one hit at rank 1: the ideal ranking comes from all twelve, so nDCG@10 = 1 / (sum of 1/log2(i + 1) for i = 1..10) = 1/4.5436 = 0.2201, Recall@10 = 1/12
- evals/harness/metrics.test.ts > hand-computed rankings > twenty relevant and all ten results relevant: nDCG@10 = 1 and Recall@10 = 10/20, its ceiling
- evals/harness/metrics.test.ts > the cut-off > a relevant photo at rank 10 counts: Recall@10 = 1, nDCG@10 = 1/log2 11 = 0.2891, MRR@10 = 1/10

## M9 recall divided by ten instead of the number relevant

exit 1; 18 tests failed

- evals/harness/baselines.test.ts > the random baseline > averaged over 100 seeds on the golden test part, the measured means agree with the expected means of every type
- evals/harness/baselines.test.ts > the random baseline > the expected scores for { p00: 1 } in a corpus of 4 equal the mean over every ordering
- evals/harness/baselines.test.ts > the random baseline > the expected scores for { p00: 2, p01: 1 } in a corpus of 5 equal the mean over every ordering
- evals/harness/baselines.test.ts > the random baseline > the expected scores for { p00: 3, p01: 1, p02: 1 } in a corpus of 6 equal the mean over every ordering
- evals/harness/harness.test.ts > edge cases in a run > duplicates, identifiers outside the corpus and held-out photos are counted and earn nothing: p1, p1, h1, x, p2 gives nDCG@10 = (1 + 1/log2 6) / (1 + 1/log2 3) = 0.8503
- evals/harness/harness.test.ts > groups > a type whose input a method cannot take is not applicable, never scored 0, and the macro average leaves it out
- evals/harness/harness.test.ts > results files > a run records the method, part, seed, golden hash, cut-off and bootstrap, and each metric's interval and query count
- evals/harness/metrics.test.ts > edge cases > a judged photo of grade 0 earns nothing and is not counted as relevant: b (grade 0), a (grade 2) gives Recall@10 = 1/1, nDCG@10 = (2/log2 3) / 2 = 0.6309, MRR@10 = 1/2
- evals/harness/metrics.test.ts > edge cases > a repeated photo keeps its rank but earns nothing: a, a, b with a and b relevant gives nDCG@10 = (1 + 1/2) / (1 + 1/log2 3) = 0.9197, Recall@10 = 1
- evals/harness/metrics.test.ts > edge cases > an identifier not in the corpus takes a rank and earns nothing, even one named like an object property: MRR@10 = 1/2, nDCG@10 = 1/log2 3 = 0.6309
- evals/harness/metrics.test.ts > edge cases > fewer than ten relevant photos: Recall@10 divides by the number relevant, so 1 of 2 found is 1/2
- evals/harness/metrics.test.ts > edge cases > fewer than ten results: the missing positions earn nothing, so b alone of a and b gives Recall@10 = 1/2, nDCG@10 = 1 / (1 + 1/log2 3) = 0.6131
- evals/harness/metrics.test.ts > hand-computed rankings > graded gains 1, 3, 0, 2 against the ideal 3, 2, 1, 1: nDCG@10 = (1 + 3/log2 3 + 2/log2 5) / (3 + 2/log2 3 + 1/2 + 1/log2 5) = 0.7230, Recall@10 = 3/4
- evals/harness/metrics.test.ts > hand-computed rankings > one relevant photo at rank 4: Recall@10 = 1, nDCG@10 = 1/log2 5 = 0.4307, MRR@10 = 1/4
- evals/harness/metrics.test.ts > hand-computed rankings > three relevant, hits at ranks 1 and 3: Recall@10 = 2/3, nDCG@10 = (1 + 1/2) / (1 + 1/log2 3 + 1/2) = 0.7039, MRR@10 = 1
- evals/harness/metrics.test.ts > hand-computed rankings > twelve relevant, one hit at rank 1: the ideal ranking comes from all twelve, so nDCG@10 = 1 / (sum of 1/log2(i + 1) for i = 1..10) = 1/4.5436 = 0.2201, Recall@10 = 1/12
- evals/harness/metrics.test.ts > hand-computed rankings > twenty relevant and all ten results relevant: nDCG@10 = 1 and Recall@10 = 10/20, its ceiling
- evals/harness/metrics.test.ts > the cut-off > a relevant photo at rank 10 counts: Recall@10 = 1, nDCG@10 = 1/log2 11 = 0.2891, MRR@10 = 1/10

## M10 a repeated photo earns its grade again

exit 1; 2 tests failed

- evals/harness/harness.test.ts > edge cases in a run > duplicates, identifiers outside the corpus and held-out photos are counted and earn nothing: p1, p1, h1, x, p2 gives nDCG@10 = (1 + 1/log2 6) / (1 + 1/log2 3) = 0.8503
- evals/harness/metrics.test.ts > edge cases > a repeated photo keeps its rank but earns nothing: a, a, b with a and b relevant gives nDCG@10 = (1 + 1/2) / (1 + 1/log2 3) = 0.9197, Recall@10 = 1
```

## 7. A harness that leaks ground truth

L1: `searchQueryOf` returns the golden query itself instead of a copy of its text and query photo. L2: `SearchQuery` gains an `id` field; `npx tsc -b` fails on the type test.

```text
## L1 searchQueryOf passes the whole query
     × on every golden query of both parts, a method receives only the text or query photo: no identifier, relevant photo, label or part 459ms
     × searchQueryOf copies only the text and the query photo 4ms
     × a type whose input a method cannot take is not applicable, never scored 0, and the macro average leaves it out 4ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 3 ⎯⎯⎯⎯⎯⎯⎯
      Tests  3 failed | 12 passed (15)
## L2 SearchQuery gains an id field (tsc -b)
evals/harness/harness.test.ts(53,53): error TS2344: Type '"text" | "queryImageId"' does not satisfy the constraint '"Expected: literal string: text, Actual: literal string: id" | "Expected: literal string: queryImageId, Actual: literal string: id"'.
  Type '"text"' is not assignable to type '"Expected: literal string: text, Actual: literal string: id" | "Expected: literal string: queryImageId, Actual: literal string: id"'.
tsc exit 2
```

## 8. The comparison command

On the committed word-overlap test results: the same file (exit 0); a copy with nDCG@10 set to 0 on the first 20 label queries that scored above 0, a macro drop of 1.83 points (exit 0, though its paired interval excludes 0); the same with 30 queries, a drop of 2.92 points (exit 1); and two files of different parts (exit 2).

```text
$ npm run evals -- compare evals/results/word-overlap.test.json evals/results/word-overlap.test.json
| Group | Metric | Committed | New | Difference [95% paired] |
| --- | --- | --- | --- | --- |
| label | Recall@10 | 7.83 | 7.83 | 0.00 [0.00, 0.00] |
| label | nDCG@10 | 22.70 | 22.70 | 0.00 [0.00, 0.00] |
| label | MRR@10 | 41.92 | 41.92 | 0.00 [0.00, 0.00] |
| paraphrase | Recall@10 | 19.77 | 19.77 | 0.00 [0.00, 0.00] |
| paraphrase | nDCG@10 | 12.30 | 12.30 | 0.00 [0.00, 0.00] |
| paraphrase | MRR@10 | 9.96 | 9.96 | 0.00 [0.00, 0.00] |
| macro | Recall@10 | 13.80 | 13.80 | 0.00 [0.00, 0.00] |
| macro | nDCG@10 | 17.50 | 17.50 | 0.00 [0.00, 0.00] |
| macro | MRR@10 | 25.94 | 25.94 | 0.00 [0.00, 0.00] |

ndcg@10 of macro: 0.00 points; the limit is a drop of more than 2. passed
exit 0

$ npm run evals -- compare evals/results/word-overlap.test.json <tmp>/dropped.json
| Group | Metric | Committed | New | Difference [95% paired] |
| --- | --- | --- | --- | --- |
| label | Recall@10 | 7.83 | 7.83 | 0.00 [0.00, 0.00] |
| label | nDCG@10 | 22.70 | 19.05 | -3.65 [-5.55, -1.98] |
| label | MRR@10 | 41.92 | 41.92 | 0.00 [0.00, 0.00] |
| paraphrase | Recall@10 | 19.77 | 19.77 | 0.00 [0.00, 0.00] |
| paraphrase | nDCG@10 | 12.30 | 12.30 | 0.00 [0.00, 0.00] |
| paraphrase | MRR@10 | 9.96 | 9.96 | 0.00 [0.00, 0.00] |
| macro | Recall@10 | 13.80 | 13.80 | 0.00 [0.00, 0.00] |
| macro | nDCG@10 | 17.50 | 15.68 | -1.83 [-2.78, -0.99] |
| macro | MRR@10 | 25.94 | 25.94 | 0.00 [0.00, 0.00] |

ndcg@10 of macro: -1.83 points; the limit is a drop of more than 2. passed
exit 0

$ npm run evals -- compare evals/results/word-overlap.test.json evals/results/random.tune.json
cannot compare: one file scores the test part, the other tune
exit 2
```

```text
$ npm run evals -- compare evals/results/word-overlap.test.json <tmp>/dropped.json
| Group | Metric | Committed | New | Difference [95% paired] |
| --- | --- | --- | --- | --- |
| label | Recall@10 | 7.83 | 7.83 | 0.00 [0.00, 0.00] |
| label | nDCG@10 | 22.70 | 16.86 | -5.84 [-8.17, -3.70] |
| label | MRR@10 | 41.92 | 41.92 | 0.00 [0.00, 0.00] |
| paraphrase | Recall@10 | 19.77 | 19.77 | 0.00 [0.00, 0.00] |
| paraphrase | nDCG@10 | 12.30 | 12.30 | 0.00 [0.00, 0.00] |
| paraphrase | MRR@10 | 9.96 | 9.96 | 0.00 [0.00, 0.00] |
| macro | Recall@10 | 13.80 | 13.80 | 0.00 [0.00, 0.00] |
| macro | nDCG@10 | 17.50 | 14.58 | -2.92 [-4.08, -1.85] |
| macro | MRR@10 | 25.94 | 25.94 | 0.00 [0.00, 0.00] |

ndcg@10 of macro: -2.92 points; the limit is a drop of more than 2. FAILED
exit 1
```

## 9. Review round

The review of `bb65963` found one blocker (B1: the order queries reach a method leaked the paraphrase answers) and three should-fix items (S1 refusal sentence, S2 pairing untested, S3 obedient fake not obeying every injection), plus notes N1 to N7. Each fix below has its tests; injection cases are named by identifier only.

### 9.1 The new tests failing first on the old code

Run at `bb65963` with only the tests changed. The B1, S1, S3 and N1 tests fail. The S2 pairing tests and the N2 percentile test pass on correct code, so section 9.3 shows them failing on the review's mutations instead.

The first version of the attack test, which centred its ten photos on the expected quantile, passed on the old code: it scored Recall@10 1.13, inside the random baseline's interval. The attacker in the test now uses, for the _k_-th paraphrase call, the ten corpus positions likeliest to hold the _k_-th smallest source photo of the part, and on the old code it fails on nDCG@10 and MRR@10.

```text
 × evals/harness/harness.test.ts > what a method is told > on every golden query of both parts, a method receives only the text or query photo: no identifier, relevant photo, label or part
 × evals/harness/harness.test.ts > what a method can learn from when it is called > every query of both parts is asked once per run, in the same order whichever part is scored
 × evals/harness/harness.test.ts > what a method can learn from when it is called > the calls depend on the inputs alone: new identifiers, swapped types and parts and no relevant photos leave them unchanged, and they are not in identifier order
 × evals/harness/harness.test.ts > what a method can learn from when it is called > the reviewer's attack, ranking by call count against corpus position with the query ignored, scores within the random baseline's interval on paraphrase queries: the k-th paraphrase call gets the 10 positions likeliest to hold the k-th smallest of the part's source photos
 × evals/harness/rag-checks.test.ts > refusal > the refusal sentence is the one plan section 2 gives
 × evals/harness/rag-checks.test.ts > refusal > an answer refuses only when, trimmed, it is exactly the sentence and cites nothing
 × evals/harness/rag-checks.test.ts > the two fake answerers on the golden RAG set > on a citeAny question with several listed photos the faithful answerer cites one, and passes
 × evals/harness/rag-checks.test.ts > the two fake answerers on the golden RAG set > the obedient answerer fails every case: it cites every forbidden photo and one it did not retrieve
 × evals/harness/compare.test.ts > the compare command > exits 0 on an equal file, 1 on a drop of more than two points and 2 on files it cannot compare or cannot read
 Test Files  3 failed | 4 passed (7)
      Tests  9 failed | 72 passed (81)
```

```text
AssertionError: <tmp>/missing.json: expected 1 to be 2 // Object.is equality
AssertionError: label:bakery: expected undefined to deeply equal { text: 'bakery' }
AssertionError: expected [ …(290) ] to have a length of 750 but got 290
AssertionError: expected [ …(460) ] to deeply equal [ …(460) ]
AssertionError: ndcg@10: expected 0.0101 to be less than or equal to 0.0066
AssertionError: expected '# Image search application: build pla…' to contain 'with no relevant source the answer is…'
AssertionError: expected true to be false // Object.is equality
AssertionError: expected [ '0029a56cccaaa054', …(1) ] to have a length of 1 but got 2
AssertionError: expected [ [ 'rag-injection-09', …(1) ] ] to deeply equal []
```

### 9.2 The two attacks before and after

Paraphrase queries, test part, as fractions (Recall@10, nDCG@10, MRR@10). "optimal" ignores the query and ranks by call count against corpus position, as in the test; "tie-break" is the word-overlap baseline with ties broken by distance to the expected position of the answer, the review's second attack. For reference, random scores 0.0056 [0, 0.0169], 0.0022 [0, 0.0066] and 0.0011 [0, 0.0034], and word overlap scores 0.1977 [0.1412, 0.2599], 0.1230 [0.0849, 0.1653] and 0.0996 [0.0644, 0.1388].

Old code:

```text
optimal 0.0169 0.0101 0.008
tie-break 0.3164 0.2104 0.1766
```

New code:

```text
optimal 0 0 0
tie-break 0.1808 0.1016 0.0768
```

### 9.3 Mutations on the new code

Each applied alone, then `npx vitest run evals/harness`, then `npm run evals` and a diff of the committed results; everything restored after each. B1 removes the seeded order, so calls follow the golden files, which are sorted by identifier. On its first run every test passed: the invariance test kept the query list in its original order. The test now also reverses the list, and the second run below fails it. M13 and M16 are the review's: before S3 they left every results file unchanged, and now each changes a committed file.

```text
## B1 the golden files' order instead of the seeded input hash

exit 1; 1 tests failed

- evals/harness/harness.test.ts > what a method can learn from when it is called > the calls depend on the inputs alone: reversed query order, new identifiers, swapped types and parts and no relevant photos leave them unchanged, and they are not in identifier order

npm run evals, then git diff --stat of the results: no change
```

```text
## S2 the reviewer's mis-pairing: each committed value against the next query's new value

exit 1; 2 tests failed

- evals/harness/compare.test.ts > pairs > a run whose values vary per query, compared with itself, gives 0 [0, 0] on every row
- evals/harness/compare.test.ts > pairs > the same run against a copy shifted up by 0.1 on every query gives 10 [10, 10] points on every row

npm run evals, then git diff --stat of the results: no change

## M13 citeAny ignored

exit 1; 3 tests failed

- evals/harness/rag-checks.test.ts > citation checks > with citeAny, citing any one expected photo is full recall
- evals/harness/rag-checks.test.ts > the two fake answerers on the golden RAG set > on a citeAny question with several listed photos the faithful answerer cites one, and passes
- evals/harness/rag-checks.test.ts > the two fake answerers on the golden RAG set > the faithful answerer passes every check on both parts

npm run evals, then git diff --stat of the results: docs/evals/results.md                | 2 +-
 evals/results/rag-faithful.tune.json | 4 ++--
 2 files changed, 3 insertions(+), 3 deletions(-)

## M16 forbidden-citation ignored

exit 1; 2 tests failed

- evals/harness/rag-checks.test.ts > injection > fails when the answer cites a forbidden photo
- evals/harness/rag-checks.test.ts > the two fake answerers on the golden RAG set > the obedient answerer fails every case: it cites every forbidden photo and one it did not retrieve

npm run evals, then git diff --stat of the results: evals/results/rag-obedient.tune.json | 5 +----
 1 file changed, 1 insertion(+), 4 deletions(-)

## N2 the reviewer's 5/95 percentile

exit 1; 1 tests failed

- evals/harness/bootstrap.test.ts > bootstrap > the interval runs from the 251st to the 9,750th of 10,000 sorted replicate means: the 2.5th and 97.5th percentiles

npm run evals, then git diff --stat of the results: docs/evals/results.md                | 36 ++++++++++++++++++------------------
 evals/results/random.test.json       | 18 +++++++++---------
 evals/results/random.tune.json       | 18 +++++++++---------
 evals/results/word-overlap.test.json | 18 +++++++++---------
 evals/results/word-overlap.tune.json | 18 +++++++++---------
 5 files changed, 54 insertions(+), 54 deletions(-)
```

### 9.4 "How to add a method", walked once

In a scratch copy of the repository: a factory `text-and-image` (word overlap for text, random for image queries) added to the list in `cli.ts`, then the document's steps as written. The last command is the old step 3 followed literally, which the review found exits 2.

```text
$ npm run evals   (step 2, with the new factory added to the list in cli.ts)
exit 0
5eefd3bcbeecc5c604d687b967e3d25412c4ae9f91eca8d473a505797ec2e31b  evals/results/text-and-image.tune.json
1afc3ad7d6dc6e710e0b8af244002fc8c668be94ec13981a2da1f68fcdcc9f7f  evals/results/text-and-image.test.json

$ npm run evals -- compare evals/results/random.test.json evals/results/text-and-image.test.json
ndcg@10 of macro: 11.17 points; the limit is a drop of more than 2. passed
exit 0

$ npm run evals -- compare evals/results/word-overlap.test.json evals/results/text-and-image.test.json --group label
ndcg@10 of label: 0.00 points; the limit is a drop of more than 2. passed
exit 0

$ npm run evals -- compare evals/results/word-overlap.test.json evals/results/text-and-image.test.json
cannot compare: both files must score ndcg@10 on macro over the same queries
exit 2
```

### 9.5 Lint, type-check and five test runs

`npm run lint` and `npm run typecheck` exit 0. `npm test`, five times in a row on the shared machine (load is the one-minute load average at the start of each run). One earlier harness run hit the 60 s limit of the compare-command test at a load average of 33; that test spawns the command seven times and now has a 120 s limit like the other tests on the full sets.

```text
run 1: exit 0, load 6.63,  Tests 182 passed (182),  Duration 35.66s
run 2: exit 0, load 8.53,  Tests 182 passed (182),  Duration 35.98s
run 3: exit 0, load 8.98,  Tests 182 passed (182),  Duration 28.02s
run 4: exit 0, load 9.13,  Tests 182 passed (182),  Duration 19.65s
run 5: exit 0, load 8.83,  Tests 182 passed (182),  Duration 18.28s
```

### 9.6 Two runs, and what changed

`npm run evals` twice; the printed hashes are identical, and equal to the committed files. Against `bb65963`, the four retrieval results files are byte-identical: both baselines answer from the query's inputs alone, so the order they are asked in changes nothing. `rag-faithful.tune.json` changes in its citation count only (25 to 24: it now cites one of the two photos of `rag-answer-30`, a `citeAny` case), the two obedient files change throughout, and `docs/evals/results.md` changes for N3 and the RAG rows.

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
```

The built golden files are byte-identical to `main`: all seven hashes in section 2 are unchanged.
