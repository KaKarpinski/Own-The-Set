import type { NextConfig } from "next";
import { withSerwist } from "@serwist/turbopack";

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

// Step 7.6: keeps esbuild (which bundles the service worker) out of the server bundle.
export default withSerwist(nextConfig);
