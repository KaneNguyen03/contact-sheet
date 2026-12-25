/** How many results of a ranking count: the first page a visitor sees. */
export const cutoff = 10;

/** The three retrieval metrics, in the order every results file lists them. */
export const metricNames = ["recall@10", "ndcg@10", "mrr@10"] as const;

/** One of the retrieval metrics. */
export type MetricName = (typeof metricNames)[number];

/** A query's value on every metric, each between 0 and 1. */
export type QueryScores = Readonly<Record<MetricName, number>>;

/** The DCG discount of a 1-based rank: 1 / log2(rank + 1). */
export function discount(rank: number): number {
  return 1 / Math.log2(rank + 1);
}

const dcg = (gains: readonly number[]) =>
  gains.reduce((sum, gain, index) => sum + gain * discount(index + 1), 0);

/**
 * Scores one ranking against a query's graded relevant photos. Only the
 * first `cutoff` positions count; a photo earns its grade at its first
 * position only, and anything not graded above 0 earns nothing. Returns
 * null when the query has no photo graded above 0.
 */
export function scoreRanking(
  ranked: readonly string[],
  relevant: Readonly<Record<string, number>>,
): QueryScores | null {
  const grades = Object.values(relevant).filter((grade) => grade > 0);
  if (grades.length === 0) return null;
  const seen = new Set<string>();
  const gains = ranked.slice(0, cutoff).map((imageId) => {
    const first = !seen.has(imageId);
    seen.add(imageId);
    const grade = Object.hasOwn(relevant, imageId) ? relevant[imageId] : 0;
    return first ? Math.max(grade ?? 0, 0) : 0;
  });
  const firstHit = gains.findIndex((gain) => gain > 0);
  const ideal = grades.sort((a, b) => b - a).slice(0, cutoff);
  return {
    "recall@10": gains.filter((gain) => gain > 0).length / grades.length,
    "ndcg@10": dcg(gains) / dcg(ideal),
    "mrr@10": firstHit === -1 ? 0 : 1 / (firstHit + 1),
  };
}
