import { describe, expect, test } from "vitest";
import { discount, scoreRanking, type QueryScores } from "./metrics.ts";

const ones = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, 1]));
const misses = (count: number) =>
  Array.from({ length: count }, (_, index) => `miss-${index + 1}`);

function expectScores(
  scores: QueryScores | null,
  expected: Record<keyof QueryScores, number>,
) {
  expect(scores).not.toBeNull();
  for (const [name, value] of Object.entries(expected)) {
    expect(scores?.[name as keyof QueryScores], name).toBeCloseTo(value, 4);
  }
}

describe("hand-computed rankings", () => {
  test("the discount of rank r is 1 / log2(r + 1): 1 at rank 1, 1/log2 3 = 0.6309 at rank 2, 1/2 at rank 3", () => {
    expect(discount(1)).toBe(1);
    expect(discount(2)).toBeCloseTo(0.6309, 4);
    expect(discount(3)).toBe(0.5);
  });

  test("three relevant, hits at ranks 1 and 3: Recall@10 = 2/3, nDCG@10 = (1 + 1/2) / (1 + 1/log2 3 + 1/2) = 0.7039, MRR@10 = 1", () => {
    expectScores(scoreRanking(["a", "x", "b", "y"], ones("a", "b", "c")), {
      "recall@10": 2 / 3,
      "ndcg@10": 0.7039,
      "mrr@10": 1,
    });
  });

  test("one relevant photo at rank 4: Recall@10 = 1, nDCG@10 = 1/log2 5 = 0.4307, MRR@10 = 1/4", () => {
    expectScores(scoreRanking(["x", "y", "z", "c"], ones("c")), {
      "recall@10": 1,
      "ndcg@10": 0.4307,
      "mrr@10": 0.25,
    });
  });

  test("graded gains 1, 3, 0, 2 against the ideal 3, 2, 1, 1: nDCG@10 = (1 + 3/log2 3 + 2/log2 5) / (3 + 2/log2 3 + 1/2 + 1/log2 5) = 0.7230, Recall@10 = 3/4", () => {
    expectScores(
      scoreRanking(["c", "a", "x", "b"], { a: 3, b: 2, c: 1, d: 1 }),
      { "recall@10": 0.75, "ndcg@10": 0.723, "mrr@10": 1 },
    );
  });

  test("twelve relevant, one hit at rank 1: the ideal ranking comes from all twelve, so nDCG@10 = 1 / (sum of 1/log2(i + 1) for i = 1..10) = 1/4.5436 = 0.2201, Recall@10 = 1/12", () => {
    const relevant = ones(...Array.from({ length: 12 }, (_, i) => `r${i}`));
    expectScores(scoreRanking(["r0", ...misses(9)], relevant), {
      "recall@10": 1 / 12,
      "ndcg@10": 0.2201,
      "mrr@10": 1,
    });
  });

  test("twenty relevant and all ten results relevant: nDCG@10 = 1 and Recall@10 = 10/20, its ceiling", () => {
    const ids = Array.from({ length: 20 }, (_, i) => `r${i}`);
    expectScores(scoreRanking(ids.slice(0, 10), ones(...ids)), {
      "recall@10": 0.5,
      "ndcg@10": 1,
      "mrr@10": 1,
    });
  });
});

describe("the cut-off", () => {
  test("a relevant photo at rank 10 counts: Recall@10 = 1, nDCG@10 = 1/log2 11 = 0.2891, MRR@10 = 1/10", () => {
    expectScores(scoreRanking([...misses(9), "a"], ones("a")), {
      "recall@10": 1,
      "ndcg@10": 0.2891,
      "mrr@10": 0.1,
    });
  });

  test("a relevant photo at rank 11 does not count: every metric is 0", () => {
    expectScores(scoreRanking([...misses(10), "a"], ones("a")), {
      "recall@10": 0,
      "ndcg@10": 0,
      "mrr@10": 0,
    });
  });
});

describe("edge cases", () => {
  test("fewer than ten relevant photos: Recall@10 divides by the number relevant, so 1 of 2 found is 1/2", () => {
    expectScores(scoreRanking(["b", ...misses(9)], ones("a", "b")), {
      "recall@10": 0.5,
      "ndcg@10": 1 / (1 + 0.6309),
      "mrr@10": 1,
    });
  });

  test("a repeated photo keeps its rank but earns nothing: a, a, b with a and b relevant gives nDCG@10 = (1 + 1/2) / (1 + 1/log2 3) = 0.9197, Recall@10 = 1", () => {
    expectScores(scoreRanking(["a", "a", "b"], ones("a", "b")), {
      "recall@10": 1,
      "ndcg@10": 0.9197,
      "mrr@10": 1,
    });
  });

  test("an identifier not in the corpus takes a rank and earns nothing, even one named like an object property: MRR@10 = 1/2, nDCG@10 = 1/log2 3 = 0.6309", () => {
    for (const unknown of ["not-a-photo", "constructor", "__proto__"]) {
      expectScores(scoreRanking([unknown, "a"], ones("a")), {
        "recall@10": 1,
        "ndcg@10": 0.6309,
        "mrr@10": 0.5,
      });
    }
  });

  test("fewer than ten results: the missing positions earn nothing, so b alone of a and b gives Recall@10 = 1/2, nDCG@10 = 1 / (1 + 1/log2 3) = 0.6131", () => {
    expectScores(scoreRanking(["b"], ones("a", "b")), {
      "recall@10": 0.5,
      "ndcg@10": 0.6131,
      "mrr@10": 1,
    });
  });

  test("an empty list scores 0 on every metric", () => {
    expectScores(scoreRanking([], ones("a")), {
      "recall@10": 0,
      "ndcg@10": 0,
      "mrr@10": 0,
    });
  });

  test("a query with no photo graded above 0 has no score", () => {
    expect(scoreRanking(["a"], {})).toBeNull();
    expect(scoreRanking(["a"], { a: 0 })).toBeNull();
  });

  test("a judged photo of grade 0 earns nothing and is not counted as relevant: b (grade 0), a (grade 2) gives Recall@10 = 1/1, nDCG@10 = (2/log2 3) / 2 = 0.6309, MRR@10 = 1/2", () => {
    expectScores(scoreRanking(["b", "a"], { a: 2, b: 0 }), {
      "recall@10": 1,
      "ndcg@10": 0.6309,
      "mrr@10": 0.5,
    });
  });
});
