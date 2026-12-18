import { planStatusLabels, type PlanStatus } from "@/lib/plans/format";
import { cn } from "@/lib/utils";

const styles: Record<PlanStatus, string> = {
  draft: "bg-secondary text-muted-foreground",
  active: "bg-primary-tint text-primary",
  archived: "border border-border text-muted-foreground",
};

export function StatusBadge({ status }: { status: PlanStatus }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold",
        styles[status],
      )}
    >
      {planStatusLabels[status]}
    </span>
  );
}
