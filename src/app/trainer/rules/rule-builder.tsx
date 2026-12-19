"use client";

import {
  startTransition,
  useActionState,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { ChevronDown, ChevronUp, Plus, Trash2, X } from "lucide-react";
import {
  FieldError,
  FormMessage,
  Section,
  fieldClass,
  saveButtonClass,
} from "@/components/form-fields";
import {
  MAX_CONDITIONS,
  actionLabels,
  actions,
  appliesLabels,
  appliesValues,
  repStateLabels,
  repStates,
  rirStateLabels,
  rirStates,
  singleActions,
  unitLabels,
  units,
  type ConditionAction,
} from "@/lib/progression/conditions";
import {
  nextCondition,
  paramsFromDraft,
  type ConditionDraft,
  type RuleDraft,
} from "@/lib/rules/form";
import { cn } from "@/lib/utils";
import { saveRule, type RuleFormState } from "./actions";
import { RulePreview } from "./rule-preview";

const initialState: RuleFormState = { errors: {}, message: null };

/** Small inline select that reads as part of the sentence ("Jeżeli [powtórzenia ▾] …"). */
const chipSelectClass =
  "h-10 cursor-pointer appearance-none rounded-full border border-input bg-secondary pr-8 pl-3.5 text-sm font-semibold text-foreground outline-none hover:bg-accent focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

const iconButtonClass =
  "inline-flex size-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-30";

/**
 * Builder of a conditional rule as sentences: "Jeżeli [powtórzenia ▾] [poniżej zakresu ▾]
 * [i RIR ▾ …] to [zmniejsz ▾] ciężar o [5] [kg ▾]". Up to 4 conditions, checked in order; at most one increase and one decrease.
 */
export function RuleBuilder({ ruleId, initial }: { ruleId?: string; initial: RuleDraft }) {
  const [state, formAction, pending] = useActionState(saveRule, initialState);
  const [draft, setDraft] = useState(initial);
  const [dismissed, setDismissed] = useState<RuleFormState | null>(null);
  // Next keeps visited pages mounted but hidden (<Activity>), so ids must be unique per instance.
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;

  // Each visit starts from the saved rule: drop the draft and old messages when the page hides.
  const latest = useRef({ initial, state });
  useLayoutEffect(() => {
    latest.current = { initial, state };
  });
  useLayoutEffect(() => {
    return () => {
      setDraft(latest.current.initial);
      setDismissed(latest.current.state);
    };
  }, []);

  const visible = state === dismissed ? initialState : state;
  const errors = visible.errors;
  const { conditions } = draft;

  function setConditions(next: ConditionDraft[]) {
    setDraft((current) => ({ ...current, conditions: next }));
  }

  function updateCondition(key: string, patch: Partial<ConditionDraft>) {
    setConditions(conditions.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  }

  // Increase and decrease may each appear once: other conditions block them in the select.
  function takenBy(key: string): ConditionAction[] {
    return singleActions.filter((action) =>
      conditions.some((c) => c.key !== key && c.action === action),
    );
  }

  function move(index: number, by: -1 | 1) {
    const next = [...conditions];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item);
    setConditions(next);
  }

  return (
    <form
      // Not `action`: React resets the form after an action, which shows the selects of conditions
      // added later with their first option while the draft (and the saved rule) keep their values.
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => formAction(formData));
      }}
      className="flex flex-col gap-5"
      noValidate
    >
      {ruleId ? <input type="hidden" name="id" value={ruleId} /> : null}
      <input type="hidden" name="params" value={JSON.stringify(paramsFromDraft(draft))} />
      <FormMessage message={visible.message} />

      <div className="flex flex-col gap-2">
        <label htmlFor={fid("name")} className="text-sm font-medium text-muted-foreground">
          Nazwa reguły
        </label>
        <input
          id={fid("name")}
          name="name"
          value={draft.name}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          placeholder="np. Ostrożna progresja"
          maxLength={80}
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? fid("error-name") : undefined}
          className={cn(fieldClass, "h-14 text-lg font-semibold")}
        />
        <FieldError id={fid("error-name")} message={errors.name} />
      </div>

      <Section title="Kiedy" hint="Po każdej serii czy na początku kolejnego treningu.">
        <div role="radiogroup" aria-label="Kiedy" className="grid grid-cols-2 gap-2">
          {appliesValues.map((value) => (
            <label
              key={value}
              className={cn(
                "inline-flex h-11 cursor-pointer items-center justify-center rounded-full border px-4 text-sm transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                draft.applies === value
                  ? "border-primary bg-primary font-semibold text-primary-foreground"
                  : "border-input bg-card hover:bg-accent",
              )}
            >
              <input
                type="radio"
                name="applies"
                value={value}
                checked={draft.applies === value}
                onChange={() => setDraft({ ...draft, applies: value })}
                className="sr-only"
              />
              {appliesLabels[value]}
            </label>
          ))}
        </div>
        <FieldError id={fid("error-applies")} message={errors.applies} />
      </Section>

      <Section
        title="Warunki"
        hint="Sprawdzane po kolei, działa pierwszy pasujący. Gdy żaden nie pasuje, ciężar zostaje. Najwyżej jeden warunek „zwiększ” i jeden „zmniejsz”."
      >
        <ol className="flex flex-col gap-3">
          {conditions.map((condition, index) => (
            <ConditionCard
              key={condition.key}
              index={index}
              condition={condition}
              taken={takenBy(condition.key)}
              error={errors.condition?.[index]}
              errorId={fid(`error-condition-${index}`)}
              onChange={(patch) => updateCondition(condition.key, patch)}
              onUp={index > 0 ? () => move(index, -1) : undefined}
              onDown={index < conditions.length - 1 ? () => move(index, 1) : undefined}
              onRemove={
                conditions.length > 1
                  ? () => setConditions(conditions.filter((c) => c.key !== condition.key))
                  : undefined
              }
            />
          ))}
        </ol>
        <FieldError id={fid("error-conditions")} message={errors.conditions} />
        {conditions.length < MAX_CONDITIONS ? (
          <button
            type="button"
            onClick={() => setConditions([...conditions, nextCondition(conditions)])}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-dashed border-input text-sm font-medium transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <Plus aria-hidden className="size-4" />
            Dodaj warunek
          </button>
        ) : (
          <p className="text-sm text-muted-foreground">
            Reguła może mieć najwyżej {MAX_CONDITIONS} warunki.
          </p>
        )}
      </Section>

      <RulePreview draft={draft} />

      <div className="sticky bottom-0 -mx-5 border-t border-border bg-background/95 px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] backdrop-blur">
        <button type="submit" disabled={pending} className={saveButtonClass}>
          {pending ? "Zapisuję…" : "Zapisz regułę"}
        </button>
      </div>
    </form>
  );
}

function ConditionCard({
  index,
  condition,
  taken,
  error,
  errorId,
  onChange,
  onUp,
  onDown,
  onRemove,
}: {
  index: number;
  condition: ConditionDraft;
  /** Actions another condition already uses. */
  taken: ConditionAction[];
  error?: string;
  errorId: string;
  onChange: (patch: Partial<ConditionDraft>) => void;
  onUp?: () => void;
  onDown?: () => void;
  onRemove?: () => void;
}) {
  const n = index + 1;
  const label = (what: string) => `Warunek ${n}: ${what}`;
  const invalid = error ? true : undefined;
  const describedBy = error ? errorId : undefined;

  return (
    <li
      aria-label={`Warunek ${n}`}
      className={cn(
        "flex flex-col gap-3 rounded-card border bg-card p-4",
        error && "border-destructive/60",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex size-7 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-muted-foreground">
          {n}
        </span>
        <div className="flex items-center">
          <button
            type="button"
            onClick={onUp}
            disabled={!onUp}
            aria-label={label("przesuń w górę")}
            className={iconButtonClass}
          >
            <ChevronUp aria-hidden className="size-5" />
          </button>
          <button
            type="button"
            onClick={onDown}
            disabled={!onDown}
            aria-label={label("przesuń w dół")}
            className={iconButtonClass}
          >
            <ChevronDown aria-hidden className="size-5" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            disabled={!onRemove}
            aria-label={label("usuń")}
            className={cn(iconButtonClass, "hover:text-destructive")}
          >
            <Trash2 aria-hidden className="size-4" />
          </button>
        </div>
      </div>

      <Clause keyword="Jeżeli">
        <span>powtórzenia</span>
        <ChipSelect
          value={condition.reps}
          onChange={(event) => onChange({ reps: event.target.value as ConditionDraft["reps"] })}
          aria-label={label("powtórzenia")}
          aria-invalid={invalid}
          aria-describedby={describedBy}
        >
          <option value="">dowolne</option>
          {repStates.map((value) => (
            <option key={value} value={value}>
              {repStateLabels[value]}
            </option>
          ))}
        </ChipSelect>
        {condition.rir ? (
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-2">
            <span>i RIR</span>
            <ChipSelect
              value={condition.rir}
              onChange={(event) =>
                onChange({ rir: event.target.value as NonNullable<ConditionDraft["rir"]> })
              }
              aria-label={label("RIR")}
            >
              {rirStates.map((value) => (
                <option key={value} value={value}>
                  {rirStateLabels[value]}
                </option>
              ))}
            </ChipSelect>
            <button
              type="button"
              onClick={() => onChange({ rir: null })}
              aria-label={label("usuń RIR")}
              className={cn(iconButtonClass, "size-8")}
            >
              <X aria-hidden className="size-4" />
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => onChange({ rir: "at_target" })}
            aria-label={label("dodaj RIR")}
            className="inline-flex h-10 items-center gap-1 rounded-full border border-dashed border-input px-3.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <Plus aria-hidden className="size-3.5" />i RIR
          </button>
        )}
      </Clause>

      <Clause keyword="To">
        <ChipSelect
          value={condition.action}
          onChange={(event) => onChange({ action: event.target.value as ConditionDraft["action"] })}
          aria-label={label("akcja")}
        >
          {actions.map((value) => (
            <option key={value} value={value} disabled={taken.includes(value)}>
              {actionLabels[value]}
            </option>
          ))}
        </ChipSelect>
        <span>ciężar</span>
        {condition.action === "keep" ? null : (
          <>
            <span>o</span>
            <input
              value={condition.amount}
              onChange={(event) => onChange({ amount: event.target.value })}
              inputMode="decimal"
              aria-label={label("wartość")}
              aria-invalid={invalid}
              aria-describedby={describedBy}
              className="h-10 w-16 rounded-full border border-input bg-field px-3 text-center text-sm font-semibold outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive"
            />
            <ChipSelect
              value={condition.unit}
              onChange={(event) => onChange({ unit: event.target.value as ConditionDraft["unit"] })}
              aria-label={label("jednostka")}
            >
              {units.map((value) => (
                <option key={value} value={value}>
                  {unitLabels[value]}
                </option>
              ))}
            </ChipSelect>
          </>
        )}
      </Clause>

      <FieldError id={errorId} message={error} />
    </li>
  );
}

function Clause({ keyword, children }: { keyword: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="w-12 shrink-0 pt-2.5 text-xs font-semibold tracking-wide text-primary uppercase">
        {keyword}
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-2 text-sm">
        {children}
      </div>
    </div>
  );
}

function ChipSelect(props: ComponentProps<"select">) {
  return (
    <span className="relative inline-flex">
      <select {...props} className={chipSelectClass} />
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
    </span>
  );
}
