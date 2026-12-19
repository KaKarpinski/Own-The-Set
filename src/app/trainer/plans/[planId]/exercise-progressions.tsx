import { Card } from "@/components/page-shell";
import {
  defaultRuleOption,
  describeOverrides,
  effectiveRule,
  type RuleOption,
} from "@/lib/plans/progression";
import type { PlanProgressionRow } from "@/lib/plans/queries";

/**
 * Which rule suggests the weights of each exercise in the plan. Lists the exercises with an own
 * setting; the others use the trainer's default rule. Set in the exercise's prescription sheet.
 */
export function ExerciseProgressions({
  rows,
  rules,
}: {
  rows: PlanProgressionRow[];
  rules: RuleOption[];
}) {
  const fallback = defaultRuleOption(rules);
  const fallbackName = fallback ? fallback.name : "brak";

  return (
    <Card className="gap-3">
      <h2 id="exercise-progressions" className="text-lg font-semibold">
        Progresja ćwiczeń
      </h2>
      {rows.length > 0 ? (
        <ul aria-labelledby="exercise-progressions" className="flex flex-col gap-3">
          {rows.map((row) => {
            const rule = effectiveRule(row, rules);
            const ruleName = row.ruleId && rule ? rule.name : `Domyślna (${fallbackName})`;
            const overrides = rule?.conditional ? describeOverrides(row) : null;
            return (
              <li key={row.exerciseId} className="flex flex-col gap-0.5">
                <span className="font-medium [overflow-wrap:anywhere]">{row.exerciseName}</span>
                <span className="text-sm text-muted-foreground">
                  {[ruleName, overrides].filter(Boolean).join(" · ")}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
      <p className="text-sm text-muted-foreground">
        {rows.length > 0 ? "Pozostałe ćwiczenia z ciężarem" : "Wszystkie ćwiczenia z ciężarem"}:
        reguła domyślna ({fallbackName}). Regułę ćwiczenia ustawisz w jego recepcie.
      </p>
    </Card>
  );
}
