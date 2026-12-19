import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type PillTone = "muted" | "primary" | "outline" | "note";

const tones: Record<PillTone, string> = {
  muted: "bg-secondary text-muted-foreground",
  primary: "bg-primary-tint text-primary",
  outline: "border border-border text-muted-foreground",
  note: "bg-warmup/10 text-warmup",
};

/** Small rounded status label (plan status, workout status, "notatka"). */
export function StatusPill({ tone, children }: { tone: PillTone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}
