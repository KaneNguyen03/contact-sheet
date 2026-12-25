import { GoldenProblems } from "../golden/build.ts";
import {
  handCheckedProblems,
  type AuthoredHandQuery,
  type HandCheckedQuery,
  type HandPhotos,
} from "../golden/hand.ts";
import { byId, sortedRelevance } from "../golden/queries.ts";
import { labelsFormat, type LabelsFile } from "./labels.ts";

type LabelsQuery = LabelsFile["queries"][number];

const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

function fileProblems(file: unknown): string[] {
  const labels = file as Partial<LabelsFile> | null;
  if (labels?.format !== labelsFormat || labels.version !== 1) {
    return [`not a labels file of version 1 (format "${labelsFormat}")`];
  }
  if (!Array.isArray(labels.queries)) return ["the file lists no queries"];
  if (typeof labels.page !== "string") return ["the file names no page"];
  return labels.queries.flatMap((query: Partial<LabelsQuery>, index) => {
    const name = typeof query.id === "string" ? query.id : `query ${index}`;
    const grades = query.grades as Record<string, unknown> | undefined;
    return [
      ...(typeof query.id === "string" ? [] : [`${name}: no identifier`]),
      ...(isStringList(query.shown)
        ? []
        : [`${name}: no list of shown photos`]),
      ...(grades !== null && typeof grades === "object"
        ? Object.entries(grades).flatMap(([imageId, grade]) =>
            query.shown?.includes(imageId)
              ? typeof grade === "number"
                ? []
                : [`${name}: grade of ${imageId} is not a number`]
              : [`${name}: graded photo ${imageId} was not shown`],
          )
        : [`${name}: no grades`]),
    ];
  });
}

/** Thrown when a labels file would change grades already stored; lists each one. */
export class GradeConflicts extends GoldenProblems {}

/** What an ingest did: the merged queries, and the counts the command reports. */
export interface Ingested {
  readonly queries: HandCheckedQuery[];
  readonly page: string;
  readonly added: number;
  readonly replaced: number;
  readonly outsidePool: number;
}

/**
 * Merges a downloaded labels file into the hand-checked queries judged so
 * far. A query's pool gains every photo the page showed; its grades gain the
 * photos graded on the page, and a skipped photo stays unjudged. Refuses
 * the whole file, writing nothing, when any query or photo breaks a rule,
 * when a query appears twice, or when a grade differs from the one stored,
 * unless `overwrite` says to take the file's grades. Photos are matched by
 * query and identifier, not by page: a file from another pool is accepted,
 * and `outsidePool` counts the photos it shows that `pools` does not hold.
 */
export function ingestLabels(
  file: unknown,
  authored: readonly AuthoredHandQuery[],
  judged: readonly HandCheckedQuery[],
  photos: HandPhotos,
  options: {
    readonly overwrite?: boolean;
    readonly pools?: ReadonlyMap<string, ReadonlySet<string>>;
  } = {},
): Ingested {
  const shapeProblems = fileProblems(file);
  if (shapeProblems.length > 0) throw new GoldenProblems(shapeProblems);
  const labels = file as LabelsFile;
  const written = new Map(authored.map((query) => [query.id, query]));
  const merged = new Map(judged.map((query) => [query.id, query]));
  const problems: string[] = [];
  const changed: string[] = [];
  const conflicts: string[] = [];
  const seen = new Set<string>();
  let added = 0;
  let replaced = 0;
  let outsidePool = 0;
  for (const labelled of labels.queries) {
    const query = written.get(labelled.id);
    const before = merged.get(labelled.id);
    if (seen.has(labelled.id)) {
      problems.push(`${labelled.id}: appears more than once in the file`);
      continue;
    }
    seen.add(labelled.id);
    if (!query) {
      problems.push(`${labelled.id}: not a query in hand-queries.jsonl`);
      continue;
    }
    if (
      [labelled, before].some(
        (source) =>
          source &&
          (source.text !== query.text ||
            source.queryImageId !== query.queryImageId),
      )
    ) {
      changed.push(labelled.id);
      continue;
    }
    for (const [imageId, grade] of Object.entries(labelled.grades)) {
      const stored =
        before && Object.hasOwn(before.relevant, imageId)
          ? before.relevant[imageId]
          : undefined;
      if (stored === undefined) added += 1;
      else if (stored !== grade && options.overwrite) replaced += 1;
      else if (stored !== grade) {
        conflicts.push(
          `${labelled.id} ${imageId}: stored grade ${stored}, this file ${grade}`,
        );
      }
    }
    const pool = options.pools?.get(labelled.id);
    if (pool) {
      outsidePool += labelled.shown.filter((id) => !pool.has(id)).length;
    }
    merged.set(labelled.id, {
      id: query.id,
      type: "hand",
      ...(query.text === undefined ? {} : { text: query.text }),
      ...(query.queryImageId === undefined
        ? {}
        : { queryImageId: query.queryImageId }),
      pool: [...new Set([...(before?.pool ?? []), ...labelled.shown])].sort(),
      relevant: sortedRelevance(
        new Map([
          ...Object.entries(before?.relevant ?? {}),
          ...Object.entries(labelled.grades),
        ]),
      ),
    });
  }
  if (changed.length > 0) {
    problems.push(
      `${changed.join(", ")}: the query in hand-queries.jsonl changed after this page was made, so the file's grades are for the old wording. To keep them, put the old line back and ingest again; to start an edited query afresh, give it a new identifier and run pool, which keeps every judgement of the unchanged queries.`,
    );
  }
  const queries = [...merged.values()].sort(byId);
  problems.push(...handCheckedProblems(queries, photos));
  if (problems.length > 0)
    throw new GoldenProblems([...problems, ...conflicts]);
  if (conflicts.length > 0) throw new GradeConflicts(conflicts);
  return { queries, page: labels.page, added, replaced, outsidePool };
}

/** The hand-checked queries as the lines of `authored/hand-checked.jsonl`. */
export function handCheckedJsonl(queries: readonly HandCheckedQuery[]): string {
  return queries.map((query) => `${JSON.stringify(query)}\n`).join("");
}
