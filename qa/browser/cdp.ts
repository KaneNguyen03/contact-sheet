import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** One method call to the page over the DevTools protocol. */
export type Send = (
  method: string,
  params?: Record<string, unknown>,
) => Promise<Record<string, unknown>>;

/** An event the browser sends without being asked, such as a paused request. */
export interface DevToolsEvent {
  readonly method: string;
  readonly params: Record<string, unknown>;
}

/**
 * What the page said and asked for while a check ran. `troubles` holds every
 * console error, uncaught exception, failed request and request to another
 * origin than `base`, one line each with its address; the run fails on any a
 * check did not name.
 */
export interface Heard {
  readonly console: string[];
  readonly requests: string[];
  readonly troubles: string[];
}

/** A headless Chrome with one page, driven over the DevTools protocol through Node's own WebSocket. */
export interface Browser {
  readonly page: Send;
  readonly on: (handler: (event: DevToolsEvent) => void) => void;
  readonly heard: Heard;
  readonly close: () => Promise<void>;
}

/** The served build the checks open, `vite preview`'s own address unless `BASE` names another. */
export const base = process.env.BASE ?? "http://localhost:4173";

/** Where a run leaves its pictures and the logs of what failed. */
export const out = process.env.OUT ?? "qa/browser/out";

/**
 * Starts the Chrome that `CHROME` names, headless and without a sandbox, in a
 * fresh profile, with the back-forward cache off so that coming back to a
 * page loads it again, as after a tab is closed and opened again.
 */
export async function launch(): Promise<Browser> {
  const chrome = process.env.CHROME;
  if (!chrome) {
    throw new Error("Set CHROME to a Chrome or Chrome headless shell binary.");
  }
  const profile = mkdtempSync(join(tmpdir(), "contact-sheet-chrome-"));
  const child = spawn(
    chrome,
    [
      "--no-sandbox",
      "--headless",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--hide-scrollbars",
      "--disable-gpu",
      "--disable-features=BackForwardCache",
      "--force-color-profile=srgb",
      "--font-render-hinting=none",
      "--no-first-run",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  const address = await new Promise<string>((resolve, reject) => {
    let text = "";
    child.stderr.on("data", (chunk: Buffer) => {
      text += chunk.toString();
      const match = /DevTools listening on (ws:\/\/\S+)/.exec(text);
      if (match?.[1]) resolve(match[1]);
    });
    setTimeout(() => reject(new Error("Chrome did not start")), 60_000).unref();
  });
  const socket = new WebSocket(address);
  await new Promise((resolve) =>
    socket.addEventListener("open", resolve, { once: true }),
  );
  let id = 0;
  const pending = new Map<
    number,
    {
      resolve: (value: Record<string, unknown>) => void;
      reject: (error: Error) => void;
    }
  >();
  const handlers: ((event: DevToolsEvent) => void)[] = [];
  socket.addEventListener("message", (message) => {
    const data = JSON.parse(String(message.data)) as {
      id?: number;
      method?: string;
      params?: Record<string, unknown>;
      result?: Record<string, unknown>;
      error?: unknown;
    };
    const waiting = data.id === undefined ? undefined : pending.get(data.id);
    if (waiting && data.id !== undefined) {
      pending.delete(data.id);
      if (data.error) waiting.reject(new Error(JSON.stringify(data.error)));
      else waiting.resolve(data.result ?? {});
    } else if (data.method) {
      for (const handler of handlers) {
        handler({ method: data.method, params: data.params ?? {} });
      }
    }
  });
  const send = (
    method: string,
    params: Record<string, unknown> = {},
    sessionId?: string,
  ) =>
    new Promise<Record<string, unknown>>((resolve, reject) => {
      id += 1;
      const asked = id;
      pending.set(asked, { resolve, reject });
      socket.send(JSON.stringify({ id: asked, method, params, sessionId }));
      setTimeout(() => {
        if (!pending.delete(asked)) return;
        reject(new Error(`${method} had no answer in 90 s`));
      }, 90_000).unref();
    });
  const { targetId } = await send("Target.createTarget", {
    url: "about:blank",
  });
  const { sessionId } = await send("Target.attachToTarget", {
    targetId,
    flatten: true,
  });
  const page: Send = (method, params) =>
    send(method, params, String(sessionId));
  const heard: Heard = { console: [], requests: [], troubles: [] };
  const addresses = new Map<string, string>();
  const own = new URL(base).origin;
  const trouble = (line: string) => {
    heard.troubles.push(line);
    heard.console.push(`trouble: ${line}`);
  };
  handlers.push(({ method, params }) => {
    if (method === "Runtime.consoleAPICalled") {
      const args = params.args as { value?: unknown; description?: string }[];
      const line = `${String(params.type)}: ${args.map((arg) => String(arg.value ?? arg.description)).join(" ")}`;
      heard.console.push(line);
      if (params.type === "error" || params.type === "assert") {
        trouble(`console ${line}`);
      }
    } else if (method === "Runtime.exceptionThrown") {
      const details = params.exceptionDetails as {
        text?: string;
        url?: string;
        exception?: { description?: string };
      };
      trouble(
        `exception: ${details.exception?.description ?? details.text ?? ""} ${details.url ?? ""}`.trim(),
      );
    } else if (method === "Log.entryAdded") {
      const entry = params.entry as {
        level: string;
        source: string;
        text: string;
        url?: string;
      };
      if (entry.level === "error" && entry.source !== "network") {
        trouble(`log ${entry.source}: ${entry.text} ${entry.url ?? ""}`.trim());
      }
    } else if (method === "Network.requestWillBeSent") {
      const request = params.request as { url: string; method: string };
      addresses.set(
        String(params.requestId),
        `${request.method} ${request.url}`,
      );
      if (/^https?:/.test(request.url) && new URL(request.url).origin !== own) {
        trouble(`foreign ${request.method} ${request.url}`);
      }
    } else if (method === "Network.responseReceived") {
      const response = params.response as { url: string; status: number };
      heard.requests.push(`${response.status} ${response.url}`);
      if (response.status >= 400) {
        trouble(
          `status ${response.status} ${addresses.get(String(params.requestId)) ?? response.url}`,
        );
      }
    } else if (method === "Network.loadingFailed") {
      const address =
        addresses.get(String(params.requestId)) ?? String(params.requestId);
      const line = `failed ${String(params.errorText)} ${address}`;
      heard.requests.push(params.canceled ? `${line} (cancelled)` : line);
      if (!params.canceled) trouble(line);
    }
  });
  await page("Runtime.enable");
  await page("Log.enable");
  await page("Network.enable");
  await page("Page.enable");
  await page("Page.addScriptToEvaluateOnNewDocument", {
    source:
      "window.__shift = 0; new PerformanceObserver((list) => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__shift += entry.value; }).observe({ type: 'layout-shift', buffered: true });",
  });
  return {
    page,
    on: (handler) => handlers.push(handler),
    heard,
    close: async () => {
      const ended = new Promise((resolve) => child.once("exit", resolve));
      socket.send(JSON.stringify({ id: 0, method: "Browser.close" }));
      const late = setTimeout(() => child.kill(), 5_000);
      await ended;
      clearTimeout(late);
      rmSync(profile, { recursive: true, force: true });
    },
  };
}

export const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** Runs an expression in the page and returns its value. */
export async function evaluate<Value>(page: Send, expression: string) {
  const answer = await page("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (answer.exceptionDetails) {
    throw new Error(JSON.stringify(answer.exceptionDetails).slice(0, 500));
  }
  return (answer.result as { value: Value }).value;
}

/** Waits until an expression in the page is true, or a promise it gives resolves to true, or fails after `timeout` milliseconds. */
export async function waitFor(
  page: Send,
  expression: string,
  timeout = 45_000,
) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (await evaluate<boolean>(page, expression).catch(() => false)) return;
    await sleep(100);
  }
  throw new Error(`Timed out waiting for ${expression}`);
}

/** Waits like `waitFor`, but answers whether the expression came true instead of throwing, so a check can name what did not happen. */
export const until = (page: Send, expression: string, timeout = 45_000) =>
  waitFor(page, expression, timeout).then(
    () => true,
    () => false,
  );

/** Presses one key, with modifiers as the protocol numbers them (8 is Shift). */
export async function press(page: Send, key: "Tab" | "Enter", modifiers = 0) {
  const code = { Tab: 9, Enter: 13 }[key];
  const text = key === "Enter" ? "\r" : undefined;
  await page("Input.dispatchKeyEvent", {
    type: "keyDown",
    key,
    code: key,
    windowsVirtualKeyCode: code,
    text,
    modifiers,
  });
  await page("Input.dispatchKeyEvent", {
    type: "keyUp",
    key,
    code: key,
    windowsVirtualKeyCode: code,
    modifiers,
  });
}

/** Takes the screen as a PNG. */
export async function screenshot(page: Send) {
  const { data } = await page("Page.captureScreenshot", { format: "png" });
  return Buffer.from(String(data), "base64");
}

/** Writes a file under the run's out folder. */
export function keep(name: string, data: string | Uint8Array) {
  const path = join(out, name);
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, data);
  return path;
}
