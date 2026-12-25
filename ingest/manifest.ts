import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { imageIdPattern, type Candidate } from "./select.ts";
import { ccBy20 } from "./theme.ts";

/** One published photo: its selection record plus the file written for it. */
export interface ManifestRow extends Candidate {
  readonly width: number;
  readonly height: number;
  readonly file: string;
  readonly sha256: string;
}

const requiredText = [
  "imageId",
  "originalUrl",
  "landingUrl",
  "author",
  "authorProfileUrl",
  "licenseName",
  "licenseUrl",
  "caption",
  "file",
  "sha256",
] as const;

/** Returns the content hash recorded for a photo file. */
export function sha256(data: Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

/** Parses JSON Lines text: one JSON value per line. */
export function parseJsonLines<T>(text: string): T[] {
  return text
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line) as T);
}

/** Lists what a row lacks for attribution and tracing; empty when the row is complete. */
export function rowProblems(row: ManifestRow): string[] {
  const problems: string[] = requiredText
    .filter((field) => typeof row[field] !== "string" || !row[field].trim())
    .map((field) => `missing ${field}`);
  if (row.licenseName !== ccBy20.name || row.licenseUrl !== ccBy20.url) {
    problems.push("licence is not CC BY 2.0");
  }
  if (!Number.isInteger(row.captionAnnotatorId)) {
    problems.push("missing captionAnnotatorId");
  }
  if (!Array.isArray(row.labels) || row.labels.length === 0) {
    problems.push("missing labels");
  } else if (row.labels.some((label) => !label.id || !label.name)) {
    problems.push("label without class name");
  }
  if (!(row.width > 0 && row.height > 0)) {
    problems.push("missing width or height");
  }
  if (!imageIdPattern.test(row.imageId ?? "")) {
    problems.push("imageId is not 16 hexadecimal digits");
  } else if (row.file && row.file !== `${row.imageId}.jpg`) {
    problems.push(`file is not ${row.imageId}.jpg`);
  }
  return problems.map(
    (problem) => `${row.imageId || "(no imageId)"}: ${problem}`,
  );
}

/** Checks every row's attribution and, against the photos folder, every file hash. */
export async function verifyManifest(
  rows: readonly ManifestRow[],
  photosDir: string,
): Promise<string[]> {
  const problems = rows.flatMap(rowProblems);
  const seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.imageId)) problems.push(`${row.imageId}: duplicate row`);
    seen.add(row.imageId);
    if (
      !imageIdPattern.test(row.imageId) ||
      row.file !== `${row.imageId}.jpg`
    ) {
      continue;
    }
    const data = await readFile(join(photosDir, row.file)).catch(
      () => undefined,
    );
    if (!data) problems.push(`${row.imageId}: file ${row.file} is missing`);
    else if (sha256(data) !== row.sha256) {
      problems.push(
        `${row.imageId}: file ${row.file} does not match its sha256`,
      );
    }
  }
  return problems;
}
