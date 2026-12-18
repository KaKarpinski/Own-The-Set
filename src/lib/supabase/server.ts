import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getPublicEnv } from "@/lib/env";
import type { Database } from "./database.types";

// Klient Supabase dla Server Components, Server Actions i Route Handlers.
// Odświeżanie sesji w proxy (dawne middleware) dochodzi w kroku 3.
export async function createClient() {
  const env = getPublicEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Wywołane z Server Component: zapis ciasteczek jest tam niemożliwy.
            // Sesję odświeży proxy (krok 3).
          }
        },
      },
    },
  );
}
