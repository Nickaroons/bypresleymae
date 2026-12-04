import { del, get, put } from "@vercel/blob";
import { parsePhotos, type Photo, type PhotoStorage } from "./types";

const MANIFEST_PATH = "photos.json";
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

/**
 * Vercel Blob (public store): used automatically when BLOB_READ_WRITE_TOKEN is
 * set, which Vercel does for you once a Blob store is connected to the project.
 */
export function createBlobStorage(): PhotoStorage {
  return {
    kind: "vercel-blob",

    async readPhotos() {
      // useCache: false reads from origin, so an edit made a moment ago is
      // never hidden behind a stale CDN copy of the list.
      const result = await get(MANIFEST_PATH, { access: "public", useCache: false });
      if (!result || result.statusCode !== 200) return [];
      return parsePhotos(await new Response(result.stream).json());
    },

    async writePhotos(photos: Photo[]) {
      await put(MANIFEST_PATH, JSON.stringify(photos), {
        access: "public",
        contentType: "application/json",
        addRandomSuffix: false,
        allowOverwrite: true,
        cacheControlMaxAge: 60,
      });
    },

    async putImage(filename, data, contentType) {
      const blob = await put(`photos/${filename}`, data, {
        access: "public",
        contentType,
        addRandomSuffix: false,
        cacheControlMaxAge: ONE_YEAR_SECONDS,
      });
      return blob.url;
    },

    async deleteImage(url) {
      await del(url);
    },
  };
}
