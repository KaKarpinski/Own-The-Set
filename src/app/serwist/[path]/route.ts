// Step 7.6: serves the bundled service worker (/serwist/sw.js) built from src/app/sw.ts.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createSerwistRoute } from "@serwist/turbopack";

// The offline page links to this build's chunks, so it must be fetched again after every build
// (not only every commit): the build id is its precache revision.
function buildId() {
  try {
    return readFileSync(join(process.cwd(), ".next", "BUILD_ID"), "utf-8").trim();
  } catch {
    return crypto.randomUUID();
  }
}

// Cache Components rejects the `dynamic`/`revalidate` segment options the helper also returns;
// generateStaticParams alone prerenders the worker files at build time.
export const { generateStaticParams, GET } = createSerwistRoute({
  additionalPrecacheEntries: [{ url: "/offline", revision: buildId() }],
  swSrc: "src/app/sw.ts",
  useNativeEsbuild: true,
});
