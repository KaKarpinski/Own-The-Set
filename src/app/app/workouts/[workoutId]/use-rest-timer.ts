"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  NO_REST,
  adjustRest,
  restPhase,
  restSource,
  shouldAlert,
  startRest,
  type RestState,
} from "@/lib/workout/rest-timer";
import type { SessionState } from "@/lib/workout/session";
import { playRestEnd, unlockRestSound } from "./rest-alert";

/**
 * The rest timer of the workout screen: what it suggests, the running rest, and the end signal
 * (once per rest, also when the end passed while the screen was locked). `saved` always holds the
 * latest state for the workout copy on the phone, which the screen stores with every change.
 */
export function useRestTimer(state: SessionState, now: number | null) {
  const [rest, setRest] = useState<RestState>(NO_REST);
  const saved = useRef<RestState>(NO_REST);
  const alertedEndsAt = useRef<number | null>(null);

  function update(next: RestState) {
    saved.current = next;
    setRest(next);
  }

  /** From the copy on the phone. A rest that ended before the reload is not signalled again. */
  const restore = useCallback((stored: RestState | undefined, at: number) => {
    const next = stored ?? NO_REST;
    if (next.timer && restPhase(next.timer, at) === "over") {
      alertedEndsAt.current = next.timer.endsAt;
    }
    saved.current = next;
    setRest(next);
  }, []);

  useEffect(() => {
    if (now === null || !rest.timer || !shouldAlert(rest.timer, now, alertedEndsAt.current)) {
      return;
    }
    alertedEndsAt.current = rest.timer.endsAt;
    void playRestEnd();
  }, [now, rest.timer]);

  const source = restSource(state, rest.lastCompletedId);

  return {
    rest,
    saved,
    source,
    restore,
    logged(exerciseId: string) {
      update({ ...saved.current, lastCompletedId: exerciseId });
    },
    start(at: number) {
      if (!source) return;
      unlockRestSound();
      update({ ...saved.current, timer: startRest(source, at) });
    },
    adjust(deltaS: number, at: number) {
      const timer = saved.current.timer;
      if (timer) update({ ...saved.current, timer: adjustRest(timer, deltaS, at) });
    },
    stop() {
      update({ ...saved.current, timer: null });
    },
  };
}
