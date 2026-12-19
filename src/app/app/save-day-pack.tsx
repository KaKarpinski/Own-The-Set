"use client";

import { useEffect } from "react";
import { offlineDb } from "@/lib/offline/db";
import { storeDayPack } from "@/lib/workout/day-pack";
import type { DayPack } from "@/lib/workout/types";

/** Keeps the next plan day on the phone for an offline start. Renders nothing. */
export function SaveDayPack({ pack }: { pack: DayPack }) {
  useEffect(() => {
    // Best effort: without IndexedDB the athlete can still start the day online.
    storeDayPack(offlineDb().dayPacks, pack).catch(() => {});
  }, [pack]);
  return null;
}
