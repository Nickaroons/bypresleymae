import { beforeEach, describe, expect, it, vi } from "vitest";

// A tiny in-memory stand-in for the Vercel Blob API.
const store = new Map<string, string | Buffer>();
vi.mock("@vercel/blob", () => ({
  get: vi.fn(async (pathname: string) => {
    const body = store.get(pathname);
    if (body === undefined) return null;
    return { statusCode: 200, stream: new Response(new Uint8Array(Buffer.from(body))).body };
  }),
  put: vi.fn(async (pathname: string, body: string | Buffer) => {
    store.set(pathname, body);
    return { url: `https://store.public.blob.vercel-storage.com/${pathname}` };
  }),
  del: vi.fn(async (url: string) => {
    store.delete(new URL(url).pathname.slice(1));
  }),
}));

import { get, put } from "@vercel/blob";
import { createBlobStorage } from "./blob";
import type { Photo } from "./types";

const photo: Photo = {
  id: "p1",
  url: "https://store.public.blob.vercel-storage.com/photos/p1.webp",
  width: 800,
  height: 600,
  alt: "",
  blurDataURL: "data:image/webp;base64,AAAA",
  createdAt: "2026-01-01T00:00:00.000Z",
};

beforeEach(() => {
  store.clear();
  vi.clearAllMocks();
});

describe("Vercel Blob storage", () => {
  it("returns an empty list before anything is saved", async () => {
    expect(await createBlobStorage().readPhotos()).toEqual([]);
  });

  it("round-trips the photo list, bypassing the CDN cache on read", async () => {
    const storage = createBlobStorage();
    await storage.writePhotos([photo]);
    expect(await storage.readPhotos()).toEqual([photo]);

    expect(get).toHaveBeenLastCalledWith("photos.json", { access: "public", useCache: false });
    expect(put).toHaveBeenLastCalledWith(
      "photos.json",
      expect.any(String),
      expect.objectContaining({ access: "public", allowOverwrite: true, addRandomSuffix: false }),
    );
  });

  it("ignores malformed entries in the list", async () => {
    store.set("photos.json", JSON.stringify([photo, { id: "broken" }, null]));
    expect(await createBlobStorage().readPhotos()).toEqual([photo]);
  });

  it("stores and deletes images by URL", async () => {
    const storage = createBlobStorage();
    const url = await storage.putImage("p1.webp", Buffer.from("img"), "image/webp");
    expect(url).toBe(photo.url);
    expect(store.has("photos/p1.webp")).toBe(true);

    await storage.deleteImage(url);
    expect(store.has("photos/p1.webp")).toBe(false);
  });
});
