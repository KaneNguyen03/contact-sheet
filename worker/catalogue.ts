export const photoIdPattern = /^[0-9a-f]{16}$/;

export const sha256Pattern = /^[0-9a-f]{64}$/;

export const pictureVariants = ["thumb", "large"] as const;

export type PictureVariant = (typeof pictureVariants)[number];

export const pictureKey = (photoId: string, variant: PictureVariant) =>
  `corpus/${photoId}/${variant}.jpg`;

export const pictureVersion = (sha256: string) => sha256.slice(0, 16);

export const pictureSrc = (
  photoId: string,
  variant: PictureVariant,
  sha256: string,
) => `/api/photos/${photoId}/${variant}.jpg?v=${pictureVersion(sha256)}`;
