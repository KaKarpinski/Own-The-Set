/**
 * The app's IndexedDB database (Dexie): the outbox of workout writes, the writes the server
 * refused, the workout in progress kept on the device and the next plan day packed to start it
 * offline. Never change a published version; add a new one.
 */
import Dexie, { type Table } from "dexie";
import type { LocalWorkout } from "@/lib/workout/local";
import type { DayPack } from "@/lib/workout/types";
import type { SyncOp } from "@/lib/workout/persist";
import type { QueueEntry, RejectedEntry } from "./sync-queue";

export class OfflineDb extends Dexie {
  outbox!: Table<QueueEntry<SyncOp>, number>;
  rejected!: Table<RejectedEntry<SyncOp>, number>;
  workouts!: Table<LocalWorkout, string>;
  dayPacks!: Table<DayPack, string>;

  constructor(name = "own-the-set") {
    super(name);
    this.version(1).stores({ outbox: "++seq" });
    this.version(2).stores({ rejected: "++seq" });
    this.version(3).stores({ workouts: "id" });
    this.version(4).stores({ dayPacks: "planDayId, athleteId" });
  }
}

let shared: OfflineDb | null = null;

/** The browser's single connection to the database. */
export function offlineDb(): OfflineDb {
  shared ??= new OfflineDb();
  return shared;
}
