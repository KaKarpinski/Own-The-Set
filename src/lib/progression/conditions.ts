/**
 * Rule "conditions": the trainer's own if/then rule.
 *
 * Params (`progression_rules.params`):
 * - `version` (1): schema version, so a later change of the structure can be migrated;
 * - `applies`: `next_set` (between sets of a session) or `next_session` (first set of the next
 *   session, judged by the last working set of the previous one);
 * - `conditions`: 1–4 conditions checked in order; the first match wins, none → keep the weight.
 *   At most one `increase` and one `decrease` (the plan sets one amount for each per exercise).
 *
 * A condition: "if" `reps` (`below_range` | `in_range` | `at_top`) and/or `rir`
 * (`below_target` | `at_target` | `above_target`), joined by "and"; "then" `action`
 * (`decrease` | `increase` | `keep`) by `amount` in `unit` (`kg` | `percent` | `step`, the
 * equipment's weight step). Thresholds are relative to the prescription (rep range, RIR target),
 * so one rule fits every exercise. `in_range` means from the bottom of the range up to, but not
 * including, the top; `at_top` means the top or more.
 *
 * The result is rounded to the equipment, moves at least one step in the chosen direction and
 * stays within the equipment's min and max. Bodyweight and timed exercises get no suggestion (MVP).
 */
import { z } from "zod";
import {
  DEFAULT_RIR_TARGET,
  DEFAULT_STEP_KG,
  firstSetFromPrescription,
  isWeighted,
} from "./common";
import { kg, range, setSummary } from "./format";
import {
  clampToEquipment,
  lastWorkingSet,
  repRange,
  rirTarget,
  roundToEquipment,
  stepOf,
} from "./math";
import type {
  EquipmentInput,
  FirstSetInput,
  NextSetInput,
  PrescriptionInput,
  SetLog,
  Suggestion,
} from "./types";

export const CONDITIONS = "conditions";
export const MAX_CONDITIONS = 4;

export const repStates = ["below_range", "in_range", "at_top"] as const;
export const rirStates = ["below_target", "at_target", "above_target"] as const;
export const actions = ["decrease", "increase", "keep"] as const;
export const units = ["kg", "percent", "step"] as const;
export const appliesValues = ["next_set", "next_session"] as const;

export type RepState = (typeof repStates)[number];
export type RirState = (typeof rirStates)[number];
export type ConditionAction = (typeof actions)[number];
export type ConditionUnit = (typeof units)[number];
export type Applies = (typeof appliesValues)[number];

export const repStateLabels: Record<RepState, string> = {
  below_range: "poniżej zakresu",
  in_range: "w zakresie",
  at_top: "na górnej granicy",
};

export const rirStateLabels: Record<RirState, string> = {
  below_target: "poniżej celu",
  at_target: "równy celowi",
  above_target: "powyżej celu",
};

export const actionLabels: Record<ConditionAction, string> = {
  decrease: "zmniejsz",
  increase: "zwiększ",
  keep: "zostaw",
};

export const unitLabels: Record<ConditionUnit, string> = {
  kg: "kg",
  percent: "%",
  step: "skok sprzętu",
};

export const appliesLabels: Record<Applies, string> = {
  next_set: "następna seria",
  next_session: "następny trening",
};

const maxAmount: Record<ConditionUnit, number> = { kg: 50, percent: 50, step: 10 };

function amountLimitMessage(unit: ConditionUnit): string {
  if (unit === "percent") return `Najwyżej ${maxAmount.percent}%.`;
  if (unit === "step") return `Najwyżej ${maxAmount.step} skoków.`;
  return `Najwyżej ${maxAmount.kg} kg.`;
}

/** Why an increase or decrease amount is not allowed, or null when it is. */
export function amountIssue(amount: number, unit: ConditionUnit): string | null {
  if (!Number.isFinite(amount)) return "Podaj liczbę.";
  if (amount <= 0) return "Podaj liczbę większą od zera.";
  if (amount > maxAmount[unit]) return amountLimitMessage(unit);
  if (unit === "step" && !Number.isInteger(amount)) return "Liczba skoków musi być całkowita.";
  return null;
}

export const conditionSchema = z
  .object({
    reps: z.enum(repStates).optional(),
    rir: z.enum(rirStates).optional(),
    action: z.enum(actions, "Wybierz, co zrobić z ciężarem."),
    amount: z.number("Podaj liczbę.").min(0, "Podaj liczbę większą od zera."),
    unit: z.enum(units, "Wybierz jednostkę."),
  })
  .superRefine((condition, ctx) => {
    if (!condition.reps && !condition.rir) {
      ctx.addIssue({
        code: "custom",
        path: ["reps"],
        message: "Wybierz warunek dla powtórzeń albo RIR.",
      });
    }
    if (condition.action === "keep") return;
    const issue = amountIssue(condition.amount, condition.unit);
    if (issue) ctx.addIssue({ code: "custom", path: ["amount"], message: issue });
  });

/** Actions a rule may use at most once: the exercise in a plan sets one amount for each. */
export const singleActions = ["increase", "decrease"] as const satisfies readonly ConditionAction[];

export function singleActionMessage(action: (typeof singleActions)[number]): string {
  return `Reguła może mieć tylko jeden warunek „${actionLabels[action]}”.`;
}

export const conditionsParamsSchema = z
  .object({
    version: z.literal(1),
    applies: z.enum(appliesValues, "Wybierz, kiedy działa reguła."),
    conditions: z
      .array(conditionSchema)
      .min(1, "Dodaj co najmniej jeden warunek.")
      .max(MAX_CONDITIONS, `Reguła może mieć najwyżej ${MAX_CONDITIONS} warunki.`),
  })
  .superRefine((params, ctx) => {
    for (const action of singleActions) {
      let seen = false;
      params.conditions.forEach((condition, index) => {
        if (condition.action !== action) return;
        if (seen) {
          ctx.addIssue({
            code: "custom",
            path: ["conditions", index, "action"],
            message: singleActionMessage(action),
          });
        }
        seen = true;
      });
    }
  });

export type Condition = z.infer<typeof conditionSchema>;
export type ConditionsParams = z.infer<typeof conditionsParamsSchema>;

export function parseConditionsParams(params: unknown): ConditionsParams | null {
  const result = conditionsParamsSchema.safeParse(params);
  return result.success ? result.data : null;
}

/** "powtórzenia poniżej zakresu i RIR powyżej celu" */
export function describeCondition(condition: Pick<Condition, "reps" | "rir">): string {
  const parts: string[] = [];
  if (condition.reps) parts.push(`powtórzenia ${repStateLabels[condition.reps]}`);
  if (condition.rir) parts.push(`RIR ${rirStateLabels[condition.rir]}`);
  return parts.join(" i ");
}

/** "zmniejsz ciężar o 5 kg", "zwiększ ciężar o 1 skok sprzętu", "zostaw ciężar" */
export function describeAction(condition: Pick<Condition, "action" | "amount" | "unit">): string {
  if (condition.action === "keep") return "zostaw ciężar";
  const amount = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2 }).format(
    condition.amount,
  );
  const unit = condition.unit === "percent" ? "%" : ` ${unitLabels[condition.unit]}`;
  return `${actionLabels[condition.action]} ciężar o ${amount}${unit}`;
}

/** Like describeCondition, with the prescription's numbers: "powtórzenia poniżej zakresu 8–12". */
function describeWithThresholds(
  condition: Condition,
  reps: { min: number; max: number } | null,
  target: number,
): string {
  const parts: string[] = [];
  if (condition.reps) {
    const label =
      condition.reps === "at_top" ? "na górnej granicy zakresu" : repStateLabels[condition.reps];
    parts.push(`powtórzenia ${label}${reps ? ` ${range(reps.min, reps.max)}` : ""}`);
  }
  if (condition.rir) parts.push(`RIR ${rirStateLabels[condition.rir]} ${target}`);
  return parts.join(" i ");
}

function repStateOf(reps: number, prescription: PrescriptionInput): RepState | null {
  const r = repRange(prescription);
  if (!r) return null;
  if (reps < r.min) return "below_range";
  if (reps >= r.max) return "at_top";
  return "in_range";
}

function rirStateOf(rir: number, target: number): RirState {
  if (rir < target) return "below_target";
  if (rir > target) return "above_target";
  return "at_target";
}

function matches(condition: Condition, repState: RepState | null, rirState: RirState): boolean {
  if (condition.reps && condition.reps !== repState) return false;
  if (condition.rir && condition.rir !== rirState) return false;
  return true;
}

function changedWeight(weight: number, condition: Condition, equipment: EquipmentInput): number {
  const step = stepOf(equipment, DEFAULT_STEP_KG);
  const delta =
    condition.unit === "kg"
      ? condition.amount
      : condition.unit === "percent"
        ? (weight * condition.amount) / 100
        : condition.amount * step;
  const sign = condition.action === "increase" ? 1 : -1;
  let next = roundToEquipment(weight + sign * delta, equipment, DEFAULT_STEP_KG);
  // Small % changes can round back to the same weight: move at least one step.
  if (sign > 0 && next <= weight) next = clampToEquipment(weight + step, equipment);
  if (sign < 0 && next >= weight) next = clampToEquipment(weight - step, equipment);
  return next;
}

/** Applies the rule to one working set. Null for bodyweight/time or when the set has no data. */
export function evaluateConditions(
  params: ConditionsParams,
  set: SetLog,
  prescription: PrescriptionInput,
  equipment: EquipmentInput,
  ruleId: string | null,
  prefix = "",
): Suggestion | null {
  if (!isWeighted(prescription)) return null;
  const weight = set.weightKg ?? (prescription.loadType === "bodyweight_plus" ? 0 : null);
  if (weight === null || set.reps === null) return null;

  const target = rirTarget(prescription, DEFAULT_RIR_TARGET);
  const repState = repStateOf(set.reps, prescription);
  const rirState = rirStateOf(set.rir ?? target, target);
  const reps = repRange(prescription);
  const done = `${prefix}${setSummary(set.reps, set.rir)}`;
  const condition = params.conditions.find((c) => matches(c, repState, rirState));

  const keep = (why: string): Suggestion => ({
    weightKg: weight,
    repTarget: reps ? Math.min(Math.max(set.reps!, reps.min), reps.max) : set.reps,
    durationTargetS: null,
    change: "keep",
    reason: `${done}, ${why}: zostań przy ${kg(weight)}`,
    ruleId,
  });

  if (!condition) return keep("żaden warunek nie pasuje");

  const why = describeWithThresholds(condition, reps, target);

  if (condition.action === "keep") return keep(why);
  const next = changedWeight(weight, condition, equipment);
  if (next === weight) {
    return keep(
      `${why} (${condition.action === "increase" ? "największy" : "najmniejszy"} możliwy ciężar)`,
    );
  }
  return {
    weightKg: next,
    repTarget: reps?.min ?? null,
    durationTargetS: null,
    change: condition.action,
    reason: `${done}, ${why}: ${actionLabels[condition.action]} do ${kg(next)}`,
    ruleId,
  };
}

export function conditionsSuggestNextSet(
  input: NextSetInput,
  rawParams: unknown,
  ruleId: string | null,
): Suggestion | null {
  const params = parseConditionsParams(rawParams);
  if (!params) return null;
  const last = lastWorkingSet(input.doneThisSession);
  if (!last || !isWeighted(input.prescription)) return null;
  if (params.applies === "next_set") {
    return evaluateConditions(params, last, input.prescription, input.equipment, ruleId);
  }
  // The rule only changes the weight between sessions: keep the last weight within a session.
  const weight = last.weightKg ?? (input.prescription.loadType === "bodyweight_plus" ? 0 : null);
  if (weight === null) return null;
  return {
    weightKg: weight,
    repTarget: last.reps,
    durationTargetS: null,
    change: "keep",
    reason: `Reguła zmienia ciężar między treningami: zostań przy ${kg(weight)}`,
    ruleId,
  };
}

export function conditionsSuggestFirstSet(
  input: FirstSetInput,
  rawParams: unknown,
  ruleId: string | null,
): Suggestion | null {
  const params = parseConditionsParams(rawParams);
  if (!params) return null;
  const { prescription, equipment, previousSession } = input;
  if (!isWeighted(prescription)) return null;
  const last = lastWorkingSet(previousSession);
  const weight = last?.weightKg ?? (last && prescription.loadType === "bodyweight_plus" ? 0 : null);

  if (last && weight !== null) {
    if (params.applies === "next_session" && last.reps !== null) {
      return evaluateConditions(
        params,
        last,
        prescription,
        equipment,
        ruleId,
        "Poprzedni trening: ",
      );
    }
    return {
      weightKg: weight,
      repTarget: last.reps,
      durationTargetS: null,
      change: "keep",
      reason: `Poprzedni trening: zacznij od ${kg(weight)}`,
      ruleId,
    };
  }
  return firstSetFromPrescription(prescription, ruleId);
}

/** The amounts an exercise in a plan sets for the rule's increase and decrease. */
export type AmountOverrides = {
  increase: { amount: number; unit: ConditionUnit } | null;
  decrease: { amount: number; unit: ConditionUnit } | null;
};

/**
 * The rule's params with the exercise's amounts in its increase and decrease conditions.
 * Invalid params or overrides are returned / ignored as they are: the engine then gives no
 * suggestion or uses the rule's own amounts.
 */
export function withAmounts(params: unknown, overrides: AmountOverrides): unknown {
  const parsed = parseConditionsParams(params);
  if (!parsed) return params;
  return {
    ...parsed,
    conditions: parsed.conditions.map((condition) => {
      if (condition.action === "keep") return condition;
      const override = overrides[condition.action];
      if (!override || amountIssue(override.amount, override.unit)) return condition;
      return { ...condition, amount: override.amount, unit: override.unit };
    }),
  };
}
