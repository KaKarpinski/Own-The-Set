/**
 * Earlier workouts with given exercises, for the first-set suggestion and the history sheet.
 * Takes any Supabase client (server or browser): the screen also calls it after a substitution.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { HistorySession } from "./types";

type Client = SupabaseClient<Database>;

export const HISTORY_SESSIONS = 2;

export async function loadExerciseHistory(
  supabase: Client,
  athleteId: string,
  exerciseIds: string[],
  excludeWorkoutId: string,
): Promise<Map<string, HistorySession[]>> {
  const result = new Map<string, HistorySession[]>();
  if (exerciseIds.length === 0) return result;
  const { data, error } = await supabase
    .from("workout_exercises")
    .select(
      "exercise_id, workout:workouts!inner(id, started_at, status, athlete_id), set_logs(set_no, kind, weight_kg, reps, duration_s, rir_actual)",
    )
    .in("exercise_id", exerciseIds)
    .neq("status", "skipped")
    .neq("workout_id", excludeWorkoutId)
    .eq("workout.athlete_id", athleteId)
    .eq("workout.status", "finished")
    .limit(300);
  if (error) throw new Error(`Could not load the exercise history: ${error.message}`);

  const sorted = [...data].sort((a, b) => b.workout.started_at.localeCompare(a.workout.started_at));
  for (const row of sorted) {
    if (row.set_logs.length === 0) continue;
    const sessions = result.get(row.exercise_id) ?? [];
    if (sessions.length >= HISTORY_SESSIONS) continue;
    sessions.push({
      workoutId: row.workout.id,
      startedAt: row.workout.started_at,
      sets: [...row.set_logs]
        .sort((a, b) => a.set_no - b.set_no)
        .map((set) => ({
          kind: set.kind,
          weightKg: set.weight_kg,
          reps: set.reps,
          durationS: set.duration_s,
          rir: set.rir_actual,
        })),
    });
    result.set(row.exercise_id, sessions);
  }
  return result;
}
