import { kg, range } from "./format";
import { repRange } from "./math";
import type { PrescriptionInput, Suggestion } from "./types";

/** RIR target when the prescription has none and the rule does not set one. */
export const DEFAULT_RIR_TARGET = 2;

/** Weight step when the exercise has no equipment (or the equipment has no step). */
export const DEFAULT_STEP_KG = 2.5;

export function isWeighted(prescription: PrescriptionInput): boolean {
  return prescription.loadType !== "bodyweight" && prescription.loadType !== "time";
}

/**
 * First set without a usable previous session: the trainer's starting weight, then the
 * prescribed reps or time for bodyweight and timed exercises, then no suggestion (empty start).
 */
export function firstSetFromPrescription(
  prescription: PrescriptionInput,
  ruleId: string | null,
): Suggestion | null {
  const reps = repRange(prescription);
  if (prescription.loadType === "time") {
    if (prescription.durationS === null) return null;
    return {
      weightKg: null,
      repTarget: null,
      durationTargetS: prescription.durationS,
      change: "keep",
      reason: `Cel z planu: ${prescription.durationS} s`,
      ruleId,
    };
  }
  if (prescription.loadType === "bodyweight") {
    if (!reps) return null;
    return {
      weightKg: null,
      repTarget: reps.min,
      durationTargetS: null,
      change: "keep",
      reason: `Cel z planu: ${range(reps.min, reps.max)} powt.`,
      ruleId,
    };
  }
  if (prescription.targetWeightKg === null) return null;
  return {
    weightKg: prescription.targetWeightKg,
    repTarget: reps?.min ?? null,
    durationTargetS: null,
    change: "keep",
    reason: `Ciężar startowy od trenera: ${kg(prescription.targetWeightKg)}`,
    ruleId,
  };
}
