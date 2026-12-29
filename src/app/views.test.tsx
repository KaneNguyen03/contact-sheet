import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Frame, Photo } from "./api";
import type { GalleryState } from "./gallery";
import { GalleryView, NotFoundView, PhotoView, Shell } from "./views";

const open = () => undefined;
const nothing = () => undefined;

const frame = (index: number): Frame => ({
  id: index.toString(16).padStart(16, "0"),
  title: `Stall ${index}`,
  tag: "Street food",
  caption: `In this image we can see stall number ${index} at night. There are lights.`,
  thumb: {
    src: `/api/photos/${index.toString(16).padStart(16, "0")}/thumb.jpg?v=0123456789abcdef`,
    width: 640,
    height: 480,
  },
});

const filters = [
  { slug: "all", name: "All", count: 3850 },
  { slug: "skewer", name: "Skewer", count: 1 },
  { slug: "market", name: "Market", count: 87 },
];

const ready = (
  photos: readonly Frame[],
  next: string | null,
  filter = "all",
): GalleryState => ({
  filter,
  filters,
  photos,
  next,
  pages: 1,
  status: "ready",
  failure: null,
  more: "idle",
  moreFailure: null,
  restarted: false,
  broken: {},
});

const frames = Array.from({ length: 18 }, (_, index) => frame(index));

const gallery = (state: GalleryState) =>
  renderToStaticMarkup(
    <GalleryView
      state={state}
      open={open}
      onSearch={nothing}
      onMore={nothing}
      onRetry={nothing}
      onBroken={nothing}
    />,
  );

const photo = (
  fields: Partial<Photo["attribution"]> = {},
  more: Partial<Photo> = {},
): Photo => ({
  id: "e0e5c230fce75698",
  title: "Kabobs on the barby....",
  caption: "In this image we can see some food items are pinned with sticks.",
  tag: "Street food",
  labels: ["Skewer", "Kebab"],
  pictures: {
    thumb: {
      src: "/api/photos/e0e5c230fce75698/thumb.jpg?v=e8583bf64a6f6a6a",
      width: 640,
      height: 640,
    },
    large: {
      src: "/api/photos/e0e5c230fce75698/large.jpg?v=d59a05063ca33a86",
      width: 1024,
      height: 1024,
    },
  },
  attribution: {
    title: "Kabobs on the barby....",
    landingUrl: "https://www.flickr.com/photos/swisschef/9210196915",
    author: "Glenn Dettwiler",
    authorProfileUrl: "https://www.flickr.com/people/swisschef/",
    licenseName: "CC BY 2.0",
    licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
    changes: "Resized and re-encoded",
    via: "Open Images V7",
    ...fields,
  },
  comments: [],
  commentsOpen: false,
  ...more,
});

const photoPage = (value: Photo, broken = false) =>
  renderToStaticMarkup(
    <PhotoView photo={value} broken={broken} open={open} onBroken={nothing} />,
  );

const count = (html: string, pattern: RegExp) =>
  (html.match(pattern) ?? []).length;

describe("the gallery's markup", () => {
  it("has one h1, the count from the API, a box for words, and no way that does not work yet drawn as one that does", () => {
    const html = gallery(ready(frames, "c1"));
    expect(count(html, /<h1\b/g)).toBe(1);
    expect(html).toContain('<span class="total">3,850</span> photos of');
    expect(
      gallery({ ...ready([], null), status: "loading", filters: [] }),
    ).toContain(
      '<span class="total total-pending" aria-hidden="true">0,000</span> photos of',
    );
    expect(html).not.toContain("4,000");
    expect(count(html, /<form /g)).toBe(1);
    expect(count(html, /<input /g)).toBe(1);
    expect(html).toMatch(
      /<form class="composer" role="search" action="\/search" method="get">/u,
    );
    expect(html).toMatch(
      /<input type="search" maxLength="200"[^>]* name="q"/iu,
    );
    expect(html).not.toMatch(/type="file"|Add a photo/u);
    expect(html).toContain(
      '<a class="way" href="/search?q=noodle+soup+at+a+stall">',
    );
    expect(count(html, /<span class="way way-coming">/g)).toBe(2);
  });

  it("gives every frame its size before it loads, loads the first row at once and the rest lazily", () => {
    const html = gallery(ready(frames, "c1"));
    const sheet = html.slice(html.indexOf('aria-label="Frames"'));
    const images = sheet.match(/<img [^>]*>/gu) ?? [];
    expect(images).toHaveLength(18);
    expect(
      images.every(
        (img) => /width="640"/u.test(img) && /height="480"/u.test(img),
      ),
    ).toBe(true);
    expect(
      images.slice(0, 6).every((img) => img.includes('loading="eager"')),
    ).toBe(true);
    expect(images.slice(6).every((img) => img.includes('loading="lazy"'))).toBe(
      true,
    );
    expect(images[0]).toContain('alt="Stall number 0 at night."');
  });

  it("numbers frames, marks the chosen filter, and offers the next page by a button", () => {
    const html = gallery(ready(frames, "c1"));
    expect(html).toContain(
      '<span class="frame-number" aria-hidden="true">001</span>',
    );
    expect(html).toMatch(/href="\/" aria-current="page">All /u);
    expect(html).toContain('href="/?filter=skewer"');
    expect(html).toContain(">Show frames 019–036</button>");
  });

  it("shows the end of the list instead of a button on the last page, and a filter of one photo", () => {
    expect(gallery(ready(frames.slice(0, 4), null))).toContain(
      "All 4 frames are shown.",
    );
    const one = gallery(ready([frame(1)], null, "skewer"));
    expect(one).toContain("The one frame is shown.");
    expect(one).not.toContain("Show frames");
    expect(one).toContain(">1 frame · Skewer</p>");
  });

  it("draws the film strip as a picture, not as six more links", () => {
    const html = gallery(ready(frames, "c1"));
    const strip = html.slice(
      html.indexOf('class="hero-strip"'),
      html.indexOf("</figure>"),
    );
    expect(strip).toContain('<ul class="strip" aria-hidden="true">');
    expect(strip).not.toContain("<a ");
    expect(strip.match(/alt=""/gu)).toHaveLength(6);
    expect(strip).toContain("Soon, drag any frame into a search box");
  });

  it("links only to pages that exist", () => {
    const html = renderToStaticMarkup(
      <Shell page="gallery" online open={open}>
        <GalleryView
          state={ready(frames, "c1")}
          open={open}
          onSearch={nothing}
          onMore={nothing}
          onRetry={nothing}
          onBroken={nothing}
        />
      </Shell>,
    );
    const links = [...html.matchAll(/<a [^>]*href="([^"]+)"/gu)].map(
      (match) => match[1] ?? "",
    );
    const inside = links.filter((href) => !href.startsWith("https://"));
    expect(
      inside.filter(
        (href) =>
          !/^(\/|\/\?filter=[a-z-]+|\/search\?q=[a-z+]+|\/photo\/[0-9a-f]{16}|#main|#collection|#i-[a-z-]+)$/u.test(
            href,
          ),
      ),
    ).toEqual([]);
    expect(html).not.toMatch(/Sign in|Evals|Status|Report/u);
  });

  it("says each state in words: loading, empty, failed, a page that failed, a restart", () => {
    const loading = gallery({ ...ready([], null), status: "loading" });
    expect(loading).toContain("Loading frames 001–018");
    expect(gallery(ready([], null))).toContain(
      "No frames carry this label yet.",
    );
    const failed = gallery({
      ...ready([], null),
      status: "failed",
      failure: "offline",
    });
    expect(failed).toContain("The collection could not be loaded.");
    expect(failed).toContain("You seem to be offline.");
    expect(failed).toContain(">Try again</button>");
    const later = gallery({
      ...ready(frames, "c1"),
      more: "failed",
      moreFailure: "server",
    });
    expect(later).toContain("Frames 019–036 did not load.");
    expect(count(later, /<img /g)).toBe(24);
    expect(gallery({ ...ready(frames, "c1"), restarted: true })).toContain(
      "The collection changed while you were looking, so it starts again from frame 001.",
    );
    const broken = gallery({
      ...ready(frames, "c1"),
      broken: {
        [frames[2]?.id ?? ""]: "gone",
        [frames[3]?.id ?? ""]: "failed",
      },
    });
    expect(broken).toContain("No longer in the collection");
    expect(broken).toContain("Picture not available");
  });
});

describe("the gallery's words for each state", () => {
  const live = (html: string) =>
    /<p class="visually-hidden" role="status" aria-atomic="true">([^<]*)<\/p>/u.exec(
      html,
    )?.[1];

  it("stands one live region in the page in every state, and says each page and each filter's result once", () => {
    expect(live(gallery({ ...ready([], null), status: "loading" }))).toBe(
      "Loading frames 001–018.",
    );
    expect(live(gallery(ready(frames, "c1")))).toBe(
      "18 of 3,850 frames shown.",
    );
    expect(live(gallery(ready([frame(1)], null, "skewer")))).toBe(
      "Skewer: 1 of 1 frames shown.",
    );
    expect(live(gallery({ ...ready(frames, "c1"), more: "loading" }))).toBe(
      "Loading frames 019–036.",
    );
    expect(
      live(
        gallery({
          ...ready(frames, "c1"),
          more: "failed",
          moreFailure: "offline",
        }),
      ),
    ).toBe("Frames 019–036 did not load. You seem to be offline.");
    expect(
      live(
        gallery({ ...ready([], null), status: "failed", failure: "server" }),
      ),
    ).toBe(
      "The collection could not be loaded. The gallery had a problem on its side.",
    );
    expect(live(gallery(ready([], null)))).toBe(
      "No frames carry this label yet.",
    );
    const all = gallery(ready(frames, "c1"));
    expect(count(all, /role="status"/g)).toBe(1);
    expect(count(all, /role="alert"/g)).toBe(0);
  });

  it("caps the next page's range at the filter's count, hides skeletons from screen readers, and numbers the strip as the grid does", () => {
    const market = Array.from({ length: 72 }, (_, index) => frame(index));
    expect(gallery(ready(market, "c4", "market"))).toContain(
      "Show frames 073–087",
    );
    const loading = gallery({ ...ready(frames, "c1"), more: "loading" });
    expect(loading).toContain(
      '<ul class="sheet sheet-home" aria-hidden="true">',
    );
    const strip = gallery(ready(frames, "c1"));
    expect(strip).toContain('<span class="frame-number">013</span>');
    expect(strip).toContain('<span class="frame-tag">▸13A</span>');
    expect(strip).not.toContain(">21<");
    expect(strip).toContain("with labels people checked.");
  });
});

describe("the photo page's markup", () => {
  it("gives the credit line the licence asks for, with real links, and one h1", () => {
    const html = photoPage(photo());
    expect(count(html, /<h1\b/g)).toBe(1);
    expect(html).toContain(
      '“<a href="https://www.flickr.com/photos/swisschef/9210196915"><bdi>Kabobs on the barby....</bdi></a>” by <a href="https://www.flickr.com/people/swisschef/"><bdi>Glenn Dettwiler</bdi></a>, licensed under <a class="nowrap" href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>. Resized and re-encoded.',
    );
    expect(html).toContain(
      'Captions: <a href="https://google.github.io/localized-narratives/">Localized Narratives</a>',
    );
    expect(html).toContain(
      "No comments yet. Comments open once sign-in arrives.",
    );
    expect(html).toContain('width="1024" height="1024"');
    expect(html).toContain('alt="The photo, described under Caption"');
    expect(html).not.toMatch(/Sign in with|Report|Search with this photo/u);
  });

  it("writes Photo for an empty title, the whole of a long one, and an author's markup as text", () => {
    const untitled = photoPage(photo({ title: "" }, { title: "" }));
    expect(untitled).toContain(
      '<a href="https://www.flickr.com/photos/swisschef/9210196915">Photo</a> by',
    );
    expect(untitled).toContain("<bdi>Untitled photo</bdi>");
    const title = `${"Taipei night market ".repeat(13)}eats`.slice(0, 255);
    const long = photoPage(photo({ title }, { title }));
    expect(count(long, new RegExp(title.replace(/\./gu, "\\."), "gu"))).toBe(2);
    const marked = photoPage(photo({ author: ">littleyiye<" }));
    expect(marked).toContain("<bdi>&gt;littleyiye&lt;</bdi>");
    const separated = photoPage(
      photo({ author: "Ann\u2028Lee", title: "\u0301Pho" }),
    );
    expect(separated).toContain("<bdi>Ann Lee</bdi>");
    expect(separated).toContain("<bdi>\u25cc\u0301Pho</bdi>");
  });

  it("keeps the picture's place when it does not load", () => {
    const html = photoPage(photo(), true);
    expect(html).toContain("This picture is not available.");
    expect(html).toContain("aspect-ratio:1024 / 1024");
    expect(html).not.toContain("<img");
  });

  it("shows a removed comment without its body", () => {
    const html = photoPage(
      photo(
        {},
        {
          comments: [
            {
              id: 1,
              createdAt: "2026-12-27T10:00:00Z",
              removed: false,
              body: "Shown",
            },
            {
              id: 2,
              createdAt: "2026-12-27T10:05:00Z",
              removed: true,
              body: "Words a moderator took down",
            },
          ],
        },
      ),
    );
    expect(html).toContain("Removed by a moderator");
    expect(html).toContain("This comment was taken down after a report.");
    expect(html).not.toContain("Words a moderator took down");
    expect(html).toContain(">Shown</p>");
  });
});

describe("the shell", () => {
  it("has a skip link first, landmarks, and says when the visitor is offline", () => {
    const html = renderToStaticMarkup(
      <Shell page="missing" online={false} open={open}>
        <NotFoundView photo={false} open={open} />
      </Shell>,
    );
    expect(
      html.startsWith('<a class="skip-link" href="#main">Skip to content</a>'),
    ).toBe(true);
    expect(html).toContain('<header class="topbar">');
    expect(html).toContain('<nav class="nav" aria-label="Main">');
    expect(html).toContain('<main id="main" tabindex="-1">');
    expect(html).toContain('<footer class="site-footer">');
    expect(html).toContain('<p class="offline-banner" role="status">');
    expect(html).toContain("You are offline. What is on the page stays.</p>");
    expect(html).toContain("Nothing is at this address.");
    expect(count(html, /<h1\b/g)).toBe(1);
  });
});
