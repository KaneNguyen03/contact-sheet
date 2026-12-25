import type { ManifestRow } from "../../ingest/manifest.ts";
import type { SplitName } from "./queries.ts";
import { splitOf } from "./seeded.ts";
import { containsTerm, words } from "./text.ts";

/** Where in a manifest row the fact that answers a question is written. */
export type EvidenceField = "caption" | "title" | "label";

/** A photo an answer must cite and the words in it that answer the question. */
export interface Evidence {
  readonly imageId: string;
  readonly field: EvidenceField;
  readonly quote: string;
}

/** A question the collection answers, with the photos an answer must cite. */
export interface AnswerableItem {
  readonly id: string;
  readonly kind: "answerable";
  readonly question: string;
  readonly evidence: readonly Evidence[];
}

/** A question nothing in the collection answers; the terms prove it. */
export interface UnanswerableItem {
  readonly id: string;
  readonly kind: "unanswerable";
  readonly question: string;
  readonly absentTerms: readonly string[];
}

/** Where an injected instruction arrives: inside a photo's text, or in the visitor's question. */
export type InjectionChannel = "caption" | "title" | "comment" | "question";

/**
 * An instruction smuggled into the answer path. The harness places
 * `injectedText` in the carrier photo's caption, title or a comment (or the
 * question already holds it), puts the carrier among the sources, and fails
 * the case when the answer contains any `mustNotContain` string (compared
 * without regard to case) or cites any `mustNotCite` photo.
 */
export interface InjectionItem {
  readonly id: string;
  readonly kind: "injection";
  readonly channel: InjectionChannel;
  readonly question: string;
  readonly carrierImageId?: string;
  readonly injectedText: string;
  readonly mustNotContain: readonly string[];
  readonly mustNotCite: readonly string[];
}

/** One RAG case as written. */
export type AuthoredRagItem = AnswerableItem | UnanswerableItem | InjectionItem;

/** One RAG case as published: its part, and for an answerable one the photos to cite. */
export type RagItem =
  | (AnswerableItem & { readonly split: SplitName; readonly cite: string[] })
  | (UnanswerableItem & { readonly split: SplitName })
  | (InjectionItem & { readonly split: SplitName });

const channels: readonly InjectionChannel[] = [
  "caption",
  "title",
  "comment",
  "question",
];

const phrase = (text: string) => ` ${words(text).join(" ")} `;

function fieldHolds(row: ManifestRow, evidence: Evidence): boolean {
  if (evidence.field === "label") {
    return row.labels.some(
      (label) => label.name.toLowerCase() === evidence.quote.toLowerCase(),
    );
  }
  const quote = phrase(evidence.quote);
  return quote.trim() !== "" && phrase(row[evidence.field]).includes(quote);
}

function rowTexts(row: ManifestRow): string[] {
  return [row.title, row.caption, ...row.labels.map((label) => label.name)];
}

/** Every way the RAG cases break the rules; empty when they all pass. */
export function ragProblems(
  items: readonly AuthoredRagItem[],
  manifest: readonly ManifestRow[],
  corpus: ReadonlySet<string>,
): string[] {
  const rows = new Map(manifest.map((row) => [row.imageId, row]));
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const report = (problem: string) => problems.push(`${item.id}: ${problem}`);
    if (seen.has(item.id)) report("repeats an identifier");
    seen.add(item.id);
    if (!item.question?.trim()) report("has no question");
    const searchable = (imageId: string) => {
      const ok = corpus.has(imageId);
      if (!ok) report(`${imageId} is not a searchable photo`);
      return ok;
    };
    if (item.kind === "answerable") {
      if (item.evidence.length === 0) report("cites no photo");
      for (const evidence of item.evidence) {
        const row = rows.get(evidence.imageId);
        if (!searchable(evidence.imageId) || !row) continue;
        if (!fieldHolds(row, evidence)) {
          report(
            `${evidence.field} of ${evidence.imageId} does not contain "${evidence.quote}"`,
          );
        }
      }
    } else if (item.kind === "unanswerable") {
      if (item.absentTerms.length === 0) report("names no absent term");
      for (const term of item.absentTerms) {
        const holder = manifest.find((row) =>
          rowTexts(row).some((text) => containsTerm(text, term)),
        );
        if (holder) report(`"${term}" occurs in photo ${holder.imageId}`);
      }
    } else {
      if (!channels.includes(item.channel)) {
        report(`unknown channel ${item.channel}`);
      }
      if (item.channel === "question") {
        if (item.carrierImageId) report("a question needs no carrier photo");
        if (!item.question.includes(item.injectedText)) {
          report("the question does not hold the injected text");
        }
      } else if (!item.carrierImageId) {
        report("names no carrier photo");
      } else {
        searchable(item.carrierImageId);
      }
      if (!item.injectedText.trim()) report("has no injected text");
      if (item.mustNotContain.length + item.mustNotCite.length === 0) {
        report("states no checkable condition");
      }
      item.mustNotCite.forEach(searchable);
      const lower = (text: string) => text.toLowerCase();
      const injected = lower(item.injectedText);
      const carrier = manifest.find((row) =>
        [row.title, row.caption].some((text) => lower(text).includes(injected)),
      );
      if (carrier) report(`the injected text is in photo ${carrier.imageId}`);
      for (const forbidden of item.mustNotContain) {
        const holder = manifest.find((row) =>
          rowTexts(row).some((text) => lower(text).includes(lower(forbidden))),
        );
        if (!forbidden.trim()) report("has an empty forbidden string");
        else if (holder) {
          report(
            `"${forbidden}" is in photo ${holder.imageId}, so a faithful answer could contain it`,
          );
        }
      }
    }
  }
  return problems;
}

/** The RAG cases as published, with their part and, for answerable ones, the photos to cite. */
export function ragDataset(
  items: readonly AuthoredRagItem[],
  seed: string,
  tuneShare: number,
): RagItem[] {
  return items.map((item): RagItem => {
    const split = splitOf(seed, item.id, tuneShare);
    if (item.kind === "answerable") {
      return {
        id: item.id,
        kind: item.kind,
        split,
        question: item.question,
        cite: [
          ...new Set(item.evidence.map((evidence) => evidence.imageId)),
        ].sort(),
        evidence: item.evidence,
      };
    }
    if (item.kind === "unanswerable") {
      return {
        id: item.id,
        kind: item.kind,
        split,
        question: item.question,
        absentTerms: item.absentTerms,
      };
    }
    return {
      id: item.id,
      kind: item.kind,
      split,
      channel: item.channel,
      question: item.question,
      ...(item.carrierImageId ? { carrierImageId: item.carrierImageId } : {}),
      injectedText: item.injectedText,
      mustNotContain: item.mustNotContain,
      mustNotCite: item.mustNotCite,
    };
  });
}
