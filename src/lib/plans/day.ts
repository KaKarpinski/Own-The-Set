import { z } from "zod";
import type { LoadType } from "@/lib/exercises/library";
import type { PrescriptionSummaryInput } from "./format";

/** The stored values of one prescription, as the database keeps them. */
export type PrescriptionValues = PrescriptionSummaryInput & { notes: string | null };

/** The prescription sheet's text fields; numbers are parsed on "Gotowe". */
export type PrescriptionDraft = {
  sets: string;
  repMin: string;
  repMax: string;
  durationS: string;
  rirMin: string;
  rirMax: string;
  restS: string;
  tempo: string;
  weightKg: string;
  notes: string;
};

export type DraftErrors = Partial<Record<keyof PrescriptionDraft, string>>;

/** Whether the load type uses a target weight; body weight and timed holds do not. */
export function usesWeight(loadType: LoadType): boolean {
  return loadType !== "bodyweight" && loadType !== "time";
}

/** Starting values for an exercise just added to a day. */
export function defaultValues(loadType: LoadType): PrescriptionValues {
  const base = {
    sets: 3,
    rep_min: null,
    rep_max: null,
    duration_s: null,
    rir_min: null,
    rir_max: null,
    rest_s: 120,
    tempo: null,
    target_weight_kg: null,
    notes: null,
  };
  return loadType === "time"
    ? { ...base, duration_s: 30, rest_s: 60 }
    : { ...base, rep_min: 8, rep_max: 12, rir_min: 2 };
}

const text = (value: number | string | null) => (value === null ? "" : String(value));

export function toDraft(values: PrescriptionValues): PrescriptionDraft {
  return {
    sets: text(values.sets),
    repMin: text(values.rep_min),
    repMax: text(values.rep_max),
    durationS: text(values.duration_s),
    rirMin: text(values.rir_min),
    rirMax: text(values.rir_max),
    restS: text(values.rest_s),
    tempo: text(values.tempo),
    weightKg:
      values.target_weight_kg === null ? "" : String(values.target_weight_kg).replace(".", ","),
    notes: text(values.notes),
  };
}

type IntResult = { value: number | null } | { error: string };

function int(raw: string, min: number, max: number, message: string): IntResult {
  const value = raw.trim();
  if (value === "") return { value: null };
  if (!/^\d+$/.test(value)) return { error: message };
  const n = Number(value);
  return n < min || n > max ? { error: message } : { value: n };
}

/**
 * Checks the sheet's fields against the table's limits. Timed exercises take a duration
 * instead of reps; body weight and timed exercises drop the target weight.
 */
export function parseDraft(
  draft: PrescriptionDraft,
  loadType: LoadType,
): { ok: true; values: PrescriptionValues } | { ok: false; errors: DraftErrors } {
  const errors: DraftErrors = {};
  const read = (key: keyof PrescriptionDraft, min: number, max: number, message: string) => {
    const result = int(draft[key], min, max, message);
    if ("error" in result) {
      errors[key] = result.error;
      return null;
    }
    return result.value;
  };

  const sets = read("sets", 1, 20, "Podaj od 1 do 20 serii.");
  if (sets === null && !errors.sets) errors.sets = "Podaj od 1 do 20 serii.";

  const timed = loadType === "time";
  const repMin = timed ? null : read("repMin", 0, 200, "Podaj liczbę od 0 do 200.");
  const repMax = timed ? null : read("repMax", 0, 200, "Podaj liczbę od 0 do 200.");
  if (!timed && repMin === null && repMax === null && !errors.repMin && !errors.repMax) {
    errors.repMin = "Podaj liczbę powtórzeń.";
  }
  if (repMin !== null && repMax !== null && repMin > repMax) {
    errors.repMax = "Górna granica nie może być mniejsza od dolnej.";
  }

  const durationS = timed ? read("durationS", 1, 3600, "Podaj czas od 1 do 3600 s.") : null;
  if (timed && durationS === null && !errors.durationS) {
    errors.durationS = "Podaj czas od 1 do 3600 s.";
  }

  const rirMin = read("rirMin", 0, 10, "RIR to liczba od 0 do 10.");
  const rirMax = read("rirMax", 0, 10, "RIR to liczba od 0 do 10.");
  if (rirMin !== null && rirMax !== null && rirMin > rirMax) {
    errors.rirMax = "Górna granica nie może być mniejsza od dolnej.";
  }

  const restS = read("restS", 0, 1800, "Przerwa to od 0 do 1800 s.");

  const tempo = draft.tempo.trim().toUpperCase();
  if (tempo !== "" && !/^[0-9X]{3,4}$/.test(tempo)) {
    errors.tempo = "Tempo to 3–4 cyfry, np. 3121 (X = eksplozywnie).";
  }

  let weight: number | null = null;
  const rawWeight = draft.weightKg.trim().replace(",", ".");
  if (usesWeight(loadType) && rawWeight !== "") {
    const n = Number(rawWeight);
    if (!/^\d+(\.\d{1,2})?$/.test(rawWeight) || n > 9999) {
      errors.weightKg = "Podaj ciężar w kg, np. 72,5.";
    } else {
      weight = n;
    }
  }

  const notes = draft.notes.trim();
  if (notes.length > 500) errors.notes = "Uwagi mogą mieć najwyżej 500 znaków.";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    values: {
      sets: sets ?? 1,
      rep_min: repMin,
      rep_max: repMax,
      duration_s: durationS,
      rir_min: rirMin,
      rir_max: rirMax,
      rest_s: restS,
      tempo: tempo === "" ? null : tempo,
      target_weight_kg: weight,
      notes: notes === "" ? null : notes,
    },
  };
}

// ---------------------------------------------------------------------------
// Order and supersets. A superset is a run of neighbouring items with the same letter.
// ---------------------------------------------------------------------------

type Groupable = { key: string; supersetGroup: string | null };

export type Block<T> = { group: string | null; items: T[] };

/** Splits the day into blocks: each superset is one block, every other item its own. */
export function toBlocks<T extends Groupable>(items: T[]): Block<T>[] {
  const blocks: Block<T>[] = [];
  for (const item of items) {
    const last = blocks.at(-1);
    if (item.supersetGroup && last?.group === item.supersetGroup) last.items.push(item);
    else blocks.push({ group: item.supersetGroup, items: [item] });
  }
  return blocks;
}

/**
 * Relabels supersets A, B, C… in order of appearance and turns one-item groups back into
 * plain items. Keeps the labels in step with what the athlete sees (A1, A2, B1…).
 */
export function normalizeGroups<T extends Groupable>(items: T[]): T[] {
  const blocks = toBlocks(items);
  let next = 0;
  return blocks.flatMap((block): T[] => {
    if (!block.group || block.items.length < 2) {
      return block.items.map((item) => ({ ...item, supersetGroup: null }));
    }
    const letter = String.fromCharCode(65 + next++);
    return block.items.map((item) => ({ ...item, supersetGroup: letter }));
  });
}

/** Moves a whole block (a superset or a single item) one place up or down. */
export function moveBlock<T extends Groupable>(items: T[], blockIndex: number, delta: -1 | 1): T[] {
  const blocks = toBlocks(items);
  const target = blockIndex + delta;
  if (target < 0 || target >= blocks.length) return items;
  [blocks[blockIndex], blocks[target]] = [blocks[target], blocks[blockIndex]];
  return normalizeGroups(blocks.flatMap((block) => block.items));
}

/** Moves an item one place within its superset. */
export function moveInGroup<T extends Groupable>(items: T[], key: string, delta: -1 | 1): T[] {
  const index = items.findIndex((item) => item.key === key);
  const target = index + delta;
  const group = items[index]?.supersetGroup;
  if (!group || items[target]?.supersetGroup !== group) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function removeItem<T extends Groupable>(items: T[], key: string): T[] {
  return normalizeGroups(items.filter((item) => item.key !== key));
}

/**
 * Joins the selected items into one superset, placed where the first of them was.
 * Selected items leave any superset they were in.
 */
export function groupItems<T extends Groupable>(items: T[], keys: string[]): T[] {
  const selected = items.filter((item) => keys.includes(item.key));
  if (selected.length < 2) return items;
  const marker = "\u0000";
  const joined = selected.map((item) => ({ ...item, supersetGroup: marker }));
  const result: T[] = [];
  let placed = false;
  for (const item of items) {
    if (!keys.includes(item.key)) {
      result.push(item);
    } else if (!placed) {
      result.push(...joined);
      placed = true;
    }
  }
  return normalizeGroups(result);
}

export function ungroup<T extends Groupable>(items: T[], group: string): T[] {
  return normalizeGroups(
    items.map((item) => (item.supersetGroup === group ? { ...item, supersetGroup: null } : item)),
  );
}

// ---------------------------------------------------------------------------
// Server-side check of the whole day before it goes to save_plan_day.
// ---------------------------------------------------------------------------

const intOrNull = (min: number, max: number) => z.number().int().min(min).max(max).nullable();

const dayItem = z
  .object({
    id: z.uuid().nullable(),
    exercise_id: z.uuid(),
    superset_group: z
      .string()
      .regex(/^[A-Z]$/)
      .nullable(),
    sets: z.number().int().min(1).max(20),
    rep_min: intOrNull(0, 200),
    rep_max: intOrNull(0, 200),
    duration_s: intOrNull(1, 3600),
    rir_min: intOrNull(0, 10),
    rir_max: intOrNull(0, 10),
    rest_s: intOrNull(0, 1800),
    tempo: z
      .string()
      .regex(/^[0-9X]{3,4}$/)
      .nullable(),
    target_weight_kg: z.number().min(0).max(9999).nullable(),
    notes: z.string().max(500).nullable(),
  })
  .refine((p) => p.rep_min === null || p.rep_max === null || p.rep_min <= p.rep_max)
  .refine((p) => p.rir_min === null || p.rir_max === null || p.rir_min <= p.rir_max);

export type DayItemInput = z.infer<typeof dayItem>;

const dayItems = z.array(dayItem).max(40);

/** Parses the editor's JSON payload; null when it is not a valid day. */
export function parseDayItems(json: unknown): DayItemInput[] | null {
  if (typeof json !== "string") return null;
  try {
    const result = dayItems.safeParse(JSON.parse(json));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
