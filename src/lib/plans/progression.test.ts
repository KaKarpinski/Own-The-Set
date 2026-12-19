import { describe, expect, it } from "vitest";
import {
  defaultProgression,
  defaultRuleOption,
  describeOverrides,
  formatAmount,
  usageLabel,
  effectiveRule,
  isDefaultProgression,
  paramsOf,
  parseDayProgressions,
  parseProgressionDraft,
  progressionFromRow,
  ruleOption,
  toProgressionDraft,
  withRule,
  type RuleOption,
} from "./progression";

const system = ruleOption({
  id: "00000000-0000-4000-8000-000000000001",
  name: "e1RM-autoreg",
  trainer_id: null,
  algorithm: "e1rm-autoreg",
  params: {},
  is_default: true,
});
const own = ruleOption({
  id: "00000000-0000-4000-8000-000000000002",
  name: "Siłowa",
  trainer_id: "t1",
  algorithm: "conditions",
  params: {
    version: 1,
    applies: "next_set",
    conditions: [
      { reps: "below_range", action: "decrease", amount: 5, unit: "kg" },
      { reps: "at_top", action: "increase", amount: 1, unit: "step" },
    ],
  },
  is_default: false,
});
const onlyIncrease = ruleOption({
  id: "00000000-0000-4000-8000-000000000003",
  name: "Tylko w górę",
  trainer_id: "t1",
  algorithm: "conditions",
  params: {
    version: 1,
    applies: "next_session",
    conditions: [{ reps: "at_top", action: "increase", amount: 2.5, unit: "kg" }],
  },
  is_default: false,
});
const rules: RuleOption[] = [system, own, onlyIncrease];

const draft = (over: Partial<ReturnType<typeof toProgressionDraft>> = {}) => ({
  ...toProgressionDraft(defaultProgression, null),
  ...over,
});

describe("rule options", () => {
  it("reads the rule's own amounts and whether they can be overridden", () => {
    expect(system).toMatchObject({ isSystem: true, conditional: false, increase: null });
    expect(own).toMatchObject({
      isSystem: false,
      conditional: true,
      increase: { amount: 1, unit: "step" },
      decrease: { amount: 5, unit: "kg" },
    });
    expect(onlyIncrease.decrease).toBeNull();
  });

  it("the default is the trainer's default rule, else the system one", () => {
    expect(defaultRuleOption(rules)).toBe(system);
    const ownDefault = { ...own, isDefault: true };
    expect(defaultRuleOption([system, ownDefault])).toBe(ownDefault);
  });

  it("an exercise uses its rule, or the default when it has none or it was deleted", () => {
    expect(effectiveRule({ ...defaultProgression, ruleId: own.id }, rules)).toBe(own);
    expect(effectiveRule(defaultProgression, rules)).toBe(system);
    expect(effectiveRule({ ...defaultProgression, ruleId: "gone" }, rules)).toBe(system);
  });
});

describe("progression draft", () => {
  it("starts from the stored setting, with the rule's units", () => {
    const stored = {
      ruleId: own.id,
      increase: null,
      decrease: { amount: 2.5, unit: "kg" as const },
    };
    expect(toProgressionDraft(stored, own)).toEqual({
      ruleId: own.id,
      increaseAmount: "",
      increaseUnit: "step",
      decreaseAmount: "2,5",
      decreaseUnit: "kg",
    });
  });

  it("reads amounts with a comma; empty means the rule's amount", () => {
    const result = parseProgressionDraft(
      draft({ ruleId: own.id, increaseAmount: "", decreaseAmount: "2,5", decreaseUnit: "kg" }),
      rules,
    );
    expect(result).toEqual({
      ok: true,
      value: { ruleId: own.id, increase: null, decrease: { amount: 2.5, unit: "kg" } },
    });
  });

  it("drops amounts the chosen rule does not use", () => {
    expect(parseProgressionDraft(draft({ ruleId: system.id, increaseAmount: "5" }), rules)).toEqual(
      { ok: true, value: { ruleId: system.id, increase: null, decrease: null } },
    );
    expect(
      parseProgressionDraft(
        draft({ ruleId: onlyIncrease.id, increaseAmount: "5", decreaseAmount: "5" }),
        rules,
      ),
    ).toEqual({
      ok: true,
      value: { ruleId: onlyIncrease.id, increase: { amount: 5, unit: "kg" }, decrease: null },
    });
  });

  it("the default rule takes overrides when it is conditional", () => {
    const ownDefault = { ...own, isDefault: true };
    const result = parseProgressionDraft(draft({ increaseAmount: "10" }), [system, ownDefault]);
    expect(result).toEqual({
      ok: true,
      value: { ruleId: null, increase: { amount: 10, unit: "kg" }, decrease: null },
    });
  });

  it("rejects bad amounts with Polish messages", () => {
    expect(
      parseProgressionDraft(
        draft({
          ruleId: own.id,
          increaseAmount: "1,5",
          increaseUnit: "step",
          decreaseAmount: "abc",
        }),
        rules,
      ),
    ).toEqual({
      ok: false,
      errors: { increase: "Liczba skoków musi być całkowita.", decrease: "Podaj liczbę." },
    });
    expect(
      parseProgressionDraft(
        draft({ ruleId: own.id, increaseAmount: "80", increaseUnit: "percent" }),
        rules,
      ),
    ).toEqual({ ok: false, errors: { increase: "Najwyżej 50%." } });
  });

  it("picking a rule gives empty amounts its units, typed ones keep theirs", () => {
    expect(withRule(draft(), own.id, rules)).toMatchObject({
      ruleId: own.id,
      increaseUnit: "step",
      decreaseUnit: "kg",
    });
    expect(
      withRule(draft({ increaseAmount: "3", increaseUnit: "percent" }), own.id, rules),
    ).toMatchObject({ increaseUnit: "percent" });
  });

  it("an unknown rule falls back to the default", () => {
    expect(parseProgressionDraft(draft({ ruleId: "gone" }), rules)).toEqual({
      ok: true,
      value: defaultProgression,
    });
  });
});

describe("stored params", () => {
  it("round-trips the overrides and ignores invalid ones", () => {
    const progression = {
      ruleId: own.id,
      increase: { amount: 5, unit: "kg" as const },
      decrease: null,
    };
    expect(paramsOf(progression)).toEqual({ increase: { amount: 5, unit: "kg" } });
    expect(progressionFromRow(own.id, paramsOf(progression))).toEqual(progression);
    expect(progressionFromRow(null, { increase: { amount: -1, unit: "kg" } })).toEqual(
      defaultProgression,
    );
    expect(isDefaultProgression(progressionFromRow(null, {}))).toBe(true);
  });

  it("checks the editor's payload on the server", () => {
    const entry = {
      exercise_id: "00000000-0000-4000-8000-0000000000aa",
      rule_id: own.id,
      params: { decrease: { amount: 1, unit: "step" } },
    };
    expect(parseDayProgressions(JSON.stringify([entry]))).toEqual([entry]);
    expect(
      parseDayProgressions(JSON.stringify([{ ...entry, rule_id: null, params: {} }])),
    ).not.toBeNull();
    expect(parseDayProgressions(JSON.stringify([{ ...entry, params: { other: 1 } }]))).toBeNull();
    expect(
      parseDayProgressions(
        JSON.stringify([{ ...entry, params: { increase: { amount: 0, unit: "kg" } } }]),
      ),
    ).toBeNull();
    expect(parseDayProgressions("{")).toBeNull();
  });
});

describe("progression text", () => {
  it("formats amounts in Polish", () => {
    expect(formatAmount({ amount: 2.5, unit: "kg" })).toBe("2,5 kg");
    expect(formatAmount({ amount: 5, unit: "percent" })).toBe("5%");
    expect(formatAmount({ amount: 1, unit: "step" })).toBe("1 skok sprzętu");
    expect(formatAmount({ amount: 3, unit: "step" })).toBe("3 skoki sprzętu");
    expect(formatAmount({ amount: 5, unit: "step" })).toBe("5 skoków sprzętu");
  });

  it("describes the overrides, or nothing when the rule's amounts apply", () => {
    expect(
      describeOverrides({
        ruleId: null,
        increase: { amount: 2, unit: "step" },
        decrease: { amount: 2.5, unit: "kg" },
      }),
    ).toBe("+2 skoki sprzętu / −2,5 kg");
    expect(
      describeOverrides({ ruleId: null, increase: null, decrease: { amount: 5, unit: "percent" } }),
    ).toBe("−5%");
    expect(describeOverrides(defaultProgression)).toBeNull();
    expect(usageLabel(1)).toBe("przy 1 ćwiczeniu");
    expect(usageLabel(4)).toBe("przy 4 ćwiczeniach");
  });
});
