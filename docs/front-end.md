# Front end

Plan entry 6: the application's shell, the gallery and the photo page, built from the approved mock-ups ([design/](design/README.md)) on the read-only API of entry 5 ([data-model.md](data-model.md)). Pictures of the real pages on the real seed are in [design/screenshots/app/](design/screenshots/app/README.md). Platform facts were read on 28 December 2026 from the pages linked in the [QA log](qa/entry-06-gallery.md#pages-read).

## Files

| File                   | What it holds                                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/main.tsx`         | Loads the styles and renders the application.                                                                                              |
| `src/app/App.tsx`      | The containers: which page an address names, and the effects that carry out what `shell.ts` decides; the photo page's loading.             |
| `src/app/shell.ts`     | What the shell decides, without a DOM: page titles, where a page lands and where focus goes, what a link does, what a history entry keeps. |
| `src/app/route.ts`     | Reading an address, links that stay in the page, and what a history entry keeps. No router package: History does it for two routes.        |
| `src/app/api.ts`       | The API's shapes and `ask()`, which sorts every answer into the few cases a page shows: offline, refused, missing, server.                 |
| `src/app/gallery.ts`   | The gallery's store for the whole visit: pages, the next page, a stale cursor, races between filters, a frame whose picture fails.         |
| `src/app/views.tsx`    | Everything drawn, as plain components of their props, so the tests render them on the server.                                              |
| `src/app/text.ts`      | The credit line's text, a frame's text alternative, frame numbers and page titles.                                                         |
| `src/styles/app.css`   | The mock-ups' CSS that the two pages use, with the additions this entry needed; `tokens.css` is unchanged.                                 |
| `src/app/*.test.ts(x)` | The store, the routes and texts, and the markup of every view and state.                                                                   |

## Pages and addresses

| Address           | Page                                                                                                     | Title                                        |
| ----------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `/`               | The gallery: the hero, the film strip, the chips with their counts, the grid, the next page              | Contact Sheet                                |
| `/?filter={slug}` | The same, one chip chosen; a chip is a link, so a filter can be shared and the back button returns to it | {Filter} · Contact Sheet                     |
| `/photo/{id}`     | One photo: the picture, its credit line, facts, caption with its credit, labels, the comments' state     | {Title, or "Untitled photo"} · Contact Sheet |
| anything else     | "Nothing is at this address."                                                                            | Not found · Contact Sheet                    |

A photo the API does not know (removed, held out, mistyped) shows "No photo has this address." Only `/api/*` reaches the Worker; every other path gets `index.html`, and the page decides.

**History.** A link inside the page calls `navigate()`, which first writes the scroll of the page left into its history entry, then pushes the new address. The gallery also writes how many pages it has loaded and which frame was opened. Back, forward and a reload read that entry: the gallery loads the same number of pages, scrolls to the same place and puts focus on the frame that was opened. `history.scrollRestoration` is `manual`, because the browser would restore the scroll before the frames exist. "Back to the collection" uses `history.back()` when the photo was opened from the gallery, so the place is kept; on a shared photo address it opens `/`. A photo page opens at its top whether it is reached by a link, back or forward. If a page fails while a reloaded entry's pages come back, the frames before it stay, its failure and "Try again" stand where the button was, and the entry keeps the page count it held, so one press goes on from there and a reload tries again.

**Focus.** After a change of page, focus goes to the new page's `h1` (or, back in the gallery, to the frame that was opened). On the first load it stays where the browser puts it. A filter change keeps focus on the chosen chip. After "Show frames" or its "Try again", focus moves to the first new frame, or to "Try again" when the page failed, so the next Tab goes on from the frames just added.

## The opening frames

The gallery opens with eighteen photos chosen by eye, listed in [`seed/opening.ts`](../seed/opening.ts): skewers, a night market, tacos, roast ducks, bánh mì, a night street kitchen, ramen, churros frying, pork barbecue skewers (tanghulu until entry 7, see [data-model.md](data-model.md#tag)), a dumpling stall, pho, a market grill, skewers over smoke, a temple-fair stall, takoyaki, a bazaar, xiaolongbao and doner, dishes of Mexico, Vietnam, China, Japan and Turkey, in places their titles name as Morocco, Thailand, Japan, Spain, Kyrgyzstan and California. They alternate near and wide, and no two of the same kind or colour stand side by side at two, three or six columns. The seed gives them positions 1 to 18, so the API, its cursors and counts are unchanged ([data-model.md](data-model.md#gallery-order)). The [QA log](qa/entry-06-gallery.md#the-opening-frames) says how they were chosen, with the contact sheets of the eighteen and the runners-up.

## Two decisions

**The next page is a button, not loading while scrolling.** "Show frames 019–036" loads 18 more; while it loads, the line says "Loading frames 019–036" and six skeleton frames hold the place. Why:

- the footer, with the credits of the dataset, stays reachable; endless loading keeps pushing it away;
- a keyboard or a screen reader is never trapped: Tab goes from the last frame to the button and on to the footer (34 presses from the skip link at 1440 pixels);
- the page loads only what the visitor asks for, which keeps the bytes down on a phone;
- the number of pages loaded is a plain number in the history entry, so back and reload return to the same place;
- a page that fails shows its error where the button was, with "Try again", and the frames above stay.

**Until there is search, there is no search box.** A box that does nothing is the first thing a visitor tries. The hero keeps the approved headline ("Search by words, by picture, or both."), and where the box stood a dashed panel says in words: "Search is being built. Soon you will type what you want, add a photo that looks like it, or ask a question and get an answer that cites its photos. Until then, every frame is in the collection below." Its one button, "Browse the collection", jumps to the grid. The three ways to search keep their place as dashed cards that are not links. The film strip is drawn as a picture (its frames are not links and are hidden from screen readers, since they repeat frames of the grid), with the line "Soon, drag any frame into a search box to find more photos that look like it." Dashed means "coming": the same mark for every part that waits for a later entry.

Nothing else is drawn that does nothing: no sign-in button, no menu, no "Evals", "Status", "About", "Attribution", "Content policy", "Privacy" or "Terms" link, no "Search with this photo", no "Report", no comment box. The header has one link, "Collection"; the footer has the dataset's credits and "Source on GitHub". Labels on the photo page are flat text, not chips that look clickable.

## States

| State                              | What the page shows                                                                                                                                                             | Picture                           |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| Loading the gallery                | 18 skeleton frames the size of the real ones, and "Loading frames 001–018"                                                                                                      | `state-loading-1440.png`          |
| An empty filter                    | "No frames carry this label yet.", and "Show every frame"                                                                                                                       | `state-empty-filter-1440.png`     |
| The first page fails               | "The collection could not be loaded.", why (offline, or the server), "Try again" and "Show every frame"                                                                         | `state-error-1440.png`            |
| A later page fails                 | "Frames 019–036 did not load. … The frames above stay." and "Try again" where the button was                                                                                    | `state-page-failed-1440.png`      |
| A cursor no longer points anywhere | The gallery starts again from the first page with the notice "The collection changed while you were looking, so it starts again from frame 001."                                | `state-cursor-restarted-1440.png` |
| A photo that is not there          | "No photo has this address." and "Go to the collection"                                                                                                                         | `state-photo-missing-1440.png`    |
| A picture that does not load       | The frame's data is asked for once more; a new address is used, a removed photo says "No longer in the collection", anything else "Picture not available", in the frame's place | `state-picture-failed-1440.png`   |
| Offline                            | A banner: "You are offline. What is on the page stays; new frames load when you are back online."                                                                               | `state-offline-390.png`           |
| Loading a photo                    | The back link and "Loading the photo", in a block as tall as the screen, so nothing jumps when it arrives                                                                       | —                                 |
| A photo that fails to load         | "This photo could not be loaded.", "Try again" and "Back to the collection"                                                                                                     | —                                 |

A picture's address carries the first 16 digits of its hash (`?v=`). The API answers an old `v` with the current picture and `public, no-cache`, not with 404, so a page open while a photo changed still shows a picture; a 404 means the photo or its object is gone, and the page then asks for the photo's data once.

## The photo page

- **The credit line** is the one the [data README](data/README.md#attribution-the-application-must-show) gives: “{title}” by {author}, licensed under CC BY 2.0. {Changes}. The title links to the photo's page at its source, the author to their profile, the licence to its deed. An empty title reads "Photo" (one seeded photo has none), and the page's heading then says "Untitled photo".
- **An author's or a title's odd characters stay in their place:** each sits in `<bdi>`, so a direction mark or override cannot reverse the rest of the line; a line or paragraph separator becomes a space; a combining mark at the start is shown on the dotted circle Unicode uses for a mark on its own, instead of joining the opening quote. Every text is rendered as text, never as HTML.
- **The captions and labels credit** (Localized Narratives, Open Images V7) sits under the caption block, and once more in the footer of every page.
- **The text alternative.** In the grid, each frame's `alt` is the caption's first sentence without the annotator's "In this image we can see" (`describe()` in `text.ts`), cut near 160 characters. On the photo page the caption is shown in full beside the picture, so the picture's `alt` is "The photo, described under Caption": a short alternative pointing at the long one nearby (WCAG technique G74), so a screen reader does not read the caption twice.
- **A photo taller than the screen** is drawn at most 80 percent of the screen's height, letterboxed in its full-width box, so its size is known before it loads.
- **Comments** say "No comments yet. Comments open once sign-in arrives." with the count 0, as [data-model.md](data-model.md#the-api) words it until entry 26. A removed comment would read "Removed by a moderator" with no body.

## Speed

Measured on local `workerd` with the real seed, first visit, cache off; [QA log](qa/entry-06-gallery.md#speed) for the method. Bytes received are counted twice: from the built Worker run by `wrangler dev`, which sends the script and styles gzipped as a host would, and from `vite preview`, which sends them uncompressed.

| Page, width         | Requests | From the built Worker | From `vite preview` | Pictures                       | Fonts            | Layout shift |
| ------------------- | -------- | --------------------- | ------------------- | ------------------------------ | ---------------- | ------------ |
| Gallery, 390 px     | 26       | 1,736,436             | 1,930,428           | 18 thumbnails, 1,483,731 bytes | 4, 168,740 bytes | 0            |
| Gallery, 1440 px    | 26       | 1,736,436             | 1,930,428           | 18 thumbnails, 1,483,731 bytes | 4, 168,740 bytes | 0.0011       |
| Photo page, 390 px  | 8        | 498,528               | 686,774             | 1 large picture, 287,923 bytes | 3, 128,325 bytes | 0            |
| Photo page, 1440 px | 8        | 498,521               | 686,774             | 1 large picture, 287,923 bytes | 3, 128,325 bytes | 0            |

From the built Worker, the rest of each row is the script (76,093 bytes gzipped, 245,436 from `vite preview`), the styles (4,768 and 22,010), the document (616) and one API answer (2,488 for a gallery page, 796 for a photo). The opening frames' thumbnails weigh 1,483,731 bytes against 1,322,894 for the eighteen the gallery opened with before. The one shift left, at 1440 pixels, has the film strip as its source, when its pictures arrive; [web.dev](https://web.dev/articles/cls) counts 0.1 or less as good.

- Every picture has its `width` and `height` before it loads, and the grid's frames have a fixed 4:3 box, so nothing jumps.
- The first six frames load at once (`loading="eager"`), the rest lazily; the photo page's picture has `fetchpriority="high"`.
- The film strip reuses six thumbnails of the first page, so it costs no request. Six other photos there would cost six more thumbnail requests, about 495 KB at the first page's average of 82 KB, more than a quarter of the whole first screen; the strip keeps frames 013 to 018, and numbers them so.
- The fonts come from our own address, bundled by Vite from `src/styles/fonts/`. `index.html` preloads the three every page uses (Be Vietnam Pro 400 and 600, IBM Plex Mono 400): without it the gallery at 390 pixels moved by 0.04 when the fonts swapped in, since the browser found them only after the script had drawn the page.
- `vite preview` sends the script and styles uncompressed; the built Worker gzips them (76 KB and 4.8 KB), as the table shows. Not measured on Cloudflare, since this entry has no account.
- On a phone, Chrome's own distance for lazy images loads all 18 thumbnails of the first page (about 1.5 MB); a smaller first page on narrow screens is the lever if that matters.

## Access

A skip link first; landmarks (`header`, `nav` "Main", `main`, `footer`, `nav` "Site"); one `h1` on every page, loading included; names for every control; visible focus from the tokens' focus ring; text at 200 percent and a screen of 320 pixels without sideways scrolling; reduced motion stops the skeleton's shimmer; both colour schemes from the tokens. One live region stands in the gallery from the first render and says each state once: "Loading frames 001–018.", "18 of 3,850 frames shown.", a filter's result ("Noodle: 18 of 800 frames shown."), a next page, a page that failed; the loading lines and notices themselves carry no role, so nothing is said twice. The keyboard path the QA log follows: skip link, chips, every frame, "Show frames", the footer; a frame, its photo page, back to the same frame.

## For whoever builds the next screen

- **A new route** is a case in `routeOf()` (`route.ts`), a view in `views.tsx` and a container in `App.tsx` that sets the title and focuses the `h1` when `arrived` is true. Keep links going through `open()`, so the history entry keeps its place.
- **Data** goes through `ask()`. For anything a visitor can change quickly, keep a guard like the gallery store's `generation`: an `AbortController` alone does not stop an answer that already arrived (React's own advice, linked in the QA log).
- **Drawing**: views take props only, so `renderToStaticMarkup` tests them in Node without a browser; `views.test.tsx` shows how. Take every colour, size and space from `tokens.css`; take patterns from `app.css`, which came from `docs/design/mockups/mockups.css`.
- **Entry 7** runs the browser checks on every pull request (the CI job `browser`, [qa/browser](../qa/browser/checks.ts)). A new page or state gets its checks there, at 390 and 1440 pixels, and a reference picture if its look matters ([how](qa/entry-07-browser.md#pictures)).
- **Entry 11** puts a real search box where the dashed panel is, and removes "Soon" from the strip's line and the three ways once each works.
- **Entries 25 and 26** add the sign-in and the comment box the mock-up draws, and replace the comments' sentence.

## Where the pages differ from the mock-ups

| Mock-up                                                                                               | Page                                                                         | Why                                                                  |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| A search box with "Add a photo" and "Search"                                                          | A dashed panel that says search is being built, with "Browse the collection" | No search until entry 11; a box must not take words and drop them    |
| Three ways to search as links                                                                         | Dashed cards, not links                                                      | Same                                                                 |
| "Drag any frame into the search box"                                                                  | "Soon, drag any frame into a search box …"; the strip is a picture           | Same                                                                 |
| "4,000 photos", "4,000 frames"                                                                        | The API's count: 3,850                                                       | 150 photos are held out as image queries                             |
| Nav: Collection, Evals, Status, About; Sign in; a menu button                                         | Collection only                                                              | The other pages do not exist yet                                     |
| Footer links: Attribution, Evals, Status, Content policy, Privacy, Terms                              | Source on GitHub                                                             | Same                                                                 |
| Chips as buttons with `aria-pressed`                                                                  | Chips as links with `aria-current`                                           | A filter is an address: shareable, and the back button returns to it |
| Frames 013–018 shown on wide screens only                                                             | All 18 frames of a page at every width                                       | The API's page is 18 frames                                          |
| The three ways scroll sideways on a phone                                                             | They stack                                                                   | A sideways scroller of plain text cannot be reached by keyboard      |
| Photo page: breadcrumb to a search, "Frame 01 of 12"                                                  | "Back to the collection"                                                     | No search yet                                                        |
| Photo page: "Search with this photo", "Report", the similar rail, sign-in, comments, the report panel | Not drawn                                                                    | Entries 14, 16, 25, 26 and 28                                        |
| Photo page: labels as chips                                                                           | Flat labels                                                                  | They are not links                                                   |
| Each frame's short hand-written description                                                           | The caption's first sentence                                                 | The API has captions, not short descriptions                         |

## Limits

- The film strip repeats six frames of the first page (frames 013–018), to cost no request (see Speed); with a phone's narrow grid they are far below it.
- A frame's tag is the rarest class that names a tier, with Street food and Fast food only when a photo has no other ([data-model.md](data-model.md#tag)); 36 of the first 100 frames still read "Street food", because they carry no other such class. The mock-ups' hand-picked tags (Tanghulu, Jiaozi) are not classes of the theme.
- The API gives no short description for a picture; the caption's first sentence stands in, and some read awkwardly ("Some food items are pinned with sticks and…").
- There is no route for the hand-checked labelling page or for `/evals` and `/status`; they come with their entries.
- **No unit test renders `App.tsx`.** Its decisions are functions in `shell.ts` with their tests; that the containers call them (the focus, the scroll, `history.back()`) is checked by the browser checks in [`qa/browser/`](../qa/browser/checks.ts), in CI since entry 7.
- **A restore asks for its pages one at a time, with no cap:** fifty pages came back in 49 seconds at a load of 25 to 30 in the review. Entry 33's performance pass caps it or asks once with a larger `limit`.
- **One thumbnail size for every width and density**, and the six eager frames are not on a phone's first screen. Entry 33 adds `srcset`, `sizes` and an eager count by width.
- **The reference pictures hold layout, not colour, facts or a digit.** A picture fails when more than 1 percent of its pixels move by more than 40 in a channel, at half size. In the review of entry 7, the brand red turned blue, every chip count one higher, seven tags changed and another photographer's name all passed; a thumbnail missing from the first screen showed at 1440 pixels only. The checks hold counts, live-region sentences, credits and titles in words; colours are held by nothing but `axe`'s contrast rule. A later entry checks colours by token.
- **A reload within 200 milliseconds of the last scroll returns to the place before it.** `keepScroll` also writes the place on `pagehide` and when the page is hidden, but Chrome does not keep a history write made on `pagehide` during a reload (the review of entry 7 measured it), so only the write made once scrolling has stopped carries a reload.
- **A direction control in a title reaches `document.title` unisolated**, so the tab can show " · Contact Sheet" reversed; no seeded title holds one. Entry 27, where visitors write titles, isolates it.
