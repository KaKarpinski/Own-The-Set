"use client";

import { Minus, Plus } from "lucide-react";
import { FieldError } from "@/components/form-fields";

const stepButton =
  "inline-flex size-12 shrink-0 items-center justify-center rounded-field border border-input bg-secondary hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-40";

/** Controlled number field with − / + buttons (big touch targets for the phone). */
export function NumberStepper({
  id,
  name,
  label,
  value,
  onChange,
  min,
  max,
  error,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  min: number;
  max: number;
  error?: string;
}) {
  const number = Number(value);

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="flex gap-1.5">
        <button
          type="button"
          aria-label={`${label}: mniej`}
          disabled={!(number > min)}
          onClick={() => onChange(String(Math.max(min, Math.floor(number) - 1)))}
          className={stepButton}
        >
          <Minus aria-hidden className="size-4" />
        </button>
        <input
          id={id}
          name={name}
          inputMode="numeric"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="h-12 w-full min-w-0 rounded-field border border-input bg-field text-center font-numeric text-lg font-semibold outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive"
        />
        <button
          type="button"
          aria-label={`${label}: więcej`}
          disabled={!(number < max)}
          onClick={() => onChange(String(Math.min(max, Math.floor(number) + 1)))}
          className={stepButton}
        >
          <Plus aria-hidden className="size-4" />
        </button>
      </div>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}
