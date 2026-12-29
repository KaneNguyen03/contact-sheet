# Entry 6 test log: the shell, the gallery and the photo page

Logs for plan entry 6, built and checked on the local `workerd` runtime with the real seed of 3,850 photos and no Cloudflare account. Run on Node 26 with React 19.3.1, Vite 8.4.6, Vitest 5.1.2 and Wrangler 4.176.1; the browser is headless Chrome for Testing 159.0.8154.6, driven through the DevTools protocol by scripts kept outside the repository. The built application was served by `vite preview`, which runs the Worker and its static assets on the local runtime with the seeded `.wrangler/state`. Every Wrangler command ran with `WRANGLER_SEND_METRICS=false` and `CLOUDFLARE_CF_FETCH_ENABLED=false`. The machine is shared; its load average stayed between 16 and 18 during the runs. What the pages do and why is in [front-end.md](../front-end.md); the screenshots are in [design/screenshots/app/](../design/screenshots/app/README.md).

## Pages read

Read on 28 December 2026. The date after each is the page's own last change, where it gives one.

| Page                                                                                                                  | What this entry takes from it                                                                                                                                                                                                        |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Synchronizing with Effects](https://react.dev/learn/synchronizing-with-effects)                                      | A fetch in an effect needs an `ignore` flag set in the clean-up, so an answer that arrives after the visitor moved on is dropped; aborting the request is not enough on its own. Strict Mode runs effects twice in development only. |
| [Manipulating the DOM with refs](https://react.dev/learn/manipulating-the-dom-with-refs)                              | Focus is moved in an effect or an event handler, never while rendering.                                                                                                                                                              |
| [useTransition](https://react.dev/reference/react/useTransition)                                                      | Transitions give no order to answers that arrive out of order; not used, the gallery's store keeps its own count of requests instead.                                                                                                |
| [History: scrollRestoration](https://developer.mozilla.org/en-US/docs/Web/API/History/scrollRestoration) (2025-05-23) | `manual` stops the browser restoring the scroll itself, which it would do before the frames exist.                                                                                                                                   |
| [History: pushState()](https://developer.mozilla.org/en-US/docs/Web/API/History/pushState) (2025-06-23)               | The state must be serializable and browsers cap its size; the entry keeps three numbers and an identifier.                                                                                                                           |
| [The img element](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/img) (2026-12-07)                         | `width` and `height` reserve the space before the picture loads; the distance at which `loading="lazy"` starts is the browser's own; `fetchpriority` and `decoding`.                                                                 |
| [Intersection Observer API](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API) (2026-12-11)  | Names endless scrolling as a use; says nothing on what it does to a keyboard or a screen reader. The gallery uses a button.                                                                                                          |
| [WCAG technique G74](https://www.w3.org/WAI/WCAG22/Techniques/general/G74) (2025-07-15)                               | A short text alternative that says where a long description stands near the picture, in reading order: the photo page's "The photo, described under Caption".                                                                        |
| [Cumulative Layout Shift](https://web.dev/articles/cls)                                                               | 0.1 or less is good, more than 0.25 poor.                                                                                                                                                                                            |

The font preloads: that Vite rewrites a `<link rel="preload">` in `index.html` to the hashed font file was seen in the build output (`dist/client/index.html`), not read.

## Tests and planted faults

The 27 new tests in `src/app/` were written after the code they test, so each was shown failing against a planted fault instead: the script below changed one snippet of the code, ran `vitest run src/app`, wrote down which tests went red, and put the code back. A fault that turned no test red would be listed as missed.

| Fault | File                 | What the fault does                                               | Tests that went red                                                                                                                                                                                                                                                                |
| ----- | -------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F01   | `src/app/gallery.ts` | an answer for a filter already left is not dropped                | “the gallery drops the answer of a filter the visitor already left, even when it arrives last”                                                                                                                                                                                     |
| F02   | `src/app/gallery.ts` | a restart after a stale cursor does not say so                    | “the gallery starts again from the first page, and says so, when a cursor no longer points anywhere”                                                                                                                                                                               |
| F03   | `src/app/gallery.ts` | a later page that fails drops the frames shown                    | “the gallery keeps the frames shown when a later page fails, and tries that page again”                                                                                                                                                                                            |
| F04   | `src/app/gallery.ts` | back to the gallery reloads instead of keeping the frames         | “the gallery keeps the frames for the back button, and loads the pages a reloaded history entry names”; “the gallery appends a page that was loading while the visitor opened a photo”                                                                                             |
| F05   | `src/app/gallery.ts` | a reloaded history entry loads one page, not the pages it names   | “the gallery keeps the frames for the back button, and loads the pages a reloaded history entry names”                                                                                                                                                                             |
| F06   | `src/app/gallery.ts` | a failing picture is asked for again and again                    | “the gallery reloads a frame's data once when its picture fails, then marks it”                                                                                                                                                                                                    |
| F07   | `src/app/gallery.ts` | a removed photo is not told apart from a failed picture           | “the gallery reloads a frame's data once when its picture fails, then marks it”                                                                                                                                                                                                    |
| F08   | `src/app/gallery.ts` | pages after the first are never loaded together                   | “the gallery keeps the frames for the back button, and loads the pages a reloaded history entry names”                                                                                                                                                                             |
| F09   | `src/app/gallery.ts` | a next page arriving after a filter change is appended to it      | Missed at first; then “the gallery drops a next page that arrives after the visitor changed the filter” (test added or tightened)                                                                                                                                                  |
| F10   | `src/app/route.ts`   | any photo address is accepted                                     | “routeOf reads the gallery, a filter, one photo, and anything else as missing”                                                                                                                                                                                                     |
| F11   | `src/app/text.ts`    | separators and a leading combining mark pass into the credit line | “creditText keeps an author or a title on the credit line”; “the photo page's markup writes Photo for an empty title, the whole of a long one, and an author's markup as text”                                                                                                     |
| F12   | `src/app/text.ts`    | the annotator's opening stays in the text alternative             | “describe takes the caption's first sentence without the annotator's opening”; “the gallery's markup gives every frame its size before it loads, loads the first row at once and the rest lazily”                                                                                  |
| F13   | `src/app/text.ts`    | a long caption is not cut                                         | “describe cuts a long sentence at a word, and a long word at 160 characters”                                                                                                                                                                                                       |
| F14   | `src/app/text.ts`    | frame numbers lose their zeros                                    | “frame numbers and titles number frames from 001 and name each page”; “the gallery's markup numbers frames, marks the chosen filter, and offers the next page by a button”; “the gallery's markup says each state in words: loading, empty, failed, a page that failed, a restart” |
| F15   | `src/app/views.tsx`  | every frame of the page loads at once                             | “the gallery's markup gives every frame its size before it loads, loads the first row at once and the rest lazily”                                                                                                                                                                 |
| F16   | `src/app/views.tsx`  | frames have no size before they load                              | “the gallery's markup gives every frame its size before it loads, loads the first row at once and the rest lazily”                                                                                                                                                                 |
| F17   | `src/app/views.tsx`  | the film strip is read out as six more frames                     | “the gallery's markup draws the film strip as a picture, not as six more links”                                                                                                                                                                                                    |
| F18   | `src/app/views.tsx`  | a title's direction marks can reverse the credit line             | “the photo page's markup gives the credit line the licence asks for, with real links, and one h1”; “the photo page's markup writes Photo for an empty title, the whole of a long one, and an author's markup as text”                                                              |
| F19   | `src/app/views.tsx`  | an empty title gives an empty heading                             | “the photo page's markup writes Photo for an empty title, the whole of a long one, and an author's markup as text”                                                                                                                                                                 |
| F20   | `src/app/views.tsx`  | the chosen filter is not marked                                   | “the gallery's markup numbers frames, marks the chosen filter, and offers the next page by a button”                                                                                                                                                                               |
| F21   | `src/app/views.tsx`  | the last page still offers a next page                            | “the gallery's markup shows the end of the list instead of a button on the last page, and a filter of one photo”                                                                                                                                                                   |
| F22   | `src/app/views.tsx`  | the mock-up's count instead of the API's                          | “the gallery's markup has one h1, the count from the API, and no box that takes words”                                                                                                                                                                                             |
| F23   | `src/app/views.tsx`  | a restart is not explained                                        | Missed at first; then “the gallery's markup says each state in words: loading, empty, failed, a page that failed, a restart” (test added or tightened)                                                                                                                             |
| F24   | `src/app/views.tsx`  | an empty filter says nothing                                      | “the gallery's markup says each state in words: loading, empty, failed, a page that failed, a restart”                                                                                                                                                                             |
| F25   | `src/app/views.tsx`  | a removed comment shows its body                                  | Missed at first; then “the photo page's markup shows a removed comment without its body” (test added or tightened)                                                                                                                                                                 |
| F26   | `src/app/views.tsx`  | a picture that fails leaves a hole                                | “the photo page's markup keeps the picture's place when it does not load”                                                                                                                                                                                                          |
| F27   | `src/app/views.tsx`  | no skip link                                                      | “the shell has a skip link first, landmarks, and says when the visitor is offline”                                                                                                                                                                                                 |
| F28   | `src/app/views.tsx`  | offline is not said                                               | “the shell has a skip link first, landmarks, and says when the visitor is offline”                                                                                                                                                                                                 |
| F29   | `src/app/views.tsx`  | a link to a page that does not exist                              | “the gallery's markup links only to pages that exist”                                                                                                                                                                                                                              |

29 faults, 26 caught on the first run. The three missed were real gaps: the store had no test of a next page that answers after the visitor changed the filter (F09), the restart test matched only the end of the sentence that explains it (F23), and the removed comment in the test had no body to leak (F25). A test was added for the first and the other two were tightened; all three faults then turned their test red. The rerun's extra red test, "shows the end of the list … and a filter of one photo", was the new test that a one-photo filter reads "1 frame · Skewer", red before the meta line said "frame" for one (it said "1 frames"), green after.

The first run of the script read a stale report when a fault made a test hang until the run's own time limit; it was stopped, the file it had changed put back from git, and every fault run again with the report deleted before each run and a test time limit of 20 seconds. The table is that second run.

## The leftover notes of pull request 10

In their own commit (`test(data): close the notes left from the review of pull request 10`):

- **Note 3**: a listed photo that answers 404 now counts as a false answer in `seed/pictures.test.ts`. Its bend, deleting a changed photo's old pictures before its row moves, first stayed green, because the watcher read the API only after each picture was written; it now also reads before every database batch, and the bend is red: "AssertionError: expected [ …(12) ] to deeply equal []" (the run log: `green pictures: exit 0 in 34 s`, then `exit 1 in 37 s` with the bend).
- **Note 7**: the budget test puts a stray picture in the bucket before the stopped run and asserts it is swept. Its bend, returning before the sweep when the budget stops the run, is red: "expected {…} to be null".
- **Note 8**: the NUL test binds `Ann\u0000<img src=x>` and `Ann\u0085` through D1 and expects both refused. Its bend: with the `char(0)` check of `image_sources` removed from the migration and the bound line moved first, the test is red at that line: "promise resolved … instead of rejecting".
- **Notes 6 and 1** are words in [data-model.md](../data-model.md): one listing call per 100 pictures, since it asks for custom metadata; and one seed at a time, with what the closing review saw when two ran at once.

The three test files then passed whole: 35 of 35 in 211 s.

## In the browser

Each script ran against the final build on the local runtime. Their logs end:

| Check                                                                                                                                                                                                                                           | Result   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Behaviour: title, skip link, Tab to the footer, five pages, a frame and back, reload, two quick filters, back, a shared photo address, a wrong address, a missing photo, a tall photo                                                           | 14 of 14 |
| Keyboard: Tab to a chip, Enter keeps focus on it, Tab goes on, Enter on a frame, Shift+Tab to "Back to the collection", Enter returns to the frame                                                                                              | 6 of 6   |
| Reflow: 320, 390, 768 and 1440 pixels, text at 100 and 200 percent, on the gallery, two photo pages and a wrong address                                                                                                                         | 32 of 32 |
| Attacks on the photo page through a changed API answer: a 255-character title without a space, an empty title, the author `>littleyiye<`, an author starting with a right-to-left override; at 320 and 1440 pixels, text at 100 and 200 percent | 16 of 16 |

The behaviour, keyboard, reflow and speed runs used the build of the code before its last change, which only makes the meta line say "1 frame" for a filter of one photo (no filter of the seed has one); the attack run used the final build. The attack check has teeth: with `overflow-wrap` turned off in the page, the 255-character title scrolled sideways (4,280 pixels of page on a 320-pixel screen) and the check failed 4 of 4.

The first run of the keyboard script pressed Tab forward from the photo's heading to find "Back to the collection", which stands before it, and pressed Enter on the first external credit link instead; the browser opened that page. The script now uses Shift+Tab and stops if focus is not on the back link.

An earlier reflow script measured `scrollWidth` against `innerWidth` with mobile emulation on; Chrome then widens the layout viewport to fit the page, so it passed pages that overflowed. The script that counts uses a desktop viewport of the given width and `clientWidth`, and found the header, the search panel, the three ways, buttons and the not-found page too wide at 200 percent; `app.css` was fixed until all 32 passed.

## Speed

`measure.mjs` opened each page once in a new browser with the cache off, waited for the load event and 6 seconds more, and summed `encodedDataLength` of every request to the page's own address. Layout shift is the sum of `layout-shift` entries without recent input, from a `PerformanceObserver` added before the page's own script. The phone is 390 by 844 at three device pixels per CSS pixel, the desktop 1440 by 900 at one.

| Page, width         | Requests | Bytes, built Worker | Bytes, `vite preview` | Layout shift |
| ------------------- | -------- | ------------------- | --------------------- | ------------ |
| Gallery, 390 px     | 26       | 1,736,436           | 1,930,428             | 0            |
| Gallery, 1440 px    | 26       | 1,736,436           | 1,930,428             | 0.0011       |
| Photo page, 390 px  | 8        | 498,528             | 686,774               | 0            |
| Photo page, 1440 px | 8        | 498,521             | 686,774               | 0            |

Measured after the review round, with the opening frames, on the final build. The built Worker was run by `wrangler dev -c dist/contact_sheet/wrangler.json --persist-to .wrangler/state`, which gzips the script and styles; `vite preview` sends them uncompressed, which the first round's table counted without saying so (the review's N1).

The photo page is `/photo/e0e5c230fce75698`. Largest contentful paint is left out: on this loaded machine the same page gave 932 and 5,424 milliseconds in two runs.

Before the fonts were preloaded the gallery at 390 pixels shifted by 0.0404, from the hero's lede, the search panel and the three ways when the fonts swapped in. Before the photo's picture took the full width of its box, the photo page shifted by 0.32 at 390 pixels and 0.058 at 1440.

## The attacks of the brief

| Attack                                          | Where it is held                                                                                                                                                                         |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A title of 255 characters                       | `views.test.tsx` renders it whole, twice; the browser attack shows no sideways scroll at 320 pixels and 200 percent (`overflow-wrap: anywhere`).                                         |
| An empty title                                  | `views.test.tsx`: "Photo" in the credit, "Untitled photo" as heading and page title; fault F19.                                                                                          |
| The author `>littleyiye<`                       | `views.test.tsx`: rendered as `&gt;littleyiye&lt;`, never markup; the browser attack.                                                                                                    |
| A photo taller than the screen                  | Behaviour check: a 683 by 1,024 picture drawn 720 pixels high on a 900-pixel screen; `max-block-size: 80vh` in `app.css`.                                                                |
| A filter with one photo                         | `gallery.test.ts` and `views.test.tsx`: "1 frame · Skewer" in the meta line, from the API's count; "The one frame is shown.", no button.                                                 |
| The last page                                   | `gallery.test.ts`: no next after the last; `views.test.tsx`: the end note instead of the button; fault F21.                                                                              |
| A click on a frame while the next page loads    | `gallery.test.ts`: the page that was loading is appended, and is there on the way back; fault F09.                                                                                       |
| Two quick filter changes, the first answer last | `gallery.test.ts` with a fetcher that ignores the abort; fault F01. In the browser, two clicks end on the second filter.                                                                 |
| Back after five pages                           | Behaviour check: 90 frames, the same scroll (3,025 pixels), focus on the frame opened.                                                                                                   |
| A reload in the middle of the list              | Behaviour check: the five pages and the same scroll; `gallery.test.ts` loads the pages a history entry names; fault F05.                                                                 |
| A shared photo address                          | Behaviour check: the page opens on its own, and its back link opens `/`.                                                                                                                 |
| Text at 200 percent                             | Reflow: 16 of the 32 checks.                                                                                                                                                             |
| A screen of 320 pixels                          | Reflow: 8 of the 32 checks.                                                                                                                                                              |
| A picture answering 404                         | `gallery.test.ts`: the photo's data asked for once, a new address used, a removed photo marked, a second failure marked; faults F06 and F07. Screenshot `state-picture-failed-1440.png`. |

Limits named instead of tested: the photo page's own reload of a failed picture (`App.tsx`) and its `ignore` flag are checked by reading, not by a test, since the containers have no test that runs effects; entry 7 brings end-to-end tests.

## The opening frames

Kane saw the first screenshots and asked for a first eighteen that make somebody hungry and curious in two seconds. Chosen by eye, in three rounds of contact sheets built with `sharp` from the photos in the data folder:

1. **Pool.** 2,716 of the 3,850 seeded photos: those that carry a label of one of thirteen kinds (skewers, noodles, pho, dumplings, tacos, bánh mì, churros, markets, stalls, hot dogs, wok, grills, sweets) and the 27 mock-up photos that are seeded. Each was measured for sharpness (variance of the Laplacian), brightness and colourfulness, and the best of each kind kept: 233 photos on six sheets.
2. **Forty-two,** by eye from the six sheets: sharp, well lit, one clear subject, food or a stall and its people at work; out went packets, menus, book covers, faces close up, plates in a dark room, and the many hamburgers labelled "Bánh mì".
3. **Eighteen,** nine near and nine wide, then put in an order where near and wide alternate and no two of one kind or one colour stand side by side or one above the other at two, three or six columns; a small search over the orders found one with no such pair.

[`entry-06/opening-18.jpg`](entry-06/opening-18.jpg) is the sheet of the eighteen in their order and [`entry-06/runners-up.jpg`](entry-06/runners-up.jpg) the other 26 of the last two rounds; [`entry-06/CREDITS.md`](entry-06/CREDITS.md) credits every photo on both. Why each of the eighteen is in:

| Frame | Photo              | Why                                                                               |
| ----- | ------------------ | --------------------------------------------------------------------------------- |
| 001   | `e0e5c230fce75698` | Peppers and meat on a blue grill: the kind everyone knows, in strong colour, near |
| 002   | `080d0a68d2d3d338` | Jamaa el-Fnaa at night: lit stalls in the dark, wide                              |
| 003   | `fb798720acb4c2dd` | Carne asada tacos with lime and radish on white, near                             |
| 004   | `d41006c64dfd8319` | Roast ducks hanging in a window: curious, amber                                   |
| 005   | `0ead5d15c3bc0aa7` | The clearest bánh mì in the stock, baguette and coriander on a red plate          |
| 006   | `a7ef896a264feb39` | A Bangkok street kitchen at night, at work, wide                                  |
| 007   | `baa017889aa1a1c0` | Ramen in Tokyo with nori, egg and pork, near, in a blue-and-white bowl            |
| 008   | `81e13017555bc0ae` | Churros frying in a street pan, a hand at work                                    |
| 009   | `056072cfea1a3e86` | Tanghulu against a blue sky: red and curious, a mock-up photo                     |
| 010   | `041dfed0b8af491e` | A dumpling stall of steamer baskets and its cook, wide; his face is small         |
| 011   | `d2f0951745f103aa` | Pho with beef and meatballs in a green bowl                                       |
| 012   | `ddb780c7d2a08b9f` | A market's great round grill of sausages in Teruel, people at work                |
| 013   | `478a2390aac92520` | Skewers over smoke with the hands that turn them, near                            |
| 014   | `ae93d7024b5a35e6` | A temple-fair yakitori stall under a red banner, wide                             |
| 015   | `e15fe9d3ecc32ef6` | Takoyaki in their pan, near, dark and round                                       |
| 016   | `1783bd3cd4f0c0d9` | Osh Bazaar in Bishkek: vegetables and people, wide; faces small                   |
| 017   | `08a47224dca15408` | Xiaolongbao in a steamer, near, pale after the bazaar                             |
| 018   | `8b76cb4a73219e5d` | Doner spits at a stall: one more kind and country to end the page                 |

Two of the first eighteen were swapped once the page showed their tags: the miso ramen `3c3713adddb5b7fb` carries Open Images' "Pho" label as well as "Ramen" and read "Pho", and the Laotian noodle bowl `8d800c4ddbc12cf6` read "Noodle" where the page wanted a pho; a Tokyo ramen tagged "Ramen" and a pho tagged "Pho" took their places, of the same kind and colour, so the order still holds. The runners-up lost to a sibling of the same kind: a second yakitori stall and a second Japanese griddle, three churro plates against churros frying in the street, fish tacos against carne asada, pork dumplings, shumai and steamed buns against xiaolongbao, Pike Place against Osh Bazaar, five more skewer plates.

Not verified by anyone but me: that these eighteen make a stranger hungry. No brand fills a frame; two titles name a restaurant (Pho King, Din Tai Fung), which the pictures do not show.

## The review round

The review of `6bef49c` ([pullrequestreview-6536954050](https://github.com/KaneNguyen03/contact-sheet/pull/11#pullrequestreview-6536954050)) passed it with four conditions and notes. Kane's three points came in the same round: the opening frames above, the tag and the gap after the count.

**The tag.** Street food and Fast food, also plain food labels, now come last ([data-model.md](../data-model.md#tag)). Its effect on the first 100 frames and the two wider rules measured and left out are there. Red without it: `tagsOf gives the rarest class that names a tier…` ("expected 'Street food' to be 'Skewer'") and the committed manifest's test ("expected 'Street food' to be 'Kebab'").

**The gap after "3,850".** The count sat in a box of `5ch`, wider than "3,850", to keep its place before the API answered. It is now plain text with tabular figures, and while the count is unknown a hidden "0,000" holds the same width. Red without it: the markup test of the loading lede. In the browser, at 390 and 1440 pixels, the space between "3,850" and "photos" measured 12 pixels, three spaces of the lede's font; it now measures 4, one space.

**The opening frames in the code.** Red without them: the committed manifest's opening test, the seed's opening test and the API's paging test (fault G1 or G2). The real seed then caught a case no test had: swapping two listed photos stopped it with `UNIQUE constraint failed: images.position`, because the new holder of place 7 came in a batch before the old one left it. The seed now writes photos that move elsewhere first and every photo that moves into an opening place in one batch; the test "hands opening places from one photo to another, even one photo a batch" failed with that same error before the fix. The local seed runs of this round, on the seeded state: the first opening list and the tag rule, 45 photos changed, 294 rows written, 78,882 read, 675 s; the swap of two listed photos, stopped by that error; the same with the fix, 2 photos changed (the rest had moved in the batches before the error), 28 rows written, 19,024 read, 700 s. After it, the API's first page is the eighteen of the list, in order.

| Review point                               | What changed                                                                       | Test, red without it                                                                                                           |
| ------------------------------------------ | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| S1, forward opens a photo partway down     | The photo page scrolls to its top on every arrival, by link, back or forward       | Only in the browser (no test renders `App.tsx`); since entry 7, the `browser` job on every pull request                        |
| S2, focus lost after "Show frames"         | Focus goes to the first new frame, or to "Try again"                               | `focusAfterMore` in `shell.test.ts` (H10); its wiring in `App.tsx` only in the browser, since entry 7 the `browser` job        |
| S2 with N3, nothing announced              | One live region from the first render says each state once; inner roles removed    | `views.test.tsx` "stands one live region…" (H11)                                                                               |
| S3, a failed page during a restore dropped | The store sets the failure where the button was; the entry keeps the pages it held | `gallery.test.ts` "says so when a page fails…" (H08); `pagesToKeep` (H09)                                                      |
| S4, A4 the double-press guard              | —                                                                                  | `gallery.test.ts` "asks once…" (H01)                                                                                           |
| S4, A6 the uncapped range                  | —                                                                                  | `views.test.tsx` "Show frames 073–087" (H02)                                                                                   |
| S4, A8 and A9                              | —                                                                                  | the shell test and the skeleton assertion (H03, H04)                                                                           |
| S4, A10 and A11                            | Decisions moved into `galleryLanding` and `linkAction`                             | `shell.test.ts` (H05, H06); their wiring in `App.tsx` only in the browser, since entry 7 the `browser` job                     |
| S4, A12                                    | —                                                                                  | `route.test.ts`, `navigate` with a stand-in `window` (H07)                                                                     |
| N5, the strip numbered 21 to 26            | It carries the grid's own numbers, 013 to 018                                      | `views.test.tsx` (H12)                                                                                                         |
| N10, a budget stop while removing          | —                                                                                  | `seed.test.ts` "still sweeps the bucket when its budget stops it while removing photos" (bend L2: "expected { … } to be null") |

In the browser on the final build, 9 of 9: forward to a photo opens it at scroll 0 at 390 and 1440 pixels (the gallery was left at 1,072 and 431); Enter on "Show frames 019–036" puts focus on frame 019 and the next Tab on frame 020; the live region says "36 of 3,850 frames shown." and then "Noodle: 18 of 800 frames shown.", and there is one; after five pages, a reload whose third page answered 500 shows 36 frames, "Frames 037–054 did not load." and "Try again", the entry still holds 5 pages, and one press brings 54 frames.

Words: N1 the speed table now names its server and gives both measures; N6 frame tags wrap at 200 percent instead of being cut, inside a word only when the word is wider than its frame, and the hero's words break only when longer than their line; N7 the offline banner says only what holds, "What is on the page stays."; N8 the lede says "with labels people checked". Limits with their entries, in [front-end.md](../front-end.md#limits): N2, N4, N9, and that no test renders `App.tsx`.

The earlier browser scripts, run again on this round's build: behaviour 14 of 14, keyboard 6 of 6, attacks 16 of 16. Reflow first failed 2 of 32: at 320 and 390 pixels with text at 200 percent, frame tags set to wrap with `overflow-wrap: break-word` kept their longest word whole and scrolled the page sideways (391 pixels of page on 320). With `anywhere` they may break inside a word that is wider than the frame, and all 32 pass.

No DOM library is installed, so the shell's wiring is checked in a browser. The checks, first kept outside the repository, are now in [`qa/browser/checks.ts`](../../qa/browser/checks.ts), with Node's own WebSocket and no package: behaviour, keyboard, forward, restore, reflow and attacks. On the final build, `CHROME=<binary> node qa/browser/checks.ts all` gave 72 of 72. Those in the repository were not each run against a planted fault; their first versions were (the attack check failed 4 of 4 with wrapping turned off, and the review's own run of the first round found S1).

Each fault was planted by a script that changed one snippet, ran the named tests and put the code back; the tree was clean after each run.

## Screenshots

19 pictures in [design/screenshots/app/](../design/screenshots/app/README.md), taken by `shots.mjs` from the build before the font preloads and the photo page's `ignore` flag, neither of which changes what is drawn once loaded. The states that need a fault were made by answering one request in the browser; the folder's README names each. Quantized to palette PNGs with `sharp` (already in the lock file): 5.8 MB for the 19.

## Gates

After `npm ci` of the lock file, on the code of the review round (`308f5f0`, whose only later change is this section):

| Command             | End                                                                                     |
| ------------------- | --------------------------------------------------------------------------------------- |
| `npm run lint`      | exit 0 in 240 s                                                                         |
| `npm run typecheck` | exit 0 in 107 s                                                                         |
| `npm run build`     | exit 0 in 23 s; script 245.08 kB (76.59 kB gzip), styles 21.66 kB (4.52 kB gzip)        |
| `npm run evals`     | exit 0 in 17 s; `git status` then shows nothing, so the committed results are unchanged |

The first round's gates on `6bef49c` passed the same way. `npm test` ran three times on the head of the pull request, after this log was committed; the end of each run is in the pull request's comment named "logs", and CI ran `lint`, `types`, `test` and `evals` on the same head.
