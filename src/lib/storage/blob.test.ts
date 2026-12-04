import sharp from "sharp";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startFakeBlob } from "../../../test/fake-blob-server.mjs";
import { createBlobStorage } from "./blob";
import type { Photo } from "./types";

// These tests run the real @vercel/blob SDK against a stand-in server that
// behaves like the real service where it matters: file contents come through a
// CDN that keeps serving an old copy for a minute after a file changes.
let fake: Awaited<ReturnType<typeof startFakeBlob>>;

beforeAll(async () => {
  fake = await startFakeBlob({ cdnTtlMs: 60_000 });
});
afterAll(() => fake.close());

beforeEach(() => {
  fake.reset();
  vi.stubEnv("VERCEL_BLOB_API_URL", fake.apiUrl);
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_teststore_secret");
  vi.stubEnv("VERCEL_BLOB_RETRIES", "2");
});
afterEach(() => vi.unstubAllEnvs());

let counter = 0;
function photo(overrides: Partial<Photo> = {}): Photo {
  const id = `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;
  return {
    id,
    url: `${fake.origin}/photos/${id}.webp`,
    width: 800,
    height: 600,
    blurDataURL: "data:image/webp;base64,AAAA",
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, counter)).toISOString(),
    ...overrides,
  };
}
const add = (p: Photo) => (photos: Photo[]) => [p, ...photos];
const ids = (photos: Photo[]) => photos.map((p) => p.id);
const manifests = () => [...fake.files.keys()].filter((k) => k.startsWith("manifests/")).sort();

describe("the stand-in server", () => {
  it("serves a stale copy of an overwritten file, like the real CDN", async () => {
    const url = fake.seed("notes.txt", "old");
    expect(await (await fetch(url)).text()).toBe("old");
    fake.seed("notes.txt", "new");
    expect(await (await fetch(url)).text()).toBe("old");
  });
});

describe("Vercel Blob storage", () => {
  it("starts empty", async () => {
    expect(await createBlobStorage().readPhotos()).toEqual([]);
  });

  it("saves each change as a new numbered list and never overwrites one", async () => {
    const storage = createBlobStorage();
    const [a, b] = [photo(), photo()];
    await storage.updatePhotos(add(a));
    await storage.updatePhotos(add(b));

    expect(manifests()).toEqual(["manifests/0000000001.json", "manifests/0000000002.json"]);
    expect(ids(await storage.readPhotos())).toEqual([b.id, a.id]);
  });

  it("sees a change made a moment ago, even from another server instance", async () => {
    // The bug this design fixes: with one overwritten file, a second server
    // read a minute-old copy from the CDN and saved over the first change.
    const [first, second, reader] = [createBlobStorage(), createBlobStorage(), createBlobStorage()];
    const [a, b, c] = [photo(), photo(), photo()];

    await first.updatePhotos(add(a));
    expect(ids(await reader.readPhotos())).toEqual([a.id]);
    await second.updatePhotos(add(b));
    expect(ids(await reader.readPhotos())).toEqual([b.id, a.id]);
    await first.updatePhotos(add(c));
    expect(ids(await reader.readPhotos())).toEqual([c.id, b.id, a.id]);
    await second.updatePhotos((photos) => photos.filter((p) => p.id !== b.id));
    expect(ids(await first.readPhotos())).toEqual([c.id, a.id]);
  });

  it("keeps every change when several are saved at the same moment", async () => {
    const servers = [createBlobStorage(), createBlobStorage(), createBlobStorage()];
    const batch = Array.from({ length: 6 }, () => photo());

    await Promise.all(batch.map((p, i) => servers[i % servers.length].updatePhotos(add(p))));

    expect(ids(await createBlobStorage().readPhotos()).sort()).toEqual(ids(batch).sort());
  });

  it("does not save anything when a change leaves the list as it is", async () => {
    const storage = createBlobStorage();
    await storage.updatePhotos(add(photo()));
    await storage.updatePhotos((photos) => photos);
    expect(manifests()).toHaveLength(1);
  });

  it("treats a save whose reply was lost as saved, without repeating the change", async () => {
    const storage = createBlobStorage();
    const a = photo();
    fake.faults.loseNextPutReplies = 1;

    await storage.updatePhotos(add(a));

    expect(ids(await createBlobStorage().readPhotos())).toEqual([a.id]);
    expect(manifests()).toEqual(["manifests/0000000001.json"]);
  });

  it("cleans up old lists but keeps the recent ones", async () => {
    const storage = createBlobStorage();
    for (let i = 0; i < 14; i++) await storage.updatePhotos(add(photo()));

    expect(manifests()).toHaveLength(10);
    expect(manifests().at(-1)).toBe("manifests/0000000014.json");
    expect(await createBlobStorage().readPhotos()).toHaveLength(14);
  });

  it("stores and deletes images", async () => {
    const storage = createBlobStorage();
    const url = await storage.putImage("p1.webp", Buffer.from("img"), "image/webp");
    expect(url).toBe(`${fake.origin}/photos/p1.webp`);
    expect(fake.files.get("photos/p1.webp")?.contentType).toBe("image/webp");

    await storage.deleteImage(url);
    expect(fake.files.has("photos/p1.webp")).toBe(false);
  });
});

describe("taking over from the original single-file list", () => {
  const webp = (width: number, height: number) =>
    sharp({ create: { width, height, channels: 3, background: "#c98" } }).webp().toBuffer();

  it("restores uploaded photos the old list lost, and drops entries whose image is gone", async () => {
    const listed = photo();
    const missingImage = photo();
    const lostId = "11111111-2222-4333-8444-555555555555";
    const uploadedAt = Date.UTC(2026, 5, 1);
    fake.seed(`photos/${listed.id}.webp`, await webp(800, 600), "image/webp");
    fake.seed(`photos/${lostId}.webp`, await webp(300, 500), "image/webp", uploadedAt);
    fake.seed("photos/not-one-of-ours.txt", "hello");
    fake.seed("photos.json", JSON.stringify([missingImage, listed]), "application/json");

    const storage = createBlobStorage();
    const photos = await storage.readPhotos();

    // Newest first; the recovered photo gets its real size and upload time.
    expect(ids(photos)).toEqual([lostId, listed.id]);
    expect(photos[0]).toMatchObject({
      url: `${fake.origin}/photos/${lostId}.webp`,
      width: 300,
      height: 500,
      createdAt: new Date(uploadedAt).toISOString(),
    });
    expect(photos[0].blurDataURL).toMatch(/^data:image\/webp;base64,/);

    // Reading alone saves nothing; the first change records the repaired list.
    expect(manifests()).toEqual([]);
    const added = photo();
    await storage.updatePhotos(add(added));
    expect(manifests()).toEqual(["manifests/0000000001.json"]);
    expect(ids(await createBlobStorage().readPhotos())).toEqual([added.id, lostId, listed.id]);
  });

  it("carries a healthy old list over unchanged", async () => {
    const [a, b] = [photo(), photo()];
    fake.seed(`photos/${a.id}.webp`, await webp(10, 10), "image/webp");
    fake.seed(`photos/${b.id}.webp`, await webp(10, 10), "image/webp");
    fake.seed("photos.json", JSON.stringify([a, b]), "application/json");

    expect(await createBlobStorage().readPhotos()).toEqual([a, b]);
  });
});
