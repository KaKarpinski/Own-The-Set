import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OfflineDb } from "@/lib/offline/db";
import { storeDayPack, workoutFromPack } from "./day-pack";
import type { DayPack } from "./types";

function pack(planDayId: string, athleteId: string): DayPack {
  return {
    planDayId,
    athleteId,
    weekNo: 1,
    dayLabel: "A",
    rule: null,
    exercises: [],
    library: [],
    packedAt: "2026-12-19T10:00:00.000Z",
  };
}

describe("storeDayPack", () => {
  let db: OfflineDb;
  let count = 0;

  beforeEach(() => {
    db = new OfflineDb(`day-pack-test-${count++}`);
  });

  afterEach(async () => {
    await db.delete();
  });

  it("keeps only the latest day of an athlete", async () => {
    await storeDayPack(db.dayPacks, pack("day-a", "athlete-1"));
    await storeDayPack(db.dayPacks, pack("day-b", "athlete-1"));

    expect((await db.dayPacks.toArray()).map((p) => p.planDayId)).toEqual(["day-b"]);
  });

  it("replaces the same day with a fresh pack", async () => {
    await storeDayPack(db.dayPacks, pack("day-a", "athlete-1"));
    await storeDayPack(db.dayPacks, { ...pack("day-a", "athlete-1"), dayLabel: "A2" });

    expect(await db.dayPacks.toArray()).toMatchObject([{ planDayId: "day-a", dayLabel: "A2" }]);
  });

  it("leaves other athletes on the same phone alone", async () => {
    await storeDayPack(db.dayPacks, pack("day-a", "athlete-1"));
    await storeDayPack(db.dayPacks, pack("day-x", "athlete-2"));

    expect(await db.dayPacks.count()).toBe(2);
  });
});

describe("workoutFromPack", () => {
  const snapshot = {
    sets: 3,
    repMin: 8,
    repMax: 12,
    durationS: null,
    rirMin: 2,
    rirMax: null,
    restS: 120,
    tempo: null,
    targetWeightKg: 70,
    supersetGroup: null,
    notes: "Bez pasa",
  };
  const exercise = (id: string, name: string) => ({
    id,
    name,
    loadType: "weight_total" as const,
    equipmentName: null,
    equipment: null,
    cues: null,
    videoUrl: null,
  });

  it("builds the workout start_workout will create, with ids made on the phone", () => {
    const day: DayPack = {
      ...pack("day-a", "athlete-1"),
      rule: { id: "rule-1", algorithm: "e1rm_autoreg", params: {} },
      exercises: [
        {
          prescriptionId: "p-2",
          position: 1,
          prescription: { ...snapshot, sets: 2 },
          exercise: exercise("e-2", "Wiosłowanie"),
          history: [],
        },
        {
          prescriptionId: "p-1",
          position: 0,
          prescription: snapshot,
          exercise: exercise("e-1", "Martwy ciąg"),
          rule: { id: "rule-deadlift", algorithm: "conditions", params: {} },
          history: [{ workoutId: "w-0", startedAt: "2026-12-12T09:00:00.000Z", sets: [] }],
        },
      ],
    };
    let n = 0;
    const { workout, exerciseIds } = workoutFromPack(
      day,
      "w-1",
      "2026-12-19T09:00:00.000Z",
      () => `we-${++n}`,
    );

    expect(workout).toMatchObject({
      id: "w-1",
      athleteId: "athlete-1",
      status: "in_progress",
      startedAt: "2026-12-19T09:00:00.000Z",
      finishedAt: null,
      weekNo: 1,
      dayLabel: "A",
      rule: { id: "rule-1" },
    });
    expect(workout.exercises).toMatchObject([
      { id: "we-1", position: 0, status: "done", note: null, logs: [], exercise: { id: "e-1" } },
      { id: "we-2", position: 1, prescription: { sets: 2 }, exercise: { id: "e-2" } },
    ]);
    expect(workout.exercises[0].history).toHaveLength(1);
    expect(workout.exercises[0].rule).toMatchObject({ id: "rule-deadlift" });
    expect(workout.exercises[1].rule).toBeUndefined();
    expect(exerciseIds).toEqual({ "p-1": "we-1", "p-2": "we-2" });
  });
});
