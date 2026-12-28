import { createHash, randomBytes } from "node:crypto";
import { rmSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  entriesFrom,
  fixtureData,
  rowsReadByRoute,
  startWorker,
  type ManifestFields,
} from "../../seed/fixtures.ts";
import { placeOf } from "../../seed/rows.ts";
import { seed } from "../../seed/store.ts";
import { pictureKey } from "../catalogue.ts";

let worker: Awaited<ReturnType<typeof startWorker>>;
let fixture: Awaited<ReturnType<typeof fixtureData>>;
let rows: ManifestFields[];
let opening: string[];
const quoted = `O'Brien "the grill" & Sons`;

beforeAll(async () => {
  worker = await startWorker();
  fixture = await fixtureData(10);
  rows = fixture.rows.map((row, index) =>
    index === 1 ? { ...row, author: quoted } : row,
  );
  opening = [
    String(rows[7]?.imageId),
    "f".repeat(16),
    String(rows[3]?.imageId),
  ];
  await seed(worker.env, await entriesFrom(rows, fixture.photosDir), {
    budget: 100_000,
    opening,
  });
});

afterAll(async () => {
  await worker.server.close();
  rmSync(fixture.dataDir, { recursive: true, force: true });
});

const get = (path: string, init?: RequestInit) =>
  worker.server.fetch(path, init);

const json = async <Body>(path: string, init?: RequestInit) => {
  const response = await get(path, init);
  return { response, body: (await response.json()) as Body };
};

interface Page {
  filter: string;
  filters: { slug: string; name: string; count: number }[];
  photos: {
    id: string;
    title: string;
    tag: string;
    caption: string;
    thumb: { src: string; width: number; height: number };
  }[];
  next: string | null;
}

const inGalleryOrder = (selected: readonly ManifestFields[]) =>
  [...selected]
    .sort(
      (a, b) =>
        placeOf(Number(a.tier), String(a.imageId), opening) -
        placeOf(Number(b.tier), String(b.imageId), opening),
    )
    .map((row) => String(row.imageId));

const carries = (row: ManifestFields, name: string) =>
  (row.labels as { name: string }[]).some((label) => label.name === name);

const walk = async (query: string) => {
  const ids: string[] = [];
  let next: string | null = "";
  while (next !== null) {
    const cursor: string = next ? `&cursor=${next}` : "";
    const { response, body } = await json<Page>(
      `/api/photos?limit=3${query}${cursor}`,
    );
    expect(response.status).toBe(200);
    ids.push(...body.photos.map((photo) => photo.id));
    next = body.next;
  }
  return ids;
};

describe("GET /api/photos", () => {
  it("answers the first page with the filters the design shows and their counts", async () => {
    const { response, body } = await json<Page>("/api/photos");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^application\/json/);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(body.filter).toBe("all");
    expect(body.filters).toEqual([
      { slug: "all", name: "All", count: 10 },
      {
        slug: "skewer",
        name: "Skewer",
        count: rows.filter((row) => carries(row, "Skewer")).length,
      },
      {
        slug: "noodle",
        name: "Noodle",
        count: rows.filter((row) => carries(row, "Noodle")).length,
      },
      { slug: "dumpling", name: "Dumpling", count: 0 },
      {
        slug: "taco",
        name: "Taco",
        count: rows.filter((row) => carries(row, "Taco")).length,
      },
      { slug: "banh-mi", name: "Bánh mì", count: 0 },
      { slug: "hot-dog", name: "Hot dog", count: 0 },
      { slug: "pho", name: "Pho", count: 0 },
      { slug: "market", name: "Market", count: 0 },
    ]);
    expect(body.photos.map((photo) => photo.id)).toEqual(inGalleryOrder(rows));
    expect(body.next).toBeNull();
    const first = rows.find((row) => row.imageId === body.photos[0]?.id);
    expect(body.photos[0]).toMatchObject({
      title: first?.title,
      caption: first?.caption,
    });
    expect(body.photos[0]?.thumb.src).toMatch(
      /^\/api\/photos\/[0-9a-f]{16}\/thumb\.jpg\?v=[0-9a-f]{16}$/,
    );
  });

  it("gives no cursor to an empty page when the gallery is a whole number of pages", async () => {
    for (const limit of [5, 10]) {
      const pages: number[] = [];
      let next: string | null = "";
      while (next !== null && pages.length < 5) {
        const cursor: string = next ? `&cursor=${next}` : "";
        const { body } = await json<Page>(
          `/api/photos?limit=${limit}${cursor}`,
        );
        pages.push(body.photos.length);
        next = body.next;
      }
      expect(pages).toEqual(Array.from({ length: 10 / limit }, () => limit));
    }
  });

  it("pages through the whole gallery and through one filter with cursors, in gallery order", async () => {
    expect(await walk("")).toEqual(inGalleryOrder(rows));
    expect(await walk("&filter=skewer")).toEqual(
      inGalleryOrder(rows.filter((row) => carries(row, "Skewer"))),
    );
  });

  const cursorFor = async (query: string) =>
    (await json<Page>(`/api/photos?limit=1${query}`)).body.next ?? "";

  const encode = (text: string) => Buffer.from(text).toString("base64url");

  const refusals: [string, string, (() => Promise<string>)?][] = [
    [
      "a cursor nobody gave",
      "This cursor was not given by this gallery.",
      async () => "/api/photos?cursor=not!base64",
    ],
    [
      "a cursor that decodes to nothing usable",
      "This cursor was not given by this gallery.",
      async () => `/api/photos?cursor=${encode("all:zzzz")}`,
    ],
    [
      "a cursor to a photo that is not in the listing",
      "This cursor no longer points into this listing.",
      async () => `/api/photos?cursor=${encode(`all:${"f".repeat(16)}`)}`,
    ],
    [
      "a cursor from another filter",
      "This cursor belongs to another filter. Start again without a cursor.",
      async () =>
        `/api/photos?filter=skewer&cursor=${await cursorFor("&filter=noodle")}`,
    ],
    [
      "a cursor of the whole gallery beside a filter nobody offers",
      "This cursor belongs to another filter. Start again without a cursor.",
      async () => `/api/photos?filter=pizza&cursor=${await cursorFor("")}`,
    ],
    [
      "a filter nobody offers",
      "The gallery offers no filter by that name.",
      async () => "/api/photos?filter=pizza",
    ],
    [
      "a filter with odd characters",
      "The gallery offers no filter by that name.",
      async () => "/api/photos?filter=%3Cscript%3E",
    ],
    [
      "a page size of 0",
      "A page holds 1 to 72 photos",
      async () => "/api/photos?limit=0",
    ],
    [
      "a page size of 73",
      "A page holds 1 to 72 photos",
      async () => "/api/photos?limit=73",
    ],
    [
      "a page size that is not a whole number",
      "A page holds 1 to 72 photos",
      async () => "/api/photos?limit=1.5",
    ],
    [
      "a page size with a sign",
      "A page holds 1 to 72 photos",
      async () => "/api/photos?limit=-1",
    ],
    [
      "a parameter nobody offers",
      "This address takes only these parameters: filter, cursor, limit.",
      async () => "/api/photos?page=2",
    ],
    [
      "a parameter given twice",
      "Each parameter may appear only once.",
      async () => "/api/photos?filter=taco&filter=pho",
    ],
    [
      "an id in capitals",
      "A photo id is 16 characters",
      async () => "/api/photos/AAAAAAAAAAAAAAAA",
    ],
    [
      "an id that climbs out of its folder",
      "A photo id is 16 characters",
      async () => "/api/photos/%2e%2e%2f%2e%2e%2fsecret",
    ],
    [
      "an id with a null byte",
      "A photo id is 16 characters",
      async () => `/api/photos/${"a".repeat(15)}%00`,
    ],
    [
      "an id in full-width letters",
      "A photo id is 16 characters",
      async () => `/api/photos/${"%EF%BD%81".repeat(16)}`,
    ],
    [
      "a photo that does not exist",
      "No photo in the collection has this id.",
      async () => `/api/photos/${"f".repeat(16)}`,
    ],
    [
      "a parameter on a photo",
      "This address takes no parameters.",
      async () => `/api/photos/${String(rows[0]?.imageId)}?debug=1`,
    ],
    [
      "an address that does not exist",
      "Nothing is at this address.",
      async () => "/api/nothing",
    ],
  ];

  const statusOf: Record<string, number> = {
    "a photo that does not exist": 404,
    "an address that does not exist": 404,
  };

  it.each(refusals)(
    "refuses %s with a status and a sentence, and no detail of the database",
    async (name, sentence, path) => {
      const response = await get(await (path as () => Promise<string>)());
      const text = await response.text();
      expect(response.status).toBe(statusOf[name] ?? 400);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
      expect((JSON.parse(text) as { error: string }).error).toContain(sentence);
      expect(text).not.toMatch(
        /sql|d1|select|constraint|image_sources|gallery_filters|position/i,
      );
    },
  );

  it.each(["POST", "PUT", "PATCH", "DELETE", "OPTIONS"])(
    "refuses %s with 405 and names what it allows",
    async (method) => {
      for (const path of [
        "/api/photos",
        `/api/photos/${String(rows[0]?.imageId)}`,
        `/api/photos/${String(rows[0]?.imageId)}/thumb.jpg`,
        "/api/health",
        "/api/nothing",
      ]) {
        const response = await get(path, { method });
        expect(response.status).toBe(405);
        expect(response.headers.get("allow")).toBe("GET, HEAD");
        expect(await response.json()).toEqual({
          error: "This API only answers GET and HEAD.",
        });
      }
    },
  );
});

interface PhotoBody {
  id: string;
  title: string;
  caption: string;
  tag: string;
  labels: string[];
  pictures: Record<
    "thumb" | "large",
    { src: string; width: number; height: number }
  >;
  attribution: Record<string, string>;
  comments: {
    id: number;
    createdAt: string;
    removed: boolean;
    body?: string;
  }[];
  commentsOpen: boolean;
}

describe("GET /api/photos/:id", () => {
  it("answers one photo with its facts, its attribution as written, and its comments", async () => {
    const row = rows[1] as ManifestFields;
    const id = String(row.imageId);
    await worker.env.DB.prepare(
      "INSERT INTO comments (image_id, body, created_at, removed_at) VALUES (?1, 'Shown', '2026-12-27T10:00:00Z', NULL), (?1, 'Taken down', '2026-12-27T10:05:00Z', '2026-12-27T11:00:00Z')",
    )
      .bind(id)
      .all();
    const { response, body } = await json<PhotoBody>(`/api/photos/${id}`);
    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      id,
      title: row.title,
      caption: row.caption,
      labels: (row.labels as { name: string }[]).map((label) => label.name),
      attribution: {
        title: row.title,
        landingUrl: row.landingUrl,
        author: quoted,
        authorProfileUrl: row.authorProfileUrl,
        licenseName: "CC BY 2.0",
        licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
        changes: "Resized, rotated and re-encoded",
        via: "Open Images V7",
      },
      commentsOpen: false,
    });
    expect(body.pictures.large).toMatchObject({
      width: row.width,
      height: row.height,
    });
    expect(body.comments).toEqual([
      {
        id: 1,
        createdAt: "2026-12-27T10:00:00Z",
        removed: false,
        body: "Shown",
      },
      { id: 2, createdAt: "2026-12-27T10:05:00Z", removed: true },
    ]);
    const plain = await json<PhotoBody>(
      `/api/photos/${String(rows[0]?.imageId)}`,
    );
    expect(plain.body.attribution.changes).toBe("Resized and re-encoded");
    expect(plain.body.comments).toEqual([]);
  });
});

const sha256 = (data: ArrayBuffer) =>
  createHash("sha256").update(Buffer.from(data)).digest("hex");

describe("GET and HEAD /api/photos/:id/:picture", () => {
  const photo = async (index: number) =>
    (await json<PhotoBody>(`/api/photos/${String(rows[index]?.imageId)}`)).body;

  it("answers the picture with its type, length, tag and a year of caching for its versioned address", async () => {
    const body = await photo(0);
    for (const variant of ["thumb", "large"] as const) {
      const response = await get(body.pictures[variant].src);
      const data = await response.arrayBuffer();
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("image/jpeg");
      expect(response.headers.get("content-length")).toBe(
        String(data.byteLength),
      );
      expect(response.headers.get("etag")).toBe(`"${sha256(data)}"`);
      expect(response.headers.get("cache-control")).toBe(
        "public, max-age=31536000, immutable",
      );
      expect(response.headers.get("accept-ranges")).toBe("bytes");
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    }
    const unversioned = await get(`/api/photos/${body.id}/large.jpg`);
    expect(unversioned.headers.get("cache-control")).toBe("public, no-cache");
    const stale = await get(
      `/api/photos/${body.id}/large.jpg?v=${"0".repeat(16)}`,
    );
    expect(stale.status).toBe(200);
    expect(stale.headers.get("cache-control")).toBe("public, no-cache");
    expect((await get(`/api/photos/${body.id}/large.jpg?v=nope`)).status).toBe(
      400,
    );
    expect((await get(`/api/photos/${body.id}/huge.jpg`)).status).toBe(404);
  });

  it("answers a conditional request with 304 from the database alone", async () => {
    const body = await photo(2);
    const first = await get(body.pictures.large.src);
    const etag = first.headers.get("etag") ?? "";
    await first.arrayBuffer();
    for (const ifNoneMatch of [etag, `W/${etag}`, `"other", ${etag}`, "*"]) {
      const response = await get(body.pictures.large.src, {
        headers: { "If-None-Match": ifNoneMatch },
      });
      expect(response.status).toBe(304);
      expect(response.headers.get("etag")).toBe(etag);
      expect(await response.text()).toBe("");
    }
    for (const oneOtherTag of ['"a,*,b"', 'W/"x,*,y"']) {
      const response = await get(body.pictures.large.src, {
        headers: { "If-None-Match": oneOtherTag },
      });
      expect(response.status).toBe(200);
      await response.arrayBuffer();
    }
    expect(
      (
        await get(body.pictures.large.src, {
          headers: { "If-None-Match": '"other"' },
        })
      ).status,
    ).toBe(200);
    await worker.env.PICTURES.delete([pictureKey(body.id, etag.slice(1, -1))]);
    const unchanged = await get(body.pictures.large.src, {
      headers: { "If-None-Match": etag },
    });
    expect(unchanged.status).toBe(304);
    const gone = await get(body.pictures.large.src);
    expect(gone.status).toBe(404);
    expect(await gone.json()).toEqual({
      error: "This picture is not available.",
    });
  });

  it("answers a range request with 206, and an unsatisfiable one with 416", async () => {
    const body = await photo(3);
    const whole = await (await get(body.pictures.large.src)).arrayBuffer();
    const size = whole.byteLength;
    const ranged = async (
      range: string,
      extra: Record<string, string> = {},
    ) => {
      const response = await get(body.pictures.large.src, {
        headers: { Range: range, ...extra },
      });
      return { response, data: Buffer.from(await response.arrayBuffer()) };
    };
    const head = await ranged("bytes=0-99");
    expect(head.response.status).toBe(206);
    expect(head.response.headers.get("content-range")).toBe(
      `bytes 0-99/${size}`,
    );
    expect(head.data).toEqual(Buffer.from(whole.slice(0, 100)));
    const tail = await ranged("bytes=-10");
    expect(tail.response.headers.get("content-range")).toBe(
      `bytes ${size - 10}-${size - 1}/${size}`,
    );
    expect(tail.data).toEqual(Buffer.from(whole.slice(size - 10)));
    const rest = await ranged(`bytes=${size - 5}-${size + 100}`);
    expect(rest.response.headers.get("content-range")).toBe(
      `bytes ${size - 5}-${size - 1}/${size}`,
    );
    expect(rest.data).toHaveLength(5);
    const beyond = await ranged(`bytes=${size}-`);
    expect(beyond.response.status).toBe(416);
    expect(beyond.response.headers.get("content-range")).toBe(
      `bytes */${size}`,
    );
    for (const ignored of ["bytes=0-1,5-6", "lines=1-2", "bytes=9-3"]) {
      const full = await ranged(ignored);
      expect(full.response.status).toBe(200);
      expect(full.data).toHaveLength(size);
    }
    const otherVersion = await ranged("bytes=0-99", { "If-Range": '"other"' });
    expect(otherVersion.response.status).toBe(200);
    expect(otherVersion.data).toHaveLength(size);
  });

  it("answers HEAD with the headers of GET and no body", async () => {
    const body = await photo(4);
    const got = await get(body.pictures.thumb.src);
    const data = await got.arrayBuffer();
    const head = await get(body.pictures.thumb.src, {
      method: "HEAD",
      headers: { Range: "bytes=0-9" },
    });
    expect(head.status).toBe(200);
    for (const name of [
      "content-type",
      "content-length",
      "etag",
      "cache-control",
      "accept-ranges",
    ]) {
      expect(head.headers.get(name)).toBe(got.headers.get(name));
    }
    expect(head.headers.get("content-length")).toBe(String(data.byteLength));
    expect(await head.text()).toBe("");
    const missing = await get(`/api/photos/${"f".repeat(16)}/thumb.jpg`, {
      method: "HEAD",
    });
    expect(missing.status).toBe(404);
    expect(await missing.text()).toBe("");
  });

  it("answers a thousand requests for pictures that do not exist with 404, reading no row and no picture", async () => {
    worker.server.clearLogs();
    const ids = Array.from({ length: 1000 }, () =>
      randomBytes(8).toString("hex"),
    );
    const statuses: number[] = [];
    for (let start = 0; start < ids.length; start += 20) {
      const answers = await Promise.all(
        ids.slice(start, start + 20).map(async (id) => {
          const response = await get(`/api/photos/${id}/thumb.jpg`);
          await response.json();
          return response.status;
        }),
      );
      statuses.push(...answers);
    }
    expect(statuses.filter((status) => status !== 404)).toEqual([]);
    const logs = worker.server.getLogs();
    expect(rowsReadByRoute(logs).picture).toEqual(
      Array.from({ length: 1000 }, () => 0),
    );
    expect(logs.some((log) => log.message.includes("picture-missing"))).toBe(
      false,
    );
  });
});

describe("rows read for each call", () => {
  it("stays within what the data model states", async () => {
    worker.server.clearLogs();
    const first = await json<Page>("/api/photos?limit=3");
    await json<Page>(`/api/photos?limit=3&cursor=${first.body.next ?? ""}`);
    const skewers = await json<Page>("/api/photos?limit=1&filter=skewer");
    await json<Page>(
      `/api/photos?limit=1&filter=skewer&cursor=${skewers.body.next ?? ""}`,
    );
    const photo = await json<PhotoBody>(
      `/api/photos/${String(rows[5]?.imageId)}`,
    );
    await (await get(photo.body.pictures.thumb.src)).arrayBuffer();
    expect(rowsReadByRoute(worker.server.getLogs())).toEqual({
      gallery: [9 + 4, 9 + 4 + 2, 9 + 2 * 2, 9 + 2 * 2 + 3],
      photo: [2],
      picture: [1],
    });
  });
});
