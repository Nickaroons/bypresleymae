import "server-only";

import sharp from "sharp";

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

    const blur = await upright
      .clone()
      .resize({ width: 16, height: 16, fit: "inside" })
      .webp({ quality: 40 })
      .toBuffer();

    return {
      data,
      contentType: "image/webp",
      width: info.width,
      height: info.height,
      blurDataURL: `data:image/webp;base64,${blur.toString("base64")}`,
    };
  } catch (error) {
    if (error instanceof UnsupportedImageError) throw error;
    throw new UnsupportedImageError("Could not read image", { cause: error });
  }
}
