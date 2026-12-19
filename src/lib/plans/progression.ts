/**
 * The progression rule of an exercise in a plan (`plan_exercise_progressions`): which rule
 * suggests its weights and, for a conditional rule, how much to add and take off. The setting
 * covers the exercise in every week and day of the plan. No rule = the trainer's default rule;
 * no amount = the amount from the rule's own condition.
 */
import { z } from "zod";
import {
  CONDITIONS,
  amountIssue,
  parseConditionsParams,
  units,
  type ConditionUnit,
} from "@/lib/progression/conditions";
import { plural } from "./format";

export type Amount = { amount: number; unit: ConditionUnit };

export type ExerciseProgression = {
  /** null = the trainer's default rule. */
  ruleId: string | null;
  increase: Amount | null;
  decrease: Amount | null;
};

export const defaultProgression: ExerciseProgression = {
  ruleId: null,
  increase: null,
  decrease: null,
};

export function isDefaultProgression(progression: ExerciseProgression): boolean {
  return progression.ruleId === null && !progression.increase && !progression.decrease;
}

const amountSchema = z
  .object({ amount: z.number(), unit: z.enum(units) })
  .refine((value) => amountIssue(value.amount, value.unit) === null);

/** `plan_exercise_progressions.params`. */
export const progressionParamsSchema = z.strictObject({
  increase: amountSchema.optional(),
  decrease: amountSchema.optional(),
});

export type ProgressionParams = z.infer<typeof progressionParamsSchema>;

export function paramsOf(progression: ExerciseProgression): ProgressionParams {
  return {
    ...(progression.increase ? { increase: progression.increase } : {}),
    ...(progression.decrease ? { decrease: progression.decrease } : {}),
  };
}

/** A stored row as the app uses it; invalid overrides are ignored (the rule's amounts apply). */
export function progressionFromRow(ruleId: string | null, params: unknown): ExerciseProgression {
  const parsed = progressionParamsSchema.safeParse(params);
  const data = parsed.success ? parsed.data : {};
  return { ruleId, increase: data.increase ?? null, decrease: data.decrease ?? null };
}

// ---------------------------------------------------------------------------
// Rules the trainer can pick, with what the sheet needs to know about each.
// ---------------------------------------------------------------------------

export type RuleOption = {
  id: string;
  name: string;
  isSystem: boolean;
  isDefault: boolean;
  /** Whether the rule's amounts can be overridden (conditional rules only). */
  conditional: boolean;
  /** The rule's own amounts, shown as placeholders; null when it never increases/decreases. */
  increase: Amount | null;
  decrease: Amount | null;
};

/** Builds an option from a `progression_rules` row. */
export function ruleOption(row: {
  id: string;
  name: string;
  trainer_id: string | null;
  algorithm: string;
  params: unknown;
  is_default: boolean;
}): RuleOption {
  const params = row.algorithm === CONDITIONS ? parseConditionsParams(row.params) : null;
  const amountFor = (action: "increase" | "decrease"): Amount | null => {
    const condition = params?.conditions.find((c) => c.action === action);
    return condition ? { amount: condition.amount, unit: condition.unit } : null;
  };
  return {
    id: row.id,
    name: row.name,
    isSystem: row.trainer_id === null,
    isDefault: row.is_default,
    conditional: params !== null,
    increase: amountFor("increase"),
    decrease: amountFor("decrease"),
  };
}

/** The rule that applies without a choice: the trainer's default, else the system default. */
export function defaultRuleOption(options: RuleOption[]): RuleOption | null {
  return (
    options.find((o) => !o.isSystem && o.isDefault) ??
    options.find((o) => o.isSystem && o.isDefault) ??
    null
  );
}

/** The rule an exercise uses: its own if it still exists, else the default. */
export function effectiveRule(
  progression: ExerciseProgression,
  options: RuleOption[],
): RuleOption | null {
  return options.find((o) => o.id === progression.ruleId) ?? defaultRuleOption(options);
}

// ---------------------------------------------------------------------------
// The "Progresja" part of the prescription sheet.
// ---------------------------------------------------------------------------

export type ProgressionDraft = {
  /** "" = the default rule. */
  ruleId: string;
  increaseAmount: string;
  increaseUnit: ConditionUnit;
  decreaseAmount: string;
  decreaseUnit: ConditionUnit;
};

export type ProgressionErrors = { increase?: string; decrease?: string };

const amountText = (value: Amount | null) => (value ? String(value.amount).replace(".", ",") : "");

export function toProgressionDraft(
  progression: ExerciseProgression,
  rule: RuleOption | null,
): ProgressionDraft {
  return {
    ruleId: progression.ruleId ?? "",
    increaseAmount: amountText(progression.increase),
    increaseUnit: progression.increase?.unit ?? rule?.increase?.unit ?? "kg",
    decreaseAmount: amountText(progression.decrease),
    decreaseUnit: progression.decrease?.unit ?? rule?.decrease?.unit ?? "kg",
  };
}

/**
 * Picks another rule. An empty amount takes the new rule's unit, so the field reads like the
 * rule ("1 skok sprzętu"); a typed amount keeps its unit.
 */
export function withRule(
  draft: ProgressionDraft,
  ruleId: string,
  options: RuleOption[],
): ProgressionDraft {
  const rule = effectiveRule({ ...defaultProgression, ruleId: ruleId || null }, options);
  return {
    ...draft,
    ruleId,
    increaseUnit:
      draft.increaseAmount.trim() === ""
        ? (rule?.increase?.unit ?? draft.increaseUnit)
        : draft.increaseUnit,
    decreaseUnit:
      draft.decreaseAmount.trim() === ""
        ? (rule?.decrease?.unit ?? draft.decreaseUnit)
        : draft.decreaseUnit,
  };
}

function parseAmount(text: string, unit: ConditionUnit): Amount | null | string {
  const normalized = text.trim().replace(",", ".");
  if (normalized === "") return null;
  const amount = Number(normalized);
  return amountIssue(amount, unit) ?? { amount, unit };
}

/**
 * Reads the sheet. Amounts count only where the chosen rule uses them: a rule without an
 * increase (or a non-conditional rule) drops "dokładaj o", so no hidden value is saved.
 */
export function parseProgressionDraft(
  draft: ProgressionDraft,
  options: RuleOption[],
): { ok: true; value: ExerciseProgression } | { ok: false; errors: ProgressionErrors } {
  const ruleId = options.some((o) => o.id === draft.ruleId) ? draft.ruleId : null;
  const rule = effectiveRule({ ...defaultProgression, ruleId }, options);
  const errors: ProgressionErrors = {};

  const read = (key: "increase" | "decrease", text: string, unit: ConditionUnit) => {
    if (!rule?.conditional || !rule[key]) return null;
    const result = parseAmount(text, unit);
    if (typeof result === "string") {
      errors[key] = result;
      return null;
    }
    return result;
  };
  const increase = read("increase", draft.increaseAmount, draft.increaseUnit);
  const decrease = read("decrease", draft.decreaseAmount, draft.decreaseUnit);

  if (errors.increase || errors.decrease) return { ok: false, errors };
  return { ok: true, value: { ruleId, increase, decrease } };
}

// ---------------------------------------------------------------------------
// Server-side check before save_plan_day.
// ---------------------------------------------------------------------------

const dayProgression = z.strictObject({
  exercise_id: z.uuid(),
  rule_id: z.uuid().nullable(),
  params: progressionParamsSchema,
});

export type DayProgressionInput = z.infer<typeof dayProgression>;

const dayProgressions = z.array(dayProgression).max(40);

/** Parses the editor's progressions payload; null when it is not valid. */
export function parseDayProgressions(json: unknown): DayProgressionInput[] | null {
  if (typeof json !== "string") return null;
  try {
    const result = dayProgressions.safeParse(JSON.parse(json));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Text for the plan overview and the sheet.
// ---------------------------------------------------------------------------

const amountFormat = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2 });

/** "2,5 kg", "5%", "1 skok sprzętu", "2 skoki sprzętu". */
export function formatAmount(value: Amount): string {
  const number = amountFormat.format(value.amount);
  if (value.unit === "percent") return `${number}%`;
  if (value.unit === "kg") return `${number} kg`;
  return `${number} ${plural(value.amount, "skok", "skoki", "skoków")} sprzętu`;
}

/** "+2 skoki sprzętu / −2,5 kg"; null when the exercise uses the rule's own amounts. */
export function describeOverrides(progression: ExerciseProgression): string | null {
  const parts = [
    progression.increase ? `+${formatAmount(progression.increase)}` : null,
    progression.decrease ? `−${formatAmount(progression.decrease)}` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" / ") : null;
}

/** "przy 1 ćwiczeniu", "przy 3 ćwiczeniach". */
export function usageLabel(count: number): string {
  return `przy ${count} ${count === 1 ? "ćwiczeniu" : "ćwiczeniach"}`;
}
