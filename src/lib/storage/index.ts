import "server-only";

import { createBlobStorage } from "./blob";
import { createLocalStorage } from "./local";
import type { PhotoStorage } from "./types";

export type { Photo, PhotoStorage } from "./types";

let storage: PhotoStorage | undefined;

/** Vercel sets one of these when a Blob store is connected to the project. */
function isBlobConnected(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

export function getStorage(): PhotoStorage {
  storage ??= isBlobConnected() ? createBlobStorage() : createLocalStorage();
  return storage;
}

/**
 * Whether uploads have somewhere to go. On Vercel the local disk is read-only
 * and wiped on every deploy, so photos can only be kept in a Blob store.
 */
export function isStorageReady(): boolean {
  return isBlobConnected() || !process.env.VERCEL;
}
