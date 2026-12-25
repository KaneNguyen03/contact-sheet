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
