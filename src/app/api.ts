export interface Picture {
  readonly src: string;
  readonly width: number;
  readonly height: number;
}

export interface Filter {
  readonly slug: string;
  readonly name: string;
  readonly count: number;
}

export interface Frame {
  readonly id: string;
  readonly title: string;
  readonly tag: string;
  readonly caption: string;
  readonly thumb: Picture;
  readonly found?: Found;
}

/** Where a search found its words in a photo: runs of the title or caption that alternate between not found and found, starting with not found; none for a comment. */
export interface Found {
  readonly in: "title" | "caption" | "comments";
  readonly runs: readonly string[];
}

export interface SearchPage {
  readonly query: string;
  readonly words: readonly string[];
  readonly ignored: readonly string[];
  readonly total: number;
  readonly photos: readonly Frame[];
  readonly next: string | null;
}

export interface GalleryPage {
  readonly filter: string;
  readonly filters: readonly Filter[];
  readonly photos: readonly Frame[];
  readonly next: string | null;
}

export interface Comment {
  readonly id: number;
  readonly createdAt: string;
  readonly removed: boolean;
  readonly body?: string;
}

export interface Photo {
  readonly id: string;
  readonly title: string;
  readonly caption: string;
  readonly tag: string;
  readonly labels: readonly string[];
  readonly pictures: { readonly thumb: Picture; readonly large: Picture };
  readonly attribution: {
    readonly title: string;
    readonly landingUrl: string;
    readonly author: string;
    readonly authorProfileUrl: string;
    readonly licenseName: string;
    readonly licenseUrl: string;
    readonly changes: string;
    readonly via: string;
  };
  readonly comments: readonly Comment[];
  readonly commentsOpen: boolean;
}

/** Why a request gave no answer the page can use. */
export type Failure = "offline" | "refused" | "missing" | "server";

export type Answer<Body> =
  | { readonly ok: true; readonly body: Body }
  | { readonly ok: false; readonly failure: Failure };

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

/** Asks the API for JSON and sorts what can go wrong into the few cases a page shows. */
export async function ask<Body>(
  fetcher: Fetcher,
  url: string,
  signal?: AbortSignal,
): Promise<Answer<Body>> {
  let response: Response;
  try {
    response = await fetcher(url, {
      signal,
      headers: { accept: "application/json" },
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    return { ok: false, failure: "offline" };
  }
  if (response.ok) return { ok: true, body: (await response.json()) as Body };
  await response.body?.cancel();
  if (response.status === 404) return { ok: false, failure: "missing" };
  if (response.status === 400) return { ok: false, failure: "refused" };
  return { ok: false, failure: "server" };
}

export const pageUrl = (filter: string, cursor: string | null) => {
  const query = new URLSearchParams();
  if (filter !== "all") query.set("filter", filter);
  if (cursor) query.set("cursor", cursor);
  const text = query.toString();
  return text ? `/api/photos?${text}` : "/api/photos";
};

export const searchUrl = (query: string, cursor: string | null) => {
  const parameters = new URLSearchParams({ q: query });
  if (cursor) parameters.set("cursor", cursor);
  return `/api/search?${parameters}`;
};

export const photoUrl = (id: string) => `/api/photos/${id}`;
