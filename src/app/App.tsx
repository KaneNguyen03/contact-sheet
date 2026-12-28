import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from "react";
import { ask, photoUrl, type Failure, type Photo } from "./api";
import { createGallery, type Gallery } from "./gallery";
import {
  follow,
  keepPlace,
  placeHere,
  routeOf,
  useAddress,
  type Route,
} from "./route";
import { pageTitle } from "./text";
import {
  GalleryView,
  NotFoundView,
  PhotoFailed,
  PhotoLoading,
  PhotoView,
  Shell,
  titleOf,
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

function GalleryPage({
  gallery,
  filter,
  open,
}: {
  gallery: Gallery;
  filter: string;
  open: (event: MouseEvent<HTMLAnchorElement>, href: string) => void;
}) {
  const state = useSyncExternalStore(
    gallery.subscribe,
    gallery.snapshot,
    gallery.snapshot,
  );
  const place = useRef(placeHere());
  const restored = useRef(false);

  useEffect(() => {
    void gallery.show(filter, placeHere().pages ?? 1);
  }, [gallery, filter]);

  useEffect(() => {
    if (state.status === "ready" && state.filter === filter) {
      keepPlace({ pages: state.pages });
    }
  }, [state.status, state.pages, state.filter, filter]);

  useEffect(() => {
    const name = state.filters.find((each) => each.slug === filter)?.name;
    document.title = pageTitle(filter === "all" || !name ? "" : name);
  }, [state.filters, filter]);

  useLayoutEffect(() => {
    if (restored.current || state.filter !== filter) return;
    if (state.status !== "ready" && state.status !== "failed") return;
    restored.current = true;
    const { scrollY, opened } = place.current;
    if (scrollY !== undefined) window.scrollTo(0, scrollY);
    const frame = opened ? document.getElementById(`frame-${opened}`) : null;
    if (frame) frame.focus({ preventScroll: true });
    else if (arrived) focusHeading();
  }, [state.status, state.filter, filter]);

  return (
    <GalleryView
      state={state}
      open={open}
      onMore={() => void gallery.more()}
      onRetry={() => void gallery.retry()}
      onBroken={(id) => void gallery.repair(id)}
    />
  );
}

type PhotoState =
  | { readonly status: "loading" }
  | {
      readonly status: "ready";
      readonly photo: Photo;
      readonly broken: boolean;
    }
  | { readonly status: "failed"; readonly failure: Failure };

function PhotoPage({
  id,
  open,
}: {
  id: string;
  open: (event: MouseEvent<HTMLAnchorElement>, href: string) => void;
}) {
  const [state, setState] = useState<PhotoState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const repaired = useRef(false);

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
    if (state.status === "loading") {
      document.title = pageTitle("Photo");
      return;
    }
    document.title = pageTitle(
      state.status === "ready"
        ? titleOf(state.photo)
        : state.failure === "missing"
          ? "Photo not found"
          : "Photo not loaded",
    );
    if (arrived) focusHeading();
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

function Missing({
  open,
}: {
  open: (event: MouseEvent<HTMLAnchorElement>, href: string) => void;
}) {
  useEffect(() => {
    document.title = pageTitle("Not found");
    if (arrived) focusHeading();
  }, []);
  return <NotFoundView photo={false} open={open} />;
}

const keyOf = (route: Route) =>
  route.page === "gallery"
    ? `gallery:${route.filter}`
    : route.page === "photo"
      ? `photo:${route.id}`
      : "missing";

/** The application: one shell, and the page its address names. */
export function App({ gallery }: { gallery: Gallery }) {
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
      if (href === "/" && route.page === "photo" && fromGallery) {
        event.preventDefault();
        window.history.back();
        return;
      }
      const photo = /^\/photo\/([0-9a-f]{16})$/.exec(href)?.[1];
      arrived = true;
      follow(event, href, photo ? { opened: photo } : {});
      if (!event.defaultPrevented) return;
      if (photo) {
        window.history.replaceState(
          { fromGallery: route.page === "gallery" },
          "",
        );
      }
      const staysInGallery =
        route.page === "gallery" && (href === "/" || href.startsWith("/?"));
      if (!staysInGallery) window.scrollTo(0, 0);
    },
    [route.page],
  );

  return (
    <Shell page={route.page} online={online} open={open}>
      {route.page === "gallery" ? (
        <GalleryPage
          key="gallery"
          gallery={gallery}
          filter={route.filter}
          open={open}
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
