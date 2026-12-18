import type { Metadata } from "next";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { AppHeader, PageShell, PageSkeleton } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/session";
import { emptyRule } from "@/lib/rules/form";
import { RuleBuilder } from "../rule-builder";

export const metadata: Metadata = { title: "Nowa reguła · Own The Set" };

export default function NewRulePage() {
  return (
    <PageShell>
      <BackLink href="/trainer/rules" label="Reguły progresji" />
      <Suspense fallback={<PageSkeleton />}>
        <NewRule />
      </Suspense>
    </PageShell>
  );
}

async function NewRule() {
  await requireRole("trainer", "/trainer/rules/new");
  return (
    <>
      <AppHeader title="Nowa reguła" subtitle="Jeżeli seria wyszła tak, to zmień ciężar tak" />
      <RuleBuilder initial={emptyRule()} />
    </>
  );
}
