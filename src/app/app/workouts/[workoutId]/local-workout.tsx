"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageShell, PageSkeleton } from "@/components/page-shell";
import { offlineDb } from "@/lib/offline/db";
import type { LocalWorkout as Stored } from "@/lib/workout/local";
import { WorkoutScreen } from "./workout-screen";

/**
 * A workout the server does not know yet: started on the phone, its start still waits in the
 * outbox. Shown from the copy on the phone; "not found" when there is none. Without `athleteId`
 * (the offline page, which cannot check the session) any copy on this phone is shown.
 */
export function LocalWorkout({ workoutId, athleteId }: { workoutId: string; athleteId?: string }) {
  const [local, setLocal] = useState<Stored | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    offlineDb()
      .workouts.get(workoutId)
      .then((stored) => stored ?? null)
      .catch(() => null)
      .then((stored) => {
        if (active) {
          const mine = stored && (athleteId === undefined || stored.athleteId === athleteId);
          setLocal(mine && stored.workout ? stored : null);
        }
      });
    return () => {
      active = false;
    };
  }, [workoutId, athleteId]);

  if (local === undefined) {
    return (
      <PageShell>
        <PageSkeleton />
      </PageShell>
    );
  }
  if (local === null) {
    return (
      <PageShell>
        <h1 className="text-2xl font-semibold tracking-tight">Nie znaleziono treningu</h1>
        <p className="text-muted-foreground">
          Ten trening nie istnieje albo został rozpoczęty na innym urządzeniu.
        </p>
        <Link href="/app" className="text-primary underline-offset-4 hover:underline">
          Wróć do strony głównej
        </Link>
      </PageShell>
    );
  }
  return <WorkoutScreen key={local.id} workout={local.workout} library={local.library} />;
}
