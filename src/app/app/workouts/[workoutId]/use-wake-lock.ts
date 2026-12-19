"use client";

import { useEffect } from "react";

/**
 * Keeps the screen on while `active` (the workout screen is open). The browser drops the lock
 * when the page is hidden, so it is taken again when the athlete comes back. Without Wake Lock
 * support (older iOS) the screen simply locks as usual.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;

    async function acquire() {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (stopped) void next.release();
        else lock = next;
      } catch {
        // Refused (battery saver, permissions policy): the screen locks as usual.
      }
    }

    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release();
    };
  }, [active]);
}
