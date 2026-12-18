import { describe, expect, it } from "vitest";
import { parseExerciseForm, parseOverrideForm } from "./form";

const EQUIPMENT = "00000000-0000-4000-8000-000000000103";

function form(fields: Record<string, string | string[]>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    for (const item of Array.isArray(value) ? value : [value]) data.append(key, item);
  }
  return data;
}

const valid = {
  name: "  Wiosłowanie   hantlem ",
  equipment_id: EQUIPMENT,
  load_type: "weight_per_hand",
  is_unilateral: "on",
  muscle_groups: ["Plecy", " plecy ", "biceps", ""],
  video_url: " https://youtu.be/abc ",
  default_cues: "  Łokieć do biodra.  ",
};

describe("parseExerciseForm", () => {
  it("cleans up a valid form", () => {
    expect(parseExerciseForm(form(valid))).toEqual({
      ok: true,
      data: {
        name: "Wiosłowanie hantlem",
        equipment_id: EQUIPMENT,
        load_type: "weight_per_hand",
        is_unilateral: true,
        muscle_groups: ["plecy", "biceps"],
        video_url: "https://youtu.be/abc",
        default_cues: "Łokieć do biodra.",
      },
    });
  });

  it("turns blank optional fields into null and a missing checkbox into false", () => {
    const result = parseExerciseForm(
      form({
        name: "Plank",
        equipment_id: "",
        load_type: "time",
        video_url: "",
        default_cues: " ",
      }),
    );
    expect(result).toEqual({
      ok: true,
      data: {
        name: "Plank",
        equipment_id: null,
        load_type: "time",
        is_unilateral: false,
        muscle_groups: [],
        video_url: null,
        default_cues: null,
      },
    });
  });

  it("reports one Polish message per invalid field", () => {
    const result = parseExerciseForm(
      form({
        name: "   ",
        equipment_id: "not-a-uuid",
        load_type: "kg",
        video_url: "youtube.com/x",
        default_cues: "",
      }),
    );
    expect(result).toEqual({
      ok: false,
      errors: {
        name: "Podaj nazwę ćwiczenia.",
        equipment_id: "Wybierz sprzęt z listy.",
        load_type: "Wybierz typ obciążenia.",
        video_url: "Link musi zaczynać się od http:// albo https://.",
      },
    });
  });

  it("limits the name to 120 characters", () => {
    const result = parseExerciseForm(form({ ...valid, name: "x".repeat(121) }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.name).toBe("Nazwa może mieć najwyżej 120 znaków.");
  });
});

describe("parseOverrideForm", () => {
  it("keeps only notes and video, blank as null", () => {
    expect(
      parseOverrideForm(form({ video_url: "", default_cues: " Kolana na zewnątrz " })),
    ).toEqual({ ok: true, data: { video_url: null, default_cues: "Kolana na zewnątrz" } });
  });

  it("rejects a link without http", () => {
    expect(parseOverrideForm(form({ video_url: "ftp://x", default_cues: "" }))).toEqual({
      ok: false,
      errors: { video_url: "Link musi zaczynać się od http:// albo https://." },
    });
  });
});
