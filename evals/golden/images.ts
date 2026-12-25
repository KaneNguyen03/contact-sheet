import type { ManifestRow } from "../../ingest/manifest.ts";
import type { GoldenRules } from "./build.ts";
import {
  maxRelevant,
  queryLabels,
  type QueryLabel,
  type UnsplitQuery,
} from "./labels.ts";
import { sortedRelevance } from "./queries.ts";
import { proportionalCounts, seededOrder } from "./seeded.ts";

/** How held-out photos become image queries. */
export interface ImageRules {
  readonly count: number;
  readonly minQueryLabels: number;
  readonly minShared: number;
  readonly minRelevant: number;
}

/** Grade of a corpus photo sharing `shared` query labels: 2 shared is 1, 3 is 2, 4 or more is 3. */
export function imageGrade(shared: number): number {
  return Math.min(shared, 4) - 1;
}

function queryLabelNames(
  row: ManifestRow,
  kept: ReadonlyMap<string, QueryLabel>,
): string[] {
  return [...new Set(row.labels.map((label) => label.name))]
    .filter((name) => kept.has(name))
    .sort();
}

function relevance(
  labelNames: readonly string[],
  kept: ReadonlyMap<string, QueryLabel>,
  minShared: number,
  searchable: (imageId: string) => boolean,
): Map<string, number> {
  const shared = new Map<string, number>();
  for (const name of labelNames) {
    for (const imageId of kept.get(name)?.photos ?? []) {
      if (searchable(imageId)) {
        shared.set(imageId, (shared.get(imageId) ?? 0) + 1);
      }
    }
  }
  return new Map(
    [...shared]
      .filter(([, count]) => count >= minShared)
      .map(([imageId, count]) => [imageId, imageGrade(count)]),
  );
}

function keptLabels(
  rows: readonly ManifestRow[],
  vocabulary: readonly string[],
  rules: GoldenRules,
): Map<string, QueryLabel> {
  return new Map(
    queryLabels(rows, vocabulary, rules.labels).kept.map((label) => [
      label.name,
      label,
    ]),
  );
}

/**
 * Chooses the photos held out of the searchable collection as image queries:
 * per theme tier in proportion to the tier sizes, in seeded order, among
 * photos with enough query labels and enough other photos that share them.
 */
export function chooseHoldOut(
  rows: readonly ManifestRow[],
  vocabulary: readonly string[],
  rules: GoldenRules,
  seed: string,
): string[] {
  const kept = keptLabels(rows, vocabulary, rules);
  const max = maxRelevant(rows, rules.labels);
  const eligible = (row: ManifestRow) => {
    const names = queryLabelNames(row, kept);
    if (names.length < rules.images.minQueryLabels) return false;
    const relevant = relevance(
      names,
      kept,
      rules.images.minShared,
      (imageId) => imageId !== row.imageId,
    );
    return relevant.size >= rules.images.minRelevant && relevant.size <= max;
  };
  const tiers = [...new Set(rows.map((row) => row.tier))].sort((a, b) => a - b);
  const allocation = proportionalCounts(
    rules.images.count,
    tiers.map((tier) => rows.filter((row) => row.tier === tier).length),
  );
  return tiers
    .flatMap((tier, index) => {
      const wanted = allocation[index] ?? 0;
      const chosen = seededOrder(
        rows.filter((row) => row.tier === tier),
        `${seed}:hold-out`,
        (row) => row.imageId,
      )
        .filter(eligible)
        .slice(0, wanted);
      if (chosen.length < wanted) {
        throw new Error(
          `tier ${tier} has ${chosen.length} photos eligible as image queries, ${wanted} wanted`,
        );
      }
      return chosen.map((row) => row.imageId);
    })
    .sort();
}

/**
 * One query per held-out photo. A searchable photo is relevant when it
 * carries at least `minShared` of the query photo's query labels, graded by
 * how many.
 */
export function imageQueries(
  manifest: readonly ManifestRow[],
  heldOut: ReadonlySet<string>,
  vocabulary: readonly string[],
  rules: GoldenRules,
): { queries: UnsplitQuery[]; problems: string[] } {
  const kept = keptLabels(manifest, vocabulary, rules);
  const max = maxRelevant(manifest, rules.labels);
  const problems: string[] = [];
  const queries = manifest
    .filter((row) => heldOut.has(row.imageId))
    .map((row): UnsplitQuery => {
      const labels = queryLabelNames(row, kept);
      const relevant = relevance(
        labels,
        kept,
        rules.images.minShared,
        (imageId) => !heldOut.has(imageId),
      );
      const id = `image:${row.imageId}`;
      if (labels.length < rules.images.minQueryLabels) {
        problems.push(
          `${id}: ${labels.length} query labels, fewer than ${rules.images.minQueryLabels}`,
        );
      }
      if (relevant.size < rules.images.minRelevant || relevant.size > max) {
        problems.push(
          `${id}: ${relevant.size} relevant photos, outside ${rules.images.minRelevant} to ${max}`,
        );
      }
      return {
        id,
        type: "image",
        queryImageId: row.imageId,
        labels,
        relevant: sortedRelevance(relevant),
      };
    });
  return { queries, problems };
}
