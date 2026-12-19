import { describe, expect, it } from "vitest";
import { suggestFirstSet, suggestNextSet } from ".";
import {
  conditionsParamsSchema,
  describeAction,
  describeCondition,
  type ConditionsParams,
} from "./conditions";
import type { EquipmentInput, PrescriptionInput, SetLog } from "./types";

const barbell: EquipmentInput = { weightStepKg: 2.5, minKg: 20, maxKg: null };
const stack: EquipmentInput = { weightStepKg: 5, minKg: 5, maxKg: 150 };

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

const set = (weightKg: number | null, reps: number | null, rir: number | null = null): SetLog => ({
  kind: "working",
  weightKg,
  reps,
  durationS: null,
  rir,
});

const params: ConditionsParams = {
  version: 1,
  applies: "next_set",
  conditions: [
    { reps: "below_range", action: "decrease", amount: 5, unit: "kg" },
    { reps: "at_top", rir: "above_target", action: "increase", amount: 1, unit: "step" },
  ],
};

const rule = (p: unknown = params) => ({ id: "own-1", algorithm: "conditions", params: p });

const next = (sets: SetLog[], p: unknown = params, over: Partial<PrescriptionInput> = {}) =>
  suggestNextSet(rule(p), {
    prescription: prescription(over),
    doneThisSession: sets,
    equipment: barbell,
  });

describe("conditions rule: next set", () => {
  it("if reps below the range, then −5 kg", () => {
    const result = next([set(70, 6, 2)]);
    expect(result).toMatchObject({ weightKg: 65, change: "decrease", ruleId: "own-1" });
    expect(result?.reason).toBe(
      "6 powt. przy RIR 2, powtórzenia poniżej zakresu 8–12: zmniejsz do 65 kg",
    );
  });

  it("if at the top and RIR above the target, then +1 step", () => {
    const result = next([set(70, 12, 3)]);
    expect(result).toMatchObject({ weightKg: 72.5, change: "increase" });
    expect(result?.reason).toBe(
      "12 powt. przy RIR 3, powtórzenia na górnej granicy zakresu 8–12 i RIR powyżej celu 2: zwiększ do 72,5 kg",
    );
  });

  it("keeps the weight when no condition matches", () => {
    const result = next([set(70, 12, 2)]);
    expect(result).toMatchObject({ weightKg: 70, change: "keep" });
    expect(result?.reason).toContain("żaden warunek nie pasuje");
  });

  it("the first matching condition wins", () => {
    const p: ConditionsParams = {
      version: 1,
      applies: "next_set",
      conditions: [
        { rir: "below_target", action: "decrease", amount: 10, unit: "percent" },
        { reps: "below_range", action: "keep", amount: 0, unit: "kg" },
      ],
    };
    expect(next([set(70, 6, 0)], p)?.weightKg).toBe(62.5);
    expect(next([set(70, 6, 2)], p)?.weightKg).toBe(70);
  });

  it("a set without RIR counts as on target", () => {
    const p: ConditionsParams = {
      version: 1,
      applies: "next_set",
      conditions: [{ rir: "at_target", action: "increase", amount: 2.5, unit: "kg" }],
    };
    expect(next([set(70, 10)], p)?.weightKg).toBe(72.5);
  });

  it("in_range excludes the top of the range", () => {
    const p: ConditionsParams = {
      version: 1,
      applies: "next_set",
      conditions: [{ reps: "in_range", action: "increase", amount: 1, unit: "step" }],
    };
    expect(next([set(70, 11, 2)], p)?.change).toBe("increase");
    expect(next([set(70, 12, 2)], p)?.change).toBe("keep");
  });

  it("rounds to the equipment and moves at least one step", () => {
    const percent: ConditionsParams = {
      version: 1,
      applies: "next_set",
      conditions: [{ reps: "at_top", action: "increase", amount: 1, unit: "percent" }],
    };
    expect(next([set(70, 12, 2)], percent)?.weightKg).toBe(72.5);

    const kgOnStack = suggestNextSet(rule({ ...params, conditions: [params.conditions[0]] }), {
      prescription: prescription(),
      doneThisSession: [set(40, 6, 2)],
      equipment: { ...stack, weightStepKg: 5 },
    });
    expect(kgOnStack?.weightKg).toBe(35);
  });

  it("stays within the equipment's min and max", () => {
    expect(next([set(20, 6, 2)])).toMatchObject({ weightKg: 20, change: "keep" });
    const atMax = suggestNextSet(rule(), {
      prescription: prescription(),
      doneThisSession: [set(150, 12, 4)],
      equipment: stack,
    });
    expect(atMax).toMatchObject({ weightKg: 150, change: "keep" });
  });

  it("gives no suggestion for bodyweight and time exercises", () => {
    expect(next([set(null, 6, 2)], params, { loadType: "bodyweight" })).toBeNull();
    expect(next([set(null, null)], params, { loadType: "time", durationS: 30 })).toBeNull();
  });

  it("a rule for the next session keeps the weight between sets", () => {
    const result = next([set(70, 6, 2)], { ...params, applies: "next_session" });
    expect(result).toMatchObject({ weightKg: 70, change: "keep" });
  });
});

describe("conditions rule: first set", () => {
  it("next_session: judges the previous session's last working set", () => {
    const result = suggestFirstSet(rule({ ...params, applies: "next_session" }), {
      prescription: prescription(),
      previousSession: [set(70, 8, 2), set(70, 6, 2)],
      equipment: barbell,
    });
    expect(result).toMatchObject({ weightKg: 65, change: "decrease" });
    expect(result?.reason).toMatch(/^Poprzedni trening: 6 powt\./);
  });

  it("next_set: starts from the previous weight, then the trainer's weight", () => {
    expect(
      suggestFirstSet(rule(), {
        prescription: prescription(),
        previousSession: [set(70, 6, 2)],
        equipment: barbell,
      }),
    ).toMatchObject({ weightKg: 70, change: "keep" });
    expect(
      suggestFirstSet(rule(), {
        prescription: prescription({ targetWeightKg: 60 }),
        previousSession: [],
        equipment: barbell,
      }),
    ).toMatchObject({ weightKg: 60 });
  });
});

describe("conditions params", () => {
  it("accepts a valid rule", () => {
    expect(conditionsParamsSchema.safeParse(params).success).toBe(true);
  });

  it("rejects an empty condition, too many conditions and a bad amount", () => {
    const bad = (p: unknown) => conditionsParamsSchema.safeParse(p).success;
    const ok = params.conditions[0];
    expect(bad({ ...params, conditions: [] })).toBe(false);
    expect(bad({ ...params, conditions: [ok, ok, ok, ok, ok] })).toBe(false);
    expect(bad({ ...params, conditions: [{ action: "keep", amount: 0, unit: "kg" }] })).toBe(false);
    expect(bad({ ...params, conditions: [{ ...ok, amount: 0 }] })).toBe(false);
    expect(bad({ ...params, conditions: [{ ...ok, unit: "step", amount: 1.5 }] })).toBe(false);
    expect(bad({ ...params, conditions: [{ ...ok, unit: "percent", amount: 80 }] })).toBe(false);
    expect(bad({ ...params, version: 2 })).toBe(false);
    expect(
      bad({ ...params, conditions: [{ reps: "in_range", action: "keep", amount: 0, unit: "kg" }] }),
    ).toBe(true);
  });

  it("allows one increase and one decrease, any number of keeps", () => {
    const keep = { reps: "in_range", action: "keep", amount: 0, unit: "kg" } as const;
    const result = (conditions: unknown[]) =>
      conditionsParamsSchema.safeParse({ ...params, conditions });
    expect(result([...params.conditions, keep, keep]).success).toBe(true);

    const twoIncreases = result([params.conditions[1], keep, params.conditions[1]]);
    expect(twoIncreases.success).toBe(false);
    expect(twoIncreases.error?.issues).toEqual([
      expect.objectContaining({
        path: ["conditions", 2, "action"],
        message: "Reguła może mieć tylko jeden warunek „zwiększ”.",
      }),
    ]);

    const twoDecreases = result([params.conditions[0], params.conditions[0]]);
    expect(twoDecreases.error?.issues[0].message).toBe(
      "Reguła może mieć tylko jeden warunek „zmniejsz”.",
    );
  });

  it("invalid params give no suggestion", () => {
    expect(next([set(70, 6, 2)], { version: 1 })).toBeNull();
  });

  it("describes conditions in Polish", () => {
    expect(describeCondition({ reps: "at_top", rir: "above_target" })).toBe(
      "powtórzenia na górnej granicy i RIR powyżej celu",
    );
    expect(describeAction({ action: "decrease", amount: 5, unit: "kg" })).toBe(
      "zmniejsz ciężar o 5 kg",
    );
    expect(describeAction({ action: "increase", amount: 2.5, unit: "percent" })).toBe(
      "zwiększ ciężar o 2,5%",
    );
    expect(describeAction({ action: "keep", amount: 0, unit: "kg" })).toBe("zostaw ciężar");
  });
});
