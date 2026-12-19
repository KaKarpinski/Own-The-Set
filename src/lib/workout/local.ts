/**
 * The workout in progress kept on the phone (IndexedDB), so a reload or a closed tab does not lose
 * what the server has not received yet: sets waiting in the outbox, values typed but not logged,
 * and a finish that waits for the network. The copy is saved on every change and deleted once
 * the finish reaches the server.
 */
import type { Table } from "dexie";
import type { SyncOp } from "./persist";
import type { RestState } from "./rest-timer";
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
  /** The rest timer, so a reload or a closed app keeps it. Missing in copies saved before it. */
  rest?: RestState;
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

/** Older copies are left over from abandoned workouts and must not block a new start. */
const OPEN_WORKOUT_MAX_AGE_MS = 12 * 60 * 60 * 1000;

/**
 * The workout of this plan day the athlete started on this phone and has not finished. The home
 * may not know it yet (its start still waits in the outbox, or the page is an offline copy), so
 * "Rozpocznij" opens it instead of starting a second one.
 */
export async function findOpenWorkout(
  table: Workouts,
  athleteId: string,
  planDayId: string,
  now = new Date(),
): Promise<LocalWorkout | null> {
  const since = now.getTime() - OPEN_WORKOUT_MAX_AGE_MS;
  const open = await table
    .filter(
      (local) =>
        local.athleteId === athleteId &&
        local.finishedAt === null &&
        local.workout?.planDayId === planDayId &&
        Date.parse(local.savedAt) >= since,
    )
    .toArray();
  return open.sort((a, b) => b.savedAt.localeCompare(a.savedAt))[0] ?? null;
}
