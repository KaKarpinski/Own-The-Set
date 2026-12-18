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
  logs: LoggedSet[];
  /** Latest first, at most two. */
  history: HistorySession[];
};

export type WorkoutData = {
  id: string;
  athleteId: string;
  status: "in_progress" | "finished" | "abandoned";
  startedAt: string;
  finishedAt: string | null;
  weekNo: number | null;
  dayLabel: string | null;
  rule: RuleInput | null;
  exercises: WorkoutExerciseData[];
};
