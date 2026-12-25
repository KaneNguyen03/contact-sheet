import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { csvRecords, fields, firstField } from "./csv.ts";
import { sourceFiles, type Split } from "./sources.ts";
import {
  ccBy20,
  excludedClasses,
  namedClasses,
  themeTiers,
  type LabelClass,
} from "./theme.ts";

/**
 * A photo that passed every selection rule. Tier 1 is the first theme tier;
 * rotation is the Open Images counter-clockwise turn, 0 when not given.
 */
export interface Candidate {
  readonly imageId: string;
  readonly split: Split;
  readonly tier: number;
  readonly originalUrl: string;
  readonly landingUrl: string;
  readonly author: string;
  readonly authorProfileUrl: string;
  readonly licenseName: string;
  readonly licenseUrl: string;
  readonly title: string;
  readonly caption: string;
  readonly captionAnnotatorId: number;
  readonly labels: readonly LabelClass[];
  readonly rotation: number;
}

/** How many photos each rule kept or dropped. */
export interface SelectionCounts {
  readonly themed: number;
  readonly excludedByClass: Record<string, number>;
  readonly withoutCaption: number;
  readonly withoutLicenceOrAttribution: number;
  readonly removedOnRequest: number;
}

/** Options that decide the selection. */
export interface SelectionOptions {
  readonly splits: readonly Split[];
  readonly seed: string;
  readonly removedOnRequest: ReadonlySet<string>;
}

async function* csvRows(
  path: string,
  wanted: (record: string) => boolean = () => true,
): AsyncGenerator<Record<string, string>> {
  let header: string[] | undefined;
  for await (const record of csvRecords(createReadStream(path))) {
    if (!header) header = fields(record);
    else if (wanted(record)) {
      const values = fields(record);
      yield Object.fromEntries(
        header.map((name, index) => [name, values[index] ?? ""]),
      );
    }
  }
}

async function readClassNames(
  sourcesDir: string,
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  for await (const row of csvRows(
    join(sourcesDir, sourceFiles.classDescriptions),
  )) {
    names.set(row.LabelName ?? "", row.DisplayName ?? "");
  }
  for (const named of namedClasses) {
    if (names.get(named.id) !== named.name) {
      throw new Error(
        `class ${named.id} is "${names.get(named.id)}" in the dataset, not "${named.name}"`,
      );
    }
  }
  return names;
}

async function readPositiveLabels(
  path: string,
): Promise<Map<string, string[]>> {
  const labels = new Map<string, string[]>();
  const interned = new Map<string, string>();
  let columns: string[] | undefined;
  for await (const record of csvRecords(createReadStream(path))) {
    const values = record.split(",");
    if (!columns) {
      columns = values;
      continue;
    }
    if (Number(values[columns.indexOf("Confidence")]) !== 1) continue;
    const imageId = values[columns.indexOf("ImageID")] ?? "";
    const labelId = values[columns.indexOf("LabelName")] ?? "";
    const label =
      interned.get(labelId) ?? (interned.set(labelId, labelId), labelId);
    const imageLabels = labels.get(imageId);
    if (imageLabels) imageLabels.push(label);
    else labels.set(imageId, [label]);
  }
  return labels;
}

async function readCaptions(
  path: string,
  wanted: ReadonlySet<string>,
): Promise<Map<string, { caption: string; annotatorId: number }>> {
  const captions = new Map<string, { caption: string; annotatorId: number }>();
  for await (const line of createInterface({ input: createReadStream(path) })) {
    const imageId = /"image_id": ?"([^"]+)"/.exec(line)?.[1];
    if (!imageId || !wanted.has(imageId)) continue;
    const narrative = JSON.parse(line) as {
      image_id: string;
      annotator_id: number;
      caption: string;
    };
    const caption = narrative.caption.trim();
    if (!wanted.has(narrative.image_id) || !caption) continue;
    const kept = captions.get(narrative.image_id);
    if (
      !kept ||
      narrative.annotator_id < kept.annotatorId ||
      (narrative.annotator_id === kept.annotatorId && caption < kept.caption)
    ) {
      captions.set(narrative.image_id, {
        caption,
        annotatorId: narrative.annotator_id,
      });
    }
  }
  return captions;
}

const excludedIds = new Set(excludedClasses.map((excluded) => excluded.id));

/** Every Open Images image identifier: 16 lower-case hexadecimal digits. */
export const imageIdPattern = /^[0-9a-f]{16}$/;

const namedEntities: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  nbsp: " ",
  eacute: "é",
};

const tag = /<\/?[a-z][^>]*>/gi;
const tagOpener = /<(?=[a-z/!?])/gi;

function removeUntilStable(text: string, pattern: RegExp): string {
  for (let before = ""; before !== text;) {
    before = text;
    text = text.replace(pattern, "");
  }
  return text;
}

/**
 * Turns an author or title as Flickr gave it into plain text: entities
 * decoded once, then tags and anything that could open one removed until
 * nothing changes, so the result never holds markup.
 */
export function plainText(html: string): string {
  const decoded = html.replace(
    /&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi,
    (entity, name: string) => {
      const code = /^#x/i.test(name)
        ? parseInt(name.slice(2), 16)
        : name.startsWith("#")
          ? Number(name.slice(1))
          : undefined;
      if (code === undefined)
        return namedEntities[name.toLowerCase()] ?? entity;
      return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    },
  );
  return removeUntilStable(removeUntilStable(decoded, tag), tagOpener).trim();
}

function tierOf(labels: ReadonlySet<string>): number {
  return (
    themeTiers.findIndex((tier) =>
      tier.requiresOneOfEach.every((group) =>
        group.some((labelClass) => labels.has(labelClass.id)),
      ),
    ) + 1
  );
}

function orderKey(seed: string, imageId: string): string {
  return createHash("sha256").update(`${seed}:${imageId}`).digest("hex");
}

/**
 * Selects every photo that fits the street-food theme, in a fixed order:
 * strongest tier first, then by a seeded hash of the image identifier.
 */
export async function selectCandidates(
  sourcesDir: string,
  options: SelectionOptions,
): Promise<{ candidates: Candidate[]; counts: SelectionCounts }> {
  const names = await readClassNames(sourcesDir);
  const candidates: Candidate[] = [];
  const excludedByClass: Record<string, number> = {};
  let themed = 0;
  let withoutCaption = 0;
  let withoutLicenceOrAttribution = 0;
  let removedOnRequest = 0;

  for (const split of options.splits) {
    const labels = await readPositiveLabels(
      join(sourcesDir, sourceFiles.labels(split)),
    );
    const tiers = new Map<string, number>();
    for (const [imageId, imageLabels] of labels) {
      const labelSet = new Set(imageLabels);
      const tier = tierOf(labelSet);
      if (tier === 0) continue;
      themed += 1;
      if (options.removedOnRequest.has(imageId)) {
        removedOnRequest += 1;
        continue;
      }
      const excluded = imageLabels.filter((label) => excludedIds.has(label));
      for (const label of new Set(excluded)) {
        const name = names.get(label) ?? label;
        excludedByClass[name] = (excludedByClass[name] ?? 0) + 1;
      }
      if (excluded.length === 0) tiers.set(imageId, tier);
    }

    const captions = await readCaptions(
      join(sourcesDir, sourceFiles.captions(split)),
      new Set(tiers.keys()),
    );
    withoutCaption += tiers.size - captions.size;

    for await (const image of csvRows(
      join(sourcesDir, sourceFiles.images(split)),
      (record) => tiers.has(firstField(record)),
    )) {
      const imageId = image.ImageID ?? "";
      const tier = tiers.get(imageId);
      const narrative = captions.get(imageId);
      if (tier === undefined || !narrative) continue;
      const attribution = {
        originalUrl: image.OriginalURL ?? "",
        landingUrl: image.OriginalLandingURL ?? "",
        author: plainText(image.Author ?? ""),
        authorProfileUrl: image.AuthorProfileURL ?? "",
      };
      if (
        image.License !== ccBy20.url ||
        Object.values(attribution).some((value) => !value)
      ) {
        withoutLicenceOrAttribution += 1;
        continue;
      }
      if (!imageIdPattern.test(imageId)) {
        throw new Error(`invalid image identifier ${imageId}`);
      }
      const title = plainText(image.Title ?? "");
      tiers.delete(imageId);
      candidates.push({
        imageId,
        split,
        tier,
        ...attribution,
        licenseName: ccBy20.name,
        licenseUrl: ccBy20.url,
        title: title === "undefined" ? "" : title,
        caption: narrative.caption,
        captionAnnotatorId: narrative.annotatorId,
        rotation: Number(image.Rotation) || 0,
        labels: [...new Set(labels.get(imageId))]
          .sort()
          .map((id) => ({ id, name: names.get(id) ?? "" })),
      });
    }
  }

  const keys = new Map(
    candidates.map((candidate) => [
      candidate.imageId,
      orderKey(options.seed, candidate.imageId),
    ]),
  );
  const keyOf = (candidate: Candidate) => keys.get(candidate.imageId) ?? "";
  candidates.sort(
    (a, b) =>
      a.tier - b.tier ||
      (keyOf(a) < keyOf(b) ? -1 : keyOf(a) > keyOf(b) ? 1 : 0),
  );

  return {
    candidates,
    counts: {
      themed,
      excludedByClass,
      withoutCaption,
      withoutLicenceOrAttribution,
      removedOnRequest,
    },
  };
}
