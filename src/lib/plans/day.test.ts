import { describe, expect, it } from "vitest";
import {
  defaultValues,
  groupItems,
  moveBlock,
  moveInGroup,
  normalizeGroups,
  parseDayItems,
  parseDraft,
  removeItem,
  toDraft,
  ungroup,
  type PrescriptionDraft,
} from "./day";

const items = (spec: string) =>
  // "a b:A c:A d" → keys a–d, c and b in superset A
  spec.split(" ").map((token) => {
    const [key, group] = token.split(":");
    return { key, supersetGroup: group ?? null };
  });
const show = (list: { key: string; supersetGroup: string | null }[]) =>
  list.map((i) => (i.supersetGroup ? `${i.key}:${i.supersetGroup}` : i.key)).join(" ");

describe("supersets and order", () => {
  it("relabels groups in order and drops one-item groups", () => {
    expect(show(normalizeGroups(items("a:C b:C c:B d e:A")))).toBe("a:A b:A c d e");
  });

  it("joins selected items where the first one was", () => {
    expect(show(groupItems(items("a b c d"), ["b", "d"]))).toBe("a b:A d:A c");
    expect(show(groupItems(items("a b:A c:A d"), ["a", "d"]))).toBe("a:A d:A b:B c:B");
  });

  it("needs at least two items to make a superset", () => {
    expect(show(groupItems(items("a b"), ["a"]))).toBe("a b");
  });

  it("moves whole blocks past each other", () => {
    expect(show(moveBlock(items("a b:A c:A d"), 0, 1))).toBe("b:A c:A a d");
    expect(show(moveBlock(items("a b:A c:A d"), 1, 1))).toBe("a d b:A c:A");
    expect(show(moveBlock(items("a b"), 0, -1))).toBe("a b");
  });

  it("moves an item only within its superset", () => {
    expect(show(moveInGroup(items("a b:A c:A"), "c", -1))).toBe("a c:A b:A");
    expect(show(moveInGroup(items("a b:A c:A"), "b", -1))).toBe("a b:A c:A");
  });

  it("removing or ungrouping keeps labels consistent", () => {
    expect(show(removeItem(items("a:A b:A c:B d:B e:B"), "a"))).toBe("b c:A d:A e:A");
    expect(show(ungroup(items("a:A b:A c:B d:B"), "A"))).toBe("a b c:A d:A");
  });
});

describe("parseDraft", () => {
  const draft = (patch: Partial<PrescriptionDraft>): PrescriptionDraft => ({
    ...toDraft(defaultValues("weight_total")),
    ...patch,
  });

  it("parses a full prescription", () => {
    const result = parseDraft(
      draft({
        sets: "4",
        repMin: "8",
        repMax: "12",
        tempo: "3121",
        weightKg: "72,5",
        notes: " x ",
      }),
      "weight_total",
    );
    expect(result).toEqual({
      ok: true,
      values: {
        sets: 4,
        rep_min: 8,
        rep_max: 12,
        duration_s: null,
        rir_min: 2,
        rir_max: null,
        rest_s: 120,
        tempo: "3121",
        target_weight_kg: 72.5,
        notes: "x",
      },
    });
  });

  it("reports bad ranges and formats", () => {
    const result = parseDraft(
      draft({ sets: "0", repMin: "12", repMax: "8", tempo: "31", weightKg: "abc" }),
      "weight_total",
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors).sort()).toEqual(["repMax", "sets", "tempo", "weightKg"]);
  });

  it("uses a duration for timed exercises and drops the weight", () => {
    const result = parseDraft(
      { ...toDraft(defaultValues("time")), weightKg: "20", repMin: "10" },
      "time",
    );
    expect(result.ok && result.values).toMatchObject({
      duration_s: 30,
      rep_min: null,
      target_weight_kg: null,
    });
  });

  it("requires reps for exercises that are not timed", () => {
    const result = parseDraft(draft({ repMin: "", repMax: "" }), "bodyweight");
    expect(result.ok ? null : result.errors.repMin).toBe("Podaj liczbę powtórzeń.");
  });
});

describe("parseDayItems", () => {
  const item = {
    id: null,
    exercise_id: "0b6a7c4e-2f1d-4c8e-9a3b-5d6e7f8a9b0c",
    superset_group: null,
    sets: 3,
    rep_min: 8,
    rep_max: 12,
    duration_s: null,
    rir_min: 2,
    rir_max: null,
    rest_s: 120,
    tempo: null,
    target_weight_kg: null,
    notes: null,
  };

  it("accepts a valid day and rejects broken input", () => {
    expect(parseDayItems(JSON.stringify([item]))).toHaveLength(1);
    expect(parseDayItems(JSON.stringify([{ ...item, rep_min: 12, rep_max: 8 }]))).toBeNull();
    expect(parseDayItems("not json")).toBeNull();
    expect(parseDayItems(null)).toBeNull();
  });
});
