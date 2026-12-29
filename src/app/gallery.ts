import { pageUrl, type Fetcher, type Filter, type GalleryPage } from "./api";
import { createListing, type Listing, type ListingState } from "./listing";

interface GalleryKept {
  readonly filter: string;
  readonly filters: readonly Filter[];
}

export type GalleryState = ListingState & GalleryKept;

/** The gallery's listing: its key is the chosen filter, and it keeps the chips and their counts. */
export const createGallery = (fetcher: Fetcher): Listing<GalleryKept> =>
  createListing<GalleryPage, GalleryKept>(fetcher, {
    none: { filter: "", filters: [] },
    urlOf: pageUrl,
    keptOf: (filter, page, before) => ({
      filter,
      filters: page?.filters ?? before.filters,
    }),
  });

export type Gallery = ReturnType<typeof createGallery>;
