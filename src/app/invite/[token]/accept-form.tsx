"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { acceptInvite, type AcceptInviteState } from "./actions";

const initialState: AcceptInviteState = { error: null };

export function AcceptInviteForm({ token, trainerName }: { token: string; trainerName: string }) {
  const [state, formAction, pending] = useActionState(acceptInvite, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />
      <Button type="submit" className="h-12 w-full rounded-xl text-base" disabled={pending}>
        <span className="min-w-0 truncate">
          {pending ? "Dołączam…" : `Dołącz do: ${trainerName}`}
        </span>
      </Button>
      {state.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
