"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";
import { newId } from "@/lib/ids";
import { createClient } from "@/lib/supabase/client";
import { startWorkout } from "@/lib/workout/persist";
import { cn } from "@/lib/utils";

/** Starts the day's workout with an id made on the phone, then opens the workout screen. */
export function StartWorkoutButton({
  dayId,
  label,
  primary,
}: {
  dayId: string;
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
    try {
      await startWorkout(createClient(), workoutId, dayId);
      router.push(`/app/workouts/${workoutId}`);
    } catch {
      setError("Nie udało się rozpocząć treningu. Spróbuj ponownie.");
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
