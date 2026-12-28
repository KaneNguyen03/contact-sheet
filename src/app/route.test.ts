import { afterEach, describe, expect, it } from "vitest";
import { navigate, placeHere } from "./route";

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

afterEach(() => {
  if (real) Object.defineProperty(globalThis, "window", real);
  else Reflect.deleteProperty(globalThis, "window");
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
