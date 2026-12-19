import { z } from "zod";
import {
  CONDITIONS,
  conditionsParamsSchema,
  type Applies,
  type ConditionAction,
  type ConditionsParams,
  type ConditionUnit,
  type RepState,
  type RirState,
} from "@/lib/progression/conditions";

/** One condition as the rule builder edits it (amount stays text while typing). */
export type ConditionDraft = {
  key: string;
  /** "" = any number of reps. */
  reps: RepState | "";
  /** null = "i RIR" not added. */
  rir: RirState | null;
  action: ConditionAction;
  amount: string;
  unit: ConditionUnit;
};

export type RuleDraft = { name: string; applies: Applies; conditions: ConditionDraft[] };

export type RuleErrors = {
  name?: string;
  applies?: string;
  /** General message about the list, e.g. too many conditions. */
  conditions?: string;
  /** Messages per condition, by index. */
  condition?: Record<number, string>;
};

// Random, not a counter: the server and the browser would both start counting from 1.
export function conditionKey(): string {
  return `c-${Math.random().toString(36).slice(2, 10)}`;
}

export function newCondition(over: Partial<ConditionDraft> = {}): ConditionDraft {
  return {
    key: conditionKey(),
    reps: "below_range",
    rir: null,
    action: "decrease",
    amount: "5",
    unit: "kg",
    ...over,
  };
}

/**
 * The condition "Dodaj warunek" appends: an increase if the rule has none, else a decrease,
 * else a keep (a rule has at most one increase and one decrease).
 */
export function nextCondition(conditions: Pick<ConditionDraft, "action">[]): ConditionDraft {
  const used = new Set(conditions.map((condition) => condition.action));
  if (!used.has("increase")) {
    return newCondition({ reps: "at_top", action: "increase", amount: "1", unit: "step" });
  }
  if (!used.has("decrease")) return newCondition();
  return newCondition({ reps: "in_range", action: "keep", amount: "" });
}

/** A new rule starts from the example in the plan: reps below the range → −5 kg. */
export function emptyRule(): RuleDraft {
  return { name: "", applies: "next_set", conditions: [newCondition()] };
}

export function draftFromParams(name: string, params: ConditionsParams): RuleDraft {
  return {
    name,
    applies: params.applies,
    conditions: params.conditions.map((condition) =>
      newCondition({
        reps: condition.reps ?? "",
        rir: condition.rir ?? null,
        action: condition.action,
        amount: String(condition.amount).replace(".", ","),
        unit: condition.unit,
      }),
    ),
  };
}

function parseAmount(text: string): number {
  const normalized = text.trim().replace(",", ".");
  return normalized === "" ? Number.NaN : Number(normalized);
}

/** The builder state as `progression_rules.params` (not validated). */
export function paramsFromDraft(draft: Pick<RuleDraft, "applies" | "conditions">): unknown {
  return {
    version: 1,
    applies: draft.applies,
    conditions: draft.conditions.map((condition) => ({
      ...(condition.reps ? { reps: condition.reps } : {}),
      ...(condition.rir ? { rir: condition.rir } : {}),
      action: condition.action,
      amount: condition.action === "keep" ? 0 : parseAmount(condition.amount),
      unit: condition.unit,
    })),
  };
}

const nameSchema = z
  .string()
  .transform((value) => value.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(1, "Podaj nazwę reguły.").max(80, "Nazwa może mieć najwyżej 80 znaków."));

export type RuleFormData = { name: string; algorithm: typeof CONDITIONS; params: ConditionsParams };

export type RuleParseResult = { ok: true; data: RuleFormData } | { ok: false; errors: RuleErrors };

/** Validates a rule (name + params). Used on the server and, for live hints, in the builder. */
export function parseRule(name: unknown, params: unknown): RuleParseResult {
  const errors: RuleErrors = {};
  const parsedName = nameSchema.safeParse(name);
  if (!parsedName.success) errors.name = parsedName.error.issues[0].message;

  const parsedParams = conditionsParamsSchema.safeParse(params);
  if (!parsedParams.success) {
    for (const issue of parsedParams.error.issues) {
      const [field, index] = issue.path;
      if (field === "conditions" && typeof index === "number") {
        errors.condition ??= {};
        errors.condition[index] ??= issue.message;
      } else if (field === "conditions") {
        errors.conditions ??= issue.message;
      } else if (field === "applies") {
        errors.applies ??= issue.message;
      } else {
        errors.conditions ??= "Nieprawidłowa reguła.";
      }
    }
  }

  if (!parsedName.success || !parsedParams.success) return { ok: false, errors };
  return {
    ok: true,
    data: { name: parsedName.data, algorithm: CONDITIONS, params: parsedParams.data },
  };
}

/** Reads the builder form: `name` and `params` (JSON). */
export function parseRuleForm(formData: FormData): RuleParseResult {
  const raw = formData.get("params");
  let params: unknown = null;
  try {
    params = typeof raw === "string" ? JSON.parse(raw) : null;
  } catch {
    params = null;
  }
  return parseRule(formData.get("name") ?? "", params);
}
