"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { usageLabel } from "@/lib/plans/progression";
import { deleteRule } from "./actions";

/**
 * Two-step delete: the first click asks for confirmation. `usage` = exercises in plans that use
 * the rule; they go back to the default rule.
 */
export function DeleteRuleButton({ ruleId, usage }: { ruleId: string; usage: number }) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="h-12 rounded-xl text-base font-medium text-destructive hover:bg-destructive/10 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        Usuń regułę
      </button>
    );
  }

  return (
    <form
      action={deleteRule}
      className="flex flex-col gap-3 rounded-card border border-destructive/40 bg-destructive/10 p-4"
    >
      <input type="hidden" name="id" value={ruleId} />
      <p className="text-sm">
        Reguła zniknie. Zapisane serie zostaną, bez powiązania z regułą. Jeśli była domyślna, wróci
        reguła przykładowa.
      </p>
      {usage > 0 ? (
        <p className="text-sm font-medium">
          Reguła jest ustawiona {usageLabel(usage)} w planach. Te ćwiczenia przejdą na regułę
          domyślną.
        </p>
      ) : null}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className="h-11 flex-1 rounded-xl border border-input bg-secondary text-sm font-medium hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          Anuluj
        </button>
        <ConfirmButton />
      </div>
    </form>
  );
}

function ConfirmButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="h-11 flex-1 rounded-xl bg-destructive text-sm font-semibold text-white hover:bg-destructive/85 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60"
    >
      {pending ? "Usuwam…" : "Tak, usuń"}
    </button>
  );
}
