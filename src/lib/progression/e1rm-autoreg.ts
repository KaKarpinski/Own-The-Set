/**
 * Rule "e1rm-autoreg" (the system example rule).
 *
 * Next set, from the last working set of this session:
 * - reps below the range or RIR below the target → lower weight: e1RM of that set, then the
 *   weight for (reps clamped to the range + target RIR), minus the fatigue correction;
 * - reps at the top of the range with RIR at or above the target → add weight (at least one step);
 * - otherwise → keep the weight.
 * The change is capped at `maxChangePct` per set but is always at least one equipment step.
 * Bodyweight exercises get a rep target, timed ones a time target, bodyweight_plus counts only
 * the extra load. A set without RIR is read as on target.
 *
 * First set: the last working set of the previous session, one step heavier when every working
 * set reached the top of the range at or above the target RIR; then the trainer's starting
 * weight; then nothing (empty start).
 *
 * Params (`progression_rules.params`, all optional, `{}` uses the defaults):
 * - `defaultRirTarget` (2): target RIR when the prescription has none;
 * - `fatiguePct` (1): % taken off a lowered weight for fatigue between sets;
 * - `maxChangePct` (10): largest change per set, in % of the last weight;
 * - `defaultStepKg` (2.5): weight step when the exercise has no equipment.
 */
import { z } from "zod";
import { DEFAULT_RIR_TARGET, DEFAULT_STEP_KG, firstSetFromPrescription } from "./common";
import { kg, range, setSummary } from "./format";
import {
  e1rm,
  lastWorkingSet,
  repRange,
  rirTarget,
  roundDownToEquipment,
  roundKg,
  stepOf,
  weightForReps,
  workingSets,
} from "./math";
import type {
  EquipmentInput,
  FirstSetInput,
  NextSetInput,
  PrescriptionInput,
  SetLog,
  Suggestion,
} from "./types";

export const E1RM_AUTOREG = "e1rm-autoreg";

export const e1rmParamsSchema = z.object({
  defaultRirTarget: z.number().int().min(0).max(5).default(DEFAULT_RIR_TARGET),
  fatiguePct: z.number().min(0).max(10).default(1),
  maxChangePct: z.number().min(1).max(50).default(10),
  defaultStepKg: z.number().positive().max(10).default(DEFAULT_STEP_KG),
});

export type E1rmParams = z.infer<typeof e1rmParamsSchema>;

/** Reads the params from the database; null when they are invalid (the rule then stays silent). */
export function parseE1rmParams(params: unknown): E1rmParams | null {
  const result = e1rmParamsSchema.safeParse(params ?? {});
  return result.success ? result.data : null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Reps the athlete should manage at `weightKg` with the target RIR, within the range. */
function repsAt(e1rmKg: number, weightKg: number, rir: number, reps: { min: number; max: number }) {
  if (e1rmKg <= 0 || weightKg <= 0) return reps.min;
  return clamp(Math.floor(30 * (e1rmKg / weightKg - 1) - rir + 1e-9), reps.min, reps.max);
}

function timeSuggestion(
  prescription: PrescriptionInput,
  last: SetLog,
  ruleId: string | null,
): Suggestion | null {
  const target = prescription.durationS ?? last.durationS;
  if (target === null) return null;
  return {
    weightKg: null,
    repTarget: null,
    durationTargetS: target,
    change: "keep",
    reason:
      last.durationS !== null && last.durationS !== target
        ? `Ostatnio ${last.durationS} s, cel ${target} s`
        : `Cel: ${target} s`,
    ruleId,
  };
}

function bodyweightNextSet(
  prescription: PrescriptionInput,
  last: SetLog,
  params: E1rmParams,
  ruleId: string | null,
): Suggestion | null {
  const reps = repRange(prescription);
  if (!reps || last.reps === null) return null;
  const target = rirTarget(prescription, params.defaultRirTarget);
  const rir = last.rir ?? target;
  const done = setSummary(last.reps, last.rir);
  const rangeText = range(reps.min, reps.max);

  if (last.reps < reps.min || rir < target) {
    const repTarget = clamp(last.reps + rir - target, 1, reps.max);
    const why =
      last.reps < reps.min ? `poniżej zakresu ${rangeText}` : `RIR poniżej celu ${target}`;
    return {
      weightKg: null,
      repTarget,
      durationTargetS: null,
      change: repTarget < last.reps ? "decrease" : "keep",
      reason: `${done}, ${why}: celuj w ${repTarget} powt.`,
      ruleId,
    };
  }
  if (last.reps >= reps.max) {
    return {
      weightKg: null,
      repTarget: reps.max,
      durationTargetS: null,
      change: "keep",
      reason: `${done}, górna granica zakresu ${rangeText}: utrzymaj ${reps.max} powt.`,
      ruleId,
    };
  }
  return {
    weightKg: null,
    repTarget: last.reps,
    durationTargetS: null,
    change: "keep",
    reason: `${done}, w zakresie ${rangeText}: powtórz ${last.reps} powt.`,
    ruleId,
  };
}

function weightedNextSet(
  prescription: PrescriptionInput,
  last: SetLog,
  equipment: EquipmentInput,
  params: E1rmParams,
  ruleId: string | null,
): Suggestion | null {
  const weight = last.weightKg ?? (prescription.loadType === "bodyweight_plus" ? 0 : null);
  if (weight === null || last.reps === null) return null;
  const reps = repRange(prescription);
  const done = setSummary(last.reps, last.rir);
  if (!reps) {
    return {
      weightKg: weight,
      repTarget: last.reps,
      durationTargetS: null,
      change: "keep",
      reason: `${done}, bez zakresu w planie: zostań przy ${kg(weight)}`,
      ruleId,
    };
  }

  const target = rirTarget(prescription, params.defaultRirTarget);
  const rir = last.rir ?? target;
  const step = stepOf(equipment, params.defaultStepKg);
  const estimated = e1rm(weight, last.reps, rir);
  const rangeText = range(reps.min, reps.max);
  const round = (value: number) => roundDownToEquipment(value, equipment, params.defaultStepKg);

  if (last.reps < reps.min || rir < target) {
    const goalReps = clamp(last.reps, reps.min, reps.max);
    const fromE1rm = weightForReps(estimated, goalReps, target) * (1 - params.fatiguePct / 100);
    const capped = Math.max(fromE1rm, weight * (1 - params.maxChangePct / 100));
    let next = round(capped);
    if (next >= weight) next = round(weight - step);
    const why =
      last.reps < reps.min ? `poniżej zakresu ${rangeText}` : `RIR poniżej celu ${target}`;
    if (next >= weight) {
      return {
        weightKg: weight,
        repTarget: goalReps,
        durationTargetS: null,
        change: "keep",
        reason: `${done}, ${why}: zostań przy ${kg(weight)} (najmniejszy możliwy ciężar)`,
        ruleId,
      };
    }
    return {
      weightKg: next,
      repTarget: repsAt(estimated, next, target, reps),
      durationTargetS: null,
      change: "decrease",
      reason: `${done}, ${why}: zmniejsz do ${kg(next)}`,
      ruleId,
    };
  }

  if (last.reps >= reps.max) {
    const fromE1rm = weightForReps(estimated, reps.max, target);
    const capped = Math.min(
      Math.max(fromE1rm, weight + step),
      Math.max(weight * (1 + params.maxChangePct / 100), weight + step),
    );
    const next = round(capped);
    if (next <= weight) {
      return {
        weightKg: weight,
        repTarget: reps.max,
        durationTargetS: null,
        change: "keep",
        reason: `${done}, górna granica zakresu ${rangeText}: zostań przy ${kg(weight)} (największy możliwy ciężar)`,
        ruleId,
      };
    }
    return {
      weightKg: next,
      repTarget: repsAt(estimated, next, target, reps),
      durationTargetS: null,
      change: "increase",
      reason: `${done}, górna granica zakresu ${rangeText}: zwiększ do ${kg(next)}`,
      ruleId,
    };
  }

  return {
    weightKg: weight,
    repTarget: last.reps,
    durationTargetS: null,
    change: "keep",
    reason: `${done}, w zakresie ${rangeText}: zostań przy ${kg(weight)}`,
    ruleId,
  };
}

export function e1rmSuggestNextSet(
  input: NextSetInput,
  rawParams: unknown,
  ruleId: string | null,
): Suggestion | null {
  const params = parseE1rmParams(rawParams);
  if (!params) return null;
  const last = lastWorkingSet(input.doneThisSession);
  if (!last) return null;
  const { prescription, equipment } = input;
  if (prescription.loadType === "time") return timeSuggestion(prescription, last, ruleId);
  if (prescription.loadType === "bodyweight") {
    return bodyweightNextSet(prescription, last, params, ruleId);
  }
  return weightedNextSet(prescription, last, equipment, params, ruleId);
}

/** Every working set reached the top of the range at or above the target RIR. */
export function allSetsAtTop(sets: SetLog[], prescription: PrescriptionInput, defaultRir: number) {
  const reps = repRange(prescription);
  const target = rirTarget(prescription, defaultRir);
  const working = workingSets(sets);
  return (
    reps !== null &&
    working.length > 0 &&
    working.every(
      (set) => set.reps !== null && set.reps >= reps.max && (set.rir ?? target) >= target,
    )
  );
}

export function e1rmSuggestFirstSet(
  input: FirstSetInput,
  rawParams: unknown,
  ruleId: string | null,
): Suggestion | null {
  const params = parseE1rmParams(rawParams);
  if (!params) return null;
  const { prescription, equipment, previousSession } = input;
  const last = lastWorkingSet(previousSession);
  const reps = repRange(prescription);
  const atTop = allSetsAtTop(previousSession, prescription, params.defaultRirTarget);

  if (last && prescription.loadType === "time") {
    const suggestion = timeSuggestion(prescription, last, ruleId);
    if (suggestion) return suggestion;
  }

  if (last && prescription.loadType === "bodyweight" && last.reps !== null && reps) {
    const repTarget = atTop ? reps.max : clamp(last.reps, 1, reps.max);
    return {
      weightKg: null,
      repTarget,
      durationTargetS: null,
      change: "keep",
      reason: atTop
        ? `Poprzedni trening: wszystkie serie na górnej granicy zakresu ${range(reps.min, reps.max)}: utrzymaj ${repTarget} powt.`
        : `Poprzedni trening: ostatnia seria ${last.reps} powt.: celuj w ${repTarget} powt.`,
      ruleId,
    };
  }

  const lastWeight =
    last?.weightKg ?? (last && prescription.loadType === "bodyweight_plus" ? 0 : null);
  if (
    last &&
    lastWeight !== null &&
    prescription.loadType !== "time" &&
    prescription.loadType !== "bodyweight"
  ) {
    if (atTop && reps) {
      const next = roundDownToEquipment(
        lastWeight + stepOf(equipment, params.defaultStepKg),
        equipment,
        params.defaultStepKg,
      );
      if (next > lastWeight) {
        return {
          weightKg: next,
          repTarget: reps.min,
          durationTargetS: null,
          change: "increase",
          reason: `Poprzedni trening: wszystkie serie robocze na górnej granicy zakresu ${range(reps.min, reps.max)}: zwiększ do ${kg(next)}`,
          ruleId,
        };
      }
    }
    const repTarget =
      reps && last.reps !== null ? clamp(last.reps, reps.min, reps.max) : (last.reps ?? null);
    return {
      weightKg: roundKg(lastWeight),
      repTarget,
      durationTargetS: null,
      change: "keep",
      reason:
        last.reps !== null
          ? `Poprzedni trening: ostatnia seria ${kg(lastWeight)} × ${last.reps}: zacznij od ${kg(lastWeight)}`
          : `Poprzedni trening: zacznij od ${kg(lastWeight)}`,
      ruleId,
    };
  }

  return firstSetFromPrescription(prescription, ruleId);
}
