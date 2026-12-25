import { byId, type SplitName } from "./queries.ts";
import { splitOf } from "./seeded.ts";

/** The grades the owner gives a pooled photo: 0 not relevant, 1 relevant, 2 exactly what was wanted. */
export const handGrades: readonly number[] = [0, 1, 2];

/** One query of the hand-checked set as written in `authored/hand-queries.jsonl`, before any photo is judged. */
export interface AuthoredHandQuery {
  readonly id: string;
  readonly text?: string;
  readonly queryImageId?: string;
  readonly language?: "vi";
  readonly guideline: string;
}

/**
 * One line of `authored/hand-checked.jsonl`. `pool` lists every photo put
 * before the owner; `relevant` holds the grade of each photo the owner
 * judged. A pooled photo without a grade was skipped and is unjudged, like
 * every photo outside the pool.
 */
export interface HandCheckedQuery {
  readonly id: string;
  readonly type: "hand";
  readonly text?: string;
  readonly queryImageId?: string;
  readonly pool: readonly string[];
  readonly relevant: Readonly<Record<string, number>>;
}

/** A hand-checked query with the part the builder gives it. */
export type SplitHandCheckedQuery = HandCheckedQuery & {
  readonly split: SplitName;
};

/** The photos a hand-checked query may name. */
export interface HandPhotos {
  readonly searchable: ReadonlySet<string>;
  readonly heldOut: ReadonlySet<string>;
}

const handPrefix = "hand:";

function queryShapeProblems(
  query: Pick<AuthoredHandQuery, "id" | "text" | "queryImageId">,
  heldOut: ReadonlySet<string>,
  seen: Set<string>,
): string[] {
  const problems: string[] = [];
  if (typeof query.id !== "string" || !query.id.startsWith(handPrefix)) {
    problems.push(`${String(query.id)}: an identifier starts with "hand:"`);
  }
  if (seen.has(query.id)) problems.push(`${query.id}: identifier repeats`);
  seen.add(query.id);
  if (query.text === undefined && query.queryImageId === undefined) {
    problems.push(`${query.id}: needs text, a query photo or both`);
  }
  if (query.text !== undefined && query.text.trim() === "") {
    problems.push(`${query.id}: text is empty`);
  }
  if (query.queryImageId !== undefined && !heldOut.has(query.queryImageId)) {
    problems.push(
      `${query.id}: query photo ${query.queryImageId} is not held out`,
    );
  }
  return problems;
}

/** Every rule an authored hand query breaks. */
export function handQueryProblems(
  queries: readonly AuthoredHandQuery[],
  heldOut: ReadonlySet<string>,
): string[] {
  const seen = new Set<string>();
  return queries.flatMap((query) => [
    ...queryShapeProblems(query, heldOut, seen),
    ...(typeof query.guideline === "string" && query.guideline.trim() !== ""
      ? []
      : [`${query.id}: needs a guideline`]),
    ...(query.language === undefined || query.language === "vi"
      ? []
      : [`${query.id}: language is "vi" or absent`]),
  ]);
}

function photoProblem(
  queryId: string,
  role: string,
  imageId: string,
  photos: HandPhotos,
): string[] {
  if (photos.searchable.has(imageId)) return [];
  return photos.heldOut.has(imageId)
    ? [`${queryId}: ${role} ${imageId} is held out`]
    : [`${queryId}: ${role} ${imageId} is not a manifest row`];
}

/** Every rule a hand-checked file breaks: unknown or held-out photos, grades outside 0 to 2, a query photo not held out. */
export function handCheckedProblems(
  queries: readonly HandCheckedQuery[],
  photos: HandPhotos,
): string[] {
  const seen = new Set<string>();
  return queries.flatMap((query) => {
    const pool = new Set(query.pool);
    return [
      ...queryShapeProblems(query, photos.heldOut, seen),
      ...(query.type === "hand" ? [] : [`${query.id}: type is "hand"`]),
      ...(pool.size === query.pool.length
        ? []
        : [`${query.id}: a pool photo repeats`]),
      ...query.pool.flatMap((imageId) =>
        photoProblem(query.id, "pool photo", imageId, photos),
      ),
      ...Object.entries(query.relevant).flatMap(([imageId, grade]) => [
        ...photoProblem(query.id, "graded photo", imageId, photos),
        ...(pool.has(imageId)
          ? []
          : [`${query.id}: graded photo ${imageId} is not in the pool`]),
        ...(handGrades.includes(grade)
          ? []
          : [
              `${query.id}: grade ${String(grade)} of ${imageId} is not 0, 1 or 2`,
            ]),
      ]),
    ];
  });
}

/** The hand-checked queries with their part, by identifier, as `data/hand-checked-queries.jsonl` holds them. */
export function handCheckedWithSplit(
  queries: readonly HandCheckedQuery[],
  seed: string,
  tuneShare: number,
): SplitHandCheckedQuery[] {
  return queries
    .map((query) => ({
      id: query.id,
      type: query.type,
      split: splitOf(seed, query.id, tuneShare),
      ...(query.text === undefined ? {} : { text: query.text }),
      ...(query.queryImageId === undefined
        ? {}
        : { queryImageId: query.queryImageId }),
      pool: query.pool,
      relevant: query.relevant,
    }))
    .sort(byId);
}
