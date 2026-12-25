# Hand-checked set

The label, paraphrase and image sets of the [golden dataset](golden.md) are built by rule, and their reviews measured the cost: about one paraphrase in six is generic, two-label queries often read unnaturally ("dessert and sandwich"), and words a visitor would type (sushi, barbecue, coffee, fried rice) are missing from the label vocabulary. The hand-checked set is the part a reader can trust without trusting a rule: 50 queries written as a visitor would type them, and for each the pooled first results of every search method, judged by the owner.

Entry 10 builds everything up to the owner's labelling session and proves the round trip on a small real pool. The session itself is planned after entry 12 (vector search): a pool built today comes from the two baselines only, and most of it is noise (see "Pooling").

## Files

| Path                                           | What it holds                                                                                                                                                      |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `evals/golden/authored/hand-queries.jsonl`     | The 50 queries, one per line: `id`, `text`, `queryImageId` or both, `"language": "vi"` on the Vietnamese ones, and `guideline`, what a relevant photo must show.   |
| `evals/golden/authored/hand-checked.jsonl`     | The owner's judgements, in the format [golden.md](golden.md#the-hand-checked-set-entry-10) fixes. Written only by `npm run evals -- ingest`; absent until then.    |
| `evals/golden/data/hand-checked-queries.jsonl` | The same lines with `split` added, written by `npm run golden -- build` when the file above exists and removed by it when it does not. The harness reads this one. |
| `evals/hand/`                                  | Pooling, the labelling page, ingest, and their tests.                                                                                                              |
| `evals/harness/methods.ts`                     | The methods the harness scores; every one of them is pooled.                                                                                                       |

## The queries

`claude-opus-5-5` wrote the 50 queries on 25 December 2026 for the owner, who may edit the file before labelling: one query per line, nothing else depends on the order. The photos were looked at to choose the query photos and to check that the collection holds an answer to most queries; titles, captions and labels were not used to word the queries.

| Kind                               | Queries | Tuning part | Test part |
| ---------------------------------- | ------- | ----------- | --------- |
| Text                               | 30      | 15          | 15        |
| of which Vietnamese                | 5       | 3           | 2         |
| Image only (a held-out photo)      | 10      | 6           | 4         |
| Image plus text (a held-out photo) | 10      | 4           | 6         |

They cover, on purpose, what the rule-built sets miss:

- **Visitor words the label vocabulary dropped:** sushi, barbecue, coffee, fried rice, doner kebab, spaghetti, soup; and "tacos" in the plural a visitor types, where the vocabulary has "taco".
- **Short phrases and questions:** "where can I get a good burger?", "is there anything vegetarian?", "something sweet from a street stall".
- **A setting or a moment, not a dish:** street food stall, night market, eating on plastic stools at night, people queuing for street food, food truck, fish market, fresh fruit for sale, a cook tossing a wok over a big flame.
- **A known hard negative,** named in the guideline as grade 0: kimbap and onigiri against sushi, paella and biryani against fried rice, skewers against doner, Asian noodles against spaghetti, bao against dumplings, burritos against tacos, fried chicken against fish and chips, ramen and bún bò Huế against phở bò, boiled dumplings against "like these but pan-fried".
- **Vietnamese:** phở bò, bánh mì kẹp thịt, cơm chiên, cà phê sữa đá, quán ăn vỉa hè buổi tối. The product will get a Vietnamese interface (plan entry 32) and nothing else measures a method on Vietnamese.
- **Image queries:** 20 different photos from `held-out-photos.txt`, never from the searchable collection. Image-plus-text queries refine their photo: "like these but pan-fried", "same but with fish", "vegetables instead of fruit".

No query or guideline names a person.

**Known bias.**

- One writer, a language model, chose every query after seeing the collection, so the queries lean towards what the collection holds. A real visitor also asks for things it does not have.
- The setting queries ask for what the collection rarely shows: by the sample in [data/README.md](../data/README.md), about 6 percent of its photos are street scenes. Expect few relevant photos for them, and per-query scores that move a lot with one photo.
- The image-only guidelines name the dish in the photo, so "photos like this" is judged as "the same dish". A visitor may mean the light, the plate or the place.
- Each image-only query uses a photo that is also a golden image query. A method returns one ranking for that photo, scored once against labels and once against the owner's grades.
- One person judges every query: the grades carry the owner's taste and reading of each guideline. That is the point of the set, and it is also why it cannot be compared with another person's judgements.

## Pooling

`npm run evals -- pool` runs every method in `evals/harness/methods.ts` that takes a query's inputs over the 50 queries, with the harness's own `runMethod` and seed, so the rankings are the ones the harness scores. The first ten results of each method that are searchable photos join the query's pool; a photo two methods return is shown once. Held-out photos and unknown identifiers are dropped.

**Order.** The page shows a query's photos in the order of a SHA-256 hash of the seed `contact-sheet-hand-pool`, the query identifier and the photo identifier. The order depends on nothing a method did, so it does not tell the labeller which method returned a photo or at what rank. Shown in rank order, the first rows would be the best method's best guesses, and a labeller judges the first rows more generously than the last.

**Today's pool is mostly noise.** Only the random and word-overlap baselines exist. Random takes every query and adds ten photos to each; word overlap takes text only and adds up to ten more. The full pool is 787 photos: 500 from random, the rest from word overlap. Neither looks at a photo, so image and image-plus-text queries are pooled from random alone. That is why the owner's session waits for entry 12.

**Re-pooling.** When entry 11 (keyword), 12 (vector) or a later entry adds a method to `methods.ts`, run `pool` again. It keeps every judgement in `hand-checked.jsonl`, adds the new method's photos to each pool, and shows only the photos not yet judged: new ones, and earlier ones the owner skipped. If a query's text or photo changed since it was judged, `pool` stops and names it: give the edited query a new identifier, or delete its line from `hand-checked.jsonl`.

**Unjudged is not zero.** A photo the owner never judged earns nothing in the metrics, like a photo judged not relevant, but it is not counted as judged. The results page reports, for each method and hand-checked group, how many of its first ten results were judged; below 100 percent the method is under-measured. A method that was not in the pool, such as a method added after the last labelling round, returns unjudged photos and is scored unfairly low until the set is pooled again and the new photos are judged. Compare two methods on this set only when both are fully judged.

**Recall is relative to the pool.** A relevant photo no pooled method returned is unknown, so Recall@10 counts only the relevant photos someone found. In the round trip below, random reaches Recall@10 of 100 on the pho photo query because random's photos were the whole pool.

## The three grades

| Grade | Name                  | When                                                                                                     |
| ----- | --------------------- | -------------------------------------------------------------------------------------------------------- |
| 0     | Not relevant          | The photo does not show what the guideline asks, or shows a look-alike the guideline names as 0.         |
| 1     | Relevant              | It shows it, but small, partly, not as the subject, or as a near variant the guideline names as 1.       |
| 2     | Exactly what I wanted | It clearly shows it as the subject: a result the visitor would be glad to see first.                     |
| none  | Unsure (skip)         | The labeller cannot tell. The photo stays in the pool, unjudged, and is shown again at the next re-pool. |

The gain of a photo in nDCG@10 is its grade, as [golden.md](golden.md#what-entry-9-must-not-guess) fixes.

**Worked example: "sushi".** Guideline: "Sushi is in the photo: rolls, nigiri or sashimi. Kimbap counts, since a photo cannot tell it apart; a poke bowl or onigiri does not." A boat of maki rolls and nigiri: 2. A tray of baked rolls under an orange sauce, where the rolls show only at the edges: 1. A plate of fried fish fingers: 0.

**Worked example: "phở bò".** Guideline: "Beef pho: flat rice noodles in clear broth with slices of beef. Ramen and bún bò Huế look alike and are 0; another beef noodle soup is 1." A bowl of pho with rare beef and onion: 2. Two bowls of chicken pho: 1, a near variant the guideline does not name, judged by the grade 1 rule. A bowl in a red broth that could be bún bò Huế or a spicy pho: skipped. The plate of herbs and bean sprouts that goes with pho, without the soup: 0.

## How to label in an hour

1. On the machine that holds the photos, from the repository: `npm run evals -- pool --data <data folder> --out <a folder outside the repository>`. It writes one file, `index.html`, with every thumbnail inside it (26 MB for today's 787 photos). It needs no server, network or install.
2. Copy `index.html` to a laptop or a phone, zipped if that is easier to move, and open it in a browser from disk.
3. Read the instruction at the top. It is in Vietnamese, nine lines, and folds away once labelling has started:

   > 1. Mỗi truy vấn có một dòng hướng dẫn ngay dưới nó; chỉ dòng đó quyết định ảnh nào đúng.
   > 2. Chấm từng ảnh: 0 = không liên quan, 1 = liên quan, 2 = đúng thứ tôi muốn.
   > 3. Có đúng thứ được hỏi nhưng nhỏ, bị che hoặc không phải chính thì chấm 1; ảnh bạn muốn thấy đầu tiên thì chấm 2.
   > 4. Không chắc thì bấm “Unsure, skip” (phím S): ảnh để trống, không bị tính là 0.
   > 5. Thứ tự ảnh đã được xáo trộn và không nói gì về chất lượng; mỗi ảnh chỉ cần vài giây.
   > 6. Bàn phím: 0, 1, 2 hoặc S rồi tự sang ảnh sau; phím mũi tên đổi ảnh; N, P đổi truy vấn.
   > 7. Điện thoại: chạm nút dưới mỗi ảnh; chạm ảnh truy vấn để phóng to.
   > 8. Tiến độ tự lưu trong trình duyệt này; đóng trang rồi mở lại vẫn còn.
   > 9. Xong hoặc tạm nghỉ: bấm “Download labels” và gửi tệp JSON đó; chỉ tệp đó được nhập vào kho.

4. For each query, read the query, its photo if it has one, and the guideline, which stay at the top while the photos scroll. Grade each photo with 0, 1, 2 or S on a keyboard, or with the buttons under it. The page moves to the next photo, and to the "Next query" button when the query is done. The top line counts the photos left and the ones marked unsure.
5. Progress is saved in that browser's local storage after every choice, under a key of this pool, so closing the page loses nothing. Moving the file, or opening it in another browser, starts afresh: download the labels first. Labelling on two devices works the same way: download from each and ingest both.
6. Press "Download labels". It saves one JSON file: every photo the page showed and the grade of each graded one. Then, in the repository:

   ```sh
   npm run evals -- ingest <the downloaded file>   # merges into evals/golden/authored/hand-checked.jsonl
   npm run golden -- build                         # writes evals/golden/data/hand-checked-queries.jsonl with the parts
   npm run evals                                   # scores every method on the set
   ```

   Commit the two hand-checked files, `evals/results/` and `docs/evals/results.md`. Ingest refuses the whole file, writing nothing, when a graded photo is held out or is not a manifest row, when a grade is not 0, 1 or 2, when a photo was graded but not shown, or when a query changed since the page was made.

**What the page does not show.** No photo's labels, title or caption: they would bias the judgement. There is no button to reveal a caption, so there is nothing to record about its use. The photo identifiers are inside the page, for the download, and are not displayed. Thumbnails are 480 pixels on the long side, re-encoded as JPEG without metadata.

**Time.** In the round trip below, the five queries (80 photos) took 96 seconds from the first look to the download, about 19 seconds a query and 1.2 seconds a photo. That trial was run by an agent that judged a screenshot of each whole grid and then typed the grades, so it is a lower bound, not a person's pace. A person spends the time per photo; most photos in today's pool are plainly not relevant. At 2 to 3 seconds a photo, today's 787 photos take 26 to 40 minutes. Keyword search (entry 11) can add up to 10 photos to each of the 30 text queries and vector search (entry 12) up to 10 to every query, so the session after entry 12 holds at most 787 + 300 + 500 = 1,587 photos, fewer where methods return the same photos: roughly 40 to 80 minutes. If the re-pool shows more than about 1,400 photos, plan two sittings: the page resumes where it stopped.

**Where it runs.** Checked in headless Chromium from disk at 1280 and 390 pixels wide, in light and dark colour schemes, with keyboard input, taps on the buttons, closing and reopening, and the download. Not checked on a real phone. A phone browser must be able to open a local HTML file and run its script; a file manager's preview may show the page without running it.

## The round trip

Entry 10 proves the whole path without the owner, on a scratch copy of the repository with five queries: "sushi", "fried rice", "phở bò", the pho photo and "like these but pan-fried". The pool command wrote an 80-photo page; the five queries were graded through that page in headless Chromium, with the page closed and reopened between queries; the downloaded file was ingested, the golden builder added the parts, and the harness ran. The ingest kept 78 photos judged (26 relevant) and the 2 skipped ones unjudged, which the harness shows as word overlap's first ten being 18 of 20 judged on the tuning part. The labels were not committed: the committed hand-checked file stays absent until the owner labels. The log is in the pull request.

## What 50 queries can and cannot show

- **Can:** show large differences between methods on queries a person wrote and judged, such as a method that finds sushi and one that does not; say whether the ranking of methods on the rule-built sets survives a person's judgement; and show, query by query, where a method fails a visitor's words, a setting or a hard negative.
- **Cannot:** separate two close methods. The test part holds 15 text, 4 image and 6 image-plus-text queries. With a per-query difference in nDCG@10 of standard deviation 0.2, the smallest difference a paired comparison finds (2.8 σ / √n, as in [harness.md](harness.md#what-these-set-sizes-can-and-cannot-detect)) is about 14 points on the text group and 23 to 28 points on the image groups.
- **Cannot:** gate CI. Its groups are left out of the macro average, so the comparison command's default rule does not see them.
- **Cannot:** measure a method on Vietnamese. Five queries, three in tuning and two in test, are five examples to read one by one.
- **Cannot:** give absolute recall: relevant photos that no pooled method found are unknown.
