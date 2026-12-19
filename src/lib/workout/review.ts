import { plural } from "@/lib/plans/format";
import type { Database } from "@/lib/supabase/database.types";

// What the trainer reads about an athlete's workouts. Pure functions, no Supabase or React.

export type WorkoutStatus = Database["public"]["Enums"]["workout_status"];

export const workoutStatusLabels: Record<WorkoutStatus, string> = {
  finished: "Zakończony",
  in_progress: "W trakcie",
  abandoned: "Przerwany",
};

/** Workouts happen in Poland: show the athlete's local time, not the server's. */
const TIME_ZONE = "Europe/Warsaw";

const startFormat = new Intl.DateTimeFormat("pl-PL", {
  timeZone: TIME_ZONE,
  weekday: "short",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

/** "pt., 18 grudnia, 18:05". */
export function formatWorkoutStart(iso: string): string {
  return startFormat.format(new Date(iso));
}

/** "48 min", "1 h 5 min", "<1 min"; null while the workout has no end. */
export function workoutDurationLabel(startedAt: string, finishedAt: string | null): string | null {
  if (!finishedAt) return null;
  const minutes = Math.round((Date.parse(finishedAt) - Date.parse(startedAt)) / 60_000);
  if (minutes < 1) return "<1 min";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

/** "Tydzień 2 · Dzień B", or a fallback when the plan day is gone or not readable. */
export function workoutDayLabel(weekNo: number | null, dayLabel: string | null): string {
  if (!dayLabel) return "Trening spoza planu";
  return weekNo ? `Tydzień ${weekNo} · Dzień ${dayLabel}` : `Dzień ${dayLabel}`;
}

export function workingSetsLabel(count: number): string {
  return `${count} ${plural(count, "seria robocza", "serie robocze", "serii roboczych")}`;
}

export type WorkoutNotesInput = {
  notes: string | null;
  exercises: { note: string | null; sets: { kind: "warmup" | "working"; note: string | null }[] }[];
};

const hasText = (value: string | null) => Boolean(value?.trim());

/** Logged working sets (warm-ups don't count) and whether anything carries a note. */
export function summarizeWorkout(input: WorkoutNotesInput): {
  workingSets: number;
  hasNote: boolean;
} {
  const sets = input.exercises.flatMap((e) => e.sets);
  return {
    workingSets: sets.filter((s) => s.kind === "working").length,
    hasNote:
      hasText(input.notes) ||
      input.exercises.some((e) => hasText(e.note)) ||
      sets.some((s) => hasText(s.note)),
  };
}
