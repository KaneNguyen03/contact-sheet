import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { pictureKey, pictureVariants } from "../worker/catalogue.ts";
import { entriesOf } from "./entries.ts";
import {
  entriesFrom,
  fixtureData,
  labelsOf,
  searchDrift,
  startWorker,
  type ManifestFields,
} from "./fixtures.ts";
import { readManifest } from "./manifest.ts";
import { thumbBox } from "./pictures.ts";
import { positionOf, tagsOf } from "./rows.ts";
import {
  firstPhotoCostBound,
  seed,
  type SeedBucket,
  type SeedEntry,
} from "./store.ts";

const retagged = (
  before: readonly SeedEntry[],
  after: readonly SeedEntry[],
  except = "",
) => {
  const old = tagsOf(before.map((entry) => entry.photo));
  const now = tagsOf(after.map((entry) => entry.photo));
  return after.filter(
    (entry) =>
      entry.photo.id !== except &&
      old.get(entry.photo.id) !== now.get(entry.photo.id),
  ).length;
};

let worker: Awaited<ReturnType<typeof startWorker>>;
let fixture: Awaited<ReturnType<typeof fixtureData>>;
let entries: SeedEntry[];

beforeAll(async () => {
  worker = await startWorker();
  fixture = await fixtureData(8);
  entries = await entriesFrom(fixture.rows, fixture.photosDir);
});

afterAll(async () => {
  await worker.server.close();
  rmSync(fixture.dataDir, { recursive: true, force: true });
});

beforeEach(async () => {
  await worker.reset();
});

const all = async <Row = Record<string, unknown>>(
  query: string,
  ...values: unknown[]
) =>
  (
    await worker.env.DB.prepare(query)
      .bind(...values)
      .all<Row>()
  ).results;

const dump = async () => ({
  sources: await all("SELECT * FROM image_sources ORDER BY image_id"),
  images: await all("SELECT * FROM images ORDER BY position"),
  filters: await all("SELECT * FROM gallery_filters ORDER BY shown_at"),
  imageFilters: await all(
    "SELECT * FROM image_filters ORDER BY filter, position",
  ),
  search: await all(
    "SELECT rowid, title, caption, comments FROM search_fts ORDER BY rowid",
  ),
  comments: await all("SELECT * FROM comments ORDER BY id"),
});

const pictureMetadata = async (ids: readonly string[]) =>
  Promise.all(
    (
      await all<{ id: string; thumb_sha256: string; large_sha256: string }>(
        `SELECT id, thumb_sha256, large_sha256 FROM images WHERE id IN (${ids.map((id) => `'${id}'`).join(", ")})`,
      )
    ).flatMap((row) =>
      pictureVariants.map(async (variant) => {
        const head = await worker.env.PICTURES.head(
          pictureKey(row.id, row[`${variant}_sha256`]),
        );
        return {
          id: row.id,
          variant,
          size: head?.size,
          sha256: head?.customMetadata?.sha256,
        };
      }),
    ),
  );

const keysOf = async (id: string) =>
  (
    await worker.env.PICTURES.list({
      prefix: `corpus/${id}/`,
      include: ["customMetadata"],
    })
  ).objects.length;

const counts = async () =>
  Object.fromEntries(
    (
      await all<{ slug: string; photo_count: number }>(
        "SELECT slug, photo_count FROM gallery_filters ORDER BY shown_at",
      )
    ).map((row) => [row.slug, row.photo_count]),
  );

describe("seed", () => {
  it("stores every photo with its pictures and counts, and a second run writes nothing", async () => {
    const first = await seed(worker.env, entries, { budget: 100_000 });
    expect(first).toMatchObject({
      photos: 8,
      added: 8,
      changed: 0,
      unchanged: 0,
      removed: 0,
      picturesWritten: 16,
      picturesKept: 0,
      stopped: false,
    });
    expect(first.rowsWritten).toBeGreaterThan(0);
    const images = await all<{
      id: string;
      large_sha256: string;
      thumb_sha256: string;
      large_bytes: number;
      thumb_bytes: number;
      thumb_width: number;
      thumb_height: number;
      width: number;
      height: number;
    }>("SELECT * FROM images ORDER BY position");
    expect(images.map((image) => image.id).sort()).toEqual(
      entries.map((entry) => entry.photo.id).sort(),
    );
    const stored = await pictureMetadata(images.map((image) => image.id));
    for (const image of images) {
      expect(stored.filter((object) => object.id === image.id)).toEqual([
        {
          id: image.id,
          variant: "thumb",
          size: image.thumb_bytes,
          sha256: image.thumb_sha256,
        },
        {
          id: image.id,
          variant: "large",
          size: image.large_bytes,
          sha256: image.large_sha256,
        },
      ]);
      const covers =
        image.thumb_width >= thumbBox.width &&
        image.thumb_height >= thumbBox.height;
      const whole =
        image.thumb_width === image.width &&
        image.thumb_height === image.height;
      expect(covers || whole).toBe(true);
      expect(
        Math.min(
          image.thumb_width - thumbBox.width,
          image.thumb_height - thumbBox.height,
        ),
      ).toBeLessThanOrEqual(1);
    }
    expect(await counts()).toEqual({
      all: 8,
      skewer: 4,
      noodle: 4,
      dumpling: 0,
      taco: 2,
      "banh-mi": 0,
      "hot-dog": 0,
      pho: 0,
      market: 0,
    });
    expect(await all("SELECT rowid FROM search_fts")).toHaveLength(8);

    const second = await seed(worker.env, entries, { budget: 100_000 });
    expect(second).toMatchObject({
      added: 0,
      changed: 0,
      unchanged: 8,
      removed: 0,
      picturesWritten: 0,
      picturesKept: 16,
      rowsWritten: 0,
      batches: 0,
    });
    expect(await searchDrift(worker.env.DB)).toEqual([]);
  });

  it("stops before its budget, and the next run finishes with what one full run gives", async () => {
    await seed(worker.env, entries, { budget: 100_000 });
    const once = await dump();
    await worker.reset();

    const budget = 100;
    const stray = `corpus/${entries[0]?.photo.id ?? ""}/${"0".repeat(64)}.jpg`;
    await worker.env.PICTURES.put(stray, new Uint8Array([1]), {
      sha256:
        "4bf5122f344554c53bde2ebb8cd2b7e3d1600ad631c385a5d7cce23c7785459a",
      httpMetadata: { contentType: "image/jpeg" },
      customMetadata: {},
    });
    const stopped = await seed(worker.env, entries, {
      budget,
      photosPerBatch: 2,
    });
    expect(stopped.stopped).toBe(true);
    expect(await worker.env.PICTURES.head(stray)).toBeNull();
    expect(stopped.rowsWritten).toBeLessThanOrEqual(budget);
    expect(stopped.added).toBeGreaterThan(0);
    expect(stopped.added).toBeLessThan(8);
    const finished = await seed(worker.env, entries, { budget: 100_000 });
    expect(finished.stopped).toBe(false);
    expect(finished.added + finished.unchanged).toBe(8);
    expect(await dump()).toEqual(once);
  });

  it("still sweeps the bucket when its budget stops it while removing photos", async () => {
    await seed(worker.env, entries, { budget: 100_000 });
    const stray = `corpus/${entries[0]?.photo.id ?? ""}/${"0".repeat(64)}.jpg`;
    await worker.env.PICTURES.put(stray, new Uint8Array([1]), {
      sha256:
        "4bf5122f344554c53bde2ebb8cd2b7e3d1600ad631c385a5d7cce23c7785459a",
      httpMetadata: { contentType: "image/jpeg" },
      customMetadata: {},
    });
    const stopped = await seed(worker.env, entries.slice(0, 4), { budget: 0 });
    expect(stopped).toMatchObject({ stopped: true, removed: 0 });
    expect(await worker.env.PICTURES.head(stray)).toBeNull();
    expect(await counts()).toMatchObject({ all: 8 });
  });

  it("leaves no photo without its pictures when a run dies half way, and the next run finishes", async () => {
    let batches = 0;
    await expect(
      seed(worker.env, entries, {
        budget: 100_000,
        photosPerBatch: 3,
        afterBatch: async () => {
          batches += 1;
          if (batches === 1) throw new Error("stopped by the test");
        },
      }),
    ).rejects.toThrow("stopped by the test");
    const halfway = await all<{ id: string }>("SELECT id FROM images");
    expect(halfway).toHaveLength(3);
    const objects = await pictureMetadata(halfway.map((image) => image.id));
    expect(objects.every((object) => object.sha256 !== undefined)).toBe(true);

    const rest = await seed(worker.env, entries, { budget: 100_000 });
    expect(rest).toMatchObject({ added: 5, unchanged: 3, stopped: false });
    expect(rest.picturesWritten).toBe(10);
    const again = await seed(worker.env, entries, { budget: 100_000 });
    expect(again.rowsWritten).toBe(0);
  });

  it("removes a photo dropped from the manifest, with its pictures, filters, search entry and comments", async () => {
    await seed(worker.env, entries, { budget: 100_000 });
    const [dropped, ...kept] = entries;
    const droppedId = dropped?.photo.id ?? "";
    await worker.env.DB.prepare(
      "INSERT INTO comments (image_id, body, created_at) VALUES (?, 'A test comment', '2026-12-27T10:00:00Z')",
    )
      .bind(droppedId)
      .all();
    const report = await seed(worker.env, kept, { budget: 100_000 });
    const tagsMoved = retagged(entries, kept);
    expect(report).toMatchObject({
      removed: 1,
      picturesRemoved: 2,
      added: 0,
      changed: tagsMoved,
      unchanged: 7 - tagsMoved,
      picturesWritten: 0,
    });
    expect(
      await all("SELECT * FROM image_sources WHERE image_id = ?", droppedId),
    ).toEqual([]);
    expect(await all("SELECT * FROM comments")).toEqual([]);
    expect(await all("SELECT rowid FROM search_fts")).toHaveLength(7);
    expect(await keysOf(droppedId)).toBe(0);
    expect(await counts()).toMatchObject({ all: 7, skewer: 3 });
    expect(await searchDrift(worker.env.DB)).toEqual([]);
  });

  it("updates a changed photo in place, keeps its comments and follows its new labels and caption", async () => {
    await seed(worker.env, entries, { budget: 100_000 });
    const changedRows: ManifestFields[] = fixture.rows.map((row, index) =>
      index === 0
        ? {
            ...row,
            caption: "A noodle stall at night.",
            labels: [labelsOf.noodle, labelsOf.food],
          }
        : row,
    );
    const id = String(fixture.rows[0]?.imageId);
    await worker.env.DB.prepare(
      "INSERT INTO comments (image_id, body, created_at) VALUES (?, 'Still here', '2026-12-27T10:00:00Z')",
    )
      .bind(id)
      .all();
    const changedEntries = await entriesFrom(changedRows, fixture.photosDir);
    const report = await seed(worker.env, changedEntries, { budget: 100_000 });
    const tagsMoved = retagged(entries, changedEntries, id);
    expect(report).toMatchObject({
      added: 0,
      changed: 1 + tagsMoved,
      unchanged: 7 - tagsMoved,
      picturesWritten: 0,
    });
    expect({
      tagsMoved,
      rowsWritten: report.rowsWritten,
      rowsRead: report.rowsRead,
    }).toEqual({
      tagsMoved: 2,
      rowsWritten: 11,
      rowsRead: 68,
    });
    expect(
      await all("SELECT body FROM comments WHERE image_id = ?", id),
    ).toEqual([{ body: "Still here" }]);
    expect(await counts()).toMatchObject({ all: 8, skewer: 3, noodle: 5 });
    const found = await all<{ rowid: number }>(
      "SELECT rowid FROM search_fts WHERE search_fts MATCH 'night'",
    );
    expect(found).toHaveLength(1);
    expect(await searchDrift(worker.env.DB)).toEqual([]);
  });

  it("writes a credit correction that changes only the author and the profile link", async () => {
    await seed(worker.env, entries, { budget: 100_000 });
    const corrected = fixture.rows.map((row, index) =>
      index === 2
        ? {
            ...row,
            author: "Corrected Name",
            authorProfileUrl: "https://www.flickr.com/people/corrected/",
          }
        : row,
    );
    const report = await seed(
      worker.env,
      await entriesFrom(corrected, fixture.photosDir),
      { budget: 100_000 },
    );
    expect(report).toMatchObject({
      changed: 1,
      unchanged: 7,
      picturesWritten: 0,
    });
    const id = String(fixture.rows[2]?.imageId);
    const photo = (await (
      await worker.server.fetch(`/api/photos/${id}`)
    ).json()) as { attribution: Record<string, string> };
    expect(photo.attribution).toMatchObject({
      author: "Corrected Name",
      authorProfileUrl: "https://www.flickr.com/people/corrected/",
    });
  });

  it("moves a photo whose tier changed to its new place, and its comments go with its old rows", async () => {
    await seed(worker.env, entries, { budget: 100_000 });
    const id = String(fixture.rows[0]?.imageId);
    await worker.env.DB.prepare(
      "INSERT INTO comments (image_id, body, created_at) VALUES (?, 'Lost on a move', '2026-12-27T10:00:00Z')",
    )
      .bind(id)
      .all();
    const movedRows = fixture.rows.map((row, index) =>
      index === 0 ? { ...row, tier: 5 } : row,
    );
    const report = await seed(
      worker.env,
      await entriesFrom(movedRows, fixture.photosDir),
      { budget: 100_000 },
    );
    expect(report).toMatchObject({
      added: 0,
      changed: 1,
      unchanged: 7,
      picturesWritten: 0,
    });
    expect(await all("SELECT position FROM images WHERE id = ?", id)).toEqual([
      { position: positionOf(5, id) },
    ]);
    expect(
      await all(
        "SELECT rowid FROM search_fts WHERE rowid = ?",
        positionOf(5, id),
      ),
    ).toHaveLength(1);
    expect(await all("SELECT rowid FROM search_fts")).toHaveLength(8);
    expect(await all("SELECT * FROM comments")).toEqual([]);
    expect(await counts()).toMatchObject({ all: 8, skewer: 4 });
    expect(await searchDrift(worker.env.DB)).toEqual([]);
  });

  it("puts the opening frames first in their order, passes over one not in the stock, and closes up when one leaves", async () => {
    const ids = fixture.rows.map((row) => String(row.imageId));
    const [first, second] = [ids[5] ?? "", ids[2] ?? ""];
    const opening = [first, "f".repeat(16), second];
    const rest = fixture.rows
      .filter((row) => row.imageId !== first && row.imageId !== second)
      .sort(
        (a, b) =>
          positionOf(Number(a.tier), String(a.imageId)) -
          positionOf(Number(b.tier), String(b.imageId)),
      )
      .map((row) => String(row.imageId));
    const order = async () =>
      (
        await all<{ id: string; position: number }>(
          "SELECT id, position FROM images ORDER BY position",
        )
      ).map((row) => row.id);
    await seed(worker.env, entries, { budget: 100_000, opening });
    expect(await order()).toEqual([first, second, ...rest]);
    expect(
      await all(
        "SELECT id, position FROM images WHERE position < 10 ORDER BY position",
      ),
    ).toEqual([
      { id: first, position: 1 },
      { id: second, position: 3 },
    ]);
    await seed(
      worker.env,
      entries.filter((entry) => entry.photo.id !== first),
      { budget: 100_000, opening },
    );
    expect(await order()).toEqual([second, ...rest]);
    expect(await counts()).toMatchObject({ all: 7 });
  });

  it("hands opening places from one photo to another, even one photo a batch", async () => {
    const ids = fixture.rows.map((row) => String(row.imageId));
    const [a, b, c] = [ids[5] ?? "", ids[2] ?? "", ids[0] ?? ""];
    await seed(worker.env, entries, { budget: 100_000, opening: [a, b] });
    const report = await seed(worker.env, entries, {
      budget: 100_000,
      opening: [c, a],
      photosPerBatch: 1,
    });
    expect(report).toMatchObject({ added: 0, changed: 3, unchanged: 5 });
    expect(
      await all(
        "SELECT id, position FROM images WHERE position < 10 ORDER BY position",
      ),
    ).toEqual([
      { id: c, position: 1 },
      { id: a, position: 2 },
    ]);
    expect(await counts()).toMatchObject({ all: 8 });
    expect(await searchDrift(worker.env.DB)).toEqual([]);
  });

  it("shows a reader only photos whose pictures and attribution are stored, while it writes pictures", async () => {
    const shown: number[] = [];
    const readGallery = async () => {
      const page = (await (
        await worker.server.fetch("/api/photos?limit=72")
      ).json()) as {
        filters: { slug: string; count: number }[];
        photos: { id: string; thumb: { src: string } }[];
      };
      expect(page.filters[0]?.count).toBe(page.photos.length);
      for (const photo of page.photos) {
        const thumb = await worker.server.fetch(photo.thumb.src);
        expect(thumb.status).toBe(200);
        await thumb.arrayBuffer();
        const detail = (await (
          await worker.server.fetch(`/api/photos/${photo.id}`)
        ).json()) as {
          attribution: {
            author: string;
            licenseUrl: string;
            landingUrl: string;
          };
        };
        expect(detail.attribution.author).toMatch(/^Author \d+$/);
        expect(detail.attribution.licenseUrl).toBe(
          "https://creativecommons.org/licenses/by/2.0/",
        );
      }
      shown.push(page.photos.length);
    };
    const bucket = worker.env.PICTURES;
    const watched: SeedBucket = {
      list: (options) => bucket.list(options),
      put: async (key, value, options) => {
        await readGallery();
        return bucket.put(key, value, options);
      },
      delete: (keys) => bucket.delete(keys),
    };
    await seed({ DB: worker.env.DB, PICTURES: watched }, entries, {
      budget: 100_000,
      photosPerBatch: 3,
    });
    expect(shown).toEqual([0, 0, 0, 0, 0, 0, 3, 3, 3, 3, 3, 3, 6, 6, 6, 6]);
  });

  it("tags each photo by the classes of tagsAmong when it is given, not by the photos it stores", async () => {
    const stored = [entries[1], entries[3]].filter(
      (entry) => entry !== undefined,
    );
    const among = tagsOf(entries.map((entry) => entry.photo));
    const alone = tagsOf(stored.map((entry) => entry.photo));
    expect(
      stored.filter(
        (entry) => among.get(entry.photo.id) !== alone.get(entry.photo.id),
      ),
    ).toHaveLength(1);
    await seed(worker.env, stored, {
      budget: 100_000,
      tagsAmong: entries.map((entry) => entry.photo),
    });
    expect(
      await all<{ id: string; tag: string }>(
        "SELECT id, tag FROM images ORDER BY id",
      ),
    ).toEqual(
      stored
        .map((entry) => ({
          id: entry.photo.id,
          tag: among.get(entry.photo.id),
        }))
        .sort((a, b) => (a.id < b.id ? -1 : 1)),
    );
  });

  it("writes fewer rows per photo than the bound its budget check assumes", async () => {
    const report = await seed(worker.env, entries, {
      budget: 100_000,
      photosPerBatch: 1,
    });
    expect(report.mostRowsPerPhoto).toBeGreaterThan(0);
    expect(report.mostRowsPerPhoto).toBeLessThanOrEqual(
      firstPhotoCostBound / 2,
    );
  });
});

describe("a photo whose file is missing", () => {
  it("is named, and its photo is not given to the seed", async () => {
    const { photos } = readManifest(
      fixture.rows.map((row) => JSON.stringify(row)).join("\n"),
    );
    const missing = photos[2];
    const dir = mkdtempSync(join(tmpdir(), "contact-sheet-missing-"));
    try {
      const { entries: found, problems } = await entriesOf(photos, dir);
      expect(found).toEqual([]);
      expect(problems[2]).toBe(
        `line 3: photos/${missing?.id}.jpg is missing from the data folder`,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("stops the seed command before it opens the database", () => {
    const dir = mkdtempSync(join(tmpdir(), "contact-sheet-empty-"));
    try {
      const run = spawnSync(process.execPath, ["seed/cli.ts", "--data", dir], {
        encoding: "utf8",
        env: { ...process.env, NO_COLOR: "1" },
      });
      expect(run.status).toBe(1);
      expect(run.stdout).toBe("");
      const lines = run.stderr.trim().split("\n");
      expect(lines[0]).toBe("The seed wrote nothing. 3,850 problems:");
      expect(lines).toHaveLength(3851);
      expect(lines[1]).toMatch(
        /^- line \d+: photos\/[0-9a-f]{16}\.jpg is missing from the data folder$/,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("is reported when a file changed after the manifest was written", async () => {
    const changed = await fixtureData(1);
    try {
      const photo = readManifest(
        JSON.stringify({ ...changed.rows[0], sha256: "0".repeat(64) }),
      ).photos;
      const { problems } = await entriesOf(photo, changed.photosDir);
      expect(problems).toEqual([
        `line 1: photos/${String(changed.rows[0]?.imageId)}.jpg does not match the manifest's sha256`,
      ]);
    } finally {
      rmSync(changed.dataDir, { recursive: true, force: true });
    }
  });
});

describe("the seed command", () => {
  it("refuses a budget smaller than one batch can need, and says why", () => {
    const dir = mkdtempSync(join(tmpdir(), "contact-sheet-budget-"));
    try {
      const run = spawnSync(
        process.execPath,
        ["seed/cli.ts", "--data", dir, "--budget", "1999"],
        { encoding: "utf8", env: { ...process.env, NO_COLOR: "1" } },
      );
      expect(run.status).toBe(2);
      expect(run.stderr.trim()).toBe(
        "--budget must be at least 2,000: a batch holds up to 50 photos, each assumed to cost up to 40 rows written, so a smaller budget could never write one.",
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
