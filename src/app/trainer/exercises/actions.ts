"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { parseExerciseForm, parseOverrideForm, type FieldErrors } from "@/lib/exercises/form";
import { createClient } from "@/lib/supabase/server";

export type FormState = { errors: FieldErrors; message: string | null; saved: boolean };

const LIBRARY = "/trainer/exercises";

function idFrom(formData: FormData): string | null {
  const id = formData.get("id");
  return typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}

/** Creates or updates one of the trainer's own exercises, then goes back to the library. */
export async function saveExercise(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("trainer", LIBRARY);
  const parsed = parseExerciseForm(formData);
  if (!parsed.ok) {
    return { errors: parsed.errors, message: "Popraw zaznaczone pola.", saved: false };
  }

  const supabase = await createClient();
  const id = idFrom(formData);
  // RLS limits updates to the trainer's own exercises; the filter on owner keeps the intent clear.
  const { error } = id
    ? await supabase
        .from("exercises")
        .update(parsed.data)
        .eq("id", id)
        .eq("owner_trainer_id", user.id)
    : await supabase.from("exercises").insert({ ...parsed.data, owner_trainer_id: user.id });
  if (error) {
    return {
      errors: {},
      message: "Nie udało się zapisać ćwiczenia. Spróbuj ponownie.",
      saved: false,
    };
  }
  redirect(LIBRARY);
}

/** Hides an own exercise from the library. Plans that use it keep working. */
export async function archiveExercise(formData: FormData) {
  const user = await requireRole("trainer", LIBRARY);
  const id = idFrom(formData);
  if (!id) return;
  const supabase = await createClient();
  const { error } = await supabase
    .from("exercises")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id)
    .eq("owner_trainer_id", user.id);
  if (error) throw new Error("Nie udało się zarchiwizować ćwiczenia.");
  redirect(LIBRARY);
}

/** Saves the trainer's own notes and video for a base exercise; empty fields remove them. */
export async function saveOverride(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("trainer", LIBRARY);
  const id = idFrom(formData);
  if (!id) return { errors: {}, message: "Nie znaleziono ćwiczenia.", saved: false };
  const parsed = parseOverrideForm(formData);
  if (!parsed.ok) {
    return { errors: parsed.errors, message: "Popraw zaznaczone pola.", saved: false };
  }

  const supabase = await createClient();
  const isEmpty = parsed.data.default_cues === null && parsed.data.video_url === null;
  const { error } = isEmpty
    ? await supabase
        .from("trainer_exercise_overrides")
        .delete()
        .eq("trainer_id", user.id)
        .eq("exercise_id", id)
    : await supabase.from("trainer_exercise_overrides").upsert({
        trainer_id: user.id,
        exercise_id: id,
        ...parsed.data,
      });
  if (error) {
    return { errors: {}, message: "Nie udało się zapisać. Spróbuj ponownie.", saved: false };
  }
  refresh();
  return { errors: {}, message: null, saved: true };
}
