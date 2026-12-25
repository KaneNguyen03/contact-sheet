/** A kind of input a query can carry. */
export type InputKind = "text" | "image";

/**
 * Everything a search method is told about a query: its text, its query
 * photo, or both. Never the query's identifier (a paraphrase query's
 * identifier names its answer), its relevant photos, its labels or its part.
 */
export interface SearchQuery {
  readonly text?: string;
  readonly queryImageId?: string;
}

/** One result of a search, best first; a score, when given, must not rise down the list. */
export interface RankedPhoto {
  readonly imageId: string;
  readonly score?: number;
}

/** A searchable photo as a method may index it: its title and caption, never its labels. */
export interface CorpusPhoto {
  readonly imageId: string;
  readonly title: string;
  readonly caption: string;
}

/**
 * A retrieval method the harness can score. `inputs` lists the inputs it can
 * take; a query that carries any other is not applicable to it.
 */
export interface SearchMethod {
  readonly name: string;
  readonly inputs: readonly InputKind[];
  search(
    query: SearchQuery,
  ): readonly RankedPhoto[] | Promise<readonly RankedPhoto[]>;
}

/** Builds a method over the searchable photos; `seed` is for methods that draw at random. */
export type MethodFactory = (
  corpus: readonly CorpusPhoto[],
  seed: string,
) => SearchMethod;
