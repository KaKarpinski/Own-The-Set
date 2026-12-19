import "server-only";
import {
  pickRule,
  ruleForExercise,
  type ExerciseRuleSetting,
  type RuleInput,
  type RuleRow,
} from "@/lib/progression";
import { loadPlanProgressions } from "@/lib/plans/queries";
import type { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { loadExerciseHistory } from "./history";
import type { DayPack, ExerciseInfo, PrescriptionSnapshot, WorkoutData } from "./types";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const UUID = /^[0-9a-f-]{36}$/i;

// ---------------------------------------------------------------------------
// Athlete home: the active plan and the state of its days
// ---------------------------------------------------------------------------

export type DayState =
  | { kind: "todo" }
  | { kind: "in_progress"; workoutId: string }
  | { kind: "done"; finishedAt: string };

export type HomeDay = {
  id: string;
  label: string;
  exerciseCount: number;
  state: DayState;
};

export type HomeWeek = { weekNo: number; days: HomeDay[] };

export type AthleteHome = {
  plan: { id: string; name: string; weeks: HomeWeek[] } | null;
  /** First day in plan order that is not done yet. */
  nextDayId: string | null;
  /** A workout left in progress, to continue. */
  inProgress: { workoutId: string; weekNo: number | null; dayLabel: string | null } | null;
};

export async function loadAthleteHome(supabase: Supabase, athleteId: string): Promise<AthleteHome> {
  const [{ data: plan, error }, { data: open }] = await Promise.all([
    supabase
      .from("plans")
      .select("id, name, plan_weeks(week_no, plan_days(id, label, position, prescriptions(count)))")
      .eq("athlete_id", athleteId)
      .eq("status", "active")
      .maybeSingle(),
    supabase
      .from("workouts")
      .select("id, plan_day:plan_days(label, plan_week:plan_weeks(week_no))")
      .eq("athlete_id", athleteId)
      .eq("status", "in_progress")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (error) throw new Error(`Could not load the active plan: ${error.message}`);

  const inProgress = open
    ? {
        workoutId: open.id,
        weekNo: open.plan_day?.plan_week?.week_no ?? null,
        dayLabel: open.plan_day?.label ?? null,
      }
    : null;
  if (!plan) return { plan: null, nextDayId: null, inProgress };

  const dayIds = plan.plan_weeks.flatMap((week) => week.plan_days.map((day) => day.id));
  const { data: workouts, error: workoutsError } = await supabase
    .from("workouts")
    .select("id, plan_day_id, status, started_at, finished_at")
    .eq("athlete_id", athleteId)
    .in("plan_day_id", dayIds.length > 0 ? dayIds : ["00000000-0000-0000-0000-000000000000"])
    .in("status", ["in_progress", "finished"]);
  if (workoutsError) throw new Error(`Could not load workouts: ${workoutsError.message}`);

  const stateOf = (dayId: string): DayState => {
    const forDay = workouts.filter((w) => w.plan_day_id === dayId);
    const finished = forDay
      .filter((w) => w.status === "finished")
      .sort((a, b) => b.started_at.localeCompare(a.started_at))[0];
    if (finished) return { kind: "done", finishedAt: finished.finished_at ?? finished.started_at };
    const open = forDay.find((w) => w.status === "in_progress");
    return open ? { kind: "in_progress", workoutId: open.id } : { kind: "todo" };
  };

  const weeks = [...plan.plan_weeks]
    .sort((a, b) => a.week_no - b.week_no)
    .map((week) => ({
      weekNo: week.week_no,
      days: [...week.plan_days]
        .sort((a, b) => a.position - b.position)
        .map((day) => ({
          id: day.id,
          label: day.label,
          exerciseCount: day.prescriptions[0]?.count ?? 0,
          state: stateOf(day.id),
        })),
    }));
  const nextDayId =
    weeks.flatMap((week) => week.days).find((day) => day.state.kind !== "done")?.id ?? null;

  return { plan: { id: plan.id, name: plan.name, weeks }, nextDayId, inProgress };
}

// ---------------------------------------------------------------------------
// One workout with everything the screen needs
// ---------------------------------------------------------------------------

type ExerciseRow = {
  id: string;
  name: string;
  load_type: ExerciseInfo["loadType"];
  default_cues: string | null;
  video_url: string | null;
  equipment: {
    name: string;
    weight_step_kg: number | null;
    min_kg: number | null;
    max_kg: number | null;
  } | null;
  trainer_exercise_overrides: {
    trainer_id: string;
    default_cues: string | null;
    video_url: string | null;
  }[];
};

const EXERCISE_COLUMNS =
  "id, name, load_type, default_cues, video_url, equipment(name, weight_step_kg, min_kg, max_kg), trainer_exercise_overrides(trainer_id, default_cues, video_url)";

/** The exercise as the athlete sees it: their trainer's cues and video win over the library's. */
function toExerciseInfo(row: ExerciseRow, trainerId: string | null): ExerciseInfo {
  const override = row.trainer_exercise_overrides.find((o) => o.trainer_id === trainerId);
  return {
    id: row.id,
    name: row.name,
    loadType: row.load_type,
    equipmentName: row.equipment?.name ?? null,
    equipment: row.equipment
      ? {
          weightStepKg: row.equipment.weight_step_kg,
          minKg: row.equipment.min_kg,
          maxKg: row.equipment.max_kg,
        }
      : null,
    cues: override?.default_cues ?? row.default_cues,
    videoUrl: override?.video_url ?? row.video_url,
  };
}

function numberOrNull(value: Json | undefined): number | null {
  return typeof value === "number" ? value : null;
}

function textOrNull(value: Json | undefined): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

/** Reads `workout_exercises.prescription_snapshot` (the prescription's columns). */
export function parseSnapshot(snapshot: Json): PrescriptionSnapshot {
  const s =
    snapshot && typeof snapshot === "object" && !Array.isArray(snapshot)
      ? (snapshot as Record<string, Json | undefined>)
      : {};
  return {
    sets: numberOrNull(s.sets) ?? 3,
    repMin: numberOrNull(s.rep_min),
    repMax: numberOrNull(s.rep_max),
    durationS: numberOrNull(s.duration_s),
    rirMin: numberOrNull(s.rir_min),
    rirMax: numberOrNull(s.rir_max),
    restS: numberOrNull(s.rest_s),
    tempo: textOrNull(s.tempo),
    targetWeightKg: numberOrNull(s.target_weight_kg),
    supersetGroup: textOrNull(s.superset_group),
    notes: textOrNull(s.notes),
  };
}

export type WorkoutPageData = {
  workout: WorkoutData;
  /** Exercises the athlete may pick as a substitute. */
  library: ExerciseInfo[];
};

/** The athlete's workout; null when it is not theirs. */
export async function loadWorkout(
  supabase: Supabase,
  athleteId: string,
  workoutId: string,
): Promise<WorkoutPageData | null> {
  if (!UUID.test(workoutId)) return null;
  const { data, error } = await supabase
    .from("workouts")
    .select(
      `id, athlete_id, plan_day_id, status, started_at, finished_at,
       plan_day:plan_days(label, plan_week:plan_weeks(week_no, plan:plans(id, trainer_id))),
       workout_exercises(id, position, status, note, prescription_snapshot,
         prescription:prescriptions(exercise:exercises(id, name)),
         exercise:exercises(${EXERCISE_COLUMNS}),
         set_logs(id, set_no, kind, weight_kg, reps, duration_s, rir_actual, suggested_weight,
           suggested_reps, followed_suggestion, rule_id))`,
    )
    .eq("id", workoutId)
    .eq("athlete_id", athleteId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the workout: ${error.message}`);
  if (!data) return null;

  const trainerId = data.plan_day?.plan_week?.plan?.trainer_id ?? null;
  const planId = data.plan_day?.plan_week?.plan?.id ?? null;
  const exerciseIds = [
    ...new Set(data.workout_exercises.flatMap((we) => (we.exercise ? [we.exercise.id] : []))),
  ];

  const [{ rule, ruleFor, library }, history] = await Promise.all([
    loadRules(supabase, trainerId, planId),
    loadExerciseHistory(supabase, athleteId, exerciseIds, workoutId),
  ]);

  return {
    workout: {
      id: data.id,
      athleteId: data.athlete_id,
      planDayId: data.plan_day_id,
      status: data.status,
      startedAt: data.started_at,
      finishedAt: data.finished_at,
      weekNo: data.plan_day?.plan_week?.week_no ?? null,
      dayLabel: data.plan_day?.label ?? null,
      rule,
      exercises: data.workout_exercises.flatMap((we) => {
        if (!we.exercise) return [];
        const exercise = toExerciseInfo(we.exercise, trainerId);
        const plannedName = we.prescription?.exercise?.name ?? null;
        // A substitute keeps the planned exercise's rule; without the prescription (deleted from
        // the plan) only an exercise that was not substituted is still the planned one.
        const plannedId =
          we.prescription?.exercise?.id ?? (we.status === "substituted" ? null : exercise.id);
        return [
          {
            id: we.id,
            position: we.position,
            status: we.status,
            note: we.note,
            prescription: parseSnapshot(we.prescription_snapshot),
            exercise,
            plannedName:
              we.status === "substituted" && plannedName !== exercise.name ? plannedName : null,
            rule: ruleFor(plannedId),
            logs: we.set_logs.map((log) => ({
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
              ruleId: log.rule_id,
            })),
            history: history.get(exercise.id) ?? [],
          },
        ];
      }),
    },
    library,
  };
}

/**
 * The trainer's default rule (or the system one), the rule of each planned exercise
 * (`ruleFor(plannedExerciseId)`, from the plan's per-exercise settings) and the substitute library.
 */
const noSettings: Record<string, ExerciseRuleSetting> = {};

async function loadRules(supabase: Supabase, trainerId: string | null, planId: string | null) {
  const [{ data: rows }, { data: library }, settings] = await Promise.all([
    supabase.from("progression_rules").select("id, trainer_id, algorithm, params, is_default"),
    supabase.from("exercises").select(EXERCISE_COLUMNS).is("archived_at", null).order("name"),
    planId ? loadPlanProgressions(supabase, planId) : Promise.resolve(noSettings),
  ]);
  const rules: RuleRow[] = (rows ?? []).map((r) => ({
    id: r.id,
    trainerId: r.trainer_id,
    algorithm: r.algorithm,
    params: r.params,
    isDefault: r.is_default,
  }));
  const rule = pickRule(rules, trainerId);
  const ruleFor = (plannedExerciseId: string | null): RuleInput | null =>
    ruleForExercise(
      rules,
      trainerId,
      plannedExerciseId ? (settings[plannedExerciseId] ?? null) : null,
    );
  return {
    rule: rule ? { id: rule.id, algorithm: rule.algorithm, params: rule.params } : null,
    ruleFor,
    library: (library ?? []).map((row) => toExerciseInfo(row, trainerId)),
  };
}

// ---------------------------------------------------------------------------
// A plan day packed for the phone (offline start)
// ---------------------------------------------------------------------------

/** The prescription columns start_workout copies into the snapshot. */
const SNAPSHOT_COLUMNS =
  "sets, rep_min, rep_max, duration_s, rir_min, rir_max, rest_s, tempo, target_weight_kg, superset_group, notes";

/** No workout yet: the history may include every finished one. */
const NO_WORKOUT = "00000000-0000-0000-0000-000000000000";

/** A day of the athlete's active plan, packed to start it offline; null when it is not theirs. */
export async function loadDayPack(
  supabase: Supabase,
  athleteId: string,
  planDayId: string,
): Promise<DayPack | null> {
  if (!UUID.test(planDayId)) return null;
  const { data, error } = await supabase
    .from("plan_days")
    .select(
      `id, label,
       plan_week:plan_weeks!inner(week_no, plan:plans!inner(id, trainer_id, athlete_id, status)),
       prescriptions(id, position, ${SNAPSHOT_COLUMNS}, exercise:exercises(${EXERCISE_COLUMNS}))`,
    )
    .eq("id", planDayId)
    .eq("plan_week.plan.athlete_id", athleteId)
    .eq("plan_week.plan.status", "active")
    .maybeSingle();
  if (error) throw new Error(`Could not load the plan day: ${error.message}`);
  if (!data) return null;

  const trainerId = data.plan_week.plan.trainer_id;
  const prescriptions = [...data.prescriptions].sort((a, b) => a.position - b.position);
  const exerciseIds = [
    ...new Set(prescriptions.flatMap((p) => (p.exercise ? [p.exercise.id] : []))),
  ];
  const [{ rule, ruleFor, library }, history] = await Promise.all([
    loadRules(supabase, trainerId, data.plan_week.plan.id),
    loadExerciseHistory(supabase, athleteId, exerciseIds, NO_WORKOUT),
  ]);

  return {
    planDayId: data.id,
    athleteId,
    weekNo: data.plan_week.week_no,
    dayLabel: data.label,
    rule,
    exercises: prescriptions.flatMap(({ id, position, exercise: row, ...snapshot }) => {
      if (!row) return [];
      const exercise = toExerciseInfo(row, trainerId);
      return [
        {
          prescriptionId: id,
          position,
          prescription: parseSnapshot(snapshot),
          exercise,
          rule: ruleFor(exercise.id),
          history: history.get(exercise.id) ?? [],
        },
      ];
    }),
    library,
    packedAt: new Date().toISOString(),
  };
}
