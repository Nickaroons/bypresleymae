import { MAX_UPLOAD_BYTES } from "./upload-limits";

const MAX_DIMENSION = 2400;
const TARGET_BYTES = MAX_UPLOAD_BYTES - 512 * 1024;
const JPEG_QUALITIES = [0.9, 0.8, 0.7, 0.6];

/**
 * Shrinks a photo in the browser before upload. Phone cameras produce 5–15 MB
 * files; this keeps uploads quick on mobile data and under the server limit.
 * If the browser can't decode the file, it is sent untouched and the server
 * decides.
 */
export async function prepareUpload(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file;
  }

  try {
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= TARGET_BYTES) return file;

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) return file;
    // JPEG has no transparency; give see-through PNGs a white background.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    let smallest: Blob | null = null;
    for (const quality of JPEG_QUALITIES) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );
      if (!blob) break;
      smallest = blob;
      if (blob.size <= TARGET_BYTES) break;
    }
    return smallest ?? file;
  } finally {
    bitmap.close();
  }
}
