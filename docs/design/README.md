# Design

Plan entry 2: the design brief, the design tokens and three screen mock-ups built with real photos from the collection. Entry 6 built the application shell, the gallery and the photo page from them; [screenshots/app/](screenshots/app/README.md) shows the built pages and [front-end.md](../front-end.md) where they differ from the mock-ups.

| File                                                   | What it holds                                                                                                                                                      |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [brief.md](brief.md)                                   | Who visits, the one visual idea and where it stops, the directions considered, type, colour, spacing and motion, attribution, states, rejections, lowest contrast. |
| [contrast.md](contrast.md)                             | Every colour pair the tokens define, measured in both schemes, and the method.                                                                                     |
| [`src/styles/tokens.css`](../../src/styles/tokens.css) | The tokens the application imports as it is: colour for the light and dark schemes, type scale, spacing, radius, shadow, motion, breakpoints and the font faces.   |
| [`src/styles/fonts/`](../../src/styles/fonts)          | Be Vietnam Pro and IBM Plex Mono as WOFF2, each with its SIL Open Font Licence text.                                                                               |
| [mockups/](mockups)                                    | `home.html`, `search.html`, `photo.html` and `mockups.css`, plain HTML and CSS that take every colour, size, space and radius from the tokens.                     |
| [mockups/CREDITS.md](mockups/CREDITS.md)               | Author, title, licence and source of each of the 29 photos the mock-ups use.                                                                                       |

## Screenshots

Phone screenshots are 390 CSS pixels wide at twice the pixel density; desktop ones are 1,440 pixels wide. Each shows the whole page and is stored as a palette PNG.

### 1. Home, phone, light

![Home page at 390 pixels, light scheme](screenshots/01-home-390-light.png)

Look at whether the first screen already shows photos, and whether the film strip makes search by picture obvious.

### 2. Home, desktop, light

![Home page at 1,440 pixels, light scheme](screenshots/02-home-1440-light.png)

Look at the red ring around "both", the strip that teaches dragging a frame into the search, and the six-across grid with numbered edge strips.

### 3. Home, desktop, dark

![Home page at 1,440 pixels, dark scheme](screenshots/03-home-1440-dark.png)

Look at the darkroom scheme: the same roles on near-black, the red pencil turned safelight, and photos that stay the brightest thing on the page.

### 4. Search results, phone, light

![Search results at 390 pixels, light scheme](screenshots/04-search-390-light.png)

Look at the answer above the grid with its cited frames as numbered thumbnails, and at the label under every frame that says how it matched.

### 5. Search results, desktop, light

![Search results at 1,440 pixels, light scheme](screenshots/05-search-1440-light.png)

Look at the answer beside the grid, frame 01 ringed as citation 1 is pointed at, "market8" shown honestly as a picture match only, and the band of other states below.

### 6. Photo page, phone, light

![Photo page at 390 pixels, light scheme](screenshots/06-photo-390-light.png)

Look at the credit line directly under the photo, the plain-language licence card, and the similar rail that scrolls sideways.

### 7. Photo page, desktop, light

![Photo page at 1,440 pixels, light scheme](screenshots/07-photo-1440-light.png)

Look at the photo large beside its title, credit, caption with its source line and labels, then the rail, the comments with one removed by a moderator, the sign-in prompt and the report panel.

## The theme's name

The public name of the theme is not final. Each mock-up writes it once, in the element with the class `theme-name`: on the home page in the line under the headline, on search results in the line under the results title, and on the photo page in the line above the photo title. One edit in each file changes it.

## Opening the mock-ups

The mock-ups load `../../../src/styles/tokens.css`, which loads the fonts from `src/styles/fonts/`. Opened straight from the file system, Firefox refuses fonts from another folder and shows fallback faces; Chromium loaded them. To see them in any browser, serve the repository root with `python3 -m http.server --bind 127.0.0.1`, which listens only on this computer, and open `docs/design/mockups/home.html` through it.
