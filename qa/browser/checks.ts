import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import sharp from "sharp";
import {
  base,
  evaluate,
  keep,
  launch,
  out,
  press,
  screenshot,
  sleep,
  until,
  waitFor,
  type Browser,
  type Send,
} from "./cdp.ts";

interface Filter {
  readonly slug: string;
  readonly name: string;
  readonly count: number;
}

interface Frame {
  readonly id: string;
  readonly thumb: { readonly width: number; readonly height: number };
}

interface GalleryPage {
  readonly filters: readonly Filter[];
  readonly photos: readonly Frame[];
  readonly next: string | null;
}

interface Found {
  readonly words: readonly string[];
  readonly total: number;
  readonly photos: readonly Frame[];
  readonly next: string | null;
}

interface Photo {
  readonly attribution: {
    readonly landingUrl: string;
    readonly authorProfileUrl: string;
    readonly licenseUrl: string;
  };
}

type Check = (name: string, ok: boolean, detail?: string) => Promise<void>;

interface Session extends Browser {
  readonly check: Check;
  readonly provokes: (check: string, trouble: RegExp) => void;
}

const results: boolean[] = [];
const frames = "document.querySelectorAll('.sheet [id^=frame-]').length";
const live = "document.querySelector('.collection [role=status]')?.textContent";
const count = (value: number) => value.toLocaleString("en-US");
const pictures = join(import.meta.dirname, "pictures");

const api = async <Body>(path: string) =>
  (await (await fetch(base + path)).json()) as Body;

const browserSeed = { photos: 27, firstPage: 18 } as const;

const first = await api<GalleryPage>("/api/photos");
const total = first.filters.find((filter) => filter.slug === "all")?.count ?? 0;
const second = first.next
  ? await api<GalleryPage>(`/api/photos?cursor=${first.next}`)
  : undefined;
const shown = browserSeed.firstPage;
const two = browserSeed.photos;
const [filterA, filterB] = first.filters.filter(
  (filter) => filter.slug !== "all" && filter.count > 0,
);
const emptyFilter = first.filters.find((filter) => filter.count === 0) ?? {
  slug: "",
  name: "",
  count: -1,
};
const square = first.photos[0]?.id ?? "";
const tall =
  first.photos.find((frame) => frame.thumb.height > frame.thumb.width)?.id ??
  square;
if (
  total !== browserSeed.photos ||
  first.photos.length !== browserSeed.firstPage ||
  !first.next ||
  second?.photos.length !== browserSeed.photos - browserSeed.firstPage ||
  second.next !== null ||
  !filterA ||
  !filterB ||
  emptyFilter.count !== 0 ||
  !square
) {
  throw new Error(
    `The served gallery is not the browser seed: it needs ${browserSeed.photos} photos in two pages of ${browserSeed.firstPage} and ${browserSeed.photos - browserSeed.firstPage}, two filters with photos and one without. It has ${total} photos, ${first.photos.length} on the first page, ${first.next ? `${second?.photos.length ?? 0} on the second` : "no second page"}.`,
  );
}

const searched = (words: string, cursor = "") =>
  api<Found>(
    `/api/search?${new URLSearchParams({ q: words, ...(cursor ? { cursor } : {}) })}`,
  );
const wide = "food in the background";
const narrow = "kabobs";
const lost = "snowboard";
const wideFound = await searched(wide);
const narrowFound = await searched(narrow);
if (
  !wideFound.next ||
  narrowFound.total < 2 ||
  narrowFound.next ||
  (await searched(lost)).total !== 0
) {
  throw new Error(
    `The browser seed must give "${wide}" two pages, "${narrow}" two or more photos on one page and "${lost}" none; it gives ${wideFound.total}, ${narrowFound.total} and ${(await searched(lost)).total}.`,
  );
}

async function session(
  group: string,
  planned: number,
  run: (s: Session) => Promise<void>,
) {
  const browser = await launch();
  let failures = 0;
  let ran = 0;
  const provoked: { check: string; trouble: RegExp }[] = [];
  const report: Check = async (name, ok, detail = "") => {
    results.push(ok);
    console.log(
      `${ok ? "PASS" : "FAIL"} ${group}: ${name}${detail ? ` :: ${detail}` : ""}`,
    );
    if (ok) return;
    failures += 1;
    const picture = await screenshot(browser.page).catch(() => undefined);
    if (picture) keep(`logs/${group}/${failures}-failure.png`, picture);
  };
  const check: Check = (name, ok, detail) => {
    ran += 1;
    return report(name, ok, detail);
  };
  const provokes = (name: string, trouble: RegExp) => {
    provoked.push({ check: name, trouble });
  };
  try {
    await run({ ...browser, check, provokes });
  } catch (error) {
    await report("ran to its end", false, String(error).slice(0, 400));
  } finally {
    await report(
      `ran all ${planned} of its checks`,
      ran === planned,
      `${ran} ran`,
    );
    const unnamed: string[] = [];
    for (const line of browser.heard.troubles) {
      const named = provoked.find((each) => each.trouble.test(line));
      if (named)
        console.log(
          `READ ${group}: "${named.check}" provoked ${line.slice(0, 200)}`,
        );
      else unnamed.push(line);
    }
    await report(
      "no console error, exception, failed request or request to another origin that no check provoked",
      unnamed.length === 0,
      unnamed
        .slice(0, 4)
        .map((line) => line.slice(0, 200))
        .join(" | "),
    );
    if (failures) {
      keep(`logs/${group}/console.txt`, browser.heard.console.join("\n"));
      keep(`logs/${group}/requests.txt`, browser.heard.requests.join("\n"));
    }
    await browser.close();
  }
}

const size = (page: Send, width: number, height = width < 600 ? 844 : 900) =>
  page("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });

const scheme = (page: Send, value: "light" | "dark") =>
  page("Emulation.setEmulatedMedia", {
    features: [
      { name: "prefers-color-scheme", value },
      { name: "prefers-reduced-motion", value: "reduce" },
    ],
  });

const open = async (page: Send, path: string) => {
  await page("Page.navigate", { url: base + path });
  await waitFor(page, "document.readyState === 'complete'");
};

const settled = (page: Send) =>
  waitFor(
    page,
    "document.fonts.status === 'loaded' && Promise.all([...document.images].filter((i) => { const r = i.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 && r.width > 0; }).map((i) => i.decode().then(() => i.complete && i.naturalWidth > 0, () => false))).then((decoded) => decoded.every(Boolean) && new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))))",
  );

const active = (page: Send) =>
  evaluate<string>(
    page,
    "(() => { const a = document.activeElement; return a ? (a.id || a.className || a.tagName) + ' | ' + (a.textContent || '').trim().slice(0, 40) : 'none'; })()",
  );

const tabUntil = async (
  page: Send,
  text: string,
  most: number,
  modifiers = 0,
) => {
  let steps = 0;
  while (steps < most && !(await active(page)).includes(text)) {
    await press(page, "Tab", modifiers);
    steps += 1;
  }
  return steps;
};

const ids = (page: Send) =>
  evaluate<string[]>(
    page,
    "[...document.querySelectorAll('.sheet [id^=frame-]')].map((frame) => frame.id.slice(6))",
  );

const firstIds = async (filter: string) =>
  (await api<GalleryPage>(`/api/photos?filter=${filter}`)).photos.map(
    (frame) => frame.id,
  );

const chip = (filter: Filter) =>
  `[...document.querySelectorAll('.filters a')].find((a) => a.textContent.startsWith(${JSON.stringify(filter.name)}))`;

const box = "document.querySelector('.composer input')";
const resultsSay = (page: Send) =>
  evaluate<string>(
    page,
    "document.querySelector('.results [role=status]')?.textContent",
  );
const type = async (page: Send, words: string) => {
  await evaluate(page, `(${box}.focus(), ${box}.select())`);
  await page("Input.insertText", { text: words });
};
const foundIds = (page: Send) =>
  evaluate<string[]>(
    page,
    "[...document.querySelectorAll('.results .sheet [id^=frame-]')].map((frame) => frame.id.slice(6))",
  );
const address = (words: string) =>
  `/search?${new URLSearchParams({ q: words })}`;
const showsResults = (words: string, count: number) =>
  `location.pathname + location.search === ${JSON.stringify(address(words))} && document.querySelectorAll('.results .sheet [id^=frame-]').length === ${count}`;

const scrollY = (page: Send) => evaluate<number>(page, "Math.round(scrollY)");

const scrollToFrame = (page: Send, index: number) =>
  evaluate(
    page,
    `document.querySelectorAll('.sheet [id^=frame-]')[${index}].scrollIntoView({ block: 'center' })`,
  );

async function slowPictures({ page, on }: Browser) {
  await page("Fetch.enable", {
    patterns: [
      { urlPattern: "*thumb.jpg*", requestStage: "Request" },
      { urlPattern: "*large.jpg*", requestStage: "Request" },
    ],
  });
  on((event) => {
    if (event.method !== "Fetch.requestPaused") return;
    setTimeout(() => {
      void page("Fetch.continueRequest", {
        requestId: event.params.requestId,
      }).catch(() => undefined);
    }, 600);
  });
}

async function mouse(session: Session, width: number) {
  const { page, check } = session;
  await slowPictures(session);
  await size(page, width);
  await scheme(page, "light");
  await open(page, "/");
  await waitFor(page, `${frames} === ${shown}`);
  await settled(page);
  await check(
    "the gallery's title",
    (await evaluate(page, "document.title")) === "Contact Sheet",
  );
  await check(
    "one h1",
    (await evaluate<number>(page, "document.querySelectorAll('h1').length")) ===
      1,
  );
  await check(
    "every picture on the first screen loads",
    await evaluate<boolean>(
      page,
      "[...document.images].filter((i) => { const r = i.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && i.closest('[aria-hidden=true]') === null; }).every((i) => i.complete && i.naturalWidth > 0)",
    ),
  );
  const shift = await evaluate<number>(page, "window.__shift");
  await check(
    "the first screen does not jump",
    shift < 0.05,
    `layout shift ${shift.toFixed(4)}`,
  );
  await check(
    "the live region says what is shown",
    (await evaluate(page, live)) ===
      `${shown} of ${count(total)} frames shown.`,
  );
  await evaluate(page, "document.querySelector('.more button').click()");
  await waitFor(page, `${frames} === ${two}`);
  const listed = await ids(page);
  await check(
    "the next page adds new frames, none twice",
    new Set(listed).size === two,
  );
  await check(
    "the live region says the next page once",
    (await evaluate(page, live)) === `${two} of ${count(total)} frames shown.`,
  );
  await check(
    "the end of the list says every frame is shown, and offers no more",
    (await evaluate(
      page,
      "document.querySelector('.end-note')?.textContent",
    )) === `All ${two} frames are shown.` &&
      (await evaluate<boolean>(page, "!document.querySelector('.more')")),
  );
  await scrollToFrame(page, two - 2);
  await waitFor(
    page,
    "new Promise((done) => { const y = scrollY; setTimeout(() => done(scrollY === y), 300); })",
  );
  const savedY = await scrollY(page);
  const opened = (await ids(page))[two - 2] ?? "";
  await evaluate(page, `document.getElementById('frame-${opened}').click()`);
  await waitFor(
    page,
    "location.pathname.startsWith('/photo/') && !!document.querySelector('.photo-title')",
  );
  await settled(page);
  await check(
    "a frame opens its photo page at its top, focus on its h1",
    (await active(page)).includes("photo-title") && (await scrollY(page)) === 0,
  );
  await check(
    "the photo loads",
    await evaluate<boolean>(
      page,
      "(() => { const i = document.querySelector('.photo-figure img'); return !!i && i.complete && i.naturalWidth > 0; })()",
    ),
  );
  const credit = (await api<Photo>(`/api/photos/${opened}`)).attribution;
  const links = await evaluate<string[]>(
    page,
    "[...document.querySelectorAll('.photo-credit a')].map((a) => a.href)",
  );
  await check(
    "the credit line links the photo, its author and the licence",
    [credit.landingUrl, credit.authorProfileUrl, credit.licenseUrl].every(
      (link) => links.includes(link),
    ),
    links.join(" "),
  );
  await evaluate(page, "history.back()");
  await waitFor(page, `location.pathname === '/' && ${frames} === ${two}`);
  const back = await until(
    page,
    `Math.abs(scrollY - ${savedY}) <= 2 && document.activeElement?.id === 'frame-${opened}'`,
  );
  await check(
    "back returns to the same place, focus on the frame opened",
    back,
    `scroll ${savedY} -> ${await scrollY(page)}, focus ${await active(page)}`,
  );
  await evaluate(page, "history.forward()");
  await waitFor(page, "!!document.querySelector('.photo-title')");
  await check(
    "forward opens the photo at its top",
    await until(
      page,
      "scrollY === 0 && document.activeElement?.tagName === 'H1'",
    ),
    `scroll ${await scrollY(page)}`,
  );
  await evaluate(page, "history.back()");
  await waitFor(page, `location.pathname === '/' && ${frames} === ${two}`);
  await evaluate(page, chip(filterA) + ".click()");
  await waitFor(
    page,
    `location.search === '?filter=${filterA.slug}' && ${frames} === ${Math.min(18, filterA.count)}`,
  );
  await check(
    "a filter shows its own frames",
    JSON.stringify(await ids(page)) ===
      JSON.stringify(await firstIds(filterA.slug)),
  );
  await check(
    "a filter marks its chip, names the page and says its result",
    (await evaluate(
      page,
      "document.querySelector('.filters a[aria-current=page]')?.textContent.startsWith(" +
        JSON.stringify(filterA.name) +
        ")",
    )) === true &&
      (await evaluate(page, "document.title")) ===
        `${filterA.name} · Contact Sheet` &&
      (await evaluate(page, live)) ===
        `${filterA.name}: ${Math.min(18, filterA.count)} of ${count(filterA.count)} frames shown.`,
  );
  await evaluate(
    page,
    `${chip(filterB)}.click(); ${chip(filterA)}.click(); ${chip(filterB)}.click();`,
  );
  await waitFor(
    page,
    `location.search === '?filter=${filterB.slug}' && ${frames} === ${Math.min(18, filterB.count)}`,
  );
  await sleep(1_000);
  await check(
    "quick filter changes end on the last",
    JSON.stringify(await ids(page)) ===
      JSON.stringify(await firstIds(filterB.slug)),
  );
  await evaluate(page, "history.back()");
  await waitFor(
    page,
    `location.search === '?filter=${filterA.slug}' && ${frames} === ${Math.min(18, filterA.count)}`,
  );
  await check(
    "back returns to the filter before",
    JSON.stringify(await ids(page)) ===
      JSON.stringify(await firstIds(filterA.slug)),
  );
  await open(page, `/?filter=${emptyFilter.slug}`);
  await waitFor(page, "!!document.querySelector('.state-panel')");
  await check(
    "a filter no photo carries says so, and offers the whole collection",
    (await evaluate(page, live)) === "No frames carry this label yet." &&
      (await evaluate(
        page,
        "document.querySelector('.state-panel .panel-title')?.textContent",
      )) === "No frames carry this label yet." &&
      (await evaluate<number>(page, frames)) === 0 &&
      (await evaluate(
        page,
        "document.querySelector('.state-panel a')?.getAttribute('href')",
      )) === "/",
  );
  await open(page, `/photo/${square}`);
  await waitFor(page, "!!document.querySelector('.photo-title')");
  await evaluate(page, "document.querySelector('.crumbs a').click()");
  await waitFor(page, `location.pathname === '/' && ${frames} === ${shown}`);
  await check(
    "a shared photo address opens, and its back link opens the collection at its first frames",
    (await evaluate(page, "document.title")) === "Contact Sheet" &&
      (await evaluate(page, "location.search")) === "" &&
      JSON.stringify(await ids(page)) === JSON.stringify(await firstIds("all")),
  );
  await open(page, "/nothing-here");
  await waitFor(page, "!!document.querySelector('h1')");
  await check(
    "an address that does not exist says so",
    (await evaluate(page, "document.title")) === "Not found · Contact Sheet" &&
      (await evaluate(page, "document.querySelector('h1').textContent")) ===
        "Nothing is at this address.",
  );
  session.provokes(
    "a photo that is not there says so",
    /^status 404 GET \S+\/api\/photos\/ffffffffffffffff$/,
  );
  await open(page, "/photo/ffffffffffffffff");
  await waitFor(
    page,
    "document.querySelector('h1')?.textContent === 'No photo has this address.'",
  );
  await check(
    "a photo that is not there says so",
    (await evaluate(page, "document.title")) ===
      "Photo not found · Contact Sheet",
  );
  await open(page, `/photo/${square}`);
  await waitFor(
    page,
    "!!document.querySelector('.photo-figure img')?.complete",
  );
  await settled(page);
  const photoShift = await evaluate<number>(page, "window.__shift");
  await check(
    "the photo page does not jump",
    photoShift < 0.05,
    `layout shift ${photoShift.toFixed(4)}`,
  );
  await open(page, `/photo/${tall}`);
  await waitFor(
    page,
    "!!document.querySelector('.photo-figure img')?.complete",
  );
  await check(
    "a photo taller than the screen stays within 80 % of it",
    await evaluate<boolean>(
      page,
      "document.querySelector('.photo-figure img').getBoundingClientRect().height <= innerHeight * 0.8 + 1",
    ),
  );
}

async function keyboard({ page, check }: Session, width: number) {
  await size(page, width);
  await scheme(page, "light");
  await open(page, "/");
  await waitFor(page, `${frames} === ${shown}`);
  await press(page, "Tab");
  const skip = await active(page);
  await check(
    "the first Tab reaches the skip link",
    skip.includes("skip-link"),
    skip,
  );
  await press(page, "Enter");
  await check(
    "the skip link moves focus to main",
    await until(page, "document.activeElement?.id === 'main'"),
    await active(page),
  );
  await tabUntil(page, filterA.name, 40);
  await press(page, "Enter");
  await waitFor(
    page,
    `location.search === '?filter=${filterA.slug}' && ${frames} === ${Math.min(18, filterA.count)}`,
  );
  await sleep(300);
  await check(
    "Enter on a chip keeps focus on it",
    (await active(page)).includes(filterA.name),
    await active(page),
  );
  await tabUntil(page, "frame-", 40);
  const frame = await evaluate<string>(page, "document.activeElement.id");
  await press(page, "Enter");
  await check(
    "Enter on a frame opens its photo page with focus on the h1",
    await until(
      page,
      `location.pathname === '/photo/${frame.slice(6)}' && document.activeElement?.tagName === 'H1'`,
    ),
    await active(page),
  );
  const steps = await tabUntil(page, "Back to the collection", 10, 8);
  await check(
    "Shift+Tab from the h1 reaches Back to the collection",
    steps < 10,
  );
  await press(page, "Enter");
  await check(
    "Back to the collection returns focus to the frame opened",
    await until(
      page,
      `location.search === '?filter=${filterA.slug}' && document.activeElement?.id === '${frame}'`,
    ),
    await active(page),
  );
  await open(page, "/");
  await waitFor(page, `${frames} === ${shown}`);
  await tabUntil(page, "Show frames", 80);
  await press(page, "Enter");
  await waitFor(page, `${frames} === ${two}`);
  const next = (await ids(page))[shown] ?? "";
  await check(
    "Enter on Show frames puts focus on the first new frame",
    await until(page, `document.activeElement?.id === 'frame-${next}'`),
    await active(page),
  );
  const toFooter = await tabUntil(page, "Source on GitHub", 120);
  await check(
    "Tab alone reaches the footer, nothing traps it",
    toFooter < 120,
    `${toFooter} presses`,
  );
}

const placeKept =
  "history.state?.scrollY === Math.round(scrollY) && new Promise((done) => setTimeout(() => done(history.state?.scrollY === Math.round(scrollY)), 300))";

async function places({ page, on, check, provokes }: Session, width: number) {
  await size(page, width);
  await scheme(page, "light");
  await open(page, "/");
  await waitFor(page, `${frames} === ${shown}`);
  await evaluate(page, "document.querySelector('.more button').click()");
  await waitFor(page, `${frames} === ${two}`);
  await scrollToFrame(page, two - 3);
  await waitFor(page, placeKept);
  const savedY = await scrollY(page);
  await page("Page.reload", {});
  await waitFor(page, `${frames} === ${two}`);
  await check(
    "a reload in the middle of the list returns to the place",
    await until(page, `Math.abs(scrollY - ${savedY}) <= 2`),
    `scroll ${savedY} -> ${await scrollY(page)}`,
  );
  await scrollToFrame(page, shown - 4);
  const leftY = await scrollY(page);
  await open(page, "/nothing-here");
  await evaluate(page, "setTimeout(() => history.back(), 0)");
  await waitFor(page, `location.pathname === '/' && ${frames} === ${two}`);
  await check(
    "leaving at once and coming back returns to the place",
    await until(page, `Math.abs(scrollY - ${leftY}) <= 2`),
    `scroll ${leftY} -> ${await scrollY(page)}`,
  );
  const failing =
    "a page that fails while the list comes back says so and the entry keeps its pages";
  provokes(failing, /^status 500 GET \S+\/api\/photos\?cursor=/);
  let cursors = 0;
  await page("Fetch.enable", {
    patterns: [
      { urlPattern: "*/api/photos?*cursor=*", requestStage: "Request" },
    ],
  });
  on((event) => {
    if (event.method !== "Fetch.requestPaused") return;
    cursors += 1;
    void page("Fetch.fulfillRequest", {
      requestId: event.params.requestId,
      responseCode: 500,
      responseHeaders: [{ name: "content-type", value: "application/json" }],
      body: Buffer.from(
        JSON.stringify({ error: "Something failed on our side." }),
      ).toString("base64"),
    });
  });
  await page("Page.reload", {});
  await waitFor(page, "!!document.querySelector('.more-failed')");
  await check(
    failing,
    (await evaluate<number>(page, frames)) === shown &&
      (await evaluate<number>(page, "history.state.pages")) === 2 &&
      (
        await evaluate<string>(
          page,
          "document.querySelector('.more-failed').textContent",
        )
      ).includes("did not load"),
    `${cursors} next-page requests`,
  );
  await page("Fetch.disable");
  await evaluate(page, "document.getElementById('more-retry').click()");
  await check(
    "one press of Try again goes on from there",
    await until(page, `${frames} === ${two}`),
  );
}

const failWith = (page: Send, requestId: unknown, status: number) =>
  page("Fetch.fulfillRequest", {
    requestId,
    responseCode: status,
    responseHeaders: [{ name: "content-type", value: "application/json" }],
    body: Buffer.from(
      JSON.stringify({ error: "Something failed on our side." }),
    ).toString("base64"),
  });

async function network({ page, on, check, provokes }: Session, width: number) {
  await size(page, width);
  await scheme(page, "light");
  await open(page, "/");
  await waitFor(page, `${frames} === ${shown}`);
  const held: string[] = [];
  await page("Fetch.enable", {
    patterns: [
      { urlPattern: "*/api/photos?*cursor=*", requestStage: "Request" },
    ],
  });
  on((event) => {
    if (event.method === "Fetch.requestPaused")
      held.push(String(event.params.requestId));
  });
  await evaluate(page, "document.querySelector('.more button').click()");
  await waitFor(page, "!!document.querySelector('.loading-line')");
  await check(
    "while a page loads, one region speaks, and it says so",
    (await evaluate<number>(
      page,
      "document.querySelectorAll('.collection [role=status], .collection [role=alert], .collection [aria-live]').length",
    )) === 1 &&
      (await evaluate<string>(page, live)).startsWith("Loading frames"),
  );
  for (const requestId of held)
    await page("Fetch.continueRequest", { requestId });
  await page("Fetch.disable");
  await waitFor(page, `${frames} === ${two}`);
  await open(page, "/nothing-here");
  await open(page, "/");
  await waitFor(page, `${frames} === ${shown}`);
  await page("Network.emulateNetworkConditions", {
    offline: true,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  await waitFor(page, "!!document.querySelector('.offline-banner')");
  await check(
    "offline, the banner says so, and the page stays",
    (await evaluate(
      page,
      "document.querySelector('.offline-banner[role=status]')?.textContent",
    )) === "You are offline. What is on the page stays." &&
      (await evaluate<number>(page, frames)) === shown,
  );
  const offline =
    "a page asked for offline fails in words, with focus on Try again";
  provokes(offline, /^failed net::ERR_INTERNET_DISCONNECTED /);
  await evaluate(page, "document.querySelector('.more button').click()");
  await waitFor(page, "!!document.querySelector('.more-failed')");
  await check(
    offline,
    await until(
      page,
      "document.activeElement?.id === 'more-retry' && document.querySelector('.collection [role=status]')?.textContent.includes('You seem to be offline.')",
    ),
    `${await evaluate<string>(page, live)} | ${await active(page)}`,
  );
  await page("Network.emulateNetworkConditions", {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  await waitFor(page, "!document.querySelector('.offline-banner')");
  await press(page, "Enter");
  await check(
    "back online, Try again brings the page",
    await until(page, `${frames} === ${two}`),
  );
  const photoFails =
    "a photo whose request fails says so, and Try again brings it";
  const thumbFails =
    "a thumbnail that does not load leaves words in its frame, and the others stay";
  const broken = first.photos[1]?.id ?? "";
  provokes(
    photoFails,
    new RegExp(`^status 503 GET \\S+/api/photos/${square}$`),
  );
  provokes(
    thumbFails,
    new RegExp(`^status 404 GET \\S+/api/photos/${broken}/thumb\\.jpg`),
  );
  let failPhoto = true;
  await page("Fetch.enable", {
    patterns: [
      { urlPattern: `*/api/photos/${square}`, requestStage: "Request" },
      {
        urlPattern: `*/api/photos/${broken}/thumb.jpg*`,
        requestStage: "Request",
      },
    ],
  });
  on((event) => {
    if (event.method !== "Fetch.requestPaused") return;
    const url = String((event.params.request as { url: string }).url);
    const requestId = event.params.requestId;
    void (
      url.includes("/thumb.jpg")
        ? failWith(page, requestId, 404)
        : failPhoto
          ? failWith(page, requestId, 503)
          : page("Fetch.continueRequest", { requestId })
    ).catch(() => undefined);
  });
  await open(page, `/photo/${square}`);
  await waitFor(page, "!!document.querySelector('.state-panel[role=alert]')");
  const said = await evaluate<string>(
    page,
    "document.querySelector('.state-panel').textContent",
  );
  failPhoto = false;
  await evaluate(
    page,
    "document.querySelector('.state-panel .button-primary').click()",
  );
  await check(
    photoFails,
    said.includes("This photo could not be loaded.") &&
      said.includes("The gallery had a problem on its side.") &&
      (await until(
        page,
        "!!document.querySelector('.photo-figure img')?.complete && !document.querySelector('.state-panel')",
      )),
    said,
  );
  await page("Network.setCacheDisabled", { cacheDisabled: true });
  await open(page, "/");
  await waitFor(page, `${frames} === ${shown}`);
  await check(
    thumbFails,
    await until(
      page,
      `document.querySelector('#frame-${broken} .frame-missing')?.textContent.startsWith('Picture not available') && [...document.querySelectorAll('.sheet img')].length === ${shown - 1}`,
    ),
    await evaluate<string>(
      page,
      `document.querySelector('#frame-${broken}')?.textContent ?? 'no frame'`,
    ),
  );
}

async function search({ page, on, check, provokes }: Session, width: number) {
  const asked: string[] = [];
  let failing = false;
  await page("Fetch.enable", {
    patterns: [{ urlPattern: "*/api/search*", requestStage: "Request" }],
  });
  on((event) => {
    if (event.method !== "Fetch.requestPaused") return;
    const requestId = event.params.requestId;
    asked.push(String((event.params.request as { url: string }).url));
    void (
      failing
        ? failWith(page, requestId, 500)
        : page("Fetch.continueRequest", { requestId })
    ).catch(() => undefined);
  });
  await size(page, width);
  await scheme(page, "light");
  await open(page, "/");
  await waitFor(page, `${frames} === ${shown}`);
  await evaluate(page, "scrollTo(0, 200)");
  await waitFor(page, "scrollY === 200");
  for (const letter of narrow) {
    await evaluate(page, `${box}.focus()`);
    await page("Input.insertText", { text: letter });
  }
  await sleep(500);
  const whileTyping = asked.length;
  await press(page, "Enter");
  const firstPage = narrowFound.photos.map((photo) => photo.id);
  await check(
    "typing asks for nothing; Enter in the home page's box asks once and shows the results as frames, focus on their title",
    whileTyping === 0 &&
      (await until(
        page,
        `${showsResults(narrow, narrowFound.total)} && document.activeElement?.id === 'results-title'`,
      )) &&
      asked.length === 1 &&
      JSON.stringify(await foundIds(page)) === JSON.stringify(firstPage),
    `${whileTyping} asked while typing, ${asked.length} in all, focus ${await active(page)}`,
  );
  await check(
    "a search made from a page scrolled down starts at the top of its own",
    await until(page, "scrollY === 0", 2_000),
    `scroll ${await scrollY(page)}`,
  );
  await check(
    "the page and its title name the words, and the live region says how many were found",
    (await evaluate(page, "document.title")) ===
      `“${narrow}” · Contact Sheet` &&
      (await evaluate(
        page,
        "document.querySelector('.results-title').textContent",
      )) === `“${narrow}”` &&
      (await resultsSay(page)) ===
        `${narrowFound.total} photos found for “${narrow}”; ${narrowFound.total} shown.`,
    await resultsSay(page),
  );
  await check(
    "each result says where its words are, with the words marked",
    await evaluate<boolean>(
      page,
      "[...document.querySelectorAll('.results .frame')].every((frame) => !!frame.querySelector('.match-detail mark')?.textContent)",
    ),
  );
  await type(page, wide);
  await press(page, "Enter");
  const wideFirst = await until(page, showsResults(wide, 18));
  await check(
    "a search from the page's own box keeps focus in the box, and the live region says the new result",
    wideFirst &&
      (await evaluate<boolean>(page, `document.activeElement === ${box}`)) &&
      (await until(
        page,
        `document.querySelector('.results [role=status]').textContent === ${JSON.stringify(`${wideFound.total} photos found for “${wide}”; 18 shown.`)}`,
      )),
    await resultsSay(page),
  );
  await evaluate(page, "document.querySelector('.more button').click()");
  const wideAll = await until(page, showsResults(wide, wideFound.total));
  const everyId = await foundIds(page);
  await check(
    "Show frames adds the next page, each photo once, and the end says every photo found is shown",
    wideAll &&
      new Set(everyId).size === wideFound.total &&
      JSON.stringify(everyId.slice(0, 18)) ===
        JSON.stringify(wideFound.photos.map((photo) => photo.id)) &&
      (await evaluate(
        page,
        "document.querySelector('.end-note')?.textContent",
      )) === `All ${wideFound.total} frames are shown.`,
    `${everyId.length} of ${wideFound.total}`,
  );
  await evaluate(
    page,
    `document.getElementById('frame-${everyId[wideFound.total - 2]}').scrollIntoView({ block: 'center' })`,
  );
  await waitFor(page, placeKept);
  const savedY = await scrollY(page);
  await page("Page.reload", {});
  await check(
    "a reload keeps the words, the pages and the place",
    (await until(
      page,
      `${showsResults(wide, wideFound.total)} && Math.abs(scrollY - ${savedY}) <= 2`,
    )) && (await evaluate(page, `${box}.value`)) === wide,
    `scroll ${savedY} -> ${await scrollY(page)}`,
  );
  await evaluate(page, "setTimeout(() => history.back(), 0)");
  const earlier = await until(
    page,
    `${showsResults(narrow, narrowFound.total)} && ${box}.value === ${JSON.stringify(narrow)}`,
  );
  await evaluate(page, "setTimeout(() => history.forward(), 0)");
  await check(
    "back returns to the earlier words and forward to the later ones, place kept",
    earlier &&
      (await until(
        page,
        `${showsResults(wide, wideFound.total)} && ${box}.value === ${JSON.stringify(wide)} && Math.abs(scrollY - ${savedY}) <= 2`,
      )),
    `scroll ${await scrollY(page)}`,
  );
  await type(page, lost);
  await press(page, "Enter");
  await check(
    "nothing found names the words and offers ways on, and does not look like a failure",
    (await until(
      page,
      `document.querySelector('.results .panel-title')?.textContent === 'No photos found for “${lost}”.' && document.querySelectorAll('.results .sheet').length === 0`,
    )) &&
      (await resultsSay(page)) === `No photos found for “${lost}”.` &&
      (await evaluate(
        page,
        "document.querySelector('.results .panel a')?.getAttribute('href')",
      )) === "/" &&
      (
        await evaluate<string>(
          page,
          "document.querySelector('.results .panel').textContent",
        )
      ).includes(`the word “${lost}”`),
    await resultsSay(page),
  );
  await evaluate(
    page,
    "[...document.querySelectorAll('.results .panel button')].find((button) => button.textContent === 'Clear the words').click()",
  );
  const before = asked.length;
  await press(page, "Enter");
  await sleep(300);
  await check(
    "Clear the words empties the box and puts focus in it, and an empty box searches for nothing",
    (await evaluate<boolean>(
      page,
      `document.activeElement === ${box} && ${box}.value === ''`,
    )) &&
      asked.length === before &&
      (await evaluate(page, "location.search")) === `?q=${lost}`,
  );
  await open(page, address("the and of"));
  await check(
    "a search of common words only says that no word was searched",
    await until(
      page,
      "document.querySelector('.results .panel-title')?.textContent === 'Nothing in “the and of” is a word to search.'",
    ),
    await resultsSay(page),
  );
  const markup = '"><img src=x onerror=alert(1)> phở* NEAR(';
  await open(page, address(markup));
  await check(
    "markup and search syntax typed as words stay words",
    (await until(
      page,
      "!!document.querySelector('.results [role=status]')?.textContent.startsWith('Nothing') || !!document.querySelector('.results .sheet') || !!document.querySelector('.results .panel')",
    )) &&
      (await evaluate<string>(
        page,
        "document.querySelector('.results-title').textContent",
      )) === `“${markup}”` &&
      (await evaluate<number>(
        page,
        "document.querySelectorAll('.results-head img, .results .panel img').length",
      )) === 0 &&
      !(await resultsSay(page)).includes("did not work"),
    await resultsSay(page),
  );
  const tooLong =
    "an address with 5,000 characters says the search is too long";
  provokes(tooLong, /^status 400 GET \S+\/api\/search\?q=x{5000}$/);
  await open(page, address("x".repeat(5_000)));
  await check(
    tooLong,
    await until(
      page,
      "document.querySelector('.results .panel-title')?.textContent === 'This search is too long.'",
    ),
    (await resultsSay(page)).slice(0, 80),
  );
  const fails =
    "a search that fails says so, never as nothing found, and Try again brings the results";
  provokes(fails, /^status 500 GET \S+\/api\/search\?q=/);
  failing = true;
  await open(page, address(narrow));
  const failed = await until(
    page,
    "document.querySelector('.results .panel-title')?.textContent === 'The search did not work.'",
  );
  const failedSays = await resultsSay(page);
  const failedText = await evaluate<string>(
    page,
    "document.querySelector('.results').textContent",
  );
  failing = false;
  await evaluate(
    page,
    "document.querySelector('.results .panel .button-primary').click()",
  );
  await check(
    fails,
    failed &&
      failedSays.startsWith(`The search for “${narrow}” did not work.`) &&
      !failedText.includes("No photos") &&
      (await until(page, showsResults(narrow, narrowFound.total))),
    failedSays,
  );
  const offline =
    "offline, a search says the site could not be reached and promises nothing else works; back online, Try again brings it";
  provokes(offline, /^failed net::ERR_INTERNET_DISCONNECTED /);
  const connect = (up: boolean) =>
    page("Network.emulateNetworkConditions", {
      offline: !up,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
  await connect(false);
  await type(page, lost);
  await press(page, "Enter");
  const unreached = await until(
    page,
    "document.querySelector('.results .panel-text')?.textContent === 'The site could not be reached; you may be offline. No answer came, so this does not say whether a photo matches.'",
  );
  await connect(true);
  await evaluate(
    page,
    "document.querySelector('.results .panel .button-primary').click()",
  );
  await check(
    offline,
    unreached &&
      (await until(
        page,
        `document.querySelector('.results .panel-title')?.textContent === 'No photos found for “${lost}”.'`,
      )),
    await resultsSay(page),
  );
  await open(page, "/");
  await waitFor(page, `${frames} === ${shown}`);
  let tabs = 0;
  while (
    tabs < 20 &&
    !(await evaluate<boolean>(page, `document.activeElement === ${box}`))
  ) {
    await press(page, "Tab");
    tabs += 1;
  }
  await page("Input.insertText", { text: narrow });
  await press(page, "Enter");
  await until(page, showsResults(narrow, narrowFound.total));
  const toFrame = await tabUntil(page, "frame-", 10);
  const frame = await evaluate<string>(page, "document.activeElement.id");
  await press(page, "Enter");
  const photoOpened = await until(
    page,
    `location.pathname === '/photo/${frame.slice(6)}' && document.activeElement?.tagName === 'H1'`,
  );
  await evaluate(page, "setTimeout(() => history.back(), 0)");
  await check(
    "by keyboard alone: Tab to the box, type, Enter, Tab to a result, Enter opens it, back returns to it",
    tabs < 20 &&
      toFrame < 10 &&
      photoOpened &&
      (await until(
        page,
        `${showsResults(narrow, narrowFound.total)} && document.activeElement?.id === '${frame}'`,
      )),
    `${tabs} presses to the box, ${toFrame} to the first result`,
  );
}

const axeSource = readFileSync(
  createRequire(import.meta.url).resolve("axe-core/axe.min.js"),
  "utf8",
);

const axeTags = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
  "best-practice",
];

interface AxeAnswer {
  readonly violations: readonly { id: string; targets: string[] }[];
  readonly incomplete: readonly { id: string; targets: string[] }[];
}

const axe = async (page: Send) => {
  await evaluate(page, axeSource);
  return evaluate<AxeAnswer>(
    page,
    `axe.run(document, { runOnly: { type: "tag", values: ${JSON.stringify(axeTags)} }, resultTypes: ["violations", "incomplete"] }).then((result) => ({ violations: result.violations.map((rule) => ({ id: rule.id, targets: rule.nodes.map((node) => node.target.join(" ")) })), incomplete: result.incomplete.map((rule) => ({ id: rule.id, targets: rule.nodes.map((node) => node.target.join(" ")) })) }))`,
  );
};

const named = (rules: AxeAnswer["violations"]) =>
  rules
    .map((rule) => `${rule.id} (${rule.targets.slice(0, 2).join(", ")})`)
    .join("; ");

async function access({ page, check }: Session, width: number) {
  await size(page, width);
  for (const value of ["light", "dark"] as const) {
    await scheme(page, value);
    for (const path of [
      "/",
      `/photo/${square}`,
      "/nothing-here",
      address(narrow),
      address(lost),
    ]) {
      await open(page, path);
      await waitFor(
        page,
        "!!document.querySelector('main h1') && !document.querySelector('.loading-line')",
      );
      await settled(page);
      const answer = await axe(page);
      const where = `${path.replace(/[^A-Za-z0-9-]+/g, "_")}-${value}-${width}`;
      keep(`axe/${where}.json`, JSON.stringify(answer, null, 2));
      await check(
        `${path} in the ${value} scheme has no axe violation`,
        answer.violations.length === 0,
        named(answer.violations),
      );
      if (answer.incomplete.length)
        console.log(
          `READ ${where}: axe could not decide ${named(answer.incomplete)}`,
        );
    }
  }
  await scheme(page, "light");
  for (const path of [
    "/",
    `/photo/${square}`,
    "/nothing-here",
    address(narrow),
    address(lost),
  ]) {
    await open(page, path);
    await waitFor(
      page,
      path === "/"
        ? `${frames} === ${shown}`
        : "!!document.querySelector('main h1') && !document.querySelector('.loading-line')",
    );
    const targets = await evaluate<{ measured: number; small: string[] }>(
      page,
      "(() => { const all = [...document.querySelectorAll('button, .button, input, .chip, .nav a, .crumbs a, .sheet a, .way[href], .wordmark, .footer-nav a')].filter((el) => el.getClientRects().length > 0); return { measured: all.length, small: all.filter((el) => { const r = el.getBoundingClientRect(); return r.width < 24 || r.height < 24; }).map((el) => el.outerHTML.slice(0, 60)) }; })()",
    );
    await check(
      `every control on ${path} is at least 24 by 24 pixels`,
      targets.measured >= 4 && targets.small.length === 0,
      `${targets.measured} measured; ${targets.small.slice(0, 3).join("; ")}`,
    );
  }
  await open(page, "/");
  await waitFor(page, `${frames} === ${shown}`);
  await evaluate(
    page,
    "(() => { window.__seen = []; document.addEventListener('focusin', (e) => { const list = e.target.closest('li')?.parentElement; const r = e.target.getBoundingClientRect(); const l = list ? list.getBoundingClientRect() : { top: -scrollY, left: -scrollX }; const dx = list ? list.scrollLeft : 0; const dy = list ? list.scrollTop : 0; window.__seen.push({ el: e.target, top: r.top - l.top + dy, bottom: r.bottom - l.top + dy, left: r.left - l.left + dx }); }); })()",
  );
  const tabbable = await evaluate<number>(
    page,
    "[...document.querySelectorAll('a[href], button, input, [tabindex=\"0\"]')].filter((el) => !el.closest('[aria-hidden=true]') && el.getClientRects().length > 0).length",
  );
  for (let n = 0; n < tabbable; n += 1) await press(page, "Tab");
  const order = await evaluate<{ seen: number; wrong: string[] }>(
    page,
    "(() => { const seen = window.__seen; const item = (el) => el.closest('li'); const wrong = []; seen.forEach((b, i) => { if (i === 0) return; const a = seen[i - 1]; const after = Boolean(a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING); const siblings = item(a.el) && item(b.el) && item(a.el).parentElement === item(b.el).parentElement; const sameLine = b.top < a.bottom && a.top < b.bottom; const read = !siblings || (sameLine ? b.left > a.left : b.top > a.top); if (!after || !read) wrong.push((a.el.textContent || a.el.tagName).trim().slice(0, 20) + ' -> ' + (b.el.textContent || b.el.tagName).trim().slice(0, 20)); }); return { seen: seen.length, wrong }; })()",
  );
  await check(
    "Tab follows the page's order, as it reads, through every control",
    order.seen >= tabbable && tabbable >= 30 && order.wrong.length === 0,
    `${order.seen} focused of ${tabbable}; ${order.wrong.slice(0, 3).join("; ")}`,
  );
  const ring = await evaluate<boolean>(
    page,
    "(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0; })()",
  );
  await check("the focused control shows a ring", ring, await active(page));
}

const planted = [
  { rule: "button-name", html: '<button id="planted-button"></button>' },
  {
    rule: "color-contrast",
    html: '<p id="planted-contrast" style="color: #c9c3b8">Words too faint to read</p>',
    scheme: "light",
  },
  {
    rule: "color-contrast",
    html: '<p id="planted-contrast" style="color: #45413a">Words too faint to read</p>',
    scheme: "dark",
  },
  {
    rule: "aria-dialog-name",
    html: '<div role="dialog" id="planted-dialog">A dialog without a label</div>',
  },
  {
    rule: "heading-order",
    html: '<h4 id="planted-heading">A heading that skips two levels</h4>',
  },
  {
    rule: "duplicate-id-aria",
    html: '<span id="planted-label">One</span><span id="planted-label">Two</span><input id="planted-field" aria-labelledby="planted-label">',
  },
] as const;

async function axePlanted({ page, check }: Session) {
  await size(page, 1440);
  for (const fault of planted) {
    await scheme(page, "scheme" in fault ? fault.scheme : "light");
    await open(page, "/nothing-here");
    await waitFor(page, "!!document.querySelector('main h1')");
    await evaluate(
      page,
      `document.querySelector('main').insertAdjacentHTML('beforeend', ${JSON.stringify(fault.html)})`,
    );
    const answer = await axe(page);
    const hit = (rules: AxeAnswer["violations"]) =>
      rules.some((rule) => rule.id === fault.rule);
    const list = hit(answer.violations)
      ? "violations"
      : hit(answer.incomplete)
        ? "incomplete"
        : "";
    await check(
      `axe finds a planted ${fault.rule}${"scheme" in fault ? ` in the ${fault.scheme} scheme` : ""}`,
      list !== "",
      list ? `among its ${list}` : named(answer.violations),
    );
  }
  const html = await (await fetch(base + "/")).text();
  const assets = [
    ...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g),
  ].map((match) => match[1] ?? "");
  const shipped = await Promise.all(
    assets.map(async (asset) =>
      (await (await fetch(base + asset)).text()).includes("Deque Systems"),
    ),
  );
  await check(
    "nothing of axe-core reaches the built site",
    assets.length > 0 && !shipped.some(Boolean),
    assets.join(" "),
  );
}

async function reflow({ page, check }: Session) {
  await scheme(page, "light");
  for (const width of [320, 390, 1440]) {
    await size(page, width, 800);
    for (const path of [
      "/",
      `/photo/${square}`,
      `/photo/${tall}`,
      "/nothing-here",
      address(wide),
      address(lost),
      address("x".repeat(200)),
    ]) {
      await open(page, path);
      await waitFor(
        page,
        path === "/"
          ? `${frames} === ${shown}`
          : path.startsWith("/photo/")
            ? "!!document.querySelector('.photo-figure img')?.complete"
            : "!!document.querySelector('main h1') && !document.querySelector('.loading-line')",
      );
      await evaluate(page, "document.documentElement.style.fontSize = '200%'");
      await evaluate(
        page,
        "new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))",
      );
      const sideways = await evaluate<number>(
        page,
        "document.documentElement.scrollWidth - document.documentElement.clientWidth",
      );
      await check(
        `no sideways scroll at ${width} px with text at 200 %, ${path.length > 60 ? `${path.slice(0, 20)}… (${path.length} characters)` : path}`,
        sideways <= 0,
        `${sideways} px`,
      );
    }
  }
}

async function attacks({ page, on, check }: Session) {
  const cases = [
    {
      name: "a title of 255 characters without a space",
      title: "x".repeat(255),
      author: "Glenn Dettwiler",
    },
    { name: "an empty title", title: "", author: "Glenn Dettwiler" },
    {
      name: "the author >littleyiye<",
      title: "Kabobs",
      author: ">littleyiye<",
    },
    {
      name: "an author starting with a right-to-left override",
      title: "Kabobs",
      author: "\u202eAnn",
    },
  ];
  let current = cases[0] ?? { title: "", author: "" };
  await scheme(page, "light");
  await page("Fetch.enable", {
    patterns: [
      { urlPattern: `*/api/photos/${square}`, requestStage: "Request" },
    ],
  });
  on((event) => {
    if (event.method !== "Fetch.requestPaused") return;
    const { requestId, request } = event.params as {
      requestId: string;
      request: { url: string };
    };
    void fetch(request.url)
      .then(
        (answer) =>
          answer.json() as Promise<{ attribution: Record<string, string> }>,
      )
      .then((real) =>
        page("Fetch.fulfillRequest", {
          requestId,
          responseCode: 200,
          responseHeaders: [
            { name: "content-type", value: "application/json" },
          ],
          body: Buffer.from(
            JSON.stringify({
              ...real,
              title: current.title,
              attribution: {
                ...real.attribution,
                title: current.title,
                author: current.author,
              },
            }),
          ).toString("base64"),
        }),
      );
  });
  for (const item of cases) {
    current = item;
    for (const width of [320, 1440]) {
      await size(page, width, 800);
      await open(page, `/photo/${square}`);
      await waitFor(page, "!!document.querySelector('.photo-title')");
      await evaluate(page, "document.documentElement.style.fontSize = '200%'");
      await evaluate(
        page,
        "new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))",
      );
      const seen = await evaluate<{
        sideways: number;
        heading: string;
        credit: string;
        injected: number;
      }>(
        page,
        "({ sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth, heading: document.querySelector('.photo-title').textContent, credit: document.querySelector('.photo-credit').textContent, injected: document.querySelectorAll('.photo-page script').length })",
      );
      await check(
        `${item.name} at ${width} px, text 200 %`,
        seen.sideways <= 0 &&
          seen.heading === (item.title || "Untitled photo") &&
          seen.credit.includes(item.author) &&
          seen.credit.includes(item.title ? `“${item.title}”` : "Photo by") &&
          seen.injected === 0,
      );
    }
  }
}

interface Shot {
  readonly name: string;
  readonly path: string;
  readonly width: number;
  readonly dark?: boolean;
  readonly failing?: boolean;
}

const shots: readonly Shot[] = [
  { name: "gallery-390", path: "/", width: 390 },
  { name: "gallery-1440", path: "/", width: 1440 },
  { name: "gallery-1440-dark", path: "/", width: 1440, dark: true },
  { name: "filter-1440", path: `/?filter=${filterA.slug}`, width: 1440 },
  { name: "photo-390", path: `/photo/${square}`, width: 390 },
  { name: "photo-1440", path: `/photo/${square}`, width: 1440 },
  {
    name: "photo-1440-dark",
    path: `/photo/${square}`,
    width: 1440,
    dark: true,
  },
  { name: "not-found-390", path: "/nothing-here", width: 390 },
  { name: "photo-missing-1440", path: "/photo/ffffffffffffffff", width: 1440 },
  { name: "gallery-failed-1440", path: "/", width: 1440, failing: true },
  { name: "search-390", path: address(narrow), width: 390 },
  { name: "search-1440", path: address(wide), width: 1440 },
  {
    name: "search-1440-dark",
    path: address(wide),
    width: 1440,
    dark: true,
  },
  { name: "search-nothing-390", path: address(lost), width: 390 },
  {
    name: "search-failed-1440",
    path: address(narrow),
    width: 1440,
    failing: true,
  },
];

const channelMovesMoreThan = 40;
const changedShareAbove = 0.01;

async function compare(name: string, png: Buffer) {
  const meta = await sharp(png).metadata();
  const halfWidth = Math.round((meta.width ?? 2) / 2);
  const actual = await sharp(png)
    .resize({ width: halfWidth })
    .removeAlpha()
    .png()
    .toBuffer();
  keep(`pictures/${name}.png`, actual);
  const committed = join(pictures, `${name}.png`);
  if (process.env.UPDATE_PICTURES === "1") {
    mkdirSync(pictures, { recursive: true });
    writeFileSync(committed, actual);
    return { ok: true, detail: "written as the committed picture" };
  }
  if (!existsSync(committed))
    return { ok: false, detail: "no committed picture" };
  const a = await sharp(actual).raw().toBuffer({ resolveWithObject: true });
  const b = await sharp(readFileSync(committed))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (a.info.width !== b.info.width || a.info.height !== b.info.height) {
    return {
      ok: false,
      detail: `size ${a.info.width}x${a.info.height} against ${b.info.width}x${b.info.height}`,
    };
  }
  const diff = Buffer.alloc(a.data.length);
  let changed = 0;
  for (let i = 0; i < a.data.length; i += 3) {
    const moved = Math.max(
      Math.abs((a.data[i] ?? 0) - (b.data[i] ?? 0)),
      Math.abs((a.data[i + 1] ?? 0) - (b.data[i + 1] ?? 0)),
      Math.abs((a.data[i + 2] ?? 0) - (b.data[i + 2] ?? 0)),
    );
    const grey = Math.round(
      ((b.data[i] ?? 0) + (b.data[i + 1] ?? 0) + (b.data[i + 2] ?? 0)) / 6,
    );
    if (moved > channelMovesMoreThan) {
      changed += 1;
      diff[i] = 255;
    } else {
      diff[i] = grey;
    }
    diff[i + 1] = moved > channelMovesMoreThan ? 0 : grey;
    diff[i + 2] = moved > channelMovesMoreThan ? 0 : grey;
  }
  const share = changed / (a.data.length / 3);
  if (share > changedShareAbove) {
    keep(
      `pictures/${name}-diff.png`,
      await sharp(diff, {
        raw: { width: a.info.width, height: a.info.height, channels: 3 },
      })
        .png()
        .toBuffer(),
    );
  }
  return {
    ok: share <= changedShareAbove,
    detail: `${(share * 100).toFixed(2)} % of pixels changed`,
  };
}

async function looks({ page, on, check, provokes }: Session) {
  provokes(
    "the gallery-failed-1440 picture matches the committed one",
    /^status 500 GET \S+\/api\/photos$/,
  );
  provokes(
    "the search-failed-1440 picture matches the committed one",
    /^status 500 GET \S+\/api\/search\?q=/,
  );
  provokes(
    "the photo-missing-1440 picture matches the committed one",
    /^status 404 GET \S+\/api\/photos\/ffffffffffffffff$/,
  );
  let failing = false;
  await page("Fetch.enable", {
    patterns: [
      { urlPattern: "*/api/photos?*", requestStage: "Request" },
      { urlPattern: "*/api/photos", requestStage: "Request" },
      { urlPattern: "*/api/search?*", requestStage: "Request" },
    ],
  });
  on((event) => {
    if (event.method !== "Fetch.requestPaused") return;
    const requestId = event.params.requestId;
    const url = String((event.params.request as { url: string }).url);
    void (failing && !url.includes(".jpg")
      ? page("Fetch.fulfillRequest", {
          requestId,
          responseCode: 500,
          responseHeaders: [
            { name: "content-type", value: "application/json" },
          ],
          body: Buffer.from("{}").toString("base64"),
        })
      : page("Fetch.continueRequest", { requestId }));
  });
  for (const shot of shots) {
    failing = Boolean(shot.failing);
    await size(page, shot.width);
    await scheme(page, shot.dark ? "dark" : "light");
    await open(page, shot.path);
    await waitFor(
      page,
      "!!document.querySelector('main h1') && !document.querySelector('.loading-line')",
    );
    await settled(page);
    const result = await compare(shot.name, await screenshot(page));
    await check(
      `the ${shot.name} picture matches the committed one`,
      result.ok,
      result.detail,
    );
  }
}

const groups: Record<string, () => Promise<void>> = {
  mouse: async () => {
    for (const width of [390, 1440])
      await session(`mouse-${width}`, 23, (s) => mouse(s, width));
  },
  keyboard: async () => {
    for (const width of [390, 1440])
      await session(`keyboard-${width}`, 8, (s) => keyboard(s, width));
  },
  places: async () => {
    for (const width of [390, 1440])
      await session(`places-${width}`, 4, (s) => places(s, width));
  },
  network: async () => {
    for (const width of [390, 1440])
      await session(`network-${width}`, 6, (s) => network(s, width));
  },
  access: async () => {
    for (const width of [390, 1440])
      await session(`access-${width}`, 17, (s) => access(s, width));
    await session("axe-planted", 7, axePlanted);
  },
  search: async () => {
    for (const width of [390, 1440])
      await session(`search-${width}`, 16, (s) => search(s, width));
  },
  reflow: () => session("reflow", 21, reflow),
  attacks: () => session("attacks", 8, attacks),
  pictures: () => session("pictures", shots.length, looks),
};

const asked = process.argv.slice(2);
const chosen =
  asked.length === 0 || asked.includes("all") ? Object.keys(groups) : asked;
console.log(
  `Checking ${base}: ${count(total)} photos, filters ${filterA.slug} and ${filterB.slug}; out folder ${out}`,
);
const started = Date.now();
for (const name of chosen) {
  const group = groups[name];
  if (!group)
    throw new Error(
      `No check group named ${name}; choose from ${Object.keys(groups).join(", ")} or all.`,
    );
  await group();
}
console.log(
  `${results.filter(Boolean).length} of ${results.length} passed in ${Math.round((Date.now() - started) / 1000)} s`,
);
process.exitCode = results.every(Boolean) ? 0 : 1;
