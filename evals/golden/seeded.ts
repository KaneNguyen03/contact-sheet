import { createHash } from "node:crypto";
import type { SplitName } from "./queries.ts";

/** The SHA-256 of `{seed}:{id}`: a fixed pseudo-random key for ordering. */
export function seededKey(seed: string, id: string): string {
  return createHash("sha256").update(`${seed}:${id}`).digest("hex");
}

/** Items in the order of their seeded keys; the same seed gives the same order. */
export function seededOrder<T>(
  items: readonly T[],
  seed: string,
  idOf: (item: T) => string,
): T[] {
  const keys = new Map(
    items.map((item) => [item, seededKey(seed, idOf(item))]),
  );
  const keyOf = (item: T) => keys.get(item) ?? "";
  return [...items].sort((a, b) =>
    keyOf(a) < keyOf(b) ? -1 : keyOf(a) > keyOf(b) ? 1 : 0,
  );
}

/**
 * Shares `total` among groups in proportion to their sizes by the largest
 * remainder method; ties go to the earlier group.
 */
export function proportionalCounts(
  total: number,
  sizes: readonly number[],
): number[] {
  const sum = sizes.reduce((a, b) => a + b, 0);
  if (sum === 0) return sizes.map(() => 0);
  const exact = sizes.map((size) => (total * size) / sum);
  const counts = exact.map(Math.floor);
  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  let left = total - counts.reduce((a, b) => a + b, 0);
  for (const { index } of byRemainder) {
    if (left === 0) break;
    counts[index] = (counts[index] ?? 0) + 1;
    left -= 1;
  }
  return counts;
}

/**
 * The part a query belongs to, decided by its identifier alone: adding or
 * removing other queries never moves it between tuning and test.
 */
export function splitOf(
  seed: string,
  id: string,
  tuneShare: number,
): SplitName {
  const fraction = parseInt(seededKey(`${seed}:split`, id).slice(0, 8), 16);
  return fraction / 2 ** 32 < tuneShare ? "tune" : "test";
}
