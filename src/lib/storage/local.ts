import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { parsePhotos, type Photo, type PhotoListChange, type PhotoStorage } from "./types";

/** Image filenames we generate: `<uuid>.webp`. Anything else is rejected. */
export const MEDIA_FILENAME = /^[a-f0-9-]{36}\.webp$/;

export function localDataDir(): string {
  return process.env.DATA_DIR || path.join(process.cwd(), ".data");
}

export function localUploadPath(filename: string): string {
  if (!MEDIA_FILENAME.test(filename)) throw new Error("Invalid media filename");
  return path.join(localDataDir(), "uploads", filename);
}

/**
 * Files on disk: used for local development, and for self-hosting on a server
 * with a persistent disk. Images are served by `/media/[file]`.
 */
export function createLocalStorage(): PhotoStorage {
  const manifestPath = () => path.join(localDataDir(), "photos.json");

  async function readPhotos(): Promise<Photo[]> {
    try {
      return parsePhotos(JSON.parse(await readFile(manifestPath(), "utf8")));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  }

  async function writePhotos(photos: Photo[]): Promise<void> {
    await mkdir(localDataDir(), { recursive: true });
    // Write-then-rename so a crash mid-write can't leave a half-written list.
    const tmp = `${manifestPath()}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(photos, null, 2));
    await rename(tmp, manifestPath());
  }

  // One server process owns the folder, so running changes one after another
  // is enough to stop them overwriting each other.
  let queue: Promise<unknown> = Promise.resolve();

  return {
    kind: "local",
    readPhotos,

    updatePhotos(change: PhotoListChange) {
      const run = queue.then(async () => {
        const current = await readPhotos();
        const next = change(current);
        if (next !== current) await writePhotos(next);
        return next;
      });
      queue = run.catch(() => undefined);
      return run;
    },

    async putImage(filename, data) {
      const target = localUploadPath(filename);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, data);
      return `/media/${filename}`;
    },

    async deleteImage(url) {
      try {
        await unlink(localUploadPath(path.posix.basename(url)));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    },
  };
}
