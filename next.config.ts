import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Playwright opens the dev server at 127.0.0.1; without this Next blocks its dev resources
  // (HMR, client chunks) for that origin and pages never hydrate.
  allowedDevOrigins: ["127.0.0.1"],
  cacheComponents: true,
  partialPrefetching: true,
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
