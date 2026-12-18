"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function createInvite() {
  const user = await requireRole("trainer", "/trainer");
  const supabase = await createClient();
  const { error } = await supabase.from("trainer_invites").insert({ trainer_id: user.id });
  if (error) throw new Error("Nie udało się utworzyć zaproszenia.");
  refresh();
}

export async function deleteInvite(formData: FormData) {
  await requireRole("trainer", "/trainer");
  const id = formData.get("id");
  if (typeof id !== "string") return;
  const supabase = await createClient();
  // RLS limits the delete to the trainer's own invites.
  await supabase.from("trainer_invites").delete().eq("id", id);
  refresh();
}
