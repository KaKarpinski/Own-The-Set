/**
 * Data of one workout as the workout screen needs it. Plain serializable values: the server page
 * loads them, the client screen keeps them in state (and step 7 will keep them in Dexie).
 */
import type { EquipmentInput, LoadType, RuleInput } from "@/lib/progression/types";

export type SetKind = "warmup" | "working";
export type WorkoutExerciseStatus = "done" | "skipped" | "substituted";

/** The prescription as copied into `workout_exercises.prescription_snapshot` at the start. */
export type PrescriptionSnapshot = {
  sets: number;
  repMin: number | null;
  repMax: number | null;
  durationS: number | null;
  rirMin: number | null;
  rirMax: number | null;
  restS: number | null;
  tempo: string | null;
  targetWeightKg: number | null;
  supersetGroup: string | null;
  notes: string | null;
};

export type ExerciseInfo = {
  id: string;
  name: string;
  loadType: LoadType;
  equipmentName: string | null;
  equipment: EquipmentInput;
  /** The trainer's cues for this exercise, or the library's when the trainer has none. */
  cues: string | null;
  videoUrl: string | null;
};

/** A logged set (`set_logs` row). */
export type LoggedSet = {
  id: string;
  setNo: number;
  kind: SetKind;
  weightKg: number | null;
  reps: number | null;
  durationS: number | null;
  rir: number | null;
  suggestedWeight: number | null;
  suggestedReps: number | null;
  followedSuggestion: boolean | null;
  ruleId: string | null;
};

/** One earlier workout with this exercise, for the first-set suggestion and the history sheet. */
export type HistorySession = {
  workoutId: string;
  startedAt: string;
  sets: Pick<LoggedSet, "kind" | "weightKg" | "reps" | "durationS" | "rir">[];
};

export type WorkoutExerciseData = {
  /** `workout_exercises.id` */
  id: string;
  position: number;
  status: WorkoutExerciseStatus;
  note: string | null;
  prescription: PrescriptionSnapshot;
  /** The exercise actually done (the substitute when substituted). */
  exercise: ExerciseInfo;
  /** The planned exercise's name when it was substituted. */
  plannedName: string | null;
  /**
   * The progression rule of this exercise in the plan (the planned exercise's, also for a
   * substitute). Missing in workouts and packs stored before step 11.3: the workout's rule.
   */
  rule?: RuleInput | null;
  logs: LoggedSet[];
  /** Latest first, at most two. */
  history: HistorySession[];
};

export type WorkoutData = {
  id: string;
  athleteId: string;
  /** The plan day it was started from; null when that day was deleted. */
  planDayId: string | null;
  status: "in_progress" | "finished" | "abandoned";
  startedAt: string;
  finishedAt: string | null;
  weekNo: number | null;
  dayLabel: string | null;
  /** The trainer's default rule; each exercise may have its own (WorkoutExerciseData.rule). */
  rule: RuleInput | null;
  exercises: WorkoutExerciseData[];
};

/**
 * Everything needed to start a plan day on the phone without the network: what start_workout
 * copies into the workout (the prescriptions) plus what the screen loads with it (exercises,
 * rule, history, substitute library). The athlete home keeps the next day's pack in IndexedDB.
 */
export type DayPack = {
  planDayId: string;
  athleteId: string;
  weekNo: number;
  dayLabel: string;
  rule: RuleInput | null;
  exercises: {
    prescriptionId: string;
    position: number;
    prescription: PrescriptionSnapshot;
    exercise: ExerciseInfo;
    /** See WorkoutExerciseData.rule. */
    rule?: RuleInput | null;
    /** Latest first, at most two. */
    history: HistorySession[];
  }[];
  library: ExerciseInfo[];
  packedAt: string;
};
