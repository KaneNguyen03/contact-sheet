# Design brief

Plan entry 2: the look that entries 6, 11, 16 and 20 build from.

## Who visits and the first ten seconds

Mostly people who hire engineers; they give it seconds. They must see a finished product: real photos filling the screen and one search box that plainly takes words and pictures.

## The one idea: a contact sheet, and where it stops

A contact sheet prints a whole roll as small numbered frames, marked by an editor's red grease pencil. We take three things from it:

- **Frames:** square-cornered photos in an even grid, each with a numbered edge strip in a monospaced face.
- **The red pencil:** red marks and nothing else (the ring around a cited frame, citation numbers, the word "both"). Buttons are ink, so red always means "look here".
- **One film strip** on the home page, one frame ringed, beside "Drag any frame into the search box": the only literal film, and it teaches search by picture.

No sprocket holes, grain or handwriting fonts. Ink on warm paper, so the photos carry the colour.

## Directions considered

**Night market:** warm reds, neon-sign type. It fights the photos, looks like a delivery app, and the theme's name is not final.

**Literal darkroom:** black film everywhere. Striking, then a costume that hurts reading.

**Editor's proof sheet (chosen):** paper and ink, one red pencil, an even grid, one film strip. Photos lead, one familiar object explains the product, and dark mode is the darkroom.

## Decisions

**Type.** Two families under the SIL Open Font Licence, committed in `src/styles/fonts/` and served from our own origin. Be Vietnam Pro (400 to 600) for all text: a clear grotesque drawn by Vietnamese designers, ready for the Vietnamese interface of entry 32. IBM Plex Mono (400, 500) only for frame numbers, counts and small labels. Sizes run from 0.6875 to 2.25 rem plus one fluid headline; reading text is 1 rem at 1.55 line height.

**Colour.** Warm paper, near-black ink, a muted ink, one red and one amber for weak matches; the dark scheme mirrors every role. The tokens follow `prefers-color-scheme`; `data-scheme` on the root overrides it.

**Spacing, radius and breakpoints.** A 4-pixel base in rem steps, tight between frames. Frames have a 2-pixel radius, like prints; controls are softer (0.375 to 1 rem) so they read as things to press. Phone first, then 40, 64 and 90 rem; the home grid grows from two columns to six, one 35 mm strip per row.

**Motion.** 80, 160, 280 and 480 ms, with two easing curves: one for entering and moving, one for leaving. Motion only confirms (a 3 percent zoom on hover, a loading shimmer) and stops under `prefers-reduced-motion`.

## Attribution as part of the design

The credit sits under the photo like a magazine credit, with real links: the exact line from [the data README](../data/README.md#attribution-the-application-must-show). A facts card says who took the photo, what the licence allows and what was changed. Answers list cited frames with author and licence; the caption credit sits under every caption block and quoting answer. Every collection photo shown without its credit links to its credited page.

## States every screen needs

- **Loading:** skeleton frames and a status line; the answer streams in.
- **Empty:** a filter with no frames says so and offers "All".
- **Error:** says what still works; with answers paused, search goes on.
- **No result:** names the query; nothing matched by words or looked close.
- **Weak retrieval:** marked "Weak match"; says what the nearest frames matched.
- **Removed by moderation:** the item keeps its place and says a moderator removed it.

Every state keeps the visitor's words and photo.

## Rejected

A masonry grid (it hides the frames); scores and ranks as numbers (meaningless to visitors); "AI" sparkles; red buttons; fonts from a font host (it would see visitors' addresses); a third typeface.

## Contrast

Both schemes pass: text at least 4.5:1, borders, marks and focus at least 3:1. Lowest text ratio: 5.11:1 light, 6.12:1 dark. Lowest non-text: 3.28:1 light, 3.73:1 dark. Matched words are semibold in full ink, not only highlighted. Every pair and the method: [contrast.md](contrast.md).
