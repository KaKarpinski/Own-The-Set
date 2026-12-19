import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { AppHeader, PageShell, PageSkeleton } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/session";
import { CONDITIONS, parseConditionsParams } from "@/lib/progression/conditions";
import { draftFromParams } from "@/lib/rules/form";
import { createClient } from "@/lib/supabase/server";
import { DeleteRuleButton } from "../delete-rule-button";
import { RuleBuilder } from "../rule-builder";

export const metadata: Metadata = { title: "Reguła · Own The Set" };

type Props = PageProps<"/trainer/rules/[ruleId]">;

export default function RulePage({ params }: Props) {
  return (
    <PageShell>
      <BackLink href="/trainer/rules" label="Reguły progresji" />
      <Suspense fallback={<PageSkeleton />}>
        <Rule params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Rule({ params }: Pick<Props, "params">) {
  const { ruleId } = await params;
  const user = await requireRole("trainer", `/trainer/rules/${ruleId}`);
  if (!/^[0-9a-f-]{36}$/i.test(ruleId)) notFound();
  const supabase = await createClient();
  const [{ data: rule }, { count: usage }] = await Promise.all([
    supabase
      .from("progression_rules")
      .select("id, name, algorithm, params")
      .eq("id", ruleId)
      .eq("trainer_id", user.id)
      .maybeSingle(),
    // Exercises in the trainer's plans that use this rule (RLS: plans they can read).
    supabase
      .from("plan_exercise_progressions")
      .select("id", { count: "exact", head: true })
      .eq("rule_id", ruleId),
  ]);
  const parsed = rule?.algorithm === CONDITIONS ? parseConditionsParams(rule.params) : null;
  if (!rule || !parsed) notFound();

  return (
    <>
      <AppHeader title="Edytuj regułę" subtitle={rule.name} />
      <RuleBuilder ruleId={rule.id} initial={draftFromParams(rule.name, parsed)} />
      <DeleteRuleButton ruleId={rule.id} usage={usage ?? 0} />
    </>
  );
}
