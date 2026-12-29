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
}

const results: boolean[] = [];
const frames = "document.querySelectorAll('.sheet [id^=frame-]').length";
const live = "document.querySelector('.collection [role=status]')?.textContent";
const count = (value: number) => value.toLocaleString("en-US");
const pictures = join(import.meta.dirname, "pictures");

const api = async <Body>(path: string) =>
  (await (await fetch(base + path)).json()) as Body;

const first = await api<GalleryPage>("/api/photos");
const total = first.filters.find((filter) => filter.slug === "all")?.count ?? 0;
const shown = Math.min(18, total);
const two = first.next ? Math.min(36, total) : shown;
const [filterA, filterB] = first.filters.filter(
  (filter) => filter.slug !== "all" && filter.count > 0,
);
const square = first.photos[0]?.id ?? "";
const tall =
  first.photos.find((frame) => frame.thumb.height > frame.thumb.width)?.id ??
  square;
if (!filterA || !filterB || !square) {
  throw new Error("The served gallery needs two filters with photos.");
}

async function session(group: string, run: (s: Session) => Promise<void>) {
  const browser = await launch();
  let failures = 0;
  const check: Check = async (name, ok, detail = "") => {
    results.push(ok);
    console.log(
      `${ok ? "PASS" : "FAIL"} ${group}: ${name}${detail ? ` :: ${detail}` : ""}`,
    );
    if (ok) return;
    failures += 1;
    const picture = await screenshot(browser.page).catch(() => undefined);
    if (picture) keep(`logs/${group}/${failures}-failure.png`, picture);
  };
  try {
    await run({ ...browser, check });
  } catch (error) {
    await check("ran to its end", false, String(error).slice(0, 400));
  } finally {
    if (failures) {
      keep(`logs/${group}/console.txt`, browser.heard.console.join("\n"));
      keep(`logs/${group}/requests.txt`, browser.heard.requests.join("\n"));
    }
    browser.close();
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
    "document.fonts.status === 'loaded' && [...document.images].filter((i) => i.getBoundingClientRect().top < innerHeight && i.loading !== 'lazy').every((i) => i.complete)",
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
  if (first.next) {
    await evaluate(page, "document.querySelector('.more button').click()");
    await waitFor(page, `${frames} === ${two}`);
    const listed = await ids(page);
    await check(
      "the next page adds new frames, none twice",
      new Set(listed).size === two,
    );
    await check(
      "the live region says the next page once",
      (await evaluate(page, live)) ===
        `${two} of ${count(total)} frames shown.`,
    );
  }
  await scrollToFrame(page, two - 2);
  await sleep(300);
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
  await sleep(300);
  const backY = await scrollY(page);
  await check(
    "back returns to the same place, focus on the frame opened",
    Math.abs(backY - savedY) <= 2 &&
      (await active(page)).startsWith(`frame-${opened}`),
    `scroll ${savedY} -> ${backY}`,
  );
  await evaluate(page, "history.forward()");
  await waitFor(page, "!!document.querySelector('.photo-title')");
  await sleep(300);
  await check(
    "forward opens the photo at its top",
    (await scrollY(page)) === 0,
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
  await sleep(500);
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
  await open(page, `/photo/${square}`);
  await waitFor(page, "!!document.querySelector('.photo-title')");
  await evaluate(page, "document.querySelector('.crumbs a').click()");
  await waitFor(page, `location.pathname === '/' && ${frames} === ${shown}`);
  await check(
    "a shared photo address opens, and its back link opens the collection",
    (await evaluate(page, "document.title")) === "Contact Sheet",
  );
  await open(page, "/nothing-here");
  await waitFor(page, "!!document.querySelector('h1')");
  await check(
    "an address that does not exist says so",
    (await evaluate(page, "document.title")) === "Not found · Contact Sheet" &&
      (await evaluate(page, "document.querySelector('h1').textContent")) ===
        "Nothing is at this address.",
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
  await sleep(100);
  await check(
    "the skip link moves focus to main",
    (await active(page)).startsWith("main"),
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
  );
  await tabUntil(page, "frame-", 40);
  const frame = await evaluate<string>(page, "document.activeElement.id");
  await press(page, "Enter");
  await waitFor(
    page,
    "location.pathname.startsWith('/photo/') && document.activeElement?.tagName === 'H1'",
  );
  await check(
    "Enter on a frame opens its photo page with focus on the h1",
    true,
  );
  const steps = await tabUntil(page, "Back to the collection", 10, 8);
  await check(
    "Shift+Tab from the h1 reaches Back to the collection",
    steps < 10,
  );
  await press(page, "Enter");
  await waitFor(page, `location.search === '?filter=${filterA.slug}'`);
  await sleep(300);
  await check(
    "Back to the collection returns focus to the frame opened",
    (await evaluate(page, "document.activeElement.id")) === frame,
  );
  await open(page, "/");
  await waitFor(page, `${frames} === ${shown}`);
  if (first.next) {
    await tabUntil(page, "Show frames", 80);
    await press(page, "Enter");
    await waitFor(page, `${frames} === ${two}`);
    await sleep(300);
    const next = (await ids(page))[shown] ?? "";
    await check(
      "Enter on Show frames puts focus on the first new frame",
      (await active(page)).startsWith(`frame-${next}`),
    );
  }
  const toFooter = await tabUntil(page, "Source on GitHub", 120);
  await check(
    "Tab alone reaches the footer, nothing traps it",
    toFooter < 120,
    `${toFooter} presses`,
  );
}

async function places({ page, on, check }: Session, width: number) {
  await size(page, width);
  await scheme(page, "light");
  await open(page, "/");
  await waitFor(page, `${frames} === ${shown}`);
  if (first.next) {
    await evaluate(page, "document.querySelector('.more button').click()");
    await waitFor(page, `${frames} === ${two}`);
  }
  await scrollToFrame(page, two - 3);
  await sleep(500);
  const savedY = await scrollY(page);
  await page("Page.reload", {});
  await waitFor(page, `${frames} === ${two}`);
  await sleep(500);
  await check(
    "a reload in the middle of the list returns to the place",
    Math.abs((await scrollY(page)) - savedY) <= 2,
    `scroll ${savedY} -> ${await scrollY(page)}`,
  );
  await scrollToFrame(page, shown - 4);
  const leftY = await scrollY(page);
  await open(page, "/nothing-here");
  await evaluate(page, "setTimeout(() => history.back(), 0)");
  await waitFor(page, `location.pathname === '/' && ${frames} === ${two}`);
  await sleep(500);
  await check(
    "leaving at once and coming back returns to the place",
    Math.abs((await scrollY(page)) - leftY) <= 2,
    `scroll ${leftY} -> ${await scrollY(page)}`,
  );
  if (!first.next) return;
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
    "a page that fails while the list comes back says so and the entry keeps its pages",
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
  await waitFor(page, `${frames} === ${two}`);
  await check("one press of Try again goes on from there", true);
}

async function network({ page, on, check }: Session, width: number) {
  await size(page, width);
  await scheme(page, "light");
  await open(page, "/");
  await waitFor(page, `${frames} === ${shown}`);
  if (!first.next) return;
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
  await evaluate(page, "document.querySelector('.more button').click()");
  await waitFor(page, "!!document.querySelector('.more-failed')");
  await sleep(300);
  await check(
    "a page asked for offline fails in words, with focus on Try again",
    (await evaluate<string>(page, live)).includes("You seem to be offline.") &&
      (await evaluate(page, "document.activeElement.id")) === "more-retry",
  );
  await page("Network.emulateNetworkConditions", {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  await waitFor(page, "!document.querySelector('.offline-banner')");
  await press(page, "Enter");
  await waitFor(page, `${frames} === ${two}`);
  await check("back online, Try again brings the page", true);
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
    for (const path of ["/", `/photo/${square}`, "/nothing-here"]) {
      await open(page, path);
      await waitFor(
        page,
        "!!document.querySelector('main h1') && !document.querySelector('.loading-line')",
      );
      await settled(page);
      const answer = await axe(page);
      const where = `${path.replace(/\//g, "_") || "_"}-${value}-${width}`;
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
  await open(page, "/");
  await waitFor(page, `${frames} === ${shown}`);
  const small = await evaluate<string[]>(
    page,
    "[...document.querySelectorAll('button, .button, .chip, .nav a, .crumbs a, .sheet a')].filter((el) => el.getClientRects().length > 0).filter((el) => { const r = el.getBoundingClientRect(); return r.width < 24 || r.height < 24; }).map((el) => el.outerHTML.slice(0, 60))",
  );
  await check(
    "every control is at least 24 by 24 pixels",
    small.length === 0,
    small.slice(0, 3).join("; "),
  );
  const order = await evaluate<boolean>(
    page,
    "(() => { window.__seen = []; document.addEventListener('focusin', (e) => window.__seen.push(e.target)); return true; })()",
  );
  const tabbable = await evaluate<number>(
    page,
    "[...document.querySelectorAll('a[href], button, [tabindex=\"0\"]')].filter((el) => !el.closest('[aria-hidden=true]') && el.getClientRects().length > 0).length",
  );
  for (let n = 0; n < tabbable; n += 1) await press(page, "Tab");
  const ordered = await evaluate<boolean>(
    page,
    "window.__seen.every((el, i, seen) => i === 0 || Boolean(seen[i - 1].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING))",
  );
  await check("Tab follows the page's order", order && ordered);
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
    ]) {
      await open(page, path);
      await waitFor(page, "!!document.querySelector('main h1')");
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
        `no sideways scroll at ${width} px with text at 200 %, ${path}`,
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

async function looks({ page, on, check }: Session) {
  let failing = false;
  await page("Fetch.enable", {
    patterns: [
      { urlPattern: "*/api/photos?*", requestStage: "Request" },
      { urlPattern: "*/api/photos", requestStage: "Request" },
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
    await sleep(300);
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
      await session(`mouse-${width}`, (s) => mouse(s, width));
  },
  keyboard: async () => {
    for (const width of [390, 1440])
      await session(`keyboard-${width}`, (s) => keyboard(s, width));
  },
  places: async () => {
    for (const width of [390, 1440])
      await session(`places-${width}`, (s) => places(s, width));
  },
  network: async () => {
    for (const width of [390, 1440])
      await session(`network-${width}`, (s) => network(s, width));
  },
  access: async () => {
    for (const width of [390, 1440])
      await session(`access-${width}`, (s) => access(s, width));
    await session("axe-planted", axePlanted);
  },
  reflow: () => session("reflow", reflow),
  attacks: () => session("attacks", attacks),
  pictures: () => session("pictures", looks),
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
