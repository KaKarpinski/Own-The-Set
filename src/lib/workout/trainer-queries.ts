import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { summarizeWorkout, type WorkoutStatus } from "./review";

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
  if (!UUID.test(athleteId)) return null;

  const { data: link, error: linkError } = await supabase
    .from("trainer_athletes")
    .select("athlete_id, athlete:profiles!trainer_athletes_athlete_id_fkey(display_name)")
    .eq("trainer_id", trainerId)
    .eq("athlete_id", athleteId)
    .eq("status", "active")
    .maybeSingle();
  if (linkError) throw new Error(`Could not load the athlete: ${linkError.message}`);
  if (!link) return null;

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
    athlete: { id: link.athlete_id, name: link.athlete?.display_name || "Bez nazwy" },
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
