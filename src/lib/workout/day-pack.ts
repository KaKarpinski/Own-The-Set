/**
 * The next plan day packed on the phone (IndexedDB), so the athlete can start it without the
 * network. The athlete home stores a fresh pack on every visit; only the latest one per athlete
 * is kept.
 */
import type { Table } from "dexie";
import type { DayPack } from "./types";

export async function storeDayPack(table: Table<DayPack, string>, pack: DayPack) {
  await table.db.transaction("rw", table, async () => {
    await table
      .where("athleteId")
      .equals(pack.athleteId)
      .and((stored) => stored.planDayId !== pack.planDayId)
      .delete();
    await table.put(pack);
  });
}
