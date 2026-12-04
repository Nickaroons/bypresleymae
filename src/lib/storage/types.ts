export type Photo = {
  id: string;
  /** Public URL of the processed image: `/media/…` locally, a blob URL in production. */
  url: string;
  width: number;
  height: number;
  /** Short description for screen readers and search engines. */
  alt: string;
  /** Tiny inline preview shown while the full image loads. */
  blurDataURL: string;
  createdAt: string;
};

/**
 * Where photos live. The ordered photo list is one small JSON document; the
 * images are separate files next to it.
 */
export interface PhotoStorage {
  readonly kind: "local" | "vercel-blob";
  readPhotos(): Promise<Photo[]>;
  writePhotos(photos: Photo[]): Promise<void>;
  /** Stores an image and returns its public URL. */
  putImage(filename: string, data: Buffer, contentType: string): Promise<string>;
  deleteImage(url: string): Promise<void>;
}

export function parsePhotos(value: unknown): Photo[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isPhoto);
}

function isPhoto(value: unknown): value is Photo {
  if (typeof value !== "object" || value === null) return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.id === "string" &&
    typeof p.url === "string" &&
    typeof p.width === "number" &&
    typeof p.height === "number" &&
    p.width > 0 &&
    p.height > 0 &&
    typeof p.alt === "string" &&
    typeof p.blurDataURL === "string" &&
    typeof p.createdAt === "string"
  );
}
