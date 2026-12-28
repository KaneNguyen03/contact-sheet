import type { Context } from "hono";
import { photoIdPattern, pictureSrc } from "./catalogue";
import { logRowsRead, queryOf, refusal } from "./http";

export const pageSize = { usual: 18, most: 72 } as const;

const filterPattern = /^[a-z0-9-]{1,40}$/;

interface FilterRow {
  readonly slug: string;
  readonly name: string;
  readonly photo_count: number;
}

interface FrameRow {
  readonly id: string;
  readonly title: string;
  readonly tag: string;
  readonly caption: string;
  readonly thumb_width: number;
  readonly thumb_height: number;
  readonly thumb_sha256: string;
}

const frameColumns =
  "i.id, i.title, i.tag, i.caption, i.thumb_width, i.thumb_height, i.thumb_sha256";

const afterCursor = "coalesce((SELECT position FROM images WHERE id = ?1), 0)";

export const encodeCursor = (filter: string, photoId: string) =>
  btoa(`${filter}:${photoId}`)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

function decodeCursor(cursor: string): { filter: string; photoId: string } {
  const unknown = refusal(
    400,
    "This cursor was not given by this gallery. Start again from the first page, without a cursor.",
  );
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(cursor)) throw unknown;
  let text: string;
  try {
    text = atob(cursor.replaceAll("-", "+").replaceAll("_", "/"));
  } catch {
    throw unknown;
  }
  const [filter = "", photoId = "", ...rest] = text.split(":");
  if (
    rest.length ||
    !filterPattern.test(filter) ||
    !photoIdPattern.test(photoId)
  ) {
    throw unknown;
  }
  return { filter, photoId };
}

function limitOf(value: string | undefined): number {
  if (value === undefined) return pageSize.usual;
  const limit = /^[1-9][0-9]{0,2}$/.test(value) ? Number(value) : 0;
  if (limit < 1 || limit > pageSize.most) {
    throw refusal(
      400,
      `A page holds 1 to ${pageSize.most} photos, so limit must be a whole number from 1 to ${pageSize.most}.`,
    );
  }
  return limit;
}

export async function galleryPage(c: Context<{ Bindings: Env }>) {
  const query = queryOf(c.req.url, ["filter", "cursor", "limit"]);
  const filter = query.filter ?? "all";
  const noSuchFilter = refusal(
    400,
    "The gallery offers no filter by that name. Ask without a filter to see the ones it offers.",
  );
  if (!filterPattern.test(filter)) throw noSuchFilter;
  const limit = limitOf(query.limit);
  const cursor =
    query.cursor === undefined ? undefined : decodeCursor(query.cursor);
  if (cursor && cursor.filter !== filter) {
    throw refusal(
      400,
      "This cursor belongs to another filter. Start again from the first page of this one.",
    );
  }
  const db = c.env.DB;
  const afterId = cursor?.photoId ?? "";
  const statements =
    filter === "all"
      ? [
          db
            .prepare(
              `SELECT ${frameColumns} FROM images i WHERE i.position > ${afterCursor} ORDER BY i.position LIMIT ?2`,
            )
            .bind(afterId, limit + 1),
          db.prepare("SELECT 1 FROM images WHERE id = ?1").bind(afterId),
        ]
      : [
          db
            .prepare(
              `SELECT ${frameColumns} FROM image_filters f JOIN images i ON i.position = f.position WHERE f.filter = ?3 AND f.position > ${afterCursor} ORDER BY f.position LIMIT ?2`,
            )
            .bind(afterId, limit + 1, filter),
          db
            .prepare(
              "SELECT 1 FROM images i JOIN image_filters f ON f.position = i.position WHERE i.id = ?1 AND f.filter = ?2",
            )
            .bind(afterId, filter),
        ];
  const results = await db.batch<unknown>([
    db.prepare(
      "SELECT slug, name, photo_count FROM gallery_filters ORDER BY shown_at",
    ),
    ...statements,
  ]);
  logRowsRead("gallery", results);
  const [filterRows, frameRows, cursorRows] = results as [
    D1Result<FilterRow>,
    D1Result<FrameRow>,
    D1Result<unknown>,
  ];
  if (!filterRows.results.some((row) => row.slug === filter)) {
    throw noSuchFilter;
  }
  if (cursor && cursorRows.results.length === 0) {
    throw refusal(
      400,
      "This cursor no longer points into this listing. Start again from the first page.",
    );
  }
  const frames = frameRows.results.slice(0, limit);
  const last = frames.at(-1);
  return c.json({
    filter,
    filters: filterRows.results.map((row) => ({
      slug: row.slug,
      name: row.name,
      count: row.photo_count,
    })),
    photos: frames.map((row) => ({
      id: row.id,
      title: row.title,
      tag: row.tag,
      caption: row.caption,
      thumb: {
        src: pictureSrc(row.id, "thumb", row.thumb_sha256),
        width: row.thumb_width,
        height: row.thumb_height,
      },
    })),
    next:
      frameRows.results.length > limit && last
        ? encodeCursor(filter, last.id)
        : null,
  });
}
