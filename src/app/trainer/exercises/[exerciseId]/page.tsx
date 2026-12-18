import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Copy, ExternalLink } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { AppHeader, Card, PageShell, PageSkeleton } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/session";
import { exerciseSubtitle, muscleGroupOptions } from "@/lib/exercises/library";
import { loadEquipment, loadExerciseDetail, loadExerciseLibrary } from "@/lib/exercises/queries";
import { createClient } from "@/lib/supabase/server";
import { ArchiveButton } from "../archive-button";
import { valuesFrom } from "@/lib/exercises/form-values";
import { ExerciseForm } from "../exercise-form";
import { OverrideForm } from "../override-form";

export const metadata: Metadata = { title: "Ćwiczenie · Own The Set" };

type Props = PageProps<"/trainer/exercises/[exerciseId]">;

export default function ExercisePage({ params }: Props) {
  return (
    <PageShell>
      <BackLink href="/trainer/exercises" label="Biblioteka ćwiczeń" />
      <Suspense fallback={<PageSkeleton />}>
        <Exercise params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Exercise({ params }: Pick<Props, "params">) {
  const { exerciseId } = await params;
  const user = await requireRole("trainer", `/trainer/exercises/${exerciseId}`);
  const supabase = await createClient();
  const exercise = await loadExerciseDetail(supabase, user.id, exerciseId);
  if (!exercise) notFound();

  if (exercise.isOwn) {
    const [library, equipment] = await Promise.all([
      loadExerciseLibrary(supabase, user.id),
      loadEquipment(supabase),
    ]);
    return (
      <>
        <AppHeader title="Edytuj ćwiczenie" subtitle={exercise.name} />
        <ExerciseForm
          exerciseId={exercise.id}
          initial={valuesFrom(exercise)}
          equipment={equipment}
          muscleGroupOptions={muscleGroupOptions(library)}
        />
        <ArchiveButton exerciseId={exercise.id} />
      </>
    );
  }

  return (
    <>
      <AppHeader title={exercise.name} subtitle="Ćwiczenie z biblioteki bazowej" />

      <Card>
        <dl className="flex flex-col gap-3 text-sm">
          <Row label="Sprzęt i typ">{exerciseSubtitle(exercise)}</Row>
          {exercise.muscleGroups.length > 0 ? (
            <Row label="Partie">{exercise.muscleGroups.join(", ")}</Row>
          ) : null}
          {exercise.aliases.length > 0 ? (
            <Row label="Inne nazwy">{exercise.aliases.join(", ")}</Row>
          ) : null}
          {exercise.baseVideoUrl ? (
            <Row label="Wideo">
              <a
                href={exercise.baseVideoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
              >
                Otwórz <ExternalLink aria-hidden className="size-3.5" />
              </a>
            </Row>
          ) : null}
          <Row label="Wskazówki z biblioteki">{exercise.baseCues ?? "Brak"}</Row>
        </dl>
        <p className="text-sm text-muted-foreground">
          Biblioteką bazową zarządza administrator. Możesz dopisać własne wskazówki i wideo albo
          utworzyć własną wersję ćwiczenia.
        </p>
      </Card>

      <OverrideForm
        exerciseId={exercise.id}
        baseCues={exercise.baseCues}
        baseVideoUrl={exercise.baseVideoUrl}
        initialCues={exercise.override?.defaultCues ?? ""}
        initialVideoUrl={exercise.override?.videoUrl ?? ""}
      />

      <Link
        href={`/trainer/exercises/new?from=${exercise.id}`}
        className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-input bg-secondary text-base font-medium hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <Copy aria-hidden className="size-4" />
        Utwórz własną wersję
      </Link>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="whitespace-pre-line">{children}</dd>
    </div>
  );
}
