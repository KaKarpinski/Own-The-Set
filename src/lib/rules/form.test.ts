import { describe, expect, it } from "vitest";
import {
  draftFromParams,
  emptyRule,
  newCondition,
  nextCondition,
  paramsFromDraft,
  parseRuleForm,
} from "./form";

function form(name: string, params: unknown) {
  const data = new FormData();
  data.set("name", name);
  data.set("params", typeof params === "string" ? params : JSON.stringify(params));
  return data;
}

describe("rule form", () => {
  it("a new rule starts from the example: reps below the range → −5 kg", () => {
    const draft = emptyRule();
    expect(paramsFromDraft(draft)).toEqual({
      version: 1,
      applies: "next_set",
      conditions: [{ reps: "below_range", action: "decrease", amount: 5, unit: "kg" }],
    });
  });

  it("parses a valid rule and normalizes the name", () => {
    const draft = {
      applies: "next_session" as const,
      conditions: [
        newCondition({
          reps: "at_top",
          rir: "above_target",
          action: "increase",
          amount: "1",
          unit: "step",
        }),
        newCondition({ reps: "", rir: "below_target", amount: "2,5", unit: "percent" }),
      ],
    };
    const result = parseRuleForm(form("  Moja   reguła ", paramsFromDraft(draft)));
    expect(result).toEqual({
      ok: true,
      data: {
        name: "Moja reguła",
        algorithm: "conditions",
        params: {
          version: 1,
          applies: "next_session",
          conditions: [
            { reps: "at_top", rir: "above_target", action: "increase", amount: 1, unit: "step" },
            { rir: "below_target", action: "decrease", amount: 2.5, unit: "percent" },
          ],
        },
      },
    });
  });

  it("reports errors per field and per condition", () => {
    const draft = {
      applies: "next_set" as const,
      conditions: [newCondition(), newCondition({ reps: "", amount: "" })],
    };
    const result = parseRuleForm(form("", paramsFromDraft(draft)));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.name).toBe("Podaj nazwę reguły.");
    expect(result.errors.condition?.[0]).toBeUndefined();
    expect(result.errors.condition?.[1]).toBe("Podaj liczbę.");
  });

  it("rejects broken JSON and more than 4 conditions", () => {
    expect(parseRuleForm(form("R", "{"))).toMatchObject({ ok: false });
    const five = {
      applies: "next_set" as const,
      conditions: Array.from({ length: 5 }, () => newCondition()),
    };
    const result = parseRuleForm(form("R", paramsFromDraft(five)));
    expect(result).toMatchObject({
      ok: false,
      errors: { conditions: "Reguła może mieć najwyżej 4 warunki." },
    });
  });

  it("shows a second increase or decrease on its condition", () => {
    const draft = {
      applies: "next_set" as const,
      conditions: [newCondition(), nextCondition([]), newCondition({ reps: "in_range" })],
    };
    const result = parseRuleForm(form("R", paramsFromDraft(draft)));
    expect(result).toEqual({
      ok: false,
      errors: { condition: { 2: "Reguła może mieć tylko jeden warunek „zmniejsz”." } },
    });
  });

  it("adds an increase, then a decrease, then a keep", () => {
    expect(nextCondition([])).toMatchObject({ action: "increase", unit: "step", amount: "1" });
    expect(nextCondition([{ action: "increase" }])).toMatchObject({ action: "decrease" });
    expect(nextCondition([{ action: "increase" }, { action: "decrease" }])).toMatchObject({
      action: "keep",
      reps: "in_range",
    });
  });

  it("round-trips saved params into the builder", () => {
    const params = {
      version: 1 as const,
      applies: "next_set" as const,
      conditions: [
        {
          rir: "at_target" as const,
          action: "increase" as const,
          amount: 2.5,
          unit: "kg" as const,
        },
      ],
    };
    const draft = draftFromParams("R", params);
    expect(draft.conditions[0]).toMatchObject({ reps: "", rir: "at_target", amount: "2,5" });
    expect(paramsFromDraft(draft)).toEqual(params);
  });
});
