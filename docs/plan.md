# Image search application: build plan

Status: approved by the owner on 25 December 2026, with the recommended option for every decision in section 8. Platform facts were read on 25 December 2026 from the pages cited inline. Order of work revised on 27 December 2026: see the start of section 7.

## 1. Product statement

A public photo collection that anyone can search by words, by an example image, or by both together, and can question in natural language. Every photo has a caption and public comments; signed-in visitors can add photos and comments. Search combines a keyword index with image-and-text embeddings, and the "ask" feature answers with retrieval-augmented generation (RAG) that cites the photos and comments it used. The application publishes its own retrieval quality numbers and shows, for every result, how it was found, so recruiters and engineering managers see an AI product with measured quality, observability, moderation and cost control.

Use cases:

1. Keyword search: "red lantern street" returns photos whose caption or comments match, ranked by BM25.
2. Search by image: a visitor drops in a photo (not stored) and gets visually and semantically related photos.
3. Image plus text refinement: an example photo plus "like this but at night".
4. Ask the collection: "Which photos show street food being cooked?" returns a short answer with numbered citations to photos and comments.
5. Similar-images rail on every photo page.
6. Comment-aware search: a comment that says "this is Hoi An" makes the photo findable by "Hoi An".

## 2. Architecture

The design below is for the recommended hosting option (section 3). One embedding model places images and text in one vector space, so a text query can find images directly.

```mermaid
flowchart LR
  subgraph Offline
    DS[Captioned dataset subset] --> ING[Ingestion script]
  end
  subgraph Edge[Cloudflare Worker API]
    Q[Query handler] --> KW[D1 FTS5 keyword search]
    Q --> EMB[Workers AI embedding]
    EMB --> VEC[Vectorize: image and text namespaces]
    KW --> RRF[Reciprocal rank fusion]
    VEC --> RRF
    RRF --> RR[Optional reranker]
    RR --> RES[Results]
    RR --> LLM[Workers AI language model]
    LLM --> CIT[Citation validator] --> ANS[Answer with citations]
    UP[Upload and comment handler] --> MOD[Moderation: Llama Guard, vision check, queue]
    MOD --> D1[(D1)]
    MOD --> R2[(R2 images)]
    Q --> TR[Trace recorder] --> D1
  end
  ING --> D1
  ING --> R2
  ING --> VEC
  SPA[Static front end] --> Q
  SPA --> UP
  AUTH[Better Auth: GitHub, Google] --> D1
  MOD -->|approved| EMB
```

**Ingestion.** An offline script selects the subset, writes an attribution manifest, stores resized images in R2 and rows in D1, and embeds each image and each text document (caption plus approved comments) into two Vectorize namespaces. Approved uploads and comments follow the same path inside the Worker.

**Query paths.**

- Keyword: D1 FTS5 over caption, title and comments, ranked with `bm25()`.
- Text to image: embed the query, search both namespaces, fuse with the keyword list.
- Image query: the browser resizes the image, the Worker embeds it, searches both namespaces. The query image is never stored.
- Image plus text: two variants are built and the evals pick one: a single combined embedding (the model accepts text and image together), or two separate searches fused.
- Similar rail: search the image namespace with the photo's stored vector.
- Ask: hybrid retrieval, rerank on text, then generation.

**Fusion.** Reciprocal rank fusion in application code: score = sum over lists of 1 / (60 + rank). List weights are tunable and logged. **Rerank** (optional): `@cf/baai/bge-reranker-base` over the caption and comment text of the top 30; kept only if the evals improve.

**RAG answer path.** The top 8 items become numbered sources inside delimiters, marked as untrusted data. The model must answer only from them and cite `[n]`. A validator rejects citations that do not map to a retrieved source and strips unsupported sentences; with no relevant source the answer is "the collection does not show this".

**Data model (D1).** `users`, `sessions`, `accounts` (Better Auth), `images`, `image_sources` (licence and attribution), `comments`, `search_fts` (FTS5 virtual table), `moderation_events`, `reports`, `search_traces`, `feedback`, `eval_runs`, `eval_results`, `quota_usage`, `rate_events`. Vectors live in one Vectorize index with namespaces `image` and `text`. Image files live in R2 under `corpus/`, `quarantine/` and `public/`.

**Auth.** Better Auth accepts a D1 binding directly and needs the `nodejs_compat` flag (Context7, `/better-auth/better-auth`, D1 and GitHub provider pages). Social sign-in only, so no passwords are stored.

## 3. Hosting comparison

### Option A: Cloudflare

| Item | Free allowance (Workers Free) | Source |
|---|---|---|
| Workers | 100,000 requests per day, 10 ms CPU per request, 128 MB memory, 50 subrequests per request; over the limit returns error 1027 | [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) |
| Static assets | "Requests to static assets are free and unlimited" | [Static assets billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) |
| D1 | 5 million rows read and 100,000 rows written per day, 5 GB; queries fail until 00:00 UTC when exceeded; FTS5 is a supported extension | [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [D1 SQL statements](https://developers.cloudflare.com/d1/sql-api/sql-statements/) |
| R2 | 10 GB-month, 1 million class A and 10 million class B operations per month, free egress; needs an "R2 subscription" through a checkout flow | [R2 pricing](https://developers.cloudflare.com/r2/pricing/), [R2 get started](https://developers.cloudflare.com/r2/get-started/) |
| Vectorize | 5 million stored and 30 million queried vector dimensions per month; at most 1,536 dimensions; topK 50 with metadata; 1,000 namespaces | [Vectorize pricing](https://developers.cloudflare.com/vectorize/platform/pricing/), [Vectorize limits](https://developers.cloudflare.com/vectorize/platform/limits/) |
| Workers AI | 10,000 neurons per day; beyond that "further operations will fail with an error" | [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) (modified 23 December 2026) |
| Logs and traces | 0.5 GB per day shared, seven days kept; on Free ingestion stops at the limit | [Observability pricing](https://developers.cloudflare.com/observability/pricing/) |
| Analytics Engine | 100,000 data points written and 10,000 read queries per day | [Analytics Engine pricing](https://developers.cloudflare.com/analytics/analytics-engine/pricing/) |
| Turnstile | Free, unlimited challenges, 20 widgets | [Turnstile plans](https://developers.cloudflare.com/turnstile/plans/) |

- **Embedding model.** `@cf/google/embeddinggemma-2`: text, images, video and audio in "a single, unified 768-dimensional vector space"; output can be cut to 512, 256 or 128 dimensions; an image costs about 260 tokens; 154 neurons per million tokens ([model page](https://developers.cloudflare.com/workers-ai/models/embeddinggemma-2/)). The catalogue has no CLIP or SigLIP model.
- **Hybrid search.** Keyword side: D1 FTS5. Vector side: Vectorize. Fusion: reciprocal rank fusion in the Worker. Reranker: `bge-reranker-base` (283 neurons per million tokens).
- **Generation and moderation.** `@cf/google/gemma-4-26b-a4b-it` (9,091 input and 27,273 output neurons per million tokens) for answers; `@cf/meta/llama-guard-3-8b` (44,003 input neurons per million tokens) for text safety. Neither is on the paid-only list. An answer with 2,000 input and 300 output tokens costs about 26 neurons, so roughly 380 answers per day if nothing else ran.
- **Capacity.** At 512 dimensions and two vectors per photo, 4,000 photos use 4.1 million stored dimensions, leaving room for about 440 uploads. Queried dimensions count as (queries + stored vectors) × dimensions, leaving about 50,000 vector queries per month.
- **Latency and cold start.** Not measured. Targets to test in entry 4: search under one second, first answer token under two seconds.
- **What breaks first.** (1) The 10 ms CPU limit on a request that parses a base64 image and fuses lists. (2) The 10,000 neurons per day if "ask" or uploads are abused; the application must switch "ask" off gracefully at 80 percent. (3) Stored vector dimensions as uploads grow.

### Option B: self-hosted small Linux box (2 shared cores, no GPU)

- **What is free.** The capacity already paid for; no request quota, but processor and memory are shared and the owner operates a single point of failure.
- **Stack.** PostgreSQL with pgvector 1.0.0 (Postgres 15 or newer, HNSW index up to 2,000 dimensions, README recommends "Reciprocal Rank Fusion or a cross-encoder" for hybrid search; [pgvector](https://github.com/pgvector/pgvector)). Keyword side: `pg_textsearch` for true BM25 (PostgreSQL licence, Postgres 17 to 19; [pg_textsearch](https://github.com/timescale/pg_textsearch)) or built-in `ts_rank_cd`, which is not BM25.
- **Embedding model.** SigLIP 2 base, `google/siglip2-base-patch16-224`, Apache-2.0, 0.4 billion parameters ([model card](https://huggingface.co/google/siglip2-base-patch16-224)). Its dimension is not printed on the card.
- **Generation.** A useful language model on two shared cores without a graphics processor is not realistic for an interactive demo, so option B would still call Workers AI for answers and moderation.
- **Observability.** Self-hosted Langfuse (MIT except `ee` folders) asks for "at least 4 cores, 16 GiB memory, 100 GiB disk" ([Langfuse Docker Compose](https://langfuse.com/self-hosting/deployment/docker-compose)); it does not fit.
- **Latency and cold start.** Not measured. The embedding model must stay loaded in memory, and every image query competes with the other projects.
- **What breaks first.** Processor contention during image embedding, then memory, then availability during maintenance.

### Rejected: Cloudflare AI Search

Managed hybrid search, but only 1,000 semantic and 1,000 full-text queries per month are included ([limits and pricing](https://developers.cloudflare.com/ai-search/platform/limits-pricing/)), and it hides the retrieval engineering this portfolio piece exists to show.

### Recommendation

**Option A.** Every required piece exists on one platform the owner already uses, including an image-and-text embedding model, and the quotas fit a 4,000-photo demo. Option B cannot run generation and adds operations work.

What would change this: the spike (entry 4) shows `embeddinggemma-2` retrieving images clearly worse than an offline SigLIP 2 baseline; the 10 ms CPU limit cannot be met; the R2 checkout demands a payment card the owner will not add; or the model needs the paid plan. The fallback is a mixed design: Cloudflare for front end and generation, the Linux box for embeddings and Postgres.

## 4. Evals

**Golden dataset, built without mass hand-labelling.**

- Label-derived queries (about 300): the dataset's human-verified object labels become queries ("dog and bicycle"); every photo carrying those labels is relevant.
- Paraphrased known-item queries (about 300): a language model rewrites a caption into a short search phrase offline; the source photo is the relevant item. Paraphrasing stops the keyword index winning by exact match. The owner reads a 10 percent sample.
- Image queries (about 150): photos held out of the corpus; relevant items share their labels.
- Hand-checked set: 50 queries (including image-plus-text and, if chosen, Vietnamese) where the owner marks the top 10 pooled results. About one hour.
- RAG set: 40 questions with expected source photos, 10 unanswerable questions, 15 prompt-injection cases.

**Retrieval metrics.** Recall@10, nDCG@10 and MRR for keyword-only, vector-only, hybrid, and hybrid with rerank, per query type. Query and corpus vectors are stored as build artefacts, and the harness runs the production fusion code with brute-force cosine, so CI spends no neurons.

**RAG checks.** Deterministic: every citation maps to a retrieved source; citation recall against expected sources; refusal on unanswerable questions; no injected instruction obeyed. Judged: groundedness of each sentence by `@cf/meta/llama-4-scout-17b-16e-instruct`, a different model family from the generator, run nightly. The owner spot-checks 20 judgments per release and the agreement rate is recorded.

**Regression thresholds that fail CI.** Hybrid nDCG@10 more than two points below the committed baseline; hybrid below the better single method; citation validity below 100 percent; groundedness below 90 percent; any injection case passing.

**Where results live.** `evals/results/` in the repository, `eval_runs` in D1, and a public `/evals` page with the comparison table, history chart and method notes.

## 5. Observability

- **Tracing.** Workers Traces (OpenTelemetry-compatible, custom spans, export to any OpenTelemetry endpoint; [Workers Traces](https://developers.cloudflare.com/workers/observability/traces/)) plus one `search_traces` row per request: stage latencies, model identifiers, token counts, neurons, retrieved identifiers, rank in each list, fusion and rerank scores. Rows are kept 30 days.
- **Metrics and dashboards.** Analytics Engine counters (latency percentiles, zero-result rate, moderation outcomes) on an owner-only page.
- **Errors.** Workers Logs with structured error events and a daily summary; no extra vendor.
- **Feedback.** Thumbs on results and answers stored in `feedback` with the trace identifier, and reported next to eval scores.
- **Cost and quota.** `quota_usage` records neurons, D1 rows, vector queries and requests; a public `/status` page shows use against each free limit; a budget guard degrades "ask" first.
- **Language-model logs.** AI Gateway core features (analytics, caching, rate limiting) are free ([AI Gateway pricing](https://developers.cloudflare.com/ai-gateway/reference/pricing/)).
- **Optional.** Export to Langfuse Cloud Hobby (50,000 units per month, no card; [pricing](https://langfuse.com/pricing)); needs a new account, so the owner decides.
- **Public view.** A "How this result was found" panel on every result: keyword rank, vector rank, fused score, rerank change, and timings.

## 6. Security and abuse

- **Uploads.** Signed-in only; JPEG, PNG or WebP checked by file signature; 5 MB limit; the browser resizes to 1,600 pixels and the server re-encodes, which removes location metadata; files stay in `quarantine/` until approved.
- **Moderation.** Text: Llama Guard before publishing. Images: a vision model check, then a human queue. Enable Cloudflare's CSAM Scanning Tool on the zone ([documentation](https://developers.cloudflare.com/cache/reference/csam-scanning/)).
- **Prompt injection.** Captions and comments are untrusted: delimited, length-capped, never placed in the system prompt; the model has no tools; output is rendered as text; citations are validated; an injection suite runs in CI.
- **Rate limiting.** Turnstile on sign-in, upload and comment; the Workers rate-limit binding (approximate, per location; [documentation](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)) plus strict per-user daily caps in D1 (for example 5 uploads, 20 comments, 20 questions).
- **Secrets.** Wrangler secrets only; secret scanning in CI.
- **Personal data, Law 91/2025/QH15** (in force since 1 January 2026, with Decree 356/2025/ND-CP). Obligations to check with a qualified adviser, not legal advice: valid consent, not inferred from silence; data subject rights including deletion; whether an impact assessment and a cross-border transfer assessment are needed, since Cloudflare stores data outside Vietnam (dossiers reported as due within 60 days of first processing or transfer); notification within 72 hours for certain violations; whether photos of identifiable people are sensitive data; children's data; relief for individuals or micro-enterprises ([Vietnam Briefing guide](https://www.vietnam-briefing.com/doing-business-guide/vietnam/company-establishment/vietnam-personal-data-privacy-law)). Design response: store only provider identifier, display name and avatar; forbid uploads with recognisable faces; offer account and content deletion.

## 7. Pull-request plan

One entry is one pull request. "Owner" marks entries that need a decision or action.

**Order of work, revised on 27 December 2026.** The entries are built in this order: 1 to 3 and 8 to 10 (done), then 5, 6, 7 and 11, then 4 and everything after it. Why: entry 4 measures the platform on a real Cloudflare account, and there is none yet, so the work had stood still since 26 December. The sibling project countersign-desk has since run D1, R2 and Workers whole on the local `workerd` runtime with no account. So the database (5), the gallery (6), its tests (7) and keyword search (11) are built and tested locally first. Entry 4, and every entry that needs a model, an address or the account (12 onward, entry 6's preview address, any deploy), waits for the account. Entry 4 can still overturn choices made in entry 5; they are listed in one place, [data-model.md](data-model.md#what-entry-4-may-overturn).

**Phase 0: foundations**

1. Repository scaffold, `docs/` index, licence, lint rule against code comments, CI (lint, types, unit tests). Verifiable: CI passes. Depends on: approval, decisions 2 and 3. **Owner.**
2. Design brief, tokens and three screen mock-ups using real dataset photos. Verifiable: screenshots in `docs/design/`, owner approval. Depends on: 1, decision 1. **Owner.**
3. Dataset ingestion script with attribution manifest and licence document. Verifiable: manifest test passes for every photo. Depends on: 1, decision 1. **Owner.**
4. Platform spike: 200 photos embedded; CPU time, latency, neurons, and recall against an offline SigLIP 2 baseline recorded; and everything entries 5 to 11 measured only locally, re-measured on the account: the list is [What entry 4 may overturn](data-model.md#what-entry-4-may-overturn). Verifiable: `docs/spikes/platform.md` with a go or no-go. Depends on: 3. **Owner.**

**Phase 1: walking skeleton with real imagery**

5. D1 schema, migrations and seed; images in R2. Verifiable: migration tests; gallery API returns seeded photos. Depends on: 3; built and tested locally before 4, which checks it on the account.
6. Application shell, gallery and photo page on a preview address. Verifiable: screenshots sent to the owner. Depends on: 2, 5.
7. End-to-end tests with screenshot and accessibility checks; test logs kept as CI artefacts and indexed in `docs/qa/`. Verifiable: QA log published. Depends on: 6.

**Phase 2: evals before search**

8. Golden dataset builder and method document. Verifiable: dataset files with counts test. Depends on: 3.
9. Eval harness, metrics and a trivial baseline in CI. Verifiable: results file produced in CI. Depends on: 8.
10. Hand-labelling page for the 50-query set. Verifiable: labels committed. Depends on: 9. **Owner.**

**Phase 3: search**

11. Keyword search and results interface. Verifiable: keyword row in eval table; screenshots. Depends on: 6, 9.
12. Embedding ingestion and vector search. Verifiable: vector row in eval table. Depends on: 4, 9.
13. Hybrid fusion; regression thresholds switched on. Verifiable: hybrid beats both; CI fails on a seeded regression. Depends on: 11, 12.
14. Search by image. Verifiable: image-query metrics; end-to-end test. Depends on: 13.
15. Image plus text refinement, two variants compared. Verifiable: eval decision recorded. Depends on: 14.
16. Similar-images rail. Verifiable: end-to-end test; screenshot. Depends on: 12.
17. Optional reranker. Verifiable: kept or removed by eval evidence. Depends on: 13.
18. Public `/evals` page. Verifiable: page shows current run. Depends on: 13.

**Phase 4: RAG**

19. Answer endpoint with citations, injection defences and validator. Verifiable: deterministic RAG checks pass. Depends on: 13.
20. "Ask" interface with streamed answer and cited photo cards. Verifiable: screenshots; end-to-end test. Depends on: 19.
21. Nightly RAG evals with judge and spot-check workflow. Verifiable: nightly report; thresholds enforced. Depends on: 19.

**Phase 5: observability**

22. Trace recorder, custom spans, logs and traces configuration. Verifiable: a request shows all stages. Depends on: 13.
23. "How this result was found" panel and thumbs feedback. Verifiable: feedback row linked to trace. Depends on: 22.
24. Quota tracker, budget guard, `/status` page and owner dashboard. Verifiable: test proves "ask" degrades at the threshold. Depends on: 22.

**Phase 6: community and moderation (before launch)**

25. Sign-in, sessions, account deletion. Verifiable: end-to-end sign-in test. Depends on: 5, decision 4. **Owner** (creates OAuth applications).
26. Comments with text moderation, Turnstile and rate limits. Verifiable: abuse tests pass. Depends on: 25.
27. Image upload with validation, quarantine, vision check and queue. Verifiable: rejected-file tests pass. Depends on: 25, decision 5. **Owner.**
28. Report and remove path, moderator page, audit log, notification. Verifiable: report-to-removal test. Depends on: 26, 27.
29. Approved uploads and comments enter both indexes; deletions propagate. Verifiable: comment-aware search test. Depends on: 13, 28.
30. Guardrail test suite as a CI gate. Verifiable: suite log in `docs/qa/`. Depends on: 26 to 29.

**Phase 7: launch**

31. Privacy notice, terms, content policy, attribution page, personal-data checklist. Verifiable: pages live; checklist signed. Depends on: 25. **Owner.**
32. Second interface language, if chosen. Verifiable: translated screenshots. Depends on: 20, decision 6. **Owner.**
33. Performance, accessibility and README pass with architecture, eval table and screenshots. Verifiable: audit report committed. Depends on: all above.
34. Launch checklist: evals green, guardrails green, quotas visible, moderator notifications tested, CSAM tool on, backups exported, public sign-in flag enabled. Verifiable: signed checklist in `docs/qa/`. Depends on: 33. **Owner.**

**Moderator duties after launch.** Review the queue daily (uploads stay hidden until approved), answer reports within 24 hours, and keep the kill switch that disables uploads and comments.

## 8. Owner decisions

The owner decided all eight on 25 December 2026. Each item keeps the options that were offered and names the chosen one.

1. **Dataset and theme.** Chosen: (a) Open Images V7 with Localized Narratives. Theme: street food, chosen on 25 December 2026; the selection rule is in [data/README.md](data/README.md).
   - (a) Open Images V7 with Localized Narratives: images "listed as having a CC BY 2.0 license", annotations CC BY 4.0, about 671,000 captioned images, per-image author and licence columns ([facts](https://storage.googleapis.com/openimages/web/factsfigures_v7.html), [narratives](https://google.github.io/localized-narratives/)). Subset: 4,000 photos on one theme such as street food or travel. Human captions and verified labels make the best evals. **Recommended.**
   - (b) PD12M: 12.4 million public-domain or CC0 images with automated captions, dataset licence CDLA-Permissive-2.0 ([dataset card](https://huggingface.co/datasets/Spawning/PD12M)). Subset: 4,000 museum and nature images. No attribution burden; captions are synthetic and there are no labels.
   - (c) WIT: Wikipedia image and text pairs, CC BY-SA 3.0, 108 languages ([repository](https://github.com/google-research-datasets/wit), archived). Subset: 4,000 landmark images. Multilingual; per-image licences vary.
   - Rejected: Unsplash Lite, whose terms forbid publishing any portion of the data ([terms](https://github.com/unsplash/datasets/blob/master/TERMS.md)).
2. **Hosting.** (a) Cloudflare, **recommended**; (b) Linux box; (c) mixed. Chosen: (a) Cloudflare.
3. **Application name.** (a) Contact Sheet, **recommended**; (b) Afterimage; (c) Darkroom. Chosen: (a) Contact Sheet.
4. **Sign-in.** (a) GitHub and Google, **recommended**; (b) GitHub only; (c) email magic link. Chosen: (a) GitHub and Google.
5. **Moderation.** (a) Automatic checks plus approval of every upload, comments published after automatic checks, **recommended**; (b) everything approved by hand; (c) automatic only. Chosen: (a) automatic checks plus approval of every upload.
6. **Interface languages.** (a) English at launch, Vietnamese in entry 32, **recommended**; (b) English only; (c) both from the start. Chosen: (a) English at launch, Vietnamese in entry 32.
7. **R2 checkout.** (a) Complete it, **recommended**; (b) refuse, which moves images to the Linux box. Chosen: (a) complete it; R2 is enabled.
8. **Langfuse Cloud export.** (a) No, platform tracing only, **recommended**; (b) yes. Chosen: (a) no Langfuse Cloud.

## 9. Risks

- Image retrieval quality of the embedding model is unknown until entry 4.
- Free limits change; several pages carry notices dated 1 December 2026. The `/status` page and budget guard reduce the impact.
- Moderation is a continuing duty for one person; the kill switch and approval queue bound the damage.
- Dataset photos can be disputed; the manifest allows removal.

## Not verified

- That `embeddinggemma-2` is usable on Workers Free (it is absent from the paid-only list, not confirmed positively), its licence, its Vietnamese quality, accepted image formats other than PNG, and its retrieval quality.
- That D1 exposes `bm25()`; the D1 page confirms FTS5 only.
- Vectorize behaviour when the free allowance is exceeded, query by stored vector identifier, and local emulation.
- Whether the R2 checkout requires a payment card; whether the CSAM Scanning Tool covers R2 behind a custom domain and is on every plan.
- Whether the rate-limit binding is on the free plan; Analytics Engine retention; Langfuse Hobby behaviour over the limit.
- Which Workers AI vision model is adequate for image moderation, and its token cost per image.
- All latency and cold-start figures for both options; whether 10 ms CPU suffices.
- SigLIP 2 base output dimension and its speed on the Linux box; the Postgres version on that box.
- The text of Law 91/2025/QH15 and Decree 356 was not read; secondary sources disagree on when the 72-hour clock starts and on relief for small entities, and are silent on an individual's non-commercial site.
- WIT's Vietnamese share and per-image licences; the PD12M captioning model; Google gives no warranty on the licence status of each Open Images photo.
- COCO's terms page did not load, so COCO is not proposed.
- The remembered Google workshop application was not identified.
