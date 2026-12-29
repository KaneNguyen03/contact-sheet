import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from "react";
import { ask, photoUrl, type Photo } from "./api";
import { createGallery, type Gallery } from "./gallery";
import type { Listing, ListingState } from "./listing";
import {
  follow,
  keepPlace,
  keepScroll,
  navigate,
  placeHere,
  routeOf,
  searchHref,
  useAddress,
  type Place,
  type Route,
} from "./route";
import { createSearch, type Search } from "./search";
import { SearchView } from "./search-view";
import {
  focusAfterMore,
  galleryTitle,
  landingOf,
  linkAction,
  pagesToKeep,
  photoTitle,
  searchTitle,
  type PhotoState,
} from "./shell";
import { pageTitle } from "./text";
import {
  GalleryView,
  NotFoundView,
  PhotoFailed,
  PhotoLoading,
  PhotoView,
  Shell,
} from "./views";

const subscribeOnline = (listener: () => void) => {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
};

const useOnline = () =>
  useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );

let arrived = false;

const focusHeading = () => {
  document
    .querySelector<HTMLElement>("main h1")
    ?.focus({ preventScroll: true });
};

type OpenLink = (event: MouseEvent<HTMLAnchorElement>, href: string) => void;

function useListingAndItsPlace<Kept extends object>(
  listing: Listing<Kept>,
  key: string,
  keyOf: (state: ListingState & Kept) => string,
  landing: string,
) {
  const state = useSyncExternalStore(
    listing.subscribe,
    listing.snapshot,
    listing.snapshot,
  );
  const place = useRef<Place>({});
  const landed = useRef<string | null>(null);
  const asked = useRef<number | null>(null);
  const shown = keyOf(state) === key;

  useLayoutEffect(() => {
    place.current = placeHere();
  }, [landing]);

  useEffect(() => {
    if (key) void listing.show(key, placeHere().pages ?? 1);
  }, [listing, key]);

  useEffect(() => keepScroll(), []);

  useEffect(() => {
    if (state.status === "ready" && shown) {
      keepPlace({ pages: pagesToKeep(state, placeHere().pages) });
    }
  }, [state, shown]);

  useEffect(() => {
    if (asked.current === null || state.more === "loading") return;
    const target = focusAfterMore(state, asked.current);
    asked.current = null;
    if (target) document.getElementById(target)?.focus();
  }, [state]);

  useLayoutEffect(() => {
    if (landed.current === landing) return;
    if (
      key &&
      (!shown || (state.status !== "ready" && state.status !== "failed"))
    )
      return;
    const reached = landed.current === null && arrived;
    landed.current = landing;
    const { scrollY, frame, heading } = landingOf(place.current, reached);
    if (scrollY !== undefined) window.scrollTo(0, scrollY);
    const target = frame ? document.getElementById(frame) : null;
    if (target) target.focus({ preventScroll: true });
    else if (heading) focusHeading();
  }, [landing, key, shown, state.status]);

  return {
    state,
    onMore: () => {
      asked.current = state.photos.length;
      void listing.more();
    },
    onRetry: () => void listing.retry(),
    onBroken: (id: string) => void listing.repair(id),
  };
}

function GalleryPage({
  gallery,
  filter,
  open,
  onSearch,
}: {
  gallery: Gallery;
  filter: string;
  open: OpenLink;
  onSearch: (words: string) => void;
}) {
  const { state, onMore, onRetry, onBroken } = useListingAndItsPlace(
    gallery,
    filter,
    (each) => each.filter,
    "gallery",
  );

  useEffect(() => {
    document.title = galleryTitle(state, filter);
  }, [state, filter]);

  return (
    <GalleryView
      state={state}
      open={open}
      onSearch={onSearch}
      onMore={onMore}
      onRetry={onRetry}
      onBroken={onBroken}
    />
  );
}

function SearchPage({
  search,
  query,
  open,
  onSearch,
}: {
  search: Search;
  query: string;
  open: OpenLink;
  onSearch: (words: string) => void;
}) {
  const { state, onMore, onRetry, onBroken } = useListingAndItsPlace(
    search,
    query,
    (each) => each.query,
    `search:${query}`,
  );

  useEffect(() => {
    document.title = searchTitle(query);
  }, [query]);

  return (
    <SearchView
      query={query}
      state={state}
      open={open}
      onSearch={onSearch}
      onMore={onMore}
      onRetry={onRetry}
      onBroken={onBroken}
    />
  );
}

function PhotoPage({ id, open }: { id: string; open: OpenLink }) {
  const [state, setState] = useState<PhotoState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const repaired = useRef(false);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  useEffect(() => {
    const controller = new AbortController();
    let ignore = false;
    setState({ status: "loading" });
    ask<Photo>(fetch, photoUrl(id), controller.signal).then(
      (answer) => {
        if (ignore) return;
        setState(
          answer.ok
            ? { status: "ready", photo: answer.body, broken: false }
            : { status: "failed", failure: answer.failure },
        );
      },
      () => undefined,
    );
    return () => {
      ignore = true;
      controller.abort();
    };
  }, [id, attempt]);

  useEffect(() => {
    document.title = photoTitle(state);
    if (state.status !== "loading" && arrived) focusHeading();
  }, [state]);

  const onBroken = useCallback(() => {
    if (state.status !== "ready") return;
    if (repaired.current) {
      setState({ ...state, broken: true });
      return;
    }
    repaired.current = true;
    const old = state.photo.pictures.large.src;
    void ask<Photo>(fetch, photoUrl(id)).then((answer) => {
      if (answer.ok && answer.body.pictures.large.src !== old) {
        setState({ status: "ready", photo: answer.body, broken: false });
      } else if (!answer.ok && answer.failure === "missing") {
        setState({ status: "failed", failure: "missing" });
      } else {
        setState({ ...state, broken: true });
      }
    });
  }, [id, state]);

  if (state.status === "loading") return <PhotoLoading open={open} />;
  if (state.status === "failed") {
    return state.failure === "missing" ? (
      <NotFoundView photo open={open} />
    ) : (
      <PhotoFailed
        failure={state.failure}
        open={open}
        onRetry={() => setAttempt((value) => value + 1)}
      />
    );
  }
  return (
    <PhotoView
      photo={state.photo}
      broken={state.broken}
      open={open}
      onBroken={onBroken}
    />
  );
}

function Missing({ open }: { open: OpenLink }) {
  useEffect(() => {
    document.title = pageTitle("Not found");
    if (arrived) focusHeading();
  }, []);
  return <NotFoundView photo={false} open={open} />;
}

const keyOf = (route: Route) => {
  if (route.page === "gallery") return `gallery:${route.filter}`;
  if (route.page === "photo") return `photo:${route.id}`;
  return route.page;
};

/** The application: one shell, and the page its address names. */
export function App({ gallery, search }: { gallery: Gallery; search: Search }) {
  const address = useAddress();
  const url = new URL(address, "http://contact-sheet.invalid");
  const route = routeOf(url.pathname, url.search);
  const online = useOnline();

  useEffect(() => {
    window.history.scrollRestoration = "manual";
  }, []);

  const key = keyOf(route);
  const first = useRef(key);
  useEffect(() => {
    if (key !== first.current) arrived = true;
  }, [key]);

  const open = useCallback(
    (event: MouseEvent<HTMLAnchorElement>, href: string) => {
      const fromGallery = Boolean(
        (window.history.state as { fromGallery?: boolean } | null)?.fromGallery,
      );
      const action = linkAction(href, route, fromGallery);
      if (action.kind === "back") {
        event.preventDefault();
        window.history.back();
        return;
      }
      arrived = true;
      follow(event, href, action.place);
      if (!event.defaultPrevented) return;
      if (action.fromGallery !== null) {
        window.history.replaceState({ fromGallery: action.fromGallery }, "");
      }
      if (action.toTop) window.scrollTo(0, 0);
    },
    [route],
  );

  const onSearch = useCallback(
    (words: string) => {
      if (route.page === "search" && route.query === words) {
        if (search.snapshot().status === "failed") void search.retry();
        return;
      }
      arrived = true;
      navigate(searchHref(words));
      window.scrollTo(0, 0);
    },
    [route, search],
  );

  return (
    <Shell page={route.page} online={online} open={open}>
      {route.page === "gallery" ? (
        <GalleryPage
          key="gallery"
          gallery={gallery}
          filter={route.filter}
          open={open}
          onSearch={onSearch}
        />
      ) : route.page === "search" ? (
        <SearchPage
          key="search"
          search={search}
          query={route.query}
          open={open}
          onSearch={onSearch}
        />
      ) : route.page === "photo" ? (
        <PhotoPage key={key} id={route.id} open={open} />
      ) : (
        <Missing open={open} />
      )}
    </Shell>
  );
}

export const browserGallery = () =>
  createGallery((url, init) => fetch(url, init));

export const browserSearch = () =>
  createSearch((url, init) => fetch(url, init));
