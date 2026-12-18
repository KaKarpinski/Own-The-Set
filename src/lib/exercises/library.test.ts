import { describe, expect, it } from "vitest";
import {
  exerciseCountLabel,
  exerciseSubtitle,
  filterExercises,
  groupByLetter,
  muscleGroupOptions,
  normalizeText,
  type LibraryExercise,
} from "./library";

const BARBELL = "eq-barbell";
const TRAP_BAR = "eq-trap-bar";
const DUMBBELLS = "eq-dumbbells";

function exercise(overrides: Partial<LibraryExercise> & { name: string }): LibraryExercise {
  return {
    id: overrides.name,
    aliases: [],
    equipmentId: null,
    equipmentName: null,
    loadType: "weight_total",
    isUnilateral: false,
    muscleGroups: [],
    defaultCues: null,
    videoUrl: null,
    isOwn: false,
    ...overrides,
  };
}

const library = [
  exercise({
    name: "Przysiad ze sztangą",
    aliases: ["Back squat"],
    equipmentId: BARBELL,
    equipmentName: "Sztanga",
    muscleGroups: ["czworogłowe", "pośladki"],
  }),
  exercise({
    name: "Martwy ciąg trap bar",
    aliases: ["Trap bar deadlift"],
    equipmentId: TRAP_BAR,
    equipmentName: "Trap bar",
    muscleGroups: ["pośladki", "plecy"],
  }),
  exercise({
    name: "Wiosłowanie hantlem",
    equipmentId: DUMBBELLS,
    equipmentName: "Hantle",
    loadType: "weight_per_hand",
    isUnilateral: true,
    muscleGroups: ["plecy"],
  }),
  exercise({ name: "Łydki stojąc", muscleGroups: ["łydki"], isOwn: true }),
  exercise({ name: "Plank", loadType: "time", muscleGroups: ["brzuch"] }),
];

const noFilters = { query: "", muscleGroups: [], equipmentIds: [] };
const names = (list: LibraryExercise[]) => list.map((e) => e.name);

describe("normalizeText", () => {
  it("drops case, Polish diacritics and extra spaces", () => {
    expect(normalizeText("  Martwy  CIĄG ")).toBe("martwy ciag");
    expect(normalizeText("Łydki")).toBe("lydki");
  });
});

describe("filterExercises", () => {
  it("returns everything without filters", () => {
    expect(filterExercises(library, noFilters)).toHaveLength(library.length);
  });

  it("matches the name without diacritics", () => {
    expect(names(filterExercises(library, { ...noFilters, query: "wioslowanie" }))).toEqual([
      "Wiosłowanie hantlem",
    ]);
  });

  it("matches an alias", () => {
    expect(names(filterExercises(library, { ...noFilters, query: "deadlift" }))).toEqual([
      "Martwy ciąg trap bar",
    ]);
  });

  it("needs every word, in any order, within one name or alias", () => {
    expect(names(filterExercises(library, { ...noFilters, query: "bar ciąg" }))).toEqual([
      "Martwy ciąg trap bar",
    ]);
    expect(filterExercises(library, { ...noFilters, query: "squat sztangą" })).toEqual([]);
  });

  it("ORs muscle groups and ANDs them with equipment", () => {
    expect(
      names(filterExercises(library, { ...noFilters, muscleGroups: ["pośladki", "brzuch"] })),
    ).toEqual(["Przysiad ze sztangą", "Martwy ciąg trap bar", "Plank"]);
    expect(
      names(
        filterExercises(library, {
          ...noFilters,
          muscleGroups: ["pośladki"],
          equipmentIds: [TRAP_BAR],
        }),
      ),
    ).toEqual(["Martwy ciąg trap bar"]);
  });

  it("skips exercises without equipment when equipment is filtered", () => {
    expect(
      names(filterExercises(library, { ...noFilters, equipmentIds: [BARBELL, DUMBBELLS] })),
    ).toEqual(["Przysiad ze sztangą", "Wiosłowanie hantlem"]);
  });
});

describe("groupByLetter", () => {
  it("sorts with Polish collation and groups by first letter", () => {
    const sections = groupByLetter(library);
    expect(sections.map((s) => s.letter)).toEqual(["Ł", "M", "P", "W"]);
    expect(names(sections[2].exercises)).toEqual(["Plank", "Przysiad ze sztangą"]);
  });
});

describe("muscleGroupOptions", () => {
  it("lists distinct groups A–Z", () => {
    expect(muscleGroupOptions(library)).toEqual([
      "brzuch",
      "czworogłowe",
      "łydki",
      "plecy",
      "pośladki",
    ]);
  });
});

describe("exerciseSubtitle", () => {
  it("shows equipment, load type and unilateral", () => {
    expect(exerciseSubtitle(library[2])).toBe("Hantle · ciężar na rękę · jednostronne");
    expect(exerciseSubtitle(library[4])).toBe("bez sprzętu · czas");
  });
});

describe("exerciseCountLabel", () => {
  it("follows Polish plural rules", () => {
    expect(exerciseCountLabel(1)).toBe("1 ćwiczenie");
    expect(exerciseCountLabel(3)).toBe("3 ćwiczenia");
    expect(exerciseCountLabel(12)).toBe("12 ćwiczeń");
    expect(exerciseCountLabel(22)).toBe("22 ćwiczenia");
    expect(exerciseCountLabel(0)).toBe("0 ćwiczeń");
  });
});
