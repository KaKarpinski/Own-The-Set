/**
 * The app's IndexedDB database (Dexie): the outbox of workout writes and the writes the server
 * refused. Step 7.3 adds the workout kept on the device. Never change a published version; add a
 * new one.
 */
import Dexie, { type Table } from "dexie";
import type { SyncOp } from "@/lib/workout/persist";
import type { QueueEntry, RejectedEntry } from "./sync-queue";

export class OfflineDb extends Dexie {
  outbox!: Table<QueueEntry<SyncOp>, number>;
  rejected!: Table<RejectedEntry<SyncOp>, number>;

  constructor(name = "own-the-set") {
    super(name);
    this.version(1).stores({ outbox: "++seq" });
    this.version(2).stores({ rejected: "++seq" });
  }
}
