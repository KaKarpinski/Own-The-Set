import type { Database } from "@/lib/supabase/database.types";

export type LoadType = Database["public"]["Enums"]["load_type"];

export const loadTypes = [
  "weight_total",
  "weight_per_hand",
  "bodyweight",
  "bodyweight_plus",
  "time",
] as const satisfies readonly LoadType[];

/** One row of the trainer's exercise library (base library plus the trainer's own exercises). */
export type LibraryExercise = {
  id: string;
  name: string;
  aliases: string[];
  equipmentId: string | null;
  equipmentName: string | null;
  loadType: LoadType;
  isUnilateral: boolean;
  muscleGroups: string[];
  /** Effective notes and video: the trainer's override wins over the base library. */
  defaultCues: string | null;
  videoUrl: string | null;
  isOwn: boolean;
};

export type LibraryFilters = {
  query: string;
  muscleGroups: string[];
  equipmentIds: string[];
};

export type LibrarySection = { letter: string; exercises: LibraryExercise[] };

export const loadTypeLabels: Record<LoadType, string> = {
  weight_total: "ciężar",
  weight_per_hand: "ciężar na rękę",
  bodyweight: "masa ciała",
  bodyweight_plus: "masa ciała + kg",
  time: "czas",
};

const collator = new Intl.Collator("pl", { sensitivity: "base" });

/** Lowercase, without Polish diacritics, so "przysiad" matches "Przysiąd" and "ł" matches "l". */
export function normalizeText(text: string): string {
  return text
    .toLocaleLowerCase("pl")
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Every query word has to appear in the name or in one alias. */
function matchesQuery(exercise: LibraryExercise, query: string): boolean {
  const words = normalizeText(query).split(" ").filter(Boolean);
  if (words.length === 0) return true;
  return [exercise.name, ...exercise.aliases].some((text) => {
    const haystack = normalizeText(text);
    return words.every((word) => haystack.includes(word));
  });
}

/** Filters within one category are OR-ed, categories are AND-ed. */
export function filterExercises(
  exercises: LibraryExercise[],
  filters: LibraryFilters,
): LibraryExercise[] {
  return exercises.filter(
    (exercise) =>
      matchesQuery(exercise, filters.query) &&
      (filters.muscleGroups.length === 0 ||
        exercise.muscleGroups.some((group) => filters.muscleGroups.includes(group))) &&
      (filters.equipmentIds.length === 0 ||
        (exercise.equipmentId !== null && filters.equipmentIds.includes(exercise.equipmentId))),
  );
}

/** Sorted A–Z (Polish collation) and grouped by first letter. */
export function groupByLetter(exercises: LibraryExercise[]): LibrarySection[] {
  const sorted = [...exercises].sort((a, b) => collator.compare(a.name, b.name));
  const sections: LibrarySection[] = [];
  for (const exercise of sorted) {
    const letter = exercise.name.charAt(0).toLocaleUpperCase("pl");
    const last = sections.at(-1);
    if (last && last.letter === letter) last.exercises.push(exercise);
    else sections.push({ letter, exercises: [exercise] });
  }
  return sections;
}

/** Distinct muscle groups used in the library, sorted A–Z. */
export function muscleGroupOptions(exercises: LibraryExercise[]): string[] {
  const groups = new Set(exercises.flatMap((exercise) => exercise.muscleGroups));
  return [...groups].sort(collator.compare);
}

/** Second line of a library row: equipment, load type, unilateral. */
export function exerciseSubtitle(exercise: LibraryExercise): string {
  const parts = [exercise.equipmentName ?? "bez sprzętu", loadTypeLabels[exercise.loadType]];
  if (exercise.isUnilateral) parts.push("jednostronne");
  return parts.join(" · ");
}

/** "1 ćwiczenie", "3 ćwiczenia", "12 ćwiczeń" (Polish plural rules). */
export function exerciseCountLabel(count: number): string {
  const lastDigit = count % 10;
  const lastTwo = count % 100;
  if (count === 1) return "1 ćwiczenie";
  if (lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14)) {
    return `${count} ćwiczenia`;
  }
  return `${count} ćwiczeń`;
}
