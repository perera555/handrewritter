import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  // Native or runtime-loading packages run from node_modules instead of being bundled.
  serverExternalPackages: ["sharp", "@napi-rs/canvas", "pdfjs-dist", "puppeteer", "mammoth", "jszip", "tesseract.js"],
  async redirects() {
    return [{ source: "/", destination: "/workspace/reader", permanent: false }];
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
