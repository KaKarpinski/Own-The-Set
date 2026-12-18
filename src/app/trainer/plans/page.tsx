import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { AppHeader, PageShell, PageSkeleton } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/session";
import { formatPlanDate, weekCountLabel } from "@/lib/plans/format";
import { loadPlans } from "@/lib/plans/queries";
import { createClient } from "@/lib/supabase/server";
import { StatusBadge } from "./status-badge";

export const metadata: Metadata = { title: "Plany treningowe · Own The Set" };

export default function PlansPage() {
  return (
    <PageShell>
      <BackLink href="/trainer" label="Panel trenera" />
      <Suspense fallback={<PageSkeleton />}>
        <Plans />
      </Suspense>
    </PageShell>
  );
}

async function Plans() {
  const user = await requireRole("trainer", "/trainer/plans");
  const supabase = await createClient();
  const plans = await loadPlans(supabase, user.id);

  return (
    <>
      <AppHeader title="Plany treningowe" subtitle="Plany Twoich podopiecznych" />

      <Link
        href="/trainer/plans/new"
        className="flex h-14 items-center gap-3 rounded-card border border-dashed border-input px-4 font-medium transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <span className="flex size-8 items-center justify-center rounded-lg bg-secondary text-primary">
          <Plus aria-hidden className="size-4" />
        </span>
        Nowy plan
      </Link>

      {plans.length > 0 ? (
        <ul
          className="flex flex-col divide-y divide-border overflow-hidden rounded-card border bg-card"
          data-testid="plan-list"
        >
          {plans.map((plan) => (
            <li key={plan.id}>
              <Link
                href={`/trainer/plans/${plan.id}`}
                className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="font-medium [overflow-wrap:anywhere]">{plan.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {[
                      plan.athleteName,
                      weekCountLabel(plan.weekCount),
                      plan.startsOn ? `od ${formatPlanDate(plan.startsOn)}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <StatusBadge status={plan.status} />
                <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-card border border-dashed px-5 py-10 text-center text-sm text-muted-foreground">
          Nie masz jeszcze planów. Utwórz pierwszy dla swojego podopiecznego.
        </p>
      )}
    </>
  );
}
