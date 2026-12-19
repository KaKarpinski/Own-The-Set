import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OfflineDb } from "@/lib/offline/db";
import { afterSent, resumable, saveLocalWorkout, type LocalWorkout } from "./local";
import type { SessionState } from "./session";

const state: SessionState = { rule: null, exercises: [] };
const local: LocalWorkout = {
  id: "w-1",
  athleteId: "a-1",
  workout: {
    id: "w-1",
    athleteId: "a-1",
    status: "in_progress",
    startedAt: "2026-12-19T09:00:00.000Z",
    finishedAt: null,
    weekNo: 1,
    dayLabel: "A",
    rule: null,
    exercises: [],
  },
  library: [],
  state,
  finishedAt: null,
  savedAt: "2026-12-19T10:00:00.000Z",
};

describe("resumable", () => {
  it("resumes from the local copy of this workout and athlete", () => {
    expect(resumable(local, { id: "w-1", athleteId: "a-1" })).toBe(local);
  });

  it("ignores a missing copy or one of another athlete on the same phone", () => {
    expect(resumable(undefined, { id: "w-1", athleteId: "a-1" })).toBeNull();
    expect(resumable(local, { id: "w-1", athleteId: "a-2" })).toBeNull();
  });
});

describe("local copy in IndexedDB", () => {
  let db: OfflineDb;
  let count = 0;

  beforeEach(() => {
    db = new OfflineDb(`local-test-${count++}`);
  });

  afterEach(async () => {
    await db.delete();
  });

  it("keeps the latest state of a workout", async () => {
    await saveLocalWorkout(db.workouts, { ...local, finishedAt: null });
    const later: SessionState = { rule: null, exercises: [] };
    await saveLocalWorkout(
      db.workouts,
      { ...local, state: later, finishedAt: "2026-12-19T11:00:00.000Z" },
      new Date("2026-12-19T11:00:00.000Z"),
    );

    expect(await db.workouts.count()).toBe(1);
    expect(await db.workouts.get("w-1")).toMatchObject({
      finishedAt: "2026-12-19T11:00:00.000Z",
      savedAt: "2026-12-19T11:00:00.000Z",
    });
  });

  it("deletes the copy once the finish reached the server, not after other writes", async () => {
    await saveLocalWorkout(db.workouts, local);

    await afterSent(db.workouts, {
      type: "effect",
      effect: { type: "deleteSet", id: "s-1" },
      clientUpdatedAt: "2026-12-19T10:01:00.000Z",
    });
    expect(await db.workouts.get("w-1")).toBeDefined();

    await afterSent(db.workouts, {
      type: "finishWorkout",
      workoutId: "w-1",
      finishedAt: "2026-12-19T11:00:00.000Z",
    });
    expect(await db.workouts.get("w-1")).toBeUndefined();
  });
});
