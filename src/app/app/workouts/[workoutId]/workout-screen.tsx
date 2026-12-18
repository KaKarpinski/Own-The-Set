"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, LoaderCircle, X } from "lucide-react";
import { newId } from "@/lib/ids";
import { prescriptionBadges } from "@/lib/plans/format";
import { createClient } from "@/lib/supabase/client";
import { loadExerciseHistory } from "@/lib/workout/history";
import { finishWorkout, runEffect } from "@/lib/workout/persist";
import {
  addRow,
  completeRow,
  exerciseProgress,
  initSession,
  nextUpText,
  removeRow,
  sessionProgress,
  setNote,
  setRir,
  setRowField,
  setSkipped,
  substitute,
  uncompleteRow,
  type Change,
  type Effect,
  type ExerciseState,
  type SessionState,
} from "@/lib/workout/session";
import type { ExerciseInfo, WorkoutData } from "@/lib/workout/types";
import { cn } from "@/lib/utils";
import { ExerciseCard, type CardActions } from "./exercise-card";
import { FinishSheet, HistorySheet, NotesSheet, OptionsSheet, SubstituteSheet } from "./sheets";
import { formatDuration } from "./time";

type SaveState = "saved" | "saving" | "error";
type Sheet = {
  type: "notes" | "history" | "options" | "substitute" | "finish";
  exerciseId?: string;
};

/**
 * The athlete's workout, after the prototype (docs/ui-references.md): header with the day, time
 * and what is next, exercise cards with the set table, "Zakończ trening" at the bottom.
 * Changes are saved in the background, in order; a failed save can be retried.
 */
export function WorkoutScreen({
  workout,
  library,
}: {
  workout: WorkoutData;
  library: ExerciseInfo[];
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [state, setState] = useState<SessionState>(() => initSession(workout, newId));
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const queue = useRef<Effect[]>([]);
  const running = useRef<Promise<boolean> | null>(null);

  const startedAt = useMemo(() => new Date(workout.startedAt).getTime(), [workout.startedAt]);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(first);
      clearInterval(tick);
    };
  }, []);

  /** Saves queued changes one by one; resolves false when one fails (it stays queued). */
  function drain(): Promise<boolean> {
    if (running.current) return running.current;
    setSaveState("saving");
    running.current = (async () => {
      while (queue.current.length > 0) {
        try {
          await runEffect(supabase, queue.current[0]);
          queue.current.shift();
        } catch {
          setSaveState("error");
          return false;
        }
      }
      setSaveState("saved");
      return true;
    })().finally(() => {
      running.current = null;
    });
    return running.current;
  }

  function apply(change: Change) {
    setState(change.state);
    if (change.effects.length === 0) return;
    queue.current.push(...change.effects);
    void drain();
  }

  function clearRowError(rowId: string) {
    setRowErrors((errors) => {
      if (!(rowId in errors)) return errors;
      const next = { ...errors };
      delete next[rowId];
      return next;
    });
  }

  const actions: CardActions = {
    toggle(exerciseId, row) {
      if (row.done) {
        apply(uncompleteRow(state, exerciseId, row.id));
        return;
      }
      const result = completeRow(state, exerciseId, row.id);
      if ("error" in result) {
        setRowErrors((errors) => ({ ...errors, [row.id]: result.error }));
        return;
      }
      clearRowError(row.id);
      apply(result);
    },
    type(exerciseId, rowId, field, value) {
      clearRowError(rowId);
      setState(setRowField(state, exerciseId, rowId, field, value));
    },
    rir(exerciseId, rowId, value) {
      apply(setRir(state, exerciseId, rowId, value));
    },
    add(exerciseId, kind) {
      setState(addRow(state, exerciseId, kind, newId));
    },
    remove(exerciseId, rowId) {
      clearRowError(rowId);
      setState(removeRow(state, exerciseId, rowId));
    },
    restore(exerciseId) {
      apply(setSkipped(state, exerciseId, false));
    },
    open(type, exerciseId) {
      setSheet({ type, exerciseId });
    },
  };

  const progress = sessionProgress(state);
  const groups = groupBySuperset(state.exercises);
  const badges = prescriptionBadges(
    state.exercises.map((e) => ({ supersetGroup: e.prescription.supersetGroup })),
  );
  const sheetExercise = state.exercises.find((e) => e.id === sheet?.exerciseId);
  const elapsed = now === null ? null : formatDuration((now - startedAt) / 1000);

  async function finish() {
    setFinishing(true);
    setFinishError(null);
    const saved = await drain();
    try {
      if (!saved) throw new Error("unsaved");
      await finishWorkout(supabase, workout.id, new Date().toISOString());
      router.refresh();
    } catch {
      setFinishError("Nie udało się zakończyć treningu. Sprawdź połączenie i spróbuj ponownie.");
      setFinishing(false);
    }
  }

  async function pickSubstitute(exerciseId: string, replacement: ExerciseInfo) {
    let history: Awaited<ReturnType<typeof loadExerciseHistory>> | null = null;
    try {
      history = await loadExerciseHistory(
        supabase,
        workout.athleteId,
        [replacement.id],
        workout.id,
      );
    } catch {
      history = null;
    }
    apply(substitute(state, exerciseId, replacement, history?.get(replacement.id) ?? [], newId));
    setSheet(null);
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col">
      <header className="sticky top-0 z-10 flex flex-col gap-2.5 border-b border-secondary bg-background/95 px-4 pt-3 pb-3.5 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/app"
            aria-label="Wyjdź z treningu"
            className="inline-flex size-11 items-center justify-center rounded-full border border-input text-foreground hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <X aria-hidden className="size-[18px]" />
          </Link>
          <div className="text-center">
            <h1 className="text-sm font-semibold">
              {workout.weekNo !== null
                ? `Tydzień ${workout.weekNo} · Dzień ${workout.dayLabel}`
                : "Trening"}
            </h1>
            <p className="text-xs text-muted-foreground tabular-nums">
              trening {elapsed ?? "–:––"}
            </p>
          </div>
          <SaveIndicator state={saveState} onRetry={() => void drain()} />
        </div>
        <p className="text-center text-[13px] leading-[18px] text-[#C9CBC0]" aria-live="polite">
          {nextUpText(state)}
        </p>
        <div className="flex gap-1" aria-hidden>
          {state.exercises
            .filter((e) => e.status !== "skipped")
            .map((exercise) => {
              const p = exerciseProgress(exercise);
              return (
                <div
                  key={exercise.id}
                  className={cn(
                    "h-1 flex-1 rounded-full",
                    p.done >= p.planned
                      ? "bg-primary"
                      : p.done > 0
                        ? "bg-primary-partial"
                        : "bg-[#26281F]",
                  )}
                />
              );
            })}
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-3.5 px-4 pt-3.5 pb-4">
        {groups.map((group) =>
          group.supersetGroup ? (
            <section
              key={group.items[0].id}
              aria-label={`Superseria ${group.supersetGroup}`}
              className="flex flex-col gap-2.5 rounded-[24px] border-[1.5px] border-dashed border-[#4A4D3F] p-2.5"
            >
              <div className="flex items-baseline justify-between px-1.5 pt-0.5">
                <span className="text-xs font-bold tracking-[0.08em] text-primary uppercase">
                  Superseria {group.supersetGroup}
                </span>
                <span className="text-xs text-muted-foreground">
                  {group.items.map((e) => badges[state.exercises.indexOf(e)]).join(" → ")}
                </span>
              </div>
              {group.items.map((exercise) => (
                <ExerciseCard
                  key={exercise.id}
                  exercise={exercise}
                  badge={badges[state.exercises.indexOf(exercise)]}
                  rule={state.rule}
                  rowErrors={rowErrors}
                  actions={actions}
                />
              ))}
            </section>
          ) : (
            <ExerciseCard
              key={group.items[0].id}
              exercise={group.items[0]}
              badge={badges[state.exercises.indexOf(group.items[0])]}
              rule={state.rule}
              rowErrors={rowErrors}
              actions={actions}
            />
          ),
        )}
        <p className="mt-1 text-center text-xs leading-[17px] text-[#8E9086]">
          Szare liczby to podpowiedź. Wpisz swoje albo od razu zalicz serię.
        </p>
      </main>

      <footer className="sticky bottom-0 border-t border-secondary bg-background/95 px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] backdrop-blur">
        <button
          type="button"
          onClick={() => {
            setFinishError(null);
            setSheet({ type: "finish" });
          }}
          className="h-13 w-full rounded-[14px] border border-[#3A3D31] bg-card text-base font-semibold hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          Zakończ trening · {progress.done}/{progress.planned} serii
        </button>
      </footer>

      {sheet?.type === "notes" && sheetExercise ? (
        <NotesSheet
          exercise={sheetExercise}
          onClose={(note) => {
            apply(setNote(state, sheetExercise.id, note));
            setSheet(null);
          }}
        />
      ) : null}
      {sheet?.type === "history" && sheetExercise ? (
        <HistorySheet exercise={sheetExercise} onClose={() => setSheet(null)} />
      ) : null}
      {sheet?.type === "options" && sheetExercise ? (
        <OptionsSheet
          exercise={sheetExercise}
          onSubstitute={() => setSheet({ type: "substitute", exerciseId: sheetExercise.id })}
          onSkip={() => {
            apply(setSkipped(state, sheetExercise.id, true));
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet?.type === "substitute" && sheetExercise ? (
        <SubstituteSheet
          exercise={sheetExercise}
          library={library}
          onPick={(replacement) => pickSubstitute(sheetExercise.id, replacement)}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet?.type === "finish" ? (
        <FinishSheet
          done={progress.done}
          planned={progress.planned}
          elapsed={elapsed}
          pending={finishing}
          error={finishError}
          onConfirm={finish}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </div>
  );
}

function groupBySuperset(exercises: ExerciseState[]) {
  const groups: { supersetGroup: string | null; items: ExerciseState[] }[] = [];
  for (const exercise of exercises) {
    const group = exercise.prescription.supersetGroup;
    const last = groups.at(-1);
    if (group && last?.supersetGroup === group) last.items.push(exercise);
    else groups.push({ supersetGroup: group, items: [exercise] });
  }
  return groups;
}

function SaveIndicator({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  if (state === "error") {
    return (
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex h-11 items-center gap-1 rounded-full px-2 text-xs font-semibold text-destructive hover:bg-destructive/10 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <AlertCircle aria-hidden className="size-4" />
        Ponów zapis
      </button>
    );
  }
  return (
    <span
      role="status"
      className="inline-flex size-11 items-center justify-center text-muted-foreground"
    >
      {state === "saving" ? (
        <LoaderCircle aria-label="Zapisuję" className="size-4 animate-spin" />
      ) : (
        <Check aria-label="Zapisano" className="size-4" />
      )}
    </span>
  );
}
