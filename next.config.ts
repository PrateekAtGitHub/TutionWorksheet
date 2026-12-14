import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Playwright launches a real Chromium; it must not be bundled.
  serverExternalPackages: ["playwright", "playwright-core"],
  experimental: {
    // Centre logos are up to 2 MB (BRD FR-01); default limit is 1 MB.
    serverActions: { bodySizeLimit: "3mb" },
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
