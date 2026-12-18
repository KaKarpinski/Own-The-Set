"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { saveButtonClass } from "@/components/form-fields";
import type { LibraryExercise } from "@/lib/exercises/library";
import type { EquipmentOption } from "@/lib/exercises/queries";
import { ExerciseLibrary } from "../../../../exercises/exercise-library";
import { Modal } from "@/components/modal";

/** Full-screen library in selection mode: pick several exercises, add them in that order. */
export function ExercisePicker({
  exercises,
  equipment,
  onAdd,
  onClose,
}: {
  exercises: LibraryExercise[];
  equipment: EquipmentOption[];
  onAdd: (picked: LibraryExercise[]) => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);

  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  function add() {
    const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));
    onAdd(selected.flatMap((id) => byId.get(id) ?? []));
  }

  return (
    <Modal label="Dodaj ćwiczenia" variant="full" onClose={onClose}>
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 border-b px-5 py-3">
          <h2 className="text-lg font-semibold">Dodaj ćwiczenia</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij"
            className="inline-flex size-11 items-center justify-center rounded-full hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <ExerciseLibrary
            exercises={exercises}
            equipment={equipment}
            selection={{ selected, onToggle: toggle }}
          />
        </div>
        <div className="border-t px-5 py-3">
          <button
            type="button"
            onClick={add}
            disabled={selected.length === 0}
            className={saveButtonClass}
          >
            {selected.length === 0 ? "Zaznacz ćwiczenia" : `Dodaj (${selected.length})`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
