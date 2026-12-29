import { createHash } from "node:crypto";
import { ccBy20 } from "../ingest/theme.ts";
import { plainFoodClassIds, tagClassIds, type SeedPhoto } from "./manifest.ts";

/** The seed of the ingestion's selection order, which the gallery keeps. */
export const selectionSeed = "contact-sheet";

/** Where the gallery shows a photo: its theme tier first, then the selection order's hash. */
export const positionOf = (tier: number, id: string): number =>
  tier * 2 ** 48 +
  parseInt(
    createHash("sha256")
      .update(`${selectionSeed}:${id}`)
      .digest("hex")
      .slice(0, 12),
    16,
  );

/** An opening frame's place is its place in the list, from 1; every other photo's is `positionOf`, above 2^48. */
export const placeOf = (
  tier: number,
  id: string,
  opening: readonly string[],
): number => {
  const index = opening.indexOf(id);
  return index < 0 ? positionOf(tier, id) : index + 1;
};

/**
 * Gives each photo the tier-naming class it carries that the fewest photos
 * carry, ties by name; a class that is also a plain food label (Street food,
 * Fast food) only when the photo carries no other.
 */
export function tagsOf(photos: readonly SeedPhoto[]): Map<string, string> {
  const carriers = new Map<string, number>();
  const plainNames = new Set<string>();
  for (const photo of photos) {
    for (const label of photo.labels) {
      if (tagClassIds.has(label.id)) {
        carriers.set(label.name, (carriers.get(label.name) ?? 0) + 1);
        if (plainFoodClassIds.has(label.id)) plainNames.add(label.name);
      }
    }
  }
  const rank = (name: string) => carriers.get(name) ?? 0;
  const general = (name: string) => (plainNames.has(name) ? 1 : 0);
  return new Map(
    photos.map((photo) => [
      photo.id,
      photo.labels
        .filter((label) => tagClassIds.has(label.id))
        .map((label) => label.name)
        .sort(
          (a, b) =>
            general(a) - general(b) ||
            rank(a) - rank(b) ||
            (a < b ? -1 : a > b ? 1 : 0),
        )[0] ?? "",
    ]),
  );
}

/** The pictures stored for a photo, as the database records them. */
export interface PictureFacts {
  readonly large: { readonly sha256: string; readonly bytes: number };
  readonly thumb: {
    readonly sha256: string;
    readonly bytes: number;
    readonly width: number;
    readonly height: number;
  };
}

export const sourceColumns = [
  "image_id",
  "origin",
  "author",
  "author_profile_url",
  "landing_url",
  "license_name",
  "license_url",
  "rotation",
] as const;

export const imageColumns = [
  "position",
  "id",
  "title",
  "caption",
  "labels",
  "tag",
  "width",
  "height",
  "large_sha256",
  "large_bytes",
  "thumb_width",
  "thumb_height",
  "thumb_sha256",
  "thumb_bytes",
] as const;

export type SourceRow = Record<(typeof sourceColumns)[number], string | number>;
export type ImageRow = Record<(typeof imageColumns)[number], string | number>;

/** The rows a photo needs in `image_sources` and `images`. */
export function rowsOf(
  photo: SeedPhoto,
  tag: string,
  pictures: PictureFacts,
  opening: readonly string[],
): { source: SourceRow; image: ImageRow } {
  return {
    source: {
      image_id: photo.id,
      origin: "open-images-v7",
      author: photo.author,
      author_profile_url: photo.authorProfileUrl,
      landing_url: photo.landingUrl,
      license_name: ccBy20.name,
      license_url: ccBy20.url,
      rotation: photo.rotation,
    },
    image: {
      position: placeOf(photo.tier, photo.id, opening),
      id: photo.id,
      title: photo.title,
      caption: photo.caption,
      labels: JSON.stringify(photo.labels),
      tag,
      width: photo.width,
      height: photo.height,
      large_sha256: pictures.large.sha256,
      large_bytes: pictures.large.bytes,
      thumb_width: pictures.thumb.width,
      thumb_height: pictures.thumb.height,
      thumb_sha256: pictures.thumb.sha256,
      thumb_bytes: pictures.thumb.bytes,
    },
  };
}
