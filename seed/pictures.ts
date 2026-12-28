import { createHash } from "node:crypto";
import sharp from "sharp";

/**
 * The thumbnail covers the largest gallery frame the mock-ups draw, a 4:3
 * frame about 320 CSS pixels wide in the three-column layout, at twice the
 * pixel density, without enlarging a smaller photo.
 */
export const thumbBox = { width: 640, height: 480 } as const;

/** Names how a thumbnail is made, so that a change here makes every thumbnail again. */
export const thumbRecipe = `outside-${thumbBox.width}x${thumbBox.height}-jpeg-q80`;

export const sha256Of = (data: Uint8Array) =>
  createHash("sha256").update(data).digest("hex");

/** Makes the gallery picture from the large one. */
export async function makeThumb(large: Uint8Array) {
  const { data, info } = await sharp(large)
    .resize({ ...thumbBox, fit: "outside", withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer({ resolveWithObject: true });
  return {
    data: new Uint8Array(data),
    sha256: sha256Of(data),
    bytes: data.byteLength,
    width: info.width,
    height: info.height,
  };
}
