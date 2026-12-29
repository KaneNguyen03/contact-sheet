# Entry 11 test log: a visitor types words and finds photos

Plan entry 11: keyword search over the photos' titles, captions and comments, its page, and the first real method in the eval table. Built on the closing review of entry 7 ([pullrequestreview-6540755770](https://github.com/KaneNguyen03/contact-sheet/pull/12#pullrequestreview-6540755770)). All times are 29 December 2026, UTC. Machine: two shared cores, load 10 to 20, local `workerd` through Wrangler, no Cloudflare account.

## What the review of entry 7 left

| Finding                                                  | What changed                                                                                                                                                                                                                                                                          | Shown red on                                                                                                                                                                                           |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SF1, the run did not know how many checks it should have | Each session states its number of checks and fails when fewer ran; the run refuses to start on a gallery that is not the browser seed (27 photos in two pages, two filters with photos and one without)                                                                               | N0, the Worker never giving `next`: "The served gallery is not the browser seed … no second page.", exit 1                                                                                             |
| SF2, what the run heard was never checked                | A console error, an uncaught exception, a failed request, an answer of 400 or more and a request to another origin fail the session, unless the check that provokes them names them; each is logged with its address                                                                  | B11, an image from `https://pixel.invalid` in the footer: every session red with "foreign GET https://pixel.invalid/p.gif"; B12, `console.error` on every photo page: every session that opens one red |
| NN-P1, no credits beside the reference pictures          | [`qa/browser/pictures/CREDITS.md`](../../qa/browser/pictures/CREDITS.md), and `credits.test.ts` holding all 27 photos to the mock-ups' credits                                                                                                                                        | —                                                                                                                                                                                                      |
| NN-P3, waits by clock                                    | A picture is waited for until it is decoded, and a wait has 45 seconds; where a check used to sleep, it waits for the state it checks                                                                                                                                                 | —                                                                                                                                                                                                      |
| NN-P4, checks that held without their subject            | Target sizes on every page (which found the photo page's back link and "Source on GitHub" under 24 pixels tall; both are 24 now), Tab order as a list reads and with every control reached, reflow only once the frames are there, the back link's frames compared with the gallery's | —                                                                                                                                                                                                      |
| NN-P6, views not opened                                  | The empty filter, the end of the list, a photo request that fails with its "Try again", and a thumbnail that fails                                                                                                                                                                    | —                                                                                                                                                                                                      |
| NN-P8, `tagsAmong` untested                              | A test in `seed/seed.test.ts`                                                                                                                                                                                                                                                         | D9, tags counted over the stored photos: red                                                                                                                                                           |
| NN-P2, NN-P5, NN-P7                                      | Written as limits in [front-end.md](../front-end.md#limits) and [data-model.md](../data-model.md#limits); the slow seed test has a limit of 6 minutes of its own                                                                                                                      | —                                                                                                                                                                                                      |

## From words to a query

`worker/keyword.ts`, run by the route and by the harness; what it does and why is in [data-model.md](../data-model.md#the-search).

**Decided on the tuning part**, 235 text queries (112 label, 123 paraphrase), with `node evals/harness/keyword-tuning.ts` at 06:37; the test part was not read. Points out of 100:

| Variant                                  | Label nDCG@10 | Label Recall@10 | Paraphrase nDCG@10 | Paraphrase MRR@10 | Macro nDCG@10 |
| ---------------------------------------- | ------------- | --------------- | ------------------ | ----------------- | ------------- |
| any word, title 0                        | 25.74         | 8.73            | 12.05              | 9.60              | 18.89         |
| any word, title 0.1                      | 26.65         | 9.03            | 12.11              | 9.45              | 19.38         |
| any word, title 0.25                     | 26.70         | 9.05            | 13.12              | 10.97             | 19.91         |
| any word, title 0.5                      | 26.92         | 9.03            | 13.07              | 10.67             | 19.99         |
| any word, title 0.75                     | 25.08         | 8.15            | 12.21              | 10.24             | 18.64         |
| any word, title 1                        | 23.92         | 7.73            | 11.27              | 9.23              | 17.60         |
| any word, title 2                        | 21.15         | 6.84            | 9.11               | 7.32              | 15.13         |
| any word, title 4                        | 19.84         | 6.47            | 8.39               | 6.87              | 14.11         |
| any word, title 8                        | 19.62         | 6.57            | 7.65               | 6.15              | 13.64         |
| every word, title 1                      | 19.91         | 5.83            | 0.00               | 0.00              | 9.95          |
| every word first, title 0.25             | 27.15         | 9.40            | 13.12              | 10.97             | 20.14         |
| every word first, title 0.5              | 26.95         | 9.13            | 13.07              | 10.67             | 20.01         |
| every word first, title 4                | 20.83         | 7.02            | 8.39               | 6.87              | 14.61         |
| any word, common words searched, title 1 | 23.93         | 7.73            | 10.86              | 9.63              | 17.39         |
| any word, no stemming, title 1           | 21.16         | 6.59            | 10.13              | 8.48              | 15.65         |

- Chosen: any word, title at half a caption, common words left out, porter stemming. "Every word first, title 0.25" is 0.15 points higher and reads a quarter more rows; that difference is far inside the noise of 235 queries, so the cheaper shape stands.
- Not tried: a comment's weight (no comment exists), a synonym list, prefix or fuzzy matching.
- The paraphrases avoid their caption's words by construction, so the every-word variant finds none of them.

**What "phở" finds.** "phở", "pho", "Pho" and "PHO" find the same 36 photos in the same order. "Pho Bo" and "phở bò" find 38: those 36 and two more with "bo" in their title; no photo has both words.

**The same on the Worker.** `seed/cost.test.ts` seeds the whole manifest (3,850 photos) into the local runtime and sends all 600 text queries of the golden set to `/api/search`: each answer's first ten photos are the ones the harness's method ranks, in its order, and none is held out.

**What a search costs.** 4 rows read for each photo found, whatever the page, 1 when none is found, 0 when no word is searched. Over the 600 queries: 540 at the median, 6,952 at the ninetieth percentile, 12,016 at most. Shapes measured on the seeded database before the choice, median and most over 200 of the queries: with every word first, 833 and 14,815; with a materialised list, 997 and 17,773; as shipped, 664 and 11,848.

## Forty searches by an agent

An agent that saw only five contact sheets of 48 photos each, drawn at random from the collection, and neither the code nor the plan, wrote forty searches as visitors type them. It then judged the first ten photos of each by looking, and used the title or caption only where a picture could not settle it. They tuned nothing: the ranking was fixed before they were written, and has not changed since. The searches, their results and the verdicts are in [`entry-11/forty-searches.json`](entry-11/forty-searches.json).

| Measure                                                  | Value                      |
| -------------------------------------------------------- | -------------------------- |
| Searches with a photo the agent accepts in the first ten | 33 of 40                   |
| Searches whose first photo is accepted                   | 19 of 40                   |
| Photos accepted in the first ten, on average             | 3.7 (148 of the 376 shown) |

What would annoy a visitor most, in the judge's words: a slip can empty a page ("dumplngs" finds nothing, although the collection holds dumplings); a whole sentence is answered by one of its words ("what can i eat that has no meat in it" returns mostly meat); a place mostly returns other places (one accepted photo each for Bangkok, Taiwan and Mexico City). Slips and whole sentences are what vectors (entry 12) and fusion (entry 13) are for; the same forty searches can be judged again after them.

| #   | Search                                                              | Kind     | Found | Accepted ranks                | Note                                                                                                                                                |
| --- | ------------------------------------------------------------------- | -------- | ----- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | sushi                                                               | one-word | 61    | 1, 2, 3, 4, 5, 6, 7, 8, 10    | Almost all clear sushi; rank 9 is onigiri by its title.                                                                                             |
| 2   | ramen noddles                                                       | slip     | 69    | 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 | All ramen despite the slip; ranks 3 and 8 have no broth and rank 10 is a Korean kimchi ramen, but all still fit.                                    |
| 3   | taco                                                                | singular | 110   | 1, 3, 4, 5, 6, 7, 8, 9, 10    | Good tacos throughout, except a closed breakfast burrito at rank 2.                                                                                 |
| 4   | street food in bangkok                                              | place    | 2,804 | 2                             | Only the Bangkok street stall fits; the rest is mostly other cities, and rank 10 is a borderline collage of plated Thai dishes.                     |
| 5   | what can i eat that has no meat in it                               | sentence | 265   | 3                             | The row does the opposite of the request: mostly meat and people eating, with only the strawberries and cream clearly meatless.                     |
| 6   | phở                                                                 | marks    | 36    | 1, 3, 4, 5, 6, 7, 8, 10       | Mostly real pho, but rank 2 is a sandwich and rank 9 is a dry noodle bowl; ranks 4, 6, 8 and 10 lean on their titles.                               |
| 7   | chiken wings                                                        | slip     | 16    | 2, 3, 5, 6, 7, 8, 9, 10       | Mostly wings, but it opens with boneless nuggets beside fries and rank 4 is chicken pieces and chips; ranks 5 and 7 lean on their titles.           |
| 8   | meat on a stick                                                     | other    | 335   | 1, 2, 3, 4, 5, 7, 8, 9        | Strong row of skewers; rank 6 is loose meat over flames and rank 10 is a bowl of soup.                                                              |
| 9   | pretzel                                                             | one-word | 5     | 1, 3, 4, 5                    | Good soft pretzels; rank 2 is a pile of small chocolate-coloured ones, not a soft baked pretzel.                                                    |
| 10  | hot dogs                                                            | plural   | 108   | 1, 2, 4, 9                    | Real hot dogs are mixed with a cheeseburger, plain bread, a catfish sandwich and loose sausages.                                                    |
| 11  | soup in a green bowl                                                | colour   | 1,189 | none                          | Plenty of soup but no bowl that is clearly green; the green is in the food.                                                                         |
| 12  | banh mi                                                             | no-marks | 16    | 1, 2, 3, 4, 5, 6, 8, 9        | Mostly the right sandwich; rank 7 is a noodle soup and rank 10 is a table with other dishes.                                                        |
| 13  | breakfast                                                           | one-word | 46    | 2, 4, 6, 7, 8, 9, 10          | Eggs, pancakes and toast mostly fit, but the pretzel, the noodle salad and the packed sandwiches do not look like breakfast.                        |
| 14  | do you have any photos of people cooking over a fire?               | sentence | 306   | 3                             | Plenty of fire and grills but only rank 3 shows a person cooking at one; rank 5 shows only hands at a camping stove.                                |
| 15  | dumplngs                                                            | slip     | 0     | none                          | One missing letter gives an empty page, although the collection clearly holds dumplings.                                                            |
| 16  | night market taiwan                                                 | place    | 59    | 2                             | Only rank 2 is a Taiwanese night market by its title; the others are markets in other countries or restaurant food.                                 |
| 17  | ducks hanging in a window                                           | other    | 78    | 1, 2                          | The first two are exactly right; everything after them is unrelated.                                                                                |
| 18  | churros                                                             | one-word | 12    | 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 | Every photo shows churros, many with chocolate.                                                                                                     |
| 19  | tacos                                                               | plural   | 110   | 3, 4, 6, 8                    | Same row as the singular search: the person wanted several tacos, and ranks 1, 5, 7, 9 and 10 look like a single one while rank 2 is a burrito.     |
| 20  | hamburgar with bacon                                                | slip     | 37    | 10                            | Bacon in every form but a burger, until rank 10, whose title confirms the bacon.                                                                    |
| 21  | raw egg on rice                                                     | other    | 171   | none                          | No raw egg on rice at all, though one was on the first contact sheet; fried rice, raw dumplings and raw fish instead.                               |
| 22  | show me something warm for a rainy day                              | sentence | 82    | 1, 5, 10                      | Three hot soups fit the mood; the rest, such as a book cover and fries, look random.                                                                |
| 23  | bánh mì                                                             | marks    | 16    | 1, 2, 3, 4, 5, 6, 8, 9        | Same good row as without the marks, with the same two misses at ranks 7 and 10.                                                                     |
| 24  | red noodle soup                                                     | colour   | 547   | none                          | Noodle soups that are not red and red pasta that is not soup, though the contact sheets showed several red noodle soups.                            |
| 25  | dessert                                                             | one-word | 5     | 1, 2, 4                       | Few results, and two of the five are mainly a hot dog and a hamburger.                                                                              |
| 26  | mexico city                                                         | place    | 15    | 1                             | Only rank 1 is from Mexico City, by its title, and it is ramen; the others are from other cities.                                                   |
| 27  | eating with friends                                                 | other    | 19    | 3, 6                          | Mostly people eating alone or food with nobody in it; only ranks 3 and 6 show a shared table.                                                       |
| 28  | spagetti with clams                                                 | slip     | 6     | 5, 6                          | The two right photos come last, after clam fritters, razor clams and pasta without clams.                                                           |
| 29  | hot dog                                                             | singular | 108   | 1                             | Same row as the plural search: the person wanted one hot dog, which is rank 1; ranks 2, 4 and 9 show several and the rest are not hot dogs in buns. |
| 30  | kebab                                                               | one-word | 25    | 1, 2, 3, 4, 5, 6, 7, 8, 9     | Strong row of skewers and a doner; rank 10 is a plate of mostly potatoes and pastry.                                                                |
| 31  | what are those japanese balls with octopus inside called            | sentence | 91    | 3                             | Rank 3 is takoyaki and its title gives the name, but the rest is unrelated.                                                                         |
| 32  | pho                                                                 | no-marks | 36    | 1, 3, 4, 5, 6, 7, 8, 10       | Same row as with the marks: mostly real pho, with a sandwich at rank 2 and a dry noodle bowl at rank 9.                                             |
| 33  | spicy                                                               | one-word | 37    | 1, 2, 5, 6                    | Four look hot; several others, such as the plain pale noodles, are spicy only in their title.                                                       |
| 34  | pink drink                                                          | colour   | 71    | none                          | No pink drink anywhere; mostly food on or near something pink.                                                                                      |
| 35  | fried rice with shirmp                                              | slip     | 256   | 7                             | Fried rice throughout, but shrimp can be clearly seen only at rank 7; rank 6 is crab by its title.                                                  |
| 36  | chef at work                                                        | other    | 22    | 4, 5                          | Two real kitchens with cooks; the rest is plates of food and an old factory hall.                                                                   |
| 37  | fish sandwich istanbul                                              | place    | 142   | none                          | Grilled fish without bread and sandwiches without grilled fish; nothing is from Istanbul by picture or text.                                        |
| 38  | smoke                                                               | one-word | 26    | 1, 2, 3, 4, 6                 | Half show smoke, rank 3 faintly and confirmed by its caption; the others are mostly smoked foods with no smoke to see.                              |
| 39  | I'm looking for a picture of an old lady selling food on the street | sentence | 2,812 | none                          | Rank 2 is nearest, a roadside stall with a woman by its caption, but she is too small to tell her age; the rest is far off.                         |
| 40  | melted cheese                                                       | other    | 61    | 6, 7                          | Only the burger and the pizza show melted cheese; others have cold, hidden or whole cheese.                                                         |

## The eval row

The one run of the test part for this entry: `npm run evals` at 08:06, after the last change to the ranking; the numbers are the committed ones, and CI reproduces them. Points out of 100, test part, with the 95% bootstrap interval; the difference is paired, keyword minus word overlap:

| Type             | Metric    | Word overlap         | Keyword              | Difference         |
| ---------------- | --------- | -------------------- | -------------------- | ------------------ |
| Label (188)      | nDCG@10   | 22.70 [19.35, 26.15] | 26.32 [22.48, 30.23] | 3.61 [1.61, 5.66]  |
| Label (188)      | Recall@10 | 7.83 [6.37, 9.32]    | 9.08 [7.56, 10.65]   | 1.25 [0.38, 2.17]  |
| Label (188)      | MRR@10    | 41.92 [36.08, 47.85] | 46.17 [40.14, 52.20] | 4.24 [−1.12, 9.63] |
| Paraphrase (177) | nDCG@10   | 12.30 [8.49, 16.53]  | 13.47 [9.43, 17.78]  | 1.17 [−2.04, 4.53] |
| Paraphrase (177) | Recall@10 | 19.77 [14.12, 25.99] | 21.47 [15.25, 27.68] | 1.69 [−2.82, 6.21] |
| Paraphrase (177) | MRR@10    | 9.96 [6.44, 13.88]   | 10.98 [7.24, 15.03]  | 1.02 [−2.33, 4.45] |
| Macro            | nDCG@10   | 17.50 [14.87, 20.24] | 19.89 [17.04, 22.78] | 2.39 [0.47, 4.34]  |

The tuning part gave 19.99 macro nDCG@10 for the same method, so choosing on it did not buy a number the test part takes back.

- **Label queries: better.** `bm25()` weighs a rare word above a common one and a short caption above a long one; counting stems does neither.
- **Paraphrases: not shown to be better.** The interval holds zero. The paraphrases were written to avoid their caption's words, so both methods find the photo only through the few words that survived, and there is little for a ranking to improve: keyword search leaves nearly four in five of them out of its first ten. That is the gap vectors are for (entry 12).
- **Image queries: not applicable**, as for word overlap.

## Broken engines

Each was planted in the committed code, run against the check named, and removed. All fifteen turned it red:

| #   | Broken engine                                                                                      | Red                                                                                                                                              |
| --- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Marks not folded: the tokenizer without `remove_diacritics`, in the migration and the shared table | `search.test.ts` "folds marks and stems words: phở, pho and Pho find the same photo"                                                             |
| 2   | A removed comment still searched: the update trigger without `removed_at IS NULL`                  | `schema.test.ts` "keeps search_fts equal to the photos and their shown comments after every kind of write", and two more                         |
| 3   | A held-out photo in the collection: the seed's filter bent                                         | `manifest.test.ts` "the seed leaves out exactly the 150 held-out photos", and two more                                                           |
| 4   | Ordered by the photo's place instead of its rank                                                   | `search.test.ts` "finds photos by any of the words", "pages like the gallery"                                                                    |
| 5   | Ties broken by chance (`random()`)                                                                 | `search.test.ts` "pages like the gallery: each photo once, in one order"                                                                         |
| 6   | The second page repeats the first (`OFFSET` ignored)                                               | `search.test.ts` "pages like the gallery", "refuses a cursor … past the end"                                                                     |
| 7   | The text reaches the engine as syntax: split at spaces, not quoted                                 | `search.test.ts` "reads … as words, never as syntax", 12 of its 15 inputs, `"tacos` among them (500), and one more                               |
| 8   | The harness weighs titles as captions, the Worker at half                                          | `cost.test.ts` "answers every text query of the golden set with the photos the eval harness ranks, in its order"                                 |
| 9   | Every word must match                                                                              | `search.test.ts` "finds photos by any of the words", and four more                                                                               |
| 10  | Common words searched                                                                              | `search.test.ts` "finds photos by any of the words" (the words left out), "answers no word to search"                                            |
| 11  | A database failure answered as an empty result                                                     | `search.test.ts` "says a failure with 500 and a sentence, never an empty result"                                                                 |
| 12  | The page draws a failure as nothing found                                                          | `search.test.tsx` "says a failure as a failure, with what still works, never as an empty result"                                                 |
| 13  | The box asks at each key                                                                           | browser `search` "typing asks for nothing; Enter in the home page's box asks once" (6 requests while typing "kabobs")                            |
| 14  | A new search replaces the history entry, so back loses the earlier words                           | browser `search` "back returns to the earlier words and forward to the later ones, place kept"                                                   |
| 15  | The method imports the golden set                                                                  | `guard.test.ts` "lets every method module as committed pass" and "covers every module the registered methods are built from"; `npm run lint` too |

**What none catches:**

- **A comment's weight.** Comments counting ten times a caption passed every test (101 of 101): no comment exists, so nothing ranks by one. Entry 26 brings comments; that entry needs a query whose answer is a comment.
- **Weights changed in both places at once.** The Worker and the harness then still agree. Only the CI job `evals` sees it, because the committed results change; it was not shown here, since that run reads the test part again.
- **A wrong mark in the match line** drawn from the right field: the checks hold that marks exist and, on one fixture title, where they are, not every caption's.
- **A result a person would not accept.** The forty searches above were judged by an agent once, and no check holds them.

## The pages

Eight pictures of the search from the built site on the real seed, light, 390 and 1,440 pixels: results for "grilled skewers at night", one word ("ramen"), nothing found ("snowboard") and a search that fails, in [`docs/design/screenshots/app/`](../design/screenshots/app/README.md#search-entry-11), credited beside them. Each was looked at. What they do not show of the mock-ups, and why, is in [front-end.md](../front-end.md#where-the-pages-differ-from-the-mock-ups).

Browser checks: `qa/browser/checks.ts` has the group `search` (16 checks at each width), and the search pages stand in `access`, `reflow` and `pictures`. The whole run and its reference pictures are the CI job `browser` ([Gates](#gates)).

## The review of pull request 13

[pullrequestreview-6544098001](https://github.com/KaneNguyen03/contact-sheet/pull/13#pullrequestreview-6544098001), pass with conditions. Each finding was reproduced on the shipped code first, over the 3,850 photos:

| Search                                          | The page said                                      | So                                              |
| ----------------------------------------------- | -------------------------------------------------- | ----------------------------------------------- |
| grilled, fried, tacos, cooking, baking, general | 245, 184, 110, 98, 13 and 2 photos "have the word" | 36, 112, 67, 53, 1 and 0 do                     |
| 糖葫蘆, たこ, ข้าว, 오코노모야끼                 | "No title, caption or comment has the word"        | 1, 2, 2 and 1 do                                |
| 寿司, ラーメン                                  | 1 photo "has the word", each                       | 5 and 41 do                                     |
| sò, bê, tô, ăn, dò, cần, please, the "c" of C++ | "too common to search"                             | six are Vietnamese words; no photo has "please" |

The tests were written then: 18 red on the shipped code, 34 green. The three bends the review left green are red now: a word typed twice searched twice, and a cursor of another search accepted, in `search.test.ts`; a new search that keeps the old scroll, in the browser check "a search made from a page scrolled down starts at the top of its own" (133 instead of 0, at 390 pixels).

**The eval row did not move.** The full-text expression of each of the 600 golden queries, and the ranking statement, are byte for byte what they were before the change; `npm run evals` then wrote the committed files again without a difference.

**Who reads `searchWords`:** the route and the harness's method (`words`, `any`), the tuning script (`words`, `ignored`), and through the route's answer the page (`words`, `ignored`). No golden query holds a word the new rule treats differently.

**Every sentence of the search page that states a fact**, with the case that would make it false:

| Sentence                                                                                                          | False when                                                                                            | Now                                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| "245 photos match “grilled”, counting “grill” and “grilling” too"                                                 | Said "have the word": when a photo was found by another form.                                         | Says what matched. The forms are read from the words marked in the frames shown, at most three, so no second search; other forms may be counted unseen |
| "No title, caption or comment has the word “…”"                                                                   | The writing has no spaces, and a longer run holds the word                                            | Said only for writing with spaces; else "Nothing matches “…” as a whole word"                                                                          |
| "Text such as Chinese, Japanese, Korean or Thai is not divided into words here: type the whole run of letters, …" | The table gets another tokenizer                                                                      | New                                                                                                                                                    |
| "“the” and “and” are left out: everyday English words are not searched."                                          | Said "too common": for "please", "want", "sò", "c"                                                    | States the rule, true by the list; marks decide                                                                                                        |
| "“c” is left out: a single letter is not searched."                                                               | Never: it is said of a to z only                                                                      | New                                                                                                                                                    |
| "Not searched: “at”"                                                                                              | Never: it names what the engine was not given                                                         | Said when nothing is found too                                                                                                                         |
| "Nothing in “…” is a word to search."                                                                             | Never: it is shown when the engine had no word                                                        | Unchanged                                                                                                                                              |
| "No photos found for “…”.", "281 photos found for “…”; 18 shown."                                                 | The collection changed since the search                                                               | Unchanged; the title said "No photos for", which a run held in a longer one made false                                                                 |
| "A slip in a word is not corrected."                                                                              | The engine learns to                                                                                  | Unchanged                                                                                                                                              |
| "Title has “…”", "Caption has “…”"                                                                                | Never: they quote the photo's text                                                                    | Unchanged                                                                                                                                              |
| "A comment matches"                                                                                               | Said "has one of the words": when it had another form                                                 | Mended before the first comment exists                                                                                                                 |
| "All 22 frames are shown.", "The one frame is shown."                                                             | A photo was added or removed between two pages                                                        | A limit, for [entries 27 to 29](../data-model.md#what-later-entries-must-do)                                                                           |
| "The next page could not go on from there, so the results start again."                                           | Said "The collection changed": when only the list of left-out words had, in a new version of the site | Mended                                                                                                                                                 |
| "Fewer words find more."                                                                                          | Always, for a search that takes any word                                                              | Removed                                                                                                                                                |
| "The collection and every photo’s page still work."                                                               | Offline, or when the database refuses every query                                                     | Removed; a failure now says "No answer came, so this does not say whether a photo matches."                                                            |
| "The site could not be reached; you may be offline."                                                              | —                                                                                                     | Said "You seem to be offline.", also when the site was down                                                                                            |
| "Something failed on the site’s side."                                                                            | —                                                                                                     | A failed later page blamed "the gallery" to the eye and "the search" to the ear                                                                        |
| "The frames above stay."                                                                                          | Never: they are kept                                                                                  | Unchanged                                                                                                                                              |
| "The words are looked up in each photo’s title, caption and comments."                                            | Never, removed comments aside                                                                         | Unchanged                                                                                                                                              |
| "You are offline. What is on the page stays." (every page's banner, entry 6)                                      | The visitor then asks for something new: a search made offline replaces the frames                    | Left as it is, and named here                                                                                                                          |

The box and the page now invite "a dish, an ingredient": of the forty searches, places had 3 of 40 photos accepted and colours none of 30.

## Gates

- `npm run lint`, `npm run typecheck`, `npm run build`: green. `npm run evals` in CI writes the committed files byte for byte.
- **CI.** Run [52483848160](https://github.com/KaneNguyen03/contact-sheet/actions/runs/52483848160): `lint`, `types`, `test` and `evals` green; `browser` red on 13 of the 15 pictures only, 214 of 227 checks passed, since the pages had changed. That run also showed a fault of this entry: a file named after an address with `?` made the runner refuse the whole artefact, so a red run would have left nothing to read. Fixed in the next commit. The thirteen reference pictures come from the artefact of run [52484492280](https://github.com/KaneNguyen03/contact-sheet/actions/runs/52484492280); each was looked at.
- **The review round.** Run [52516445553](https://github.com/KaneNguyen03/contact-sheet/actions/runs/52516445553): `lint`, `types`, `test` and `evals` green, `browser` red on the five search pictures only, 226 of 231. Ten reference pictures come from its artefact: those five, and the five that show the home page's box, whose invitation changed.
- The run of the last commit and the runs of `npm test` on it are in the pull request's comment "logs", since a log cannot name the commit that holds it.

## Not verified

- Anything on a Cloudflare account: D1's own row counts and its speed for a full-text query. Everything here ran on the local `workerd` runtime.
- That a visitor's search is found by what a person would accept, or by the forty above, which an agent judged: the golden queries are label names and paraphrases, and no log of real searches exists.
- A screen reader's voice: the live region's text and its count of regions are checked, not what a reader says.
- Search under many visitors at once.
