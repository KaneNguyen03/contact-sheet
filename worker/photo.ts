import type { Context } from "hono";
import { pictureSrc } from "./catalogue";
import { logRowsRead, photoIdOf, queryOf, refusal } from "./http";

export const commentsShown = 100;

interface PhotoRow {
  readonly id: string;
  readonly title: string;
  readonly caption: string;
  readonly labels: string;
  readonly tag: string;
  readonly width: number;
  readonly height: number;
  readonly large_sha256: string;
  readonly thumb_width: number;
  readonly thumb_height: number;
  readonly thumb_sha256: string;
  readonly author: string;
  readonly author_profile_url: string;
  readonly landing_url: string;
  readonly license_name: string;
  readonly license_url: string;
  readonly rotation: number;
}

interface CommentRow {
  readonly id: number;
  readonly body: string;
  readonly created_at: string;
  readonly removed_at: string | null;
}

export const photoNotFound = () =>
  refusal(404, "No photo in the collection has this id.");

export async function photoPage(c: Context<{ Bindings: Env }>) {
  queryOf(c.req.url, []);
  const id = photoIdOf(c.req.param("id") ?? "");
  const db = c.env.DB;
  const results = await db.batch<unknown>([
    db
      .prepare(
        `SELECT i.id, i.title, i.caption, i.labels, i.tag, i.width, i.height, i.large_sha256,
                i.thumb_width, i.thumb_height, i.thumb_sha256,
                s.author, s.author_profile_url, s.landing_url, s.license_name, s.license_url, s.rotation
         FROM images i JOIN image_sources s ON s.image_id = i.id WHERE i.id = ?1`,
      )
      .bind(id),
    db
      .prepare(
        "SELECT id, body, created_at, removed_at FROM comments WHERE image_id = ?1 ORDER BY id LIMIT ?2",
      )
      .bind(id, commentsShown),
  ]);
  logRowsRead("photo", results);
  const [photoRows, commentRows] = results as [
    D1Result<PhotoRow>,
    D1Result<CommentRow>,
  ];
  const photo = photoRows.results[0];
  if (!photo) throw photoNotFound();
  const labels = JSON.parse(photo.labels) as { id: string; name: string }[];
  return c.json({
    id: photo.id,
    title: photo.title,
    caption: photo.caption,
    tag: photo.tag,
    labels: labels.map((label) => label.name),
    pictures: {
      thumb: {
        src: pictureSrc(photo.id, "thumb", photo.thumb_sha256),
        width: photo.thumb_width,
        height: photo.thumb_height,
      },
      large: {
        src: pictureSrc(photo.id, "large", photo.large_sha256),
        width: photo.width,
        height: photo.height,
      },
    },
    attribution: {
      title: photo.title,
      landingUrl: photo.landing_url,
      author: photo.author,
      authorProfileUrl: photo.author_profile_url,
      licenseName: photo.license_name,
      licenseUrl: photo.license_url,
      changes:
        photo.rotation === 0
          ? "Resized and re-encoded"
          : "Resized, rotated and re-encoded",
      via: "Open Images V7",
    },
    comments: commentRows.results.map((comment) =>
      comment.removed_at === null
        ? {
            id: comment.id,
            createdAt: comment.created_at,
            removed: false,
            body: comment.body,
          }
        : { id: comment.id, createdAt: comment.created_at, removed: true },
    ),
    commentsOpen: false,
  });
}
