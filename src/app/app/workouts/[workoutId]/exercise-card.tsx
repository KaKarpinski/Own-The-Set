"use client";

import { Check, History, Lightbulb, MoreHorizontal, NotebookPen, Plus, X } from "lucide-react";
import type { RuleInput } from "@/lib/progression/types";
import {
  displayedValues,
  exerciseProgress,
  guidelineText,
  isRemovable,
  rirTargetText,
  rirTargetValue,
  rowLabel,
  suggestionFor,
  type ExerciseState,
  type SetRow,
} from "@/lib/workout/session";
import type { SetKind } from "@/lib/workout/types";
import { cn } from "@/lib/utils";

export type CardActions = {
  toggle(exerciseId: string, row: SetRow): void;
  type(
    exerciseId: string,
    rowId: string,
    field: "weight" | "reps" | "duration",
    value: string,
  ): void;
  rir(exerciseId: string, rowId: string, value: number): void;
  add(exerciseId: string, kind: SetKind): void;
  remove(exerciseId: string, rowId: string): void;
  restore(exerciseId: string): void;
  open(type: "notes" | "history" | "options", exerciseId: string): void;
};

const RIR_COLORS = ["bg-rir-1", "bg-rir-2", "bg-rir-3", "bg-rir-4", "bg-rir-5"];
const RIR_CHOICES = [0, 1, 2, 3, 4];

const pillClass =
  "inline-flex h-9 items-center gap-1.5 rounded-full border border-input bg-secondary px-3.5 text-[13px] font-medium hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

type Columns = { reps: "reps" | "duration"; weight: "kg" | "plus" | null };

function columnsOf(exercise: ExerciseState): Columns {
  switch (exercise.exercise.loadType) {
    case "time":
      return { reps: "duration", weight: null };
    case "bodyweight":
      return { reps: "reps", weight: null };
    case "bodyweight_plus":
      return { reps: "reps", weight: "plus" };
    default:
      return { reps: "reps", weight: "kg" };
  }
}

export function ExerciseCard({
  exercise,
  badge,
  rule,
  rowErrors,
  actions,
}: {
  exercise: ExerciseState;
  badge: string;
  rule: RuleInput | null;
  rowErrors: Record<string, string>;
  actions: CardActions;
}) {
  const name = exercise.exercise.name;

  if (exercise.status === "skipped") {
    return (
      <article
        aria-label={name}
        className="flex items-center gap-3 rounded-card border border-border bg-card/60 p-3.5"
      >
        <Badge text={badge} muted />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-muted-foreground line-through">{name}</h2>
          <p className="text-[13px] text-muted-foreground">Pominięte</p>
        </div>
        <button type="button" onClick={() => actions.restore(exercise.id)} className={pillClass}>
          Przywróć
        </button>
      </article>
    );
  }

  const columns = columnsOf(exercise);
  const grid = columns.weight
    ? "grid-cols-[44px_30px_minmax(0,1fr)_minmax(0,1fr)_58px]"
    : "grid-cols-[44px_30px_minmax(0,1fr)_58px]";
  const suggestion = suggestionFor(exercise, rule);
  const progress = exerciseProgress(exercise);
  const hasPendingWorking = exercise.rows.some((r) => !r.done && r.kind === "working");
  const target = rirTargetValue(exercise);
  const targetText = rirTargetText(exercise);

  return (
    <article
      aria-label={name}
      className="flex flex-col gap-3 rounded-card border border-border bg-card p-3.5"
    >
      <div className="flex items-start gap-3">
        <Badge text={badge} />
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] leading-[22px] font-semibold">{name}</h2>
          {exercise.plannedName ? (
            <p className="mt-0.5 text-[13px] text-primary">Zamiast: {exercise.plannedName}</p>
          ) : null}
          <p className="mt-0.5 text-[13px] leading-[18px] text-muted-foreground">
            {guidelineText(exercise)}
          </p>
        </div>
        <span className="pt-0.5 font-numeric text-sm font-semibold text-muted-foreground">
          {progress.done}/{progress.planned}
        </span>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => actions.open("notes", exercise.id)}
          aria-label={`Notatki: ${name}`}
          className={pillClass}
        >
          <NotebookPen aria-hidden className="size-[15px]" />
          Notatki
          {exercise.note ? (
            <span aria-hidden className="size-[7px] rounded-full bg-primary" />
          ) : null}
        </button>
        <button
          type="button"
          onClick={() => actions.open("history", exercise.id)}
          aria-label={`Historia: ${name}`}
          className={pillClass}
        >
          <History aria-hidden className="size-[15px]" />
          Historia
        </button>
        <button
          type="button"
          onClick={() => actions.open("options", exercise.id)}
          aria-label={`Więcej: ${name}`}
          className={cn(pillClass, "ml-auto w-9 justify-center px-0")}
        >
          <MoreHorizontal aria-hidden className="size-4" />
        </button>
      </div>

      <div className="flex flex-col gap-1" role="table" aria-label={`Serie: ${name}`}>
        <div
          role="row"
          className={cn(
            "grid items-center gap-2 px-1.5 text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase",
            grid,
          )}
        >
          <span role="columnheader">Zalicz</span>
          <span role="columnheader">Seria</span>
          <span role="columnheader" className="text-center">
            {columns.reps === "duration" ? "Czas s" : "Powt."}
          </span>
          {columns.weight ? (
            <span role="columnheader" className="text-center">
              {columns.weight === "plus" ? "+Kg" : "Kg"}
            </span>
          ) : null}
          <span role="columnheader" className="text-center">
            RIR
          </span>
        </div>

        {exercise.rows.map((row) => {
          const label = rowLabel(exercise, row.id);
          const where = `seria ${label}, ${name}`;
          const shown = displayedValues(row, suggestion);
          const removable = isRemovable(exercise, row.id);
          const error = rowErrors[row.id];
          const inputClass = cn(
            "h-11 w-full rounded-field border text-center font-numeric text-[17px] font-semibold outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
            row.done ? "border-transparent bg-transparent" : "border-input bg-field",
            "text-foreground placeholder:text-suggested",
          );
          // A suggestion is a placeholder, so the first key press replaces it instead of appending.
          const field = (value: string) =>
            shown.suggested ? { value: "", placeholder: value } : { value };
          return (
            <div key={row.id} className="flex flex-col gap-1">
              <div
                role="row"
                className={cn(
                  "grid items-center gap-2 rounded-xl px-1.5 py-[5px]",
                  grid,
                  row.done && "bg-primary-tint",
                )}
              >
                <span role="cell">
                  <button
                    type="button"
                    onClick={() => actions.toggle(exercise.id, row)}
                    aria-label={row.done ? `Cofnij zaliczenie: ${where}` : `Zalicz: ${where}`}
                    aria-pressed={row.done}
                    className={cn(
                      "inline-flex size-10 items-center justify-center rounded-full focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                      row.done
                        ? "bg-primary text-primary-foreground"
                        : "border-[1.5px] border-[#4A4D3F] text-[#5A5D50] hover:border-primary hover:text-primary",
                    )}
                  >
                    <Check aria-hidden className="size-5" strokeWidth={3} />
                  </button>
                </span>
                <span
                  role="cell"
                  className={cn(
                    "font-numeric text-[15px] font-semibold",
                    row.kind === "warmup" ? "text-warmup" : "text-foreground",
                  )}
                >
                  {label}
                </span>
                <span role="cell">
                  <input
                    {...field(columns.reps === "duration" ? shown.duration : shown.reps)}
                    onChange={(event) =>
                      actions.type(exercise.id, row.id, columns.reps, event.target.value)
                    }
                    readOnly={row.done}
                    inputMode="numeric"
                    aria-label={
                      columns.reps === "duration"
                        ? `Czas w sekundach, ${where}`
                        : `Powtórzenia, ${where}`
                    }
                    aria-invalid={error ? true : undefined}
                    className={inputClass}
                  />
                </span>
                {columns.weight ? (
                  <span role="cell">
                    <input
                      {...field(shown.weight)}
                      onChange={(event) =>
                        actions.type(exercise.id, row.id, "weight", event.target.value)
                      }
                      readOnly={row.done}
                      inputMode="decimal"
                      aria-label={
                        columns.weight === "plus"
                          ? `Dodatkowy ciężar w kg, ${where}`
                          : `Ciężar w kg, ${where}`
                      }
                      aria-invalid={error ? true : undefined}
                      className={inputClass}
                    />
                  </span>
                ) : null}
                <span role="cell" className="flex flex-col items-center gap-[5px]">
                  {removable ? (
                    <button
                      type="button"
                      onClick={() => actions.remove(exercise.id, row.id)}
                      aria-label={`Usuń: ${where}`}
                      className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      <X aria-hidden className="size-4" />
                    </button>
                  ) : row.kind === "warmup" ? (
                    <span className="font-numeric text-[15px] font-semibold text-[#6C6E64]">–</span>
                  ) : row.done && row.rir !== null ? (
                    <span className="font-numeric text-[15px] font-semibold">
                      {row.rir >= 4 ? "4+" : row.rir}
                    </span>
                  ) : targetText !== null ? (
                    <>
                      <span
                        className={cn(
                          "font-numeric text-[15px] font-semibold",
                          row.done && "text-muted-foreground",
                        )}
                        title="RIR docelowe od trenera"
                      >
                        {targetText}
                      </span>
                      {target !== null ? <RirScale target={target} /> : null}
                    </>
                  ) : (
                    <span className="font-numeric text-[15px] text-muted-foreground">–</span>
                  )}
                </span>
              </div>

              {row.done && row.kind === "working" ? (
                <div
                  role="group"
                  aria-label={`Ile powtórzeń w zapasie (RIR), ${where}`}
                  className="flex items-center gap-1.5 pl-[50px]"
                >
                  <span className="mr-1 text-xs whitespace-nowrap text-muted-foreground">
                    W zapasie
                  </span>
                  {RIR_CHOICES.map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => actions.rir(exercise.id, row.id, value)}
                      aria-pressed={row.rir === value}
                      aria-label={`RIR ${value === 4 ? "4 lub więcej" : value}`}
                      className={cn(
                        "inline-flex h-8 min-w-8 items-center justify-center rounded-full border px-2 font-numeric text-sm font-semibold focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                        row.rir === value
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input bg-secondary hover:bg-accent",
                      )}
                    >
                      {value === 4 ? "4+" : value}
                    </button>
                  ))}
                </div>
              ) : null}

              {error ? (
                <p role="alert" className="pl-[52px] text-sm text-destructive">
                  {error}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => actions.add(exercise.id, "warmup")}
          aria-label={`Dodaj rozgrzewkę: ${name}`}
          className={cn(pillClass, "text-warmup")}
        >
          <Plus aria-hidden className="size-3.5" />
          Rozgrzewka
        </button>
        <button
          type="button"
          onClick={() => actions.add(exercise.id, "working")}
          aria-label={`Dodaj serię: ${name}`}
          className={pillClass}
        >
          <Plus aria-hidden className="size-3.5" />
          Seria
        </button>
      </div>

      {suggestion && hasPendingWorking ? (
        <p className="flex gap-2 rounded-xl bg-secondary px-3 py-2.5 text-[13px] leading-[18px]">
          <Lightbulb aria-hidden className="mt-px size-4 shrink-0 text-primary" />
          <span>
            <span className="text-muted-foreground">Podpowiedź: </span>
            {suggestion.reason}
          </span>
        </p>
      ) : null}
    </article>
  );
}

function Badge({ text, muted = false }: { text: string; muted?: boolean }) {
  return (
    <div
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#26281F] font-numeric text-[15px] font-bold",
        muted ? "text-muted-foreground" : "text-primary",
      )}
    >
      {text}
    </div>
  );
}

/** Five segments: the fewer reps in reserve, the closer to failure (more segments lit). */
function RirScale({ target }: { target: number }) {
  const filled = 5 - Math.min(4, target);
  return (
    <span aria-hidden className="flex gap-0.5">
      {RIR_COLORS.map((color, index) => (
        <span
          key={color}
          className={cn("h-1 w-2 rounded-full", index < filled ? color : "bg-rir-empty")}
        />
      ))}
    </span>
  );
}
