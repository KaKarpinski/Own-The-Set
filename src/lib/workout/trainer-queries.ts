import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { LoadType } from "@/lib/progression/types";
import { parseSnapshot } from "./queries";
import { reviewSetRows, summarizeWorkout, type ReviewSetRow, type WorkoutStatus } from "./review";
import { guidelineText } from "./session";
import type { WorkoutExerciseStatus } from "./types";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const UUID = /^[0-9a-f-]{36}$/i;

export type TrainerWorkoutItem = {
  id: string;
  startedAt: string;
  finishedAt: string | null;
  status: WorkoutStatus;
  weekNo: number | null;
  dayLabel: string | null;
  planName: string | null;
  workingSets: number;
  hasNote: boolean;
};

export type AthleteWorkouts = {
  athlete: { id: string; name: string };
  activePlan: { id: string; name: string } | null;
  workouts: TrainerWorkoutItem[];
};

/**
 * An active athlete of the trainer with their workouts, newest first.
 * Null when the athlete is not (or no longer) the trainer's: the page shows 404.
 * RLS lets the trainer read only active athletes' workouts, so this is read-only by design.
 */
export async function loadAthleteWorkouts(
  supabase: Supabase,
  trainerId: string,
  athleteId: string,
): Promise<AthleteWorkouts | null> {
  const athlete = await loadActiveAthlete(supabase, trainerId, athleteId);
  if (!athlete) return null;

  const [{ data: plan, error: planError }, { data: rows, error }] = await Promise.all([
    supabase
      .from("plans")
      .select("id, name")
      .eq("trainer_id", trainerId)
      .eq("athlete_id", athleteId)
      .eq("status", "active")
      .maybeSingle(),
    supabase
      .from("workouts")
      .select(
        "id, started_at, finished_at, status, notes, plan_day:plan_days(label, plan_week:plan_weeks(week_no, plan:plans(name))), workout_exercises(note, set_logs(kind, note))",
      )
      .eq("athlete_id", athleteId)
      .order("started_at", { ascending: false }),
  ]);
  if (planError) throw new Error(`Could not load the active plan: ${planError.message}`);
  if (error) throw new Error(`Could not load workouts: ${error.message}`);

  return {
    athlete,
    activePlan: plan,
    workouts: rows.map((row) => ({
      id: row.id,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      status: row.status,
      weekNo: row.plan_day?.plan_week?.week_no ?? null,
      dayLabel: row.plan_day?.label ?? null,
      planName: row.plan_day?.plan_week?.plan?.name ?? null,
      ...summarizeWorkout({
        notes: row.notes,
        exercises: row.workout_exercises.map((e) => ({ note: e.note, sets: e.set_logs })),
      }),
    })),
  };
}

/** The athlete's name when they are an active athlete of the trainer, else null. */
async function loadActiveAthlete(
  supabase: Supabase,
  trainerId: string,
  athleteId: string,
): Promise<{ id: string; name: string } | null> {
  if (!UUID.test(athleteId)) return null;
  const { data, error } = await supabase
    .from("trainer_athletes")
    .select("athlete_id, athlete:profiles!trainer_athletes_athlete_id_fkey(display_name)")
    .eq("trainer_id", trainerId)
    .eq("athlete_id", athleteId)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw new Error(`Could not load the athlete: ${error.message}`);
  return data ? { id: data.athlete_id, name: data.athlete?.display_name || "Bez nazwy" } : null;
}

export type TrainerWorkoutExercise = {
  id: string;
  status: WorkoutExerciseStatus;
  name: string;
  /** The planned exercise when the athlete did a substitute. */
  plannedName: string | null;
  /** The rule that suggested this exercise's sets (from the logged sets); null without one. */
  ruleName: string | null;
  loadType: LoadType;
  guideline: string;
  note: string | null;
  sets: ReviewSetRow[];
};

export type TrainerWorkoutDetail = {
  athlete: { id: string; name: string };
  workout: Omit<TrainerWorkoutItem, "workingSets" | "hasNote"> & { notes: string | null };
  exercises: TrainerWorkoutExercise[];
};

/** One workout of an active athlete of the trainer, read-only; null when it is not theirs. */
export async function loadTrainerWorkout(
  supabase: Supabase,
  trainerId: string,
  athleteId: string,
  workoutId: string,
): Promise<TrainerWorkoutDetail | null> {
  if (!UUID.test(workoutId)) return null;
  const athlete = await loadActiveAthlete(supabase, trainerId, athleteId);
  if (!athlete) return null;

  const { data, error } = await supabase
    .from("workouts")
    .select(
      `id, started_at, finished_at, status, notes,
       plan_day:plan_days(label, plan_week:plan_weeks(week_no, plan:plans(name))),
       workout_exercises(id, position, status, note, prescription_snapshot,
         prescription:prescriptions(exercise:exercises(name)),
         exercise:exercises(name, load_type, equipment(name)),
         set_logs(id, set_no, kind, weight_kg, reps, duration_s, rir_actual, suggested_weight,
           suggested_reps, followed_suggestion, note, rule:progression_rules(name)))`,
    )
    .eq("id", workoutId)
    .eq("athlete_id", athleteId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the workout: ${error.message}`);
  if (!data) return null;

  return {
    athlete,
    workout: {
      id: data.id,
      startedAt: data.started_at,
      finishedAt: data.finished_at,
      status: data.status,
      weekNo: data.plan_day?.plan_week?.week_no ?? null,
      dayLabel: data.plan_day?.label ?? null,
      planName: data.plan_day?.plan_week?.plan?.name ?? null,
      notes: data.notes?.trim() || null,
    },
    exercises: [...data.workout_exercises]
      .sort((a, b) => a.position - b.position)
      .flatMap((we) => {
        if (!we.exercise) return [];
        const loadType = we.exercise.load_type;
        const plannedName = we.prescription?.exercise?.name ?? null;
        return [
          {
            id: we.id,
            status: we.status,
            name: we.exercise.name,
            plannedName:
              we.status === "substituted" && plannedName !== we.exercise.name ? plannedName : null,
            ruleName: we.set_logs.find((log) => log.rule)?.rule?.name ?? null,
            loadType,
            guideline: guidelineText({
              prescription: parseSnapshot(we.prescription_snapshot),
              exercise: { loadType, equipmentName: we.exercise.equipment?.name ?? null },
            }),
            note: we.note?.trim() || null,
            sets: reviewSetRows(
              we.set_logs.map((log) => ({
                id: log.id,
                setNo: log.set_no,
                kind: log.kind,
                weightKg: log.weight_kg,
                reps: log.reps,
                durationS: log.duration_s,
                rir: log.rir_actual,
                suggestedWeight: log.suggested_weight,
                suggestedReps: log.suggested_reps,
                followedSuggestion: log.followed_suggestion,
                note: log.note,
              })),
              loadType,
            ),
          },
        ];
      }),
  };
}
