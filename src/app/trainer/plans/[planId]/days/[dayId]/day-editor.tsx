"use client";

import { useLayoutEffect, useRef, useState, useTransition } from "react";
import { ChevronDown, ChevronUp, Link2, Pencil, Plus, Trash2 } from "lucide-react";
import { saveButtonClass } from "@/components/form-fields";
import type { LibraryExercise } from "@/lib/exercises/library";
import type { EquipmentOption } from "@/lib/exercises/queries";
import {
  defaultValues,
  groupItems,
  moveBlock,
  moveInGroup,
  removeItem,
  toBlocks,
  ungroup,
  type PrescriptionValues,
} from "@/lib/plans/day";
import { prescriptionBadges, prescriptionSummary } from "@/lib/plans/format";
import {
  defaultProgression,
  paramsOf,
  type ExerciseProgression,
  type RuleOption,
} from "@/lib/plans/progression";
import type { DayEditorItem } from "@/lib/plans/queries";
import { cn } from "@/lib/utils";
import { saveDay, type DaySaveResult } from "../../../actions";
import { ExercisePicker } from "./exercise-picker";
import { PrescriptionSheet } from "./prescription-sheet";

const iconButton =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-30";

function fromLibrary(exercise: LibraryExercise): DayEditorItem {
  const subtitle = [exercise.equipmentName ?? "bez sprzętu"];
  if (exercise.isUnilateral) subtitle.push("jednostronne");
  return {
    key: crypto.randomUUID(),
    id: null,
    exerciseId: exercise.id,
    name: exercise.name,
    subtitle: subtitle.join(" · "),
    loadType: exercise.loadType,
    supersetGroup: null,
    values: defaultValues(exercise.loadType),
  };
}

/** The day's exercises as cards: add, edit the prescription, reorder, superset, save. */
export function DayEditor({
  planId,
  dayId,
  initialItems,
  initialProgressions,
  rules,
  exercises,
  equipment,
}: {
  planId: string;
  dayId: string;
  initialItems: DayEditorItem[];
  /** The plan's progression settings by exercise id (shared by every day of the plan). */
  initialProgressions: Record<string, ExerciseProgression>;
  rules: RuleOption[];
  exercises: LibraryExercise[];
  equipment: EquipmentOption[];
}) {
  const [items, setItems] = useState(initialItems);
  const [progressions, setProgressions] = useState(initialProgressions);
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [result, setResult] = useState<DaySaveResult | null>(null);
  const [pending, startTransition] = useTransition();

  // After a save the server sends the day again (new items now have ids): start from it.
  const signature = JSON.stringify([initialItems, initialProgressions]);
  const [baseline, setBaseline] = useState(signature);
  if (baseline !== signature) {
    setBaseline(signature);
    setItems(initialItems);
    setProgressions(initialProgressions);
    setSelected([]);
  }
  const dirty = JSON.stringify([items, progressions]) !== signature;

  // Next keeps visited pages mounted but hidden (<Activity>): drop unsaved edits on leave.
  const latest = useRef({ initialItems, initialProgressions });
  useLayoutEffect(() => {
    latest.current = { initialItems, initialProgressions };
  });
  useLayoutEffect(() => {
    return () => {
      setItems(latest.current.initialItems);
      setProgressions(latest.current.initialProgressions);
      setSelected([]);
      setEditing(null);
      setPicking(false);
      setResult(null);
    };
  }, []);

  function update(next: DayEditorItem[]) {
    setItems(next);
    setResult(null);
  }

  function applyValues(
    item: DayEditorItem,
    values: PrescriptionValues,
    progression: ExerciseProgression,
  ) {
    update(items.map((i) => (i.key === item.key ? { ...i, values } : i)));
    setProgressions((current) => ({ ...current, [item.exerciseId]: progression }));
    setEditing(null);
  }

  const progressionOf = (exerciseId: string) => progressions[exerciseId] ?? defaultProgression;

  function toggleSelected(key: string) {
    setSelected((current) =>
      current.includes(key) ? current.filter((k) => k !== key) : [...current, key],
    );
  }

  function save() {
    const payload = items.map((item) => ({
      id: item.id,
      exercise_id: item.exerciseId,
      superset_group: item.supersetGroup,
      ...item.values,
    }));
    // Only the settings changed here: another day may have changed other exercises meanwhile.
    const changed = Object.entries(progressions)
      .filter(
        ([id, p]) =>
          JSON.stringify(p) !== JSON.stringify(initialProgressions[id] ?? defaultProgression),
      )
      .map(([id, p]) => ({ exercise_id: id, rule_id: p.ruleId, params: paramsOf(p) }));
    startTransition(async () => {
      setResult(await saveDay(planId, dayId, JSON.stringify(payload), JSON.stringify(changed)));
    });
  }

  const badges = prescriptionBadges(items);
  const badgeOf = new Map(items.map((item, i) => [item.key, badges[i]]));
  const blocks = toBlocks(items);
  const editingItem = items.find((item) => item.key === editing) ?? null;

  const card = (item: DayEditorItem, move: { up?: () => void; down?: () => void }) => (
    <ItemCard
      key={item.key}
      item={item}
      badge={badgeOf.get(item.key) ?? ""}
      selected={selected.includes(item.key)}
      onToggleSelected={() => toggleSelected(item.key)}
      onEdit={() => setEditing(item.key)}
      onRemove={() => {
        update(removeItem(items, item.key));
        setSelected((current) => current.filter((k) => k !== item.key));
      }}
      onUp={move.up}
      onDown={move.down}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      {items.length === 0 ? (
        <p className="rounded-card border border-dashed px-5 py-8 text-center text-sm text-muted-foreground">
          Ten dzień nie ma jeszcze ćwiczeń.
        </p>
      ) : (
        <ol className="flex flex-col gap-3" aria-label="Ćwiczenia dnia" data-testid="day-items">
          {blocks.map((block, index) => {
            const up = index > 0 ? () => update(moveBlock(items, index, -1)) : undefined;
            const down =
              index < blocks.length - 1 ? () => update(moveBlock(items, index, 1)) : undefined;
            if (!block.group) return card(block.items[0], { up, down });
            const group = block.group;
            return (
              <li
                key={`group-${block.items[0].key}`}
                className="flex flex-col gap-2 rounded-card border-2 border-dashed border-primary/50 p-2"
              >
                <div className="flex items-center gap-1 pl-3">
                  <h2 className="flex-1 text-sm font-semibold text-primary">Superseria {group}</h2>
                  <button
                    type="button"
                    onClick={up}
                    disabled={!up}
                    aria-label={`Przesuń superserię ${group} wyżej`}
                    className={iconButton}
                  >
                    <ChevronUp aria-hidden className="size-5" />
                  </button>
                  <button
                    type="button"
                    onClick={down}
                    disabled={!down}
                    aria-label={`Przesuń superserię ${group} niżej`}
                    className={iconButton}
                  >
                    <ChevronDown aria-hidden className="size-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => update(ungroup(items, group))}
                    className="h-11 rounded-full px-3 text-sm font-medium hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    Rozłącz
                  </button>
                </div>
                <ol className="flex flex-col gap-2">
                  {block.items.map((item, i) =>
                    card(item, {
                      up: i > 0 ? () => update(moveInGroup(items, item.key, -1)) : undefined,
                      down:
                        i < block.items.length - 1
                          ? () => update(moveInGroup(items, item.key, 1))
                          : undefined,
                    }),
                  )}
                </ol>
              </li>
            );
          })}
        </ol>
      )}

      <button
        type="button"
        onClick={() => setPicking(true)}
        className="flex h-14 items-center gap-3 rounded-card border border-dashed border-input px-4 font-medium transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <span className="flex size-8 items-center justify-center rounded-lg bg-secondary text-primary">
          <Plus aria-hidden className="size-4" />
        </span>
        Dodaj ćwiczenia
      </button>

      <div className="sticky bottom-0 -mx-5 mt-2 flex flex-col gap-2 border-t bg-background/95 px-5 py-3 backdrop-blur">
        {selected.length > 0 ? (
          <div className="flex gap-2">
            <button
              type="button"
              disabled={selected.length < 2}
              onClick={() => {
                update(groupItems(items, selected));
                setSelected([]);
              }}
              className="h-12 flex-1 rounded-xl border border-primary bg-primary-tint px-4 text-sm font-semibold text-primary hover:bg-primary/20 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
            >
              {selected.length < 2
                ? "Zaznacz drugie ćwiczenie"
                : `Połącz w superserię (${selected.length})`}
            </button>
            <button
              type="button"
              onClick={() => setSelected([])}
              className="h-12 rounded-xl border border-input px-4 text-sm font-medium hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              Anuluj
            </button>
          </div>
        ) : null}
        {result?.message ? (
          <p role="alert" className="text-center text-sm text-destructive">
            {result.message}
          </p>
        ) : null}
        <button
          type="button"
          onClick={save}
          disabled={pending || !dirty}
          className={saveButtonClass}
        >
          {pending ? "Zapisuję…" : dirty ? "Zapisz dzień" : "Zapisano"}
        </button>
        <p role="status" className="text-center text-sm text-primary empty:hidden">
          {result?.saved && !dirty && !pending ? "Zapisano zmiany." : ""}
        </p>
      </div>

      {editingItem ? (
        <PrescriptionSheet
          key={editingItem.key}
          item={editingItem}
          progression={progressionOf(editingItem.exerciseId)}
          rules={rules}
          onApply={(values, progression) => applyValues(editingItem, values, progression)}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {picking ? (
        <ExercisePicker
          exercises={exercises}
          equipment={equipment}
          onClose={() => setPicking(false)}
          onAdd={(picked) => {
            update([...items, ...picked.map(fromLibrary)]);
            setPicking(false);
          }}
        />
      ) : null}
    </div>
  );
}

function ItemCard({
  item,
  badge,
  selected,
  onToggleSelected,
  onEdit,
  onRemove,
  onUp,
  onDown,
}: {
  item: DayEditorItem;
  badge: string;
  selected: boolean;
  onToggleSelected: () => void;
  onEdit: () => void;
  onRemove: () => void;
  onUp?: () => void;
  onDown?: () => void;
}) {
  return (
    <li
      className={cn(
        "flex flex-col gap-2 rounded-card border bg-card p-4 transition-colors",
        selected && "border-primary ring-2 ring-primary/40",
      )}
    >
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Edytuj receptę: ${item.name}`}
        className="flex gap-3 rounded-field text-left focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-lg font-numeric text-sm font-bold",
            item.supersetGroup ? "bg-primary-tint text-primary" : "bg-secondary text-primary",
          )}
        >
          {badge}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-medium [overflow-wrap:anywhere]">{item.name}</span>
          <span className="text-xs text-muted-foreground">{item.subtitle}</span>
          <span className="mt-1 font-numeric text-sm" data-testid="prescription">
            {prescriptionSummary(item.values)}
          </span>
          {item.values.notes ? (
            <span className="text-sm [overflow-wrap:anywhere] text-muted-foreground italic">
              {item.values.notes}
            </span>
          ) : null}
        </span>
        <Pencil aria-hidden className="mt-1 size-4 shrink-0 text-muted-foreground" />
      </button>
      <div className="-mb-2 -ml-2 flex items-center gap-0.5">
        <button
          type="button"
          onClick={onUp}
          disabled={!onUp}
          aria-label={`Przesuń wyżej: ${item.name}`}
          className={iconButton}
        >
          <ChevronUp aria-hidden className="size-5" />
        </button>
        <button
          type="button"
          onClick={onDown}
          disabled={!onDown}
          aria-label={`Przesuń niżej: ${item.name}`}
          className={iconButton}
        >
          <ChevronDown aria-hidden className="size-5" />
        </button>
        <button
          type="button"
          onClick={onToggleSelected}
          aria-pressed={selected}
          aria-label={`Do superserii: ${item.name}`}
          className={cn(iconButton, selected && "bg-primary-tint text-primary")}
        >
          <Link2 aria-hidden className="size-5" />
        </button>
        <span className="flex-1" />
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Usuń z dnia: ${item.name}`}
          className={cn(iconButton, "hover:text-destructive")}
        >
          <Trash2 aria-hidden className="size-5" />
        </button>
      </div>
    </li>
  );
}
