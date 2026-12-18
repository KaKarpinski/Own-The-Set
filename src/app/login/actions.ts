"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { safeNextPath } from "@/lib/auth/paths";
import { getRequestOrigin } from "@/lib/request-origin";
import { createClient } from "@/lib/supabase/server";

export type EmailSignInState = {
  step: "email" | "code";
  email: string;
  error: string | null;
};

const emailSchema = z.email();
const codeSchema = z.string().regex(/^\d{6}$/);

function authErrorMessage(status: number | undefined, fallback: string) {
  if (status === 429) return "Za dużo prób. Odczekaj chwilę i spróbuj ponownie.";
  return fallback;
}

/**
 * Email sign-in in two steps: "send" emails a 6-digit code, "verify" checks it and signs in.
 * New accounts are created on the fly (the role is chosen on the onboarding screen).
 */
export async function emailSignIn(
  prev: EmailSignInState,
  formData: FormData,
): Promise<EmailSignInState> {
  const intent = formData.get("intent");
  const next = safeNextPath(formData.get("next"));

  if (intent === "change-email") {
    return { step: "email", email: prev.email, error: null };
  }

  const supabase = await createClient();

  if (intent === "send") {
    const email = String(formData.get("email") ?? "")
      .trim()
      .toLowerCase();
    if (!emailSchema.safeParse(email).success) {
      return { step: "email", email, error: "Wpisz poprawny adres e-mail." };
    }
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true },
    });
    if (error) {
      return {
        step: "email",
        email,
        error: authErrorMessage(error.status, "Nie udało się wysłać kodu. Spróbuj ponownie."),
      };
    }
    return { step: "code", email, error: null };
  }

  if (intent === "verify") {
    const token = String(formData.get("code") ?? "").replace(/\s/g, "");
    if (!codeSchema.safeParse(token).success) {
      return { ...prev, step: "code", error: "Kod ma 6 cyfr." };
    }
    const { error } = await supabase.auth.verifyOtp({ email: prev.email, token, type: "email" });
    if (error) {
      return {
        ...prev,
        step: "code",
        error: authErrorMessage(error.status, "Nieprawidłowy albo wygasły kod."),
      };
    }
    redirect(next ?? "/");
  }

  return prev;
}

export async function signInWithGoogle(formData: FormData) {
  const next = safeNextPath(formData.get("next"));
  const origin = await getRequestOrigin();
  const callback = new URL("/auth/callback", origin);
  if (next) callback.searchParams.set("next", next);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callback.toString() },
  });
  if (error || !data.url) {
    redirect("/login?error=oauth");
  }
  redirect(data.url);
}
