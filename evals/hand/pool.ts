import { GoldenProblems } from "../golden/build.ts";
import type { AuthoredHandQuery, HandCheckedQuery } from "../golden/hand.ts";
import { seededOrder } from "../golden/seeded.ts";
import {
  evalSeed,
  runMethod,
  type EvalQuery,
  type Golden,
} from "../harness/harness.ts";
import { cutoff } from "../harness/metrics.ts";
import type { MethodFactory } from "../harness/method.ts";

/** The seed of the order in which the page shows a query's pooled photos. */
export const poolSeed = "contact-sheet-hand-pool";

/**
 * A hand query with every photo pooled for it so far, and the pooled photos
 * not yet judged in the order the page shows them.
 */
export interface PooledQuery {
  readonly query: AuthoredHandQuery;
  readonly pool: readonly string[];
  readonly toJudge: readonly string[];
}

const asEvalQuery = (query: AuthoredHandQuery): EvalQuery => ({
  id: query.id,
  type: "hand",
  split: "test",
  ...(query.text === undefined ? {} : { text: query.text }),
  ...(query.queryImageId === undefined
    ? {}
    : { queryImageId: query.queryImageId }),
  relevant: {},
});

/**
 * Pools the hand queries: the union of the first ten searchable results of
 * every method that takes the query's inputs, added to the pool of earlier
 * rounds. Photos already judged stay judged and are not shown again; the
 * rest are ordered by a seeded hash of the query and the photo, so the order
 * says nothing about which method returned a photo or at what rank.
 */
export async function poolQueries(
  queries: readonly AuthoredHandQuery[],
  golden: Golden,
  factories: readonly MethodFactory[],
  judged: readonly HandCheckedQuery[],
): Promise<PooledQuery[]> {
  const earlier = new Map(judged.map((query) => [query.id, query]));
  const changed = queries.flatMap((query) => {
    const before = earlier.get(query.id);
    return before &&
      (before.text !== query.text || before.queryImageId !== query.queryImageId)
      ? [
          `${query.id}: changed since it was judged; give it a new identifier or remove its line from hand-checked.jsonl`,
        ]
      : [];
  });
  if (changed.length > 0) throw new GoldenProblems(changed);

  const searchable = new Set(golden.corpus.map((photo) => photo.imageId));
  const scope: Golden = { ...golden, queries: queries.map(asEvalQuery) };
  const pools = new Map(
    queries.map((query) => [
      query.id,
      new Set(earlier.get(query.id)?.pool ?? []),
    ]),
  );
  for (const factory of factories) {
    const method = factory(golden.corpus, evalSeed);
    for (const [id, ranked] of await runMethod(method, scope, evalSeed)) {
      for (const { imageId } of ranked.slice(0, cutoff)) {
        if (searchable.has(imageId)) pools.get(id)?.add(imageId);
      }
    }
  }
  return queries.map((query) => {
    const pool = [...(pools.get(query.id) ?? [])].sort();
    const grades = earlier.get(query.id)?.relevant ?? {};
    return {
      query,
      pool,
      toJudge: seededOrder(
        pool.filter((imageId) => !Object.hasOwn(grades, imageId)),
        `${poolSeed}:${query.id}`,
        (imageId) => imageId,
      ),
    };
  });
}
