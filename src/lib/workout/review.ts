import { plural } from "@/lib/plans/format";
import type { LoadType } from "@/lib/progression/types";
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

// ---------------------------------------------------------------------------
// One workout in detail
// ---------------------------------------------------------------------------

export type ReviewLog = {
  id: string;
  setNo: number;
  kind: "warmup" | "working";
  weightKg: number | null;
  reps: number | null;
  durationS: number | null;
  rir: number | null;
  suggestedWeight: number | null;
  suggestedReps: number | null;
  followedSuggestion: boolean | null;
  note: string | null;
};

export type SuggestionOutcome =
  { kind: "accepted" } | { kind: "changed"; suggested: string | null } | null;

export type ReviewSetRow = {
  id: string;
  /** "R1" for warm-ups, "1", "2"… for working sets, as on the workout screen. */
  label: string;
  kind: "warmup" | "working";
  values: string;
  rir: string | null;
  suggestion: SuggestionOutcome;
  note: string | null;
};

const kgFormat = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2, useGrouping: false });

/** "70 kg × 8", "+10 kg × 6", "× 12", "45 s"; "–" when nothing was entered. */
export function setValuesText(
  loadType: LoadType,
  set: { weightKg: number | null; reps: number | null; durationS: number | null },
): string {
  if (loadType === "time") return set.durationS !== null ? `${set.durationS} s` : "–";
  const reps = set.reps !== null ? `× ${set.reps}` : null;
  const weight =
    loadType === "bodyweight" || set.weightKg === null
      ? null
      : `${loadType === "bodyweight_plus" ? "+" : ""}${kgFormat.format(set.weightKg)} kg`;
  return [weight, reps].filter(Boolean).join(" ") || "–";
}

/** Logged sets in the order the athlete did them, labelled like the workout screen. */
export function reviewSetRows(logs: ReviewLog[], loadType: LoadType): ReviewSetRow[] {
  let warmups = 0;
  let working = 0;
  return [...logs]
    .sort((a, b) => a.setNo - b.setNo)
    .map((log) => {
      const label = log.kind === "warmup" ? `R${++warmups}` : String(++working);
      const suggested =
        log.suggestedWeight === null && log.suggestedReps === null
          ? null
          : setValuesText(loadType, {
              weightKg: log.suggestedWeight,
              reps: log.suggestedReps,
              durationS: null,
            });
      return {
        id: log.id,
        label,
        kind: log.kind,
        values: setValuesText(loadType, log),
        rir: log.rir === null ? null : log.rir >= 4 ? "4+" : String(log.rir),
        suggestion:
          log.followedSuggestion === null
            ? null
            : log.followedSuggestion
              ? { kind: "accepted" as const }
              : { kind: "changed" as const, suggested },
        note: log.note?.trim() || null,
      };
    });
}
