import type { ManifestRow } from "../../ingest/manifest.ts";
import type { UnsplitQuery } from "./labels.ts";
import { proportionalCounts, seededOrder } from "./seeded.ts";
import { contentStems, descriptiveStems, overlapShare, words } from "./text.ts";

/** One paraphrase as written: the source photo, the phrase, and who wrote it when. */
export interface AuthoredParaphrase {
  readonly imageId: string;
  readonly text: string;
  readonly model: string;
  readonly date: string;
}

/** Limits every paraphrase and its source must meet. */
export interface ParaphraseRules {
  readonly count: number;
  readonly minDescriptiveWords: number;
  readonly maxOverlap: number;
  readonly maxWords: number;
  readonly maxCharacters: number;
  readonly minContentWords: number;
  readonly readingShare: number;
}

/** The text a paraphrase may draw on: the photo's title and caption. */
export function sourceText(row: ManifestRow): string {
  return `${row.title}\n${row.caption}`;
}

/** Whether a caption says enough beyond the Localized Narratives scaffolding to search for. */
export function isSearchableCaption(
  caption: string,
  rules: ParaphraseRules,
): boolean {
  return descriptiveStems(caption).size >= rules.minDescriptiveWords;
}

/**
 * The photos to paraphrase: per theme tier in proportion to the tier sizes,
 * in seeded order, skipping captions that describe nothing searchable.
 */
export function paraphraseSources(
  rows: readonly ManifestRow[],
  rules: ParaphraseRules,
  seed: string,
): ManifestRow[] {
  const tiers = [...new Set(rows.map((row) => row.tier))].sort((a, b) => a - b);
  const allocation = proportionalCounts(
    rules.count,
    tiers.map((tier) => rows.filter((row) => row.tier === tier).length),
  );
  return tiers.flatMap((tier, index) => {
    const wanted = allocation[index] ?? 0;
    const chosen = seededOrder(
      rows.filter((row) => row.tier === tier),
      `${seed}:paraphrase`,
      (row) => row.imageId,
    )
      .filter((row) => isSearchableCaption(row.caption, rules))
      .slice(0, wanted);
    if (chosen.length < wanted) {
      throw new Error(
        `tier ${tier} has ${chosen.length} searchable captions, ${wanted} wanted`,
      );
    }
    return chosen;
  });
}

const paraphraseId = (imageId: string) => `paraphrase:${imageId}`;

/** Every way the written paraphrases break the rules; empty when they all pass. */
export function paraphraseProblems(
  entries: readonly AuthoredParaphrase[],
  sources: readonly ManifestRow[],
  rules: ParaphraseRules,
): string[] {
  const sourceById = new Map(sources.map((row) => [row.imageId, row]));
  const seenSources = new Set<string>();
  const seenTexts = new Map<string, string>();
  const problems: string[] = [];
  for (const entry of entries) {
    const id = paraphraseId(entry.imageId);
    const report = (problem: string) => problems.push(`${id}: ${problem}`);
    const source = sourceById.get(entry.imageId);
    if (!source) report("is not one of the chosen source photos");
    if (seenSources.has(entry.imageId)) report("has more than one paraphrase");
    seenSources.add(entry.imageId);
    if (!entry.model?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date ?? "")) {
      report("has no model or date");
    }
    const text = entry.text?.trim() ?? "";
    if (!text) {
      report("is empty");
      continue;
    }
    const wordCount = text.split(/\s+/).length;
    if (wordCount > rules.maxWords) {
      report(`has ${wordCount} words (limit ${rules.maxWords})`);
    }
    const characters = [...text].length;
    if (characters > rules.maxCharacters) {
      report(`has ${characters} characters (limit ${rules.maxCharacters})`);
    }
    if (contentStems(text).size < rules.minContentWords) {
      report(`has fewer than ${rules.minContentWords} content words`);
    }
    if (source) {
      const share = overlapShare(text, sourceText(source));
      if (share > rules.maxOverlap) {
        report(
          `shares ${Math.round(share * 100)}% of its content words with its caption and title (limit ${Math.round(rules.maxOverlap * 100)}%)`,
        );
      }
    }
    const normalised = words(text).join(" ");
    const earlier = seenTexts.get(normalised);
    if (earlier) report(`repeats the text of ${earlier}`);
    else seenTexts.set(normalised, id);
  }
  for (const source of sources) {
    if (!seenSources.has(source.imageId)) {
      problems.push(
        `${paraphraseId(source.imageId)}: no paraphrase written for this source photo`,
      );
    }
  }
  return problems;
}

/** One known-item query per paraphrase: its source photo is the one relevant item. */
export function paraphraseQueries(
  entries: readonly AuthoredParaphrase[],
): UnsplitQuery[] {
  return entries.map((entry) => ({
    id: paraphraseId(entry.imageId),
    type: "paraphrase",
    text: entry.text.trim(),
    relevant: { [entry.imageId]: 1 },
  }));
}

/** The share of a paraphrase's content words found in its source, rounded to two places. */
export function roundedOverlap(
  entry: AuthoredParaphrase,
  source: ManifestRow,
): string {
  return overlapShare(entry.text, sourceText(source)).toFixed(2);
}

const csvField = (value: string | number) =>
  `"${String(value).replaceAll('"', '""')}"`;

/** The owner's reading sample: a seeded share of the paraphrases, each beside its title and caption. */
export function readingSampleCsv(
  entries: readonly AuthoredParaphrase[],
  sources: readonly ManifestRow[],
  rules: ParaphraseRules,
  seed: string,
): string {
  const sourceById = new Map(sources.map((row) => [row.imageId, row]));
  const size = Math.round(entries.length * rules.readingShare);
  const sample = seededOrder(
    entries,
    `${seed}:reading`,
    (entry) => entry.imageId,
  )
    .slice(0, size)
    .flatMap((entry) => {
      const source = sourceById.get(entry.imageId);
      return source ? [{ entry, source }] : [];
    });
  const header = ["id", "tier", "title", "caption", "paraphrase", "overlap"];
  const lines = sample.map(({ entry, source }) =>
    [
      paraphraseId(entry.imageId),
      source.tier,
      source.title,
      source.caption,
      entry.text.trim(),
      roundedOverlap(entry, source),
    ]
      .map(csvField)
      .join(","),
  );
  return [header.map(csvField).join(","), ...lines].join("\n") + "\n";
}
