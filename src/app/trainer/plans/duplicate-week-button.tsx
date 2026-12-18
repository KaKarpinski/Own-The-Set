"use client";

import { useActionState } from "react";
import { Copy } from "lucide-react";
import { duplicateWeek, type DuplicateWeekState } from "./actions";

const initialState: DuplicateWeekState = { message: null };

/** "Duplikuj tydzień N": copies the week to the end of the plan and opens the copy. */
export function DuplicateWeekButton({
  planId,
  weekId,
  weekNo,
}: {
  planId: string;
  weekId: string;
  weekNo: number;
}) {
  const [state, formAction, pending] = useActionState(duplicateWeek, initialState);
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="plan_id" value={planId} />
      <input type="hidden" name="week_id" value={weekId} />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-dashed border-input px-4 text-sm font-medium transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60"
      >
        <Copy aria-hidden className="size-4" />
        {pending ? "Kopiuję…" : `Duplikuj tydzień ${weekNo}`}
      </button>
      {state.message && !pending ? (
        <p role="alert" className="text-center text-sm text-destructive">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
