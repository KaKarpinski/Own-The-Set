"use client";

import { useId, useState } from "react";
import { X } from "lucide-react";
import { FieldError, fieldClass, saveButtonClass, textareaClass } from "@/components/form-fields";
import {
  parseDraft,
  toDraft,
  usesWeight,
  type DraftErrors,
  type PrescriptionDraft,
  type PrescriptionValues,
} from "@/lib/plans/day";
import {
  effectiveRule,
  parseProgressionDraft,
  toProgressionDraft,
  type ExerciseProgression,
  type ProgressionDraft,
  type ProgressionErrors,
  type RuleOption,
} from "@/lib/plans/progression";
import type { DayEditorItem } from "@/lib/plans/queries";
import { NumberStepper } from "../../../number-stepper";
import { Modal } from "@/components/modal";
import { ProgressionFields } from "./progression-fields";

/**
 * Bottom sheet with one exercise's prescription (sets, reps or time, RIR, rest, tempo, kg) and,
 * for exercises with a weight, its progression rule in the plan.
 */
export function PrescriptionSheet({
  item,
  progression,
  rules,
  onApply,
  onClose,
}: {
  item: DayEditorItem;
  progression: ExerciseProgression;
  rules: RuleOption[];
  onApply: (values: PrescriptionValues, progression: ExerciseProgression) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<PrescriptionDraft>(() => toDraft(item.values));
  const [errors, setErrors] = useState<DraftErrors>({});
  const [progressionDraft, setProgressionDraft] = useState<ProgressionDraft>(() =>
    toProgressionDraft(progression, effectiveRule(progression, rules)),
  );
  const [progressionErrors, setProgressionErrors] = useState<ProgressionErrors>({});
  const weighted = usesWeight(item.loadType);
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;
  const timed = item.loadType === "time";

  const set = (key: keyof PrescriptionDraft) => (value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));

  function apply() {
    const result = parseDraft(draft, item.loadType);
    // Exercises without a weight get no suggestions: their setting stays as it is.
    const next = weighted
      ? parseProgressionDraft(progressionDraft, rules)
      : { ok: true as const, value: progression };
    setErrors(result.ok ? {} : result.errors);
    setProgressionErrors(next.ok ? {} : next.errors);
    if (result.ok && next.ok) onApply(result.values, next.value);
  }

  const field = (
    key: keyof PrescriptionDraft,
    label: string,
    options: { inputMode?: "numeric" | "decimal" | "text"; placeholder?: string } = {},
  ) => (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={fid(key)} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={fid(key)}
        value={draft[key]}
        onChange={(event) => set(key)(event.target.value)}
        inputMode={options.inputMode ?? "numeric"}
        placeholder={options.placeholder}
        autoComplete="off"
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={errors[key] ? fid(`error-${key}`) : undefined}
        className={`${fieldClass} font-numeric`}
      />
      <FieldError id={fid(`error-${key}`)} message={errors[key]} />
    </div>
  );

  return (
    <Modal label={`Recepta: ${item.name}`} variant="sheet" onClose={onClose}>
      <form
        className="flex flex-col gap-5 p-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          apply();
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-lg font-semibold [overflow-wrap:anywhere]">{item.name}</h2>
            <p className="text-sm text-muted-foreground">{item.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <NumberStepper
          id={fid("sets")}
          name="sets"
          label="Serie"
          value={draft.sets}
          onChange={set("sets")}
          min={1}
          max={20}
          error={errors.sets}
        />

        {timed ? (
          field("durationS", "Czas serii (s)")
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {field("repMin", "Powtórzenia od")}
            {field("repMax", "Powtórzenia do")}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          {field("rirMin", "RIR od")}
          {field("rirMax", "RIR do")}
        </div>

        <div className="grid grid-cols-2 gap-3">
          {field("restS", "Przerwa (s)")}
          {field("tempo", "Tempo", { inputMode: "text", placeholder: "np. 3121" })}
        </div>

        {weighted
          ? field(
              "weightKg",
              item.loadType === "weight_per_hand"
                ? "Ciężar startowy na rękę (kg)"
                : item.loadType === "bodyweight_plus"
                  ? "Dociążenie startowe (kg)"
                  : "Ciężar startowy (kg)",
              { inputMode: "decimal" },
            )
          : null}

        <div className="flex flex-col gap-2">
          <label htmlFor={fid("notes")} className="text-sm font-medium">
            Uwagi do planu <span className="font-normal text-muted-foreground">(opcjonalnie)</span>
          </label>
          <textarea
            id={fid("notes")}
            value={draft.notes}
            onChange={(event) => set("notes")(event.target.value)}
            rows={2}
            maxLength={500}
            aria-invalid={errors.notes ? true : undefined}
            aria-describedby={errors.notes ? fid("error-notes") : undefined}
            className={textareaClass}
          />
          <FieldError id={fid("error-notes")} message={errors.notes} />
        </div>

        {weighted ? (
          <ProgressionFields
            draft={progressionDraft}
            onChange={setProgressionDraft}
            errors={progressionErrors}
            rules={rules}
            fid={fid}
          />
        ) : null}

        <div className="sticky bottom-0 -mx-5 -mb-5 border-t bg-card px-5 py-3">
          <button type="submit" className={saveButtonClass}>
            Gotowe
          </button>
        </div>
      </form>
    </Modal>
  );
}
