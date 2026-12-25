# Design brief

Plan entry 2. It sets the look that entry 6 builds the shell from, and that entries 11, 16 and 20 follow for results, the similar rail and answers.

## Who visits and what they feel in ten seconds

Most visitors hire engineers: a recruiter, a hiring manager, an engineer asked for an opinion. They give the link seconds. In those seconds they must see a finished product: real photos filling the screen, one search box that plainly takes words and pictures, nothing that looks like a template. The second visitor is curious about food and stays because the photos are good and the answers honest.

## The one idea: a contact sheet, and where it stops

A contact sheet is the print a photographer makes of a whole roll: small frames in rows, each with its number in the film's edge, and an editor's red grease pencil marking the frames worth using. Contact Sheet takes three things from it and no more:

- **Frames.** Every photo is a frame with square corners, the same shape in an even grid, and a numbered edge strip under it in a monospaced face. In results the number is the rank.
- **The red pencil.** Red is the editor's mark and nothing else: a hand-drawn ring around the frame an answer points to, the citation numbers, the word "both" on the home page. Buttons are ink, not red, so a red mark always means "look here".
- **One film strip.** The home page shows six frames on a dark strip with edge numbers, one ringed, next to the line "Drag any frame into the search box". It is the only literal piece of film, and it teaches search by picture.

It stops there: no sprocket holes, film grain, tape, handwriting fonts, darkroom textures or rotated prints. The interface is ink on warm paper so the photos carry the colour.

## Directions considered

**Night market.** Warm reds and yellows, neon-sign type, dense stall-like panels. It says "street food" at once, but it competes with the photos, looks like a food-delivery app, and the theme's public name is not final.

**Literal darkroom.** Dark by default, black film strips everywhere, orange edge print, sprocket holes. Striking for a minute, then a costume: it hurts reading of captions and comments and makes the light scheme an afterthought.

**Editor's proof sheet (chosen).** Quiet paper and ink, one red pencil, frames in an even grid, one film strip. It lets photos lead, explains itself through one familiar object, and works the same in light and dark: the dark scheme is the darkroom, with the red pencil turned into a safelight orange-red.

## Decisions

**Type.** Two families under the SIL Open Font Licence, committed with their licences in `src/styles/fonts/`, loaded from our own origin. **Be Vietnam Pro** (400, 500, 600) for all reading and interface text: a clear grotesque with full Vietnamese support, drawn by Vietnamese designers, so the Vietnamese interface of entry 32 needs no new face. **IBM Plex Mono** (400, 500) only for frame numbers, counts and small labels, the film edge print. Sizes run from 0.6875 rem (edge numbers, credit lines) to 2.25 rem, plus one fluid display size for the home headline; reading text is 1 rem at 1.55 line height.

**Colour.** Warm paper (`#f4f1ea`) and near-black ink, a muted ink for secondary text, one red (`#b8321c` as a mark, `#a82d18` as text) and one amber for weak matches. The dark scheme mirrors every role. All values are tokens in `src/styles/tokens.css`, which follows `prefers-color-scheme` and accepts `data-scheme="light"` or `"dark"` on the root to override it.

**Spacing and radius.** A 4-pixel base in rem steps (0.125 to 6 rem). Frames have a 2-pixel radius, almost square like a print; controls are softer (0.375 to 1 rem) so they read as things to press, not as photos. The grid keeps tight gutters between frames, as on a sheet, and generous space around sections.

**Motion.** Three durations, 80, 160 and 280 ms, plus 480 ms for a reveal, with one easing curve. Motion only confirms: a frame zooms 3 percent on hover, a skeleton shimmers while loading. All drop to zero under `prefers-reduced-motion`.

**Breakpoints.** Phone first; 40 rem (640 px) for tablets, 64 rem (1,024 px) for desktop, 90 rem (1,440 px) wide. The home grid goes from two columns to six, one strip of a 35 mm roll per row.

## Attribution as part of the design

Credit is written the way a magazine credits a photographer, under the photo, in the reading colour, with real links: "“Title” by Author, licensed under CC BY 2.0. Resized and re-encoded." It is the exact line in [the data README](../data/README.md#attribution-the-application-must-show). Beside the photo, a facts card repeats it in plain words: who took it, what the licence lets anyone do ("share and adapt it, as long as the photographer is credited"), where the original lives, and what we changed. An answer lists its cited frames with author and licence on desktop, and as numbered thumbnails on a phone. The caption and label credit sits under every caption block and answer, and the footer says once that every photo belongs to its author. The grid shows photos alone, as the README allows; each opens its credited page.

## States every screen needs

- **Loading:** skeleton frames in the grid's own shape and a mono status line; the answer streams in above skeleton lines.
- **Empty:** a filter with no frames says so and offers "All".
- **Error:** says what still works. When the daily allowance for answers is used up, search keeps working and the answer panel says when answers return (entry 24's budget guard).
- **No result:** names the query, says no title, caption or comment matched and no photo was close enough, and offers the collection.
- **Weak retrieval:** the answer is marked "Weak match" in amber, says the collection does not show this, and shows the nearest frames with what they matched.
- **Removed by moderation:** a removed comment keeps its place as "Removed by a moderator" with a dashed avatar; a removed photo's page keeps its frame number and says it was taken down, without the image or credit.

Every state keeps the visitor's words and photo in the search box.

## Rejected

A masonry grid (it hides the frame idea and makes ranks unreadable); match scores as decimals (they look precise and mean nothing to a visitor, so results show the match kind, the words that matched and the picture rank); "AI" sparkle icons and gradients; red primary buttons; fonts from a font host at run time (visitors' addresses would go to a third party); a third typeface for headings.

## Contrast

Measured with the WCAG 2.2 relative luminance formula on the hex values in `src/styles/tokens.css`, by a short Node script that reads both schemes. The translucent scrim is measured composited over white and over mid-grey, and the worse ratio is listed. Text needs 4.5:1, interface parts and marks 3:1.

| Foreground on background       | Used for                                  | Light   | Dark    |
| ------------------------------ | ----------------------------------------- | ------- | ------- |
| ink on page                    | body text, headings, focus ring           | 15.23:1 | 15.34:1 |
| ink on surface                 | cards, search field, answer               | 16.90:1 | 14.23:1 |
| ink on sunken                  | attached photo chip, notes band           | 13.55:1 | 12.69:1 |
| ink-muted on page              | secondary text, frame edge strip          | 6.27:1  | 7.48:1  |
| ink-muted on surface           | facts labels, answer footer               | 6.95:1  | 6.94:1  |
| ink-muted on sunken            | state labels in the notes band            | 5.57:1  | 6.19:1  |
| accent-ink on page             | red text and icons                        | 6.10:1  | 7.46:1  |
| accent-ink on surface          | red text in cards                         | 6.77:1  | 6.92:1  |
| accent-ink on accent-tint      | red text on a tinted mark                 | 5.55:1  | 6.12:1  |
| on-accent on accent            | citation numbers                          | 5.88:1  | 6.76:1  |
| on-accent on accent-strong     | citation number on hover                  | 7.63:1  | 8.26:1  |
| on-inverse on inverse          | primary button, "Both", selected filter   | 15.23:1 | 15.34:1 |
| ink on accent-tint             | matched words                             | 13.86:1 | 12.59:1 |
| ink on caution-tint            | "Weak match" label                        | 14.40:1 | 11.53:1 |
| caution on caution-tint        | weak-match icon and text                  | 4.97:1  | 6.90:1  |
| caution on page                | weak-match text                           | 5.25:1  | 9.18:1  |
| on-scrim on scrim over a photo | text over photos                          | 5.11:1  | 7.14:1  |
| on-film on film                | edge numbers on the film strip            | 13.83:1 | 16.01:1 |
| line-strong on page (3:1)      | search field, chip and button borders     | 3.28:1  | 4.11:1  |
| line-strong on surface (3:1)   | borders inside cards                      | 3.64:1  | 3.81:1  |
| accent on page (3:1)           | pencil rings, active navigation underline | 5.30:1  | 6.66:1  |
| accent on surface (3:1)        | pencil rings in cards                     | 5.88:1  | 6.17:1  |
| mark-on-film on film (3:1)     | the ring on the film strip                | 6.11:1  | 7.08:1  |

The skeleton fill (1.21:1 light, 1.29:1 dark) and hairline dividers are decorative: loading is announced by the status line, and no divider is the only sign of a control.
