import type { Metadata } from "next";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { AppHeader, PageShell, PageSkeleton } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/session";
import { groupByLetter, muscleGroupOptions } from "@/lib/exercises/library";
import { loadEquipment, loadExerciseLibrary } from "@/lib/exercises/queries";
import { createClient } from "@/lib/supabase/server";
import { emptyExercise, valuesFrom } from "@/lib/exercises/form-values";
import { ExerciseForm } from "../exercise-form";

export const metadata: Metadata = { title: "Nowe ćwiczenie · Own The Set" };

export default function NewExercisePage({ searchParams }: PageProps<"/trainer/exercises/new">) {
  return (
    <PageShell>
      <BackLink href="/trainer/exercises" label="Biblioteka ćwiczeń" />
      <Suspense fallback={<PageSkeleton />}>
        <NewExercise searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function NewExercise({
  searchParams,
}: Pick<PageProps<"/trainer/exercises/new">, "searchParams">) {
  const user = await requireRole("trainer", "/trainer/exercises/new");
  const supabase = await createClient();
  const [library, equipment, { from }] = await Promise.all([
    loadExerciseLibrary(supabase, user.id),
    loadEquipment(supabase),
    searchParams,
  ]);
  const sorted = groupByLetter(library).flatMap((section) => section.exercises);
  // "?from=<id>" opens the form pre-filled from a library exercise ("Utwórz własną wersję").
  const source = typeof from === "string" ? library.find((e) => e.id === from) : undefined;
  const initial = source
    ? { ...valuesFrom(source), name: `${source.name} (własne)` }
    : emptyExercise;

  return (
    <>
      <AppHeader
        title="Nowe ćwiczenie"
        subtitle="Własne ćwiczenie widzisz tylko Ty i Twoi podopieczni"
      />
      <ExerciseForm
        initial={initial}
        equipment={equipment}
        muscleGroupOptions={muscleGroupOptions(library)}
        copySources={sorted}
      />
    </>
  );
}
