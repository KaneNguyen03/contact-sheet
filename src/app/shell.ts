import type { Failure, Photo } from "./api";
import type { GalleryState } from "./gallery";
import type { ListingState } from "./listing";
import type { Place, Route } from "./route";
import { pageTitle, titleOf } from "./text";

/** The photo page's own state: loading, shown, or failed with the reason. */
export type PhotoState =
  | { readonly status: "loading" }
  | {
      readonly status: "ready";
      readonly photo: Photo;
      readonly broken: boolean;
    }
  | { readonly status: "failed"; readonly failure: Failure };

/** The gallery's page title: the chosen filter's name, none for every frame. */
export function galleryTitle(state: GalleryState, filter: string) {
  const name = state.filters.find((each) => each.slug === filter)?.name;
  return pageTitle(filter === "all" || !name ? "" : name);
}

/** A search's page title: the words searched, in quotes. */
export const searchTitle = (query: string) =>
  pageTitle(query ? `“${query}”` : "Search");

/** The photo page's title while it loads, once shown, and when it failed. */
export function photoTitle(state: PhotoState) {
  if (state.status === "loading") return pageTitle("Photo");
  if (state.status === "ready") return pageTitle(titleOf(state.photo));
  return pageTitle(
    state.failure === "missing" ? "Photo not found" : "Photo not loaded",
  );
}

/** Where a listing lands once its frames are back: the scroll its entry kept, and focus on the frame opened from it, else on the heading after a change of page. */
export function landingOf(place: Place, arrived: boolean) {
  return {
    scrollY: place.scrollY,
    frame: place.opened ? `frame-${place.opened}` : null,
    heading: arrived,
  };
}

/** What a click on a link inside the page does. */
export type LinkAction =
  | { readonly kind: "back" }
  | {
      readonly kind: "follow";
      readonly place: Place;
      readonly fromGallery: boolean | null;
      readonly toTop: boolean;
    };

/**
 * "Back to the collection" from a photo opened in the gallery goes back in
 * history, so the gallery's place is kept; any other link opens its address,
 * a photo opened from the gallery remembers which frame it was, and only a
 * change of filter stays at the gallery's scroll.
 */
export function linkAction(
  href: string,
  route: Route,
  fromGallery: boolean,
): LinkAction {
  if (href === "/" && route.page === "photo" && fromGallery) {
    return { kind: "back" };
  }
  const photo = /^\/photo\/([0-9a-f]{16})$/.exec(href)?.[1];
  const staysInGallery =
    route.page === "gallery" && (href === "/" || href.startsWith("/?"));
  return {
    kind: "follow",
    place: photo ? { opened: photo } : {},
    fromGallery: photo ? route.page === "gallery" : null,
    toTop: !staysInGallery,
  };
}

/** The pages a listing's entry keeps: never fewer than it held, so a page that failed while the list came back is asked for again; after a restart, what is shown. */
export const pagesToKeep = (state: ListingState, held: number | undefined) =>
  state.restarted ? state.pages : Math.max(state.pages, held ?? 1);

/** Where focus goes once "Show frames" or its "Try again" has an answer: the first new frame, the first frame after a restart, or the button that tries again. */
export function focusAfterMore(state: ListingState, shownBefore: number) {
  if (state.more === "loading") return null;
  if (state.more === "failed") return "more-retry";
  const first = state.photos[state.restarted ? 0 : shownBefore];
  return first ? `frame-${first.id}` : null;
}
