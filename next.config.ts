import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Photos stored on local disk are served by src/app/media/[file]/route.ts.
    localPatterns: [{ pathname: "/media/**" }],
    // Photos stored in Vercel Blob (public store).
    remotePatterns: [{ protocol: "https", hostname: "*.public.blob.vercel-storage.com" }],
  },
  experimental: {
    serverActions: {
      // Photo uploads go through a Server Action (default limit is 1 MB).
      // Keep in step with MAX_UPLOAD_BYTES in src/lib/upload-limits.ts.
      bodySizeLimit: "4.5mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
