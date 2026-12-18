import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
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
      <Link
        href="/trainer"
        className="-mb-2 inline-flex w-fit items-center gap-1 rounded-lg text-sm text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <ChevronLeft aria-hidden className="size-4" />
        Panel trenera
      </Link>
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
