import { describe, expect, it } from "vitest";
import { parseNewPlanForm, parsePlanSettingsForm } from "./form";

const ATHLETE = "33333333-0000-4000-8000-000000000001";

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}

describe("parseNewPlanForm", () => {
  it("accepts a valid plan", () => {
    expect(
      parseNewPlanForm(
        form({ name: " Blok  siłowy ", athlete_id: ATHLETE, starts_on: "", weeks: "8", days: "4" }),
      ),
    ).toEqual({
      ok: true,
      data: { name: "Blok siłowy", athlete_id: ATHLETE, starts_on: null, weeks: 8, days: 4 },
    });
  });

  it("reports Polish messages per field", () => {
    expect(
      parseNewPlanForm(
        form({ name: "", athlete_id: "", starts_on: "4.01.2027", weeks: "0", days: "8" }),
      ),
    ).toEqual({
      ok: false,
      errors: {
        name: "Podaj nazwę planu.",
        athlete_id: "Wybierz podopiecznego.",
        starts_on: "Podaj poprawną datę.",
        weeks: "Plan może mieć od 1 do 52 tygodni.",
        days: "Tydzień może mieć od 1 do 7 dni.",
      },
    });
  });

  it("rejects fractional and non-numeric counts", () => {
    const result = parseNewPlanForm(
      form({ name: "X", athlete_id: ATHLETE, starts_on: "", weeks: "2.5", days: "abc" }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors)).toEqual(["weeks", "days"]);
  });
});

describe("parsePlanSettingsForm", () => {
  it("accepts a status change", () => {
    expect(
      parsePlanSettingsForm(
        form({ name: "Plan", athlete_id: ATHLETE, starts_on: "2027-01-04", status: "active" }),
      ),
    ).toEqual({
      ok: true,
      data: { name: "Plan", athlete_id: ATHLETE, starts_on: "2027-01-04", status: "active" },
    });
  });

  it("rejects an unknown status", () => {
    const result = parsePlanSettingsForm(
      form({ name: "Plan", athlete_id: ATHLETE, starts_on: "", status: "done" }),
    );
    expect(result).toEqual({ ok: false, errors: { status: "Wybierz status planu." } });
  });
});
