import {
  ask,
  photoUrl,
  type Answer,
  type Failure,
  type Fetcher,
  type Frame,
  type Photo,
} from "./api";

/** One page of frames as an answer gives it, with the cursor of the next. */
export interface ListingPage {
  readonly photos: readonly Frame[];
  readonly next: string | null;
}

/** What every listing of frames keeps while a visitor looks at it. */
export interface ListingState {
  readonly photos: readonly Frame[];
  readonly next: string | null;
  readonly pages: number;
  readonly status: "idle" | "loading" | "ready" | "failed";
  readonly failure: Failure | null;
  readonly more: "idle" | "loading" | "failed";
  readonly moreFailure: Failure | null;
  readonly restarted: boolean;
  readonly broken: Readonly<Record<string, "gone" | "failed">>;
}

/** What tells one listing from another: the address of its pages, and what it keeps of an answer besides its frames. */
export interface ListingKind<Page extends ListingPage, Kept> {
  readonly none: Kept;
  readonly urlOf: (key: string, cursor: string | null) => string;
  readonly keptOf: (key: string, page: Page | null, before: Kept) => Kept;
}

const blank: ListingState = {
  photos: [],
  next: null,
  pages: 0,
  status: "loading",
  failure: null,
  more: "idle",
  moreFailure: null,
  restarted: false,
  broken: {},
};

/**
 * Holds one listing for the whole visit, so a photo page and the back button
 * return to the same frames. An answer to a request that a later one has
 * replaced is dropped.
 */
export function createListing<Page extends ListingPage, Kept extends object>(
  fetcher: Fetcher,
  kind: ListingKind<Page, Kept>,
) {
  type State = ListingState & Kept;
  let key = "";
  let state: State = { ...blank, ...kind.none, status: "idle" };
  let generation = 0;
  let controller: AbortController | undefined;
  const repairing = new Set<string>();
  const listeners = new Set<() => void>();
  const set = (next: State) => {
    state = next;
    for (const listener of listeners) listener();
  };
  const settled = <Body>(answer: Promise<Answer<Body>>) =>
    answer.catch(() => undefined);

  async function load(nextKey: string, pages: number, restarted: boolean) {
    generation += 1;
    const mine = generation;
    controller?.abort();
    controller = new AbortController();
    const signal = controller.signal;
    key = nextKey;
    set({ ...blank, ...kind.keptOf(key, null, state), restarted });
    let photos: readonly Frame[] = [];
    let next: string | null = null;
    let last: Page | null = null;
    let loaded = 0;
    let laterFailure: Failure | null = null;
    do {
      const answer: Answer<Page> | undefined = await settled(
        ask<Page>(fetcher, kind.urlOf(key, next), signal),
      );
      if (mine !== generation || !answer) return;
      if (!answer.ok) {
        if (loaded === 0) {
          set({ ...state, status: "failed", failure: answer.failure });
          return;
        }
        laterFailure = answer.failure;
        break;
      }
      last = answer.body;
      photos = [...photos, ...answer.body.photos];
      next = answer.body.next;
      loaded += 1;
    } while (next && loaded < pages);
    set({
      ...state,
      ...kind.keptOf(key, last, state),
      photos,
      next,
      pages: loaded,
      status: "ready",
      ...(laterFailure ? { more: "failed", moreFailure: laterFailure } : {}),
    });
  }

  async function more() {
    if (state.status !== "ready" || !state.next || state.more === "loading") {
      return;
    }
    const mine = generation;
    const signal = controller?.signal;
    set({ ...state, more: "loading", moreFailure: null });
    const answer = await settled(
      ask<Page>(fetcher, kind.urlOf(key, state.next), signal),
    );
    if (mine !== generation || !answer) return;
    if (!answer.ok) {
      if (answer.failure === "refused") {
        await load(key, 1, true);
        return;
      }
      set({ ...state, more: "failed", moreFailure: answer.failure });
      return;
    }
    set({
      ...state,
      ...kind.keptOf(key, answer.body, state),
      photos: [...state.photos, ...answer.body.photos],
      next: answer.body.next,
      pages: state.pages + 1,
      more: "idle",
    });
  }

  async function repair(id: string) {
    if (repairing.has(id)) {
      set({ ...state, broken: { ...state.broken, [id]: "failed" } });
      return;
    }
    repairing.add(id);
    const mine = generation;
    const answer = await settled(ask<Photo>(fetcher, photoUrl(id)));
    if (mine !== generation || !answer) return;
    const old = state.photos.find((photo) => photo.id === id);
    if (answer.ok && old && answer.body.pictures.thumb.src !== old.thumb.src) {
      set({
        ...state,
        photos: state.photos.map((photo) =>
          photo.id === id
            ? { ...photo, thumb: answer.body.pictures.thumb }
            : photo,
        ),
      });
      return;
    }
    const lost = !answer.ok && answer.failure === "missing";
    set({
      ...state,
      broken: { ...state.broken, [id]: lost ? "gone" : "failed" },
    });
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    snapshot: () => state,
    show(nextKey: string, pages = 1) {
      const kept =
        key === nextKey &&
        (state.status === "loading" || state.status === "ready");
      return kept
        ? Promise.resolve()
        : load(nextKey, Math.max(1, pages), false);
    },
    retry() {
      return state.status === "failed" ? load(key, 1, false) : more();
    },
    more,
    repair,
  };
}

export type Listing<Kept extends object> = ReturnType<
  typeof createListing<ListingPage, Kept>
>;
