import type { Context } from "hono";
import { pictureSrc } from "./catalogue";
import { limitOf } from "./gallery";
import { logRowsRead, queryOf, refusal } from "./http";
import { rankedSql, searchLimits, searchWords } from "./keyword";

interface FoundRow {
  readonly id: string;
  readonly title: string;
  readonly tag: string;
  readonly caption: string;
  readonly thumb_width: number;
  readonly thumb_height: number;
  readonly thumb_sha256: string;
  readonly title_found: string;
  readonly caption_found: string;
  readonly total: number;
}

const columns = `i.id, i.title, i.tag, i.caption, i.thumb_width, i.thumb_height, i.thumb_sha256,
  highlight(search_fts, 0, char(2), char(3)) AS title_found,
  snippet(search_fts, 1, char(2), char(3), '…', 12) AS caption_found`;

const mostSkipped = 10_000;

const runsOf = (marked: string) =>
  marked.replaceAll("\u0003", "\u0002").split("\u0002");

/** Where a photo's words were found: the title, else the caption, as runs of text that alternate between not found and found, starting with not found; else a comment, without its text. */
export interface FoundWords {
  readonly in: "title" | "caption" | "comments";
  readonly runs: readonly string[];
}

function foundIn(row: FoundRow): FoundWords {
  if (row.title_found.includes("\u0002")) {
    return { in: "title", runs: runsOf(row.title_found) };
  }
  if (row.caption_found.includes("\u0002")) {
    return { in: "caption", runs: runsOf(row.caption_found) };
  }
  return { in: "comments", runs: [] };
}

const fingerprint = (text: string) => {
  let hash = 0x811c9dc5;
  for (const unit of new TextEncoder().encode(text)) {
    hash = Math.imul(hash ^ unit, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
};

const encodeSearchCursor = (skipped: number, words: string) =>
  btoa(`${skipped}:${fingerprint(words)}`)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

function skippedOf(cursor: string | undefined, words: string): number {
  if (cursor === undefined) return 0;
  const foreign = refusal(
    400,
    "This cursor was not given for this search. Start again from the first page, without a cursor.",
  );
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(cursor)) throw foreign;
  let text: string;
  try {
    text = atob(cursor.replaceAll("-", "+").replaceAll("_", "/"));
  } catch {
    throw foreign;
  }
  const match = /^([1-9][0-9]{0,4}):([0-9a-f]{8})$/.exec(text);
  const skipped = Number(match?.[1]);
  if (!match || skipped > mostSkipped || match[2] !== fingerprint(words)) {
    throw foreign;
  }
  return skipped;
}

export async function searchPage(c: Context<{ Bindings: Env }>) {
  const query = queryOf(c.req.url, ["q", "cursor", "limit"]);
  const text = query.q;
  if (text === undefined) {
    throw refusal(400, "A search needs its words in the parameter q.");
  }
  if ([...text].length > searchLimits.characters) {
    throw refusal(
      400,
      `A search holds at most ${searchLimits.characters} characters.`,
    );
  }
  const limit = limitOf(query.limit);
  const found = searchWords(text);
  const skipped = skippedOf(query.cursor, found.any);
  const answer = {
    query: text,
    words: found.words,
    ignored: found.ignored,
  };
  if (found.words.length === 0) {
    logRowsRead("search", []);
    return c.json({ ...answer, total: 0, photos: [], next: null });
  }
  const result = await c.env.DB.prepare(rankedSql(columns))
    .bind(found.any, limit, skipped)
    .all<FoundRow>();
  logRowsRead("search", [result]);
  const rows = result.results;
  if (skipped > 0 && rows.length === 0) {
    throw refusal(
      400,
      "This cursor no longer points into this search. Start again from the first page.",
    );
  }
  const total = rows[0]?.total ?? 0;
  return c.json({
    ...answer,
    total,
    photos: rows.map((row) => ({
      id: row.id,
      title: row.title,
      tag: row.tag,
      caption: row.caption,
      thumb: {
        src: pictureSrc(row.id, "thumb", row.thumb_sha256),
        width: row.thumb_width,
        height: row.thumb_height,
      },
      found: foundIn(row),
    })),
    next:
      skipped + rows.length < total
        ? encodeSearchCursor(skipped + limit, found.any)
        : null,
  });
}
