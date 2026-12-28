import type { Context } from "hono";
import {
  pictureKey,
  pictureVariants,
  pictureVersion,
  type PictureVariant,
} from "./catalogue";
import { logRowsRead, photoIdOf, queryOf, refusal } from "./http";
import { photoNotFound } from "./photo";

export const cacheForever = "public, max-age=31536000, immutable";
export const cacheRevalidate = "public, no-cache";

interface PictureRow {
  readonly sha256: string;
  readonly bytes: number;
}

export type ByteRange = { readonly offset: number; readonly length: number };

export function matchesEtag(
  header: string | undefined,
  sha256: string,
): boolean {
  if (header === undefined) return false;
  if (header.trim() === "*") return true;
  return header
    .split(",")
    .map((tag) => tag.trim().replace(/^W\//, ""))
    .some((tag) => tag === `"${sha256}"`);
}

export function rangeOf(
  header: string | undefined,
  size: number,
): ByteRange | "unsatisfiable" | undefined {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? "");
  if (!match) return undefined;
  const [, first = "", last = ""] = match;
  if (first === "" && last === "") return undefined;
  if (first === "") {
    const suffix = Number(last);
    if (suffix === 0) return "unsatisfiable";
    const length = Math.min(suffix, size);
    return { offset: size - length, length };
  }
  const offset = Number(first);
  if (last !== "" && Number(last) < offset) return undefined;
  if (offset >= size) return "unsatisfiable";
  const end = last === "" ? size - 1 : Math.min(Number(last), size - 1);
  return { offset, length: end - offset + 1 };
}

const variantOf = (file: string): PictureVariant => {
  const variant = pictureVariants.find((name) => file === `${name}.jpg`);
  if (!variant) {
    throw refusal(
      404,
      `A photo has ${pictureVariants.length} pictures: ${pictureVariants.map((name) => `${name}.jpg`).join(" and ")}.`,
    );
  }
  return variant;
};

export async function picture(c: Context<{ Bindings: Env }>) {
  const { v } = queryOf(c.req.url, ["v"]);
  const id = photoIdOf(c.req.param("id") ?? "");
  const variant = variantOf(c.req.param("file") ?? "");
  if (v !== undefined && !/^[0-9a-f]{16}$/.test(v)) {
    throw refusal(
      400,
      "The picture version v is 16 characters, each a digit or a lower-case letter from a to f.",
    );
  }
  const result = await c.env.DB.prepare(
    `SELECT ${variant}_sha256 AS sha256, ${variant}_bytes AS bytes FROM images WHERE id = ?1`,
  )
    .bind(id)
    .all<PictureRow>();
  logRowsRead("picture", [result]);
  const row = result.results[0];
  if (!row) throw photoNotFound();
  const headers = new Headers({
    ETag: `"${row.sha256}"`,
    "Cache-Control":
      v === pictureVersion(row.sha256) ? cacheForever : cacheRevalidate,
    "Accept-Ranges": "bytes",
  });
  if (matchesEtag(c.req.header("If-None-Match"), row.sha256)) {
    return new Response(null, { status: 304, headers });
  }
  headers.set("Content-Type", "image/jpeg");
  if (c.req.method === "HEAD") {
    headers.set("Content-Length", String(row.bytes));
    return new Response(null, { status: 200, headers });
  }
  const ifRange = c.req.header("If-Range");
  const range =
    ifRange === undefined || ifRange === `"${row.sha256}"`
      ? rangeOf(c.req.header("Range"), row.bytes)
      : undefined;
  if (range === "unsatisfiable") {
    throw refusal(416, "The requested range lies outside this picture.", {
      "Content-Range": `bytes */${row.bytes}`,
    });
  }
  const object = await c.env.PICTURES.get(
    pictureKey(id, row.sha256),
    range ? { range } : {},
  );
  if (!object) {
    console.error(JSON.stringify({ event: "picture-missing", id, variant }));
    throw refusal(404, "This picture is not available.");
  }
  if (range) {
    headers.set(
      "Content-Range",
      `bytes ${range.offset}-${range.offset + range.length - 1}/${row.bytes}`,
    );
    headers.set("Content-Length", String(range.length));
    return new Response(object.body, { status: 206, headers });
  }
  headers.set("Content-Length", String(row.bytes));
  return new Response(object.body, { status: 200, headers });
}
