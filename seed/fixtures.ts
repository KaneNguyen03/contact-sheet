import { createHash } from "node:crypto";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { createTestHarness, experimental_readRawConfig } from "wrangler";
import { ccBy20 } from "../ingest/theme.ts";
import { entriesOf } from "./entries.ts";
import { readManifest } from "./manifest.ts";
import type {
  SeedBindings,
  SeedBucket,
  SeedEntry,
  StoredPicture,
} from "./store.ts";

/** The bindings as tests use them: the seed's, and a picture's head. */
export interface WorkerBindings extends SeedBindings {
  readonly PICTURES: SeedBucket & {
    head(key: string): Promise<StoredPicture | null>;
  };
}

/** The committed Worker configuration without its static assets, which tests do not serve. */
export function workerConfig() {
  const { rawConfig } = experimental_readRawConfig({
    config: "wrangler.jsonc",
  });
  return Object.fromEntries(
    Object.entries(rawConfig).filter(([key]) => key !== "assets"),
  );
}

/** Starts the Worker on the local runtime with an empty, migrated database and bucket. */
export async function startWorker() {
  const server = createTestHarness({ workers: [{ config: workerConfig() }] });
  await server.listen();
  const worker = server.getWorker();
  await worker.applyD1Migrations("DB");
  const env = (await worker.getEnv()) as WorkerBindings;
  const reset = async () => {
    await server.reset();
    await server.listen();
    await worker.applyD1Migrations("DB");
    Object.assign(env, await worker.getEnv());
    server.clearLogs();
  };
  return { server, worker, env, reset };
}

export const labelsOf = {
  skewer: { id: "/m/01kfp5", name: "Skewer" },
  noodle: { id: "/m/0mfnf", name: "Noodle" },
  taco: { id: "/m/07crc", name: "Taco" },
  food: { id: "/m/02wbm", name: "Food" },
  streetFood: { id: "/m/05xnqg", name: "Street food" },
  blue: { id: "/m/01g5v", name: "Blue" },
} as const;

const fixtureId = (index: number) =>
  createHash("sha256").update(`fixture:${index}`).digest("hex").slice(0, 16);

const shapes = [
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 448, height: 327 },
  { width: 1600, height: 800 },
] as const;

const labelSets = [
  [labelsOf.skewer, labelsOf.food, labelsOf.streetFood],
  [labelsOf.noodle, labelsOf.food],
  [labelsOf.taco, labelsOf.food, labelsOf.blue],
  [labelsOf.skewer, labelsOf.noodle, labelsOf.food],
] as const;

/** A manifest row as the ingestion writes it, before its file is known. */
export type ManifestFields = Record<string, unknown>;

/** Writes small photos into a new data folder and returns their manifest rows. */
export async function fixtureData(count: number) {
  const dataDir = await mkdtemp(join(tmpdir(), "contact-sheet-seed-"));
  const photosDir = join(dataDir, "photos");
  await mkdir(photosDir);
  const rows: ManifestFields[] = [];
  for (let index = 0; index < count; index += 1) {
    const id = fixtureId(index);
    const shape = shapes[index % shapes.length] ?? shapes[0];
    const data = await sharp({
      create: {
        ...shape,
        channels: 3,
        background: {
          r: (index * 53) % 256,
          g: (index * 101) % 256,
          b: (index * 197) % 256,
        },
      },
    })
      .jpeg({ quality: 85 })
      .toBuffer();
    await writeFile(join(photosDir, `${id}.jpg`), data);
    rows.push({
      imageId: id,
      split: "test",
      tier: 1 + (index % 5),
      originalUrl: `https://farm1.staticflickr.com/${index}/photo_o.jpg`,
      landingUrl: `https://www.flickr.com/photos/someone/${index}`,
      author: `Author ${index}`,
      authorProfileUrl: "https://www.flickr.com/people/someone/",
      licenseName: ccBy20.name,
      licenseUrl: ccBy20.url,
      title: `Stall ${index}`,
      caption: `In this image we can see food number ${index} on a grill.`,
      captionAnnotatorId: 7,
      rotation: index % 4 === 1 ? 90 : 0,
      labels: labelSets[index % labelSets.length],
      ...shape,
      file: `${id}.jpg`,
      sha256: createHash("sha256").update(data).digest("hex"),
    });
  }
  return { dataDir, photosDir, rows };
}

export const manifestText = (rows: readonly ManifestFields[]) =>
  rows.map((row) => JSON.stringify(row)).join("\n") + "\n";

/** Reads fixture rows the way the seed command does and fails on any problem. */
export async function entriesFrom(
  rows: readonly ManifestFields[],
  photosDir: string,
): Promise<SeedEntry[]> {
  const manifest = readManifest(manifestText(rows));
  const files = await entriesOf(manifest.photos, photosDir);
  const problems = [...manifest.problems, ...files.problems];
  if (problems.length) throw new Error(problems.join("\n"));
  return files.entries;
}

/** Sums one numeric field of the Worker's structured `d1` log lines, by route. */
export function rowsReadByRoute(logs: readonly { message: string }[]) {
  const byRoute: Record<string, number[]> = {};
  for (const { message } of logs) {
    if (!message.startsWith('{"event":"d1"')) continue;
    const line = JSON.parse(message) as { route: string; rowsRead: number };
    (byRoute[line.route] ??= []).push(line.rowsRead);
  }
  return byRoute;
}

/**
 * Rebuilds `image_sources` with a wider origin check, the way a later
 * migration must: the photos, comments and their filter and search rows are
 * kept by copying images and comments aside and inserting them again.
 */
export async function rebuildImageSources(
  db: SeedBindings["DB"],
  origins: readonly string[],
) {
  const table = await db
    .prepare("SELECT sql FROM sqlite_master WHERE name = 'image_sources'")
    .all<{ sql: string }>();
  const create = (table.results[0]?.sql ?? "")
    .replace("CREATE TABLE image_sources", "CREATE TABLE image_sources_new")
    .replace(
      "CHECK (origin = 'open-images-v7')",
      `CHECK (origin IN (${origins.map((origin) => `'${origin}'`).join(", ")}))`,
    );
  return db.batch(
    [
      create,
      "INSERT INTO image_sources_new SELECT * FROM image_sources",
      "CREATE TABLE images_copy AS SELECT * FROM images",
      "CREATE TABLE comments_copy AS SELECT * FROM comments",
      "DELETE FROM image_filters",
      "DROP TABLE image_sources",
      "ALTER TABLE image_sources_new RENAME TO image_sources",
      "INSERT INTO images SELECT * FROM images_copy",
      "INSERT INTO comments SELECT * FROM comments_copy",
      "DROP TABLE images_copy",
      "DROP TABLE comments_copy",
    ].map((statement) => db.prepare(statement)),
  );
}

/**
 * Where `search_fts` and the rows it is kept from disagree: a photo whose
 * search row is missing or holds another title, caption or set of shown
 * comments, and a search row for no photo. The triggers keep them equal;
 * nothing else checks it, so tests call this after every kind of write.
 */
export async function searchDrift(db: SeedBindings["DB"]) {
  const { results } = await db
    .prepare(
      `SELECT 'photo ' || i.id AS drift FROM images i
       LEFT JOIN search_fts s ON s.rowid = i.position
       WHERE s.rowid IS NULL
          OR s.title IS NOT i.title
          OR s.caption IS NOT i.caption
          OR s.comments IS NOT (
            SELECT coalesce(group_concat(body, char(10)), '') FROM comments
            WHERE image_id = i.id AND removed_at IS NULL
          )
       UNION ALL
       SELECT 'search row ' || rowid FROM search_fts
       WHERE rowid NOT IN (SELECT position FROM images)`,
    )
    .all<{ drift: string }>();
  return results.map((row) => row.drift);
}
