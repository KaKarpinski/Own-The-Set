import { describe, expect, it } from "vitest";
import {
  DEFAULT_REST_S,
  adjustRest,
  remainingS,
  remainingShare,
  restPhase,
  restSource,
  shouldAlert,
  startRest,
  suggestedRestS,
} from "./rest-timer";
import type { ExerciseState, SessionState } from "./session";

function exercise(
  id: string,
  {
    restS = 120,
    supersetGroup = null,
    done = [false, false],
    status = "done",
  }: {
    restS?: number | null;
    supersetGroup?: string | null;
    done?: boolean[];
    status?: ExerciseState["status"];
  } = {},
): ExerciseState {
  return {
    id,
    position: 0,
    status,
    note: null,
    prescription: {
      sets: done.length,
      repMin: 8,
      repMax: 12,
      durationS: null,
      rirMin: 2,
      rirMax: 2,
      restS,
      tempo: null,
      targetWeightKg: null,
      supersetGroup,
      notes: null,
    },
    exercise: {
      id: `ex-${id}`,
      name: id,
      loadType: "weight_total",
      equipmentName: null,
      equipment: { weightStepKg: 2.5, minKg: null, maxKg: null },
      cues: null,
      videoUrl: null,
    },
    plannedName: null,
    rows: done.map((d, i) => ({
      id: `${id}-${i}`,
      kind: "working",
      weight: "",
      reps: "",
      duration: "",
      rir: null,
      done: d,
      touched: d,
      logged: null,
    })),
    history: [],
  };
}

const state = (...exercises: ExerciseState[]): SessionState => ({ rule: null, exercises });

describe("rest source", () => {
  const squat = exercise("squat", { restS: 150, done: [true, true] });
  const a1 = exercise("a1", { restS: 60, supersetGroup: "A", done: [true, false] });
  const a2 = exercise("a2", { restS: 90, supersetGroup: "A" });
  const curl = exercise("curl", { restS: 45 });

  it("takes the exercise of the last logged set", () => {
    expect(restSource(state(squat, a1, a2, curl), "squat")?.id).toBe("squat");
    expect(restSource(state(squat, a1, a2, curl), "curl")?.id).toBe("curl");
  });

  it("takes the last exercise of a superset, where the rest falls", () => {
    expect(restSource(state(squat, a1, a2, curl), "a1")?.id).toBe("a2");
    expect(restSource(state(squat, a1, a2, curl), "a2")?.id).toBe("a2");
  });

  it("skips a skipped last exercise of the superset", () => {
    const skipped = { ...a2, status: "skipped" as const };
    expect(restSource(state(squat, a1, skipped, curl), "a1")?.id).toBe("a1");
  });

  it("takes the current set's exercise before anything is logged", () => {
    expect(restSource(state(squat, a1, a2, curl), null)?.id).toBe("a1");
    expect(restSource(state(squat, a1, a2, curl), "gone")?.id).toBe("a1");
  });

  it("takes the last exercise when every set is logged, and none for an empty workout", () => {
    const allDone = exercise("x", { done: [true] });
    expect(restSource(state(squat, allDone), null)?.id).toBe("x");
    expect(restSource(state(), null)).toBeNull();
  });

  it("suggests the prescribed rest, or the default without one", () => {
    expect(suggestedRestS(squat)).toBe(150);
    expect(suggestedRestS(exercise("n", { restS: null }))).toBe(DEFAULT_REST_S);
    expect(suggestedRestS(exercise("z", { restS: 0 }))).toBe(DEFAULT_REST_S);
    expect(suggestedRestS(null)).toBe(DEFAULT_REST_S);
  });
});

describe("rest timer", () => {
  const t0 = 1_000_000;
  const squat = exercise("squat", { restS: 150 });

  it("is idle until started, then counts down from the timestamp", () => {
    expect(restPhase(null, t0)).toBe("idle");
    const timer = startRest(squat, t0);
    expect(timer).toEqual({ endsAt: t0 + 150_000, totalS: 150, exerciseId: "squat" });
    expect(restPhase(timer, t0)).toBe("running");
    expect(remainingS(timer, t0)).toBe(150);
    expect(remainingS(timer, t0 + 400)).toBe(150);
    expect(remainingS(timer, t0 + 1000)).toBe(149);
    expect(remainingShare(timer, t0 + 75_000)).toBe(0.5);
  });

  it("shows the right time after a long gap without ticks (locked screen)", () => {
    const timer = startRest(squat, t0);
    expect(remainingS(timer, t0 + 60_000)).toBe(90);
  });

  it("is over at the end and stays over: it never restarts by itself", () => {
    const timer = startRest(squat, t0);
    expect(restPhase(timer, t0 + 149_999)).toBe("running");
    expect(restPhase(timer, t0 + 150_000)).toBe("over");
    expect(restPhase(timer, t0 + 3_600_000)).toBe("over");
    expect(remainingS(timer, t0 + 200_000)).toBe(0);
    expect(remainingShare(timer, t0 + 200_000)).toBe(0);
  });

  it("adds and takes off 15 s", () => {
    const timer = startRest(squat, t0);
    const plus = adjustRest(timer, 15, t0 + 10_000);
    expect(plus).toMatchObject({ endsAt: t0 + 165_000, totalS: 165 });
    const minus = adjustRest(plus, -15, t0 + 10_000);
    expect(minus).toMatchObject({ endsAt: t0 + 150_000, totalS: 150 });
  });

  it("ends the rest now when −15 s takes off more than is left", () => {
    const timer = startRest(exercise("short", { restS: 20 }), t0);
    const minus = adjustRest(timer, -15, t0 + 10_000);
    expect(minus.endsAt).toBe(t0 + 10_000);
    expect(minus.totalS).toBe(15);
    expect(restPhase(minus, t0 + 10_000)).toBe("over");
  });
});

describe("end of rest signal", () => {
  const t0 = 1_000_000;
  const timer = startRest(exercise("squat", { restS: 60 }), t0);

  it("signals once when the rest is over, also long after the end (locked screen)", () => {
    expect(shouldAlert(null, t0, null)).toBe(false);
    expect(shouldAlert(timer, t0 + 59_000, null)).toBe(false);
    expect(shouldAlert(timer, t0 + 60_000, null)).toBe(true);
    expect(shouldAlert(timer, t0 + 600_000, null)).toBe(true);
    expect(shouldAlert(timer, t0 + 61_000, timer.endsAt)).toBe(false);
  });

  it("signals again for a new or extended rest", () => {
    const longer = adjustRest(timer, 15, t0 + 10_000);
    expect(shouldAlert(longer, t0 + 75_000, timer.endsAt)).toBe(true);
  });
});
