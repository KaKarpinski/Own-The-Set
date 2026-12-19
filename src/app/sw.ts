/// <reference lib="webworker" />
// Step 7.6: the service worker. Precaches the build's static files and the offline page, keeps the
// last copy of every athlete page (/app…) so a full reload works without network, and falls back
// to the offline page (which can open a workout from the phone's copy) when there is no copy.
import {
  CacheFirst,
  ExpirationPlugin,
  NetworkFirst,
  NetworkOnly,
  type PrecacheEntry,
  type SerwistGlobalConfig,
  Serwist,
} from "serwist";
import { PAGES_CACHE } from "@/lib/offline/pages-cache";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const OFFLINE_PATH = "/offline";

const isAthletePage = (pathname: string) => pathname === "/app" || pathname.startsWith("/app/");

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      matcher: ({ request, sameOrigin, url }) =>
        sameOrigin && request.mode === "navigate" && isAthletePage(url.pathname),
      handler: new NetworkFirst({
        cacheName: PAGES_CACHE,
        networkTimeoutSeconds: 4,
        plugins: [
          // Never keep a redirect (to /login after the session ended) or an error page.
          {
            cacheWillUpdate: async ({ response }) =>
              response.ok && !response.redirected ? response : null,
          },
          new ExpirationPlugin({ maxEntries: 32, maxAgeSeconds: 14 * 24 * 60 * 60 }),
        ],
      }),
    },
    {
      matcher: ({ request }) => request.mode === "navigate",
      handler: new NetworkOnly(),
    },
    {
      matcher: ({ sameOrigin, url }) => sameOrigin && url.pathname.startsWith("/_next/static/"),
      handler: new CacheFirst({
        cacheName: "next-static",
        plugins: [new ExpirationPlugin({ maxEntries: 256, maxAgeSeconds: 30 * 24 * 60 * 60 })],
      }),
    },
  ],
  fallbacks: {
    entries: [{ url: OFFLINE_PATH, matcher: ({ request }) => request.destination === "document" }],
  },
});

// A new worker comes with a new build: the kept pages link to the old build's chunks, which the
// precache has just dropped, so they would no longer start offline. Keep only pages of this build.
self.addEventListener("activate", (event) => event.waitUntil(caches.delete(PAGES_CACHE)));

serwist.addEventListeners();
