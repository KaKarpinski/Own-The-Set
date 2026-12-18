"use client";

import { useActionState, useId, useLayoutEffect, useRef, useState } from "react";
import { FieldError, FormMessage, fieldClass, saveButtonClass } from "@/components/form-fields";
import { dayLabels } from "@/lib/plans/format";
import type { AthleteOption } from "@/lib/plans/queries";
import { createPlan, type PlanFormState } from "../actions";
import { NumberStepper } from "../number-stepper";

const initialState: PlanFormState = { errors: {}, message: null, saved: false };

/** New plan: name, athlete, optional start date, number of weeks and days per week. */
export function NewPlanForm({ athletes }: { athletes: AthleteOption[] }) {
  const empty = {
    name: "",
    athleteId: athletes.length === 1 ? athletes[0].id : "",
    startsOn: "",
    weeks: "4",
    days: "4",
  };
  const [state, formAction, pending] = useActionState(createPlan, initialState);
  // Controlled fields: React resets uncontrolled ones after every action, also on errors.
  const [values, setValues] = useState(empty);
  const [dismissed, setDismissed] = useState<PlanFormState | null>(null);
  // Next keeps visited pages mounted but hidden (<Activity>), so ids must be unique per instance.
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;

  // Every visit starts with an empty form.
  const latest = useRef({ state, empty });
  useLayoutEffect(() => {
    latest.current = { state, empty };
  });
  useLayoutEffect(() => {
    return () => {
      setValues(latest.current.empty);
      setDismissed(latest.current.state);
    };
  }, []);
  const visible = state === dismissed ? initialState : state;
  const errors = visible.errors;

  const set = (key: keyof typeof empty) => (value: string) =>
    setValues((current) => ({ ...current, [key]: value }));
  const dayCount = Math.min(Math.max(Math.floor(Number(values.days)) || 1, 1), 7);

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <FormMessage message={visible.message} />

      <div className="flex flex-col gap-2">
        <label htmlFor={fid("name")} className="text-sm font-medium text-muted-foreground">
          Nazwa planu
        </label>
        <input
          id={fid("name")}
          name="name"
          value={values.name}
          onChange={(event) => set("name")(event.target.value)}
          placeholder="np. Blok siłowy, styczeń"
          maxLength={120}
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? fid("error-name") : undefined}
          className={`${fieldClass} h-14 text-lg font-semibold`}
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
          onChange={(event) => set("athleteId")(event.target.value)}
          aria-invalid={errors.athlete_id ? true : undefined}
          aria-describedby={errors.athlete_id ? fid("error-athlete") : undefined}
          className={fieldClass}
        >
          {athletes.length > 1 ? <option value="">Wybierz podopiecznego</option> : null}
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
          onChange={(event) => set("startsOn")(event.target.value)}
          aria-invalid={errors.starts_on ? true : undefined}
          aria-describedby={errors.starts_on ? fid("error-starts-on") : undefined}
          className={`${fieldClass} [color-scheme:dark]`}
        />
        <FieldError id={fid("error-starts-on")} message={errors.starts_on} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <NumberStepper
          id={fid("weeks")}
          name="weeks"
          label="Tygodnie"
          value={values.weeks}
          onChange={set("weeks")}
          min={1}
          max={52}
          error={errors.weeks}
        />
        <NumberStepper
          id={fid("days")}
          name="days"
          label="Dni w tygodniu"
          value={values.days}
          onChange={set("days")}
          min={1}
          max={7}
          error={errors.days}
        />
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">
        Dni: {dayLabels(dayCount).join(", ")}. Ćwiczenia dodasz w edytorze dnia.
      </p>

      <button type="submit" disabled={pending} className={saveButtonClass}>
        {pending ? "Tworzę…" : "Utwórz plan"}
      </button>
    </form>
  );
}
