# Documentation

Every document in this repository is listed here.

| Document                                       | What it holds                                                                                                                                                               |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [plan.md](plan.md)                             | The approved build plan: product, architecture, hosting, evals, observability, security, decisions and the pull-request plan.                                               |
| [design/](design/README.md)                    | Design brief, tokens and screen mock-ups.                                                                                                                                   |
| [spikes/](spikes/README.md)                    | Platform spike reports.                                                                                                                                                     |
| [data/](data/README.md)                        | Photo dataset: source, licences, attribution text, selection rule, counts, rerun and removal steps, and the manifest.                                                       |
| [data-model.md](data-model.md)                 | The D1 tables and why each exists, the pictures in R2, the seed, the read-only API, measured costs, what later entries must do, the limits and what entry 4 may overturn.   |
| [evals/golden.md](evals/golden.md)             | Golden dataset: how each eval set is built, its counts, biases and leakage rules, how to rebuild it and how to add a query.                                                 |
| [evals/hand-checked.md](evals/hand-checked.md) | Hand-checked set: the 50 written queries and their bias, pooling and its seeded order, the three grades, how to label in an hour and re-pool, and what 50 queries can show. |
| [evals/harness.md](evals/harness.md)           | Eval harness: the method interface, metric formulas and edge cases, intervals, baselines, RAG checks, results files and the comparison command.                             |
| [evals/results.md](evals/results.md)           | The current eval results table, written by `npm run evals`.                                                                                                                 |
| [qa/](qa/README.md)                            | Test logs, QA reports and signed checklists.                                                                                                                                |
| [../AGENTS.md](../AGENTS.md)                   | Commands and the rules every pull request follows.                                                                                                                          |
| [../README.md](../README.md)                   | What the project is, its status and how to run the checks.                                                                                                                  |
