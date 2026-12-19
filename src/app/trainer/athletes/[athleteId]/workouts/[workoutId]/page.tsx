import type { Metadata } from "next";
import { Check, MessageSquareText } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { BackLink } from "@/components/back-link";
import { AppHeader, PageShell, PageSkeleton } from "@/components/page-shell";
import { StatusPill } from "@/components/status-pill";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import {
  formatWorkoutStart,
  workingSetsLabel,
  workoutDayLabel,
  workoutDurationLabel,
  workoutStatusLabels,
  type ReviewSetRow,
} from "@/lib/workout/review";
import { loadTrainerWorkout, type TrainerWorkoutExercise } from "@/lib/workout/trainer-queries";
import { workoutStatusTones } from "../../workout-status";

export const metadata: Metadata = { title: "Trening podopiecznego · Own The Set" };

type Props = Pick<PageProps<"/trainer/athletes/[athleteId]/workouts/[workoutId]">, "params">;

export default function TrainerWorkoutPage({ params }: Props) {
  return (
    <PageShell>
      <Suspense fallback={<PageSkeleton />}>
        <Workout params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Workout({ params }: Props) {
  const { athleteId, workoutId } = await params;
  const path = `/trainer/athletes/${athleteId}/workouts/${workoutId}`;
  const user = await requireRole("trainer", path);
  const supabase = await createClient();
  const data = await loadTrainerWorkout(supabase, user.id, athleteId, workoutId);
  if (!data) notFound();

  const { athlete, workout, exercises } = data;
  const duration = workoutDurationLabel(workout.startedAt, workout.finishedAt);
  const workingSets = exercises.reduce(
    (sum, e) => sum + e.sets.filter((s) => s.kind === "working").length,
    0,
  );

  return (
    <>
      <BackLink href={`/trainer/athletes/${athlete.id}`} label={athlete.name} />
      <AppHeader
        title={workoutDayLabel(workout.weekNo, workout.dayLabel)}
        subtitle={[athlete.name, workout.planName].filter(Boolean).join(" · ")}
      />

      <div className="-mt-2 flex flex-col gap-2 text-sm text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <StatusPill tone={workoutStatusTones[workout.status]}>
            {workoutStatusLabels[workout.status]}
          </StatusPill>
          <span>{formatWorkoutStart(workout.startedAt)}</span>
        </div>
        <p>
          {duration ? `Czas: ${duration} · ` : null}
          <span className="font-numeric">{workingSetsLabel(workingSets)}</span>
        </p>
      </div>

      {workout.notes ? (
        <NoteCallout label="Notatka do treningu">{workout.notes}</NoteCallout>
      ) : null}

      {exercises.length > 0 ? (
        exercises.map((exercise) => <ExerciseReview key={exercise.id} exercise={exercise} />)
      ) : (
        <p className="text-sm text-muted-foreground">Ten trening nie ma ćwiczeń.</p>
      )}
    </>
  );
}

function ExerciseReview({ exercise }: { exercise: TrainerWorkoutExercise }) {
  const skipped = exercise.status === "skipped";
  return (
    <article
      aria-label={exercise.name}
      className={cn(
        "flex flex-col gap-3 rounded-card border p-4",
        skipped ? "bg-card/60" : "bg-card",
      )}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2
            className={cn(
              "font-semibold [overflow-wrap:anywhere]",
              skipped && "text-muted-foreground line-through",
            )}
          >
            {exercise.name}
          </h2>
          {exercise.plannedName ? (
            <p className="text-sm text-primary">Zamiennik, zamiast: {exercise.plannedName}</p>
          ) : null}
          <p className="text-sm text-muted-foreground">{exercise.guideline}</p>
          {exercise.ruleName ? (
            <p className="text-sm text-muted-foreground">Reguła: {exercise.ruleName}</p>
          ) : null}
        </div>
        {skipped ? <StatusPill tone="outline">Pominięte</StatusPill> : null}
      </header>

      {exercise.note ? (
        <NoteCallout label="Notatka podopiecznego">{exercise.note}</NoteCallout>
      ) : null}

      {exercise.sets.length > 0 ? (
        <SetTable name={exercise.name} sets={exercise.sets} />
      ) : skipped ? null : (
        <p className="text-sm text-muted-foreground">Brak zaliczonych serii.</p>
      )}
    </article>
  );
}

function SetTable({ name, sets }: { name: string; sets: ReviewSetRow[] }) {
  return (
    <table className="w-full table-fixed border-collapse text-sm" aria-label={`Serie: ${name}`}>
      <thead>
        <tr className="text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <th scope="col" className="w-12 pb-1.5 font-semibold">
            Seria
          </th>
          <th scope="col" className="pb-1.5 font-semibold">
            Wykonanie
          </th>
          <th scope="col" className="w-12 pb-1.5 text-center font-semibold">
            RIR
          </th>
          <th scope="col" className="w-28 pb-1.5 text-right font-semibold">
            Podpowiedź
          </th>
        </tr>
      </thead>
      <tbody>
        {sets.map((set) => (
          <SetRow key={set.id} set={set} />
        ))}
      </tbody>
    </table>
  );
}

function SetRow({ set }: { set: ReviewSetRow }) {
  return (
    <>
      <tr className="border-t border-border align-top">
        <th
          scope="row"
          className={cn(
            "py-2 text-left font-numeric font-semibold",
            set.kind === "warmup" ? "text-warmup" : "text-foreground",
          )}
        >
          {set.label}
        </th>
        <td className="py-2 font-numeric font-semibold">{set.values}</td>
        <td className="py-2 text-center font-numeric">{set.rir ?? "–"}</td>
        <td className="py-2 text-right">
          <SuggestionCell suggestion={set.suggestion} />
        </td>
      </tr>
      {set.note ? (
        <tr>
          <td colSpan={4} className="pb-2">
            <NoteCallout label={`Notatka do serii ${set.label}`}>{set.note}</NoteCallout>
          </td>
        </tr>
      ) : null}
    </>
  );
}

function SuggestionCell({ suggestion }: { suggestion: ReviewSetRow["suggestion"] }) {
  if (!suggestion) return <span className="text-muted-foreground">–</span>;
  if (suggestion.kind === "accepted") {
    return (
      <span className="inline-flex items-center gap-1 text-primary">
        <Check aria-hidden className="size-3.5" />
        Przyjęta
      </span>
    );
  }
  return (
    <span className="flex flex-col items-end">
      <span>Zmieniona</span>
      {suggestion.suggested ? (
        <span className="font-numeric text-xs whitespace-nowrap text-muted-foreground">
          sugerowano {suggestion.suggested}
        </span>
      ) : null}
    </span>
  );
}

/** Athlete notes stand out: the trainer must not miss "ból w prawym ramieniu". */
function NoteCallout({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-2 rounded-xl border border-warmup/40 bg-warmup/10 px-3 py-2.5 text-sm">
      <MessageSquareText aria-hidden className="mt-0.5 size-4 shrink-0 text-warmup" />
      <p className="min-w-0 [overflow-wrap:anywhere]">
        <span className="block text-xs font-semibold text-warmup">{label}</span>
        {children}
      </p>
    </div>
  );
}
