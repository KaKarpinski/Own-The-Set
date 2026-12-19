import type { PillTone } from "@/components/status-pill";
import type { WorkoutStatus } from "@/lib/workout/review";

export const workoutStatusTones: Record<WorkoutStatus, PillTone> = {
  finished: "muted",
  in_progress: "primary",
  abandoned: "outline",
};
