"use client";

import { useActionState, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { loadTypeLabels, loadTypes, type LibraryExercise } from "@/lib/exercises/library";
import type { EquipmentOption } from "@/lib/exercises/queries";
import { cn } from "@/lib/utils";
import { valuesFrom, type ExerciseFormValues } from "@/lib/exercises/form-values";
import { saveExercise, type FormState } from "./actions";
import {
  FieldError,
  FormMessage,
  Section,
  fieldClass,
  saveButtonClass,
  textareaClass,
} from "@/components/form-fields";

const initialState: FormState = { errors: {}, message: null, saved: false };

/** Add or edit an own exercise. Layout after Bevel's "Add custom exercise". */
export function ExerciseForm({
  exerciseId,
  initial,
  equipment,
  muscleGroupOptions,
  copySources,
}: {
  exerciseId?: string;
  initial: ExerciseFormValues;
  equipment: EquipmentOption[];
  muscleGroupOptions: string[];
  /** Exercises to copy the fields from; only offered for a new exercise. */
  copySources?: LibraryExercise[];
}) {
  const [state, formAction, pending] = useActionState(saveExercise, initialState);
  const [values, setValues] = useState(initial);
  const [copiedFrom, setCopiedFrom] = useState("");
  const [newGroup, setNewGroup] = useState("");
  const [dismissed, setDismissed] = useState<FormState | null>(null);
  // Next keeps visited pages mounted but hidden (<Activity>), so ids must be unique per instance.
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;

  // Each visit starts from the saved values: when the page is hidden, drop the draft and the
  // messages of the last submit.
  const latest = useRef({ initial, state });
  useLayoutEffect(() => {
    latest.current = { initial, state };
  });
  useLayoutEffect(() => {
    return () => {
      setValues(latest.current.initial);
      setCopiedFrom("");
      setNewGroup("");
      setDismissed(latest.current.state);
    };
  }, []);

  const visible = state === dismissed ? initialState : state;
  const errors = visible.errors;

  const groupOptions = [...new Set([...muscleGroupOptions, ...values.muscleGroups])];

  function set<K extends keyof ExerciseFormValues>(key: K, value: ExerciseFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function toggleGroup(group: string) {
    set(
      "muscleGroups",
      values.muscleGroups.includes(group)
        ? values.muscleGroups.filter((item) => item !== group)
        : [...values.muscleGroups, group],
    );
  }

  function addGroup() {
    const group = newGroup.trim().toLocaleLowerCase("pl");
    if (group && !values.muscleGroups.includes(group)) {
      set("muscleGroups", [...values.muscleGroups, group]);
    }
    setNewGroup("");
  }

  function copyFrom(id: string) {
    setCopiedFrom(id);
    const source = copySources?.find((exercise) => exercise.id === id);
    if (!source) return;
    // Keep a name the trainer already typed; otherwise start from the source name.
    setValues((current) => ({ ...valuesFrom(source), name: current.name || source.name }));
  }

  const describedBy = (field: keyof typeof errors) =>
    errors[field] ? fid(`error-${field}`) : undefined;

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      {exerciseId ? <input type="hidden" name="id" value={exerciseId} /> : null}
      <FormMessage message={visible.message} />

      <div className="flex flex-col gap-2">
        <label htmlFor={fid("name")} className="text-sm font-medium text-muted-foreground">
          Nazwa ćwiczenia
        </label>
        <input
          id={fid("name")}
          name="name"
          value={values.name}
          onChange={(event) => set("name", event.target.value)}
          placeholder="np. Wiosłowanie hantlem w opadzie"
          maxLength={120}
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={describedBy("name")}
          className={cn(fieldClass, "h-14 text-lg font-semibold")}
        />
        <FieldError id={fid("error-name")} message={errors.name} />
      </div>

      {copySources && copySources.length > 0 ? (
        <div className="flex flex-col gap-2 rounded-card border border-dashed border-input p-4">
          <label htmlFor={fid("copy-from")} className="text-base font-semibold">
            Skopiuj z ćwiczenia
          </label>
          <p className="text-sm text-muted-foreground">
            Opcjonalnie. Wypełnia pola danymi istniejącego ćwiczenia, potem możesz je zmienić.
          </p>
          <select
            id={fid("copy-from")}
            value={copiedFrom}
            onChange={(event) => copyFrom(event.target.value)}
            className={fieldClass}
          >
            <option value="">Wybierz ćwiczenie</option>
            {copySources.map((exercise) => (
              <option key={exercise.id} value={exercise.id}>
                {exercise.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <Section title="Sprzęt" htmlFor={fid("equipment_id")}>
        <select
          id={fid("equipment_id")}
          name="equipment_id"
          value={values.equipmentId}
          onChange={(event) => set("equipmentId", event.target.value)}
          aria-invalid={errors.equipment_id ? true : undefined}
          aria-describedby={describedBy("equipment_id")}
          className={fieldClass}
        >
          <option value="">Bez sprzętu</option>
          {equipment.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <FieldError id={fid("error-equipment_id")} message={errors.equipment_id} />
      </Section>

      <Section
        title="Typ obciążenia"
        hint="Od niego zależy, co podopieczny wpisuje i co podpowiada aplikacja."
      >
        <div
          role="radiogroup"
          aria-label="Typ obciążenia"
          aria-describedby={describedBy("load_type")}
          className="flex flex-wrap gap-2"
        >
          {loadTypes.map((type) => (
            <label
              key={type}
              className={cn(
                "inline-flex h-11 cursor-pointer items-center rounded-full border px-4 text-sm transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                values.loadType === type
                  ? "border-primary bg-primary font-semibold text-primary-foreground"
                  : "border-input bg-card hover:bg-accent",
              )}
            >
              <input
                type="radio"
                name="load_type"
                value={type}
                checked={values.loadType === type}
                onChange={() => set("loadType", type)}
                className="sr-only"
              />
              {loadTypeLabels[type]}
            </label>
          ))}
        </div>
        <FieldError id={fid("error-load_type")} message={errors.load_type} />
      </Section>

      <div className="flex items-center justify-between gap-4 border-t border-border pt-5">
        <label htmlFor={fid("is_unilateral")} className="flex flex-col gap-1">
          <span className="text-base font-semibold">Jednostronne</span>
          <span className="text-sm text-muted-foreground">
            Wykonywane jedną ręką lub nogą naraz.
          </span>
        </label>
        <input
          id={fid("is_unilateral")}
          name="is_unilateral"
          type="checkbox"
          role="switch"
          checked={values.isUnilateral}
          onChange={(event) => set("isUnilateral", event.target.checked)}
          className="relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-input transition-colors outline-none before:absolute before:top-1 before:left-1 before:size-5 before:rounded-full before:bg-foreground before:transition-transform checked:bg-primary checked:before:translate-x-5 checked:before:bg-primary-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </div>

      <Section title="Partie mięśniowe" hint="Służą do filtrowania biblioteki.">
        <div role="group" aria-label="Partie mięśniowe" className="flex flex-wrap gap-2">
          {groupOptions.map((group) => {
            const isOn = values.muscleGroups.includes(group);
            return (
              <button
                key={group}
                type="button"
                aria-pressed={isOn}
                onClick={() => toggleGroup(group)}
                className={cn(
                  "inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  isOn
                    ? "border-primary bg-primary font-semibold text-primary-foreground"
                    : "border-input bg-card hover:bg-accent",
                )}
              >
                {isOn ? <Check aria-hidden className="size-3.5" /> : null}
                {group}
              </button>
            );
          })}
        </div>
        {values.muscleGroups.map((group) => (
          <input key={group} type="hidden" name="muscle_groups" value={group} />
        ))}
        <div className="flex gap-2">
          <input
            value={newGroup}
            onChange={(event) => setNewGroup(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addGroup();
              }
            }}
            placeholder="Inna partia, np. przedramiona"
            aria-label="Nowa partia mięśniowa"
            maxLength={40}
            className={fieldClass}
          />
          <button
            type="button"
            onClick={addGroup}
            aria-label="Dodaj partię"
            className="inline-flex size-12 shrink-0 items-center justify-center rounded-field border border-input bg-secondary hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <Plus aria-hidden className="size-5" />
          </button>
        </div>
        <FieldError id={fid("error-muscle_groups")} message={errors.muscle_groups} />
      </Section>

      <Section
        title="Link do wideo"
        htmlFor={fid("video_url")}
        hint="Pokaz techniki, np. z YouTube."
      >
        <div className="relative">
          <input
            id={fid("video_url")}
            name="video_url"
            type="url"
            inputMode="url"
            value={values.videoUrl}
            onChange={(event) => set("videoUrl", event.target.value)}
            placeholder="https://"
            aria-invalid={errors.video_url ? true : undefined}
            aria-describedby={describedBy("video_url")}
            className={cn(fieldClass, values.videoUrl && "pr-12")}
          />
          {values.videoUrl ? (
            <button
              type="button"
              onClick={() => set("videoUrl", "")}
              aria-label="Wyczyść link"
              className="absolute top-1/2 right-2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X aria-hidden className="size-4" />
            </button>
          ) : null}
        </div>
        <FieldError id={fid("error-video_url")} message={errors.video_url} />
      </Section>

      <Section
        title="Wskazówki dla podopiecznego"
        htmlFor={fid("default_cues")}
        hint="Widoczne w treningu pod przyciskiem „Notatki”."
      >
        <textarea
          id={fid("default_cues")}
          name="default_cues"
          value={values.defaultCues}
          onChange={(event) => set("defaultCues", event.target.value)}
          placeholder="np. Łokieć prowadź do biodra, nie do barku."
          maxLength={2000}
          aria-invalid={errors.default_cues ? true : undefined}
          aria-describedby={describedBy("default_cues")}
          className={textareaClass}
        />
        <FieldError id={fid("error-default_cues")} message={errors.default_cues} />
      </Section>

      {/* Sticks to the bottom while the form is on screen, without covering what follows it. */}
      <div className="sticky bottom-0 -mx-5 border-t border-border bg-background/95 px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] backdrop-blur">
        <button type="submit" disabled={pending} className={saveButtonClass}>
          {pending ? "Zapisuję…" : "Zapisz ćwiczenie"}
        </button>
      </div>
    </form>
  );
}
