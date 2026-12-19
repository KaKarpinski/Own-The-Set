import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { AppHeader, PageShell, PageSkeleton } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/session";
import { loadEquipment, loadExerciseLibrary } from "@/lib/exercises/queries";
import { loadPlanDay, loadPlanProgressions } from "@/lib/plans/queries";
import { loadRuleOptions } from "@/lib/rules/queries";
import { createClient } from "@/lib/supabase/server";
import { DayEditor } from "./day-editor";

export const metadata: Metadata = { title: "Edytor dnia · Own The Set" };

type Props = PageProps<"/trainer/plans/[planId]/days/[dayId]">;

export default function DayEditorPage({ params }: Props) {
  return (
    <PageShell>
      <Suspense fallback={<PageSkeleton />}>
        <Editor params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Editor({ params }: Pick<Props, "params">) {
  const { planId, dayId } = await params;
  const user = await requireRole("trainer", `/trainer/plans/${planId}/days/${dayId}`);
  const supabase = await createClient();
  const [day, exercises, equipment, rules] = await Promise.all([
    loadPlanDay(supabase, user.id, planId, dayId),
    loadExerciseLibrary(supabase, user.id),
    loadEquipment(supabase),
    loadRuleOptions(supabase, user.id),
  ]);
  if (!day) notFound();
  const progressions = await loadPlanProgressions(supabase, day.planId);

  const planHref = `/trainer/plans/${day.planId}?week=${day.weekNo}`;
  return (
    <>
      <BackLink href={planHref} label={day.planName} />
      <AppHeader
        title={`Dzień ${day.label}`}
        subtitle={`Tydzień ${day.weekNo} · ${day.planName}`}
      />
      <DayEditor
        planId={day.planId}
        dayId={day.id}
        initialItems={day.items}
        initialProgressions={progressions}
        rules={rules}
        exercises={exercises}
        equipment={equipment}
      />
    </>
  );
}
