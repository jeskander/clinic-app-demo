import type { ImagePart } from "@/lib/claude";

const allowedMedia = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);

export function imagesFromBody(
  images: { mediaType: string; base64: string }[] | undefined,
): ImagePart[] {
  const out: ImagePart[] = [];
  for (const img of images ?? []) {
    if (!allowedMedia.has(img.mediaType)) continue;
    out.push({
      mediaType: img.mediaType as ImagePart["mediaType"],
      base64: img.base64,
    });
  }
  return out;
}
