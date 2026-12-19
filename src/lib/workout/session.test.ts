import { describe, expect, it } from "vitest";
import {
  addRow,
  completeRow,
  displayedValues,
  guidelineText,
  initSession,
  nextUpText,
  parseDecimal,
  removeRow,
  rowLabel,
  sessionProgress,
  setNote,
  setRir,
  setRowField,
  setSkipped,
  substitute,
  suggestionFor,
  uncompleteRow,
  type SessionState,
} from "./session";
import type { ExerciseInfo, WorkoutData, WorkoutExerciseData } from "./types";

let counter = 0;
const newId = () => `id-${++counter}`;

const barbell: ExerciseInfo = {
  id: "ex-squat",
  name: "Przysiad ze sztangą",
  loadType: "weight_total",
  equipmentName: "Sztanga",
  equipment: { weightStepKg: 2.5, minKg: 20, maxKg: null },
  cues: null,
  videoUrl: null,
};

function exercise(over: Partial<WorkoutExerciseData> = {}): WorkoutExerciseData {
  return {
    id: "we-1",
    position: 0,
    status: "done",
    note: null,
    prescription: {
      sets: 3,
      repMin: 8,
      repMax: 12,
      durationS: null,
      rirMin: 2,
      rirMax: 2,
      restS: 120,
      tempo: "3121",
      targetWeightKg: 70,
      supersetGroup: null,
      notes: null,
    },
    exercise: barbell,
    plannedName: null,
    logs: [],
    history: [],
    ...over,
  };
}

function session(exercises: WorkoutExerciseData[] = [exercise()]): SessionState {
  const data: WorkoutData = {
    id: "w-1",
    athleteId: "a-1",
    planDayId: "day-a",
    status: "in_progress",
    startedAt: "2026-12-19T10:00:00Z",
    finishedAt: null,
    weekNo: 1,
    dayLabel: "A",
    rule: { id: "rule-sys", algorithm: "e1rm-autoreg", params: {} },
    exercises,
  };
  return initSession(data, newId);
}

function complete(state: SessionState, exerciseId: string, index: number) {
  const row = state.exercises.find((e) => e.id === exerciseId)!.rows[index];
  const result = completeRow(state, exerciseId, row.id);
  if ("error" in result) throw new Error(result.error);
  return result;
}

describe("workout session", () => {
  it("starts with the prescribed working sets and the first-set suggestion", () => {
    const state = session();
    const ex = state.exercises[0];
    expect(ex.rows).toHaveLength(3);
    const suggestion = suggestionFor(ex, state.rule);
    expect(suggestion?.weightKg).toBe(70);
    expect(displayedValues(ex.rows[0], suggestion)).toEqual({
      weight: "70",
      reps: "8",
      duration: "",
      suggested: true,
    });
    expect(nextUpText(state)).toBe("Teraz: Przysiad ze sztangą · seria 1 · 70 kg × 8");
    expect(guidelineText(ex)).toBe(
      "Sztanga · 3 serie · 8–12 powt. · RIR 2 · przerwa 120 s · tempo 3121",
    );
  });

  it("logging the suggestion unchanged counts as accepted", () => {
    const { state, effects } = complete(session(), "we-1", 0);
    expect(effects).toEqual([
      {
        type: "upsertSet",
        set: expect.objectContaining({
          workoutExerciseId: "we-1",
          setNo: 1,
          kind: "working",
          weightKg: 70,
          reps: 8,
          rir: null,
          suggestedWeight: 70,
          suggestedReps: 8,
          followedSuggestion: true,
          ruleId: "rule-sys",
        }),
      },
    ]);
    expect(sessionProgress(state)).toEqual({ done: 1, planned: 3 });
  });

  it("typing other values counts as changed, and the next set follows the engine", () => {
    let state = session();
    const rowId = state.exercises[0].rows[0].id;
    state = setRowField(state, "we-1", rowId, "reps", "6");
    // The weight keeps the suggested value after typing only the reps.
    expect(state.exercises[0].rows[0]).toMatchObject({ weight: "70", reps: "6", touched: true });
    const result = complete(state, "we-1", 0);
    expect(result.effects[0]).toMatchObject({
      set: { reps: 6, weightKg: 70, followedSuggestion: false },
    });

    // RIR 2 tapped → 70 × 6 at RIR 2 is below the range: the engine suggests 65 kg.
    const withRir = setRir(result.state, "we-1", rowId, 2);
    expect(withRir.effects[0]).toMatchObject({ type: "upsertSet", set: { rir: 2, setNo: 1 } });
    const ex = withRir.state.exercises[0];
    const next = suggestionFor(ex, withRir.state.rule);
    expect(next?.weightKg).toBe(65);
    expect(displayedValues(ex.rows[1], next)).toMatchObject({ weight: "65", suggested: true });
    expect(nextUpText(withRir.state)).toBe("Teraz: Przysiad ze sztangą · seria 2 · 65 kg × 8");

    // Tapping the same RIR again clears it.
    expect(setRir(withRir.state, "we-1", rowId, 2).state.exercises[0].rows[0].rir).toBeNull();
  });

  it("asks for missing values instead of logging an empty set", () => {
    const state = session([
      exercise({ prescription: { ...exercise().prescription, targetWeightKg: null } }),
    ]);
    const result = completeRow(state, "we-1", state.exercises[0].rows[0].id);
    expect(result).toEqual({ error: "Wpisz liczbę powtórzeń." });
    const typed = setRowField(state, "we-1", state.exercises[0].rows[0].id, "reps", "8");
    expect(completeRow(typed, "we-1", typed.exercises[0].rows[0].id)).toEqual({
      error: "Wpisz ciężar.",
    });
  });

  it("refuses values the database would reject", () => {
    const state = session();
    const rowId = state.exercises[0].rows[0].id;
    const tooManyReps = setRowField(state, "we-1", rowId, "reps", "8888");
    expect(completeRow(tooManyReps, "we-1", rowId)).toEqual({ error: "Najwyżej 500 powtórzeń." });
    const tooHeavy = setRowField(state, "we-1", rowId, "weight", "12000");
    expect(completeRow(tooHeavy, "we-1", rowId)).toEqual({
      error: "Ciężar może mieć najwyżej 9999,99 kg.",
    });
  });

  it("warm-ups go before working sets, are not suggested and do not count", () => {
    let state = addRow(session(), "we-1", "warmup", newId);
    state = addRow(state, "we-1", "warmup", newId);
    const ex = state.exercises[0];
    expect(ex.rows.map((r) => rowLabel(ex, r.id))).toEqual(["R1", "R2", "1", "2", "3"]);
    expect(displayedValues(ex.rows[0], suggestionFor(ex, state.rule)).suggested).toBe(false);
    expect(nextUpText(state)).toBe("Teraz: Przysiad ze sztangą · rozgrzewka R1");

    state = setRowField(state, "we-1", ex.rows[0].id, "weight", "40");
    state = setRowField(state, "we-1", ex.rows[0].id, "reps", "10");
    const result = complete(state, "we-1", 0);
    expect(result.effects[0]).toMatchObject({
      set: { kind: "warmup", setNo: 1, suggestedWeight: null, followedSuggestion: null },
    });
    expect(sessionProgress(result.state)).toEqual({ done: 0, planned: 3 });
    // The warm-up does not change the first working set's suggestion.
    expect(suggestionFor(result.state.exercises[0], state.rule)?.weightKg).toBe(70);

    const removed = removeRow(result.state, "we-1", result.state.exercises[0].rows[1].id);
    expect(removed.exercises[0].rows).toHaveLength(4);
  });

  it("an extra set raises the planned count; undo deletes the logged set", () => {
    let state = addRow(session(), "we-1", "working", newId);
    expect(sessionProgress(state).planned).toBe(4);
    const done = complete(state, "we-1", 0);
    state = done.state;
    const undo = uncompleteRow(state, "we-1", state.exercises[0].rows[0].id);
    expect(undo.effects).toEqual([{ type: "deleteSet", id: state.exercises[0].rows[0].id }]);
    expect(undo.state.exercises[0].rows[0]).toMatchObject({ done: false, weight: "70" });
  });

  it("restores logged sets after a reload and suggests from them", () => {
    const state = session([
      exercise({
        logs: [
          {
            id: "s-1",
            setNo: 1,
            kind: "working",
            weightKg: 70,
            reps: 6,
            durationS: null,
            rir: 2,
            suggestedWeight: 70,
            suggestedReps: 8,
            followedSuggestion: false,
            ruleId: "rule-sys",
          },
        ],
      }),
    ]);
    const ex = state.exercises[0];
    expect(ex.rows).toHaveLength(3);
    expect(ex.rows[0]).toMatchObject({ id: "s-1", done: true, weight: "70", reps: "6", rir: 2 });
    expect(suggestionFor(ex, state.rule)?.weightKg).toBe(65);
  });

  it("uses the previous session for the first set", () => {
    const state = session([
      exercise({
        history: [
          {
            workoutId: "w-0",
            startedAt: "2026-12-12T10:00:00Z",
            sets: [
              { kind: "working", weightKg: 72.5, reps: 9, durationS: null, rir: 2 },
              { kind: "working", weightKg: 72.5, reps: 8, durationS: null, rir: 2 },
            ],
          },
        ],
      }),
    ]);
    expect(nextUpText(state)).toBe("Teraz: Przysiad ze sztangą · seria 1 · 72,5 kg × 8");
  });

  it("bodyweight and time exercises", () => {
    const state = session([
      exercise({
        id: "we-bw",
        exercise: {
          ...barbell,
          id: "pull",
          name: "Podciąganie",
          loadType: "bodyweight",
          equipmentName: null,
          equipment: null,
        },
      }),
      exercise({
        id: "we-t",
        position: 1,
        prescription: { ...exercise().prescription, repMin: null, repMax: null, durationS: 45 },
        exercise: {
          ...barbell,
          id: "plank",
          name: "Plank",
          loadType: "time",
          equipmentName: null,
          equipment: null,
        },
      }),
    ]);
    expect(nextUpText(state)).toBe("Teraz: Podciąganie · seria 1 · × 8");
    const bw = complete(state, "we-bw", 0);
    expect(bw.effects[0]).toMatchObject({
      set: { weightKg: null, reps: 8, followedSuggestion: true },
    });

    const plank = state.exercises[1];
    expect(displayedValues(plank.rows[0], suggestionFor(plank, state.rule))).toMatchObject({
      duration: "45",
      suggested: true,
    });
    expect(guidelineText(plank)).toBe("3 serie · 45 s · RIR 2 · przerwa 120 s · tempo 3121");
  });

  it("skipped exercises leave the totals; notes are trimmed", () => {
    const second = exercise({ id: "we-2", position: 1 });
    const skipped = setSkipped(session([exercise(), second]), "we-2", true);
    expect(skipped.effects).toEqual([
      { type: "updateExercise", id: "we-2", patch: { status: "skipped" } },
    ]);
    expect(sessionProgress(skipped.state).planned).toBe(3);
    expect(setSkipped(skipped.state, "we-2", false).state.exercises[1].status).toBe("done");

    const note = setNote(skipped.state, "we-1", "  ból w prawym ramieniu ");
    expect(note.effects).toEqual([
      { type: "updateExercise", id: "we-1", patch: { note: "ból w prawym ramieniu" } },
    ]);
    expect(setNote(note.state, "we-1", "ból w prawym ramieniu").effects).toEqual([]);
  });

  it("substitutes an exercise before any set is logged", () => {
    const crane = { ...barbell, id: "ex-crane", name: "Żuraw" };
    const result = substitute(session(), "we-1", crane, [], newId);
    expect(result.effects).toEqual([
      {
        type: "updateExercise",
        id: "we-1",
        patch: { exerciseId: "ex-crane", status: "substituted" },
      },
    ]);
    const ex = result.state.exercises[0];
    expect(ex).toMatchObject({ plannedName: "Przysiad ze sztangą", status: "substituted" });
    // No starting weight for the substitute: no suggestion until the athlete types one.
    expect(suggestionFor(ex, result.state.rule)).toBeNull();

    const logged = complete(session(), "we-1", 0).state;
    expect(substitute(logged, "we-1", crane, [], newId).effects).toEqual([]);
  });

  it("an exercise's own rule wins over the workout's and stays with a substitute", () => {
    const own = { id: "rule-own", algorithm: "conditions", params: { version: 1 } };
    const state = session([exercise({ rule: own })]);
    expect(state.exercises[0].rule).toBe(own);
    // Invalid params: the exercise's rule gives no suggestion; the workout's rule would.
    expect(suggestionFor(state.exercises[0], state.rule)).toBeNull();
    expect(suggestionFor(session().exercises[0], state.rule)?.ruleId).toBe("rule-sys");

    const crane = { ...barbell, id: "ex-crane", name: "Żuraw" };
    const swapped = substitute(state, "we-1", crane, [], newId).state;
    expect(swapped.exercises[0]).toMatchObject({ status: "substituted", rule: own });
  });

  it("parses Polish decimals", () => {
    expect(parseDecimal("67,5")).toBe(67.5);
    expect(parseDecimal(" 70 ")).toBe(70);
    expect(parseDecimal("abc")).toBeNull();
    expect(parseDecimal("")).toBeNull();
  });
});
