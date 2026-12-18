/**
 * Inputs and outputs of the progression rules. Plain data, no Supabase or React types, so the
 * same code runs on the server, in the browser and offline (step 7).
 */

export type LoadType =
  "weight_total" | "weight_per_hand" | "bodyweight" | "bodyweight_plus" | "time";

/** One logged set. Weight is the total load, per hand for dumbbells, extra load for bodyweight_plus. */
export type SetLog = {
  kind: "warmup" | "working";
  weightKg: number | null;
  reps: number | null;
  durationS: number | null;
  /** Reps in reserve the athlete reported; null when not given. */
  rir: number | null;
};

/** The trainer's prescription for the exercise (columns of `prescriptions` plus the load type). */
export type PrescriptionInput = {
  loadType: LoadType;
  repMin: number | null;
  repMax: number | null;
  durationS: number | null;
  rirMin: number | null;
  rirMax: number | null;
  targetWeightKg: number | null;
};

/** Equipment limits; null when the exercise has no equipment. */
export type EquipmentInput = {
  weightStepKg: number | null;
  minKg: number | null;
  maxKg: number | null;
} | null;

export type SuggestionChange = "increase" | "decrease" | "keep";

export type Suggestion = {
  /** Suggested load in kg (extra load for bodyweight_plus); null for bodyweight and time. */
  weightKg: number | null;
  /** Suggested reps; null for time. */
  repTarget: number | null;
  /** Suggested duration for time exercises. */
  durationTargetS: number | null;
  change: SuggestionChange;
  /** Why, in Polish, shown to the athlete. */
  reason: string;
  /** `progression_rules.id` of the rule that made it (stored in `set_logs.rule_id`). */
  ruleId: string | null;
};

/** What a rule needs to suggest the next set of the current session. */
export type NextSetInput = {
  prescription: PrescriptionInput;
  /** Sets of this exercise logged in this session, in order. Warm-up sets are skipped. */
  doneThisSession: SetLog[];
  equipment: EquipmentInput;
};

/** What a rule needs to suggest the first set of a session. */
export type FirstSetInput = {
  prescription: PrescriptionInput;
  /** Sets of this exercise from the previous session, in order; empty when there is none. */
  previousSession: SetLog[];
  equipment: EquipmentInput;
};

/** A row of `progression_rules` as the engine needs it. */
export type RuleInput = {
  id: string | null;
  algorithm: string;
  params: unknown;
};
