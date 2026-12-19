import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Check, ChevronLeft, ChevronRight, Timer } from "lucide-react";
import { AppHeader, Card, PageShell, PageSkeleton } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { loadAthleteHome, loadDayPack, type HomeDay } from "@/lib/workout/queries";
import { cn } from "@/lib/utils";
import { SaveDayPack } from "./save-day-pack";
import { SendPendingChanges } from "./send-pending-changes";
import { StartWorkoutButton } from "./start-workout-button";

export const metadata: Metadata = { title: "Trening · Own The Set" };

type Props = PageProps<"/app">;

export default function AthletePage({ searchParams }: Props) {
  return (
    <PageShell>
      <SendPendingChanges />
      <Suspense fallback={<PageSkeleton />}>
        <AthleteHome searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

/** Sends the next day's pack to the phone, after the page itself has rendered. */
async function DayPackForPhone({ athleteId, dayId }: { athleteId: string; dayId: string }) {
  const supabase = await createClient();
  // Best effort: the home works without it, only the offline start does not.
  const pack = await loadDayPack(supabase, athleteId, dayId).catch(() => null);
  return pack ? <SaveDayPack pack={pack} /> : null;
}

const dateFormat = new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "long" });

function exerciseCount(count: number): string {
  if (count === 1) return "1 ćwiczenie";
  const last = count % 10;
  const lastTwo = count % 100;
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)
    ? `${count} ćwiczenia`
    : `${count} ćwiczeń`;
}

async function AthleteHome({ searchParams }: Pick<Props, "searchParams">) {
  const user = await requireRole("athlete", "/app");
  const supabase = await createClient();
  const [home, { data: trainers }, { week }] = await Promise.all([
    loadAthleteHome(supabase, user.id),
    supabase
      .from("trainer_athletes")
      .select("trainer_id, trainer:profiles!trainer_athletes_trainer_id_fkey(display_name)")
      .eq("athlete_id", user.id)
      .eq("status", "active"),
    searchParams,
  ]);

  const { plan, nextDayId, inProgress } = home;
  const weeks = plan?.weeks ?? [];
  const nextWeekNo = weeks.find((w) => w.days.some((d) => d.id === nextDayId))?.weekNo;
  const requested = Number(typeof week === "string" ? week : NaN);
  const shown =
    weeks.find((w) => w.weekNo === requested) ??
    weeks.find((w) => w.weekNo === nextWeekNo) ??
    weeks.at(-1);
  const shownIndex = shown ? weeks.indexOf(shown) : -1;
  const trainerName = trainers?.[0]?.trainer?.display_name || null;

  return (
    <>
      <AppHeader
        title={`Cześć, ${user.displayName || "sportowcu"}`}
        subtitle={trainerName ? `Trener: ${trainerName}` : "Twój trening"}
      />

      {nextDayId ? (
        <Suspense fallback={null}>
          <DayPackForPhone athleteId={user.id} dayId={nextDayId} />
        </Suspense>
      ) : null}

      {inProgress ? (
        <Link
          href={`/app/workouts/${inProgress.workoutId}`}
          className="flex items-center gap-3 rounded-card border border-primary/50 bg-primary-tint p-5 transition-colors hover:bg-primary/15 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Timer aria-hidden className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="font-semibold">Kontynuuj trening</span>
            <span className="text-sm text-muted-foreground">
              {inProgress.weekNo !== null
                ? `Tydzień ${inProgress.weekNo} · Dzień ${inProgress.dayLabel}`
                : "Trening w trakcie"}
            </span>
          </span>
          <ChevronRight aria-hidden className="size-5 text-muted-foreground" />
        </Link>
      ) : null}

      {!plan ? (
        <Card>
          <h2 className="text-lg font-semibold">Plan treningowy</h2>
          <p className="text-sm text-muted-foreground">
            {trainerName
              ? "Trener nie przypisał Ci jeszcze aktywnego planu."
              : "Nie masz jeszcze trenera. Poproś go o link zaproszenia i otwórz go na tym telefonie."}
          </p>
        </Card>
      ) : shown ? (
        <section aria-labelledby="plan-title" className="flex flex-col gap-3">
          <div className="flex items-end justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm text-muted-foreground">Plan</span>
              <h2 id="plan-title" className="text-lg font-semibold [overflow-wrap:anywhere]">
                {plan.name}
              </h2>
            </div>
            <nav aria-label="Tygodnie" className="flex shrink-0 items-center gap-1">
              <WeekLink weekNo={weeks[shownIndex - 1]?.weekNo} direction="prev" />
              <span className="min-w-20 text-center text-sm font-semibold">
                Tydzień {shown.weekNo}
              </span>
              <WeekLink weekNo={weeks[shownIndex + 1]?.weekNo} direction="next" />
            </nav>
          </div>
          <ul className="flex flex-col gap-3">
            {shown.days.map((day) => (
              <DayItem
                key={day.id}
                day={day}
                weekNo={shown.weekNo}
                isNext={day.id === nextDayId}
                hasOpenWorkout={inProgress !== null}
                athleteId={user.id}
              />
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function WeekLink({ weekNo, direction }: { weekNo?: number; direction: "prev" | "next" }) {
  const Icon = direction === "prev" ? ChevronLeft : ChevronRight;
  const label = direction === "prev" ? "Poprzedni tydzień" : "Następny tydzień";
  const className =
    "inline-flex size-10 items-center justify-center rounded-full border border-input bg-card";
  if (weekNo === undefined) {
    return (
      <span aria-hidden className={cn(className, "opacity-30")}>
        <Icon className="size-4" />
      </span>
    );
  }
  return (
    <Link
      href={`/app?week=${weekNo}`}
      aria-label={label}
      className={cn(
        className,
        "hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
      )}
    >
      <Icon aria-hidden className="size-4" />
    </Link>
  );
}

function DayItem({
  day,
  weekNo,
  isNext,
  hasOpenWorkout,
  athleteId,
}: {
  day: HomeDay;
  weekNo: number;
  isNext: boolean;
  hasOpenWorkout: boolean;
  athleteId: string;
}) {
  const name = `Dzień ${day.label}`;
  return (
    <li
      aria-label={name}
      className={cn(
        "flex items-center gap-3 rounded-card border bg-card p-4",
        isNext && day.state.kind === "todo" && "border-primary/50",
      )}
    >
      <span
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-xl font-numeric text-lg font-semibold",
          day.state.kind === "done"
            ? "bg-primary text-primary-foreground"
            : "bg-secondary text-primary",
        )}
      >
        {day.state.kind === "done" ? <Check aria-hidden className="size-5" /> : day.label}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-semibold">{name}</span>
        <span className="text-sm text-muted-foreground">
          {day.state.kind === "done"
            ? `Zrobiony ${dateFormat.format(new Date(day.state.finishedAt))}`
            : day.state.kind === "in_progress"
              ? "W trakcie"
              : isNext
                ? `Następny · ${exerciseCount(day.exerciseCount)}`
                : exerciseCount(day.exerciseCount)}
        </span>
      </span>
      {day.state.kind === "in_progress" ? (
        <Link
          href={`/app/workouts/${day.state.workoutId}`}
          className="inline-flex h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/85 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          Kontynuuj
        </Link>
      ) : day.state.kind === "todo" && day.exerciseCount > 0 ? (
        <StartWorkoutButton
          dayId={day.id}
          athleteId={athleteId}
          label={`Rozpocznij: tydzień ${weekNo}, dzień ${day.label}`}
          primary={isNext && !hasOpenWorkout}
        />
      ) : null}
    </li>
  );
}
