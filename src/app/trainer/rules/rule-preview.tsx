"use client";

import { useId, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUp } from "lucide-react";
import { suggestFirstSet, suggestNextSet, type Suggestion } from "@/lib/progression";
import { CONDITIONS, parseConditionsParams } from "@/lib/progression/conditions";
import { E1RM_AUTOREG } from "@/lib/progression/e1rm-autoreg";
import type { EquipmentInput, PrescriptionInput, RuleInput } from "@/lib/progression/types";
import { paramsFromDraft, type RuleDraft } from "@/lib/rules/form";
import { cn } from "@/lib/utils";

/** The preview assumes a barbell-like step and no limits, so the example numbers stay readable. */
const previewEquipment: EquipmentInput = { weightStepKg: 2.5, minKg: null, maxKg: null };
const systemRule: RuleInput = { id: null, algorithm: E1RM_AUTOREG, params: {} };

type Example = {
  repMin: string;
  repMax: string;
  rirTarget: string;
  weight: string;
  reps: string;
  rir: string;
};

const initialExample: Example = {
  repMin: "8",
  repMax: "12",
  rirTarget: "2",
  weight: "70",
  reps: "6",
  rir: "2",
};

function toNumber(text: string): number | null {
  const normalized = text.trim().replace(",", ".");
  if (normalized === "") return null;
  const value = Number(normalized);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

const kgFormat = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2 });

/**
 * "Sprawdź na przykładzie": runs the real engine on one example set, for the rule being edited
 * and for the system example rule side by side.
 */
export function RulePreview({ draft }: { draft: RuleDraft }) {
  const [example, setExample] = useState(initialExample);
  const uid = useId();

  const repMin = toNumber(example.repMin);
  const repMax = toNumber(example.repMax);
  const target = toNumber(example.rirTarget);
  const weight = toNumber(example.weight);
  const reps = toNumber(example.reps);
  const rir = toNumber(example.rir);
  const complete = [repMin, repMax, target, weight, reps].every((value) => value !== null);

  const params = paramsFromDraft(draft);
  const valid = parseConditionsParams(params) !== null;

  function run(rule: RuleInput): Suggestion | null {
    if (!complete) return null;
    const prescription: PrescriptionInput = {
      loadType: "weight_total",
      repMin: Math.min(repMin!, repMax!),
      repMax: Math.max(repMin!, repMax!),
      durationS: null,
      rirMin: target,
      rirMax: target,
      targetWeightKg: null,
    };
    const sets = [{ kind: "working" as const, weightKg: weight, reps, durationS: null, rir }];
    return draft.applies === "next_session"
      ? suggestFirstSet(rule, { prescription, previousSession: sets, equipment: previewEquipment })
      : suggestNextSet(rule, { prescription, doneThisSession: sets, equipment: previewEquipment });
  }

  const own = valid ? run({ id: null, algorithm: CONDITIONS, params }) : null;
  const system = run(systemRule);

  const field = (key: keyof Example, label: string, suffix?: string) => (
    <label htmlFor={`${uid}-${key}`} className="flex flex-col gap-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="relative">
        <input
          id={`${uid}-${key}`}
          value={example[key]}
          onChange={(event) => setExample({ ...example, [key]: event.target.value })}
          inputMode="decimal"
          className={cn(
            "h-11 w-full rounded-field border border-input bg-field px-3 text-base font-semibold outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
            suffix && "pr-9",
          )}
        />
        {suffix ? (
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
            {suffix}
          </span>
        ) : null}
      </span>
    </label>
  );

  return (
    <section
      aria-labelledby={`${uid}-title`}
      className="flex flex-col gap-4 rounded-card border border-dashed border-input p-4"
    >
      <div className="flex flex-col gap-1">
        <h2 id={`${uid}-title`} className="text-base font-semibold">
          Sprawdź na przykładzie
        </h2>
        <p className="text-sm text-muted-foreground">
          {draft.applies === "next_session"
            ? "Ostatnia seria poprzedniego treningu i podpowiedź na pierwszą serię następnego."
            : "Seria wykonana przez podopiecznego i podpowiedź na następną serię."}{" "}
          Sprzęt: skok 2,5 kg.
        </p>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Recepta</legend>
        <div className="grid grid-cols-3 gap-2">
          {field("repMin", "Powt. od")}
          {field("repMax", "Powt. do")}
          {field("rirTarget", "Cel RIR")}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Seria</legend>
        <div className="grid grid-cols-3 gap-2">
          {field("weight", "Ciężar", "kg")}
          {field("reps", "Powtórzenia")}
          {field("rir", "RIR")}
        </div>
      </fieldset>

      <div aria-live="polite" className="grid gap-3 sm:grid-cols-2">
        <Result
          title="Twoja reguła"
          suggestion={own}
          empty={
            !complete
              ? "Uzupełnij przykład."
              : !valid
                ? "Uzupełnij warunki, żeby sprawdzić regułę."
                : "Brak podpowiedzi."
          }
          highlight
        />
        <Result
          title="e1RM-autoreg (przykładowa)"
          suggestion={system}
          empty={complete ? "Brak podpowiedzi." : "Uzupełnij przykład."}
        />
      </div>
    </section>
  );
}

function Result({
  title,
  suggestion,
  empty,
  highlight = false,
}: {
  title: string;
  suggestion: Suggestion | null;
  empty: string;
  highlight?: boolean;
}) {
  const Icon =
    suggestion?.change === "increase"
      ? ArrowUp
      : suggestion?.change === "decrease"
        ? ArrowDown
        : ArrowRight;
  return (
    <div
      role="group"
      aria-label={title}
      className={cn(
        "flex flex-col gap-2 rounded-xl border p-4",
        highlight ? "border-primary/50 bg-primary-tint" : "border-border bg-card",
      )}
    >
      <span className="text-xs font-semibold text-muted-foreground">{title}</span>
      {suggestion && suggestion.weightKg !== null ? (
        <>
          <span className="flex items-center gap-2 text-2xl font-semibold tabular-nums">
            <Icon aria-hidden className={cn("size-5", highlight && "text-primary")} />
            {kgFormat.format(suggestion.weightKg)} kg
          </span>
          <p className="text-sm">{suggestion.reason}</p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{empty}</p>
      )}
    </div>
  );
}
