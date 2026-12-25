/** The tuning part, on which later entries may tune, or the held-back test part they report on. */
export type SplitName = "tune" | "test";

/**
 * One retrieval query: text, a query photo, or both, and its relevant
 * corpus photos, each with a grade (1 when the set does not grade).
 */
export interface GoldenQuery {
  readonly id: string;
  readonly type: "label" | "paraphrase" | "image";
  readonly split: SplitName;
  readonly text?: string;
  readonly queryImageId?: string;
  readonly labels?: readonly string[];
  readonly relevant: Readonly<Record<string, number>>;
}

/** Relevant photos keyed by identifier in identifier order, so files compare byte for byte. */
export function sortedRelevance(
  grades: ReadonlyMap<string, number>,
): Record<string, number> {
  return Object.fromEntries(
    [...grades].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
}

/** Orders items by identifier. */
export function byId<T extends { readonly id: string }>(a: T, b: T): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
