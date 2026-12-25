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

/**
 * Merges a downloaded labels file into the hand-checked queries judged so
 * far. A query's pool gains every photo the page showed; its grades gain the
 * photos graded on the page, and a skipped photo stays unjudged. Refuses
 * the whole file, writing nothing, when any query or photo breaks a rule.
 */
export function ingestLabels(
  file: unknown,
  authored: readonly AuthoredHandQuery[],
  judged: readonly HandCheckedQuery[],
  photos: HandPhotos,
): HandCheckedQuery[] {
  const shapeProblems = fileProblems(file);
  if (shapeProblems.length > 0) throw new GoldenProblems(shapeProblems);
  const labels = file as LabelsFile;
  const written = new Map(authored.map((query) => [query.id, query]));
  const merged = new Map(judged.map((query) => [query.id, query]));
  const problems: string[] = [];
  for (const labelled of labels.queries) {
    const query = written.get(labelled.id);
    const before = merged.get(labelled.id);
    if (!query) {
      problems.push(`${labelled.id}: not a query in hand-queries.jsonl`);
      continue;
    }
    for (const source of [labelled, ...(before ? [before] : [])]) {
      if (
        source.text !== query.text ||
        source.queryImageId !== query.queryImageId
      ) {
        problems.push(
          `${labelled.id}: its text or query photo changed since the page was made`,
        );
      }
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
  const queries = [...merged.values()].sort(byId);
  problems.push(...handCheckedProblems(queries, photos));
  if (problems.length > 0) throw new GoldenProblems(problems);
  return queries;
}

/** The hand-checked queries as the lines of `authored/hand-checked.jsonl`. */
export function handCheckedJsonl(queries: readonly HandCheckedQuery[]): string {
  return queries.map((query) => `${JSON.stringify(query)}\n`).join("");
}
