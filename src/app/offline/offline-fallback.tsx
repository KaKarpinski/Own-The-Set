"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { PageShell, PageSkeleton } from "@/components/page-shell";
import { LocalWorkout } from "@/app/app/workouts/[workoutId]/local-workout";

const WORKOUT_PATH = /^\/app\/workouts\/([0-9a-f-]{36})\/?$/i;

const noSubscription = () => () => {};

export function OfflineFallback() {
  // Prerendered at /offline but shown at the address the athlete opened: read that address only
  // on the phone (null while prerendering and hydrating).
  const path = useSyncExternalStore(
    noSubscription,
    () => window.location.pathname,
    () => null,
  );

  if (path === null) {
    return (
      <PageShell>
        <PageSkeleton />
      </PageShell>
    );
  }
  const workoutId = WORKOUT_PATH.exec(path)?.[1];
  // Offline there is no session check: the copy on this phone is opened as it is.
  if (workoutId) return <LocalWorkout workoutId={workoutId} />;

  return (
    <PageShell>
      <h1 className="text-2xl font-semibold tracking-tight">Brak połączenia</h1>
      <p className="text-muted-foreground">
        Ta strona nie jest zapisana na telefonie. Otwórz ją ponownie, gdy wróci sieć.
      </p>
      <Link href="/app" className="text-primary underline-offset-4 hover:underline">
        Wróć do strony głównej
      </Link>
    </PageShell>
  );
}
