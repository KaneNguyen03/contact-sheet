import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { getPlatformProxy } from "wrangler";
import {
  readHeldOut,
  readManifest,
  seedable,
  type SeedPhoto,
} from "../../seed/manifest.ts";
import { sha256Of } from "../../seed/pictures.ts";
import { seed, type SeedBindings, type SeedEntry } from "../../seed/store.ts";

const repository = resolve(import.meta.dirname, "../..");
const pictures = join(repository, "docs/design/mockups/photos");

const { values } = parseArgs({
  options: { "persist-to": { type: "string", default: ".wrangler/state" } },
});

const manifest = readManifest(
  await readFile(join(repository, "docs/data/manifest.jsonl"), "utf8"),
);
const heldOut = readHeldOut(
  await readFile(
    join(repository, "evals/golden/data/held-out-photos.txt"),
    "utf8",
  ),
);
const collection = seedable(manifest.photos, heldOut.ids);
const committed = new Set(
  (await readdir(pictures))
    .filter((name) => name.endsWith(".jpg"))
    .map((name) => name.slice(0, -".jpg".length)),
);

async function entryOf(photo: SeedPhoto): Promise<SeedEntry> {
  const data = new Uint8Array(
    await readFile(join(pictures, `${photo.id}.jpg`)),
  );
  const { width = 0, height = 0 } = await sharp(data).metadata();
  return {
    photo: { ...photo, sha256: sha256Of(data), width, height },
    bytes: data.byteLength,
    read: async () => data,
  };
}

const entries = await Promise.all(
  collection.filter((photo) => committed.has(photo.id)).map(entryOf),
);
const proxy = await getPlatformProxy<SeedBindings>({
  configPath: join(repository, "wrangler.jsonc"),
  persist: { path: join(resolve(String(values["persist-to"])), "v3") },
  remoteBindings: false,
});
try {
  const report = await seed(proxy.env, entries, {
    budget: 100_000,
    tagsAmong: collection,
  });
  console.log(
    `Seeded ${report.photos} photos for the browser checks: ${report.added} added, ${report.changed} changed, ${report.removed} removed; ${report.picturesWritten} pictures written.`,
  );
} finally {
  await proxy.dispose();
}
