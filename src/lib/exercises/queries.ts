import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { LibraryExercise } from "./library";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type EquipmentOption = { id: string; name: string };

/** The trainer's library: base exercises plus their own, without archived ones. */
export async function loadExerciseLibrary(
  supabase: Supabase,
  trainerId: string,
): Promise<LibraryExercise[]> {
  const { data, error } = await supabase
    .from("exercises")
    .select(
      "id, name, aliases, equipment_id, load_type, is_unilateral, muscle_groups, owner_trainer_id, equipment(name)",
    )
    .or(`owner_trainer_id.is.null,owner_trainer_id.eq.${trainerId}`)
    .is("archived_at", null);
  if (error) throw new Error(`Could not load the exercise library: ${error.message}`);

  return data.map((row) => ({
    id: row.id,
    name: row.name,
    aliases: row.aliases,
    equipmentId: row.equipment_id,
    equipmentName: row.equipment?.name ?? null,
    loadType: row.load_type,
    isUnilateral: row.is_unilateral,
    muscleGroups: row.muscle_groups,
    isOwn: row.owner_trainer_id === trainerId,
  }));
}

export async function loadEquipment(supabase: Supabase): Promise<EquipmentOption[]> {
  const { data, error } = await supabase.from("equipment").select("id, name").order("name");
  if (error) throw new Error(`Could not load equipment: ${error.message}`);
  return data;
}
