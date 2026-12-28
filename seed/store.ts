import {
  pictureKey,
  pictureVariants,
  sha256Pattern,
} from "../worker/catalogue.ts";
import type { SeedPhoto } from "./manifest.ts";
import { makeThumb, thumbRecipe } from "./pictures.ts";
import {
  imageColumns,
  rowsOf,
  sourceColumns,
  tagsOf,
  type ImageRow,
  type PictureFacts,
  type SourceRow,
} from "./rows.ts";

interface D1Meta {
  readonly rows_read: number;
  readonly rows_written: number;
}

/** The part of a D1 prepared statement the seed uses. */
export interface SeedStatement {
  bind(...values: unknown[]): SeedStatement;
  all<Row>(): Promise<{ results: Row[]; meta: D1Meta }>;
}

/** The part of a D1 binding the seed uses. */
export interface SeedDatabase {
  prepare(query: string): SeedStatement;
  batch(statements: SeedStatement[]): Promise<{ meta: D1Meta }[]>;
}

/** A stored picture as an R2 listing describes it. */
export interface StoredPicture {
  readonly key: string;
  readonly size: number;
  readonly customMetadata?: Record<string, string>;
}

/** The part of an R2 binding the seed uses. */
export interface SeedBucket {
  list(options: {
    prefix: string;
    cursor?: string;
    include: ["customMetadata"];
  }): Promise<{
    objects: StoredPicture[];
    truncated: boolean;
    cursor?: string;
  }>;
  put(
    key: string,
    value: Uint8Array,
    options: {
      sha256: string;
      httpMetadata: { contentType: string };
      customMetadata: Record<string, string>;
    },
  ): Promise<unknown>;
  delete(keys: string[]): Promise<void>;
}

/** The bindings named in `wrangler.jsonc`. */
export interface SeedBindings {
  readonly DB: SeedDatabase;
  readonly PICTURES: SeedBucket;
}

/** A photo to seed and how to read its large picture, already checked against its hash. */
export interface SeedEntry {
  readonly photo: SeedPhoto;
  readonly bytes: number;
  readonly read: () => Promise<Uint8Array>;
}

/** How a run is bounded: `budget` is the rows it may write; it stops before a batch that could pass it. */
export interface SeedOptions {
  readonly budget: number;
  readonly photosPerBatch?: number;
  readonly afterBatch?: () => Promise<void>;
}

export interface SeedReport {
  photos: number;
  added: number;
  changed: number;
  unchanged: number;
  removed: number;
  picturesWritten: number;
  picturesKept: number;
  picturesRemoved: number;
  rowsWritten: number;
  rowsRead: number;
  batches: number;
  mostRowsPerPhoto: number;
  stopped: boolean;
}

/** Rows written per photo assumed before any batch is measured; a test keeps it at least twice the real cost. */
export const firstPhotoCostBound = 40;

export const picturePrefix = "corpus/";

type Row = Record<string, string | number>;

const placeColumns = new Set(["position"]);
type Stored = { source: SourceRow; image: ImageRow | undefined };

const sameRow = (a: Row, b: Row, columns: readonly string[]) =>
  columns.every((column) => a[column] === b[column]);

const picked = (rows: readonly Row[], columns: readonly string[]) =>
  JSON.stringify(
    rows.map((row) =>
      Object.fromEntries(columns.map((column) => [column, row[column]])),
    ),
  );

const fromJson = (columns: readonly string[], value = "value") =>
  columns.map((column) => `json_extract(${value}, '$.${column}')`).join(", ");

async function readStored(db: SeedDatabase) {
  const result = await db
    .prepare(
      `SELECT ${sourceColumns.map((column) => `s.${column}`).join(", ")},
              ${imageColumns.map((column) => `i.${column} AS i_${column}`).join(", ")}
       FROM image_sources s LEFT JOIN images i ON i.id = s.image_id
       WHERE s.origin = 'open-images-v7'`,
    )
    .all<Record<string, string | number | null>>();
  const stored = new Map<string, Stored>();
  for (const row of result.results) {
    const source = Object.fromEntries(
      sourceColumns.map((column) => [column, row[column]]),
    ) as SourceRow;
    const image =
      row.i_position === null
        ? undefined
        : (Object.fromEntries(
            imageColumns.map((column) => [column, row[`i_${column}`]]),
          ) as ImageRow);
    stored.set(String(row.image_id), { source, image });
  }
  return { stored, rowsRead: result.meta.rows_read };
}

async function listPictures(bucket: SeedBucket) {
  const pictures = new Map<string, StoredPicture>();
  let cursor: string | undefined;
  do {
    const page = await bucket.list({
      prefix: picturePrefix,
      include: ["customMetadata"],
      ...(cursor ? { cursor } : {}),
    });
    for (const object of page.objects) pictures.set(object.key, object);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return pictures;
}

interface PicturePlan {
  readonly facts: PictureFacts;
  readonly writes: {
    key: string;
    data: Uint8Array;
    sha256: string;
    metadata: Record<string, string>;
  }[];
}

async function planPictures(
  pictures: ReadonlyMap<string, StoredPicture>,
  entry: SeedEntry,
): Promise<PicturePlan> {
  const { photo } = entry;
  const largeKey = pictureKey(photo.id, "large");
  const thumbKey = pictureKey(photo.id, "thumb");
  const writes: PicturePlan["writes"] = [];
  let large: Uint8Array | undefined;
  const readLarge = async () => (large ??= await entry.read());
  const storedLarge = pictures.get(largeKey);
  if (
    storedLarge?.customMetadata?.sha256 !== photo.sha256 ||
    storedLarge.size !== entry.bytes
  ) {
    writes.push({
      key: largeKey,
      data: await readLarge(),
      sha256: photo.sha256,
      metadata: { sha256: photo.sha256 },
    });
  }
  const source = `${photo.sha256}:${thumbRecipe}`;
  const storedThumb = pictures.get(thumbKey);
  const kept = storedThumb?.customMetadata;
  let thumb =
    kept?.source === source &&
    sha256Pattern.test(kept.sha256 ?? "") &&
    Number(kept.width) > 0 &&
    Number(kept.height) > 0
      ? {
          sha256: kept.sha256 as string,
          bytes: storedThumb?.size ?? 0,
          width: Number(kept.width),
          height: Number(kept.height),
        }
      : undefined;
  if (!thumb) {
    const made = await makeThumb(await readLarge());
    thumb = {
      sha256: made.sha256,
      bytes: made.bytes,
      width: made.width,
      height: made.height,
    };
    writes.push({
      key: thumbKey,
      data: made.data,
      sha256: made.sha256,
      metadata: {
        sha256: made.sha256,
        source,
        width: String(made.width),
        height: String(made.height),
      },
    });
  }
  return {
    facts: { large: { sha256: photo.sha256, bytes: entry.bytes }, thumb },
    writes,
  };
}

interface RowPlan {
  readonly wanted: { source: SourceRow; image: ImageRow };
  readonly stored: Stored | undefined;
}

function statementsFor(
  db: SeedDatabase,
  plans: readonly RowPlan[],
): SeedStatement[] {
  const moved = plans.filter(
    (plan) =>
      plan.stored?.image &&
      plan.stored.image.position !== plan.wanted.image.position,
  );
  const fresh = (plan: RowPlan) => !plan.stored || moved.includes(plan);
  const insertSources = plans.filter(fresh).map((plan) => plan.wanted.source);
  const updateSources = plans
    .filter(
      (plan) =>
        !fresh(plan) &&
        !sameRow(plan.stored?.source ?? {}, plan.wanted.source, sourceColumns),
    )
    .map((plan) => plan.wanted.source);
  const insertImages = plans
    .filter((plan) => fresh(plan) || !plan.stored?.image)
    .map((plan) => plan.wanted.image);
  const updateImages = plans
    .filter(
      (plan) =>
        !fresh(plan) &&
        plan.stored?.image &&
        !sameRow(plan.stored.image, plan.wanted.image, imageColumns),
    )
    .map((plan) => plan.wanted.image);
  const insert = (
    table: string,
    columns: readonly string[],
    rows: readonly Row[],
  ) =>
    db
      .prepare(
        `INSERT INTO ${table} (${columns.join(", ")}) SELECT ${fromJson(columns)} FROM json_each(?1)`,
      )
      .bind(picked(rows, columns));
  const update = (
    table: string,
    columns: readonly string[],
    key: string,
    rows: readonly Row[],
  ) => {
    const changing = columns.filter(
      (column) => column !== key && !placeColumns.has(column),
    );
    return db
      .prepare(
        `UPDATE ${table} SET ${changing.map((column) => `${column} = json_extract(j.value, '$.${column}')`).join(", ")}
         FROM json_each(?1) AS j WHERE ${table}.${key} = json_extract(j.value, '$.${key}')`,
      )
      .bind(picked(rows, columns));
  };
  return [
    ...(moved.length
      ? [
          db
            .prepare(
              "DELETE FROM image_sources WHERE image_id IN (SELECT value FROM json_each(?1))",
            )
            .bind(
              JSON.stringify(moved.map((plan) => plan.wanted.source.image_id)),
            ),
        ]
      : []),
    ...(insertSources.length
      ? [insert("image_sources", sourceColumns, insertSources)]
      : []),
    ...(updateSources.length
      ? [update("image_sources", sourceColumns, "image_id", updateSources)]
      : []),
    ...(insertImages.length
      ? [insert("images", imageColumns, insertImages)]
      : []),
    ...(updateImages.length
      ? [update("images", imageColumns, "id", updateImages)]
      : []),
  ];
}

const isUnchanged = (plan: RowPlan) =>
  Boolean(
    plan.stored?.image &&
    sameRow(plan.stored.source, plan.wanted.source, sourceColumns) &&
    sameRow(plan.stored.image, plan.wanted.image, imageColumns),
  );

/**
 * Brings the database and the bucket to the photos given: pictures first,
 * then each batch of photos' rows in one transaction, so a reader never sees
 * a row whose pictures are missing. Unchanged photos cost no write.
 */
export async function seed(
  bindings: SeedBindings,
  entries: readonly SeedEntry[],
  options: SeedOptions,
): Promise<SeedReport> {
  const { DB: db, PICTURES: bucket } = bindings;
  const photosPerBatch = options.photosPerBatch ?? 50;
  const report: SeedReport = {
    photos: entries.length,
    added: 0,
    changed: 0,
    unchanged: 0,
    removed: 0,
    picturesWritten: 0,
    picturesKept: 0,
    picturesRemoved: 0,
    rowsWritten: 0,
    rowsRead: 0,
    batches: 0,
    mostRowsPerPhoto: 0,
    stopped: false,
  };
  const { stored, rowsRead } = await readStored(db);
  report.rowsRead += rowsRead;
  const pictures = await listPictures(bucket);
  const costBound = () =>
    Math.max(firstPhotoCostBound, 2 * report.mostRowsPerPhoto);
  const fits = (photos: number) =>
    report.rowsWritten + photos * costBound() <= options.budget;
  const run = async (statements: SeedStatement[], photos: number) => {
    const results = await db.batch(statements);
    const cost = results.reduce(
      (sum, result) => sum + result.meta.rows_written,
      0,
    );
    report.rowsWritten += cost;
    report.rowsRead += results.reduce(
      (sum, result) => sum + result.meta.rows_read,
      0,
    );
    report.batches += 1;
    report.mostRowsPerPhoto = Math.max(
      report.mostRowsPerPhoto,
      Math.ceil(cost / photos),
    );
    await options.afterBatch?.();
  };

  const wanted = new Set(entries.map((entry) => entry.photo.id));
  const gone = [...stored.keys()].filter((id) => !wanted.has(id));
  for (let start = 0; start < gone.length; start += photosPerBatch) {
    const ids = gone.slice(start, start + photosPerBatch);
    if (!fits(ids.length)) {
      report.stopped = true;
      return report;
    }
    await run(
      [
        db
          .prepare(
            "DELETE FROM image_sources WHERE image_id IN (SELECT value FROM json_each(?1))",
          )
          .bind(JSON.stringify(ids)),
      ],
      ids.length,
    );
    const keys = ids.flatMap((id) =>
      pictureVariants.map((variant) => pictureKey(id, variant)),
    );
    await bucket.delete(keys);
    report.removed += ids.length;
    report.picturesRemoved += keys.length;
  }

  const tags = tagsOf(entries.map((entry) => entry.photo));
  for (let start = 0; start < entries.length; start += photosPerBatch) {
    const chunk = entries.slice(start, start + photosPerBatch);
    const plans: (RowPlan & { pictures: PicturePlan })[] = [];
    for (const entry of chunk) {
      const picturePlan = await planPictures(pictures, entry);
      plans.push({
        pictures: picturePlan,
        wanted: rowsOf(
          entry.photo,
          tags.get(entry.photo.id) ?? "",
          picturePlan.facts,
        ),
        stored: stored.get(entry.photo.id),
      });
    }
    const changing = plans.filter((plan) => !isUnchanged(plan));
    if (changing.length && !fits(changing.length)) {
      report.stopped = true;
      return report;
    }
    const writes = plans.flatMap((plan) => plan.pictures.writes);
    await Promise.all(
      writes.map((write) =>
        bucket.put(write.key, write.data, {
          sha256: write.sha256,
          httpMetadata: { contentType: "image/jpeg" },
          customMetadata: write.metadata,
        }),
      ),
    );
    report.picturesWritten += writes.length;
    report.picturesKept +=
      plans.length * pictureVariants.length - writes.length;
    for (const plan of plans) {
      if (isUnchanged(plan)) report.unchanged += 1;
      else if (plan.stored?.image) report.changed += 1;
      else report.added += 1;
    }
    if (changing.length)
      await run(statementsFor(db, changing), changing.length);
  }
  return report;
}
