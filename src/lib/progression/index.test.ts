import { describe, expect, it } from "vitest";
import { algorithms, isKnownAlgorithm, pickRule, suggestFirstSet, suggestNextSet } from ".";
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
