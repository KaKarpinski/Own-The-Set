import { describe, expect, it } from "vitest";
import {
  formatWorkoutStart,
  reviewSetRows,
  setValuesText,
  type ReviewLog,
  summarizeWorkout,
  workoutDayLabel,
  workoutDurationLabel,
  workingSetsLabel,
} from "./review";

describe("workoutDurationLabel", () => {
  const start = "2026-12-18T17:00:00Z";

  it("is empty while the workout has no end", () => {
    expect(workoutDurationLabel(start, null)).toBeNull();
  });

  it("rounds to minutes", () => {
    expect(workoutDurationLabel(start, "2026-12-18T17:48:20Z")).toBe("48 min");
    expect(workoutDurationLabel(start, "2026-12-18T17:00:20Z")).toBe("<1 min");
  });

  it("shows hours past sixty minutes", () => {
    expect(workoutDurationLabel(start, "2026-12-18T18:05:00Z")).toBe("1 h 5 min");
    expect(workoutDurationLabel(start, "2026-12-18T19:00:00Z")).toBe("2 h 0 min");
  });
});

describe("formatWorkoutStart", () => {
  it("uses Polish time, not UTC", () => {
    // 17:05 UTC in December is 18:05 in Warsaw.
    expect(formatWorkoutStart("2026-12-18T17:05:00Z")).toMatch(/18 grudnia.*18:05/);
  });
});

describe("workoutDayLabel", () => {
  it("names the week and the day", () => {
    expect(workoutDayLabel(2, "B")).toBe("Tydzień 2 · Dzień B");
  });

  it("falls back when the plan day is missing", () => {
    expect(workoutDayLabel(null, null)).toBe("Trening spoza planu");
    expect(workoutDayLabel(null, "A")).toBe("Dzień A");
  });
});

describe("workingSetsLabel", () => {
  it("uses Polish plural forms", () => {
    expect(workingSetsLabel(1)).toBe("1 seria robocza");
    expect(workingSetsLabel(3)).toBe("3 serie robocze");
    expect(workingSetsLabel(12)).toBe("12 serii roboczych");
    expect(workingSetsLabel(0)).toBe("0 serii roboczych");
  });
});

describe("summarizeWorkout", () => {
  const set = (kind: "warmup" | "working", note: string | null = null) => ({ kind, note });

  it("counts working sets only", () => {
    const summary = summarizeWorkout({
      notes: null,
      exercises: [
        { note: null, sets: [set("warmup"), set("working"), set("working")] },
        { note: null, sets: [set("working")] },
      ],
    });
    expect(summary).toEqual({ workingSets: 3, hasNote: false });
  });

  it("spots a note on the workout, an exercise or a set", () => {
    const empty = { notes: null, exercises: [{ note: null, sets: [set("working")] }] };
    expect(summarizeWorkout({ ...empty, notes: "Dobry dzień" }).hasNote).toBe(true);
    expect(
      summarizeWorkout({ notes: null, exercises: [{ note: "kolano", sets: [] }] }).hasNote,
    ).toBe(true);
    expect(
      summarizeWorkout({ notes: null, exercises: [{ note: null, sets: [set("warmup", "ból")] }] })
        .hasNote,
    ).toBe(true);
  });

  it("ignores blank notes", () => {
    expect(summarizeWorkout({ notes: "  ", exercises: [{ note: "", sets: [] }] }).hasNote).toBe(
      false,
    );
  });
});

describe("setValuesText", () => {
  const set = (weightKg: number | null, reps: number | null, durationS: number | null = null) => ({
    weightKg,
    reps,
    durationS,
  });

  it("formats each load type", () => {
    expect(setValuesText("weight_total", set(67.5, 8))).toBe("67,5 kg × 8");
    expect(setValuesText("weight_per_hand", set(22.5, 10))).toBe("22,5 kg × 10");
    expect(setValuesText("bodyweight_plus", set(10, 6))).toBe("+10 kg × 6");
    expect(setValuesText("bodyweight", set(null, 12))).toBe("× 12");
    expect(setValuesText("time", set(null, null, 45))).toBe("45 s");
  });

  it("shows a dash when nothing was entered", () => {
    expect(setValuesText("time", set(null, null))).toBe("–");
    expect(setValuesText("weight_total", set(null, null))).toBe("–");
  });
});

describe("reviewSetRows", () => {
  const log = (over: Partial<ReviewLog> & Pick<ReviewLog, "id" | "setNo">): ReviewLog => ({
    kind: "working",
    weightKg: 70,
    reps: 8,
    durationS: null,
    rir: 2,
    suggestedWeight: null,
    suggestedReps: null,
    followedSuggestion: null,
    note: null,
    ...over,
  });

  it("orders sets and labels warm-ups apart from working sets", () => {
    const rows = reviewSetRows(
      [
        log({ id: "c", setNo: 3 }),
        log({ id: "a", setNo: 1, kind: "warmup", weightKg: 40, reps: 10, rir: null }),
        log({ id: "b", setNo: 2 }),
      ],
      "weight_total",
    );
    expect(rows.map((r) => [r.id, r.label])).toEqual([
      ["a", "R1"],
      ["b", "1"],
      ["c", "2"],
    ]);
    expect(rows[0]).toMatchObject({ values: "40 kg × 10", rir: null, suggestion: null });
  });

  it("tells an accepted suggestion from a changed one", () => {
    const [accepted, changed, noData] = reviewSetRows(
      [
        log({ id: "a", setNo: 1, followedSuggestion: true, suggestedWeight: 70, suggestedReps: 8 }),
        log({
          id: "b",
          setNo: 2,
          reps: 6,
          followedSuggestion: false,
          suggestedWeight: 72.5,
          suggestedReps: 8,
        }),
        log({ id: "c", setNo: 3 }),
      ],
      "weight_total",
    );
    expect(accepted.suggestion).toEqual({ kind: "accepted" });
    expect(changed.suggestion).toEqual({ kind: "changed", suggested: "72,5 kg × 8" });
    expect(noData.suggestion).toBeNull();
  });

  it("shows RIR 4 and more as 4+ and keeps set notes", () => {
    const [row] = reviewSetRows(
      [log({ id: "a", setNo: 1, rir: 5, note: " ból w prawym ramieniu " })],
      "weight_total",
    );
    expect(row.rir).toBe("4+");
    expect(row.note).toBe("ból w prawym ramieniu");
  });
});
