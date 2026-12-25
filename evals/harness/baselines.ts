import { contentStems } from "../golden/text.ts";
import { seededRandom } from "./bootstrap.ts";
import { cutoff, discount, type QueryScores } from "./metrics.ts";
import type { MethodFactory } from "./method.ts";

/**
 * Ten distinct searchable photos drawn at random for every query, seeded by
 * the run's seed and the query's own inputs. Takes any input and ignores it.
 */
export const randomBaseline: MethodFactory = (corpus, seed) => ({
  name: "random",
  inputs: ["text", "image"],
  search: (query) => {
    const random = seededRandom(`${seed}:random:${JSON.stringify(query)}`);
    const drawn = new Set<number>();
    while (drawn.size < Math.min(cutoff, corpus.length)) {
      drawn.add(Math.floor(random() * corpus.length));
    }
    return [...drawn].map((index) => ({
      imageId: corpus[index]?.imageId ?? "",
    }));
  },
});

/**
 * Ranks photos by how many distinct content-word stems of the query text
 * occur in their title and caption, ties by identifier; photos sharing none
 * are not returned. A floor, not the application's keyword search: no index,
 * no weighting. Takes text only.
 */
export const wordOverlapBaseline: MethodFactory = (corpus) => {
  const photos = corpus.map((photo) => ({
    imageId: photo.imageId,
    stems: contentStems(`${photo.title} ${photo.caption}`),
  }));
  return {
    name: "word-overlap",
    inputs: ["text"],
    search: ({ text = "" }) => {
      const query = [...contentStems(text)];
      return photos
        .map(({ imageId, stems }) => ({
          imageId,
          score: query.filter((stem) => stems.has(stem)).length,
        }))
        .filter(({ score }) => score > 0)
        .sort((a, b) => b.score - a.score || (a.imageId < b.imageId ? -1 : 1))
        .slice(0, cutoff);
    },
  };
};

/**
 * The expected score of the random baseline on one query, from first
 * principles: ten distinct photos drawn uniformly from `corpusSize`.
 */
export function expectedRandomScores(
  relevant: Readonly<Record<string, number>>,
  corpusSize: number,
): QueryScores | null {
  const grades = Object.values(relevant)
    .filter((grade) => grade > 0)
    .sort((a, b) => b - a);
  if (grades.length === 0) return null;
  const drawn = Math.min(cutoff, corpusSize);
  const ranks = Array.from({ length: drawn }, (_, index) => index + 1);
  const ideal = grades
    .slice(0, cutoff)
    .reduce((sum, grade, index) => sum + grade * discount(index + 1), 0);
  const meanGain = grades.reduce((a, b) => a + b, 0) / corpusSize;
  let noneBefore = 1;
  let reciprocalRank = 0;
  for (const rank of ranks) {
    const left = corpusSize - rank + 1;
    reciprocalRank += (noneBefore * grades.length) / left / rank;
    noneBefore *= (left - grades.length) / left;
  }
  return {
    "recall@10": drawn / corpusSize,
    "ndcg@10":
      (meanGain * ranks.reduce((sum, rank) => sum + discount(rank), 0)) / ideal,
    "mrr@10": reciprocalRank,
  };
}
