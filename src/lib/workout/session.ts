/**
 * State of a workout in progress: set rows, suggestions, progress. Pure functions, no I/O.
 * Each change returns the new state and, when something must be saved, an effect; the screen
 * runs the effects (now straight to Supabase, in step 7 through the offline queue).
 */
import { suggestFirstSet, suggestNextSet } from "@/lib/progression";
import { repRange, rirTarget } from "@/lib/progression/math";
import type { PrescriptionInput, RuleInput, SetLog, Suggestion } from "@/lib/progression/types";
import type {
  ExerciseInfo,
  HistorySession,
  LoggedSet,
  SetKind,
  WorkoutData,
  WorkoutExerciseData,
  WorkoutExerciseStatus,
} from "./types";

export type SetRow = {
  id: string;
  kind: SetKind;
  /** Typed text, kept as typed ("67,5"). */
  weight: string;
  reps: string;
  duration: string;
  rir: number | null;
  done: boolean;
  /** The athlete typed into the row; untouched pending rows show the suggestion instead. */
  touched: boolean;
  /** What was suggested when the set was logged. */
  logged: Pick<
    LoggedSet,
    "suggestedWeight" | "suggestedReps" | "followedSuggestion" | "ruleId"
  > | null;
};

export type ExerciseState = Omit<WorkoutExerciseData, "logs"> & { rows: SetRow[] };

/** What the guideline line needs: the prescription and the exercise done. */
export type GuidelineSource = {
  prescription: ExerciseState["prescription"];
  exercise: Pick<ExerciseInfo, "loadType" | "equipmentName">;
};

export type SessionState = { rule: RuleInput | null; exercises: ExerciseState[] };

export type SetLogWrite = LoggedSet & { workoutExerciseId: string };

export type Effect =
  | { type: "upsertSet"; set: SetLogWrite }
  | { type: "deleteSet"; id: string }
  | {
      type: "updateExercise";
      id: string;
      patch: { status?: WorkoutExerciseStatus; note?: string | null; exerciseId?: string };
    };

export type Change = { state: SessionState; effects: Effect[] };

type NewId = () => string;

// ---------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------

const decimalFormat = new Intl.NumberFormat("pl-PL", {
  maximumFractionDigits: 2,
  useGrouping: false,
});

export function formatDecimal(value: number | null): string {
  return value === null ? "" : decimalFormat.format(value);
}

/** "67,5" → 67.5; blank or invalid → null. */
export function parseDecimal(text: string): number | null {
  const normalized = text.trim().replace(",", ".");
  if (normalized === "" || !/^\d+(\.\d+)?$/.test(normalized)) return null;
  return Number(normalized);
}

export function parseCount(text: string): number | null {
  const normalized = text.trim();
  if (!/^\d+$/.test(normalized)) return null;
  return Number(normalized);
}

// ---------------------------------------------------------------------------
// Building the state
// ---------------------------------------------------------------------------

function pendingRow(kind: SetKind, newId: NewId): SetRow {
  return {
    id: newId(),
    kind,
    weight: "",
    reps: "",
    duration: "",
    rir: null,
    done: false,
    touched: false,
    logged: null,
  };
}

function rowFromLog(log: LoggedSet): SetRow {
  return {
    id: log.id,
    kind: log.kind,
    weight: formatDecimal(log.weightKg),
    reps: log.reps === null ? "" : String(log.reps),
    duration: log.durationS === null ? "" : String(log.durationS),
    rir: log.rir,
    done: true,
    touched: true,
    logged: {
      suggestedWeight: log.suggestedWeight,
      suggestedReps: log.suggestedReps,
      followedSuggestion: log.followedSuggestion,
      ruleId: log.ruleId,
    },
  };
}

/** Logged sets first (warm-ups before working sets), then the prescribed sets still to do. */
function initialRows(exercise: WorkoutExerciseData, newId: NewId): SetRow[] {
  const logged = [...exercise.logs].sort((a, b) => a.setNo - b.setNo).map(rowFromLog);
  const workingDone = logged.filter((row) => row.kind === "working").length;
  const pending = Array.from(
    { length: Math.max(0, exercise.prescription.sets - workingDone) },
    () => pendingRow("working", newId),
  );
  return [...logged, ...pending];
}

export function initSession(data: WorkoutData, newId: NewId): SessionState {
  return {
    rule: data.rule,
    exercises: [...data.exercises]
      .sort((a, b) => a.position - b.position)
      .map(({ logs: _logs, ...exercise }) => ({
        ...exercise,
        rows: initialRows({ ...exercise, logs: _logs }, newId),
      })),
  };
}

// ---------------------------------------------------------------------------
// Suggestions and displayed values
// ---------------------------------------------------------------------------

export function prescriptionInput(exercise: GuidelineSource): PrescriptionInput {
  const p = exercise.prescription;
  return {
    loadType: exercise.exercise.loadType,
    repMin: p.repMin,
    repMax: p.repMax,
    durationS: p.durationS,
    rirMin: p.rirMin,
    rirMax: p.rirMax,
    targetWeightKg: p.targetWeightKg,
  };
}

function rowToSetLog(row: SetRow): SetLog {
  return {
    kind: row.kind,
    weightKg: parseDecimal(row.weight),
    reps: parseCount(row.reps),
    durationS: parseCount(row.duration),
    rir: row.rir,
  };
}

/**
 * The suggestion for the next working set of the exercise (null without data or rule). The
 * exercise's own rule wins; `rule` (the workout's default) covers data stored before step 11.3.
 */
export function suggestionFor(exercise: ExerciseState, rule: RuleInput | null): Suggestion | null {
  const applied = exercise.rule ?? rule;
  const input = {
    prescription: prescriptionInput(exercise),
    equipment: exercise.exercise.equipment,
  };
  const done = exercise.rows.filter((row) => row.done && row.kind === "working").map(rowToSetLog);
  if (done.length > 0) return suggestNextSet(applied, { ...input, doneThisSession: done });
  return suggestFirstSet(applied, { ...input, previousSession: exercise.history[0]?.sets ?? [] });
}

export type DisplayedValues = {
  weight: string;
  reps: string;
  duration: string;
  /** The values come from the suggestion (shown in grey). */
  suggested: boolean;
};

export function displayedValues(row: SetRow, suggestion: Suggestion | null): DisplayedValues {
  if (row.done || row.touched || row.kind === "warmup" || !suggestion) {
    return { weight: row.weight, reps: row.reps, duration: row.duration, suggested: false };
  }
  return {
    weight: formatDecimal(suggestion.weightKg),
    reps: suggestion.repTarget === null ? "" : String(suggestion.repTarget),
    duration: suggestion.durationTargetS === null ? "" : String(suggestion.durationTargetS),
    suggested: true,
  };
}

// ---------------------------------------------------------------------------
// Changes
// ---------------------------------------------------------------------------

function updateExercise(
  state: SessionState,
  exerciseId: string,
  update: (exercise: ExerciseState) => ExerciseState,
): SessionState {
  return {
    ...state,
    exercises: state.exercises.map((e) => (e.id === exerciseId ? update(e) : e)),
  };
}

function find(state: SessionState, exerciseId: string, rowId: string) {
  const exercise = state.exercises.find((e) => e.id === exerciseId);
  const row = exercise?.rows.find((r) => r.id === rowId);
  return exercise && row ? { exercise, row } : null;
}

/** Typing into a row: the first change copies the shown suggestion, so other fields keep it. */
export function setRowField(
  state: SessionState,
  exerciseId: string,
  rowId: string,
  field: "weight" | "reps" | "duration",
  value: string,
): SessionState {
  const found = find(state, exerciseId, rowId);
  if (!found || found.row.done) return state;
  const shown = displayedValues(found.row, suggestionFor(found.exercise, state.rule));
  return updateExercise(state, exerciseId, (exercise) => ({
    ...exercise,
    rows: exercise.rows.map((row) =>
      row.id === rowId
        ? {
            ...row,
            weight: shown.weight,
            reps: shown.reps,
            duration: shown.duration,
            [field]: value,
            touched: true,
          }
        : row,
    ),
  }));
}

export type CompleteResult = Change | { error: string };

/** Upper limits of the `set_logs` check constraints; a set outside them would never save. */
export const SET_LIMITS = { reps: 500, durationS: 7200, weightKg: 9999.99, rows: 50 } as const;

function invalidValue(exercise: ExerciseState, values: SetLog): string | null {
  const loadType = exercise.exercise.loadType;
  if (loadType === "time") {
    if (values.durationS === null) return "Wpisz czas w sekundach.";
    if (values.durationS > SET_LIMITS.durationS) return "Czas może mieć najwyżej 7200 s.";
    return null;
  }
  if (values.reps === null) return "Wpisz liczbę powtórzeń.";
  if (values.reps > SET_LIMITS.reps) return "Najwyżej 500 powtórzeń.";
  if ((loadType === "weight_total" || loadType === "weight_per_hand") && values.weightKg === null) {
    return "Wpisz ciężar.";
  }
  if (values.weightKg !== null && values.weightKg > SET_LIMITS.weightKg) {
    return "Ciężar może mieć najwyżej 9999,99 kg.";
  }
  return null;
}

/** "Zalicz": logs the row with the shown values and what was suggested. */
export function completeRow(
  state: SessionState,
  exerciseId: string,
  rowId: string,
): CompleteResult {
  const found = find(state, exerciseId, rowId);
  if (!found || found.row.done) return { state, effects: [] };
  const { exercise, row } = found;
  const suggestion = row.kind === "working" ? suggestionFor(exercise, state.rule) : null;
  const shown = displayedValues(row, suggestion);
  const values = rowToSetLog({ ...row, ...shown });
  const error = invalidValue(exercise, values);
  if (error) return { error };

  const followed =
    suggestion === null
      ? null
      : (suggestion.weightKg === null || suggestion.weightKg === values.weightKg) &&
        (suggestion.repTarget === null || suggestion.repTarget === values.reps) &&
        (suggestion.durationTargetS === null || suggestion.durationTargetS === values.durationS);
  const logged = {
    suggestedWeight: suggestion?.weightKg ?? null,
    suggestedReps: suggestion?.repTarget ?? null,
    followedSuggestion: followed,
    ruleId: suggestion?.ruleId ?? null,
  };
  const setNo = exercise.rows.findIndex((r) => r.id === rowId) + 1;

  return {
    state: updateExercise(state, exerciseId, (e) => ({
      ...e,
      rows: e.rows.map((r) =>
        r.id === rowId
          ? {
              ...r,
              weight: shown.weight,
              reps: shown.reps,
              duration: shown.duration,
              done: true,
              touched: true,
              logged,
            }
          : r,
      ),
    })),
    effects: [
      {
        type: "upsertSet",
        set: {
          id: row.id,
          workoutExerciseId: exerciseId,
          setNo,
          ...values,
          ...logged,
        },
      },
    ],
  };
}

/** Undo "Zalicz": the row is editable again and the logged set is deleted. */
export function uncompleteRow(state: SessionState, exerciseId: string, rowId: string): Change {
  const found = find(state, exerciseId, rowId);
  if (!found || !found.row.done) return { state, effects: [] };
  return {
    state: updateExercise(state, exerciseId, (e) => ({
      ...e,
      rows: e.rows.map((r) =>
        r.id === rowId ? { ...r, done: false, rir: null, logged: null } : r,
      ),
    })),
    effects: [{ type: "deleteSet", id: rowId }],
  };
}

/** One tap on the RIR scale of a logged set; tapping the chosen value again clears it. */
export function setRir(
  state: SessionState,
  exerciseId: string,
  rowId: string,
  rir: number,
): Change {
  const found = find(state, exerciseId, rowId);
  if (!found || !found.row.done) return { state, effects: [] };
  const next = found.row.rir === rir ? null : rir;
  const updated = updateExercise(state, exerciseId, (e) => ({
    ...e,
    rows: e.rows.map((r) => (r.id === rowId ? { ...r, rir: next } : r)),
  }));
  const row = find(updated, exerciseId, rowId)!.row;
  const exercise = updated.exercises.find((e) => e.id === exerciseId)!;
  return {
    state: updated,
    effects: [
      {
        type: "upsertSet",
        set: {
          id: row.id,
          workoutExerciseId: exerciseId,
          setNo: exercise.rows.findIndex((r) => r.id === rowId) + 1,
          ...rowToSetLog(row),
          suggestedWeight: row.logged?.suggestedWeight ?? null,
          suggestedReps: row.logged?.suggestedReps ?? null,
          followedSuggestion: row.logged?.followedSuggestion ?? null,
          ruleId: row.logged?.ruleId ?? null,
        },
      },
    ],
  };
}

/** "+ Rozgrzewka" goes after the existing warm-ups, "+ Seria" at the end. */
export function addRow(
  state: SessionState,
  exerciseId: string,
  kind: SetKind,
  newId: NewId,
): SessionState {
  return updateExercise(state, exerciseId, (exercise) => {
    if (exercise.rows.length >= SET_LIMITS.rows) return exercise;
    const row = pendingRow(kind, newId);
    if (kind === "working") return { ...exercise, rows: [...exercise.rows, row] };
    const lastWarmup = exercise.rows.findLastIndex((r) => r.kind === "warmup");
    const rows = [...exercise.rows];
    rows.splice(lastWarmup + 1, 0, row);
    return { ...exercise, rows };
  });
}

/** Removes a row that was not logged. */
export function removeRow(state: SessionState, exerciseId: string, rowId: string): SessionState {
  return updateExercise(state, exerciseId, (exercise) => ({
    ...exercise,
    rows: exercise.rows.filter((r) => r.id !== rowId || r.done),
  }));
}

export function setSkipped(state: SessionState, exerciseId: string, skipped: boolean): Change {
  const exercise = state.exercises.find((e) => e.id === exerciseId);
  if (!exercise) return { state, effects: [] };
  const status: WorkoutExerciseStatus = skipped
    ? "skipped"
    : exercise.plannedName
      ? "substituted"
      : "done";
  return {
    state: updateExercise(state, exerciseId, (e) => ({ ...e, status })),
    effects: [{ type: "updateExercise", id: exerciseId, patch: { status } }],
  };
}

export function setNote(state: SessionState, exerciseId: string, note: string): Change {
  const value = note.trim() === "" ? null : note.trim();
  const exercise = state.exercises.find((e) => e.id === exerciseId);
  if (!exercise || exercise.note === value) return { state, effects: [] };
  return {
    state: updateExercise(state, exerciseId, (e) => ({ ...e, note: value })),
    effects: [{ type: "updateExercise", id: exerciseId, patch: { note: value } }],
  };
}

export function canSubstitute(exercise: ExerciseState): boolean {
  return !exercise.rows.some((row) => row.done);
}

/**
 * Swaps the exercise before any set is logged. The trainer's starting weight was meant for the
 * planned exercise, so it is dropped; the substitute's own history drives the suggestion.
 */
export function substitute(
  state: SessionState,
  exerciseId: string,
  replacement: ExerciseInfo,
  history: HistorySession[],
  newId: NewId,
): Change {
  const exercise = state.exercises.find((e) => e.id === exerciseId);
  if (!exercise || !canSubstitute(exercise) || exercise.exercise.id === replacement.id) {
    return { state, effects: [] };
  }
  return {
    state: updateExercise(state, exerciseId, (e) => ({
      ...e,
      exercise: replacement,
      plannedName: e.plannedName ?? e.exercise.name,
      status: "substituted",
      history,
      prescription: { ...e.prescription, targetWeightKg: null },
      rows: Array.from({ length: e.prescription.sets }, () => pendingRow("working", newId)),
    })),
    effects: [
      {
        type: "updateExercise",
        id: exerciseId,
        patch: { exerciseId: replacement.id, status: "substituted" },
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

export type ExerciseProgress = { done: number; planned: number };

export function exerciseProgress(exercise: ExerciseState): ExerciseProgress {
  const working = exercise.rows.filter((row) => row.kind === "working");
  return {
    done: working.filter((row) => row.done).length,
    planned: Math.max(exercise.prescription.sets, working.length),
  };
}

/** Working sets done and planned, without skipped exercises. */
export function sessionProgress(state: SessionState): ExerciseProgress {
  return state.exercises
    .filter((exercise) => exercise.status !== "skipped")
    .map(exerciseProgress)
    .reduce((sum, p) => ({ done: sum.done + p.done, planned: sum.planned + p.planned }), {
      done: 0,
      planned: 0,
    });
}

/** Label of a row: warm-ups R1, R2…, working sets 1, 2… */
export function rowLabel(exercise: ExerciseState, rowId: string): string {
  let warmups = 0;
  let working = 0;
  for (const row of exercise.rows) {
    if (row.kind === "warmup") warmups += 1;
    else working += 1;
    if (row.id === rowId) return row.kind === "warmup" ? `R${warmups}` : String(working);
  }
  return "";
}

/** "65 kg × 8", "× 10", "45 s" */
export function valuesText(exercise: ExerciseState, shown: DisplayedValues): string {
  const loadType = exercise.exercise.loadType;
  if (loadType === "time") return shown.duration ? `${shown.duration} s` : "";
  const reps = shown.reps ? `× ${shown.reps}` : "";
  if (loadType === "bodyweight" || !shown.weight) return reps;
  const weight = loadType === "bodyweight_plus" ? `+${shown.weight} kg` : `${shown.weight} kg`;
  return [weight, reps].filter(Boolean).join(" ");
}

/** "Teraz: Przysiad ze sztangą · seria 2 · 65 kg × 8" */
export function nextUpText(state: SessionState): string {
  for (const exercise of state.exercises) {
    if (exercise.status === "skipped") continue;
    const row = exercise.rows.find((r) => !r.done);
    if (!row) continue;
    const shown = displayedValues(row, suggestionFor(exercise, state.rule));
    const label = rowLabel(exercise, row.id);
    const parts = [
      exercise.exercise.name,
      row.kind === "warmup" ? `rozgrzewka ${label}` : `seria ${label}`,
      valuesText(exercise, shown),
    ].filter(Boolean);
    return `Teraz: ${parts.join(" · ")}`;
  }
  return "Wszystkie serie zaliczone. Możesz kończyć.";
}

/** Target RIR shown in the set table ("2" or "1–2"); null when the plan has none. */
export function rirTargetText(exercise: GuidelineSource): string | null {
  const { rirMin, rirMax } = exercise.prescription;
  if (rirMin === null && rirMax === null) return null;
  if (rirMin === null || rirMax === null || rirMin === rirMax) return String(rirMin ?? rirMax);
  return `${rirMin}–${rirMax}`;
}

export function rirTargetValue(exercise: ExerciseState): number | null {
  const p = prescriptionInput(exercise);
  return p.rirMin === null && p.rirMax === null ? null : rirTarget(p, 2);
}

/** "Sztanga · 3 serie · 8–12 powt. · RIR 2 · przerwa 120 s · tempo 3121" */
export function guidelineText(exercise: GuidelineSource): string {
  const p = exercise.prescription;
  const parts: string[] = [];
  if (exercise.exercise.equipmentName) parts.push(exercise.exercise.equipmentName);
  parts.push(`${p.sets} ${p.sets === 1 ? "seria" : p.sets < 5 ? "serie" : "serii"}`);
  if (exercise.exercise.loadType === "time" && p.durationS !== null) {
    parts.push(`${p.durationS} s`);
  } else {
    const reps = repRange(prescriptionInput(exercise));
    if (reps) parts.push(`${reps.min === reps.max ? reps.min : `${reps.min}–${reps.max}`} powt.`);
  }
  const rir = rirTargetText(exercise);
  if (rir !== null) parts.push(`RIR ${rir}`);
  if (p.restS !== null) parts.push(`przerwa ${p.restS} s`);
  if (p.tempo) parts.push(`tempo ${p.tempo}`);
  return parts.join(" · ");
}

/** Rows the athlete added and has not logged: warm-ups and sets beyond the prescription. */
export function isRemovable(exercise: ExerciseState, rowId: string): boolean {
  const row = exercise.rows.find((r) => r.id === rowId);
  if (!row || row.done) return false;
  if (row.kind === "warmup") return true;
  const working = exercise.rows.filter((r) => r.kind === "working");
  return working.findIndex((r) => r.id === rowId) >= exercise.prescription.sets;
}
