"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, CloudOff, LoaderCircle, X } from "lucide-react";
import { PageShell, PageSkeleton } from "@/components/page-shell";
import { newId } from "@/lib/ids";
import { offlineDb } from "@/lib/offline/db";
import { prescriptionBadges } from "@/lib/plans/format";
import { createClient } from "@/lib/supabase/client";
import { loadExerciseHistory } from "@/lib/workout/history";
import { resumable, saveLocalWorkout } from "@/lib/workout/local";
import { effectOps } from "@/lib/workout/persist";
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
  type ExerciseState,
  type SessionState,
} from "@/lib/workout/session";
import { suggestedRestS } from "@/lib/workout/rest-timer";
import { useSyncStatus, workoutQueue } from "@/lib/workout/sync";
import type { ExerciseInfo, WorkoutData } from "@/lib/workout/types";
import type { SyncStatus } from "@/lib/offline/sync-queue";
import { cn } from "@/lib/utils";
import { ExerciseCard, type CardActions } from "./exercise-card";
import { RestTimerPanel } from "./rest-timer";
import { FinishSheet, HistorySheet, NotesSheet, OptionsSheet, SubstituteSheet } from "./sheets";
import { formatDuration } from "./time";
import { useRestTimer } from "./use-rest-timer";
import { useWakeLock } from "./use-wake-lock";

type Sheet = {
  type: "notes" | "history" | "options" | "substitute" | "finish";
  exerciseId?: string;
};

/**
 * The athlete's workout, after the prototype (docs/ui-references.md): header with the day, time
 * and what is next, exercise cards with the set table, "Zakończ trening" at the bottom.
 * Changes go to the outbox on the phone first and are sent in the background, in order, also
 * after the network comes back. The whole state is kept on the phone too (src/lib/workout/local.ts),
 * so a reload resumes from it instead of the server's data, which may miss unsent changes.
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
  const sync = useSyncStatus();
  const [storeFailed, setStoreFailed] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [finishWaiting, setFinishWaiting] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const finishedAt = useRef<string | null>(null);

  const startedAt = useMemo(() => new Date(workout.startedAt).getTime(), [workout.startedAt]);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tickNow = () => setNow(Date.now());
    const first = setTimeout(tickNow, 0);
    const tick = setInterval(tickNow, 1000);
    // Back from a locked screen or another app: show the right time (and signal) at once.
    document.addEventListener("visibilitychange", tickNow);
    return () => {
      clearTimeout(first);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", tickNow);
    };
  }, []);

  const restTimer = useRestTimer(state, now);
  const { restore: restoreRest } = restTimer;
  useWakeLock(ready);

  // Resume from the copy on the phone, if there is one, before showing anything.
  useEffect(() => {
    let active = true;
    offlineDb()
      .workouts.get(workout.id)
      .then((stored) => {
        const local = resumable(stored, workout);
        if (!active || !local) return;
        setState(local.state);
        restoreRest(local.rest, Date.now());
        if (local.finishedAt) {
          finishedAt.current = local.finishedAt;
          setFinishing(true);
          setFinishWaiting(true);
          setSheet({ type: "finish" });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [workout, restoreRest]);

  /** Stores the copy on the phone with the given state. */
  function saveCopy(next: SessionState, finished: string | null) {
    return saveLocalWorkout(offlineDb().workouts, {
      id: workout.id,
      athleteId: workout.athleteId,
      workout,
      library,
      state: next,
      finishedAt: finished,
      rest: restTimer.saved.current,
    });
  }

  // Keep the copy on the phone up to date, typed values included.
  useEffect(() => {
    if (!ready) return;
    saveCopy(state, finishedAt.current).catch(() => setStoreFailed(true));
    // saveCopy only reads the props and the refs; the state and the timer trigger a save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, state, restTimer.rest]);

  // The finish was stored while offline: show the summary once everything is sent.
  useEffect(() => {
    if (finishWaiting && sync.state === "synced") router.refresh();
  }, [finishWaiting, sync.state, router]);

  function apply(change: Change) {
    setState(change.state);
    if (change.effects.length === 0) return;
    // The writes and the state they come from are stored together, so a reload right after a
    // change cannot show a state without a set that is still sent (or the other way round).
    workoutQueue()
      .enqueue(effectOps(change.effects, new Date().toISOString()), {
        tables: [offlineDb().workouts],
        write: () => saveCopy(change.state, finishedAt.current),
      })
      .catch(() => setStoreFailed(true));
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
      restTimer.logged(exerciseId);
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
  const rest = restTimer.rest.timer;
  const restFrom = restTimer.source;
  const restName = (id: string | undefined) =>
    state.exercises.find((e) => e.id === id)?.exercise.name ?? null;

  // The panel passes the clock at the tap, not the last tick, so the rest starts on time.
  function startRestTimer(at: number) {
    restTimer.start(at);
    setNow(at);
  }

  function adjustRestTimer(deltaS: number, at: number) {
    restTimer.adjust(deltaS, at);
    setNow(at);
  }

  async function finish() {
    setFinishing(true);
    setFinishError(null);
    const queue = workoutQueue();
    const at = new Date().toISOString();
    try {
      // Stored before it is queued, so a reload while it waits shows the finish, not the workout.
      await saveCopy(state, at);
      finishedAt.current = at;
      await queue.enqueue([{ type: "finishWorkout", workoutId: workout.id, finishedAt: at }]);
    } catch {
      setFinishError("Nie udało się zapisać zakończenia na telefonie. Spróbuj ponownie.");
      setFinishing(false);
      return;
    }
    if (await queue.kick()) router.refresh();
    else setFinishWaiting(true);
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

  if (!ready) {
    return (
      <PageShell>
        <PageSkeleton />
      </PageShell>
    );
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
          <SyncIndicator
            status={sync}
            storeFailed={storeFailed}
            onRetry={() => void workoutQueue().kick()}
          />
        </div>
        {now !== null && (
          <RestTimerPanel
            timer={rest}
            now={now}
            timerName={restName(rest?.exerciseId)}
            suggestedName={restFrom?.exercise.name ?? null}
            suggestedS={suggestedRestS(restFrom)}
            onStart={startRestTimer}
            onAdjust={adjustRestTimer}
            onStop={restTimer.stop}
          />
        )}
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
          waiting={finishWaiting}
          error={finishError}
          onConfirm={finish}
          onClose={() => {
            if (!finishing) setSheet(null);
          }}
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

function SyncIndicator({
  status,
  storeFailed,
  onRetry,
}: {
  status: SyncStatus;
  storeFailed: boolean;
  onRetry: () => void;
}) {
  if (storeFailed || status.state === "error") {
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
  if (status.state === "waiting") {
    return (
      <span
        role="status"
        aria-label={`Czeka na sieć, niewysłane zmiany: ${status.pending}`}
        className="inline-flex h-11 items-center gap-1 px-2 text-xs font-semibold text-muted-foreground tabular-nums"
      >
        <CloudOff aria-hidden className="size-4" />
        {status.pending}
      </span>
    );
  }
  if (status.state === "synced" && status.rejected > 0) {
    return (
      <span
        role="status"
        aria-label={`Nie zapisano zmian: ${status.rejected}`}
        className="inline-flex h-11 items-center gap-1 px-2 text-xs font-semibold text-destructive tabular-nums"
      >
        <AlertCircle aria-hidden className="size-4" />
        {status.rejected}
      </span>
    );
  }
  return (
    <span
      role="status"
      className="inline-flex size-11 items-center justify-center text-muted-foreground"
    >
      {status.state === "syncing" ? (
        <LoaderCircle aria-label="Zapisuję" className="size-4 animate-spin" />
      ) : (
        <Check aria-label="Zapisano" className="size-4" />
      )}
    </span>
  );
}
