"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { offlineDb } from "@/lib/offline/db";
import { workoutQueue } from "@/lib/workout/sync";

/**
 * Sends workout changes still waiting on the phone (an offline start, sets) from the home too,
 * not only from the workout screen, and reloads the home once they are in: until then the
 * server does not know about a workout started offline.
 */
export function SendPendingChanges() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    async function send() {
      const waiting = await offlineDb()
        .outbox.count()
        .catch(() => 0);
      if (waiting > 0 && (await workoutQueue().kick()) && active) router.refresh();
    }
    void send();
    window.addEventListener("online", send);
    return () => {
      active = false;
      window.removeEventListener("online", send);
    };
  }, [router]);

  return null;
}
