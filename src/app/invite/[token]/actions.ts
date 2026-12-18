"use server";

import { redirect } from "next/navigation";
import { loginPathWithNext } from "@/lib/auth/paths";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type AcceptInviteState = { error: string | null };

export async function acceptInvite(
  _prev: AcceptInviteState,
  formData: FormData,
): Promise<AcceptInviteState> {
  const token = String(formData.get("token") ?? "");
  const user = await getCurrentUser();
  if (!user) redirect(loginPathWithNext(`/invite/${token}`));

  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_invite", { p_token: token });
  // accept_invite raises user-facing (Polish) messages for expected cases.
  if (error) return { error: error.message || "Nie udało się przyjąć zaproszenia." };

  redirect("/app");
}
