"use client";

import { useFormStatus } from "react-dom";

export function DefaultButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="h-11 w-full rounded-xl border border-input bg-secondary text-sm font-medium transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60"
    >
      {pending ? "Ustawiam…" : "Ustaw jako domyślną"}
    </button>
  );
}
