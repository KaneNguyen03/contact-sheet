import {
  base,
  evaluate,
  launch,
  press,
  sleep,
  waitFor,
  type Browser,
  type Send,
} from "./cdp.ts";

const results: boolean[] = [];

const note = (name: string, ok: boolean, detail = "") => {
  results.push(ok);
  console.log(
    `${ok ? "PASS" : "FAIL"} ${name}${detail ? ` :: ${detail}` : ""}`,
  );
};

const frames = "document.querySelectorAll('.sheet [id^=frame-]').length";
const tallPhoto = "36ac93dfb12f20ab";
const squarePhoto = "e0e5c230fce75698";

const active = (page: Send) =>
  evaluate<string>(
    page,
    "(() => { const a = document.activeElement; return a ? (a.id || a.className || a.tagName) + ' | ' + (a.textContent || '').trim().slice(0, 40) : 'none'; })()",
  );

const size = (page: Send, width: number, height = 900) =>
  page("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });

const open = async (page: Send, path: string) => {
  await page("Page.navigate", { url: base + path });
  await waitFor(page, "document.readyState === 'complete'");
};

async function session(run: (browser: Browser) => Promise<void>) {
  const browser = await launch();
  try {
    await browser.page("Page.enable");
    await run(browser);
  } catch (error) {
    note("the check ran to its end", false, String(error).slice(0, 300));
  } finally {
    browser.close();
  }
}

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

async function behaviour({ page }: Browser) {
  await size(page, 1440);
  await page("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  await open(page, "/");
  await waitFor(page, `${frames} === 18`, 60_000);
  note(
    "the gallery's title",
    (await evaluate(page, "document.title")) === "Contact Sheet",
  );
  await press(page, "Tab");
  const skip = await active(page);
  note("the first Tab reaches the skip link", skip.includes("skip-link"), skip);
  await press(page, "Enter");
  await sleep(200);
  note(
    "the skip link moves focus to main",
    (await active(page)).startsWith("main"),
  );
  const steps = await tabUntil(page, "Source on GitHub", 80);
  note("Tab alone reaches the footer", steps < 80, `${steps} presses`);
  for (let n = 2; n <= 5; n += 1) {
    await evaluate(page, "document.querySelector('.more button')?.click()");
    await waitFor(page, `${frames} === ${n * 18}`, 60_000);
  }
  note(
    "five pages by the button",
    (await evaluate<number>(page, frames)) === 90,
  );
  await evaluate(
    page,
    "document.querySelectorAll('.sheet [id^=frame-]')[79].scrollIntoView({ block: 'center' })",
  );
  await sleep(300);
  const savedY = await evaluate<number>(page, "Math.round(scrollY)");
  const opened = await evaluate<string>(
    page,
    "document.querySelectorAll('.sheet [id^=frame-]')[79].id",
  );
  await evaluate(page, `document.getElementById('${opened}').click()`);
  await waitFor(
    page,
    "location.pathname.startsWith('/photo/') && !!document.querySelector('.photo-title')",
  );
  await sleep(300);
  note(
    "a frame opens its photo page at its top, with focus on its h1",
    (await active(page)).includes("photo-title") &&
      (await evaluate<number>(page, "scrollY")) === 0,
  );
  await evaluate(page, "history.back()");
  await waitFor(page, `location.pathname === '/' && ${frames} === 90`);
  await sleep(500);
  const backY = await evaluate<number>(page, "Math.round(scrollY)");
  note(
    "back after five pages keeps the place and focuses the frame opened",
    Math.abs(backY - savedY) <= 2 && (await active(page)).startsWith(opened),
    `scroll ${savedY} -> ${backY}`,
  );
  await evaluate(
    page,
    "document.querySelectorAll('.sheet [id^=frame-]')[40].scrollIntoView({ block: 'center' })",
  );
  await sleep(500);
  const scrolledY = await evaluate<number>(page, "Math.round(scrollY)");
  await page("Page.reload", {});
  await waitFor(page, `${frames} === 90`, 60_000);
  await sleep(800);
  const reloadY = await evaluate<number>(page, "Math.round(scrollY)");
  note(
    "a reload in the middle of the list, with no photo opened since scrolling, returns to the place",
    Math.abs(reloadY - scrolledY) <= 2,
    `scroll ${scrolledY} -> ${reloadY}`,
  );
  await open(page, "/");
  await waitFor(page, "document.querySelectorAll('.filters a').length === 9");
  await evaluate(
    page,
    "[...document.querySelectorAll('.filters a')].find((a) => a.textContent.startsWith('Noodle')).click(); [...document.querySelectorAll('.filters a')].find((a) => a.textContent.startsWith('Market')).click();",
  );
  await waitFor(
    page,
    "location.search === '?filter=market' && document.querySelector('.section-meta').textContent.includes('Market')",
  );
  note("two quick filter changes end on the second", true);
  await evaluate(page, "history.back()");
  await waitFor(
    page,
    "location.search === '?filter=noodle' && document.querySelector('.section-meta').textContent.includes('Noodle')",
  );
  note("back returns to the first filter", true);
  await open(page, `/photo/${squarePhoto}`);
  await waitFor(page, "!!document.querySelector('.photo-title')");
  await evaluate(page, "document.querySelector('.crumbs a').click()");
  await waitFor(
    page,
    `location.pathname === '/' && ${frames} === 18 && document.title === 'Contact Sheet'`,
  );
  note(
    "a shared photo address opens, and its back link opens the collection",
    true,
  );
  await open(page, "/nothing-here");
  await waitFor(page, "!!document.querySelector('h1')");
  note(
    "an address that does not exist",
    (await evaluate(page, "document.title")) === "Not found · Contact Sheet",
  );
  await open(page, "/photo/ffffffffffffffff");
  await waitFor(
    page,
    "document.querySelector('h1')?.textContent === 'No photo has this address.'",
  );
  note(
    "a photo that is not there",
    (await evaluate(page, "document.title")) ===
      "Photo not found · Contact Sheet",
  );
  await open(page, `/photo/${tallPhoto}`);
  await waitFor(
    page,
    "!!document.querySelector('.photo-figure img')?.complete",
  );
  const tall = await evaluate<{ h: number; vh: number }>(
    page,
    "({ h: document.querySelector('.photo-figure img').getBoundingClientRect().height, vh: innerHeight })",
  );
  note(
    "a photo taller than the screen stays within 80 % of it",
    tall.h <= tall.vh * 0.8 + 1,
    JSON.stringify(tall),
  );
}

async function keyboard({ page }: Browser) {
  await size(page, 1440);
  await open(page, "/");
  await waitFor(page, `${frames} === 18`, 60_000);
  await tabUntil(page, "Noodle", 40);
  await press(page, "Enter");
  await waitFor(
    page,
    `location.search === '?filter=noodle' && ${frames} === 18`,
  );
  await sleep(500);
  note(
    "Enter on a chip keeps focus on it",
    (await active(page)).includes("Noodle"),
  );
  await press(page, "Tab");
  note(
    "the next Tab goes on to the next chip",
    (await active(page)).includes("Dumpling"),
  );
  await tabUntil(page, "frame-", 40);
  const frame = await evaluate<string>(page, "document.activeElement.id");
  await press(page, "Enter");
  await waitFor(
    page,
    "location.pathname.startsWith('/photo/') && document.activeElement?.tagName === 'H1'",
  );
  note("Enter on a frame opens its photo page with focus on the h1", true);
  const steps = await tabUntil(page, "Back to the collection", 10, 8);
  if (steps >= 10) throw new Error("Shift+Tab did not reach the back link");
  await press(page, "Enter");
  await waitFor(
    page,
    `location.search === '?filter=noodle' && document.activeElement?.id === '${frame}'`,
  );
  note(
    "Back to the collection returns to the filter with focus on the frame opened",
    true,
  );
  await open(page, "/");
  await waitFor(page, `${frames} === 18`, 60_000);
  await evaluate(page, "document.querySelector('.more button').focus()");
  await press(page, "Enter");
  await waitFor(page, `${frames} === 36`);
  await sleep(500);
  const nineteenth = await evaluate<string>(
    page,
    "document.querySelectorAll('.sheet [id^=frame-]')[18].id",
  );
  note(
    "Enter on Show frames puts focus on the first new frame",
    (await active(page)).startsWith(nineteenth),
  );
  note(
    "the live region says the new page",
    (await evaluate(
      page,
      "document.querySelector('.collection [role=status]').textContent",
    )) === "36 of 3,850 frames shown.",
  );
}

async function forward({ page }: Browser) {
  for (const width of [390, 1440]) {
    await size(page, width, width < 600 ? 844 : 900);
    await open(page, "/");
    await waitFor(page, `${frames} === 18`, 60_000);
    await evaluate(
      page,
      "document.querySelectorAll('.sheet [id^=frame-]')[2].scrollIntoView({ block: 'center' })",
    );
    await evaluate(
      page,
      "document.querySelectorAll('.sheet [id^=frame-]')[2].click()",
    );
    await waitFor(page, "!!document.querySelector('.photo-title')");
    await evaluate(page, "document.querySelector('.crumbs a').click()");
    await waitFor(page, `location.pathname === '/' && ${frames} === 18`);
    await evaluate(page, "history.forward()");
    await waitFor(page, "!!document.querySelector('.photo-title')");
    await sleep(800);
    note(
      `forward to a photo opens it at its top at ${width} px`,
      (await evaluate<number>(page, "Math.round(scrollY)")) === 0,
    );
  }
}

async function restore({ page, on }: Browser) {
  await size(page, 1440);
  await open(page, "/");
  await waitFor(page, `${frames} === 18`, 60_000);
  for (let n = 2; n <= 5; n += 1) {
    await evaluate(page, "document.querySelector('.more button').click()");
    await waitFor(page, `${frames} === ${n * 18}`);
  }
  let cursors = 0;
  await page("Fetch.enable", {
    patterns: [
      { urlPattern: "*/api/photos?*cursor=*", requestStage: "Request" },
    ],
  });
  on((event) => {
    if (event.method !== "Fetch.requestPaused") return;
    cursors += 1;
    const requestId = event.params.requestId;
    void (cursors === 2
      ? page("Fetch.fulfillRequest", {
          requestId,
          responseCode: 500,
          responseHeaders: [
            { name: "content-type", value: "application/json" },
          ],
          body: Buffer.from(
            JSON.stringify({ error: "Something failed on our side." }),
          ).toString("base64"),
        })
      : page("Fetch.continueRequest", { requestId }));
  });
  await page("Page.reload", {});
  await waitFor(page, "!!document.querySelector('.more-failed')", 60_000);
  const words = await evaluate<string>(
    page,
    "document.querySelector('.more-failed').textContent",
  );
  note(
    "a page that fails during a restore says so and the entry keeps its pages",
    (await evaluate<number>(page, frames)) === 36 &&
      words.includes("Frames 037–054 did not load.") &&
      (await evaluate<number>(page, "history.state.pages")) === 5,
  );
  await evaluate(page, "document.getElementById('more-retry').click()");
  await waitFor(page, `${frames} === 54`);
  note("one press of Try again goes on from there", true);
}

async function reflow({ page }: Browser) {
  for (const width of [320, 390, 768, 1440]) {
    for (const zoom of ["100%", "200%"]) {
      for (const path of [
        "/",
        `/photo/${squarePhoto}`,
        `/photo/${tallPhoto}`,
        "/nothing",
      ]) {
        await size(page, width, 800);
        await open(page, path);
        await waitFor(page, "!!document.querySelector('main h1')");
        await sleep(1200);
        await evaluate(
          page,
          `document.documentElement.style.fontSize = '${zoom}'`,
        );
        await sleep(400);
        const sideways = await evaluate<number>(
          page,
          "document.documentElement.scrollWidth - document.documentElement.clientWidth",
        );
        note(
          `no sideways scroll at ${width} px, text ${zoom}, ${path}`,
          sideways <= 0,
        );
      }
    }
  }
}

async function attacks({ page, on }: Browser) {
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
  await page("Fetch.enable", {
    patterns: [
      { urlPattern: `*/api/photos/${squarePhoto}`, requestStage: "Request" },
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
      for (const zoom of ["100%", "200%"]) {
        await size(page, width, 800);
        await open(page, `/photo/${squarePhoto}`);
        await waitFor(page, "!!document.querySelector('.photo-title')");
        await evaluate(
          page,
          `document.documentElement.style.fontSize = '${zoom}'`,
        );
        await sleep(400);
        const seen = await evaluate<{
          sideways: number;
          heading: string;
          credit: string;
          injected: number;
        }>(
          page,
          "({ sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth, heading: document.querySelector('.photo-title').textContent, credit: document.querySelector('.photo-credit').textContent, injected: document.querySelectorAll('.photo-page script').length })",
        );
        note(
          `${item.name} at ${width} px, text ${zoom}`,
          seen.sideways <= 0 &&
            seen.heading === (item.title || "Untitled photo") &&
            seen.credit.includes(item.author) &&
            seen.credit.includes(item.title ? `“${item.title}”` : "Photo by") &&
            seen.injected === 0,
        );
      }
    }
  }
}

const groups = { behaviour, keyboard, forward, restore, reflow, attacks };
const asked = process.argv.slice(2);
const chosen =
  asked.includes("all") || asked.length === 0 ? Object.keys(groups) : asked;
for (const name of chosen) {
  const group = groups[name as keyof typeof groups];
  if (!group)
    throw new Error(
      `No check group named ${name}; choose from ${Object.keys(groups).join(", ")} or all.`,
    );
  console.log(`# ${name}`);
  await session(group);
}
console.log(`${results.filter(Boolean).length} of ${results.length} passed`);
process.exitCode = results.every(Boolean) ? 0 : 1;
