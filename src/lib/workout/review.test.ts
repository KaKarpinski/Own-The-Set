import { describe, expect, it } from "vitest";
import {
  formatWorkoutStart,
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
