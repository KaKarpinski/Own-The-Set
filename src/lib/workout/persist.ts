/**
 * Saves workout changes straight to Supabase from the browser (RLS checks the athlete).
 * Every write is idempotent by id, so retrying is safe. Step 7 replaces this module with the
 * offline queue (Dexie) without changing the screen.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { Effect } from "./session";

type Client = SupabaseClient<Database>;

export async function startWorkout(supabase: Client, workoutId: string, planDayId: string) {
  const { error } = await supabase.rpc("start_workout", {
    p_workout_id: workoutId,
    p_plan_day_id: planDayId,
  });
  if (error) throw new Error(error.message);
}

export async function runEffect(supabase: Client, effect: Effect): Promise<void> {
  const now = new Date().toISOString();
  if (effect.type === "upsertSet") {
    const set = effect.set;
    const { error } = await supabase.from("set_logs").upsert({
      id: set.id,
      workout_exercise_id: set.workoutExerciseId,
      set_no: set.setNo,
      kind: set.kind,
      weight_kg: set.weightKg,
      reps: set.reps,
      duration_s: set.durationS,
      rir_actual: set.rir,
      suggested_weight: set.suggestedWeight,
      suggested_reps: set.suggestedReps,
      followed_suggestion: set.followedSuggestion,
      rule_id: set.ruleId,
      client_updated_at: now,
    });
    if (error) throw new Error(error.message);
    return;
  }
  if (effect.type === "deleteSet") {
    const { error } = await supabase.from("set_logs").delete().eq("id", effect.id);
    if (error) throw new Error(error.message);
    return;
  }
  const { status, note, exerciseId } = effect.patch;
  const { error } = await supabase
    .from("workout_exercises")
    .update({
      ...(status !== undefined ? { status } : {}),
      ...(note !== undefined ? { note } : {}),
      ...(exerciseId !== undefined ? { exercise_id: exerciseId } : {}),
      client_updated_at: now,
    })
    .eq("id", effect.id);
  if (error) throw new Error(error.message);
}

export async function finishWorkout(supabase: Client, workoutId: string, finishedAt: string) {
  const { error } = await supabase
    .from("workouts")
    .update({ status: "finished", finished_at: finishedAt, client_updated_at: finishedAt })
    .eq("id", workoutId);
  if (error) throw new Error(error.message);
}
