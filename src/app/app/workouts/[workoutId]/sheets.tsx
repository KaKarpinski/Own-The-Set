"use client";

import { useId, useState, type ReactNode } from "react";
import { ArrowLeftRight, ExternalLink, Search, SkipForward } from "lucide-react";
import { Modal } from "@/components/modal";
import { canSubstitute, formatDecimal, type ExerciseState } from "@/lib/workout/session";
import type { ExerciseInfo } from "@/lib/workout/types";
import { cn } from "@/lib/utils";

const doneButtonClass =
  "h-10 rounded-full bg-primary px-3.5 text-sm font-bold text-primary-foreground hover:bg-primary/85 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60";

const dateFormat = new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "long" });

function SheetBody({
  title,
  action,
  children,
}: {
  title: string;
  action: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3.5 px-5 pt-2.5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div aria-hidden className="h-1 w-10 self-center rounded-full bg-[#3A3D31]" />
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </div>
  );
}

const sectionLabel = "text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase";

/** Trainer's cues, the plan's notes and the athlete's own note (the trainer sees it). */
export function NotesSheet({
  exercise,
  onClose,
}: {
  exercise: ExerciseState;
  onClose: (note: string) => void;
}) {
  const [note, setNote] = useState(exercise.note ?? "");
  const id = useId();
  const cues = (exercise.exercise.cues ?? "")
    .split("\n")
    .map((line) => line.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);

  return (
    <Modal
      label={`Notatki: ${exercise.exercise.name}`}
      variant="sheet"
      onClose={() => onClose(note)}
    >
      <SheetBody
        title={exercise.exercise.name}
        action={
          <button type="button" onClick={() => onClose(note)} className={doneButtonClass}>
            Gotowe
          </button>
        }
      >
        <div className="flex flex-col gap-1.5">
          <h3 className={sectionLabel}>Wskazówki trenera</h3>
          {cues.length > 0 ? (
            <ul className="flex flex-col gap-1.5">
              {cues.map((cue) => (
                <li key={cue} className="flex gap-2.5 text-sm leading-5">
                  <span aria-hidden className="text-primary">
                    •
                  </span>
                  <span>{cue}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Brak wskazówek do tego ćwiczenia.</p>
          )}
          {exercise.exercise.videoUrl ? (
            <a
              href={exercise.exercise.videoUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary hover:underline"
            >
              <ExternalLink aria-hidden className="size-4" />
              Zobacz wideo
            </a>
          ) : null}
        </div>
        {exercise.prescription.notes ? (
          <p className="rounded-xl bg-[#24261F] px-3 py-2.5 text-sm leading-5">
            <span className="text-muted-foreground">Do tego planu: </span>
            {exercise.prescription.notes}
          </p>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id} className={sectionLabel}>
            Twoja notatka (zobaczy ją trener)
          </label>
          <textarea
            id={id}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="np. ból w prawym ramieniu"
            rows={3}
            maxLength={1000}
            className="resize-none rounded-xl border border-input bg-field px-3 py-2.5 text-base leading-[22px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </div>
      </SheetBody>
    </Modal>
  );
}

/** The two latest workouts with this exercise. */
export function HistorySheet({
  exercise,
  onClose,
}: {
  exercise: ExerciseState;
  onClose: () => void;
}) {
  const loadType = exercise.exercise.loadType;
  return (
    <Modal label={`Historia: ${exercise.exercise.name}`} variant="sheet" onClose={onClose}>
      <SheetBody
        title={exercise.exercise.name}
        action={
          <button type="button" onClick={onClose} className={doneButtonClass}>
            Gotowe
          </button>
        }
      >
        {exercise.history.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            To pierwszy trening z tym ćwiczeniem. Historia pojawi się po zakończeniu treningu.
          </p>
        ) : (
          exercise.history.map((session) => {
            let warmups = 0;
            let working = 0;
            return (
              <section
                key={session.workoutId}
                className="flex flex-col gap-2 rounded-[14px] bg-[#24261F] px-3.5 py-3"
              >
                <h3 className="text-[13px] font-semibold">
                  {dateFormat.format(new Date(session.startedAt))}
                </h3>
                {session.sets.map((set, index) => {
                  const label =
                    set.kind === "warmup" ? `R${(warmups += 1)}` : `Seria ${(working += 1)}`;
                  const value =
                    loadType === "time"
                      ? `${set.durationS ?? 0} s`
                      : set.weightKg !== null && loadType !== "bodyweight"
                        ? `${loadType === "bodyweight_plus" ? "+" : ""}${formatDecimal(set.weightKg)} kg × ${set.reps ?? 0}`
                        : `× ${set.reps ?? 0}`;
                  return (
                    <div
                      key={index}
                      className="flex justify-between font-numeric text-[15px] tabular-nums"
                    >
                      <span
                        className={set.kind === "warmup" ? "text-warmup" : "text-muted-foreground"}
                      >
                        {label}
                      </span>
                      <span>{value}</span>
                      <span className="w-14 text-right text-muted-foreground">
                        {set.rir !== null ? `RIR ${set.rir}` : ""}
                      </span>
                    </div>
                  );
                })}
              </section>
            );
          })
        )}
      </SheetBody>
    </Modal>
  );
}

export function OptionsSheet({
  exercise,
  onSubstitute,
  onSkip,
  onClose,
}: {
  exercise: ExerciseState;
  onSubstitute: () => void;
  onSkip: () => void;
  onClose: () => void;
}) {
  const substitutable = canSubstitute(exercise);
  const optionClass =
    "flex w-full items-center gap-3 rounded-xl border border-input bg-secondary px-4 py-3.5 text-left hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50";
  return (
    <Modal label={`Opcje: ${exercise.exercise.name}`} variant="sheet" onClose={onClose}>
      <SheetBody
        title={exercise.exercise.name}
        action={
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-full border border-input px-3.5 text-sm font-semibold hover:bg-accent"
          >
            Anuluj
          </button>
        }
      >
        <button
          type="button"
          onClick={onSubstitute}
          disabled={!substitutable}
          className={optionClass}
        >
          <ArrowLeftRight aria-hidden className="size-5 shrink-0 text-primary" />
          <span className="flex flex-col">
            <span className="font-semibold">Zamień ćwiczenie</span>
            <span className="text-sm text-muted-foreground">
              {substitutable
                ? "Wybierz inne ćwiczenie z biblioteki, np. gdy sprzęt jest zajęty."
                : "Najpierw cofnij zaliczone serie."}
            </span>
          </span>
        </button>
        <button type="button" onClick={onSkip} className={optionClass}>
          <SkipForward aria-hidden className="size-5 shrink-0 text-muted-foreground" />
          <span className="flex flex-col">
            <span className="font-semibold">Pomiń ćwiczenie</span>
            <span className="text-sm text-muted-foreground">
              Nie liczy się do serii treningu. Możesz je przywrócić.
            </span>
          </span>
        </button>
      </SheetBody>
    </Modal>
  );
}

/** Pick a substitute from the exercises the athlete may use (base library and the trainer's). */
export function SubstituteSheet({
  exercise,
  library,
  onPick,
  onClose,
}: {
  exercise: ExerciseState;
  library: ExerciseInfo[];
  onPick: (replacement: ExerciseInfo) => Promise<void>;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [picking, setPicking] = useState<string | null>(null);
  const normalized = query.trim().toLocaleLowerCase("pl");
  const options = library
    .filter((e) => e.id !== exercise.exercise.id)
    .filter((e) => normalized === "" || e.name.toLocaleLowerCase("pl").includes(normalized));

  return (
    <Modal label={`Zamień: ${exercise.exercise.name}`} variant="full" onClose={onClose}>
      <div className="flex h-full flex-col">
        <div className="flex flex-col gap-3 border-b border-border px-5 pt-4 pb-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Zamień: {exercise.exercise.name}</h2>
            <button
              type="button"
              onClick={onClose}
              className="h-10 shrink-0 rounded-full border border-input px-3.5 text-sm font-semibold hover:bg-accent"
            >
              Anuluj
            </button>
          </div>
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Szukaj ćwiczenia"
              aria-label="Szukaj ćwiczenia"
              className="h-12 w-full rounded-field border border-input bg-field pr-4 pl-10 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </div>
        </div>
        <ul className="flex-1 overflow-y-auto px-3 py-2">
          {options.map((option) => (
            <li key={option.id}>
              <button
                type="button"
                disabled={picking !== null}
                onClick={async () => {
                  setPicking(option.id);
                  await onPick(option);
                }}
                className={cn(
                  "flex w-full flex-col rounded-xl px-3 py-3 text-left hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  picking === option.id && "bg-accent",
                )}
              >
                <span className="font-medium">{option.name}</span>
                {option.equipmentName ? (
                  <span className="text-sm text-muted-foreground">{option.equipmentName}</span>
                ) : null}
              </button>
            </li>
          ))}
          {options.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-muted-foreground">
              Brak ćwiczeń dla tego wyszukiwania.
            </li>
          ) : null}
        </ul>
      </div>
    </Modal>
  );
}

export function FinishSheet({
  done,
  planned,
  elapsed,
  pending,
  waiting,
  error,
  onConfirm,
  onClose,
}: {
  done: number;
  planned: number;
  elapsed: string | null;
  pending: boolean;
  /** The finish is stored on the phone and waits for the network. */
  waiting: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal label="Zakończyć trening?" variant="sheet" onClose={onClose}>
      <SheetBody title="Zakończyć trening?" action={null}>
        <p className="text-[15px] text-[#C9CBC0]">
          Zaliczone serie: {done} z {planned}
          {elapsed ? ` · czas ${elapsed}` : ""}.
          {done < planned ? " Niezaliczone serie nie zostaną zapisane." : ""}
        </p>
        {error ? (
          <p
            role="alert"
            className="rounded-field bg-destructive/15 px-4 py-3 text-sm text-destructive"
          >
            {error}
          </p>
        ) : null}
        {waiting ? (
          <p role="status" className="rounded-field bg-secondary px-4 py-3 text-sm">
            Brak połączenia. Trening jest zakończony na telefonie i zostanie wysłany, gdy wróci
            sieć.
          </p>
        ) : null}
        <div className="flex gap-2">
          {waiting ? null : (
            <button
              type="button"
              disabled={pending}
              onClick={onClose}
              className="h-12 flex-1 rounded-[14px] border border-[#3A3D31] bg-card text-[15px] font-semibold hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60"
            >
              Wróć do treningu
            </button>
          )}
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            className="h-12 flex-1 rounded-[14px] bg-primary text-[15px] font-bold text-primary-foreground hover:bg-primary/85 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60"
          >
            {waiting ? "Czeka na sieć…" : pending ? "Kończę…" : "Zakończ"}
          </button>
        </div>
      </SheetBody>
    </Modal>
  );
}
