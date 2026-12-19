/**
 * The next plan day packed on the phone (IndexedDB), so the athlete can start it without the
 * network. The athlete home stores a fresh pack on every visit; only the latest one per athlete
 * is kept.
 */
import type { Table } from "dexie";
import type { DayPack, WorkoutData } from "./types";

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

/**
 * The workout start_workout will create, built on the phone from the pack: same exercises,
 * positions and prescription snapshots, with ids made here. `exerciseIds` goes to start_workout
 * so the server uses the same ids.
 */
export function workoutFromPack(
  pack: DayPack,
  workoutId: string,
  startedAt: string,
  newId: () => string,
): { workout: WorkoutData; exerciseIds: Record<string, string> } {
  const exerciseIds: Record<string, string> = {};
  const exercises = [...pack.exercises]
    .sort((a, b) => a.position - b.position)
    .map((item) => {
      const id = newId();
      exerciseIds[item.prescriptionId] = id;
      return {
        id,
        position: item.position,
        status: "done" as const,
        note: null,
        prescription: item.prescription,
        exercise: item.exercise,
        plannedName: null,
        rule: item.rule,
        logs: [],
        history: item.history,
      };
    });
  return {
    workout: {
      id: workoutId,
      athleteId: pack.athleteId,
      planDayId: pack.planDayId,
      status: "in_progress",
      startedAt,
      finishedAt: null,
      weekNo: pack.weekNo,
      dayLabel: pack.dayLabel,
      rule: pack.rule,
      exercises,
    },
    exerciseIds,
  };
}
