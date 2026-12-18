import { z } from "zod";
import { planStatuses, type PlanStatus } from "./format";

export type NewPlanInput = {
  name: string;
  athlete_id: string;
  starts_on: string | null;
  weeks: number;
  days: number;
};

export type PlanSettingsInput = {
  name: string;
  athlete_id: string;
  starts_on: string | null;
  status: PlanStatus;
};

export type PlanFieldErrors = Partial<Record<keyof NewPlanInput | "status", string>>;
export type PlanParseResult<T> = { ok: true; data: T } | { ok: false; errors: PlanFieldErrors };

const name = z
  .string()
  .transform((value) => value.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(1, "Podaj nazwę planu.").max(120, "Nazwa może mieć najwyżej 120 znaków."));

const athleteId = z.uuid("Wybierz podopiecznego.");

const startsOn = z
  .string()
  .transform((value) => value.trim())
  .refine((value) => value === "" || /^\d{4}-\d{2}-\d{2}$/.test(value), "Podaj poprawną datę.")
  .transform((value) => (value === "" ? null : value));

const count = (min: number, max: number, message: string) =>
  z.coerce.number(message).int(message).min(min, message).max(max, message);

const newPlanSchema = z.object({
  name,
  athlete_id: athleteId,
  starts_on: startsOn,
  weeks: count(1, 52, "Plan może mieć od 1 do 52 tygodni."),
  days: count(1, 7, "Tydzień może mieć od 1 do 7 dni."),
});

const settingsSchema = z.object({
  name,
  athlete_id: athleteId,
  starts_on: startsOn,
  status: z.enum(planStatuses, "Wybierz status planu."),
});

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function collectErrors(error: z.ZodError): PlanFieldErrors {
  const errors: PlanFieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0] as keyof PlanFieldErrors | undefined;
    if (field && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

export function parseNewPlanForm(formData: FormData): PlanParseResult<NewPlanInput> {
  const result = newPlanSchema.safeParse({
    name: text(formData, "name"),
    athlete_id: text(formData, "athlete_id"),
    starts_on: text(formData, "starts_on"),
    weeks: text(formData, "weeks"),
    days: text(formData, "days"),
  });
  return result.success
    ? { ok: true, data: result.data }
    : { ok: false, errors: collectErrors(result.error) };
}

export function parsePlanSettingsForm(formData: FormData): PlanParseResult<PlanSettingsInput> {
  const result = settingsSchema.safeParse({
    name: text(formData, "name"),
    athlete_id: text(formData, "athlete_id"),
    starts_on: text(formData, "starts_on"),
    status: text(formData, "status"),
  });
  return result.success
    ? { ok: true, data: result.data }
    : { ok: false, errors: collectErrors(result.error) };
}
