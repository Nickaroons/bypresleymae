// A small stand-in for Vercel Blob, for tests. It speaks the parts of the Blob
// API the site uses and, like the real service, serves file contents through a
// "CDN" that keeps handing out an old copy for a while after a file changes.
//
// Point the SDK at it with:
//   VERCEL_BLOB_API_URL=http://127.0.0.1:<port>/api/blob
//   BLOB_READ_WRITE_TOKEN=vercel_blob_rw_teststore_secret
//
// Run standalone:  node test/fake-blob-server.mjs [port]
import { createHash } from "node:crypto";
import http from "node:http";
import { pathToFileURL } from "node:url";

/**
 * @param {object} [options]
 * @param {number} [options.port] 0 picks a free port
 * @param {number} [options.cdnTtlMs] how long the CDN serves a stale copy (including "not found")
 * @param {number} [options.listLagMs] how long a new file stays invisible to listings
 * @param {number} [options.latencyMs] delay added to every request
 */
export async function startFakeBlob({ port = 0, cdnTtlMs = 60_000, listLagMs = 0, latencyMs = 0 } = {}) {
  /** @type {Map<string, { body: Buffer, contentType: string, uploadedAt: number, etag: string }>} */
  const files = new Map();
  /** @type {Map<string, { expires: number, file: { body: Buffer, contentType: string } | null }>} */
  const cdn = new Map();
  const stats = { puts: 0, lists: 0, reads: 0, deletes: 0 };
  /** Set to N to make the next N uploads save the file but report a server error. */
  const faults = { loseNextPutReplies: 0 };

  const json = (res, status, value) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(value));
  };
  const describe = (origin, pathname, file) => ({
    url: `${origin}/${pathname}`,
    downloadUrl: `${origin}/${pathname}?download=1`,
    pathname,
    contentType: file.contentType,
    contentDisposition: `inline; filename="${pathname.split("/").pop()}"`,
    size: file.body.length,
    uploadedAt: new Date(file.uploadedAt).toISOString(),
    etag: file.etag,
  });

  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    if (latencyMs) await new Promise((resolve) => setTimeout(resolve, latencyMs));

    const origin = `http://${req.headers.host}`;
    const url = new URL(req.url, origin);

    if (url.pathname === "/api/blob" || url.pathname === "/api/blob/") {
      if (req.method === "PUT") {
        stats.puts++;
        const pathname = url.searchParams.get("pathname");
        if (files.has(pathname) && req.headers["x-allow-overwrite"] !== "1") {
          return json(res, 400, {
            error: { code: "bad_request", message: "This blob already exists, use allowOverwrite: true to overwrite it." },
          });
        }
        const file = {
          body,
          contentType: req.headers["x-content-type"] ?? "application/octet-stream",
          uploadedAt: Date.now(),
          etag: `"${createHash("md5").update(body).digest("hex")}"`,
        };
        files.set(pathname, file);
        if (faults.loseNextPutReplies > 0) {
          faults.loseNextPutReplies--;
          return json(res, 500, { error: { code: "internal_server_error", message: "reply lost" } });
        }
        return json(res, 200, describe(origin, pathname, file));
      }
      if (req.method === "GET") {
        stats.lists++;
        const prefix = url.searchParams.get("prefix") ?? "";
        const visibleBefore = Date.now() - listLagMs;
        const blobs = [...files.entries()]
          .filter(([pathname, file]) => pathname.startsWith(prefix) && file.uploadedAt <= visibleBefore)
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .map(([pathname, file]) => describe(origin, pathname, file));
        return json(res, 200, { blobs, hasMore: false });
      }
    }

    if (url.pathname === "/api/blob/delete" && req.method === "POST") {
      stats.deletes++;
      for (const target of JSON.parse(body.toString()).urls) {
        files.delete(decodeURIComponent(new URL(target, origin).pathname.slice(1)));
      }
      return json(res, 200, {});
    }

    if (req.method === "GET" && !url.pathname.startsWith("/api/")) {
      // File contents, via the "CDN".
      stats.reads++;
      const pathname = decodeURIComponent(url.pathname.slice(1));
      let cached = cdn.get(pathname);
      if (!cached || cached.expires <= Date.now()) {
        const file = files.get(pathname);
        cached = { expires: Date.now() + cdnTtlMs, file: file ? { body: file.body, contentType: file.contentType } : null };
        cdn.set(pathname, cached);
      }
      if (!cached.file) {
        res.writeHead(404);
        return res.end("Not found");
      }
      res.writeHead(200, { "content-type": cached.file.contentType, "content-length": cached.file.body.length });
      return res.end(cached.file.body);
    }

    json(res, 404, { error: { code: "not_found", message: "Unknown route" } });
  });

  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  return {
    origin,
    apiUrl: `${origin}/api/blob`,
    files,
    stats,
    faults,
    /** Put a file straight into the store, bypassing the API (for setting up a test). */
    seed(pathname, body, contentType = "application/octet-stream", uploadedAt = Date.now() - 3_600_000) {
      const data = Buffer.isBuffer(body) ? body : Buffer.from(body);
      files.set(pathname, { body: data, contentType, uploadedAt, etag: `"${createHash("md5").update(data).digest("hex")}"` });
      return `${origin}/${pathname}`;
    },
    /** Empty the store and the CDN, as if it were brand new. */
    reset() {
      files.clear();
      cdn.clear();
      faults.loseNextPutReplies = 0;
    },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const fake = await startFakeBlob({
    port: Number(process.argv[2] ?? 4010),
    latencyMs: Number(process.env.FAKE_BLOB_LATENCY_MS ?? 0),
  });
  console.log(`Fake Vercel Blob listening. VERCEL_BLOB_API_URL=${fake.apiUrl}`);
}
