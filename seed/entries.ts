import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { SeedPhoto } from "./manifest.ts";
import { sha256Of } from "./pictures.ts";
import type { SeedEntry } from "./store.ts";

/** Pairs each photo with its file in the photos folder; a missing or changed file is a problem. */
export async function entriesOf(
  photos: readonly SeedPhoto[],
  photosDir: string,
): Promise<{ entries: SeedEntry[]; problems: string[] }> {
  const entries: SeedEntry[] = [];
  const problems: string[] = [];
  for (const photo of photos) {
    const name = `photos/${photo.id}.jpg`;
    const path = join(photosDir, `${photo.id}.jpg`);
    const data = await readFile(path).catch(() => undefined);
    if (!data) {
      problems.push(
        `line ${photo.line}: ${name} is missing from the data folder`,
      );
    } else if (sha256Of(data) !== photo.sha256) {
      problems.push(
        `line ${photo.line}: ${name} does not match the manifest's sha256`,
      );
    } else {
      entries.push({
        photo,
        bytes: data.byteLength,
        read: async () => new Uint8Array(await readFile(path)),
      });
    }
  }
  return { entries, problems };
}
