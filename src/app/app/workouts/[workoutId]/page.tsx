import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageShell, PageSkeleton } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { loadWorkout } from "@/lib/workout/queries";
import { formatDecimal } from "@/lib/workout/session";
import type { WorkoutData } from "@/lib/workout/types";
import { LocalWorkout } from "./local-workout";
import { formatDuration } from "./time";
import { WorkoutScreen } from "./workout-screen";

export const metadata: Metadata = { title: "Trening · Own The Set" };

type Props = PageProps<"/app/workouts/[workoutId]">;

export default function WorkoutPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <PageShell>
          <PageSkeleton />
        </PageShell>
      }
    >
      <Workout params={params} />
    </Suspense>
  );
}

async function Workout({ params }: Pick<Props, "params">) {
  const { workoutId } = await params;
  const user = await requireRole("athlete", `/app/workouts/${workoutId}`);
  const supabase = await createClient();
  const data = await loadWorkout(supabase, user.id, workoutId);
  // Not on the server yet: started on the phone, the start still waits in the outbox.
  if (!data) return <LocalWorkout workoutId={workoutId} athleteId={user.id} />;

  if (data.workout.status !== "in_progress") return <Summary workout={data.workout} />;
  // The key restarts the screen's state when the server sends a fresh workout.
  return <WorkoutScreen key={data.workout.id} workout={data.workout} library={data.library} />;
}

function Summary({ workout }: { workout: WorkoutData }) {
  const end = workout.finishedAt ? new Date(workout.finishedAt) : new Date(workout.startedAt);
  const seconds = (end.getTime() - new Date(workout.startedAt).getTime()) / 1000;
  const counted = workout.exercises.filter((e) => e.status !== "skipped");
  const done = counted.reduce((n, e) => n + e.logs.filter((l) => l.kind === "working").length, 0);
  const planned = counted.reduce(
    (n, e) => n + Math.max(e.prescription.sets, e.logs.filter((l) => l.kind === "working").length),
    0,
  );

  return (
    <PageShell>
      <section className="flex flex-col items-center gap-3 pt-6 text-center">
        <p className="text-sm font-bold tracking-[0.12em] text-primary">TRENING ZAKOŃCZONY</p>
        <p className="font-numeric text-6xl font-semibold tabular-nums">
          {formatDuration(seconds)}
        </p>
        <p className="text-muted-foreground">
          {workout.weekNo !== null
            ? `Tydzień ${workout.weekNo} · Dzień ${workout.dayLabel} · `
            : ""}
          Zaliczone serie: {done} z {planned}
        </p>
      </section>

      <ul className="flex flex-col gap-2">
        {[...workout.exercises]
          .sort((a, b) => a.position - b.position)
          .map((exercise) => {
            const working = [...exercise.logs]
              .filter((l) => l.kind === "working")
              .sort((a, b) => a.setNo - b.setNo);
            const sets = working
              .map((l) =>
                exercise.exercise.loadType === "time"
                  ? `${l.durationS ?? 0} s`
                  : l.weightKg !== null && exercise.exercise.loadType !== "bodyweight"
                    ? `${formatDecimal(l.weightKg)} × ${l.reps ?? 0}`
                    : `× ${l.reps ?? 0}`,
              )
              .join(", ");
            return (
              <li key={exercise.id} className="flex flex-col gap-1 rounded-card border bg-card p-4">
                <span className="font-semibold">{exercise.exercise.name}</span>
                <span className="text-sm text-muted-foreground">
                  {exercise.status === "skipped" ? "Pominięte" : sets || "Bez zaliczonych serii"}
                </span>
              </li>
            );
          })}
      </ul>

      <Link
        href="/app"
        className="inline-flex h-13 items-center justify-center rounded-xl bg-primary text-base font-semibold text-primary-foreground hover:bg-primary/85 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        Wróć do strony głównej
      </Link>
    </PageShell>
  );
}
