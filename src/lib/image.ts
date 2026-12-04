import "server-only";

import sharp, { type Sharp } from "sharp";

const MAX_DIMENSION = 2400;
const MAX_INPUT_PIXELS = 100_000_000;
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp"]);

export type ProcessedImage = {
  data: Buffer;
  contentType: "image/webp";
  width: number;
  height: number;
  blurDataURL: string;
};

export class UnsupportedImageError extends Error {}

async function blurPreview(image: Sharp): Promise<string> {
  const blur = await image
    .clone()
    .resize({ width: 16, height: 16, fit: "inside" })
    .webp({ quality: 40 })
    .toBuffer();
  return `data:image/webp;base64,${blur.toString("base64")}`;
}

/** Size and preview of an image that has already been through `processImage`. */
export async function describeImage(
  stored: Buffer,
): Promise<Pick<ProcessedImage, "width" | "height" | "blurDataURL">> {
  const image = sharp(stored, { limitInputPixels: MAX_INPUT_PIXELS });
  const { width, height } = await image.metadata();
  if (!width || !height) throw new UnsupportedImageError("Could not read image");
  return { width, height, blurDataURL: await blurPreview(image) };
}

/**
 * Normalises an upload into one web-ready WebP: rotated upright, capped at
 * 2400px, and re-encoded, which also drops EXIF data such as GPS location.
 */
export async function processImage(input: Buffer): Promise<ProcessedImage> {
  try {
    const source = sharp(input, { failOn: "error", limitInputPixels: MAX_INPUT_PIXELS });
    const { format } = await source.metadata();
    if (!format || !ALLOWED_FORMATS.has(format)) {
      throw new UnsupportedImageError(`Unsupported image format: ${format ?? "unknown"}`);
    }

    const upright = source.autoOrient();
    const { data, info } = await upright
      .clone()
      .resize({
        width: MAX_DIMENSION,
        height: MAX_DIMENSION,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 86 })
      .toBuffer({ resolveWithObject: true });

    return {
      data,
      contentType: "image/webp",
      width: info.width,
      height: info.height,
      blurDataURL: await blurPreview(upright),
    };
  } catch (error) {
    if (error instanceof UnsupportedImageError) throw error;
    throw new UnsupportedImageError("Could not read image", { cause: error });
  }
}
