import { describe, expect, it } from "vitest";
import { searchLimits } from "../../worker/keyword.ts";
import { galleryHref, photoHref, routeOf, searchHref } from "./route";
import {
  creditText,
  describe as describePhoto,
  frameNumber,
  longestSearch,
  pageTitle,
} from "./text";

describe("routeOf", () => {
  it("reads the gallery, a filter, one photo, and anything else as missing", () => {
    expect(routeOf("/", "")).toEqual({ page: "gallery", filter: "all" });
    expect(routeOf("/", "?filter=noodle")).toEqual({
      page: "gallery",
      filter: "noodle",
    });
    expect(routeOf("/", "?filter=")).toEqual({
      page: "gallery",
      filter: "all",
    });
    expect(routeOf("/photo/e0e5c230fce75698", "")).toEqual({
      page: "photo",
      id: "e0e5c230fce75698",
    });
    for (const path of [
      "/photo/E0E5C230FCE75698",
      "/photo/e0e5c230fce7569",
      "/photo/e0e5c230fce75698/",
      "/photo/",
      "/evals",
      "/api",
      "/index.html",
    ]) {
      expect(routeOf(path, "")).toEqual({ page: "missing" });
    }
    expect(galleryHref("all")).toBe("/");
    expect(galleryHref("banh-mi")).toBe("/?filter=banh-mi");
    expect(photoHref("e0e5c230fce75698")).toBe("/photo/e0e5c230fce75698");
  });

  it("reads a search and its words, trimmed, and writes them back as the form would", () => {
    expect(routeOf("/search", "?q=grilled+skewers%20")).toEqual({
      page: "search",
      query: "grilled skewers",
    });
    expect(routeOf("/search", "")).toEqual({ page: "search", query: "" });
    expect(routeOf("/search/", "")).toEqual({ page: "missing" });
    const words = 'phở "bò" & #1 + 50% ?';
    const url = new URL(searchHref(words), "http://localhost");
    expect(routeOf(url.pathname, url.search)).toEqual({
      page: "search",
      query: words,
    });
  });
});

describe("longestSearch", () => {
  it("is the length the API takes", () => {
    expect(longestSearch).toBe(searchLimits.characters);
  });
});

describe("creditText", () => {
  it("keeps an author or a title on the credit line", () => {
    expect(creditText("Ann\u2028Lee")).toBe("Ann Lee");
    expect(creditText("Ann\u2029\nLee")).toBe("Ann Lee");
    expect(creditText("\u0301Ann")).toBe("\u25cc\u0301Ann");
    expect(creditText(">littleyiye<")).toBe(">littleyiye<");
    expect(creditText("")).toBe("");
  });
});

describe("describe", () => {
  it("takes the caption's first sentence without the annotator's opening", () => {
    expect(
      describePhoto(
        "In this image we can see some food items are pinned with sticks. In the background we can see grass.",
      ),
    ).toBe("Some food items are pinned with sticks.");
    expect(
      describePhoto("In this picture I can see the food on the grill."),
    ).toBe("The food on the grill.");
    expect(describePhoto("This is an image of a stall at night.")).toBe(
      "A stall at night.",
    );
    expect(describePhoto("A bowl of pho.")).toBe("A bowl of pho.");
    expect(describePhoto("   ")).toBe("A photo of street food");
  });

  it("cuts a long sentence at a word, and a long word at 160 characters", () => {
    const long = describePhoto(
      `In this image we can see ${"noodles and ".repeat(30)}soup.`,
    );
    expect(long.length).toBeLessThanOrEqual(161);
    expect(long.endsWith("…")).toBe(true);
    expect(long).not.toMatch(/\s…$/u);
    expect(describePhoto("x".repeat(300))).toBe(`X${"x".repeat(159)}…`);
  });
});

describe("frame numbers and titles", () => {
  it("number frames from 001 and name each page", () => {
    expect(frameNumber(0)).toBe("001");
    expect(frameNumber(3849)).toBe("3850");
    expect(pageTitle("")).toBe("Contact Sheet");
    expect(pageTitle("Noodle")).toBe("Noodle · Contact Sheet");
  });
});
