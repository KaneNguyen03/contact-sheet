import { readFileSync } from "node:fs";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { keywordSearch } from "../evals/harness/keyword.ts";
import { evalSeed, loadGolden } from "../evals/harness/harness.ts";
import {
  rebuildImageSources,
  rowsReadByRoute,
  searchDrift,
  startWorker,
} from "./fixtures.ts";
import { readHeldOut, readManifest, seedable } from "./manifest.ts";
import {
  seed,
  type SeedBucket,
  type SeedEntry,
  type StoredPicture,
} from "./store.ts";

let worker: Awaited<ReturnType<typeof startWorker>>;

beforeAll(async () => {
  worker = await startWorker();
});

afterAll(async () => {
  await worker.server.close();
});

const memoryBucket = (): SeedBucket => {
  const objects = new Map<string, StoredPicture>();
  return {
    list: async () => ({ objects: [...objects.values()], truncated: false }),
    put: async (key, value, options) => {
      objects.set(key, {
        key,
        size: value.byteLength,
        customMetadata: options.customMetadata,
      });
    },
    delete: async (keys) => {
      for (const key of keys) objects.delete(key);
    },
  };
};

describe("a full seed of the committed manifest", () => {
  it("writes the measured number of D1 rows, index and trigger rows included, and nothing the second time", async () => {
    const manifest = readManifest(
      readFileSync("docs/data/manifest.jsonl", "utf8"),
    );
    const heldOut = readHeldOut(
      readFileSync("evals/golden/data/held-out-photos.txt", "utf8"),
    );
    const standIn = new Uint8Array(
      await sharp({
        create: { width: 4, height: 3, channels: 3, background: "#808080" },
      })
        .jpeg()
        .toBuffer(),
    );
    const entries: SeedEntry[] = seedable(manifest.photos, heldOut.ids).map(
      (photo) => ({
        photo,
        bytes: standIn.byteLength,
        read: async () => standIn,
      }),
    );
    const bindings = { DB: worker.env.DB, PICTURES: memoryBucket() };

    const first = await seed(bindings, entries, { budget: 100_000 });
    expect(first).toMatchObject({
      photos: 3850,
      added: 3850,
      batches: 77,
      stopped: false,
    });
    expect({
      rowsWritten: first.rowsWritten,
      rowsRead: first.rowsRead,
      mostRowsPerPhoto: first.mostRowsPerPhoto,
    }).toEqual({
      rowsWritten: 26_738,
      rowsRead: 221_089,
      mostRowsPerPhoto: 8,
    });

    const second = await seed(bindings, entries, { budget: 100_000 });
    expect(second).toMatchObject({
      unchanged: 3850,
      rowsWritten: 0,
      batches: 0,
    });
    expect(second.rowsRead).toBe(11_550);
    expect(await searchDrift(worker.env.DB)).toEqual([]);
  }, 600_000);

  it("answers every text query of the golden set with the photos the eval harness ranks, in its order", async () => {
    const golden = await loadGolden(process.cwd());
    const harness = keywordSearch(golden.corpus, evalSeed);
    const texts = [
      ...new Set(
        golden.queries.flatMap((query) =>
          query.text !== undefined && query.queryImageId === undefined
            ? [query.text]
            : [],
        ),
      ),
    ];
    worker.server.clearLogs();
    const differing: string[] = [];
    const totals: number[] = [];
    for (const text of texts) {
      const response = await worker.server.fetch(
        `/api/search?q=${encodeURIComponent(text)}&limit=10`,
      );
      const body = (await response.json()) as {
        total: number;
        photos: { id: string }[];
      };
      totals.push(body.total);
      const expected = (await harness.search({ text })).map(
        (photo) => photo.imageId,
      );
      if (
        JSON.stringify(body.photos.map((photo) => photo.id)) !==
        JSON.stringify(expected)
      ) {
        differing.push(text);
      }
      if (body.photos.some((photo) => golden.heldOut.has(photo.id))) {
        differing.push(`${text} (a held-out photo)`);
      }
    }
    expect(texts.length).toBeGreaterThan(590);
    expect(differing).toEqual([]);
    const reads = rowsReadByRoute(worker.server.getLogs()).search ?? [];
    expect(reads).toEqual(totals.map((total) => (total ? 4 * total : 1)));
    const sorted = [...reads].sort((a, b) => a - b);
    expect({
      searches: sorted.length,
      median: sorted[Math.floor(sorted.length / 2)],
      ninetiethPercentile: sorted[Math.floor(sorted.length * 0.9)],
      most: sorted.at(-1),
    }).toEqual({
      searches: 600,
      median: 540,
      ninetiethPercentile: 6952,
      most: 12016,
    });
  }, 600_000);

  it("keeps every photo, comment, filter row and search row through the rebuild a wider origin check needs", async () => {
    const db = worker.env.DB;
    await db.batch(
      [
        ["'Seen at the night market.'", "NULL", 600],
        ["'Same stall, other day.'", "'2026-12-27T11:00:00Z'", 400],
      ].map(([body, removed, count]) =>
        db.prepare(
          `INSERT INTO comments (image_id, body, created_at, removed_at)
           SELECT id, ${body}, '2026-12-27T10:00:00Z', ${removed} FROM images ORDER BY position LIMIT ${count}`,
        ),
      ),
    );
    const dump = async () =>
      Object.fromEntries(
        await Promise.all(
          [
            "SELECT * FROM image_sources ORDER BY image_id",
            "SELECT * FROM images ORDER BY position",
            "SELECT * FROM image_filters ORDER BY filter, position",
            "SELECT * FROM gallery_filters ORDER BY shown_at",
            "SELECT * FROM comments ORDER BY id",
            "SELECT rowid, title, caption, comments FROM search_fts ORDER BY rowid",
          ].map(async (query) => [
            query,
            (await db.prepare(query).all()).results,
          ]),
        ),
      );
    const before = await dump();
    expect(before["SELECT * FROM comments ORDER BY id"]).toHaveLength(1000);

    const results = await rebuildImageSources(db, ["open-images-v7", "upload"]);
    expect(await dump()).toEqual(before);
    expect(
      (await db.prepare("PRAGMA foreign_key_check").all()).results,
    ).toEqual([]);
    expect({
      rowsWritten: results.reduce(
        (sum, result) => sum + result.meta.rows_written,
        0,
      ),
      rowsRead: results.reduce((sum, result) => sum + result.meta.rows_read, 0),
    }).toEqual({ rowsWritten: 54_655, rowsRead: 404_850 });
    const table = await db
      .prepare("SELECT sql FROM sqlite_master WHERE name = 'image_sources'")
      .all<{ sql: string }>();
    expect(table.results[0]?.sql).toContain(
      "CHECK (origin IN ('open-images-v7', 'upload'))",
    );
    expect(await searchDrift(worker.env.DB)).toEqual([]);
  }, 600_000);
});
