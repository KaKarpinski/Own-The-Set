import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OfflineDb } from "@/lib/offline/db";
import { storeDayPack } from "./day-pack";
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
