import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));

import { UnsupportedImageError } from "./image";
import { addPhoto, listPhotos, moveItem, movePhoto, removePhoto, setPhotoAlt } from "./photos";

function testImage(width: number, height: number, format: "jpeg" | "png" | "tiff" = "jpeg") {
  return sharp({ create: { width, height, channels: 3, background: "#c98" } })
    .toFormat(format)
    .toBuffer();
}

let dataDir: string;

beforeEach(async () => {
  dataDir = await mkdtemp(path.join(tmpdir(), "photos-test-"));
  vi.stubEnv("DATA_DIR", dataDir);
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});

describe("moveItem", () => {
  const items = [{ id: "a" }, { id: "b" }, { id: "c" }];

  it("swaps with the neighbour", () => {
    expect(moveItem(items, "b", "up").map((i) => i.id)).toEqual(["b", "a", "c"]);
    expect(moveItem(items, "b", "down").map((i) => i.id)).toEqual(["a", "c", "b"]);
  });

  it("leaves the list alone at the edges and for unknown ids", () => {
    expect(moveItem(items, "a", "up")).toBe(items);
    expect(moveItem(items, "c", "down")).toBe(items);
    expect(moveItem(items, "zzz", "up")).toBe(items);
  });
});

describe("photo library on local disk", () => {
  it("starts empty", async () => {
    expect(await listPhotos()).toEqual([]);
  });

  it("stores uploads as downsized WebP, newest first", async () => {
    const first = await addPhoto(await testImage(4000, 3000), "  Bridal   look ");
    const second = await addPhoto(await testImage(600, 800, "png"));

    expect(first).toMatchObject({ width: 2400, height: 1800, alt: "Bridal look" });
    expect(second).toMatchObject({ width: 600, height: 800, alt: "" });
    expect(first.url).toBe(`/media/${first.id}.webp`);
    expect(first.blurDataURL).toMatch(/^data:image\/webp;base64,/);

    expect((await listPhotos()).map((p) => p.id)).toEqual([second.id, first.id]);
    const stored = await sharp(path.join(dataDir, "uploads", `${first.id}.webp`)).metadata();
    expect(stored).toMatchObject({ format: "webp", width: 2400, height: 1800 });
  });

  it("keeps every photo when uploads overlap", async () => {
    const image = await testImage(200, 200);
    await Promise.all([addPhoto(image), addPhoto(image), addPhoto(image)]);
    expect(await listPhotos()).toHaveLength(3);
  });

  it("reorders, edits and removes photos", async () => {
    const a = await addPhoto(await testImage(100, 100));
    const b = await addPhoto(await testImage(100, 100));

    await movePhoto(a.id, "up");
    expect((await listPhotos()).map((p) => p.id)).toEqual([a.id, b.id]);

    await setPhotoAlt(b.id, "Editorial glam");
    expect((await listPhotos())[1].alt).toBe("Editorial glam");

    await removePhoto(a.id);
    expect((await listPhotos()).map((p) => p.id)).toEqual([b.id]);
    expect(await readdir(path.join(dataDir, "uploads"))).toEqual([`${b.id}.webp`]);
  });

  it("rejects files that are not supported photos and stores nothing", async () => {
    await expect(addPhoto(Buffer.from("definitely not an image"))).rejects.toBeInstanceOf(
      UnsupportedImageError,
    );
    await expect(addPhoto(await testImage(50, 50, "tiff"))).rejects.toBeInstanceOf(
      UnsupportedImageError,
    );
    expect(await listPhotos()).toEqual([]);
  });
});
