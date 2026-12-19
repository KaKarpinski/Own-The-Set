"use client";

import { Play } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  REST_STEP_S,
  remainingS,
  remainingShare,
  restPhase,
  type RestTimer,
} from "@/lib/workout/rest-timer";
import { formatDuration } from "./time";

const panelClass =
  "flex w-full flex-col items-center rounded-card border-[1.5px] px-3 py-3.5 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";
const labelClass = "max-w-full truncate text-xs font-bold tracking-[0.12em] uppercase";
const clockClass = "font-numeric text-[60px] leading-[64px] font-semibold tabular-nums";
const stepButtonClass =
  "h-11 rounded-xl border border-input bg-card text-[15px] font-semibold focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

/**
 * Rest timer pinned in the workout header: "tap to start", the countdown with ±15 s and
 * "Zakończ wcześniej", and "KONIEC PRZERWY" that waits for the next tap.
 */
export function RestTimerPanel({
  timer,
  now,
  timerName,
  suggestedName,
  suggestedS,
  onStart,
  onAdjust,
  onStop,
}: {
  timer: RestTimer | null;
  now: number;
  /** Exercise the running rest belongs to. */
  timerName: string | null;
  /** Exercise and rest a new tap would start. */
  suggestedName: string | null;
  suggestedS: number;
  /** Called with the clock at the tap. */
  onStart: (at: number) => void;
  onAdjust: (deltaS: number, at: number) => void;
  onStop: () => void;
}) {
  const phase = restPhase(timer, now);
  const suggested = formatDuration(suggestedS);

  if (phase === "running" && timer) {
    return (
      <section
        aria-label="Przerwa"
        className="flex w-full flex-col items-center gap-2 rounded-card border-[1.5px] border-input bg-field px-3 pt-3.5 pb-3"
      >
        <p className={cn(labelClass, "text-primary")}>
          Przerwa{timerName ? ` · ${timerName}` : ""}
        </p>
        <p
          role="timer"
          aria-label="Pozostały czas przerwy"
          className={cn(clockClass, "text-primary")}
        >
          {formatDuration(remainingS(timer, now))}
        </p>
        <div className="h-1 w-full overflow-hidden rounded-full bg-secondary" aria-hidden>
          <div
            className="h-full rounded-full bg-primary"
            style={{ width: `${remainingShare(timer, now) * 100}%` }}
          />
        </div>
        <div className="grid w-full grid-cols-[minmax(4.5rem,1fr)_minmax(0,2fr)_minmax(4.5rem,1fr)] gap-2">
          <button
            type="button"
            className={stepButtonClass}
            aria-label={`Odejmij ${REST_STEP_S} sekund`}
            onClick={() => onAdjust(-REST_STEP_S, Date.now())}
          >
            −{REST_STEP_S} s
          </button>
          <button
            type="button"
            className="h-11 rounded-xl bg-primary px-2 text-[15px] font-bold whitespace-nowrap text-primary-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            onClick={onStop}
          >
            Zakończ wcześniej
          </button>
          <button
            type="button"
            className={stepButtonClass}
            aria-label={`Dodaj ${REST_STEP_S} sekund`}
            onClick={() => onAdjust(REST_STEP_S, Date.now())}
          >
            +{REST_STEP_S} s
          </button>
        </div>
      </section>
    );
  }

  if (phase === "over") {
    return (
      <button
        type="button"
        onClick={() => onStart(Date.now())}
        aria-label={`Przerwa skończona. Uruchom nową przerwę ${suggested}`}
        className={cn(panelClass, "gap-1.5 border-primary bg-primary-tint")}
      >
        <span className={cn(labelClass, "text-primary")}>Koniec przerwy</span>
        <span className={cn(clockClass, "text-primary")}>0:00</span>
        <span className="text-[13px] text-foreground/80">
          Dotknij, aby uruchomić nową przerwę ({suggested})
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onStart(Date.now())}
      aria-label={`Uruchom przerwę ${suggested}`}
      className={cn(panelClass, "gap-1.5 border-dashed border-input bg-field")}
    >
      <span className={cn(labelClass, "text-muted-foreground")}>
        Przerwa{suggestedName ? ` · ${suggestedName}` : ""}
      </span>
      <span className="flex items-center gap-3.5">
        <span className="flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Play aria-hidden className="size-[18px] fill-current" />
        </span>
        <span className={clockClass}>{suggested}</span>
      </span>
      <span className="text-[13px] text-muted-foreground">Dotknij, aby uruchomić przerwę</span>
    </button>
  );
}
