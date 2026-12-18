import type { Metadata } from "next";
import { Suspense } from "react";
import { AppHeader, Card, PageShell, PageSkeleton } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Trening · Own The Set" };

export default function AthletePage() {
  return (
    <PageShell>
      <Suspense fallback={<PageSkeleton />}>
        <AthleteHome />
      </Suspense>
    </PageShell>
  );
}

async function AthleteHome() {
  const user = await requireRole("athlete", "/app");
  const supabase = await createClient();
  const { data: trainers } = await supabase
    .from("trainer_athletes")
    .select("trainer_id, trainer:profiles!trainer_athletes_trainer_id_fkey(display_name)")
    .eq("athlete_id", user.id)
    .eq("status", "active");

  return (
    <>
      <AppHeader title={`Cześć, ${user.displayName || "sportowcu"}`} subtitle="Twój trening" />

      <Card>
        <h2 className="text-lg font-semibold">Trener</h2>
        {trainers && trainers.length > 0 ? (
          <ul className="flex flex-col gap-1" data-testid="trainer-list">
            {trainers.map((row) => (
              <li key={row.trainer_id} className="font-medium">
                {row.trainer?.display_name || "Twój trener"}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Nie masz jeszcze trenera. Poproś go o link zaproszenia i otwórz go na tym telefonie.
          </p>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Plan treningowy</h2>
        <p className="text-sm text-muted-foreground">
          Tu pojawi się plan od trenera i dzisiejszy trening.
        </p>
      </Card>
    </>
  );
}
