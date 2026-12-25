import { createHash, type Hash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { csvRecords, fields, firstField } from "./csv.ts";

/** Open Images splits that have Localized Narratives captions. */
export const splits = ["validation", "test", "train"] as const;

/** One Open Images split. */
export type Split = (typeof splits)[number];

/** Sent with every request to the dataset and photo hosts. */
export const userAgent =
  "open-images-subset-ingest/1.0 (one-off dataset download; Node.js)";

const openImages = "https://storage.googleapis.com/openimages";
const narratives =
  "https://storage.googleapis.com/localized-narratives/annotations";

const classDescriptionsUrl = `${openImages}/v7/oidv7-class-descriptions.csv`;

const splitUrls: Record<
  Split,
  { captions: string; labels: string; images: string }
> = {
  validation: {
    captions: `${narratives}/open_images_validation_captions.jsonl`,
    labels: `${openImages}/v7/oidv7-val-annotations-human-imagelabels.csv`,
    images: `${openImages}/2018_04/validation/validation-images-with-rotation.csv`,
  },
  test: {
    captions: `${narratives}/open_images_test_captions.jsonl`,
    labels: `${openImages}/v7/oidv7-test-annotations-human-imagelabels.csv`,
    images: `${openImages}/2018_04/test/test-images-with-rotation.csv`,
  },
  train: {
    captions: `${narratives}/open_images_train_v6_captions.jsonl`,
    labels: `${openImages}/v7/oidv7-train-annotations-human-imagelabels.csv`,
    images: `${openImages}/v6/oidv6-train-images-with-labels-with-rotation.csv`,
  },
};

/** Local file names of the source files, inside the sources folder. */
export const sourceFiles = {
  classDescriptions: "class-descriptions.csv",
  captions: (split: Split) => `${split}-captions.jsonl`,
  labels: (split: Split) => `${split}-positive-labels.csv`,
  images: (split: Split) => `${split}-images.csv`,
  record: "sources.json",
} as const;

/** What was read from one published file, and what was kept of it. */
export interface SourceRecord {
  readonly url: string;
  readonly file: string;
  readonly bytes: number;
  readonly md5: string;
  readonly keptLines: number;
}

class CountingHash extends Transform {
  bytes = 0;
  readonly hash: Hash = createHash("md5");

  override _transform(
    chunk: Buffer,
    _encoding: BufferEncoding,
    done: (error?: Error | null, data?: Buffer) => void,
  ): void {
    this.bytes += chunk.length;
    this.hash.update(chunk);
    done(null, chunk);
  }
}

type Keep = (header: readonly string[]) => (record: string) => boolean;

/**
 * Streams one published file to path, keeping only the records keep allows,
 * and fails without writing path when the bytes do not match the MD5 the
 * host publishes.
 */
export async function streamToFile(
  url: string,
  path: string,
  keep: Keep | undefined,
): Promise<Omit<SourceRecord, "file">> {
  const response = await fetch(url, { headers: { "user-agent": userAgent } });
  if (!response.ok || !response.body) {
    throw new Error(`${url}: HTTP ${response.status}`);
  }
  const published = /md5=([^,\s]+)/.exec(
    response.headers.get("x-goog-hash") ?? "",
  )?.[1];
  const counter = new CountingHash();
  let keptLines = 0;
  const partPath = `${path}.part`;

  const keepRecords = (keepOf: Keep) =>
    async function* (source: AsyncIterable<Buffer>) {
      let keepRecord: ((record: string) => boolean) | undefined;
      for await (const record of csvRecords(Readable.from(source))) {
        if (!keepRecord) {
          keepRecord = keepOf(fields(record));
          yield `${record}\n`;
        } else if (keepRecord(record)) {
          keptLines += 1;
          yield `${record}\n`;
        }
      }
    };

  await pipeline(
    Readable.fromWeb(response.body),
    counter,
    ...(keep ? [keepRecords(keep)] : []),
    createWriteStream(partPath),
  );

  const md5 = counter.hash.digest("base64");
  if (published && published !== md5) {
    throw new Error(`${url}: MD5 ${md5} does not match published ${published}`);
  }
  await rename(partPath, path);
  return { url, bytes: counter.bytes, md5, keptLines };
}

async function withRetries<T>(task: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      if (attempt === 3) throw error;
      console.warn(`attempt ${attempt} failed: ${String(error)}`);
      await sleep(10_000 * attempt);
    }
  }
}

async function readImageIds(path: string): Promise<Set<string>> {
  const ids = new Set<string>();
  for await (const line of createInterface({ input: createReadStream(path) })) {
    if (line) ids.add((JSON.parse(line) as { image_id: string }).image_id);
  }
  return ids;
}

const imageIdFirst = (header: readonly string[]) => {
  if (header[0] !== "ImageID") {
    throw new Error(`expected ImageID first, found ${header.join(",")}`);
  }
};

const keepPositiveLabelsOf =
  (ids: ReadonlySet<string>): Keep =>
  (header) => {
    imageIdFirst(header);
    const confidence = header.indexOf("Confidence");
    return (record) =>
      ids.has(firstField(record)) &&
      Number(record.split(",")[confidence]) === 1;
  };

const keepImagesOf =
  (ids: ReadonlySet<string>): Keep =>
  (header) => {
    imageIdFirst(header);
    return (record) => ids.has(firstField(record));
  };

/**
 * Reads the published metadata of the chosen splits into the sources folder.
 * Captions are kept whole; label and image rows are kept only for captioned
 * images, so the large train files are streamed and never stored in full.
 */
export async function fetchSources(
  sourcesDir: string,
  chosen: readonly Split[],
): Promise<SourceRecord[]> {
  await mkdir(sourcesDir, { recursive: true });
  const recordPath = join(sourcesDir, sourceFiles.record);
  const records = new Map<string, SourceRecord>(
    (
      JSON.parse(
        await readFile(recordPath, "utf8").catch(() => "[]"),
      ) as SourceRecord[]
    ).map((record) => [record.url, record]),
  );

  const fetchOnce = async (url: string, file: string, keep?: Keep) => {
    if (!records.has(url)) {
      console.log(`reading ${url}`);
      const record = await withRetries(() =>
        streamToFile(url, join(sourcesDir, file), keep),
      );
      records.set(url, { ...record, file });
      await writeFile(
        recordPath,
        `${JSON.stringify([...records.values()], null, 2)}\n`,
      );
    }
  };

  await fetchOnce(classDescriptionsUrl, sourceFiles.classDescriptions);
  for (const split of chosen) {
    const urls = splitUrls[split];
    await fetchOnce(urls.captions, sourceFiles.captions(split));
    const captioned = await readImageIds(
      join(sourcesDir, sourceFiles.captions(split)),
    );
    await fetchOnce(
      urls.labels,
      sourceFiles.labels(split),
      keepPositiveLabelsOf(captioned),
    );
    await fetchOnce(
      urls.images,
      sourceFiles.images(split),
      keepImagesOf(captioned),
    );
  }
  return [...records.values()];
}
