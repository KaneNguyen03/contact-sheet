import { readFileSync } from "node:fs";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startWorker } from "./fixtures.ts";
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
      rowsRead: 217_239,
      mostRowsPerPhoto: 8,
    });

    const second = await seed(bindings, entries, { budget: 100_000 });
    expect(second).toMatchObject({
      unchanged: 3850,
      rowsWritten: 0,
      batches: 0,
    });
    expect(second.rowsRead).toBe(7700);
  });
});
