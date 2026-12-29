import { describe, expect, it } from "vitest";
import type { Frame, Photo } from "./api";
import type { GalleryState } from "./gallery";
import {
  focusAfterMore,
  landingOf,
  galleryTitle,
  linkAction,
  pagesToKeep,
  photoTitle,
  searchTitle,
} from "./shell";

const frame = (index: number): Frame => ({
  id: index.toString(16).padStart(16, "0"),
  title: `Stall ${index}`,
  tag: "Skewer",
  caption: `Stall ${index}.`,
  thumb: { src: `/api/photos/${index}/thumb.jpg?v=0`, width: 640, height: 480 },
});

const state = (fields: Partial<GalleryState> = {}): GalleryState => ({
  filter: "all",
  filters: [
    { slug: "all", name: "All", count: 3850 },
    { slug: "noodle", name: "Noodle", count: 800 },
  ],
  photos: Array.from({ length: 18 }, (_, index) => frame(index)),
  next: "c1",
  pages: 1,
  status: "ready",
  failure: null,
  more: "idle",
  moreFailure: null,
  restarted: false,
  broken: {},
  ...fields,
});

const photo = { title: "Kabobs on the barby...." } as Photo;
const inGallery = { page: "gallery", filter: "all" } as const;
const onPhoto = { page: "photo", id: "e0e5c230fce75698" } as const;

describe("the shell's titles", () => {
  it("names the filter chosen, none for every frame, and each state of a photo", () => {
    expect(galleryTitle(state(), "all")).toBe("Contact Sheet");
    expect(galleryTitle(state(), "noodle")).toBe("Noodle · Contact Sheet");
    expect(galleryTitle(state({ filters: [] }), "noodle")).toBe(
      "Contact Sheet",
    );
    expect(photoTitle({ status: "loading" })).toBe("Photo · Contact Sheet");
    expect(photoTitle({ status: "ready", photo, broken: false })).toBe(
      "Kabobs on the barby.... · Contact Sheet",
    );
    expect(
      photoTitle({
        status: "ready",
        photo: { ...photo, title: "" },
        broken: false,
      }),
    ).toBe("Untitled photo · Contact Sheet");
    expect(photoTitle({ status: "failed", failure: "missing" })).toBe(
      "Photo not found · Contact Sheet",
    );
    expect(photoTitle({ status: "failed", failure: "offline" })).toBe(
      "Photo not loaded · Contact Sheet",
    );
  });
});

describe("where the gallery lands", () => {
  it("goes back to its scroll with focus on the frame that was opened, or on the heading after a change of page", () => {
    expect(
      landingOf({ scrollY: 3025, opened: "00000000000000a1" }, true),
    ).toEqual({
      scrollY: 3025,
      frame: "frame-00000000000000a1",
      heading: true,
    });
    expect(landingOf({}, false)).toEqual({
      scrollY: undefined,
      frame: null,
      heading: false,
    });
  });
});

describe("what a link does", () => {
  it("goes back from a photo opened in the gallery, so its place is kept", () => {
    expect(linkAction("/", onPhoto, true)).toEqual({ kind: "back" });
  });

  it("opens the collection from a shared photo address at its top", () => {
    expect(linkAction("/", onPhoto, false)).toEqual({
      kind: "follow",
      place: {},
      fromGallery: null,
      toTop: true,
    });
  });

  it("remembers the frame a photo was opened from, and opens the photo at its top", () => {
    expect(linkAction("/photo/00000000000000a1", inGallery, false)).toEqual({
      kind: "follow",
      place: { opened: "00000000000000a1" },
      fromGallery: true,
      toTop: true,
    });
  });

  it("keeps the gallery's scroll for a change of filter", () => {
    expect(linkAction("/?filter=noodle", inGallery, false)).toMatchObject({
      kind: "follow",
      toTop: false,
    });
  });
});

describe("what a history entry keeps", () => {
  it("keeps the pages it held while one failed to come back, and what is shown after a restart", () => {
    expect(pagesToKeep(state({ pages: 2 }), 5)).toBe(5);
    expect(pagesToKeep(state({ pages: 6 }), 5)).toBe(6);
    expect(pagesToKeep(state({ pages: 1 }), undefined)).toBe(1);
    expect(pagesToKeep(state({ pages: 1, restarted: true }), 5)).toBe(1);
  });
});

describe("where focus goes after Show frames", () => {
  it("goes to the first new frame, to Try again when the page failed, and to frame 001 after a restart", () => {
    const more = state({
      photos: Array.from({ length: 36 }, (_, index) => frame(index)),
    });
    expect(focusAfterMore(more, 18)).toBe(`frame-${frame(18).id}`);
    expect(focusAfterMore(state({ more: "loading" }), 18)).toBeNull();
    expect(focusAfterMore(state({ more: "failed" }), 18)).toBe("more-retry");
    expect(focusAfterMore(state({ restarted: true }), 18)).toBe(
      `frame-${frame(0).id}`,
    );
  });
});

describe("searchTitle", () => {
  it("names the words searched, or Search when there are none", () => {
    expect(searchTitle("night market")).toBe("“night market” · Contact Sheet");
    expect(searchTitle("")).toBe("Search · Contact Sheet");
  });
});
