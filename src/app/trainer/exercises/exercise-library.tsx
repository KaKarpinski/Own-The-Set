"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, ChevronRight, Plus, Search, X } from "lucide-react";
import {
  exerciseSubtitle,
  filterExercises,
  groupByLetter,
  muscleGroupOptions,
  type LibraryExercise,
} from "@/lib/exercises/library";
import type { EquipmentOption } from "@/lib/exercises/queries";
import { cn } from "@/lib/utils";

type Panel = "muscles" | "equipment" | null;

/** Picking several exercises at once (the day editor) instead of opening one. */
export type LibrarySelection = { selected: string[]; onToggle: (id: string) => void };

/** Searchable, filterable list of the trainer's exercise library. */
export function ExerciseLibrary({
  exercises,
  equipment,
  selection,
}: {
  exercises: LibraryExercise[];
  equipment: EquipmentOption[];
  selection?: LibrarySelection;
}) {
  // Unique per instance: the library can be on screen twice (a hidden page and the picker).
  const uid = useId();
  const [query, setQuery] = useState("");
  const [muscleGroups, setMuscleGroups] = useState<string[]>([]);
  const [equipmentIds, setEquipmentIds] = useState<string[]>([]);
  const [panel, setPanel] = useState<Panel>(null);

  const muscleOptions = useMemo(() => muscleGroupOptions(exercises), [exercises]);
  const equipmentInUse = useMemo(() => {
    const used = new Set(exercises.map((e) => e.equipmentId));
    return equipment.filter((item) => used.has(item.id));
  }, [exercises, equipment]);
  const equipmentName = (id: string) => equipment.find((item) => item.id === id)?.name ?? id;

  const sections = useMemo(
    () => groupByLetter(filterExercises(exercises, { query, muscleGroups, equipmentIds })),
    [exercises, query, muscleGroups, equipmentIds],
  );
  const hasFilters = query.trim() !== "" || muscleGroups.length > 0 || equipmentIds.length > 0;

  function toggle(list: string[], value: string) {
    return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
  }

  function clearAll() {
    setQuery("");
    setMuscleGroups([]);
    setEquipmentIds([]);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Szukaj ćwiczenia"
          aria-label="Szukaj ćwiczenia"
          className="h-12 w-full rounded-xl border border-input bg-field pr-4 pl-12 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <FilterButton
            label="Partia"
            count={muscleGroups.length}
            expanded={panel === "muscles"}
            controls={`${uid}-muscles`}
            onClick={() => setPanel(panel === "muscles" ? null : "muscles")}
          />
          <FilterButton
            label="Sprzęt"
            count={equipmentIds.length}
            expanded={panel === "equipment"}
            controls={`${uid}-equipment`}
            onClick={() => setPanel(panel === "equipment" ? null : "equipment")}
          />
        </div>

        {panel === "muscles" ? (
          <OptionPanel
            id={`${uid}-muscles`}
            label="Partia mięśniowa"
            options={muscleOptions.map((group) => ({ value: group, label: group }))}
            selected={muscleGroups}
            onToggle={(value) => setMuscleGroups(toggle(muscleGroups, value))}
          />
        ) : null}
        {panel === "equipment" ? (
          <OptionPanel
            id={`${uid}-equipment`}
            label="Sprzęt"
            options={equipmentInUse.map((item) => ({ value: item.id, label: item.name }))}
            selected={equipmentIds}
            onToggle={(value) => setEquipmentIds(toggle(equipmentIds, value))}
          />
        ) : null}

        {muscleGroups.length > 0 || equipmentIds.length > 0 ? (
          <ul className="flex flex-wrap gap-2" aria-label="Aktywne filtry">
            {muscleGroups.map((group) => (
              <ActiveChip
                key={`m-${group}`}
                label={group}
                onRemove={() => setMuscleGroups(toggle(muscleGroups, group))}
              />
            ))}
            {equipmentIds.map((id) => (
              <ActiveChip
                key={`e-${id}`}
                label={equipmentName(id)}
                onRemove={() => setEquipmentIds(toggle(equipmentIds, id))}
              />
            ))}
          </ul>
        ) : null}
      </div>

      {selection ? null : (
        <Link
          href="/trainer/exercises/new"
          className="flex h-14 items-center gap-3 rounded-card border border-dashed border-input px-4 font-medium transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <span className="flex size-8 items-center justify-center rounded-lg bg-secondary text-primary">
            <Plus aria-hidden className="size-4" />
          </span>
          Dodaj własne ćwiczenie
        </Link>
      )}

      {sections.length > 0 ? (
        <div className="flex flex-col gap-5" data-testid="exercise-list">
          {sections.map((section) => (
            <section key={section.letter} aria-labelledby={`${uid}-letter-${section.letter}`}>
              <h2
                id={`${uid}-letter-${section.letter}`}
                className="mb-2 px-1 font-numeric text-sm font-semibold text-muted-foreground"
              >
                {section.letter}
              </h2>
              <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-card border bg-card">
                {section.exercises.map((exercise) => (
                  <li key={exercise.id}>
                    {selection ? (
                      <SelectableRow
                        exercise={exercise}
                        selected={selection.selected.includes(exercise.id)}
                        onToggle={() => selection.onToggle(exercise.id)}
                      />
                    ) : (
                      <Link
                        href={`/trainer/exercises/${exercise.id}`}
                        className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                      >
                        <ExerciseText exercise={exercise} />
                        <ChevronRight
                          aria-hidden
                          className="size-4 shrink-0 text-muted-foreground"
                        />
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-card border border-dashed px-5 py-10 text-center">
          <p className="text-sm text-muted-foreground">
            {hasFilters ? "Brak ćwiczeń dla tych filtrów." : "Biblioteka jest pusta."}
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={clearAll}
              className="h-11 rounded-xl border border-input bg-secondary px-4 text-sm font-medium hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              Wyczyść filtry
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}

function FilterButton({
  label,
  count,
  expanded,
  controls,
  onClick,
}: {
  label: string;
  count: number;
  expanded: boolean;
  controls: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      aria-controls={controls}
      className={cn(
        "inline-flex h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        expanded || count > 0
          ? "border-primary/60 bg-primary-tint text-foreground"
          : "border-input bg-secondary text-foreground hover:bg-accent",
      )}
    >
      {label}
      {count > 0 ? (
        <span className="rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">
          {count}
        </span>
      ) : null}
      <ChevronDown
        aria-hidden
        className={cn("size-4 transition-transform", expanded && "rotate-180")}
      />
    </button>
  );
}

function OptionPanel({
  id,
  label,
  options,
  selected,
  onToggle,
}: {
  id: string;
  label: string;
  options: { value: string; label: string }[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <div id={id} role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const isOn = selected.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isOn}
            onClick={() => onToggle(option.value)}
            className={cn(
              "h-10 rounded-full border px-3.5 text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              isOn
                ? "border-primary bg-primary font-semibold text-primary-foreground"
                : "border-input bg-card text-foreground hover:bg-accent",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function ActiveChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <li className="inline-flex h-8 items-center gap-1 rounded-full bg-secondary pr-1 pl-3 text-xs font-semibold tracking-wide uppercase">
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Usuń filtr: ${label}`}
        className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <X aria-hidden className="size-3.5" />
      </button>
    </li>
  );
}

function ExerciseText({ exercise }: { exercise: LibraryExercise }) {
  return (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-medium [overflow-wrap:anywhere]">{exercise.name}</span>
        <span className="text-sm text-muted-foreground">{exerciseSubtitle(exercise)}</span>
      </span>
      {exercise.isOwn ? (
        <span className="shrink-0 rounded-full bg-primary-tint px-2.5 py-1 text-xs font-semibold text-primary">
          Własne
        </span>
      ) : null}
    </>
  );
}

function SelectableRow({
  exercise,
  selected,
  onToggle,
}: {
  exercise: LibraryExercise;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onToggle}
      className={cn(
        "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none",
        selected && "bg-primary-tint",
      )}
    >
      <ExerciseText exercise={exercise} />
      <span
        aria-hidden
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full border",
          selected ? "border-primary bg-primary text-primary-foreground" : "border-input",
        )}
      >
        {selected ? <Check className="size-4" /> : null}
      </span>
    </button>
  );
}
