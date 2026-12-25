import type { ManifestRow } from "../../ingest/manifest.ts";
import type { GoldenQuery } from "./queries.ts";
import { sortedRelevance } from "./queries.ts";
import { seededOrder } from "./seeded.ts";
import { slug } from "./text.ts";

/** How label classes become queries. */
export interface LabelRules {
  readonly minRelevant: number;
  readonly maxShare: number;
  readonly collisionShare: number;
  readonly pairNarrowing: number;
  readonly maxPairsPerLabel: number;
  readonly count: number;
}

/** A label class kept for queries, with every corpus photo that carries it. */
export interface QueryLabel {
  readonly name: string;
  readonly photos: ReadonlySet<string>;
}

/** A vocabulary class not used for queries, and why. */
export interface DroppedLabel {
  readonly name: string;
  readonly reason: string;
}

/** A query before it is assigned to the tuning or the test part. */
export type UnsplitQuery = Omit<GoldenQuery, "split">;

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The most photos a label query may have relevant: a share of the corpus. */
export function maxRelevant(
  rows: readonly ManifestRow[],
  rules: LabelRules,
): number {
  return Math.floor(rules.maxShare * rows.length);
}

/** Query text for a class: its name in lower case without a qualifier in brackets. */
export function labelText(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*$/, "").toLowerCase();
}

function photosByLabel(rows: readonly ManifestRow[]): Map<string, Set<string>> {
  const photos = new Map<string, Set<string>>();
  for (const row of rows) {
    for (const label of row.labels) {
      const carriers = photos.get(label.name) ?? new Set<string>();
      carriers.add(row.imageId);
      photos.set(label.name, carriers);
    }
  }
  return photos;
}

function sharedCount(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let shared = 0;
  for (const imageId of a) if (b.has(imageId)) shared += 1;
  return shared;
}

/**
 * The vocabulary classes usable as queries on these photos, most frequent
 * first: inside the bounds, and not sharing most of their photos with a more
 * frequent kept class (a near-duplicate query would count one concept twice).
 */
export function queryLabels(
  rows: readonly ManifestRow[],
  vocabulary: readonly string[],
  rules: LabelRules,
): { kept: QueryLabel[]; dropped: DroppedLabel[] } {
  const photos = photosByLabel(rows);
  const max = maxRelevant(rows, rules);
  const candidates = vocabulary
    .map((name) => ({ name, photos: photos.get(name) ?? new Set<string>() }))
    .sort(
      (a, b) => b.photos.size - a.photos.size || compareText(a.name, b.name),
    );
  const kept: QueryLabel[] = [];
  const dropped: DroppedLabel[] = [];
  for (const candidate of candidates) {
    const size = candidate.photos.size;
    if (size > max) {
      dropped.push({
        name: candidate.name,
        reason: `on more than ${max} photos (${size})`,
      });
      continue;
    }
    if (size < rules.minRelevant) {
      dropped.push({
        name: candidate.name,
        reason: `on fewer than ${rules.minRelevant} photos (${size})`,
      });
      continue;
    }
    const twin = kept
      .map((label) => ({
        label,
        shared: sharedCount(candidate.photos, label.photos),
      }))
      .find(
        ({ label, shared }) =>
          shared >= rules.collisionShare * size &&
          shared >= rules.collisionShare * label.photos.size,
      );
    if (twin) {
      dropped.push({
        name: candidate.name,
        reason: `shares ${twin.shared} photos with ${twin.label.name}`,
      });
      continue;
    }
    kept.push(candidate);
  }
  return { kept, dropped };
}

function labelQuery(
  labels: readonly QueryLabel[],
  photos: ReadonlySet<string>,
): UnsplitQuery {
  const ordered = [...labels].sort((a, b) =>
    compareText(labelText(a.name), labelText(b.name)),
  );
  return {
    id: `label:${ordered.map((label) => slug(labelText(label.name))).join("+")}`,
    type: "label",
    text: ordered.map((label) => labelText(label.name)).join(" and "),
    labels: ordered.map((label) => label.name),
    relevant: sortedRelevance(new Map([...photos].map((id) => [id, 1]))),
  };
}

/**
 * One query per kept class, then pairs of kept classes, in seeded order,
 * until there are `count` queries. Classes are kept on every photo, so the
 * choice does not depend on the hold-out; relevant photos are the searchable
 * ones, and a query needs at least `minRelevant` of them. A pair is used only
 * when it narrows both classes to at most `pairNarrowing` of the smaller one.
 */
export function labelQueries(
  rows: readonly ManifestRow[],
  vocabulary: readonly string[],
  rules: LabelRules,
  seed: string,
  heldOut: ReadonlySet<string> = new Set(),
): UnsplitQuery[] {
  const kept = queryLabels(rows, vocabulary, rules).kept.map((label) => ({
    name: label.name,
    photos: new Set(
      [...label.photos].filter((imageId) => !heldOut.has(imageId)),
    ),
  }));
  const max = maxRelevant(rows, rules);
  const singles = kept
    .filter((label) => label.photos.size >= rules.minRelevant)
    .map((label) => labelQuery([label], label.photos));
  const pairs: { labels: [QueryLabel, QueryLabel]; query: UnsplitQuery }[] = [];
  const pairable = kept.filter(
    (label) => label.photos.size >= rules.minRelevant,
  );
  pairable.forEach((first, index) => {
    for (const second of pairable.slice(index + 1)) {
      const photos = new Set(
        [...first.photos].filter((imageId) => second.photos.has(imageId)),
      );
      const smaller = Math.min(first.photos.size, second.photos.size);
      if (
        photos.size >= rules.minRelevant &&
        photos.size <= max &&
        photos.size <= rules.pairNarrowing * smaller
      ) {
        pairs.push({
          labels: [first, second],
          query: labelQuery([first, second], photos),
        });
      }
    }
  });
  const uses = new Map<string, number>();
  const chosen: UnsplitQuery[] = [];
  for (const pair of seededOrder(
    pairs,
    `${seed}:label-pairs`,
    (candidate) => candidate.query.id,
  )) {
    if (singles.length + chosen.length >= rules.count) break;
    if (
      pair.labels.every(
        (label) => (uses.get(label.name) ?? 0) < rules.maxPairsPerLabel,
      )
    ) {
      chosen.push(pair.query);
      for (const label of pair.labels) {
        uses.set(label.name, (uses.get(label.name) ?? 0) + 1);
      }
    }
  }
  return [...singles, ...chosen];
}
