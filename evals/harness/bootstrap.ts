import { createHash } from "node:crypto";

/** A mean and its confidence interval. */
export interface Estimate {
  readonly mean: number;
  readonly low: number;
  readonly high: number;
}

/** How many resamples a bootstrap draws and the confidence of its intervals. */
export interface BootstrapSettings {
  readonly replicates: number;
  readonly confidence: number;
}

/**
 * A pseudo-random number generator in [0, 1) seeded from a string: sfc32
 * with its state taken from the string's SHA-256. The same seed gives the
 * same sequence on every platform.
 */
export function seededRandom(seed: string): () => number {
  const state = createHash("sha256").update(seed).digest();
  let a = state.readUInt32LE(0);
  let b = state.readUInt32LE(4);
  let c = state.readUInt32LE(8);
  let d = state.readUInt32LE(12);
  return () => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (((c << 21) | (c >>> 11)) + t) | 0;
    return (t >>> 0) / 2 ** 32;
  };
}

const mean = (values: ArrayLike<number>) => {
  let sum = 0;
  for (let index = 0; index < values.length; index += 1) {
    sum += values[index] ?? 0;
  }
  return sum / values.length;
};

function percentileEstimate(
  point: number,
  replicates: Float64Array,
  confidence: number,
): Estimate {
  const sorted = Float64Array.from(replicates).sort();
  const lowIndex = Math.floor((sorted.length * (1 - confidence)) / 2);
  return {
    mean: point,
    low: sorted[lowIndex] ?? point,
    high: sorted[sorted.length - 1 - lowIndex] ?? point,
  };
}

function resampledMeans(
  queries: readonly (readonly number[])[],
  seed: string,
  replicates: number,
): Float64Array[] {
  const width = queries[0]?.length ?? 0;
  const random = seededRandom(seed);
  const means = Array.from(
    { length: width },
    () => new Float64Array(replicates),
  );
  const sums = new Float64Array(width);
  for (let replicate = 0; replicate < replicates; replicate += 1) {
    sums.fill(0);
    for (let draw = 0; draw < queries.length; draw += 1) {
      const query = queries[Math.floor(random() * queries.length)] ?? [];
      for (let metric = 0; metric < width; metric += 1) {
        sums[metric] = (sums[metric] ?? 0) + (query[metric] ?? 0);
      }
    }
    means.forEach((values, metric) => {
      values[replicate] = (sums[metric] ?? 0) / queries.length;
    });
  }
  return means;
}

/**
 * The percentile bootstrap of one or more groups of per-query values. Each
 * query contributes a vector (one value per metric); each group is resampled
 * with replacement on its own, from its own seed, so the same group draws the
 * same queries for every method. The macro estimate is the unweighted mean
 * of the group means, computed in every replicate. A group without queries
 * has no estimate and is left out of the macro.
 */
export function bootstrap(
  groups: ReadonlyMap<string, readonly (readonly number[])[]>,
  seed: string,
  settings: BootstrapSettings,
): {
  groups: Map<string, Estimate[]>;
  macro: Estimate[] | null;
} {
  const estimates = new Map<string, Estimate[]>();
  const drawn: { points: number[]; means: Float64Array[] }[] = [];
  for (const [name, queries] of groups) {
    if (queries.length === 0) continue;
    const means = resampledMeans(
      queries,
      `${seed}:${name}`,
      settings.replicates,
    );
    const points = means.map((_, metric) =>
      mean(queries.map((query) => query[metric] ?? 0)),
    );
    drawn.push({ points, means });
    estimates.set(
      name,
      means.map((values, metric) =>
        percentileEstimate(points[metric] ?? 0, values, settings.confidence),
      ),
    );
  }
  const [first] = drawn;
  if (!first) return { groups: estimates, macro: null };
  const macro = first.means.map((_, metric) => {
    const values = new Float64Array(settings.replicates);
    for (let replicate = 0; replicate < settings.replicates; replicate += 1) {
      values[replicate] = mean(
        drawn.map((group) => group.means[metric]?.[replicate] ?? 0),
      );
    }
    return percentileEstimate(
      mean(drawn.map((group) => group.points[metric] ?? 0)),
      values,
      settings.confidence,
    );
  });
  return { groups: estimates, macro };
}
