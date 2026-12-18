"use client";

import { useActionState, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { FieldError, FormMessage, fieldClass, saveButtonClass } from "@/components/form-fields";
import { planStatusLabels, planStatuses, type PlanStatus } from "@/lib/plans/format";
import type { ActivePlanName, AthleteOption } from "@/lib/plans/queries";
import { cn } from "@/lib/utils";
import { savePlanSettings, type PlanFormState } from "./actions";

const initialState: PlanFormState = { errors: {}, message: null, saved: false };

type Values = { name: string; athleteId: string; startsOn: string; status: PlanStatus };

const statusHints: Record<PlanStatus, string> = {
  draft: "Widzisz go tylko Ty.",
  active: "Podopieczny widzi plan i trenuje według niego.",
  archived: "Plan zakończony, zostaje w historii.",
};

/** Collapsible plan settings: name, athlete, start date and status. */
export function PlanSettingsForm({
  planId,
  initial,
  athletes,
  activePlans,
}: {
  planId: string;
  initial: Values;
  athletes: AthleteOption[];
  /** The trainer's other active plans; activating this one archives the athlete's. */
  activePlans: ActivePlanName[];
}) {
  const [state, formAction, pending] = useActionState(savePlanSettings, initialState);
  // Controlled fields: React resets uncontrolled ones after every action, also on errors.
  const [values, setValues] = useState(initial);
  const [dismissed, setDismissed] = useState<PlanFormState | null>(null);
  // Next keeps visited pages mounted but hidden (<Activity>), so ids must be unique per instance.
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;

  // Once the page is left, go back to the saved values and hide the last submit's messages.
  const latest = useRef({ state, initial });
  useLayoutEffect(() => {
    latest.current = { state, initial };
  });
  useLayoutEffect(() => {
    return () => {
      setValues(latest.current.initial);
      setDismissed(latest.current.state);
    };
  }, []);
  const visible = state === dismissed ? initialState : state;
  const errors = visible.errors;

  const replaced =
    values.status === "active"
      ? activePlans.find((p) => p.athleteId === values.athleteId)
      : undefined;

  const set = <K extends keyof Values>(key: K, value: Values[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  return (
    <details className="group rounded-card border bg-card">
      <summary className="flex h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-card px-5 font-semibold focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
        Ustawienia planu
        <ChevronDown
          aria-hidden
          className="size-5 text-muted-foreground transition-transform group-open:rotate-180"
        />
      </summary>

      <form action={formAction} className="flex flex-col gap-5 px-5 pb-5" noValidate>
        <input type="hidden" name="id" value={planId} />
        <FormMessage message={visible.message} />

        <div className="flex flex-col gap-2">
          <label htmlFor={fid("name")} className="text-sm font-medium">
            Nazwa planu
          </label>
          <input
            id={fid("name")}
            name="name"
            value={values.name}
            onChange={(event) => set("name", event.target.value)}
            maxLength={120}
            autoComplete="off"
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? fid("error-name") : undefined}
            className={fieldClass}
          />
          <FieldError id={fid("error-name")} message={errors.name} />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor={fid("athlete")} className="text-sm font-medium">
            Podopieczny
          </label>
          <select
            id={fid("athlete")}
            name="athlete_id"
            value={values.athleteId}
            onChange={(event) => set("athleteId", event.target.value)}
            aria-invalid={errors.athlete_id ? true : undefined}
            aria-describedby={errors.athlete_id ? fid("error-athlete") : undefined}
            className={fieldClass}
          >
            {athletes.map((athlete) => (
              <option key={athlete.id} value={athlete.id}>
                {athlete.name}
              </option>
            ))}
          </select>
          <FieldError id={fid("error-athlete")} message={errors.athlete_id} />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor={fid("starts-on")} className="text-sm font-medium">
            Data startu <span className="font-normal text-muted-foreground">(opcjonalnie)</span>
          </label>
          <input
            id={fid("starts-on")}
            name="starts_on"
            type="date"
            value={values.startsOn}
            onChange={(event) => set("startsOn", event.target.value)}
            aria-invalid={errors.starts_on ? true : undefined}
            aria-describedby={errors.starts_on ? fid("error-starts-on") : undefined}
            className={`${fieldClass} [color-scheme:dark]`}
          />
          <FieldError id={fid("error-starts-on")} message={errors.starts_on} />
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Status</legend>
          <div className="flex flex-wrap gap-2">
            {planStatuses.map((status) => (
              <label
                key={status}
                className={cn(
                  "inline-flex h-11 cursor-pointer items-center rounded-full border px-4 text-sm transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                  values.status === status
                    ? "border-primary bg-primary font-semibold text-primary-foreground"
                    : "border-input bg-background hover:bg-accent",
                )}
              >
                <input
                  type="radio"
                  name="status"
                  value={status}
                  checked={values.status === status}
                  onChange={() => set("status", status)}
                  className="sr-only"
                />
                {planStatusLabels[status]}
              </label>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">{statusHints[values.status]}</p>
          {replaced ? (
            <p className="rounded-field bg-primary-tint px-3 py-2 text-sm text-primary">
              Plan „{replaced.name}” tego podopiecznego zostanie zarchiwizowany. Podopieczny ma
              tylko jeden aktywny plan.
            </p>
          ) : null}
          <FieldError id={fid("error-status")} message={errors.status} />
        </fieldset>

        <button type="submit" disabled={pending} className={saveButtonClass}>
          {pending ? "Zapisuję…" : "Zapisz ustawienia"}
        </button>
        <p role="status" className="text-center text-sm text-primary empty:hidden">
          {visible.saved && !pending ? "Zapisano." : ""}
        </p>
      </form>
    </details>
  );
}
