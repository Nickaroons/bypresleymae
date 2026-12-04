import "server-only";

import { randomUUID } from "node:crypto";
import { cacheLife, cacheTag } from "next/cache";
import { processImage } from "./image";
import { getStorage, type Photo } from "./storage";

export type { Photo } from "./storage";

/** Cache tag for the public gallery. Admin actions call `updateTag(PHOTOS_TAG)`. */
export const PHOTOS_TAG = "photos";
export const MAX_ALT_LENGTH = 200;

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

// Changes are read-modify-write on one small list; run them one at a time so
// two quick taps can't overwrite each other.
let queue: Promise<unknown> = Promise.resolve();
function serialize<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

export function addPhoto(input: Buffer, alt = ""): Promise<Photo> {
  return serialize(async () => {
    const storage = getStorage();
    const image = await processImage(input);
    const id = randomUUID();
    const url = await storage.putImage(`${id}.webp`, image.data, image.contentType);
    const photo: Photo = {
      id,
      url,
      width: image.width,
      height: image.height,
      alt: cleanAlt(alt),
      blurDataURL: image.blurDataURL,
      createdAt: new Date().toISOString(),
    };
    // Newest first: a fresh upload appears at the top of the site.
    await storage.writePhotos([photo, ...(await storage.readPhotos())]);
    return photo;
  });
}

export function removePhoto(id: string): Promise<void> {
  return serialize(async () => {
    const storage = getStorage();
    const photos = await storage.readPhotos();
    const photo = photos.find((p) => p.id === id);
    if (!photo) return;
    await storage.writePhotos(photos.filter((p) => p.id !== id));
    await storage.deleteImage(photo.url);
  });
}

export function movePhoto(id: string, direction: "up" | "down"): Promise<void> {
  return serialize(async () => {
    const storage = getStorage();
    const photos = await storage.readPhotos();
    const moved = moveItem(photos, id, direction);
    if (moved !== photos) await storage.writePhotos(moved);
  });
}

export function setPhotoAlt(id: string, alt: string): Promise<void> {
  return serialize(async () => {
    const storage = getStorage();
    const photos = await storage.readPhotos();
    if (!photos.some((p) => p.id === id)) return;
    await storage.writePhotos(
      photos.map((p) => (p.id === id ? { ...p, alt: cleanAlt(alt) } : p)),
    );
  });
}

/** Returns a reordered copy, or the same array when the move isn't possible. */
export function moveItem<T extends { id: string }>(
  items: T[],
  id: string,
  direction: "up" | "down",
): T[] {
  const from = items.findIndex((item) => item.id === id);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from === -1 || to < 0 || to >= items.length) return items;
  const next = [...items];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

function cleanAlt(alt: string): string {
  return alt.replace(/\s+/g, " ").trim().slice(0, MAX_ALT_LENGTH);
}
