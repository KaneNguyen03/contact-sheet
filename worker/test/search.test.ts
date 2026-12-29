import { readFileSync, rmSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  entriesFrom,
  fixtureData,
  rowsReadByRoute,
  startWorker,
  type ManifestFields,
} from "../../seed/fixtures.ts";
import { seed } from "../../seed/store.ts";
import { searchLimits, searchTable, searchWords } from "../keyword.ts";

let worker: Awaited<ReturnType<typeof startWorker>>;
let fixture: Awaited<ReturnType<typeof fixtureData>>;
let rows: ManifestFields[];

const texts: Record<number, { title: string; caption: string }> = {
  0: {
    title: "Phở bò at dawn",
    caption: "In this image we can see a bowl of noodle soup on a table.",
  },
  1: {
    title: "Grilled skewers at the night market",
    caption: "In this image we can see skewers over coal on a grill.",
  },
  2: {
    title: "Tacos al pastor",
    caption: "In this image we can see three tacos on a plate.",
  },
  3: {
    title: "Night market",
    caption: "In this image we can see stalls and people at night.",
  },
};

beforeAll(async () => {
  worker = await startWorker();
  fixture = await fixtureData(10);
  rows = fixture.rows.map((row, index) => ({ ...row, ...texts[index] }));
  await seed(worker.env, await entriesFrom(rows, fixture.photosDir), {
    budget: 100_000,
  });
});

afterAll(async () => {
  await worker.server.close();
  rmSync(fixture.dataDir, { recursive: true, force: true });
});

interface Found {
  query: string;
  words: string[];
  ignored: string[];
  total: number;
  photos: {
    id: string;
    title: string;
    tag: string;
    caption: string;
    thumb: { src: string; width: number; height: number };
    found: { in: string; runs: string[] };
  }[];
  next: string | null;
}

const idOf = (index: number) => String(rows[index]?.imageId);

const search = async (query: string, more = "") => {
  const response = await worker.server.fetch(
    `/api/search?q=${encodeURIComponent(query)}${more}`,
  );
  return { response, body: (await response.json()) as Found };
};

describe("the table the harness copies", () => {
  it("is the one the migration creates, tokenizer included", () => {
    expect(readFileSync("migrations/0001_photos.sql", "utf8")).toContain(
      searchTable,
    );
  });
});

describe("searchWords", () => {
  it("leaves out plain English words and single letters, and searches a word its marks tell from them", () => {
    expect(searchWords("so be to an do can c")).toMatchObject({
      words: [],
      ignored: ["so", "be", "to", "an", "do", "can", "c"],
    });
    expect(searchWords("Sò bê tô ăn dò cần ô")).toMatchObject({
      words: ["sò", "bê", "tô", "ăn", "dò", "cần", "ô"],
      ignored: [],
    });
    expect(searchWords("to tô")).toMatchObject({
      words: ["tô"],
      ignored: ["to"],
    });
    expect(searchWords("C++").ignored).toEqual(["c"]);
  });

  it("searches a word typed twice once, whatever its case and marks", () => {
    expect(searchWords("Pho phở PHO taco the the")).toEqual({
      words: ["pho", "taco"],
      ignored: ["the"],
      any: '"pho" OR "taco"',
    });
  });
});

describe("GET /api/search", () => {
  it("finds photos by any of the words, says the total and the words that counted, and where each was found", async () => {
    const { response, body } = await search("the grilled skewers at night");
    expect(response.status).toBe(200);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(body).toMatchObject({
      query: "the grilled skewers at night",
      words: ["grilled", "skewers", "night"],
      ignored: ["the", "at"],
      total: 8,
      next: null,
    });
    expect(body.photos.map((photo) => photo.id).slice(0, 2)).toEqual([
      idOf(1),
      idOf(3),
    ]);
    expect(body.photos[0]?.found).toEqual({
      in: "title",
      runs: ["", "Grilled", " ", "skewers", " at the ", "night", " market"],
    });
    expect(body.photos[0]?.thumb.src).toMatch(
      new RegExp(`^/api/photos/${idOf(1)}/thumb\\.jpg\\?v=[0-9a-f]{16}$`),
    );
  });

  it("folds marks and stems words: phở, pho and Pho find the same photo, and taco finds tacos", async () => {
    for (const query of ["phở", "pho", "Pho", "PHO", "phở bò"]) {
      expect(
        (await search(query)).body.photos.map((photo) => photo.id),
      ).toEqual([idOf(0)]);
    }
    expect((await search("taco")).body.photos.map((photo) => photo.id)).toEqual(
      [idOf(2)],
    );
  });

  it.each([
    ['"tacos'],
    ["tacos*"],
    ["-tacos"],
    ["NEAR(tacos pastor)"],
    ["title:tacos"],
    ["tacos AND"],
    ["(tacos"],
    ["tacos)"],
    ["NOT tacos"],
    ["^tacos"],
    ["{tacos} [pastor]"],
    ["tacos + pastor"],
    ["tacos 🌮"],
    ["tacos 拉面"],
    ["tacos's"],
  ])("reads %s as words, never as syntax", async (query) => {
    const { response, body } = await search(query);
    expect(response.status).toBe(200);
    expect(body.photos.map((photo) => photo.id)).toContain(idOf(2));
    expect(body.words.join("")).toMatch(/^[\p{L}\p{M}\p{N}]+$/u);
  });

  it("answers no word to search, with nothing read, for only spaces, only emoji or only common words", async () => {
    worker.server.clearLogs();
    for (const query of ["   ", "🌮🍜", "the and of", ""]) {
      const { response, body } = await search(query);
      expect(response.status).toBe(200);
      expect(body).toMatchObject({
        words: [],
        total: 0,
        photos: [],
        next: null,
      });
    }
    expect(rowsReadByRoute(worker.server.getLogs()).search).toEqual([
      0, 0, 0, 0,
    ]);
  });

  it("takes 200 characters and refuses more, and searches the first ten words", async () => {
    const long = "pastor ".repeat(40).slice(0, searchLimits.characters);
    expect((await search(long)).response.status).toBe(200);
    for (const query of [`${long}x`, "x".repeat(5_000)]) {
      const { response, body } = await search(query);
      expect(response.status).toBe(400);
      expect(body).toEqual({
        error: "A search holds at most 200 characters.",
      });
    }
    const eleven = "one two three four five six seven eight nine ten tacos";
    expect((await search(eleven)).body).toMatchObject({
      words: [
        "one",
        "two",
        "three",
        "four",
        "five",
        "six",
        "seven",
        "eight",
        "nine",
        "ten",
      ],
      ignored: ["tacos"],
    });
  });

  it("pages like the gallery: each photo once, in one order, and no next page after the last", async () => {
    const all = await search("grill");
    expect(all.body.total).toBe(7);
    const seen: string[] = [];
    let next: string | null = null;
    let pages = 0;
    do {
      const page: { body: Found } = await search(
        "grill",
        `&limit=3${next ? `&cursor=${next}` : ""}`,
      );
      expect(page.body.total).toBe(7);
      seen.push(...page.body.photos.map((photo) => photo.id));
      next = page.body.next;
      pages += 1;
    } while (next);
    expect(pages).toBe(3);
    expect(seen).toEqual(all.body.photos.map((photo) => photo.id));
    expect(new Set(seen).size).toBe(7);
    const tied = all.body.photos.slice(1).map((photo) => photo.id);
    expect(tied).toEqual([...tied].sort());
  });

  it.each([
    ["no q", "/api/search", "A search needs its words in the parameter q."],
    [
      "a cursor nobody gave",
      "/api/search?q=grill&cursor=bm9wZQ",
      "This cursor was not given for this search. Start again from the first page, without a cursor.",
    ],
    [
      "a limit out of range",
      "/api/search?q=grill&limit=73",
      "A page holds 1 to 72 photos, so limit must be a whole number from 1 to 72.",
    ],
    [
      "another parameter",
      "/api/search?q=grill&filter=all",
      "This address takes only these parameters: q, cursor, limit.",
    ],
    [
      "q twice",
      "/api/search?q=grill&q=tacos",
      "Each parameter may appear only once.",
    ],
  ])("refuses %s with 400 and a sentence", async (_, path, sentence) => {
    const response = await worker.server.fetch(path);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: sentence });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("refuses a cursor from another search, and one past the end of this one", async () => {
    const first = await search("grill", "&limit=3");
    expect((await search("food")).body.total).toBeGreaterThan(3);
    const other = await worker.server.fetch(
      `/api/search?q=food&cursor=${first.body.next}`,
    );
    expect(other.status).toBe(400);
    expect(await other.json()).toEqual({
      error:
        "This cursor was not given for this search. Start again from the first page, without a cursor.",
    });
    const past = btoa(`9000:${atob(String(first.body.next)).split(":")[1]}`)
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "");
    const end = await worker.server.fetch(`/api/search?q=grill&cursor=${past}`);
    expect(end.status).toBe(400);
    expect(await end.json()).toEqual({
      error:
        "This cursor no longer points into this search. Start again from the first page.",
    });
  });

  it("searches shown comments and leaves a removed one out", async () => {
    const db = worker.env.DB;
    await db
      .prepare(
        "INSERT INTO comments (image_id, body, created_at) VALUES (?, 'Best banh xeo in Hue', '2026-12-29T10:00:00Z')",
      )
      .bind(idOf(5))
      .all();
    const shown = await search("xeo");
    expect(shown.body.photos.map((photo) => photo.id)).toEqual([idOf(5)]);
    expect(shown.body.photos[0]?.found).toEqual({ in: "comments", runs: [] });
    await db
      .prepare("UPDATE comments SET removed_at = '2026-12-29T11:00:00Z'")
      .all();
    expect((await search("xeo")).body).toMatchObject({ total: 0, photos: [] });
    await db.prepare("DELETE FROM comments").all();
  });

  it("reads four rows for each photo with any of the words, whatever the page, and one when none has them", async () => {
    worker.server.clearLogs();
    await search("grill");
    await search("grill", "&limit=3");
    await search("tacos night");
    await search("snowboard");
    expect(rowsReadByRoute(worker.server.getLogs()).search).toEqual([
      28, 28, 12, 1,
    ]);
  });

  it("says a failure with 500 and a sentence, never an empty result", async () => {
    const db = worker.env.DB;
    await db.prepare("ALTER TABLE search_fts RENAME TO search_gone").all();
    try {
      const { response, body } = await search("grill");
      expect(response.status).toBe(500);
      expect(body).toEqual({
        error: "Something failed on our side; please try again later.",
      });
    } finally {
      await db.prepare("ALTER TABLE search_gone RENAME TO search_fts").all();
    }
    expect((await search("grill")).body.total).toBe(7);
  });
});
