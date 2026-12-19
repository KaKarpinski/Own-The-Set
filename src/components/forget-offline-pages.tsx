"use client";

import { useEffect } from "react";
import { PAGES_CACHE } from "@/lib/offline/pages-cache";

/**
 * Drops the athlete pages the service worker kept for offline use, so the next person on this
 * phone does not see them. Rendered on the sign-in page, where every sign-out lands.
 */
export function ForgetOfflinePages() {
  useEffect(() => {
    if ("caches" in window) void caches.delete(PAGES_CACHE).catch(() => {});
  }, []);
  return null;
}
