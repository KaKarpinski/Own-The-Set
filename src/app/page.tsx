import { Suspense } from "react";
import { connection } from "next/server";
import { Button } from "@/components/ui/button";
import { getPublicEnv } from "@/lib/env";

// Strona tymczasowa z kroku 1: potwierdza theme i połączenie z lokalnym Supabase.
// Zastąpią ją widoki z kroków 3 i 8.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-5 py-12">
      <header className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">Own The Set</p>
        <h1 className="text-3xl font-semibold tracking-tight">Szkielet aplikacji</h1>
        <p className="text-muted-foreground">
          Plan od trenera, logowanie serii i podpowiedź ciężaru na kolejną serię.
        </p>
      </header>

      <section className="flex flex-col gap-4 rounded-card border bg-card p-5">
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-muted-foreground">Przykład liczb</span>
          <span className="font-numeric text-3xl font-semibold tabular-nums">
            70 <span className="text-base text-muted-foreground">kg</span> × 8
          </span>
        </div>
        <Suspense fallback={<SupabaseStatusView state="checking" />}>
          <SupabaseStatus />
        </Suspense>
        <Button size="lg" className="h-11 rounded-xl text-base">
          Zalicz serię
        </Button>
      </section>
    </main>
  );
}

async function SupabaseStatus() {
  await connection();
  let ok = false;
  try {
    const env = getPublicEnv();
    const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/health`, {
      headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    ok = res.ok;
  } catch {
    ok = false;
  }
  return <SupabaseStatusView state={ok ? "ok" : "down"} />;
}

const statusCopy = {
  checking: { label: "Sprawdzam połączenie z Supabase…", dot: "bg-muted-foreground" },
  ok: { label: "Supabase: połączono", dot: "bg-primary" },
  down: { label: "Supabase: brak połączenia (pnpm db:start)", dot: "bg-destructive" },
} as const;

function SupabaseStatusView({ state }: { state: keyof typeof statusCopy }) {
  const { label, dot } = statusCopy[state];
  return (
    <p className="flex items-center gap-2 text-sm" data-testid="supabase-status" data-state={state}>
      <span className={`size-2 rounded-full ${dot}`} aria-hidden />
      {label}
    </p>
  );
}
