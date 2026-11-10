import sharp from "sharp";
export const MAX_AVATAR_INPUT = 2 * 1024 * 1024;
export async function normalizeAvatar(bytes: Uint8Array, mime: string) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(mime) ||
    bytes.byteLength === 0 ||
    bytes.byteLength > MAX_AVATAR_INPUT
  )
    throw new Error("Use a JPEG, PNG or WebP image under 2 MB.");
  const image = sharp(bytes, {
    limitInputPixels: 16_000_000,
    failOn: "warning",
    animated: false,
  });
  const meta = await image.metadata();
  if (
    !["jpeg", "png", "webp"].includes(meta.format ?? "") ||
    !meta.width ||
    !meta.height ||
    meta.width > 8000 ||
    meta.height > 8000 ||
    (meta.pages ?? 1) > 1
  )
    throw new Error("Use a still JPEG, PNG or WebP image.");
  // Re-encoding strips metadata (including EXIF/GPS) and never preserves SVG/script content.
  const output = await image
    .rotate()
    .resize(256, 256, { fit: "cover", withoutEnlargement: true })
    .webp({ quality: 80, effort: 4 })
    .toBuffer();
  if (output.byteLength > 150000)
    throw new Error("Image is too complex. Try a smaller photo.");
  return output;
}
