"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { homePathFor, LOGIN_PATH, type UserRole } from "./paths";

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(LOGIN_PATH);
}

const SELECTABLE_ROLES: readonly UserRole[] = ["trainer", "athlete"];

/** One-time role choice after the first sign-in (public.choose_role RPC). */
export async function chooseRole(formData: FormData) {
  const role = formData.get("role");
  if (typeof role !== "string" || !SELECTABLE_ROLES.includes(role as UserRole)) {
    redirect(homePathFor(null));
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("choose_role", { p_role: role as UserRole });
  if (error) {
    // Most likely the role was already chosen (e.g. in another tab); the home path re-checks it.
    redirect("/");
  }
  redirect(homePathFor(data));
}
