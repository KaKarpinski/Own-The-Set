import { describe, expect, it } from "vitest";
import {
  algorithms,
  isKnownAlgorithm,
  pickRule,
  ruleForExercise,
  suggestFirstSet,
  suggestNextSet,
} from ".";
import type { PrescriptionInput } from "./types";

const prescription: PrescriptionInput = {
  loadType: "weight_total",
  repMin: 8,
  repMax: 12,
  durationS: null,
  rirMin: 2,
  rirMax: 2,
  targetWeightKg: 70,
};
const sets = [{ kind: "working" as const, weightKg: 70, reps: 6, durationS: null, rir: 2 }];

describe("rule registry", () => {
  it("knows the system rule and the conditions rule", () => {
    expect(algorithms).toEqual(["e1rm-autoreg", "conditions"]);
    expect(isKnownAlgorithm("e1rm-autoreg")).toBe(true);
    expect(isKnownAlgorithm("toString")).toBe(false);
  });

  it("an unknown algorithm gives no suggestion instead of an error", () => {
    const rule = { id: "x", algorithm: "linear-v9", params: {} };
    expect(
      suggestNextSet(rule, { prescription, doneThisSession: sets, equipment: null }),
    ).toBeNull();
    expect(
      suggestFirstSet(rule, { prescription, previousSession: [], equipment: null }),
    ).toBeNull();
  });

  it("no rule gives no suggestion", () => {
    expect(
      suggestNextSet(null, { prescription, doneThisSession: sets, equipment: null }),
    ).toBeNull();
  });
});

describe("pickRule", () => {
  const system = {
    id: "sys",
    trainerId: null,
    algorithm: "e1rm-autoreg",
    params: {},
    isDefault: true,
  };
  const own = { id: "own", trainerId: "t1", algorithm: "conditions", params: {}, isDefault: false };
  const ownDefault = { ...own, id: "own-default", isDefault: true };
  const otherTrainer = { ...own, id: "other", trainerId: "t2", isDefault: true };

  it("prefers the trainer's default rule", () => {
    expect(pickRule([system, own, ownDefault, otherTrainer], "t1")?.id).toBe("own-default");
  });

  it("falls back to the system default", () => {
    expect(pickRule([system, own, otherTrainer], "t1")?.id).toBe("sys");
    expect(pickRule([system], null)?.id).toBe("sys");
  });

  it("returns null without any default", () => {
    expect(pickRule([own], "t1")).toBeNull();
  });
});

describe("ruleForExercise", () => {
  const system = {
    id: "sys",
    trainerId: null,
    algorithm: "e1rm-autoreg",
    params: {},
    isDefault: true,
  };
  const strength = {
    id: "strength",
    trainerId: "t1",
    algorithm: "conditions",
    params: {
      version: 1,
      applies: "next_set",
      conditions: [
        { reps: "below_range", action: "decrease", amount: 5, unit: "kg" },
        { reps: "in_range", action: "keep", amount: 0, unit: "kg" },
        { reps: "at_top", action: "increase", amount: 1, unit: "step" },
      ],
    },
    isDefault: false,
  };
  const rules = [system, strength];
  const none = { ruleId: null, increase: null, decrease: null };
  const conditionsOf = (rule: ReturnType<typeof ruleForExercise>) =>
    (rule?.params as { conditions: { action: string; amount: number; unit: string }[] }).conditions;

  it("without a setting the trainer's default applies, as before", () => {
    expect(ruleForExercise(rules, "t1", null)).toEqual({
      id: "sys",
      algorithm: "e1rm-autoreg",
      params: {},
    });
    expect(ruleForExercise(rules, "t1", none)?.id).toBe("sys");
  });

  it("uses the exercise's rule with its own amounts", () => {
    const rule = ruleForExercise(rules, "t1", {
      ruleId: "strength",
      increase: null,
      decrease: null,
    });
    expect(rule).toEqual({ id: "strength", algorithm: "conditions", params: strength.params });

    const tuned = ruleForExercise(rules, "t1", {
      ruleId: "strength",
      increase: { amount: 10, unit: "kg" },
      decrease: { amount: 2.5, unit: "kg" },
    });
    expect(tuned?.id).toBe("strength");
    expect(conditionsOf(tuned)).toMatchObject([
      { action: "decrease", amount: 2.5, unit: "kg" },
      { action: "keep", amount: 0 },
      { action: "increase", amount: 10, unit: "kg" },
    ]);
    // The rule itself is not changed.
    expect(strength.params.conditions[2]).toMatchObject({ amount: 1, unit: "step" });
  });

  it("the amounts change the suggestion: at the top of the range +10 kg", () => {
    const rule = ruleForExercise(rules, "t1", {
      ruleId: "strength",
      increase: { amount: 10, unit: "kg" },
      decrease: null,
    });
    const top = [{ kind: "working" as const, weightKg: 70, reps: 12, durationS: null, rir: 2 }];
    const input = { prescription, doneThisSession: top, equipment: null };
    expect(suggestNextSet(rule, input)?.weightKg).toBe(80);
    expect(suggestNextSet(rule, input)?.ruleId).toBe("strength");
  });

  it("a deleted rule falls back to the default; e1RM ignores amounts", () => {
    expect(ruleForExercise(rules, "t1", { ...none, ruleId: "gone" })?.id).toBe("sys");
    expect(
      ruleForExercise(rules, "t1", {
        ruleId: "sys",
        increase: { amount: 5, unit: "kg" },
        decrease: null,
      }),
    ).toEqual({ id: "sys", algorithm: "e1rm-autoreg", params: {} });
  });

  it("overrides apply to a conditional default rule, invalid ones are ignored", () => {
    const ownDefault = { ...strength, isDefault: true };
    const rule = ruleForExercise([system, ownDefault], "t1", {
      ruleId: null,
      increase: { amount: 1.5, unit: "step" },
      decrease: { amount: 5, unit: "percent" },
    });
    expect(conditionsOf(rule)).toMatchObject([
      { action: "decrease", amount: 5, unit: "percent" },
      { action: "keep" },
      { action: "increase", amount: 1, unit: "step" },
    ]);
  });
});
