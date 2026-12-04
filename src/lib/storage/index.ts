import "server-only";

import { createBlobStorage } from "./blob";
import { createLocalStorage } from "./local";
import type { PhotoStorage } from "./types";

export type { Photo, PhotoStorage } from "./types";

let storage: PhotoStorage | undefined;

export function getStorage(): PhotoStorage {
  storage ??= process.env.BLOB_READ_WRITE_TOKEN ? createBlobStorage() : createLocalStorage();
  return storage;
}
