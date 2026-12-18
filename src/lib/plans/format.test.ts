import { describe, expect, it } from "vitest";
import {
  dayCountLabel,
  dayLabels,
  formatPlanDate,
  prescriptionBadges,
  prescriptionSummary,
  weekCountLabel,
  type PrescriptionSummaryInput,
} from "./format";

const base: PrescriptionSummaryInput = {
  sets: 4,
  rep_min: 8,
  rep_max: 12,
  duration_s: null,
  rir_min: 2,
  rir_max: 2,
  rest_s: 120,
  tempo: "3121",
  target_weight_kg: 70,
};

describe("prescriptionSummary", () => {
  it("shows every filled field in order", () => {
    expect(prescriptionSummary(base)).toBe("4 × 8–12 · RIR 2 · 120 s · tempo 3121 · 70 kg");
  });

  it("collapses equal ranges and formats decimals the Polish way", () => {
    expect(
      prescriptionSummary({
        ...base,
        rep_min: 10,
        rep_max: 10,
        rir_min: 1,
        rir_max: 2,
        target_weight_kg: 22.5,
      }),
    ).toBe("4 × 10 · RIR 1–2 · 120 s · tempo 3121 · 22,5 kg");
  });

  it("shows time instead of reps and skips empty fields", () => {
    expect(
      prescriptionSummary({
        sets: 3,
        rep_min: null,
        rep_max: null,
        duration_s: 30,
        rir_min: null,
        rir_max: null,
        rest_s: null,
        tempo: null,
        target_weight_kg: null,
      }),
    ).toBe("3 × 30 s");
  });

  it("falls back to the set count without reps", () => {
    expect(
      prescriptionSummary({ ...base, rep_min: null, rep_max: null, sets: 2, rest_s: null }),
    ).toBe("2 serie · RIR 2 · tempo 3121 · 70 kg");
  });
});

describe("labels", () => {
  it("makes day labels A, B, C…", () => {
    expect(dayLabels(4)).toEqual(["A", "B", "C", "D"]);
  });

  it("uses Polish plurals", () => {
    expect([1, 2, 5, 12, 22].map(weekCountLabel)).toEqual([
      "1 tydzień",
      "2 tygodnie",
      "5 tygodni",
      "12 tygodni",
      "22 tygodnie",
    ]);
    expect([1, 4].map(dayCountLabel)).toEqual(["1 dzień", "4 dni"]);
  });

  it("formats a plan date as a calendar day", () => {
    expect(formatPlanDate("2027-01-04")).toBe("4 stycznia 2027");
  });
});

describe("prescriptionBadges", () => {
  it("numbers plain exercises and labels superset members", () => {
    expect(
      prescriptionBadges([
        { supersetGroup: null },
        { supersetGroup: "A" },
        { supersetGroup: "A" },
        { supersetGroup: null },
        { supersetGroup: "B" },
        { supersetGroup: "B" },
      ]),
    ).toEqual(["1", "A1", "A2", "2", "B1", "B2"]);
  });
});
