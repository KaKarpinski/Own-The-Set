import type { Database } from "@/lib/supabase/database.types";

export type UserRole = Database["public"]["Enums"]["user_role"];

export const LOGIN_PATH = "/login";
export const ONBOARDING_PATH = "/onboarding";

/** Where a signed-in user lands, based on their role (null = has not picked one yet). */
export function homePathFor(role: UserRole | null): string {
  switch (role) {
    case "trainer":
      return "/trainer";
    case "athlete":
      return "/app";
    case "admin":
      return "/admin";
    default:
      return ONBOARDING_PATH;
  }
}

/**
 * Sanitizes a post-login redirect target. Only same-origin relative paths are allowed,
 * so `?next=` cannot be used as an open redirect.
 */
export function safeNextPath(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 512) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null;
  try {
    const url = new URL(value, "http://local.invalid");
    if (url.origin !== "http://local.invalid") return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

/** Builds /login?next=… for a protected path. */
export function loginPathWithNext(next: string): string {
  const safe = safeNextPath(next);
  return safe && safe !== "/" ? `${LOGIN_PATH}?next=${encodeURIComponent(safe)}` : LOGIN_PATH;
}
