import { z } from "zod";
import { loadTypes, type LoadType } from "./library";

/** Exercise fields as the database stores them (column names). */
export type ExerciseInput = {
  name: string;
  equipment_id: string | null;
  load_type: LoadType;
  is_unilateral: boolean;
  muscle_groups: string[];
  video_url: string | null;
  default_cues: string | null;
};

export type ExerciseField = keyof ExerciseInput;
export type FieldErrors = Partial<Record<ExerciseField, string>>;

/** Trims, turns blank into null. */
const optionalText = (max: number, message: string) =>
  z
    .string()
    .transform((value) => value.trim())
    .pipe(z.string().max(max, message))
    .transform((value) => (value === "" ? null : value));

const videoUrl = z
  .string()
  .transform((value) => value.trim())
  .refine((value) => value === "" || /^https?:\/\/\S+$/i.test(value), {
    message: "Link musi zaczynać się od http:// albo https://.",
  })
  .transform((value) => (value === "" ? null : value));

const exerciseSchema = z.object({
  name: z
    .string()
    .transform((value) => value.trim().replace(/\s+/g, " "))
    .pipe(
      z.string().min(1, "Podaj nazwę ćwiczenia.").max(120, "Nazwa może mieć najwyżej 120 znaków."),
    ),
  equipment_id: z
    .string()
    .transform((value) => (value === "" ? null : value))
    .pipe(z.uuid("Wybierz sprzęt z listy.").nullable()),
  load_type: z.enum(loadTypes, "Wybierz typ obciążenia."),
  is_unilateral: z.boolean(),
  muscle_groups: z
    .array(z.string())
    .transform((groups) => [
      ...new Set(
        groups.map((group) => group.trim().toLocaleLowerCase("pl")).filter((group) => group),
      ),
    ])
    .pipe(z.array(z.string().max(40, "Nazwa partii może mieć najwyżej 40 znaków.")).max(10)),
  video_url: videoUrl,
  default_cues: optionalText(2000, "Wskazówki mogą mieć najwyżej 2000 znaków."),
});

const overrideSchema = z.object({
  video_url: videoUrl,
  default_cues: optionalText(2000, "Wskazówki mogą mieć najwyżej 2000 znaków."),
});

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function collectErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0] as ExerciseField | undefined;
    if (field && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

export type ParseResult<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

/** Reads the exercise form (see exercise-form.tsx for the field names). */
export function parseExerciseForm(formData: FormData): ParseResult<ExerciseInput> {
  const result = exerciseSchema.safeParse({
    name: text(formData, "name"),
    equipment_id: text(formData, "equipment_id"),
    load_type: text(formData, "load_type"),
    is_unilateral: formData.get("is_unilateral") === "on",
    muscle_groups: formData.getAll("muscle_groups").filter((v) => typeof v === "string"),
    video_url: text(formData, "video_url"),
    default_cues: text(formData, "default_cues"),
  });
  return result.success
    ? { ok: true, data: result.data }
    : { ok: false, errors: collectErrors(result.error) };
}

export type OverrideInput = Pick<ExerciseInput, "video_url" | "default_cues">;

/** Reads the trainer's notes and video for a base exercise. */
export function parseOverrideForm(formData: FormData): ParseResult<OverrideInput> {
  const result = overrideSchema.safeParse({
    video_url: text(formData, "video_url"),
    default_cues: text(formData, "default_cues"),
  });
  return result.success
    ? { ok: true, data: result.data }
    : { ok: false, errors: collectErrors(result.error) };
}
