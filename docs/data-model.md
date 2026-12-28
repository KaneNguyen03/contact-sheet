# Data model

Plan entry 5: the D1 schema and its migrations, the seed of the database and of the pictures in R2, and the read-only API over them. It is built and tested on the local `workerd` runtime only, with no Cloudflare account ([plan section 7](plan.md#7-pull-request-plan) says why); [what entry 4 may overturn](#what-entry-4-may-overturn) lists what an account can still change. Platform facts were read on 27 December 2026 from the pages linked in the [QA log](qa/entry-05-database.md#platform-pages-read).

## Tables

The schema is one migration, [`migrations/0001_photos.sql`](../migrations/0001_photos.sql). Every table is `STRICT`, so a value of the wrong type is refused, and D1 enforces foreign keys.

| Table             | One row per           | Why it exists                                                                                                                                                                                                                                                                                       |
| ----------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `image_sources`   | photo                 | Who took it, the licence, the link to its source and whether it was rotated: what makes a photo showable. An `images` row cannot exist without it, and deleting it deletes the photo with everything hanging from it.                                                                               |
| `images`          | photo                 | What the gallery and the photo page show: id, title, caption, labels, tag, size, and the hash and size of each picture. Its `position` is the gallery order and the row id.                                                                                                                         |
| `gallery_filters` | chip on the home page | The nine chips the design draws (All, Skewer, Noodle, Dumpling, Taco, Bánh mì, Hot dog, Pho, Market) and how many photos each holds. Triggers keep the counts, so the page never counts 3,850 rows.                                                                                                 |
| `image_filters`   | photo under a filter  | Which photos a chip shows, keyed by filter and gallery position, so a filtered page reads only its own rows. Triggers fill it from each photo's labels.                                                                                                                                             |
| `comments`        | comment               | Empty. The design shows comments and entry 11 searches them; no visitor can write one until entry 26, and the seed writes none.                                                                                                                                                                     |
| `search_fts`      | photo                 | The FTS5 index over title, caption and the comments still shown, for entry 11's keyword search. Its row id is the photo's position. Triggers keep it in step with `images` and `comments`; tokenizer `porter unicode61 remove_diacritics 2`, so "banh" finds "Bánh mì" and "grill" finds "grilled". |
| `d1_migrations`   | applied migration     | Wrangler's own bookkeeping.                                                                                                                                                                                                                                                                         |

Two departures from the plan's list (section 2): `gallery_filters` and `image_filters` are new, because the design's chips need counts and a filtered page; and labels live as a JSON list in `images` rather than in a table of their own. A label table would hold about 46,000 rows (12 labels a photo on average) and cost about 92,000 rows written with its index, nearly the free plan's whole day. The other tables of the plan's list (`users`, `sessions`, `accounts`, `moderation_events`, `reports`, `search_traces`, `feedback`, `eval_runs`, `eval_results`, `quota_usage`, `rate_events`) come with the entries that use them.

### What the schema refuses on its own

Each check below sits in the migration, so a row written by hand, by a later entry or by a broken seed is refused as well; `worker/test/schema.test.ts` tries each with plain SQL.

- A photo without its source row (foreign key), so a photo without author, licence and source link cannot be stored. The API joins the two, so none can be served either.
- An id that is not 16 lower-case hexadecimal digits: the manifest's `imageId` is the id everywhere, in the database, in R2 keys, in addresses and in the golden queries.
- An author that is empty, over 200 characters, holds a control character such as a line break, or holds markup (`<` followed by a letter, `/`, `!` or `?`, the same rule as the ingestion's `plainText`). Text that only looks like markup stays: real authors include `>littleyiye<` and `MTS<:U`, real titles `<3 momos`.
- A title over 300 characters or a caption over 2,000 (the longest in the manifest are 255 and 826), either with a control character or markup, and an empty caption.
- A link that is not `http://` or `https://`, holds a space or a character outside printable ASCII, or is over 500 characters. Two landing pages in the manifest are `http://`, so it is allowed.
- Any licence but CC BY 2.0 with its deed, and a rotation other than 0, 90, 180 or 270.
- Two photos with one picture (`large_sha256` is unique), a size outside 1 to 1,600 pixels, a thumbnail larger than its photo, a picture hash that is not 64 lower-case hexadecimal digits.
- Labels that are not a JSON list of 1 to 200 entries. A `CHECK` cannot hold a subquery, so the shape of each entry is checked by the seed.
- Moving a photo or changing its id (a trigger), which would break its search row and filter rows.
- A comment time that is not `YYYY-MM-DDTHH:MM:SSZ`, a removal before the comment, a comment on a photo that does not exist.

The seed checks the same limits first, with a sentence per problem, plus what SQL cannot see: a lone surrogate, the shape of each label, a photo without a class that names a theme tier, a repeated id or picture across lines. A manifest with any problem seeds nothing.

### Gallery order

`position` = tier × 2<sup>48</sup> + the first 48 bits of SHA-256 of `contact-sheet:{imageId}`: the ingestion's selection order (tier first, then the seeded hash), so street food and vendors come first. A test checks that the committed manifest's order is exactly this order. It does not move when another photo is removed, so a removal rewrites nothing else, and it stays below 2<sup>53</sup>, which JavaScript and D1 numbers need. The mock-up says "newest first", but the dataset photos have no date; entry 27 decides where uploads go.

### Tag

The word under each frame is the photo's tag: of the classes that name a theme tier (Street food, Hawker, Market, Skewer, Taco, Noodle, Hamburger and the rest of the first group of each tier in `ingest/theme.ts`), the one the fewest seeded photos carry, ties by name. The plain food labels every tier also asks for (Food, Dish, Ingredient and so on) are left out: the first draft let them in, and on the real data the kebab photo first in the gallery came out as "Ingredient". Every selected photo carries a class of its own tier, so every photo has a tag; the seed refuses a line that has none. Because the count is over the collection, removing or relabelling photos can change other photos' tags; the seed then rewrites those rows.

## Pictures

Each photo has two pictures in R2, under `corpus/`:

| Key                     | What it is                                                                                                                                            | Why this size                                                                                                                                                   |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `corpus/{id}/large.jpg` | The file in the ingestion's data folder, unchanged: upright, at most 1,600 pixels on the long side (mostly 1,024), sRGB, JPEG quality 85, no metadata | The photo page draws it at most 50 rem (800 CSS pixels) wide; re-encoding it again would only lose quality.                                                     |
| `corpus/{id}/thumb.jpg` | The large picture scaled to cover 640 × 480 (`fit: outside`), never enlarged, JPEG quality 80                                                         | The largest gallery frame is a 4:3 frame about 320 CSS pixels wide, in the three-column layout just below 64 rem; at twice the pixel density that is 640 × 480. |

Each object carries its SHA-256 in its custom metadata; the thumbnail also carries the hash of the picture it was made from and the recipe, so a second run reuses it instead of making it again. The database holds each picture's hash and size, which is what lets the API answer conditional, range and `HEAD` requests without reading R2.

## The seed

```sh
npm run seed -- --data <data folder>
```

It applies the migrations to the local database (`wrangler d1 migrations apply DB --local`), then:

1. Reads the committed manifest and the golden dataset's held-out list, and checks every line. Any problem: it names each one and writes nothing.
2. Checks every photo's file in `<data folder>/photos/` against the manifest's SHA-256. A missing or changed file is a problem too, and nothing is written.
3. Opens the local D1 database and R2 bucket in `.wrangler/state/` through Wrangler's `getPlatformProxy`, the same state `wrangler dev` and the Vite plugin use. It reads what is stored: one query for the rows, and one listing of the bucket (a call per 1,000 pictures).
4. Removes photos that are no longer in the manifest or are now held out: their rows (with their filters, search entry and comments, through the foreign keys and triggers), then their pictures.
5. For every 50 photos: makes and writes the pictures that are missing or differ, then writes the rows that are new or differ in one batch, which D1 runs as one transaction. Pictures go first, so a page read while the seed runs never lists a photo whose pictures are missing; a batch is all or nothing, so it never lists half a photo.
6. Says what it did:

```
Checked 4,000 manifest lines: 3,850 photos to seed, 150 held out.
Photos: 3,850 added, 0 changed, 0 unchanged, 0 removed.
Pictures: 7,700 written, 0 kept, 0 removed.
D1: 26,738 rows written in 77 batches, 217,239 rows read; at most 8 rows written per photo in a batch.
```

Run again with nothing changed, it writes no row and no picture. Stopped at any point, it is run again and finishes: it compares what is stored with what should be, photo by photo. A photo whose tier changed is deleted and written again at its new position, which deletes its comments; for a dataset photo that needs a new ingestion with new theme rules.

**Budget.** `--budget` (default 80,000, 80 percent of the free plan's 100,000 rows written a day) caps the rows one run writes. Before each batch the seed assumes 40 rows a photo, or twice the most it has measured in a batch if that is more, and stops before a batch that could pass the budget, with exit code 3 and the line "Run again after 00:00 UTC to continue". A full seed needs 26,738, so it fits in one day.

## Costs, measured on the local runtime

| What                        | Rows written | Rows read | R2 operations                                       | Time                                            |
| --------------------------- | ------------ | --------- | --------------------------------------------------- | ----------------------------------------------- |
| Full seed of 3,850 photos   | 26,738       | 217,239   | 7,700 writes (class A), 1 listing per 1,000 objects | 24 min (1,421 s) on two shared cores under load |
| Second run, nothing changed | 0            | 7,700     | listings only                                       | 91 s                                            |

`seed/cost.test.ts` seeds the whole committed manifest with stand-in pictures and fails when either count changes. Per photo, a full seed writes about 6.9 rows: 1 in `image_sources`, 3 in `images` (the row and its two unique indexes, `id` and `large_sha256`), 1 in the search index, 1 to count it under All, and 2 for each filter it falls under (the `image_filters` row and its count), 0.47 filters a photo on average. The 217,239 rows read are the triggers', mostly the nine filter rows they look up per photo and the photo's own labels. The pictures take 765,532,291 bytes in R2 (524,532,994 large, 240,999,297 thumbnails, 62,597 bytes a thumbnail on average), about 0.77 GB of the free plan's 10 GB.

Other operations, measured on the seeded local database:

| What                                              | Rows written | Rows read |
| ------------------------------------------------- | ------------ | --------- |
| Remove one photo (delete its `image_sources` row) | 6            | 3,695     |
| Put it back (a seed run that finds it missing)    | 8            | 7,785     |
| Change the tag of 516 photos (one seed run)       | 2,064        | 1,284,096 |

The last row is from a first draft, kept because it shows the trap: its update set every column, `position` included, and setting a column that `image_filters` points at, even to the same value, makes SQLite check that foreign key by scanning `image_filters` twice for each photo. The seed now never sets `position` (a photo that moves is deleted and written again), and the search trigger fires only when the title or caption really changes; the same update of 50 photos then reads 200 rows instead of 142,182. `seed/seed.test.ts` pins the cost of an update. Removing a photo still scans `image_filters` (1,819 rows) for its foreign key; an index on `image_filters (position)` would end that at about 1,800 more rows written in a full seed, which removals, being rare, do not justify yet.

**Rows read for each call**, measured from the Worker's own log line (`{"event":"d1","route":…,"rowsRead":…}`) in `worker/test/api.test.ts`, with _L_ the page size (18 unless asked):

| Call                                   | Rows read           | At _L_ = 18 | Calls a day within 5,000,000 rows read |
| -------------------------------------- | ------------------- | ----------- | -------------------------------------- |
| First page of the gallery              | 9 + (_L_ + 1)       | 28          | about 178,000                          |
| Next page of the gallery               | 9 + (_L_ + 1) + 2   | 30          | about 166,000                          |
| First page of one filter               | 9 + 2 (_L_ + 1)     | 47          | about 106,000                          |
| Next page of one filter                | 9 + 2 (_L_ + 1) + 3 | 50          | 100,000                                |
| One photo                              | 2 + its comments    | 2           | 2,500,000                              |
| One picture, or its 304                | 1                   | 1           | 5,000,000                              |
| A picture or photo that does not exist | 0                   | 0           | not limited by reads                   |

The 9 are the chips and their counts; the frames are read one past the page to know whether another page follows. Rows read are not what runs out first: every call is a Worker request, and the free plan allows 100,000 a day. A gallery page with 18 thumbnails is 19 requests, so about 5,000 gallery views a day fill it, having read about 250,000 rows: a twentieth of what D1 allows.

## The API

All routes answer `GET` and `HEAD`, return JSON with `X-Content-Type-Options: nosniff`, and write no row.

| Route                                            | Answers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/photos?filter=&cursor=&limit=`         | `{ filter, filters: [{ slug, name, count }], photos: [{ id, title, tag, caption, thumb: { src, width, height } }], next }`. `filter` is a chip's slug (default `all`), `limit` 1 to 72 (default 18, a multiple of the 2, 3 and 6 columns), `next` the cursor of the following page or `null`.                                                                                                                                                                                                                                |
| `GET /api/photos/{id}`                           | `{ id, title, caption, tag, labels, pictures: { thumb, large }, attribution: { title, landingUrl, author, authorProfileUrl, licenseName, licenseUrl, changes, via }, comments, commentsOpen }`: every fact the photo page and its credit line need ([data README](data/README.md#attribution-the-application-must-show)).                                                                                                                                                                                                    |
| `GET /api/photos/{id}/thumb.jpg?v=`, `large.jpg` | The picture, `image/jpeg`, with `Content-Length`, a strong `ETag` (its SHA-256), `Accept-Ranges: bytes`. With `v` equal to the first 16 digits of its hash, as the JSON's `src` gives it, `Cache-Control: public, max-age=31536000, immutable`; without it or with an old one, `public, no-cache`. `If-None-Match` answers 304 from the database alone; one byte range answers 206 (and 416 past the end); `If-Range` with another tag, several ranges or a malformed one answer the whole picture; `HEAD` reads no picture. |

**What is refused**, each with `{ "error": "<sentence>" }`, `Cache-Control: no-store`, and nothing of the database in it:

| Request                                                   | Status | Sentence                                                                                                |
| --------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------- |
| A cursor that does not decode to a filter and a photo id  | 400    | This cursor was not given by this gallery. Start again from the first page, without a cursor.           |
| A cursor made for another filter                          | 400    | This cursor belongs to another filter. Start again from the first page of this one.                     |
| A cursor whose photo is not in this listing (any more)    | 400    | This cursor no longer points into this listing. Start again from the first page.                        |
| A filter that is not one of the nine                      | 400    | The gallery offers no filter by that name. Ask without a filter to see the ones it offers.              |
| A page size that is not a whole number from 1 to 72       | 400    | A page holds 1 to 72 photos, so limit must be a whole number from 1 to 72.                              |
| A parameter the route does not take, or one given twice   | 400    | This address takes only these parameters: filter, cursor, limit. / Each parameter may appear only once. |
| An id that is not 16 lower-case hexadecimal digits        | 400    | A photo id is 16 characters, each a digit or a lower-case letter from a to f.                           |
| A photo id that is not in the gallery (held-out ones too) | 404    | No photo in the collection has this id.                                                                 |
| A picture other than `thumb.jpg` and `large.jpg`          | 404    | A photo has 2 pictures: thumb.jpg and large.jpg.                                                        |
| A picture whose row exists but whose object is missing    | 404    | This picture is not available. (The Worker logs `picture-missing`.)                                     |
| A range that starts past the end                          | 416    | The requested range lies outside this picture. (`Content-Range: bytes */size`)                          |
| Any method but `GET` and `HEAD`                           | 405    | This address only answers GET and HEAD. (`Allow: GET, HEAD`)                                            |
| Any other address under `/api/`                           | 404    | Nothing is at this address.                                                                             |
| An unexpected failure                                     | 500    | Something failed on our side; please try again later.                                                   |

A cursor is the base64url of `{filter}:{photo id}`. The server keeps no record of the cursors it gave, so "nobody gave" means one that does not decode, names another filter, or points at a photo outside the listing; a cursor built by hand to a photo inside the listing is one the server could have given and is served.

**Comments until entry 26.** `comments` is empty for every photo and `commentsOpen` is `false`. Until entry 26, the photo page shows the heading "Comments" with 0 and the line "No comments yet. Comments open once sign-in arrives.", without the sign-in buttons, the comment box or the comment report links of the mock-up. A comment removed by a moderator comes back as `{ id, createdAt, removed: true }` with no body, so the page can draw "Removed by a moderator" in its place.

## What later entries must do

- **6, gallery and photo page.** Take counts, frames and facts from the API, not from the mock-ups' "4,000". Build the credit line from `attribution`, render every text as text, never as HTML. Number frames by their place in the list loaded so far. Use the `src` given, with its `v`, so pictures are cached for a year. On a 400 about a cursor, load the first page again. Show the comments state above.
- **7, end-to-end tests.** Seed with `seed/fixtures.ts` or `npm run seed` before the browser runs, and test the empty filter, the last page and a 404 photo page.
- **11, keyword search.** Query `search_fts` with `MATCH` and `bm25()`; title, caption and comments are its three columns, so weights go per column. Changing the tokenizer is a new migration that drops and refills the table (3,850 rows written). Add a rows-read line for the search route like the others.
- **12, vectors.** Embed exactly the photos in `images` (3,850, no held-out photo), keyed by `id`, and drop a photo's vectors when the seed removes it.
- **25, sign-in.** Add `users`, `sessions` and `accounts` in a new migration; do not change `0001`.
- **26, comments.** Add the author (a `user_id` referencing `users`) and the moderation state; keep `removed_at` meaning "no longer shown". The triggers already keep `search_fts.comments` to shown comments; a state such as "pending" must stay out of it. Page comments beyond the first 100.
- **27, uploads.** Uploads are `image_sources` rows with an origin other than `open-images-v7`, which the seed never touches. Widening the licence and origin checks needs a table rebuild, since SQLite cannot alter a `CHECK`: create the new table, copy, drop, rename, under `PRAGMA defer_foreign_keys = true`. Choose positions for uploads (the mock-up's "newest first") that do not collide with the dataset's tier ranges.
- **28, reports and removal.** Removing a photo is deleting its `image_sources` row: the cascade and the triggers take its image, filters, search row and comments; then delete its two R2 objects and its vectors. For a dataset photo, follow the [data README's removal steps](data/README.md#removing-a-photo-on-request) and run the seed.
- **29, indexes.** Approved comments reach keyword search through the triggers already; the vector side is entry 29's.

## Limits

- **D1 free plan:** 5 million rows read and 100,000 rows written a day, both reset at 00:00 UTC; over either, queries fail until then. 500 MB a database, 1,000 queries a Worker invocation (a batch counts as one), 100 bound parameters a statement, 100 KB of SQL text a statement, 30 seconds a query or batch, 2 MB a row.
- **LIKE and GLOB patterns are capped at 50 bytes**, which ruled out a GLOB that spells a whole timestamp; the comment times use `strftime` instead.
- **Export:** `wrangler d1 export` refuses a database with a virtual table, so a backup must drop `search_fts`, export, and create and refill it.
- **The seed's batches** pass each table's rows as one JSON parameter (`json_each`), about 60 KB for 50 photos. That keeps a batch to a handful of calls, which matters because every call through Wrangler's local proxy costs about 90 ms here. The 100 KB limit is on SQL text; the parameter's size against the remote API is not verified.
- **Removal costs reads:** deleting a photo checks the foreign key of `image_filters`, which has no index by photo, and reads 3,695 rows.
- **No rate limit yet:** a thousand requests for pictures that do not exist cost a thousand Worker requests and no row read and no R2 operation; 100,000 of them would use the day's Worker requests. Rate limits come in entry 26.
- **Comments shown:** at most 100 per photo until entry 26 pages them.

## What entry 4 may overturn

Everything here ran on the local `workerd` runtime. Entry 4, on a real account, may change:

1. **Pictures through the Worker.** Each picture is a Worker request, and the free plan has 100,000 a day. If that is too few, pictures move to an R2 custom domain served from Cloudflare's cache, which needs a zone; the `src` addresses change and the 304 and range code moves to the platform.
2. **Rows read and written.** The counts above are the local runtime's `meta`. Production billing may count the FTS5 shadow tables, the triggers or the JSON parameter differently; entry 4 measures the same calls and seeds remotely.
3. **A D1 lookup per picture.** It keeps a removed photo from being served, but adds D1's latency to every picture. If that is slow, the check goes and removal must delete the pictures first.
4. **The 10 ms CPU limit**, which nothing here measures.
5. **FTS5 details:** that production D1 has the `porter` tokenizer and `remove_diacritics 2`, and `bm25()`; the D1 page confirms only FTS5 itself.
6. **The remote seed.** Locally the seed writes through `getPlatformProxy`. Against the account it would use remote bindings or `wrangler d1 execute --remote`, whose limits (statement size, parameter size, time) are not tried.
7. **R2's range behaviour.** Locally, R2 returns the whole object for a range past the end, where the documentation says production throws; the Worker therefore parses ranges itself from the size in D1, and entry 4 confirms both agree.
8. **The thumbnail size and format.** If latency on phones is poor, a smaller or WebP thumbnail is the first change; the seed's recipe name makes it remake every thumbnail.

## Not verified

- Anything on a real account (see above), including that the zero database id in `wrangler.jsonc` makes a deploy fail rather than create anything.
- How the seed behaves when the local state folder is deleted half way, or two seeds run at once.
- The `500` path's wording on a real failure; no test forces one.
