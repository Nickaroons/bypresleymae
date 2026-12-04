import "server-only";

import { randomUUID } from "node:crypto";
import { cacheLife, cacheTag } from "next/cache";
import { processImage } from "./image";
import { moveItem } from "./move-item";
import { getStorage, type Photo } from "./storage";

export { isStorageReady } from "./storage";

export type { Photo } from "./storage";

/** Cache tag for the public gallery. Admin actions call `updateTag(PHOTOS_TAG)`. */
export const PHOTOS_TAG = "photos";

/** The gallery as visitors see it: cached, and refreshed whenever the admin changes it. */
export async function getPhotos(): Promise<Photo[]> {
  "use cache";
  cacheTag(PHOTOS_TAG);
  cacheLife("days");
  return getStorage().readPhotos();
}

/** Always-fresh read for the admin screen. */
export async function listPhotos(): Promise<Photo[]> {
  return getStorage().readPhotos();
}

export async function addPhoto(input: Buffer): Promise<Photo> {
  const storage = getStorage();
  const image = await processImage(input);
  const id = randomUUID();
  const url = await storage.putImage(`${id}.webp`, image.data, image.contentType);
  const photo: Photo = {
    id,
    url,
    width: image.width,
    height: image.height,
    blurDataURL: image.blurDataURL,
    createdAt: new Date().toISOString(),
  };
  // Newest first: a fresh upload appears at the top of the site.
  await storage.updatePhotos((photos) =>
    photos.some((p) => p.id === id) ? photos : [photo, ...photos],
  );
  return photo;
}

export async function removePhoto(id: string): Promise<void> {
  const storage = getStorage();
  let removed: Photo | undefined;
  await storage.updatePhotos((photos) => {
    const photo = photos.find((p) => p.id === id);
    if (!photo) return photos;
    removed = photo;
    return photos.filter((p) => p.id !== id);
  });
  // Only once the list no longer mentions it, so the site never points at a missing file.
  if (removed) await storage.deleteImage(removed.url);
}

export async function movePhoto(id: string, direction: "up" | "down"): Promise<void> {
  await getStorage().updatePhotos((photos) => moveItem(photos, id, direction));
}
