import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { homePathFor, loginPathWithNext, type UserRole } from "./paths";

export type CurrentUser = {
  id: string;
  email: string | null;
  role: UserRole | null;
  displayName: string;
};

/**
 * Data access layer for the signed-in user. Verifies the session (JWT claims) and loads the
 * profile once per request. Reads cookies, so callers must render inside <Suspense>.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, display_name")
    .eq("id", claims.sub)
    .maybeSingle();
  if (!profile) return null;

  return {
    id: profile.id,
    email: typeof claims.email === "string" ? claims.email : null,
    role: profile.role,
    displayName: profile.display_name,
  };
});

/** Redirects to /login (returning to `currentPath` afterwards) when signed out. */
export async function requireUser(currentPath: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(loginPathWithNext(currentPath));
  return user;
}

/** Requires a specific role; anyone else is sent to their own home (or onboarding). */
export async function requireRole(role: UserRole, currentPath: string): Promise<CurrentUser> {
  const user = await requireUser(currentPath);
  if (user.role !== role) redirect(homePathFor(user.role));
  return user;
}
