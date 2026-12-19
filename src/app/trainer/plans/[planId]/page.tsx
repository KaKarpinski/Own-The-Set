import type { Metadata } from "next";
import Link from "next/link";
import { Pencil } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { AppHeader, Card, PageShell, PageSkeleton } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/session";
import { exerciseCountLabel } from "@/lib/exercises/library";
import {
  formatPlanDate,
  prescriptionBadges,
  prescriptionSummary,
  weekCountLabel,
} from "@/lib/plans/format";
import {
  loadActiveAthletes,
  loadActivePlanNames,
  loadPlan,
  loadPlanProgressionList,
  type PlanDay,
} from "@/lib/plans/queries";
import { loadRuleOptions } from "@/lib/rules/queries";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { DuplicateWeekButton } from "../duplicate-week-button";
import { ExerciseProgressions } from "./exercise-progressions";
import { PlanSettingsForm } from "../plan-settings-form";
import { StatusBadge } from "../status-badge";

export const metadata: Metadata = { title: "Plan · Own The Set" };

type Props = PageProps<"/trainer/plans/[planId]">;

export default function PlanPage({ params, searchParams }: Props) {
  return (
    <PageShell>
      <BackLink href="/trainer/plans" label="Plany treningowe" />
      <Suspense fallback={<PageSkeleton />}>
        <Plan params={params} searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Plan({ params, searchParams }: Props) {
  const [{ planId }, { week }] = await Promise.all([params, searchParams]);
  const user = await requireRole("trainer", `/trainer/plans/${planId}`);
  const supabase = await createClient();
  const [plan, athletes, activePlans, rules] = await Promise.all([
    loadPlan(supabase, user.id, planId),
    loadActiveAthletes(supabase, user.id),
    loadActivePlanNames(supabase, user.id),
    loadRuleOptions(supabase, user.id),
  ]);
  if (!plan) notFound();
  // Settings of exercises no longer in any day stay stored but are not listed.
  const inPlan = new Set(
    plan.weeks.flatMap((w) => w.days.flatMap((d) => d.prescriptions.map((p) => p.exerciseId))),
  );
  const progressions = (await loadPlanProgressionList(supabase, plan.id)).filter((row) =>
    inPlan.has(row.exerciseId),
  );

  const weekNo = Number(typeof week === "string" ? week : 1);
  const current = plan.weeks.find((w) => w.weekNo === weekNo) ?? plan.weeks[0];
  // The current athlete stays selectable even if the relation has ended.
  const athleteOptions = athletes.some((a) => a.id === plan.athleteId)
    ? athletes
    : [{ id: plan.athleteId, name: plan.athleteName }, ...athletes];

  return (
    <>
      <AppHeader
        title={plan.name}
        subtitle={[
          plan.athleteName,
          weekCountLabel(plan.weeks.length),
          plan.startsOn ? `od ${formatPlanDate(plan.startsOn)}` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      />

      <div className="-mt-2 flex items-center gap-2">
        <StatusBadge status={plan.status} />
        {plan.status === "draft" ? (
          <span className="text-sm text-muted-foreground">Podopieczny jeszcze go nie widzi.</span>
        ) : null}
      </div>

      <PlanSettingsForm
        planId={plan.id}
        initial={{
          name: plan.name,
          athleteId: plan.athleteId,
          startsOn: plan.startsOn ?? "",
          status: plan.status,
        }}
        athletes={athleteOptions}
        activePlans={activePlans.filter((p) => p.id !== plan.id)}
      />

      <ExerciseProgressions rows={progressions} rules={rules} />

      {current ? (
        <>
          <nav
            aria-label="Tygodnie planu"
            className="-mx-5 [scrollbar-width:none] overflow-x-auto px-5"
          >
            <ul className="flex w-max gap-2">
              {plan.weeks.map((w) => {
                const isCurrent = w.id === current.id;
                return (
                  <li key={w.id}>
                    <Link
                      href={`/trainer/plans/${plan.id}?week=${w.weekNo}`}
                      scroll={false}
                      aria-current={isCurrent ? "page" : undefined}
                      className={cn(
                        "inline-flex h-11 items-center rounded-full border px-4 text-sm whitespace-nowrap transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                        isCurrent
                          ? "border-primary bg-primary font-semibold text-primary-foreground"
                          : "border-input bg-card hover:bg-accent",
                      )}
                    >
                      Tydzień {w.weekNo}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="flex flex-col gap-4" data-testid="week-days">
            {current.days.map((day) => (
              <DayCard key={day.id} day={day} href={`/trainer/plans/${plan.id}/days/${day.id}`} />
            ))}
          </div>
          <DuplicateWeekButton planId={plan.id} weekId={current.id} weekNo={current.weekNo} />
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Ten plan nie ma jeszcze tygodni.</p>
      )}
    </>
  );
}

/** Summary of one day with a link to its editor. */
function DayCard({ day, href }: { day: PlanDay; href: string }) {
  const badges = prescriptionBadges(day.prescriptions);
  const rows = day.prescriptions.map((p, i) => ({ ...p, badge: badges[i] }));

  return (
    <Card className="gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold">Dzień {day.label}</h2>
        <span className="text-sm text-muted-foreground">
          {exerciseCountLabel(day.prescriptions.length)}
        </span>
      </div>
      {rows.length > 0 ? (
        <ol className="flex flex-col gap-3">
          {rows.map((row) => (
            <li key={row.id} className="flex gap-3">
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-lg font-numeric text-sm font-bold",
                  row.supersetGroup ? "bg-primary-tint text-primary" : "bg-secondary text-primary",
                )}
              >
                {row.badge}
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="font-medium [overflow-wrap:anywhere]">{row.exerciseName}</span>
                <span className="text-sm text-muted-foreground">{prescriptionSummary(row)}</span>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">Brak ćwiczeń.</p>
      )}
      <Link
        href={href}
        aria-label={`Edytuj dzień ${day.label}`}
        className="mt-1 inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-input bg-secondary px-4 text-sm font-medium transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <Pencil aria-hidden className="size-4" />
        Edytuj dzień
      </Link>
    </Card>
  );
}
