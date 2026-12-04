import { del, get, list, put } from "@vercel/blob";
import { describeImage } from "../image";
import { parsePhotos, type Photo, type PhotoListChange, type PhotoStorage } from "./types";

/*
 * How the photo list is kept in Vercel Blob (public store).
 *
 * Reads of a public blob go through a CDN that can serve a copy up to a minute
 * old, and the SDK's `useCache: false` only works for private stores. So the
 * list is never overwritten in place. Every change is saved as a new, numbered
 * file (`manifests/0000000042.json`) that is never modified afterwards, and
 * the current list is simply the highest number. Finding it uses `list()`,
 * which asks the Blob API directly rather than the CDN.
 *
 * Saving refuses to replace an existing file, so if two changes race for the
 * same number exactly one wins and the other starts again from the winner's
 * list. Nothing is ever lost to a stale read.
 */

const MANIFEST_PREFIX = "manifests/";
const IMAGE_PREFIX = "photos/";
const IMAGE_PATHNAME = /^photos\/([a-f0-9-]{36})\.webp$/;
/** The single, overwritten list file used by the first version of this site. */
const LEGACY_MANIFEST = "photos.json";

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;
/** Older lists kept around as a safety net before being deleted. */
const KEPT_VERSIONS = 10;
const MAX_ATTEMPTS = 8;

type StoredFile = { pathname: string; url: string; uploadedAt: Date };
/** `version` 0 means no numbered list has been saved yet. */
type Snapshot = { version: number; photos: Photo[] };

function manifestPath(version: number): string {
  return `${MANIFEST_PREFIX}${String(version).padStart(10, "0")}.json`;
}

function versionOf(pathname: string): number | null {
  const match = /^manifests\/(\d{10})\.json$/.exec(pathname);
  return match ? Number(match[1]) : null;
}

async function listAll(prefix: string): Promise<StoredFile[]> {
  const files: StoredFile[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, cursor, limit: 1000 });
    files.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return files;
}

async function download(url: string): Promise<Response> {
  const result = await get(url, { access: "public" });
  if (!result || result.statusCode !== 200) throw new Error(`Could not read ${url}`);
  return new Response(result.stream);
}

async function readLegacyList(): Promise<Photo[]> {
  const file = (await listAll(LEGACY_MANIFEST)).find((f) => f.pathname === LEGACY_MANIFEST);
  return file ? parsePhotos(await (await download(file.url)).json()) : [];
}

/**
 * Brings a list from before numbered lists existed back in line with the
 * image files actually in the store: entries whose image is gone are dropped,
 * and uploaded images the old list lost track of are added back.
 */
async function reconcileWithImages(listed: Photo[]): Promise<Photo[]> {
  const images = (await listAll(IMAGE_PREFIX)).filter((f) => IMAGE_PATHNAME.test(f.pathname));
  const stored = new Set(images.map((f) => f.url));
  const kept = listed.filter((photo) => stored.has(photo.url));
  const known = new Set(kept.map((photo) => photo.url));

  const recovered: Photo[] = [];
  for (const file of images) {
    if (known.has(file.url)) continue;
    try {
      const data = Buffer.from(await (await download(file.url)).arrayBuffer());
      recovered.push({
        id: IMAGE_PATHNAME.exec(file.pathname)![1],
        url: file.url,
        ...(await describeImage(data)),
        createdAt: file.uploadedAt.toISOString(),
      });
    } catch {
      // An unreadable file can't be shown; leave it out of the list.
    }
  }

  if (recovered.length === 0 && kept.length === listed.length) return listed;
  return [...kept, ...recovered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Vercel Blob: used automatically when Vercel has connected a Blob store to
 * the project (it sets BLOB_READ_WRITE_TOKEN or BLOB_STORE_ID).
 */
export function createBlobStorage(): PhotoStorage {
  // The newest list this server instance has seen. Numbered lists never
  // change, so a remembered one is as good as a fresh download.
  let known: Snapshot | undefined;

  async function latest(): Promise<{ snapshot: Snapshot; manifests: StoredFile[] }> {
    const manifests = await listAll(MANIFEST_PREFIX);
    let newest: { version: number; url: string } | undefined;
    for (const file of manifests) {
      const version = versionOf(file.pathname);
      if (version !== null && (!newest || version > newest.version)) {
        newest = { version, url: file.url };
      }
    }

    if (known && known.version >= (newest?.version ?? 0)) return { snapshot: known, manifests };

    known = newest
      ? { version: newest.version, photos: parsePhotos(await (await download(newest.url)).json()) }
      : { version: 0, photos: await reconcileWithImages(await readLegacyList()) };
    return { snapshot: known, manifests };
  }

  /** The exact text saved as a given version, or null if that version doesn't exist. */
  async function savedText(version: number): Promise<string | null> {
    const pathname = manifestPath(version);
    const file = (await listAll(pathname)).find((f) => f.pathname === pathname);
    return file ? (await download(file.url)).text() : null;
  }

  return {
    kind: "vercel-blob",

    async readPhotos() {
      return (await latest()).snapshot.photos;
    },

    async updatePhotos(change: PhotoListChange) {
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, attempt * 150));

        const { snapshot, manifests } = await latest();
        const next = change(snapshot.photos);
        // Nothing to save. (Before the first numbered list exists, save anyway
        // so the tidied-up starting list is recorded once.)
        if (next === snapshot.photos && snapshot.version > 0) return next;

        const version = snapshot.version + 1;
        const body = JSON.stringify(next);
        try {
          await put(manifestPath(version), body, {
            access: "public",
            contentType: "application/json",
            addRandomSuffix: false,
            allowOverwrite: false,
            cacheControlMaxAge: 60,
          });
        } catch (error) {
          // Usually: another change claimed this number first. Start again
          // from its list, unless what was saved is exactly ours (a request
          // that succeeded but whose reply got lost and was retried).
          const saved = await savedText(version);
          if (saved === null) throw error;
          if (saved !== body) continue;
        }

        known = { version, photos: next };

        const outdated = manifests.filter((file) => {
          const v = versionOf(file.pathname);
          return v !== null && v <= version - KEPT_VERSIONS;
        });
        if (outdated.length > 0) {
          // Tidying up is optional; never fail a saved change over it.
          await del(outdated.map((file) => file.url)).catch(() => undefined);
        }
        return next;
      }
      throw new Error("The photo list kept changing while saving. Please try again.");
    },

    async putImage(filename, data, contentType) {
      const blob = await put(`${IMAGE_PREFIX}${filename}`, data, {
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
