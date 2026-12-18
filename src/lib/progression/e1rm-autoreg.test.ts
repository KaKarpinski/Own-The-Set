import { describe, expect, it } from "vitest";
import { suggestFirstSet, suggestNextSet } from ".";
import type { EquipmentInput, PrescriptionInput, RuleInput, SetLog } from "./types";

const rule: RuleInput = { id: "rule-1", algorithm: "e1rm-autoreg", params: {} };

const barbell: EquipmentInput = { weightStepKg: 2.5, minKg: 20, maxKg: null };
const stack: EquipmentInput = { weightStepKg: 5, minKg: 5, maxKg: 150 };
const belt: EquipmentInput = { weightStepKg: 2.5, minKg: 0, maxKg: 60 };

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

const warmup = (weightKg: number, reps: number): SetLog => ({
  ...set(weightKg, reps),
  kind: "warmup",
});

describe("suggestNextSet (e1rm-autoreg)", () => {
  it("Excel: 70 kg × 6 at RIR 2 with 8–12 → 65 kg", () => {
    const result = suggestNextSet(rule, {
      prescription: prescription(),
      doneThisSession: [set(70, 6, 2)],
      equipment: barbell,
    });
    expect(result).toMatchObject({ weightKg: 65, change: "decrease", ruleId: "rule-1" });
    expect(result?.reason).toBe("6 powt. przy RIR 2, poniżej zakresu 8–12: zmniejsz do 65 kg");
    expect(result?.repTarget).toBe(8);
  });

  it("Excel: knee extension 75/80/85 kg × 12 (8–12, RIR 3) → add weight after each set", () => {
    const p = prescription({ rirMin: 3, rirMax: 3 });
    const after = (sets: SetLog[]) =>
      suggestNextSet(rule, { prescription: p, doneThisSession: sets, equipment: stack });

    expect(after([set(75, 12)])).toMatchObject({ weightKg: 80, change: "increase" });
    expect(after([set(75, 12), set(80, 12)])).toMatchObject({ weightKg: 85 });
    const third = after([set(75, 12), set(80, 12), set(85, 12)]);
    expect(third).toMatchObject({ weightKg: 90, change: "increase" });
    expect(third?.reason).toBe("12 powt., górna granica zakresu 8–12: zwiększ do 90 kg");
  });

  it("keeps the weight within the range", () => {
    const result = suggestNextSet(rule, {
      prescription: prescription(),
      doneThisSession: [set(70, 10, 2)],
      equipment: barbell,
    });
    expect(result).toMatchObject({ weightKg: 70, repTarget: 10, change: "keep" });
    expect(result?.reason).toBe("10 powt. przy RIR 2, w zakresie 8–12: zostań przy 70 kg");
  });

  it("lowers the weight when RIR is below the target, even in the range", () => {
    const result = suggestNextSet(rule, {
      prescription: prescription(),
      doneThisSession: [set(70, 10, 0)],
      equipment: barbell,
    });
    expect(result).toMatchObject({ weightKg: 65, change: "decrease" });
    expect(result?.reason).toContain("RIR poniżej celu 2");
  });

  it("caps the change at maxChangePct, but moves at least one step", () => {
    const big = suggestNextSet(rule, {
      prescription: prescription(),
      doneThisSession: [set(100, 2, 0)],
      equipment: barbell,
    });
    expect(big?.weightKg).toBe(90);

    const small = suggestNextSet(
      { ...rule, params: { maxChangePct: 1 } },
      { prescription: prescription(), doneThisSession: [set(70, 6, 2)], equipment: barbell },
    );
    expect(small?.weightKg).toBe(67.5);
  });

  it("uses the fatigue parameter", () => {
    const input = {
      prescription: prescription(),
      doneThisSession: [set(100, 7, 2)],
      equipment: { weightStepKg: 0.5, minKg: null, maxKg: null },
    };
    // e1RM 130 → 97.5 for 8 + 2 reps; 1% fatigue → 96.5.
    expect(suggestNextSet({ ...rule, params: { fatiguePct: 0 } }, input)?.weightKg).toBe(97.5);
    expect(suggestNextSet(rule, input)?.weightKg).toBe(96.5);
  });

  it("ignores warm-up sets", () => {
    expect(
      suggestNextSet(rule, {
        prescription: prescription(),
        doneThisSession: [warmup(40, 10)],
        equipment: barbell,
      }),
    ).toBeNull();
    expect(
      suggestNextSet(rule, {
        prescription: prescription(),
        doneThisSession: [set(70, 6, 2), warmup(40, 10)],
        equipment: barbell,
      })?.weightKg,
    ).toBe(65);
  });

  it("stays at the equipment limits", () => {
    const atMin = suggestNextSet(rule, {
      prescription: prescription(),
      doneThisSession: [set(20, 5, 1)],
      equipment: barbell,
    });
    expect(atMin).toMatchObject({ weightKg: 20, change: "keep" });
    expect(atMin?.reason).toContain("najmniejszy możliwy ciężar");

    const atMax = suggestNextSet(rule, {
      prescription: prescription(),
      doneThisSession: [set(150, 12, 2)],
      equipment: stack,
    });
    expect(atMax).toMatchObject({ weightKg: 150, change: "keep" });
  });

  it("bodyweight: suggests reps", () => {
    const p = prescription({ loadType: "bodyweight" });
    const below = suggestNextSet(rule, {
      prescription: p,
      doneThisSession: [set(null, 6, 1)],
      equipment: null,
    });
    expect(below).toMatchObject({ weightKg: null, repTarget: 5, change: "decrease" });
    expect(below?.reason).toBe("6 powt. przy RIR 1, poniżej zakresu 8–12: celuj w 5 powt.");

    expect(
      suggestNextSet(rule, {
        prescription: p,
        doneThisSession: [set(null, 9, 2)],
        equipment: null,
      }),
    ).toMatchObject({ repTarget: 9, change: "keep" });
    expect(
      suggestNextSet(rule, {
        prescription: p,
        doneThisSession: [set(null, 12, 3)],
        equipment: null,
      }),
    ).toMatchObject({ repTarget: 12, change: "keep" });
  });

  it("time: suggests the prescribed time", () => {
    const result = suggestNextSet(rule, {
      prescription: prescription({ loadType: "time", repMin: null, repMax: null, durationS: 45 }),
      doneThisSession: [{ kind: "working", weightKg: null, reps: null, durationS: 30, rir: null }],
      equipment: null,
    });
    expect(result).toMatchObject({ durationTargetS: 45, weightKg: null, repTarget: null });
    expect(result?.reason).toBe("Ostatnio 30 s, cel 45 s");
  });

  it("bodyweight_plus: counts only the extra load", () => {
    const p = prescription({ loadType: "bodyweight_plus" });
    expect(
      suggestNextSet(rule, { prescription: p, doneThisSession: [set(10, 12, 2)], equipment: belt }),
    ).toMatchObject({ weightKg: 12.5, change: "increase" });
    expect(
      suggestNextSet(rule, {
        prescription: p,
        doneThisSession: [set(null, 12, 2)],
        equipment: belt,
      }),
    ).toMatchObject({ weightKg: 2.5, change: "increase" });
    expect(
      suggestNextSet(rule, { prescription: p, doneThisSession: [set(0, 5, 2)], equipment: belt }),
    ).toMatchObject({ weightKg: 0, change: "keep" });
  });

  it("returns nothing without a weight or reps", () => {
    const input = { prescription: prescription(), equipment: barbell };
    expect(suggestNextSet(rule, { ...input, doneThisSession: [] })).toBeNull();
    expect(suggestNextSet(rule, { ...input, doneThisSession: [set(null, 8, 2)] })).toBeNull();
    expect(suggestNextSet(rule, { ...input, doneThisSession: [set(70, null)] })).toBeNull();
  });
});

describe("suggestFirstSet (e1rm-autoreg)", () => {
  it("1. previous session: starts from the last working set", () => {
    const result = suggestFirstSet(rule, {
      prescription: prescription({ targetWeightKg: 50 }),
      previousSession: [set(70, 10, 2), set(70, 9, 2), warmup(40, 10)],
      equipment: barbell,
    });
    expect(result).toMatchObject({ weightKg: 70, repTarget: 9, change: "keep" });
    expect(result?.reason).toBe("Poprzedni trening: ostatnia seria 70 kg × 9: zacznij od 70 kg");
  });

  it("1. previous session: adds a step when every working set reached the top", () => {
    const result = suggestFirstSet(rule, {
      prescription: prescription({ rirMin: 3, rirMax: 3 }),
      previousSession: [warmup(40, 6), set(75, 12), set(80, 12), set(85, 12)],
      equipment: stack,
    });
    expect(result).toMatchObject({ weightKg: 90, change: "increase", repTarget: 8 });
  });

  it("1. previous session: no step when one set missed the top", () => {
    const result = suggestFirstSet(rule, {
      prescription: prescription(),
      previousSession: [set(70, 12, 2), set(70, 11, 2)],
      equipment: barbell,
    });
    expect(result).toMatchObject({ weightKg: 70, change: "keep" });
  });

  it("2. trainer's starting weight when there is no previous session", () => {
    const result = suggestFirstSet(rule, {
      prescription: prescription({ targetWeightKg: 70 }),
      previousSession: [warmup(40, 10)],
      equipment: barbell,
    });
    expect(result).toMatchObject({ weightKg: 70, repTarget: 8 });
    expect(result?.reason).toBe("Ciężar startowy od trenera: 70 kg");
  });

  it("3. empty start without history and starting weight", () => {
    expect(
      suggestFirstSet(rule, {
        prescription: prescription(),
        previousSession: [],
        equipment: barbell,
      }),
    ).toBeNull();
  });

  it("bodyweight and time use the plan's target without history", () => {
    expect(
      suggestFirstSet(rule, {
        prescription: prescription({ loadType: "bodyweight" }),
        previousSession: [],
        equipment: null,
      }),
    ).toMatchObject({ repTarget: 8, reason: "Cel z planu: 8–12 powt." });
    expect(
      suggestFirstSet(rule, {
        prescription: prescription({ loadType: "time", repMin: null, repMax: null, durationS: 60 }),
        previousSession: [],
        equipment: null,
      }),
    ).toMatchObject({ durationTargetS: 60 });
  });
});
