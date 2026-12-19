"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";
import { newId } from "@/lib/ids";
import { offlineDb } from "@/lib/offline/db";
import { createClient } from "@/lib/supabase/client";
import { workoutFromPack } from "@/lib/workout/day-pack";
import { findOpenWorkout, saveLocalWorkout } from "@/lib/workout/local";
import { startWorkout } from "@/lib/workout/persist";
import { initSession } from "@/lib/workout/session";
import { workoutQueue } from "@/lib/workout/sync";
import { cn } from "@/lib/utils";

/**
 * Starts the day's workout with an id made on the phone, then opens the workout screen.
 * With the day packed on the phone (src/lib/workout/day-pack.ts) the workout is built here and
 * its start goes through the outbox, so it works without the network; otherwise the start is
 * sent straight away. A workout of this day already started on the phone and not finished is
 * opened instead: the home may not know it yet.
 */
export function StartWorkoutButton({
  dayId,
  athleteId,
  label,
  primary,
}: {
  dayId: string;
  athleteId: string;
  label: string;
  primary: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setPending(true);
    setError(null);
    const workoutId = newId();
    let packed = false;
    try {
      const db = offlineDb();
      const open = await findOpenWorkout(db.workouts, athleteId, dayId).catch(() => null);
      if (open) {
        router.push(`/app/workouts/${open.id}`);
        return;
      }
      const pack = await db.dayPacks.get(dayId).catch(() => undefined);
      if (pack?.athleteId === athleteId) {
        packed = true;
        const startedAt = new Date().toISOString();
        const { workout, exerciseIds } = workoutFromPack(pack, workoutId, startedAt, newId);
        await saveLocalWorkout(db.workouts, {
          id: workoutId,
          athleteId,
          workout,
          library: pack.library,
          state: initSession(workout, newId),
          finishedAt: null,
        });
        await workoutQueue().enqueue([
          { type: "startWorkout", workoutId, planDayId: dayId, startedAt, exerciseIds },
        ]);
      } else {
        await startWorkout(createClient(), workoutId, dayId);
      }
      router.push(`/app/workouts/${workoutId}`);
    } catch {
      // Only the next day is packed on the phone; any other day needs the network to start.
      setError(
        !packed && !navigator.onLine
          ? "Ten dzień nie jest zapisany na telefonie. Rozpocznij go, gdy wróci sieć."
          : "Nie udało się rozpocząć treningu. Spróbuj ponownie.",
      );
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={start}
        disabled={pending}
        aria-label={label}
        className={cn(
          "inline-flex h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60",
          primary
            ? "bg-primary text-primary-foreground hover:bg-primary/85"
            : "border border-input bg-secondary hover:bg-accent",
        )}
      >
        <Play aria-hidden className="size-4" />
        {pending ? "Startuję…" : "Rozpocznij"}
      </button>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
