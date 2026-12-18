"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { archiveExercise } from "./actions";

/** Two-step archive: the first click asks for confirmation. */
export function ArchiveButton({ exerciseId }: { exerciseId: string }) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="h-12 rounded-xl text-base font-medium text-destructive hover:bg-destructive/10 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        Archiwizuj ćwiczenie
      </button>
    );
  }

  return (
    <form
      action={archiveExercise}
      className="flex flex-col gap-3 rounded-card border border-destructive/40 bg-destructive/10 p-4"
    >
      <input type="hidden" name="id" value={exerciseId} />
      <p className="text-sm">
        Ćwiczenie zniknie z biblioteki. Plany, w których już jest, zostaną bez zmian.
      </p>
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
      {pending ? "Archiwizuję…" : "Tak, archiwizuj"}
    </button>
  );
}
