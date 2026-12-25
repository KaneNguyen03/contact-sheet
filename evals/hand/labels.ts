/** A photo on the labelling page: its identifier and its thumbnail as a data URL. */
export interface PagePhoto {
  readonly imageId: string;
  readonly src: string;
  readonly width?: number;
  readonly height?: number;
}

/** One query on the labelling page, with the pooled photos still to judge. */
export interface PageQuery {
  readonly id: string;
  readonly text?: string;
  readonly queryImageId?: string;
  readonly queryPhoto?: string;
  readonly language?: "vi";
  readonly guideline: string;
  readonly photos: readonly PagePhoto[];
}

/** Everything the labelling page shows; `key` names this pool, so saved progress never crosses pools. */
export interface PageData {
  readonly key: string;
  readonly queries: readonly PageQuery[];
}

/** What the owner chose for one photo: a grade, or unsure. */
export type Mark = 0 | 1 | 2 | "skip";

/** Every choice made on the page, by query and photo. */
export type Marks = Record<string, Record<string, Mark>>;

/** The format name of a downloaded labels file. */
export const labelsFormat = "contact-sheet-hand-labels";

/**
 * The file the page downloads. `shown` lists every photo the page put before
 * the owner for the query; `grades` holds the graded ones only, so a skipped
 * or untouched photo stays unjudged.
 */
export interface LabelsFile {
  readonly format: typeof labelsFormat;
  readonly version: 1;
  readonly page: string;
  readonly queries: readonly {
    readonly id: string;
    readonly text?: string;
    readonly queryImageId?: string;
    readonly shown: readonly string[];
    readonly grades: Readonly<Record<string, number>>;
  }[];
}

/** The labels file of the choices made so far. */
export function labelsFile(data: PageData, marks: Marks): LabelsFile {
  return {
    format: labelsFormat,
    version: 1,
    page: data.key,
    queries: data.queries.map((query) => ({
      id: query.id,
      ...(query.text === undefined ? {} : { text: query.text }),
      ...(query.queryImageId === undefined
        ? {}
        : { queryImageId: query.queryImageId }),
      shown: query.photos.map((photo) => photo.imageId),
      grades: Object.fromEntries(
        query.photos.flatMap(({ imageId }) => {
          const mark = marks[query.id]?.[imageId];
          return typeof mark === "number" ? [[imageId, mark]] : [];
        }),
      ),
    })),
  };
}

/** How many photos are graded, skipped and left, over the queries given. */
export function progressOf(
  queries: readonly PageQuery[],
  marks: Marks,
): { total: number; graded: number; skipped: number; left: number } {
  let total = 0;
  let graded = 0;
  let skipped = 0;
  for (const query of queries) {
    for (const { imageId } of query.photos) {
      const mark = marks[query.id]?.[imageId];
      total += 1;
      if (mark === "skip") skipped += 1;
      else if (mark !== undefined) graded += 1;
    }
  }
  return { total, graded, skipped, left: total - graded - skipped };
}

/** What a key does on the page: mark the current photo, move between photos, or change query. */
export type KeyAction =
  | { readonly mark: Mark }
  | { readonly move: 1 | -1 }
  | { readonly query: 1 | -1 };

const keyActions: Readonly<Record<string, KeyAction>> = {
  "0": { mark: 0 },
  "1": { mark: 1 },
  "2": { mark: 2 },
  s: { mark: "skip" },
  ArrowDown: { move: 1 },
  ArrowRight: { move: 1 },
  ArrowUp: { move: -1 },
  ArrowLeft: { move: -1 },
  n: { query: 1 },
  p: { query: -1 },
};

/** The action of a key, by its `KeyboardEvent.key`; a letter counts in either case. */
export function keyAction(key: string): KeyAction | undefined {
  const name = key.length === 1 ? key.toLowerCase() : key;
  return Object.hasOwn(keyActions, name) ? keyActions[name] : undefined;
}

/** The progress a browser keeps between visits: every choice, the open query, and the choices made since the last download. */
export interface SavedState {
  readonly marks: Marks;
  readonly query: number;
  readonly sinceDownload: number;
}

/** The local-storage key of a page; each pool has its own, so saved progress never crosses pools. */
export const storageKeyOf = (data: PageData) =>
  `contact-sheet-labels:${data.key}`;

const isMark = (value: unknown): value is Mark =>
  value === 0 || value === 1 || value === 2 || value === "skip";

const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0;

/** Reads the saved progress of a page; anything unreadable is dropped, never guessed. */
export function restoredState(text: string | null, data: PageData): SavedState {
  const saved = (() => {
    try {
      return (JSON.parse(text ?? "{}") ?? {}) as Record<string, unknown>;
    } catch {
      return {};
    }
  })();
  const marks: Marks = {};
  for (const [queryId, byPhoto] of Object.entries(
    typeof saved.marks === "object" && saved.marks !== null ? saved.marks : {},
  )) {
    const kept = Object.entries(
      typeof byPhoto === "object" && byPhoto !== null ? byPhoto : {},
    ).filter((entry): entry is [string, Mark] => isMark(entry[1]));
    if (kept.length > 0) marks[queryId] = Object.fromEntries(kept);
  }
  return {
    marks,
    query: isCount(saved.query)
      ? Math.min(saved.query, Math.max(data.queries.length - 1, 0))
      : 0,
    sinceDownload: isCount(saved.sinceDownload) ? saved.sinceDownload : 0,
  };
}

/** The text the page saves for `state`; `restoredState` reads it back. */
export const stateText = (state: SavedState) => JSON.stringify(state);

/** What the download button saves: the file name and the labels file as text. */
export function labelsDownload(
  data: PageData,
  marks: Marks,
): { name: string; text: string } {
  return {
    name: `contact-sheet-labels-${data.key}.json`,
    text: `${JSON.stringify(labelsFile(data, marks), null, 2)}\n`,
  };
}

/** The photo a query opens on: its first photo without a choice, or its first photo when every one has one. */
export function firstOpen(query: PageQuery, marks: Marks): number {
  return Math.max(
    query.photos.findIndex(
      ({ imageId }) => marks[query.id]?.[imageId] === undefined,
    ),
    0,
  );
}

/**
 * Whether a key may mark a photo whose top edge is at `top`: only when that
 * edge shows between the sticky header and the bottom of the window. A key
 * aimed at a photo out of sight brings it into view and marks nothing.
 */
export function inSight(
  top: number,
  headerBottom: number,
  windowHeight: number,
): boolean {
  return top >= headerBottom - 1 && top < windowHeight - 48;
}
