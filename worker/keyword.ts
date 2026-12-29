/** The full-text table as `migrations/0001_photos.sql` creates it; a test holds the migration to this text, and the eval harness builds its own copy from it. */
export const searchTable = `CREATE VIRTUAL TABLE search_fts USING fts5 (
  title,
  caption,
  comments,
  tokenize = 'porter unicode61 remove_diacritics 2'
);`;

/** How long a search may be: the characters the route takes, and the words of them that are searched. */
export const searchLimits = { characters: 200, words: 10 } as const;

/** How much a word found in each column counts, in the order `bm25()` takes them. */
export const columnWeights = { title: 0.5, caption: 1, comments: 1 } as const;

const everydayWords = new Set(
  `a about after again against all also am an and any are as at be because
  been before being between both but by can could did do does doing down
  during each few for from further had has have having he her here hers him
  his how i if in into is it its just me more most my no nor not now of off
  on once only or other our out over own same she should so some such than
  that the their them then there these they this those through to too under
  until up very was we were what when where which while who whom why will
  with would you your
  image images picture pictures photo photos photograph photographs pic pics
  show find see looking want please`.split(/\s+/),
);

const wordPattern = /[\p{L}\p{M}\p{N}\p{Co}]+/gu;

const folded = (word: string) =>
  word.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

/** What a visitor's text becomes: the words searched, the words left out, and the full-text expression that finds any of them. */
export interface SearchWords {
  readonly words: readonly string[];
  readonly ignored: readonly string[];
  readonly any: string;
}

/**
 * Turns any text into words to search, never into syntax. A word is a run of
 * letters, marks and digits, as the table's tokenizer reads it; everything
 * else (quotes, `*`, `-`, `:`, brackets, emoji) only separates words. Everyday
 * English words and single letters from a to z are left out as typed, so "to"
 * is left out and "tô" searched. A word typed twice, whatever its marks, is
 * searched once, and only the first `searchLimits.words` words are. Each word
 * is quoted, so `NEAR`, `AND`, `OR` and `NOT` are words too.
 */
export function searchWords(text: string): SearchWords {
  const words = new Map<string, string>();
  const ignored = new Set<string>();
  for (const word of text.normalize("NFC").toLowerCase().match(wordPattern) ??
    []) {
    if (everydayWords.has(word) || /^[a-z]$/.test(word)) ignored.add(word);
    else if (words.has(folded(word))) continue;
    else if (words.size === searchLimits.words) ignored.add(word);
    else words.set(folded(word), word);
  }
  return {
    words: [...words.values()],
    ignored: [...ignored],
    any: [...words.values()].map((word) => `"${word}"`).join(" OR "),
  };
}

const score = `round(bm25(search_fts, ${columnWeights.title}, ${columnWeights.caption}, ${columnWeights.comments}), 6)`;

/**
 * The one ranking the route and the eval harness run, over `search_fts` and
 * `images`: photos with any of the words, by `bm25()` with `columnWeights`,
 * ties by photo id; `total` counts them all. Binds `?1` to `SearchWords.any`,
 * `?2` to the page size and `?3` to the photos before the page. `columns` may
 * use the table's auxiliary functions, such as `highlight()`.
 */
export const rankedSql = (columns: string) =>
  `SELECT ${columns}, (SELECT count(*) FROM search_fts WHERE search_fts MATCH ?1) AS total
FROM search_fts JOIN images i ON i.position = search_fts.rowid
WHERE search_fts MATCH ?1
ORDER BY ${score}, i.id
LIMIT ?2 OFFSET ?3`;
