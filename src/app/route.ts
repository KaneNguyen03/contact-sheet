import { useSyncExternalStore, type MouseEvent } from "react";

export type Route =
  | { readonly page: "gallery"; readonly filter: string }
  | { readonly page: "photo"; readonly id: string }
  | { readonly page: "search"; readonly query: string }
  | { readonly page: "missing" };

const photoPath = /^\/photo\/([0-9a-f]{16})$/;

/** Reads the page an address names: the gallery, a search, one photo, or none. */
export function routeOf(pathname: string, search: string): Route {
  if (pathname === "/") {
    const filter = new URLSearchParams(search).get("filter");
    return { page: "gallery", filter: filter || "all" };
  }
  if (pathname === "/search") {
    return {
      page: "search",
      query: new URLSearchParams(search).get("q")?.trim() ?? "",
    };
  }
  const photo = photoPath.exec(pathname);
  if (photo?.[1]) return { page: "photo", id: photo[1] };
  return { page: "missing" };
}

export const galleryHref = (filter: string) =>
  filter === "all" ? "/" : `/?filter=${encodeURIComponent(filter)}`;

export const searchHref = (query: string) =>
  `/search?${new URLSearchParams({ q: query })}`;

export const photoHref = (id: string) => `/photo/${id}`;

/** What the gallery and a search keep in a history entry, so back, forward and a reload return to the same place. */
export interface Place {
  readonly scrollY?: number;
  readonly pages?: number;
  readonly opened?: string;
}

const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
};

/** The address the page shows, kept in step with History; `server` stands in where there is no window. */
export const useAddress = (server = "/") =>
  useSyncExternalStore(
    subscribe,
    () => window.location.pathname + window.location.search,
    () => server,
  );

export const placeHere = (): Place =>
  (window.history.state as Place | null) ?? {};

export const keepPlace = (place: Place) =>
  window.history.replaceState({ ...placeHere(), ...place }, "");

/**
 * Keeps the scroll in the history entry once scrolling has stopped for
 * `settle` milliseconds, and again when the page is hidden or left. A reload
 * comes back to the place written once scrolling stopped: Chrome does not keep
 * a write made on `pagehide` during a reload, so a reload within `settle` of
 * the last scroll returns to the place before it.
 */
export function keepScroll(settle = 200) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const keep = () => keepPlace({ scrollY: Math.round(window.scrollY) });
  const scrolled = () => {
    clearTimeout(timer);
    timer = setTimeout(keep, settle);
  };
  const hidden = () => {
    if (document.visibilityState === "hidden") keep();
  };
  window.addEventListener("scroll", scrolled, { passive: true });
  window.addEventListener("pagehide", keep);
  document.addEventListener("visibilitychange", hidden);
  return () => {
    clearTimeout(timer);
    window.removeEventListener("scroll", scrolled);
    window.removeEventListener("pagehide", keep);
    document.removeEventListener("visibilitychange", hidden);
  };
}

/** Opens an address in this page: the scroll of the page left is kept in its history entry. */
export function navigate(href: string, place: Place = {}) {
  keepPlace({ scrollY: window.scrollY, ...place });
  window.history.pushState({}, "", href);
  for (const listener of listeners) listener();
}

/** Follows a link inside the page unless the visitor asked for a new tab or window. */
export function follow(
  event: MouseEvent<HTMLAnchorElement>,
  href: string,
  place: Place = {},
) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  event.preventDefault();
  navigate(href, place);
}
