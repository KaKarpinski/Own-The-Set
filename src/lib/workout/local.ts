/**
 * The workout in progress kept on the phone (IndexedDB), so a reload or a closed tab does not lose
 * what the server has not received yet: sets waiting in the outbox, values typed but not logged,
 * and a finish that waits for the network. The copy is saved on every change and deleted once
 * the finish reaches the server.
 */
import type { Table } from "dexie";
import type { SyncOp } from "./persist";
import type { SessionState } from "./session";
import type { ExerciseInfo, WorkoutData } from "./types";

export type LocalWorkout = {
  id: string;
  athleteId: string;
  /** The workout as it started, to show the screen when the server does not know it yet. */
  workout: WorkoutData;
  /** Exercises to pick a substitute from. */
  library: ExerciseInfo[];
  state: SessionState;
  /** Set when the athlete finished the workout; the finish may still wait in the outbox. */
  finishedAt: string | null;
  savedAt: string;
};

type Workouts = Table<LocalWorkout, string>;

/**
 * The local copy to resume from, if it belongs to this athlete. The server's data is used only
 * when there is none: on this one device the local copy is never older than the server's.
 */
export function resumable(
  local: LocalWorkout | undefined,
  workout: { id: string; athleteId: string },
): LocalWorkout | null {
  if (!local || local.id !== workout.id || local.athleteId !== workout.athleteId) return null;
  return local;
}

export async function saveLocalWorkout(
  table: Workouts,
  workout: Omit<LocalWorkout, "savedAt">,
  now = new Date(),
) {
  await table.put({ ...workout, savedAt: now.toISOString() });
}

/** Called after an operation reached the server: a sent finish ends the local copy. */
export async function afterSent(table: Workouts, op: SyncOp) {
  if (op.type === "finishWorkout") await table.delete(op.workoutId);
}
