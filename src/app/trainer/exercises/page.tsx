import type { Metadata } from "next";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { AppHeader, PageShell, PageSkeleton } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/session";
import { exerciseCountLabel } from "@/lib/exercises/library";
import { loadEquipment, loadExerciseLibrary } from "@/lib/exercises/queries";
import { createClient } from "@/lib/supabase/server";
import { ExerciseLibrary } from "./exercise-library";

export const metadata: Metadata = { title: "Biblioteka ćwiczeń · Own The Set" };

export default function ExercisesPage() {
  return (
    <PageShell>
      <BackLink href="/trainer" label="Panel trenera" />
      <Suspense fallback={<PageSkeleton />}>
        <ExercisesContent />
      </Suspense>
    </PageShell>
  );
}

async function ExercisesContent() {
  const user = await requireRole("trainer", "/trainer/exercises");
  const supabase = await createClient();
  const [exercises, equipment] = await Promise.all([
    loadExerciseLibrary(supabase, user.id),
    loadEquipment(supabase),
  ]);

  return (
    <>
      <AppHeader title="Biblioteka ćwiczeń" subtitle={exerciseCountLabel(exercises.length)} />
      <ExerciseLibrary exercises={exercises} equipment={equipment} />
    </>
  );
}
