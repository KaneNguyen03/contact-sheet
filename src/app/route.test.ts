import { afterEach, describe, expect, it, vi } from "vitest";
import { keepScroll, navigate, placeHere } from "./route";

const page = () => {
  const entries: { state: unknown; url: string }[] = [
    { state: { pages: 5 }, url: "/" },
  ];
  const history = {
    get state() {
      return entries.at(-1)?.state ?? null;
    },
    replaceState(state: unknown) {
      const last = entries.at(-1);
      if (last) last.state = state;
    },
    pushState(state: unknown, _title: string, url: string) {
      entries.push({ state, url });
    },
  };
  return { entries, window: { history, scrollY: 3025 } };
};

const real = Object.getOwnPropertyDescriptor(globalThis, "window");
const realDocument = Object.getOwnPropertyDescriptor(globalThis, "document");

afterEach(() => {
  vi.useRealTimers();
  if (real) Object.defineProperty(globalThis, "window", real);
  else Reflect.deleteProperty(globalThis, "window");
  if (realDocument) Object.defineProperty(globalThis, "document", realDocument);
  else Reflect.deleteProperty(globalThis, "document");
});

describe("navigate", () => {
  it("writes the scroll of the page left into its entry, keeps what the entry held, and opens a fresh entry", () => {
    const fake = page();
    Object.defineProperty(globalThis, "window", {
      value: fake.window,
      configurable: true,
    });
    navigate("/photo/00000000000000a1", { opened: "00000000000000a1" });
    expect(fake.entries).toEqual([
      {
        state: { pages: 5, scrollY: 3025, opened: "00000000000000a1" },
        url: "/",
      },
      { state: {}, url: "/photo/00000000000000a1" },
    ]);
    expect(placeHere()).toEqual({});
  });
});

describe("keepScroll", () => {
  it("writes the scroll into the entry once scrolling stops, and when the page is hidden or left", () => {
    vi.useFakeTimers();
    const fake = page();
    const target = Object.assign(new EventTarget(), fake.window);
    const doc = Object.assign(new EventTarget(), {
      visibilityState: "visible",
    });
    Object.defineProperty(globalThis, "window", {
      value: target,
      configurable: true,
    });
    Object.defineProperty(globalThis, "document", {
      value: doc,
      configurable: true,
    });
    const stop = keepScroll(200);
    target.scrollY = 1500.4;
    target.dispatchEvent(new Event("scroll"));
    vi.advanceTimersByTime(199);
    expect(placeHere()).toEqual({ pages: 5 });
    vi.advanceTimersByTime(1);
    expect(placeHere()).toEqual({ pages: 5, scrollY: 1500 });
    target.scrollY = 2600;
    target.dispatchEvent(new Event("pagehide"));
    expect(placeHere()).toEqual({ pages: 5, scrollY: 2600 });
    target.scrollY = 2700;
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(placeHere()).toEqual({ pages: 5, scrollY: 2600 });
    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(placeHere()).toEqual({ pages: 5, scrollY: 2700 });
    stop();
    target.scrollY = 10;
    target.dispatchEvent(new Event("pagehide"));
    target.dispatchEvent(new Event("scroll"));
    vi.advanceTimersByTime(500);
    expect(placeHere()).toEqual({ pages: 5, scrollY: 2700 });
  });
});
