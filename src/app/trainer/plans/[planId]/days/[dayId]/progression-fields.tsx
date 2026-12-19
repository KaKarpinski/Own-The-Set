"use client";

import { FieldError, fieldClass } from "@/components/form-fields";
import { unitLabels, units, type ConditionUnit } from "@/lib/progression/conditions";
import {
  defaultRuleOption,
  effectiveRule,
  withRule,
  type Amount,
  type ProgressionDraft,
  type ProgressionErrors,
  type RuleOption,
} from "@/lib/plans/progression";

const amountFormat = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2 });

function describeAmount(value: Amount): string {
  const unit = value.unit === "percent" ? "%" : ` ${unitLabels[value.unit]}`;
  return `${amountFormat.format(value.amount)}${unit}`;
}

/** "Progresja" in the prescription sheet: the exercise's rule and its amounts in this plan. */
export function ProgressionFields({
  draft,
  onChange,
  errors,
  rules,
  fid,
}: {
  draft: ProgressionDraft;
  onChange: (next: ProgressionDraft) => void;
  errors: ProgressionErrors;
  rules: RuleOption[];
  fid: (name: string) => string;
}) {
  const fallback = defaultRuleOption(rules);
  const rule = effectiveRule(
    { ruleId: draft.ruleId || null, increase: null, decrease: null },
    rules,
  );
  const ruleLabel = (option: RuleOption) =>
    option.isSystem ? `${option.name} (przykładowa)` : option.name;

  const amountRow = (key: "increase" | "decrease", label: string) => {
    const base = rule?.[key];
    if (!rule?.conditional || !base) return null;
    const amountKey = key === "increase" ? "increaseAmount" : "decreaseAmount";
    const unitKey = key === "increase" ? "increaseUnit" : "decreaseUnit";
    const error = errors[key];
    return (
      <div className="flex flex-col gap-2">
        <label htmlFor={fid(amountKey)} className="text-sm font-medium">
          {label}
        </label>
        <div className="grid grid-cols-[1fr_minmax(0,1.4fr)] gap-3">
          <input
            id={fid(amountKey)}
            value={draft[amountKey]}
            onChange={(event) => onChange({ ...draft, [amountKey]: event.target.value })}
            inputMode="decimal"
            autoComplete="off"
            placeholder={amountFormat.format(base.amount)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? fid(`error-${key}`) : fid(`hint-${key}`)}
            className={`${fieldClass} font-numeric`}
          />
          <select
            value={draft[unitKey]}
            onChange={(event) =>
              onChange({ ...draft, [unitKey]: event.target.value as ConditionUnit })
            }
            aria-label={`${label}: jednostka`}
            className={fieldClass}
          >
            {units.map((unit) => (
              <option key={unit} value={unit}>
                {unitLabels[unit]}
              </option>
            ))}
          </select>
        </div>
        {error ? (
          <FieldError id={fid(`error-${key}`)} message={error} />
        ) : (
          <p id={fid(`hint-${key}`)} className="text-sm text-muted-foreground">
            Puste pole: z reguły ({describeAmount(base)}).
          </p>
        )}
      </div>
    );
  };

  return (
    <div
      role="group"
      aria-labelledby={fid("progression")}
      className="flex flex-col gap-4 rounded-card border p-4"
    >
      <div className="flex flex-col gap-1">
        <h3 id={fid("progression")} className="text-base font-semibold">
          Progresja
        </h3>
        <p className="text-sm text-muted-foreground">
          Dotyczy tego ćwiczenia we wszystkich dniach planu.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={fid("rule")} className="text-sm font-medium">
          Reguła
        </label>
        <select
          id={fid("rule")}
          value={draft.ruleId}
          onChange={(event) => onChange(withRule(draft, event.target.value, rules))}
          className={fieldClass}
        >
          <option value="">{fallback ? `Domyślna (${fallback.name})` : "Domyślna"}</option>
          {rules.map((option) => (
            <option key={option.id} value={option.id}>
              {ruleLabel(option)}
            </option>
          ))}
        </select>
      </div>

      {rule && !rule.conditional ? (
        <p className="text-sm text-muted-foreground">
          Ta reguła sama dobiera ciężar z poprzednich serii, bez wartości do ustawienia.
        </p>
      ) : null}
      {amountRow("increase", "Dokładaj o")}
      {amountRow("decrease", "Odejmuj o")}
    </div>
  );
}
