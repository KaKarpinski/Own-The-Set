import type { Database } from "@/lib/supabase/database.types";

export type PlanStatus = Database["public"]["Enums"]["plan_status"];

export const planStatuses = [
  "draft",
  "active",
  "archived",
] as const satisfies readonly PlanStatus[];

export const planStatusLabels: Record<PlanStatus, string> = {
  draft: "Szkic",
  active: "Aktywny",
  archived: "Zarchiwizowany",
};

/** Default day labels: A, B, C… */
export function dayLabels(count: number): string[] {
  return Array.from({ length: count }, (_, i) => String.fromCharCode(65 + i));
}

/** Picks the Polish plural form: one, few (2–4, 22–24…), many. */
export function plural(count: number, one: string, few: string, many: string): string {
  if (count === 1) return one;
  const lastDigit = count % 10;
  const lastTwo = count % 100;
  return lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14) ? few : many;
}

export function weekCountLabel(count: number): string {
  return `${count} ${plural(count, "tydzień", "tygodnie", "tygodni")}`;
}

export function dayCountLabel(count: number): string {
  return `${count} ${plural(count, "dzień", "dni", "dni")}`;
}

export type PrescriptionSummaryInput = {
  sets: number;
  rep_min: number | null;
  rep_max: number | null;
  duration_s: number | null;
  rir_min: number | null;
  rir_max: number | null;
  rest_s: number | null;
  tempo: string | null;
  target_weight_kg: number | null;
};

function range(min: number | null, max: number | null): string | null {
  if (min === null && max === null) return null;
  if (min === null || max === null || min === max) return String(min ?? max);
  return `${min}–${max}`;
}

const kgFormat = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2 });

/** One line of a prescription, e.g. "4 × 8–12 · RIR 2 · 120 s · tempo 3121 · 70 kg". */
export function prescriptionSummary(p: PrescriptionSummaryInput): string {
  const reps = range(p.rep_min, p.rep_max);
  const volume =
    p.duration_s !== null
      ? `${p.sets} × ${p.duration_s} s`
      : reps !== null
        ? `${p.sets} × ${reps}`
        : `${p.sets} ${plural(p.sets, "seria", "serie", "serii")}`;
  const parts = [volume];
  const rir = range(p.rir_min, p.rir_max);
  if (rir !== null) parts.push(`RIR ${rir}`);
  if (p.rest_s !== null) parts.push(`${p.rest_s} s`);
  if (p.tempo) parts.push(`tempo ${p.tempo}`);
  if (p.target_weight_kg !== null) parts.push(`${kgFormat.format(p.target_weight_kg)} kg`);
  return parts.join(" · ");
}

const dateFormat = new Intl.DateTimeFormat("pl-PL", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** "4 stycznia 2027" from an ISO date (YYYY-MM-DD), read as a calendar day. */
export function formatPlanDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return dateFormat.format(new Date(year, month - 1, day));
}

/**
 * Labels for the exercises of a day, in order: plain exercises are numbered 1, 2, 3…,
 * superset members get their group letter and place in the group (A1, A2).
 */
export function prescriptionBadges(items: { supersetGroup: string | null }[]): string[] {
  const groupCounts = new Map<string, number>();
  let plain = 0;
  return items.map((item) => {
    if (item.supersetGroup) {
      const n = (groupCounts.get(item.supersetGroup) ?? 0) + 1;
      groupCounts.set(item.supersetGroup, n);
      return `${item.supersetGroup}${n}`;
    }
    plain += 1;
    return String(plain);
  });
}
