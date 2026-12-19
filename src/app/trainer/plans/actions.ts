"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { parseDayItems } from "@/lib/plans/day";
import { dayLabels } from "@/lib/plans/format";
import { parseNewPlanForm, parsePlanSettingsForm, type PlanFieldErrors } from "@/lib/plans/form";
import { parseDayProgressions } from "@/lib/plans/progression";
import { createClient } from "@/lib/supabase/server";

export type PlanFormState = { errors: PlanFieldErrors; message: string | null; saved: boolean };

const PLANS = "/trainer/plans";

/** Creates a draft plan with empty weeks and days (one transaction in create_plan). */
export async function createPlan(_prev: PlanFormState, formData: FormData): Promise<PlanFormState> {
  await requireRole("trainer", `${PLANS}/new`);
  const parsed = parseNewPlanForm(formData);
  if (!parsed.ok) {
    return { errors: parsed.errors, message: "Popraw zaznaczone pola.", saved: false };
  }

  const supabase = await createClient();
  const { data: planId, error } = await supabase.rpc("create_plan", {
    p_athlete_id: parsed.data.athlete_id,
    p_name: parsed.data.name,
    p_weeks: parsed.data.weeks,
    p_day_labels: dayLabels(parsed.data.days),
    ...(parsed.data.starts_on ? { p_starts_on: parsed.data.starts_on } : {}),
  });
  if (error || !planId) {
    return {
      errors: {},
      message:
        error?.code === "22023" ? error.message : "Nie udało się utworzyć planu. Spróbuj ponownie.",
      saved: false,
    };
  }
  redirect(`${PLANS}/${planId}`);
}

/** Renames the plan, moves it to another athlete, or changes its status. */
export async function savePlanSettings(
  _prev: PlanFormState,
  formData: FormData,
): Promise<PlanFormState> {
  const user = await requireRole("trainer", PLANS);
  const planId = formData.get("id");
  if (typeof planId !== "string" || !/^[0-9a-f-]{36}$/i.test(planId)) {
    return { errors: {}, message: "Nie znaleziono planu.", saved: false };
  }
  const parsed = parsePlanSettingsForm(formData);
  if (!parsed.ok) {
    return { errors: parsed.errors, message: "Popraw zaznaczone pola.", saved: false };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("plans")
    .update(parsed.data)
    .eq("id", planId)
    .eq("trainer_id", user.id);
  if (error?.code === "23505") {
    // The unique index allows one active plan per athlete; another trainer's plan holds it.
    return {
      errors: {},
      message: "Ten podopieczny ma już aktywny plan u innego trenera.",
      saved: false,
    };
  }
  if (error) {
    return { errors: {}, message: "Nie udało się zapisać planu. Spróbuj ponownie.", saved: false };
  }
  refresh();
  return { errors: {}, message: null, saved: true };
}

export type DaySaveResult = { saved: boolean; message: string | null };

/** Saves the whole day and its exercises' progression settings in one transaction (save_plan_day). */
export async function saveDay(
  planId: string,
  dayId: string,
  itemsJson: string,
  progressionsJson: string,
): Promise<DaySaveResult> {
  await requireRole("trainer", `${PLANS}/${planId}/days/${dayId}`);
  const items = parseDayItems(itemsJson);
  const progressions = parseDayProgressions(progressionsJson);
  if (!items || !progressions || !/^[0-9a-f-]{36}$/i.test(dayId)) {
    return { saved: false, message: "Nie udało się odczytać zmian. Odśwież stronę." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_plan_day", {
    p_day_id: dayId,
    p_items: items,
    p_progressions: progressions,
  });
  if (error) {
    const known = error.code === "22023" || error.code === "42501";
    return {
      saved: false,
      message: known ? error.message : "Nie udało się zapisać dnia. Spróbuj ponownie.",
    };
  }
  refresh();
  return { saved: true, message: null };
}

export type DuplicateWeekState = { message: string | null };

/** Copies a week with its days and prescriptions as the plan's new last week, then opens it. */
export async function duplicateWeek(
  _prev: DuplicateWeekState,
  formData: FormData,
): Promise<DuplicateWeekState> {
  const planId = String(formData.get("plan_id") ?? "");
  const weekId = String(formData.get("week_id") ?? "");
  await requireRole("trainer", `${PLANS}/${planId}`);
  const uuid = /^[0-9a-f-]{36}$/i;
  if (!uuid.test(planId) || !uuid.test(weekId)) return { message: "Nie znaleziono tygodnia." };

  const supabase = await createClient();
  const { data: weekNo, error } = await supabase.rpc("duplicate_plan_week", {
    p_week_id: weekId,
  });
  if (error) {
    const known = error.code === "22023" || error.code === "42501";
    return { message: known ? error.message : "Nie udało się skopiować tygodnia." };
  }
  redirect(`${PLANS}/${planId}?week=${weekNo}`);
}
