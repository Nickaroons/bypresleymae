import { readFile } from "node:fs/promises";
import { getStorage } from "@/lib/storage";
import { MEDIA_FILENAME, localUploadPath } from "@/lib/storage/local";

/**
 * Serves uploaded images when photos are stored on local disk. Unused with
 * Vercel Blob, where images are served straight from the blob CDN.
 */
export async function GET(_request: Request, context: RouteContext<"/media/[file]">) {
  const { file } = await context.params;
  if (getStorage().kind !== "local" || !MEDIA_FILENAME.test(file)) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const data = await readFile(localUploadPath(file));
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": "image/webp",
        // Filenames are unique per upload, so the bytes never change.
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return new Response("Not found", { status: 404 });
    }
    throw error;
  }
}
