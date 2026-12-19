import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, MessageSquareText } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { AppHeader, Card, PageShell, PageSkeleton } from "@/components/page-shell";
import { StatusPill } from "@/components/status-pill";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  formatWorkoutStart,
  workingSetsLabel,
  workoutDayLabel,
  workoutDurationLabel,
  workoutStatusLabels,
} from "@/lib/workout/review";
import { loadAthleteWorkouts, type TrainerWorkoutItem } from "@/lib/workout/trainer-queries";
import { workoutStatusTones } from "./workout-status";

export const metadata: Metadata = { title: "Podopieczny · Own The Set" };

type Props = PageProps<"/trainer/athletes/[athleteId]">;

export default function AthletePage({ params }: Pick<Props, "params">) {
  return (
    <PageShell>
      <BackLink href="/trainer" label="Panel trenera" />
      <Suspense fallback={<PageSkeleton />}>
        <Athlete params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Athlete({ params }: Pick<Props, "params">) {
  const { athleteId } = await params;
  const user = await requireRole("trainer", `/trainer/athletes/${athleteId}`);
  const supabase = await createClient();
  const data = await loadAthleteWorkouts(supabase, user.id, athleteId);
  if (!data) notFound();

  const { athlete, activePlan, workouts } = data;

  return (
    <>
      <AppHeader title={athlete.name} subtitle="Podopieczny" />

      <Card>
        <h2 className="text-lg font-semibold">Aktywny plan</h2>
        {activePlan ? (
          <Link
            href={`/trainer/plans/${activePlan.id}`}
            className="-my-1 flex items-center justify-between gap-3 rounded-lg py-1 font-medium hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">{activePlan.name}</span>
            <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
          </Link>
        ) : (
          <p className="text-sm text-muted-foreground">
            Podopieczny nie ma aktywnego planu. Utwórz go albo aktywuj w zakładce „Plany
            treningowe”.
          </p>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Treningi</h2>
        {workouts.length > 0 ? (
          <ul className="flex flex-col divide-y divide-border" aria-label="Treningi podopiecznego">
            {workouts.map((workout) => (
              <WorkoutRow
                key={workout.id}
                athleteId={athlete.id}
                workout={workout}
                showPlan={workout.planName !== null && workout.planName !== activePlan?.name}
              />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Podopieczny nie zaczął jeszcze żadnego treningu.
          </p>
        )}
      </Card>
    </>
  );
}

function WorkoutRow({
  athleteId,
  workout,
  showPlan,
}: {
  athleteId: string;
  workout: TrainerWorkoutItem;
  showPlan: boolean;
}) {
  const duration = workoutDurationLabel(workout.startedAt, workout.finishedAt);
  return (
    <li className="py-1 first:pt-0 last:pb-0">
      <Link
        href={`/trainer/athletes/${athleteId}/workouts/${workout.id}`}
        className="-mx-2 flex flex-col gap-2 rounded-xl px-2 py-2 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="font-semibold">
              {workoutDayLabel(workout.weekNo, workout.dayLabel)}
            </span>
            <span className="text-sm text-muted-foreground">
              {formatWorkoutStart(workout.startedAt)}
              {duration ? <span className="whitespace-nowrap"> · {duration}</span> : null}
            </span>
            {showPlan ? (
              <span className="text-xs [overflow-wrap:anywhere] text-muted-foreground">
                {workout.planName}
              </span>
            ) : null}
          </div>
          <StatusPill tone={workoutStatusTones[workout.status]}>
            {workoutStatusLabels[workout.status]}
          </StatusPill>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span className="font-numeric text-muted-foreground">
            {workingSetsLabel(workout.workingSets)}
          </span>
          {workout.hasNote ? (
            <StatusPill tone="note">
              <MessageSquareText aria-hidden className="size-3.5" />
              Notatka
            </StatusPill>
          ) : null}
        </div>
      </Link>
    </li>
  );
}
