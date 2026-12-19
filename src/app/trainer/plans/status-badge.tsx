import { StatusPill, type PillTone } from "@/components/status-pill";
import { planStatusLabels, type PlanStatus } from "@/lib/plans/format";

const tones: Record<PlanStatus, PillTone> = {
  draft: "muted",
  active: "primary",
  archived: "outline",
};

export function StatusBadge({ status }: { status: PlanStatus }) {
  return <StatusPill tone={tones[status]}>{planStatusLabels[status]}</StatusPill>;
}
