import { describe, expect, it } from "vitest";
import { parseE1rmParams } from "./e1rm-autoreg";
import {
  e1rm,
  lastWorkingSet,
  repRange,
  rirTarget,
  roundDownToEquipment,
  roundToEquipment,
  weightForReps,
} from "./math";
import type { PrescriptionInput } from "./types";

const prescription = (over: Partial<PrescriptionInput> = {}): PrescriptionInput => ({
  loadType: "weight_total",
  repMin: 8,
  repMax: 12,
  durationS: null,
  rirMin: 2,
  rirMax: 2,
  targetWeightKg: null,
  ...over,
});

const barbell = { weightStepKg: 2.5, minKg: 20, maxKg: null };
const dumbbells = { weightStepKg: 2.5, minKg: 1, maxKg: 60 };

describe("e1rm", () => {
  it("counts reps in reserve as reps the athlete could still do", () => {
    expect(e1rm(70, 6, 2)).toBeCloseTo(88.667, 3);
    expect(e1rm(100, 0, 0)).toBe(100);
  });

  it("weightForReps is the inverse", () => {
    const max = e1rm(70, 6, 2);
    expect(weightForReps(max, 6, 2)).toBeCloseTo(70, 6);
    expect(weightForReps(max, 8, 2)).toBeCloseTo(66.5, 3);
  });
});

describe("rounding to the equipment", () => {
  it("rounds down to the weight step", () => {
    expect(roundDownToEquipment(66.5, barbell, 2.5)).toBe(65);
    expect(roundDownToEquipment(67.5, barbell, 2.5)).toBe(67.5);
    expect(roundDownToEquipment(9.9, { weightStepKg: 4, minKg: 4, maxKg: 48 }, 2.5)).toBe(8);
  });

  it("keeps the weight within min and max (dumbbells: kg per dumbbell)", () => {
    expect(roundDownToEquipment(12, barbell, 2.5)).toBe(20);
    expect(roundDownToEquipment(70, dumbbells, 2.5)).toBe(60);
    expect(roundDownToEquipment(0.5, dumbbells, 2.5)).toBe(1);
  });

  it("uses the fallback step without equipment", () => {
    expect(roundDownToEquipment(33, null, 2.5)).toBe(32.5);
    expect(roundDownToEquipment(33, { weightStepKg: null, minKg: null, maxKg: null }, 1)).toBe(33);
  });

  it("can round to the nearest step", () => {
    expect(roundToEquipment(66.6, barbell, 2.5)).toBe(67.5);
    expect(roundToEquipment(66.2, barbell, 2.5)).toBe(65);
  });
});

describe("prescription helpers", () => {
  it("target RIR is the lower bound, or the default", () => {
    expect(rirTarget(prescription({ rirMin: 2, rirMax: 3 }), 1)).toBe(2);
    expect(rirTarget(prescription({ rirMin: null, rirMax: null }), 1)).toBe(1);
  });

  it("a single rep number is a range of one", () => {
    expect(repRange(prescription({ repMin: 10, repMax: null }))).toEqual({ min: 10, max: 10 });
    expect(repRange(prescription({ repMin: null, repMax: null }))).toBeNull();
  });

  it("skips warm-up sets", () => {
    const sets = [
      { kind: "working" as const, weightKg: 60, reps: 8, durationS: null, rir: 2 },
      { kind: "warmup" as const, weightKg: 40, reps: 10, durationS: null, rir: null },
    ];
    expect(lastWorkingSet(sets)?.weightKg).toBe(60);
    expect(lastWorkingSet([sets[1]])).toBeNull();
  });
});

describe("e1rm-autoreg params", () => {
  it("an empty object (the seed) uses the defaults", () => {
    expect(parseE1rmParams({})).toEqual({
      defaultRirTarget: 2,
      fatiguePct: 1,
      maxChangePct: 10,
      defaultStepKg: 2.5,
    });
    expect(parseE1rmParams(null)?.maxChangePct).toBe(10);
  });

  it("keeps given values and rejects invalid ones", () => {
    expect(parseE1rmParams({ fatiguePct: 0, maxChangePct: 5 })).toMatchObject({
      fatiguePct: 0,
      maxChangePct: 5,
    });
    expect(parseE1rmParams({ maxChangePct: 0 })).toBeNull();
    expect(parseE1rmParams({ fatiguePct: "1" })).toBeNull();
  });
});
