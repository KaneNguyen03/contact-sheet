import { searchUrl, type Fetcher, type SearchPage } from "./api";
import { createListing, type Listing, type ListingState } from "./listing";

/** What the API says of a search besides its photos: how many it found, the words it searched and those it left out. */
export interface Answered {
  readonly total: number;
  readonly words: readonly string[];
  readonly ignored: readonly string[];
}

interface SearchKept {
  readonly query: string;
  readonly answered: Answered | null;
}

export type SearchState = ListingState & SearchKept;

/** The searches' listing: its key is the words typed, and it keeps what the API says of them. */
export const createSearch = (fetcher: Fetcher): Listing<SearchKept> =>
  createListing<SearchPage, SearchKept>(fetcher, {
    none: { query: "", answered: null },
    urlOf: searchUrl,
    keptOf: (query, page) => ({
      query,
      answered: page && {
        total: page.total,
        words: page.words,
        ignored: page.ignored,
      },
    }),
  });

export type Search = ReturnType<typeof createSearch>;
