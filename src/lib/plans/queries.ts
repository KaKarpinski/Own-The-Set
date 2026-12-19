import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { LoadType } from "@/lib/exercises/library";
import type { PrescriptionValues } from "./day";
import { progressionFromRow, type ExerciseProgression } from "./progression";
import type { PlanStatus, PrescriptionSummaryInput } from "./format";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type AthleteOption = { id: string; name: string };

export type PlanListItem = {
  id: string;
  name: string;
  status: PlanStatus;
  startsOn: string | null;
  athleteName: string;
  weekCount: number;
};

export type PlanPrescription = PrescriptionSummaryInput & {
  id: string;
  position: number;
  supersetGroup: string | null;
  exerciseId: string | null;
  exerciseName: string;
};

export type PlanDay = {
  id: string;
  label: string;
  position: number;
  prescriptions: PlanPrescription[];
};
export type PlanWeek = { id: string; weekNo: number; days: PlanDay[] };

export type PlanDetail = {
  id: string;
  name: string;
  status: PlanStatus;
  startsOn: string | null;
  athleteId: string;
  athleteName: string;
  weeks: PlanWeek[];
};

const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position;

/** Active athletes of the trainer, for the plan's athlete picker. */
export async function loadActiveAthletes(
  supabase: Supabase,
  trainerId: string,
): Promise<AthleteOption[]> {
  const { data, error } = await supabase
    .from("trainer_athletes")
    .select("athlete_id, athlete:profiles!trainer_athletes_athlete_id_fkey(display_name)")
    .eq("trainer_id", trainerId)
    .eq("status", "active");
  if (error) throw new Error(`Could not load athletes: ${error.message}`);
  return data
    .map((row) => ({ id: row.athlete_id, name: row.athlete?.display_name || "Bez nazwy" }))
    .sort((a, b) => a.name.localeCompare(b.name, "pl"));
}

export async function loadPlans(supabase: Supabase, trainerId: string): Promise<PlanListItem[]> {
  const { data, error } = await supabase
    .from("plans")
    .select(
      "id, name, status, starts_on, athlete:profiles!plans_athlete_id_fkey(display_name), plan_weeks(count)",
    )
    .eq("trainer_id", trainerId)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(`Could not load plans: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    status: row.status,
    startsOn: row.starts_on,
    athleteName: row.athlete?.display_name || "Bez nazwy",
    weekCount: row.plan_weeks[0]?.count ?? 0,
  }));
}

/** A plan of the trainer with all weeks, days and prescriptions (sorted); null if not theirs. */
export async function loadPlan(
  supabase: Supabase,
  trainerId: string,
  planId: string,
): Promise<PlanDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(planId)) return null;
  const { data, error } = await supabase
    .from("plans")
    .select(
      `id, name, status, starts_on, athlete_id,
       athlete:profiles!plans_athlete_id_fkey(display_name),
       plan_weeks(id, week_no, plan_days(id, label, position, prescriptions(
         id, position, superset_group, sets, rep_min, rep_max, duration_s, rir_min, rir_max,
         rest_s, tempo, target_weight_kg, exercise:exercises(id, name))))`,
    )
    .eq("id", planId)
    .eq("trainer_id", trainerId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the plan: ${error.message}`);
  if (!data) return null;

  return {
    id: data.id,
    name: data.name,
    status: data.status,
    startsOn: data.starts_on,
    athleteId: data.athlete_id,
    athleteName: data.athlete?.display_name || "Bez nazwy",
    weeks: data.plan_weeks
      .map((week) => ({
        id: week.id,
        weekNo: week.week_no,
        days: week.plan_days
          .map((day) => ({
            id: day.id,
            label: day.label,
            position: day.position,
            prescriptions: day.prescriptions
              .map((p) => ({
                id: p.id,
                position: p.position,
                supersetGroup: p.superset_group,
                exerciseId: p.exercise?.id ?? null,
                exerciseName: p.exercise?.name ?? "Ćwiczenie",
                sets: p.sets,
                rep_min: p.rep_min,
                rep_max: p.rep_max,
                duration_s: p.duration_s,
                rir_min: p.rir_min,
                rir_max: p.rir_max,
                rest_s: p.rest_s,
                tempo: p.tempo,
                target_weight_kg: p.target_weight_kg,
              }))
              .sort(byPosition),
          }))
          .sort(byPosition),
      }))
      .sort((a, b) => a.weekNo - b.weekNo),
  };
}

export type ActivePlanName = { id: string; name: string; athleteId: string };

/** The trainer's active plans: an athlete has at most one. */
export async function loadActivePlanNames(
  supabase: Supabase,
  trainerId: string,
): Promise<ActivePlanName[]> {
  const { data, error } = await supabase
    .from("plans")
    .select("id, name, athlete_id")
    .eq("trainer_id", trainerId)
    .eq("status", "active");
  if (error) throw error;
  return data.map((p) => ({ id: p.id, name: p.name, athleteId: p.athlete_id }));
}

/** One exercise of the day in the editor; `key` stays stable while the trainer reorders. */
export type DayEditorItem = {
  key: string;
  id: string | null;
  exerciseId: string;
  name: string;
  subtitle: string;
  loadType: LoadType;
  supersetGroup: string | null;
  values: PrescriptionValues;
};

export type PlanDayDetail = {
  id: string;
  label: string;
  weekNo: number;
  planId: string;
  planName: string;
  items: DayEditorItem[];
};

/** A day of the trainer's plan with its prescriptions in order; null if not theirs. */
export async function loadPlanDay(
  supabase: Supabase,
  trainerId: string,
  planId: string,
  dayId: string,
): Promise<PlanDayDetail | null> {
  const uuid = /^[0-9a-f-]{36}$/i;
  if (!uuid.test(planId) || !uuid.test(dayId)) return null;
  const { data, error } = await supabase
    .from("plan_days")
    .select(
      `id, label,
       week:plan_weeks!inner(week_no, plan:plans!inner(id, name, trainer_id)),
       prescriptions(id, position, superset_group, sets, rep_min, rep_max, duration_s, rir_min,
         rir_max, rest_s, tempo, target_weight_kg, notes,
         exercise:exercises(id, name, load_type, is_unilateral, equipment(name)))`,
    )
    .eq("id", dayId)
    .eq("week.plan.id", planId)
    .eq("week.plan.trainer_id", trainerId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the plan day: ${error.message}`);
  if (!data || !data.week?.plan) return null;

  return {
    id: data.id,
    label: data.label,
    weekNo: data.week.week_no,
    planId: data.week.plan.id,
    planName: data.week.plan.name,
    items: [...data.prescriptions]
      .sort(byPosition)
      .filter((p) => p.exercise !== null)
      .map((p) => {
        const exercise = p.exercise!;
        const subtitle = [exercise.equipment?.name ?? "bez sprzętu"];
        if (exercise.is_unilateral) subtitle.push("jednostronne");
        return {
          key: p.id,
          id: p.id,
          exerciseId: exercise.id,
          name: exercise.name,
          subtitle: subtitle.join(" · "),
          loadType: exercise.load_type,
          supersetGroup: p.superset_group,
          values: {
            sets: p.sets,
            rep_min: p.rep_min,
            rep_max: p.rep_max,
            duration_s: p.duration_s,
            rir_min: p.rir_min,
            rir_max: p.rir_max,
            rest_s: p.rest_s,
            tempo: p.tempo,
            target_weight_kg: p.target_weight_kg,
            notes: p.notes,
          },
        };
      }),
  };
}

/** The plan's progression settings by exercise id (exercises without one are missing). */
export async function loadPlanProgressions(
  supabase: Supabase,
  planId: string,
): Promise<Record<string, ExerciseProgression>> {
  const { data, error } = await supabase
    .from("plan_exercise_progressions")
    .select("exercise_id, rule_id, params")
    .eq("plan_id", planId);
  if (error) throw new Error(`Could not load the plan's progressions: ${error.message}`);
  return Object.fromEntries(
    data.map((row) => [row.exercise_id, progressionFromRow(row.rule_id, row.params)]),
  );
}

export type PlanProgressionRow = ExerciseProgression & { exerciseId: string; exerciseName: string };

/** The plan's per-exercise progression settings with exercise names, by name. */
export async function loadPlanProgressionList(
  supabase: Supabase,
  planId: string,
): Promise<PlanProgressionRow[]> {
  const { data, error } = await supabase
    .from("plan_exercise_progressions")
    .select("exercise_id, rule_id, params, exercise:exercises(name)")
    .eq("plan_id", planId);
  if (error) throw new Error(`Could not load the plan's progressions: ${error.message}`);
  return data
    .map((row) => ({
      exerciseId: row.exercise_id,
      exerciseName: row.exercise?.name ?? "Ćwiczenie",
      ...progressionFromRow(row.rule_id, row.params),
    }))
    .sort((a, b) => a.exerciseName.localeCompare(b.exerciseName, "pl"));
}
