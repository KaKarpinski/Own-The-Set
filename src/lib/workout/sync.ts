"use client";

/**
 * The browser's single outbox of workout writes, and a hook for its status. The queue starts
 * sending on first use (left-over operations from an earlier visit included) and again whenever
 * the browser comes back online or the tab becomes visible.
 */
import { useSyncExternalStore } from "react";
import { offlineDb } from "@/lib/offline/db";
import { SyncQueue, type SyncStatus } from "@/lib/offline/sync-queue";
import { createClient } from "@/lib/supabase/client";
import { afterSent } from "./local";
import { isRejectedWrite, runOp, type SyncOp } from "./persist";

let queue: SyncQueue<SyncOp> | null = null;

export function workoutQueue(): SyncQueue<SyncOp> {
  if (queue) return queue;
  const supabase = createClient();
  const db = offlineDb();
  const created = new SyncQueue<SyncOp>(
    { outbox: db.outbox, rejected: db.rejected },
    async (op) => {
      await runOp(supabase, op);
      await afterSent(db.workouts, op);
    },
    { isOnline: () => navigator.onLine, isRejected: isRejectedWrite },
  );
  window.addEventListener("online", () => void created.kick());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void created.kick();
  });
  void created.kick();
  queue = created;
  return created;
}

const serverStatus: SyncStatus = { state: "synced", pending: 0, rejected: 0 };

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (listener) => workoutQueue().subscribe(listener),
    () => workoutQueue().getStatus(),
    () => serverStatus,
  );
}
