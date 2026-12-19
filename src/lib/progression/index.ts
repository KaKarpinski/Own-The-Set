/**
 * Progression engine: suggestions for the next set and the first set of a session.
 *
 * Rules are interchangeable: `progression_rules.algorithm` picks the implementation from the
 * registry below and `progression_rules.params` configures it (see each module for its params).
 * - `e1rm-autoreg` (./e1rm-autoreg.ts): the system example rule, based on e1RM;
 * - `conditions` (./conditions.ts): the trainer's own if/then rule.
 * An unknown algorithm or invalid params give no suggestion instead of an error, so a rule
 * written by a newer app version never breaks an older client (offline, step 7).
 */
import {
  CONDITIONS,
  conditionsSuggestFirstSet,
  conditionsSuggestNextSet,
  withAmounts,
  type AmountOverrides,
} from "./conditions";
import { E1RM_AUTOREG, e1rmSuggestFirstSet, e1rmSuggestNextSet } from "./e1rm-autoreg";
import type { FirstSetInput, NextSetInput, RuleInput, Suggestion } from "./types";

export type * from "./types";

type RuleImplementation = {
  suggestNextSet(input: NextSetInput, params: unknown, ruleId: string | null): Suggestion | null;
  suggestFirstSet(input: FirstSetInput, params: unknown, ruleId: string | null): Suggestion | null;
};

const registry: Record<string, RuleImplementation> = {
  [E1RM_AUTOREG]: { suggestNextSet: e1rmSuggestNextSet, suggestFirstSet: e1rmSuggestFirstSet },
  [CONDITIONS]: {
    suggestNextSet: conditionsSuggestNextSet,
    suggestFirstSet: conditionsSuggestFirstSet,
  },
};

export const algorithms = Object.keys(registry);

export function isKnownAlgorithm(algorithm: string): boolean {
  return Object.hasOwn(registry, algorithm);
}

/** Suggestion for the next set of this session, or null (no rule, unknown rule, no data). */
export function suggestNextSet(rule: RuleInput | null, input: NextSetInput): Suggestion | null {
  if (!rule || !isKnownAlgorithm(rule.algorithm)) return null;
  return registry[rule.algorithm].suggestNextSet(input, rule.params, rule.id);
}

/** Suggestion for the first set of a session, or null (empty start). */
export function suggestFirstSet(rule: RuleInput | null, input: FirstSetInput): Suggestion | null {
  if (!rule || !isKnownAlgorithm(rule.algorithm)) return null;
  return registry[rule.algorithm].suggestFirstSet(input, rule.params, rule.id);
}

export type RuleRow = RuleInput & { trainerId: string | null; isDefault: boolean };

/**
 * The rule for a trainer's plans: the trainer's default rule, otherwise the system default.
 * `rules` are the rows the user can read (system rules and the trainer's own).
 */
export function pickRule<T extends RuleRow>(rules: T[], trainerId: string | null): T | null {
  const own = trainerId ? rules.find((r) => r.trainerId === trainerId && r.isDefault) : undefined;
  return own ?? rules.find((r) => r.trainerId === null && r.isDefault) ?? null;
}

/** An exercise's setting in a plan (`plan_exercise_progressions`); see lib/plans/progression. */
export type ExerciseRuleSetting = AmountOverrides & { ruleId: string | null };

/**
 * The rule for one exercise of a plan: its own rule if set and still readable, otherwise the
 * trainer's default (pickRule). A conditional rule gets the exercise's amounts. A substitute
 * uses the setting of the planned exercise, so callers pass that one.
 */
export function ruleForExercise(
  rules: RuleRow[],
  trainerId: string | null,
  setting: ExerciseRuleSetting | null,
): RuleInput | null {
  const own = setting?.ruleId ? rules.find((r) => r.id === setting.ruleId) : undefined;
  const rule = own ?? pickRule(rules, trainerId);
  if (!rule) return null;
  const base = { id: rule.id, algorithm: rule.algorithm, params: rule.params };
  if (!setting || rule.algorithm !== CONDITIONS || (!setting.increase && !setting.decrease)) {
    return base;
  }
  return { ...base, params: withAmounts(rule.params, setting) };
}
