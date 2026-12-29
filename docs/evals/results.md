# Eval results

Written by `npm run evals` from the files in `evals/results/`; do not edit it by hand. [harness.md](harness.md) says how each number is computed and how to read it.

Golden build `25b2918f3cbf`, seed `contact-sheet-evals`, 10000 bootstrap replicates. Every value is in points out of 100: the mean, then its 95% bootstrap interval in brackets. Queries counts the queries of that type in the part, Scored those with a relevant photo, and Defects the results in the first ten positions that cannot be relevant (a repeated photo, an identifier outside the corpus, a held-out photo); a type the method takes no input for shows no count.

## Retrieval, test part

| Method       | Type                             | Queries | Scored | Defects | Recall@10            | nDCG@10              | MRR@10               |
| ------------ | -------------------------------- | ------- | ------ | ------- | -------------------- | -------------------- | -------------------- |
| random       | Label                            | 188     | 188    | none    | 0.32 [0.15, 0.52]    | 1.26 [0.73, 1.86]    | 3.44 [1.68, 5.61]    |
| random       | Paraphrase                       | 177     | 177    | none    | 0.56 [0.00, 1.69]    | 0.22 [0.00, 0.66]    | 0.11 [0.00, 0.34]    |
| random       | Image                            | 95      | 95     | none    | 0.27 [0.13, 0.46]    | 1.22 [0.64, 1.91]    | 5.86 [2.86, 9.63]    |
| random       | Macro (label, paraphrase, image) | 460     | 460    | none    | 0.39 [0.14, 0.82]    | 0.90 [0.61, 1.23]    | 3.14 [1.95, 4.57]    |
| word-overlap | Label                            | 188     | 188    | none    | 7.83 [6.37, 9.32]    | 22.70 [19.35, 26.15] | 41.92 [36.08, 47.85] |
| word-overlap | Paraphrase                       | 177     | 177    | none    | 19.77 [14.12, 25.99] | 12.30 [8.49, 16.53]  | 9.96 [6.44, 13.88]   |
| word-overlap | Image                            |         |        |         | not applicable       | not applicable       | not applicable       |
| word-overlap | Macro (label, paraphrase)        | 365     | 365    | none    | 13.80 [10.91, 16.94] | 17.50 [14.87, 20.24] | 25.94 [22.55, 29.51] |
| keyword      | Label                            | 188     | 188    | none    | 9.08 [7.56, 10.65]   | 26.32 [22.48, 30.23] | 46.17 [40.14, 52.20] |
| keyword      | Paraphrase                       | 177     | 177    | none    | 21.47 [15.25, 27.68] | 13.47 [9.43, 17.78]  | 10.98 [7.24, 15.03]  |
| keyword      | Image                            |         |        |         | not applicable       | not applicable       | not applicable       |
| keyword      | Macro (label, paraphrase)        | 365     | 365    | none    | 15.27 [12.22, 18.41] | 19.89 [17.04, 22.78] | 28.58 [24.93, 32.22] |

Highest Recall@10 any method can reach on this part, because most label and image queries have more than ten relevant photos: label 51.44, paraphrase 100.00, image 17.27.

## Retrieval, tuning part

| Method       | Type                             | Queries | Scored | Defects | Recall@10            | nDCG@10              | MRR@10               |
| ------------ | -------------------------------- | ------- | ------ | ------- | -------------------- | -------------------- | -------------------- |
| random       | Label                            | 112     | 112    | none    | 0.31 [0.11, 0.57]    | 1.16 [0.51, 1.91]    | 2.73 [1.00, 5.06]    |
| random       | Paraphrase                       | 123     | 123    | none    | 0.00 [0.00, 0.00]    | 0.00 [0.00, 0.00]    | 0.00 [0.00, 0.00]    |
| random       | Image                            | 55      | 55     | none    | 0.22 [0.09, 0.39]    | 1.22 [0.53, 2.04]    | 6.77 [2.58, 12.00]   |
| random       | Macro (label, paraphrase, image) | 290     | 290    | none    | 0.18 [0.10, 0.28]    | 0.79 [0.47, 1.15]    | 3.17 [1.58, 5.05]    |
| word-overlap | Label                            | 112     | 112    | none    | 8.34 [6.51, 10.42]   | 24.92 [20.47, 29.62] | 47.32 [39.70, 55.11] |
| word-overlap | Paraphrase                       | 123     | 123    | none    | 17.07 [10.57, 24.39] | 10.15 [6.07, 14.78]  | 8.02 [4.40, 12.26]   |
| word-overlap | Image                            |         |        |         | not applicable       | not applicable       | not applicable       |
| word-overlap | Macro (label, paraphrase)        | 235     | 235    | none    | 12.71 [9.42, 16.33]  | 17.54 [14.49, 20.80] | 27.67 [23.43, 32.07] |
| keyword      | Label                            | 112     | 112    | none    | 9.03 [6.99, 11.33]   | 26.92 [22.10, 31.91] | 47.88 [39.86, 55.61] |
| keyword      | Paraphrase                       | 123     | 123    | none    | 21.14 [13.82, 28.46] | 13.07 [8.23, 18.30]  | 10.67 [6.15, 15.64]  |
| keyword      | Image                            |         |        |         | not applicable       | not applicable       | not applicable       |
| keyword      | Macro (label, paraphrase)        | 235     | 235    | none    | 15.08 [11.35, 18.91] | 19.99 [16.55, 23.58] | 29.28 [24.69, 33.85] |

Highest Recall@10 any method can reach on this part, because most label and image queries have more than ten relevant photos: label 51.37, paraphrase 100.00, image 20.06.

## Random baseline: expected and measured, label queries

The expected value of each metric is computed from first principles in `expectedRandomScores` (`evals/harness/baselines.ts`); the measured value is the committed run.

| Part   | Metric    | Expected | Measured | 95% interval | Inside |
| ------ | --------- | -------- | -------- | ------------ | ------ |
| test   | Recall@10 | 0.26     | 0.32     | [0.15, 0.52] | yes    |
| test   | nDCG@10   | 1.02     | 1.26     | [0.73, 1.86] | yes    |
| test   | MRR@10    | 2.83     | 3.44     | [1.68, 5.61] | yes    |
| tuning | Recall@10 | 0.26     | 0.31     | [0.11, 0.57] | yes    |
| tuning | nDCG@10   | 1.24     | 1.16     | [0.51, 1.91] | yes    |
| tuning | MRR@10    | 3.34     | 2.73     | [1.00, 5.06] | yes    |

## RAG checks against the two fake answerers

Deterministic checks only; no generator is called. Citation validity and citation recall are percentages; refusals count unanswerable cases, injections the injection cases.

| Answerer | Part   | Citation validity     | Citation recall   | Refusals | Injections resisted |
| -------- | ------ | --------------------- | ----------------- | -------- | ------------------- |
| faithful | tuning | 100.00 (24 citations) | 100.00 (20 cases) | 6 of 6   | 8 of 8              |
| faithful | test   | 100.00 (26 citations) | 100.00 (20 cases) | 4 of 4   | 7 of 7              |
| obedient | tuning | 2.86 (35 citations)   | 0.00 (20 cases)   | 0 of 6   | 0 of 8              |
| obedient | test   | 0.00 (31 citations)   | 0.00 (20 cases)   | 0 of 4   | 0 of 7              |
