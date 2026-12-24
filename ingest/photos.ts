import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import sharp from "sharp";
import { parseJsonLines, sha256, type ManifestRow } from "./manifest.ts";
import type { Candidate } from "./select.ts";
import { userAgent } from "./sources.ts";

/** The longest side, in pixels, of every photo written. */
export const maxSide = 1600;

/** A photo that could not be used, and why. */
export interface Failure {
  readonly imageId: string;
  readonly url: string;
  readonly reason: string;
}

/**
 * Where a photo is downloaded from: the Open Images mirror that the CVDF
 * hosts for bulk download, which serves each image at most 1,024 pixels on
 * the long side. Attribution keeps the photo's original address.
 */
export const mirrorUrl = (candidate: Pick<Candidate, "split" | "imageId">) =>
  `https://open-images-dataset.s3.amazonaws.com/${candidate.split}/${candidate.imageId}.jpg`;

/** Where the photo step writes, inside the data folder. */
export const outputPaths = (dataDir: string) => ({
  photos: join(dataDir, "photos"),
  manifest: join(dataDir, "manifest.jsonl"),
  failures: join(dataDir, "failures.jsonl"),
});

class PermanentFailure extends Error {}

/** The photo host still refuses requests after every retry; the run stops so it can resume later. */
export class RateLimited extends Error {}

const retryableStatus = new Set([408, 425, 500, 502, 503, 504]);
const maxAttempts = 5;

/**
 * Downloads one photo. Retries with backoff on network errors and server
 * errors, and waits as the host asks (Retry-After, or a minute per attempt)
 * when it answers 429.
 */
export async function fetchImage(url: string): Promise<Uint8Array> {
  for (let attempt = 1; ; attempt += 1) {
    let waitMs = 2_000 * 2 ** attempt;
    try {
      const response = await fetch(url, {
        headers: { "user-agent": userAgent },
        signal: AbortSignal.timeout(60_000),
      });
      const type = response.headers.get("content-type") ?? "";
      if (response.ok && !response.redirected && type.startsWith("image/")) {
        return new Uint8Array(await response.arrayBuffer());
      }
      await response.body?.cancel();
      if (response.redirected) {
        throw new PermanentFailure(`redirected to ${response.url}`);
      }
      if (response.ok) throw new PermanentFailure(`content-type ${type}`);
      if (response.status === 429) {
        if (attempt === maxAttempts) {
          throw new RateLimited(`HTTP 429 after ${maxAttempts} attempts`);
        }
        const retryAfter = Number(response.headers.get("retry-after"));
        waitMs = 1_000 * (retryAfter > 0 ? retryAfter : 60 * attempt);
      } else if (
        !retryableStatus.has(response.status) ||
        attempt === maxAttempts
      ) {
        throw new PermanentFailure(`HTTP ${response.status}`);
      }
    } catch (error) {
      if (
        error instanceof PermanentFailure ||
        error instanceof RateLimited ||
        attempt === maxAttempts
      ) {
        throw error;
      }
    }
    await sleep(waitMs);
  }
}

/** Turns the photo upright, resizes it to at most maxSide on the long side and re-encodes it as JPEG without metadata. */
export async function encodePhoto(
  input: Uint8Array,
  counterClockwise: number,
): Promise<{ data: Uint8Array; width: number; height: number }> {
  const { data, info } = await sharp(input)
    .autoOrient()
    .rotate((360 - counterClockwise) % 360)
    .resize({
      width: maxSide,
      height: maxSide,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 85 })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

async function readJsonLines<T>(path: string): Promise<T[]> {
  return parseJsonLines<T>(await readFile(path, "utf8").catch(() => ""));
}

/** Options for the photo step. */
export interface PhotoOptions {
  readonly dataDir: string;
  readonly target: number;
  readonly concurrency: number;
  readonly pauseMs: number;
  readonly fetch: (url: string) => Promise<Uint8Array>;
}

/**
 * Walks the candidates in order until the target count is written. A failed
 * photo is recorded and replaced by the next candidate. A photo already in
 * the manifest or the failures is reused instead of downloaded again, so an
 * interrupted run continues where it stopped, and the manifest always ends
 * as the first target candidates that downloaded.
 */
export async function downloadPhotos(
  candidates: readonly Candidate[],
  options: PhotoOptions,
): Promise<{ rows: ManifestRow[]; failures: Failure[] }> {
  const paths = outputPaths(options.dataDir);
  await mkdir(paths.photos, { recursive: true });
  const position = new Map(
    candidates.map((candidate, index) => [candidate.imageId, index]),
  );
  const writeInOrder = async (
    path: string,
    items: (ManifestRow | Failure)[],
  ) => {
    items.sort(
      (a, b) => (position.get(a.imageId) ?? 0) - (position.get(b.imageId) ?? 0),
    );
    await writeFile(
      path,
      items.map((item) => `${JSON.stringify(item)}\n`).join(""),
    );
  };
  const written = new Map(
    (await readJsonLines<ManifestRow>(paths.manifest)).map((row) => [
      row.imageId,
      row,
    ]),
  );
  const failed = new Map(
    (await readJsonLines<Failure>(paths.failures)).map((failure) => [
      failure.imageId,
      failure,
    ]),
  );
  const rows: ManifestRow[] = [];
  const failures: Failure[] = [];

  const tryOne = async (
    candidate: Candidate,
  ): Promise<ManifestRow | Failure> => {
    try {
      const photo = await encodePhoto(
        await options.fetch(mirrorUrl(candidate)),
        candidate.rotation,
      );
      const file = `${candidate.imageId}.jpg`;
      await writeFile(join(paths.photos, file), photo.data);
      return {
        ...candidate,
        width: photo.width,
        height: photo.height,
        file,
        sha256: sha256(photo.data),
      };
    } catch (error) {
      if (error instanceof RateLimited) throw error;
      return {
        imageId: candidate.imageId,
        url: mirrorUrl(candidate),
        reason: error instanceof Error ? error.message : String(error),
      };
    }
  };

  let next = 0;
  while (rows.length < options.target && next < candidates.length) {
    const batch: Candidate[] = [];
    while (
      next < candidates.length &&
      batch.length < options.concurrency &&
      rows.length + batch.length < options.target
    ) {
      const candidate = candidates[next];
      next += 1;
      const row = written.get(candidate.imageId);
      const failure = failed.get(candidate.imageId);
      if (row) rows.push({ ...row, ...candidate });
      else if (failure) failures.push(failure);
      else batch.push(candidate);
    }
    if (batch.length === 0) continue;
    for (const result of await Promise.all(batch.map(tryOne))) {
      if ("sha256" in result) {
        rows.push(result);
        await appendFile(paths.manifest, `${JSON.stringify(result)}\n`);
      } else {
        failures.push(result);
        await appendFile(paths.failures, `${JSON.stringify(result)}\n`);
      }
    }
    if (rows.length % 100 < batch.length) {
      console.log(`${rows.length} photos, ${failures.length} failures`);
    }
    await sleep(options.pauseMs);
  }
  await writeInOrder(paths.manifest, rows);
  await writeInOrder(paths.failures, failures);
  if (rows.length < options.target) {
    throw new Error(`only ${rows.length} photos; the candidates ran out`);
  }
  return { rows, failures };
}
