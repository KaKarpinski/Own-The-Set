/**
 * Rest timer between sets. Pure functions over a timestamp (`endsAt`), not a ticking counter, so
 * the time left stays right after the screen was locked or the app was in the background.
 * The athlete starts every rest by hand: logging a set never starts one.
 */
import type { ExerciseState, SessionState } from "./session";

/** Suggested rest when the prescription has none. */
export const DEFAULT_REST_S = 90;
/** Step of the −15 s / +15 s buttons, and the shortest total a rest can be adjusted to. */
export const REST_STEP_S = 15;

export type RestTimer = {
  /** Epoch ms when the rest ends. */
  endsAt: number;
  /** Length of the rest in seconds, for the progress bar (changes with ±15 s). */
  totalS: number;
  /** `workout_exercises.id` whose rest this is. */
  exerciseId: string;
};

export type RestPhase = "idle" | "running" | "over";

/**
 * The exercise whose `rest_s` the next rest takes: the one of the last logged set or, in a
 * superset, the last exercise of its group (the rest comes after the whole round). Before any
 * set is logged, the exercise of the current set ("Teraz: …").
 */
export function restSource(
  state: SessionState,
  lastCompletedId: string | null,
): ExerciseState | null {
  const last = state.exercises.find((e) => e.id === lastCompletedId);
  if (last) {
    const group = last.prescription.supersetGroup;
    if (group === null) return last;
    const members = state.exercises.filter((e) => e.prescription.supersetGroup === group);
    return members.findLast((e) => e.status !== "skipped") ?? last;
  }
  const active = state.exercises.filter((e) => e.status !== "skipped");
  return active.find((e) => e.rows.some((r) => !r.done)) ?? active.at(-1) ?? null;
}

export function suggestedRestS(exercise: ExerciseState | null): number {
  return exercise?.prescription.restS || DEFAULT_REST_S;
}

export function startRest(exercise: ExerciseState, now: number): RestTimer {
  const totalS = suggestedRestS(exercise);
  return { endsAt: now + totalS * 1000, totalS, exerciseId: exercise.id };
}

/** −15 s / +15 s. Taking off more than is left ends the rest now. */
export function adjustRest(timer: RestTimer, deltaS: number, now: number): RestTimer {
  return {
    ...timer,
    endsAt: Math.max(now, timer.endsAt + deltaS * 1000),
    totalS: Math.max(REST_STEP_S, timer.totalS + deltaS),
  };
}

export function restPhase(timer: RestTimer | null, now: number): RestPhase {
  if (timer === null) return "idle";
  return now < timer.endsAt ? "running" : "over";
}

/** Whole seconds left, rounded up so the display shows 0:00 only when the rest is over. */
export function remainingS(timer: RestTimer, now: number): number {
  return Math.max(0, Math.ceil((timer.endsAt - now) / 1000));
}

/** Share of the rest still left, 0–1, for the progress bar. */
export function remainingShare(timer: RestTimer, now: number): number {
  return Math.min(1, Math.max(0, (timer.endsAt - now) / (timer.totalS * 1000)));
}

/** The timer and what it suggests next, kept with the workout copy on the phone. */
export type RestState = {
  timer: RestTimer | null;
  /** Exercise of the last logged set; see `restSource`. */
  lastCompletedId: string | null;
};

export const NO_REST: RestState = { timer: null, lastCompletedId: null };

/**
 * Whether to signal the end of the rest now: once per rest, when it is over and has not been
 * signalled yet (`alertedEndsAt` is the `endsAt` of the last signalled rest). Also true when the
 * end passed while the screen was locked: the signal comes when the athlete is back.
 */
export function shouldAlert(timer: RestTimer | null, now: number, alertedEndsAt: number | null) {
  return timer !== null && restPhase(timer, now) === "over" && timer.endsAt !== alertedEndsAt;
}
