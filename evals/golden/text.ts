const stopwords = new Set(
  `a about above after again against all also am an and any are as at be
  because been before being below between both but by can could did do does
  doing down during each few for from further had has have having he her here
  hers herself him himself his how i if in into is it its itself just me more
  most my myself no nor not now of off on once only or other our ours
  ourselves out over own same she should so some such than that the their
  theirs them themselves then there these they this those through to too
  under until up very was we were what when where which while who whom why
  will with would you your yours yourself yourselves`.split(/\s+/),
);

const captionScaffolding = new Set(
  `image picture photo photograph see seen visible view look looks looking
  like appear appears appearing present placed kept item items thing things
  object objects something background foreground front back middle left
  right top bottom corner side area surface blur blurred blurry dark light
  color colour colors colours colored coloured food`.split(/\s+/),
);

const wordPattern = /[\p{L}\p{M}]+|\p{N}+/gu;

/** Lower-case words with diacritics folded, so "Bánh mì" and "banh mi" match. */
export function words(text: string): string[] {
  return (
    text
      .normalize("NFKD")
      .toLowerCase()
      .replace(/\p{M}/gu, "")
      .match(wordPattern) ?? []
  );
}

function undoubled(word: string): string {
  return /([b-df-hj-km-np-tv-z])\1$/.test(word) && !/[lsz]$/.test(word)
    ? word.slice(0, -1)
    : word;
}

/**
 * A light English suffix stemmer: plural, -ing, -ed and a final e, so that
 * fry, fries, fried and frying, or bake, baked and baking, share one stem.
 */
export function stem(word: string): string {
  let base = word;
  if (base.length <= 3) return base;
  if (/ies$|ied$/.test(base)) base = `${base.slice(0, -3)}y`;
  else if (/(?:ss|x|z|ch|sh)es$/.test(base)) base = base.slice(0, -2);
  else if (/[^siu]s$/.test(base)) base = base.slice(0, -1);
  if (/ing$/.test(base) && base.length > 5) base = undoubled(base.slice(0, -3));
  else if (/ed$/.test(base) && base.length > 4)
    base = undoubled(base.slice(0, -2));
  base = base.replace(/ie$/, "y");
  return base.length > 3 ? base.replace(/e$/, "") : base;
}

/** The stems of every word that is not an English function word. */
export function contentStems(text: string): Set<string> {
  return new Set(
    words(text)
      .filter((word) => !stopwords.has(word) && !/^\p{L}$/u.test(word))
      .map(stem),
  );
}

/**
 * The stems a caption contributes beyond the scaffolding every Localized
 * Narratives caption repeats ("in this image I can see food in the background").
 */
export function descriptiveStems(text: string): Set<string> {
  const scaffolding = new Set([...captionScaffolding].map(stem));
  return new Set(
    [...contentStems(text)].filter(
      (word) => !scaffolding.has(word) && !/^\p{N}+$/u.test(word),
    ),
  );
}

/**
 * The share of a phrase's content stems that also occur in the source text:
 * 0 when the phrase uses none of its source's words, 1 when it uses only them.
 */
export function overlapShare(phrase: string, source: string): number {
  const phraseStems = contentStems(phrase);
  if (phraseStems.size === 0) return 0;
  const sourceStems = contentStems(source);
  const shared = [...phraseStems].filter((word) => sourceStems.has(word));
  return shared.length / phraseStems.size;
}

/** Whether the words of a term occur, in order, at word starts in the text. */
export function containsTerm(text: string, term: string): boolean {
  const termWords = words(term);
  if (termWords.length === 0) return false;
  const textWords = words(text);
  return textWords.some((_, start) =>
    termWords.every((termWord, offset) => {
      const textWord = textWords[start + offset];
      return (
        textWord !== undefined &&
        (offset === termWords.length - 1
          ? textWord.startsWith(termWord)
          : textWord === termWord)
      );
    }),
  );
}

/** A lower-case identifier fragment: diacritics folded, other characters joined by hyphens. */
export function slug(text: string): string {
  return words(text).join("-");
}
