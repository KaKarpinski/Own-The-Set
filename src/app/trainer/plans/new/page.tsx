import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { AppHeader, Card, PageShell, PageSkeleton } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/session";
import { loadActiveAthletes } from "@/lib/plans/queries";
import { createClient } from "@/lib/supabase/server";
import { NewPlanForm } from "./new-plan-form";

export const metadata: Metadata = { title: "Nowy plan · Own The Set" };

export default function NewPlanPage() {
  return (
    <PageShell>
      <BackLink href="/trainer/plans" label="Plany treningowe" />
      <Suspense fallback={<PageSkeleton />}>
        <NewPlan />
      </Suspense>
    </PageShell>
  );
}

async function NewPlan() {
  const user = await requireRole("trainer", "/trainer/plans/new");
  const supabase = await createClient();
  const athletes = await loadActiveAthletes(supabase, user.id);

  return (
    <>
      <AppHeader title="Nowy plan" subtitle="Plan powstaje jako szkic, podopieczny go nie widzi" />
      {athletes.length > 0 ? (
        <NewPlanForm athletes={athletes} />
      ) : (
        <Card>
          <p className="text-sm text-muted-foreground">
            Plan tworzysz dla konkretnego podopiecznego, a nie masz jeszcze żadnego. Zaproś go z
            panelu trenera.
          </p>
          <Link
            href="/trainer"
            className="inline-flex h-12 items-center justify-center rounded-xl bg-primary text-base font-semibold text-primary-foreground hover:bg-primary/85 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            Zaproś podopiecznego
          </Link>
        </Card>
      )}
    </>
  );
}
