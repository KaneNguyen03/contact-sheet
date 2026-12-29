import { describe, expect, it } from "vitest";
import type { Frame, GalleryPage, Photo } from "./api";
import { createGallery } from "./gallery";

const frame = (index: number, filter = "all"): Frame => ({
  id: index.toString(16).padStart(16, "0"),
  title: `Stall ${index}`,
  tag: "Skewer",
  caption: `In this image we can see stall ${index}.`,
  thumb: {
    src: `/api/photos/${index}/thumb.jpg?v=${filter}`,
    width: 640,
    height: 480,
  },
});

const filters = [
  { slug: "all", name: "All", count: 40 },
  { slug: "skewer", name: "Skewer", count: 1 },
  { slug: "noodle", name: "Noodle", count: 18 },
];

const page = (
  photos: readonly Frame[],
  next: string | null,
  filter = "all",
): GalleryPage => ({ filter, filters, photos, next });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

interface Call {
  url: string;
  resolve: (response: Response) => void;
  reject: (error: unknown) => void;
}

const controlled = (abortable = true) => {
  const calls: Call[] = [];
  const fetcher = (url: string, init?: RequestInit) =>
    new Promise<Response>((resolve, reject) => {
      calls.push({ url, resolve, reject });
      if (abortable) {
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError")),
        );
      }
    });
  return { calls, fetcher };
};

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

const range = (from: number, to: number) =>
  Array.from({ length: to - from }, (_, index) => frame(from + index));

describe("the gallery", () => {
  it("loads a page, then the next, and has no next after the last", async () => {
    const { calls, fetcher } = controlled();
    const gallery = createGallery(fetcher);
    const shown = gallery.show("all");
    expect(gallery.snapshot().status).toBe("loading");
    calls[0]?.resolve(json(page(range(0, 18), "c1")));
    await shown;
    expect(calls[0]?.url).toBe("/api/photos");
    expect(gallery.snapshot()).toMatchObject({
      status: "ready",
      pages: 1,
      next: "c1",
    });
    const more = gallery.more();
    expect(gallery.snapshot().more).toBe("loading");
    expect(calls[1]?.url).toBe("/api/photos?cursor=c1");
    calls[1]?.resolve(json(page(range(18, 22), null)));
    await more;
    expect(gallery.snapshot()).toMatchObject({
      pages: 2,
      next: null,
      more: "idle",
    });
    expect(gallery.snapshot().photos).toHaveLength(22);
    await gallery.more();
    expect(calls).toHaveLength(2);
  });

  it("shows a filter of one photo with no next page", async () => {
    const { calls, fetcher } = controlled();
    const gallery = createGallery(fetcher);
    const shown = gallery.show("skewer");
    calls[0]?.resolve(json(page([frame(7)], null, "skewer")));
    await shown;
    expect(calls[0]?.url).toBe("/api/photos?filter=skewer");
    expect(gallery.snapshot()).toMatchObject({ status: "ready", next: null });
    expect(gallery.snapshot().photos).toHaveLength(1);
  });

  it("drops the answer of a filter the visitor already left, even when it arrives last", async () => {
    const { calls, fetcher } = controlled(false);
    const gallery = createGallery(fetcher);
    void gallery.show("noodle");
    const second = gallery.show("skewer");
    calls[1]?.resolve(json(page([frame(1, "skewer")], null, "skewer")));
    await second;
    calls[0]?.resolve(json(page(range(2, 20), "n1", "noodle")));
    await tick();
    expect(gallery.snapshot()).toMatchObject({
      filter: "skewer",
      status: "ready",
    });
    expect(gallery.snapshot().photos.map((photo) => photo.thumb.src)).toEqual([
      "/api/photos/1/thumb.jpg?v=skewer",
    ]);
  });

  it("starts again from the first page, and says so, when a cursor no longer points anywhere", async () => {
    const { calls, fetcher } = controlled();
    const gallery = createGallery(fetcher);
    const shown = gallery.show("all");
    calls[0]?.resolve(json(page(range(0, 18), "stale")));
    await shown;
    const more = gallery.more();
    calls[1]?.resolve(
      json({ error: "This cursor no longer points into this listing." }, 400),
    );
    await tick();
    expect(calls[2]?.url).toBe("/api/photos");
    calls[2]?.resolve(json(page(range(0, 18), "fresh")));
    await more;
    expect(gallery.snapshot()).toMatchObject({
      status: "ready",
      restarted: true,
      next: "fresh",
      pages: 1,
    });
  });

  it("keeps the frames shown when a later page fails, and tries that page again", async () => {
    const { calls, fetcher } = controlled();
    const gallery = createGallery(fetcher);
    const shown = gallery.show("all");
    calls[0]?.resolve(json(page(range(0, 18), "c1")));
    await shown;
    const more = gallery.more();
    calls[1]?.reject(new TypeError("Failed to fetch"));
    await more;
    expect(gallery.snapshot()).toMatchObject({
      status: "ready",
      more: "failed",
      moreFailure: "offline",
    });
    expect(gallery.snapshot().photos).toHaveLength(18);
    const again = gallery.retry();
    expect(calls[2]?.url).toBe("/api/photos?cursor=c1");
    calls[2]?.resolve(json(page(range(18, 36), "c2")));
    await again;
    expect(gallery.snapshot().photos).toHaveLength(36);
  });

  it("says so when a page fails while a reloaded entry's pages come back, and one press goes on from there", async () => {
    const { calls, fetcher } = controlled();
    const gallery = createGallery(fetcher);
    const shown = gallery.show("all", 3);
    calls[0]?.resolve(json(page(range(0, 18), "c1")));
    await tick();
    calls[1]?.resolve(json({ error: "Something failed on our side." }, 500));
    await shown;
    expect(calls).toHaveLength(2);
    expect(gallery.snapshot()).toMatchObject({
      status: "ready",
      pages: 1,
      next: "c1",
      more: "failed",
      moreFailure: "server",
    });
    expect(gallery.snapshot().photos).toHaveLength(18);
    const again = gallery.retry();
    expect(calls[2]?.url).toBe("/api/photos?cursor=c1");
    calls[2]?.resolve(json(page(range(18, 36), "c2")));
    await again;
    expect(gallery.snapshot()).toMatchObject({ pages: 2, more: "idle" });
  });

  it("asks once for a next page pressed twice", async () => {
    const { calls, fetcher } = controlled();
    const gallery = createGallery(fetcher);
    const shown = gallery.show("all");
    calls[0]?.resolve(json(page(range(0, 18), "c1")));
    await shown;
    const first = gallery.more();
    const second = gallery.more();
    expect(calls).toHaveLength(2);
    calls[1]?.resolve(json(page(range(18, 36), "c2")));
    await Promise.all([first, second]);
    expect(gallery.snapshot().photos).toHaveLength(36);
  });

  it("fails the first page with a way to try again", async () => {
    const { calls, fetcher } = controlled();
    const gallery = createGallery(fetcher);
    const shown = gallery.show("all");
    calls[0]?.resolve(json({ error: "Something failed on our side." }, 500));
    await shown;
    expect(gallery.snapshot()).toMatchObject({
      status: "failed",
      failure: "server",
    });
    const again = gallery.retry();
    calls[1]?.resolve(json(page(range(0, 18), null)));
    await again;
    expect(gallery.snapshot().status).toBe("ready");
  });

  it("keeps the frames for the back button, and loads the pages a reloaded history entry names", async () => {
    const { calls, fetcher } = controlled();
    const gallery = createGallery(fetcher);
    const shown = gallery.show("all", 3);
    calls[0]?.resolve(json(page(range(0, 18), "c1")));
    await tick();
    calls[1]?.resolve(json(page(range(18, 36), "c2")));
    await tick();
    calls[2]?.resolve(json(page(range(36, 40), null)));
    await shown;
    expect(calls.map((call) => call.url)).toEqual([
      "/api/photos",
      "/api/photos?cursor=c1",
      "/api/photos?cursor=c2",
    ]);
    expect(gallery.snapshot()).toMatchObject({ pages: 3, next: null });
    await gallery.show("all", 3);
    expect(calls).toHaveLength(3);
  });

  it("drops a next page that arrives after the visitor changed the filter", async () => {
    const { calls, fetcher } = controlled(false);
    const gallery = createGallery(fetcher);
    const shown = gallery.show("all");
    calls[0]?.resolve(json(page(range(0, 18), "c1")));
    await shown;
    const more = gallery.more();
    const noodle = gallery.show("noodle");
    calls[2]?.resolve(json(page([frame(1, "noodle")], null, "noodle")));
    await noodle;
    calls[1]?.resolve(json(page(range(18, 36), "c2")));
    await more;
    expect(gallery.snapshot()).toMatchObject({
      filter: "noodle",
      status: "ready",
      more: "idle",
    });
    expect(gallery.snapshot().photos.map((photo) => photo.thumb.src)).toEqual([
      "/api/photos/1/thumb.jpg?v=noodle",
    ]);
  });

  it("appends a page that was loading while the visitor opened a photo", async () => {
    const { calls, fetcher } = controlled();
    const gallery = createGallery(fetcher);
    const shown = gallery.show("all");
    calls[0]?.resolve(json(page(range(0, 18), "c1")));
    await shown;
    const more = gallery.more();
    await gallery.show("all");
    calls[1]?.resolve(json(page(range(18, 36), "c2")));
    await more;
    expect(gallery.snapshot().photos).toHaveLength(36);
  });

  it("reloads a frame's data once when its picture fails, then marks it", async () => {
    const { calls, fetcher } = controlled();
    const gallery = createGallery(fetcher);
    const shown = gallery.show("all");
    calls[0]?.resolve(json(page(range(0, 3), null)));
    await shown;
    const id = frame(1).id;
    const repaired = gallery.repair(id);
    expect(calls[1]?.url).toBe(`/api/photos/${id}`);
    const photo = {
      pictures: {
        thumb: {
          src: "/api/photos/1/thumb.jpg?v=new",
          width: 640,
          height: 480,
        },
      },
    } as Photo;
    calls[1]?.resolve(json(photo));
    await repaired;
    expect(gallery.snapshot().photos[1]?.thumb.src).toBe(
      "/api/photos/1/thumb.jpg?v=new",
    );
    await gallery.repair(id);
    expect(calls).toHaveLength(2);
    expect(gallery.snapshot().broken[id]).toBe("failed");

    const gone = frame(2).id;
    const lost = gallery.repair(gone);
    calls[2]?.resolve(
      json({ error: "No photo in the collection has this id." }, 404),
    );
    await lost;
    expect(gallery.snapshot().broken[gone]).toBe("gone");
  });
});
