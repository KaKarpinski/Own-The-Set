"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import type { Json } from "@/lib/supabase/database.types";
import { parseRuleForm, type RuleErrors } from "@/lib/rules/form";
import { createClient } from "@/lib/supabase/server";

export type RuleFormState = { errors: RuleErrors; message: string | null };

const RULES = "/trainer/rules";

function idFrom(formData: FormData, key = "id"): string | null {
  const id = formData.get(key);
  return typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}

/** Creates or updates one of the trainer's conditional rules, then goes back to the list. */
export async function saveRule(_prev: RuleFormState, formData: FormData): Promise<RuleFormState> {
  const user = await requireRole("trainer", RULES);
  const parsed = parseRuleForm(formData);
  if (!parsed.ok) return { errors: parsed.errors, message: "Popraw zaznaczone pola." };

  const supabase = await createClient();
  const id = idFrom(formData);
  const row = { ...parsed.data, params: parsed.data.params as unknown as NonNullable<Json> };
  // RLS limits writes to the trainer's own rules; the trainer filter keeps the intent clear.
  const { error } = id
    ? await supabase.from("progression_rules").update(row).eq("id", id).eq("trainer_id", user.id)
    : await supabase.from("progression_rules").insert({ ...row, trainer_id: user.id });
  if (error) return { errors: {}, message: "Nie udało się zapisać reguły. Spróbuj ponownie." };
  redirect(RULES);
}

/** Deletes an own rule. Logged sets keep their values; their rule_id becomes null. */
export async function deleteRule(formData: FormData) {
  const user = await requireRole("trainer", RULES);
  const id = idFrom(formData);
  if (!id) return;
  const supabase = await createClient();
  const { error } = await supabase
    .from("progression_rules")
    .delete()
    .eq("id", id)
    .eq("trainer_id", user.id);
  if (error) throw new Error("Nie udało się usunąć reguły.");
  redirect(RULES);
}

/** Makes an own rule the default; without `ruleId` the system rule applies again. */
export async function setDefaultRule(formData: FormData) {
  await requireRole("trainer", RULES);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_default_progression_rule", {
    // NULL clears the default; the generated types do not mark the argument nullable.
    p_rule_id: idFrom(formData, "ruleId") as string,
  });
  if (error) throw new Error("Nie udało się ustawić domyślnej reguły.");
  refresh();
}
