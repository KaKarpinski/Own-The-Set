/**
 * Workout writes to Supabase from the browser (RLS checks the athlete). The screen does not call
 * these directly: it queues `SyncOp`s in the outbox (`src/lib/workout/sync.ts`), which sends them
 * in order with `runOp`. Every write is idempotent by id, so sending an operation twice is safe.
 * `clientUpdatedAt` is the time of the change on the phone, not of the send.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { Effect } from "./session";

type Client = SupabaseClient<Database>;

/** A failed write, with the Postgres error code (empty when the request never got an answer). */
export class WriteError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
  }
}

function fail(error: { message: string; code?: string }): never {
  throw new WriteError(error.message, error.code ?? "");
}

/**
 * Errors that a retry cannot fix: bad data (class 22), a broken constraint (class 23), no
 * permission (42501) or a plan day that is gone (P0002 from start_workout). Anything else (no
 * network, server down, expired session) is retried.
 */
export function isRejectedWrite(error: unknown): boolean {
  if (!(error instanceof WriteError)) return false;
  return /^(22|23)/.test(error.code) || error.code === "42501" || error.code === "P0002";
}

export type SyncOp =
  | {
      type: "startWorkout";
      workoutId: string;
      planDayId: string;
      startedAt: string;
      /** Prescription id → workout_exercises id, both made on the phone. */
      exerciseIds: Record<string, string>;
    }
  | { type: "effect"; effect: Effect; clientUpdatedAt: string }
  | { type: "finishWorkout"; workoutId: string; finishedAt: string };

export function effectOps(effects: Effect[], clientUpdatedAt: string): SyncOp[] {
  return effects.map((effect) => ({ type: "effect", effect, clientUpdatedAt }));
}

export async function startWorkout(supabase: Client, workoutId: string, planDayId: string) {
  const { error } = await supabase.rpc("start_workout", {
    p_workout_id: workoutId,
    p_plan_day_id: planDayId,
  });
  if (error) fail(error);
}

export async function runOp(supabase: Client, op: SyncOp): Promise<void> {
  if (op.type === "startWorkout") {
    const { error } = await supabase.rpc("start_workout", {
      p_workout_id: op.workoutId,
      p_plan_day_id: op.planDayId,
      p_started_at: op.startedAt,
      p_exercise_ids: op.exerciseIds,
    });
    if (error) fail(error);
    return;
  }
  if (op.type === "finishWorkout") {
    const { error } = await supabase
      .from("workouts")
      .update({ status: "finished", finished_at: op.finishedAt, client_updated_at: op.finishedAt })
      .eq("id", op.workoutId);
    if (error) fail(error);
    return;
  }

  const { effect, clientUpdatedAt } = op;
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
      client_updated_at: clientUpdatedAt,
    });
    if (error) fail(error);
    return;
  }
  if (effect.type === "deleteSet") {
    const { error } = await supabase.from("set_logs").delete().eq("id", effect.id);
    if (error) fail(error);
    return;
  }
  const { status, note, exerciseId } = effect.patch;
  const { error } = await supabase
    .from("workout_exercises")
    .update({
      ...(status !== undefined ? { status } : {}),
      ...(note !== undefined ? { note } : {}),
      ...(exerciseId !== undefined ? { exercise_id: exerciseId } : {}),
      client_updated_at: clientUpdatedAt,
    })
    .eq("id", effect.id);
  if (error) fail(error);
}
