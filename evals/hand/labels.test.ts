import { describe, expect, test } from "vitest";
import {
  firstOpen,
  inSight,
  keyAction,
  labelsDownload,
  restoredState,
  stateText,
  storageKeyOf,
  type Marks,
  type PageData,
} from "./labels.ts";

const photosOf = (...ids: string[]) =>
  ids.map((imageId) => ({ imageId, src: "" }));

const data: PageData = {
  key: "page-key",
  queries: [
    { id: "hand:a", text: "a", guideline: "", photos: photosOf("p1", "p2") },
    { id: "hand:b", text: "b", guideline: "", photos: photosOf("p3") },
    {
      id: "hand:c",
      queryImageId: "h1",
      queryPhoto: "",
      guideline: "",
      photos: photosOf("p4", "p5"),
    },
  ],
};

describe("keys", () => {
  test("0, 1 and 2 grade, S in either case marks unsure, arrows move, N and P change query, and nothing else acts", () => {
    expect(["0", "1", "2", "s", "S"].map(keyAction)).toEqual([
      { mark: 0 },
      { mark: 1 },
      { mark: 2 },
      { mark: "skip" },
      { mark: "skip" },
    ]);
    expect(
      ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"].map(keyAction),
    ).toEqual([{ move: 1 }, { move: 1 }, { move: -1 }, { move: -1 }]);
    expect(["n", "N", "p", "P"].map(keyAction)).toEqual([
      { query: 1 },
      { query: 1 },
      { query: -1 },
      { query: -1 },
    ]);
    for (const key of ["3", "x", "Enter", " ", "constructor", "toString"]) {
      expect(keyAction(key), key).toBeUndefined();
    }
  });
});

describe("saved progress", () => {
  test("what the page saves is what it resumes with: every grade, every unsure, the open query and the choices since the last download", () => {
    const marks: Marks = {
      "hand:a": { p1: 2, p2: "skip" },
      "hand:c": { p5: 0 },
    };
    const state = { marks, query: 2, sinceDownload: 3 };
    expect(restoredState(stateText(state), data)).toEqual(state);
  });

  test("a first visit, an unreadable save and an out-of-range query start clean, and a value that is not a choice is dropped", () => {
    const empty = { marks: {}, query: 0, sinceDownload: 0 };
    for (const text of [null, "", "{", "null", "[]", '"text"']) {
      expect(restoredState(text, data), String(text)).toEqual(empty);
    }
    expect(
      restoredState(
        JSON.stringify({
          marks: { "hand:a": { p1: 3, p2: "skip", p3: "0" }, "hand:b": 5 },
          query: 9,
          sinceDownload: -1,
        }),
        data,
      ),
    ).toEqual({
      marks: { "hand:a": { p2: "skip" } },
      query: 2,
      sinceDownload: 0,
    });
  });

  test("each pool saves under its own key", () => {
    expect(storageKeyOf(data)).toBe("contact-sheet-labels:page-key");
    expect(storageKeyOf({ ...data, key: "other" })).not.toBe(
      storageKeyOf(data),
    );
  });
});

describe("the download", () => {
  test("names the file after the pool and holds every query of the page, the last one included, with its graded photos only", () => {
    const marks: Marks = {
      "hand:a": { p1: 2, p2: "skip" },
      "hand:c": { p5: 1 },
    };
    const file = labelsDownload(data, marks);
    expect(file.name).toBe("contact-sheet-labels-page-key.json");
    expect(file.text.endsWith("\n")).toBe(true);
    expect(JSON.parse(file.text)).toEqual({
      format: "contact-sheet-hand-labels",
      version: 1,
      page: "page-key",
      queries: [
        { id: "hand:a", text: "a", shown: ["p1", "p2"], grades: { p1: 2 } },
        { id: "hand:b", text: "b", shown: ["p3"], grades: {} },
        {
          id: "hand:c",
          queryImageId: "h1",
          shown: ["p4", "p5"],
          grades: { p5: 1 },
        },
      ],
    });
  });
});

describe("which photo a key reaches", () => {
  test("a query opens on its first photo without a choice, or its first photo when all have one", () => {
    const [a] = data.queries;
    if (!a) throw new Error("no query");
    expect(firstOpen(a, {})).toBe(0);
    expect(firstOpen(a, { "hand:a": { p1: 0 } })).toBe(1);
    expect(firstOpen(a, { "hand:a": { p1: "skip" } })).toBe(1);
    expect(firstOpen(a, { "hand:a": { p1: 0, p2: 2 } })).toBe(0);
  });

  test("a key marks a photo only when its top edge shows below the sticky header and above the bottom of the window", () => {
    expect(inSight(300, 236, 844)).toBe(true);
    expect(inSight(236, 236, 844)).toBe(true);
    expect(inSight(-1249, 236, 844)).toBe(false);
    expect(inSight(100, 236, 844)).toBe(false);
    expect(inSight(820, 236, 844)).toBe(false);
    expect(inSight(2400, 236, 844)).toBe(false);
  });
});
