import type { EquipmentInput, PrescriptionInput, SetLog } from "./types";

/** Estimated one-rep max (Epley) counting reps in reserve: weight × (1 + (reps + RIR) / 30). */
export function e1rm(weightKg: number, reps: number, rir: number): number {
  return weightKg * (1 + (reps + rir) / 30);
}

/** The inverse of {@link e1rm}: the weight for a given number of reps with RIR left. */
export function weightForReps(e1rmKg: number, reps: number, rir: number): number {
  return e1rmKg / (1 + (reps + rir) / 30);
}

/** Rounds to 2 decimals, so 0.1 + 0.2 style errors never reach the UI. */
export function roundKg(value: number): number {
  return Math.round(value * 100) / 100;
}

/** The equipment's weight step, or the fallback when there is none. */
export function stepOf(equipment: EquipmentInput, fallbackStepKg: number): number {
  const step = equipment?.weightStepKg;
  return step && step > 0 ? step : fallbackStepKg;
}

/** Keeps a weight within the equipment's min and max. */
export function clampToEquipment(weightKg: number, equipment: EquipmentInput): number {
  let value = weightKg;
  if (equipment?.maxKg != null) value = Math.min(value, equipment.maxKg);
  if (equipment?.minKg != null) value = Math.max(value, equipment.minKg);
  return roundKg(Math.max(0, value));
}

/**
 * Rounds down to a weight the equipment can make (a multiple of the step), then keeps it within
 * min and max. For dumbbells the weight is per dumbbell.
 */
export function roundDownToEquipment(
  weightKg: number,
  equipment: EquipmentInput,
  fallbackStepKg: number,
): number {
  const step = stepOf(equipment, fallbackStepKg);
  // The epsilon keeps 67.5 / 2.5 = 26.999… from dropping a whole step.
  const rounded = Math.floor(weightKg / step + 1e-9) * step;
  return clampToEquipment(rounded, equipment);
}

/** Rounds to the nearest weight the equipment can make (used for fixed kg or % changes). */
export function roundToEquipment(
  weightKg: number,
  equipment: EquipmentInput,
  fallbackStepKg: number,
): number {
  const step = stepOf(equipment, fallbackStepKg);
  return clampToEquipment(Math.round(weightKg / step + 1e-9) * step, equipment);
}

/** Target RIR: the lower bound of the prescribed range, or the rule's default when not set. */
export function rirTarget(prescription: PrescriptionInput, defaultRir: number): number {
  return prescription.rirMin ?? prescription.rirMax ?? defaultRir;
}

/** Prescribed rep range; a single number means min = max. Null when reps are not prescribed. */
export function repRange(prescription: PrescriptionInput): { min: number; max: number } | null {
  const min = prescription.repMin ?? prescription.repMax;
  const max = prescription.repMax ?? prescription.repMin;
  if (min == null || max == null) return null;
  return { min: Math.min(min, max), max: Math.max(min, max) };
}

export function workingSets(sets: SetLog[]): SetLog[] {
  return sets.filter((set) => set.kind === "working");
}

export function lastWorkingSet(sets: SetLog[]): SetLog | null {
  return workingSets(sets).at(-1) ?? null;
}
