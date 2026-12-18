import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { LibraryExercise } from "./library";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type EquipmentOption = { id: string; name: string };

/** One exercise as the trainer sees it, with the base values and the trainer's override apart. */
export type ExerciseDetail = LibraryExercise & {
  aliases: string[];
  baseCues: string | null;
  baseVideoUrl: string | null;
  override: { defaultCues: string | null; videoUrl: string | null } | null;
};

const EXERCISE_COLUMNS =
  "id, name, aliases, equipment_id, load_type, is_unilateral, muscle_groups, default_cues, video_url, owner_trainer_id, equipment(name), trainer_exercise_overrides(trainer_id, default_cues, video_url)";

type ExerciseRow = {
  id: string;
  name: string;
  aliases: string[];
  equipment_id: string | null;
  load_type: LibraryExercise["loadType"];
  is_unilateral: boolean;
  muscle_groups: string[];
  default_cues: string | null;
  video_url: string | null;
  owner_trainer_id: string | null;
  equipment: { name: string } | null;
  trainer_exercise_overrides: {
    trainer_id: string;
    default_cues: string | null;
    video_url: string | null;
  }[];
};

function toDetail(row: ExerciseRow, trainerId: string): ExerciseDetail {
  // RLS also returns overrides of other trainers to their athletes; keep only this trainer's.
  const override = row.trainer_exercise_overrides.find((o) => o.trainer_id === trainerId) ?? null;
  return {
    id: row.id,
    name: row.name,
    aliases: row.aliases,
    equipmentId: row.equipment_id,
    equipmentName: row.equipment?.name ?? null,
    loadType: row.load_type,
    isUnilateral: row.is_unilateral,
    muscleGroups: row.muscle_groups,
    defaultCues: override?.default_cues ?? row.default_cues,
    videoUrl: override?.video_url ?? row.video_url,
    isOwn: row.owner_trainer_id === trainerId,
    baseCues: row.default_cues,
    baseVideoUrl: row.video_url,
    override: override
      ? { defaultCues: override.default_cues, videoUrl: override.video_url }
      : null,
  };
}

/** The trainer's library: base exercises plus their own, without archived ones. */
export async function loadExerciseLibrary(
  supabase: Supabase,
  trainerId: string,
): Promise<LibraryExercise[]> {
  const { data, error } = await supabase
    .from("exercises")
    .select(EXERCISE_COLUMNS)
    .or(`owner_trainer_id.is.null,owner_trainer_id.eq.${trainerId}`)
    .is("archived_at", null);
  if (error) throw new Error(`Could not load the exercise library: ${error.message}`);
  return data.map((row) => toDetail(row, trainerId));
}

/** A base or own exercise of the trainer; null when missing, archived or someone else's. */
export async function loadExerciseDetail(
  supabase: Supabase,
  trainerId: string,
  exerciseId: string,
): Promise<ExerciseDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(exerciseId)) return null;
  const { data, error } = await supabase
    .from("exercises")
    .select(EXERCISE_COLUMNS)
    .eq("id", exerciseId)
    .or(`owner_trainer_id.is.null,owner_trainer_id.eq.${trainerId}`)
    .is("archived_at", null)
    .maybeSingle();
  if (error) throw new Error(`Could not load the exercise: ${error.message}`);
  return data ? toDetail(data, trainerId) : null;
}

export async function loadEquipment(supabase: Supabase): Promise<EquipmentOption[]> {
  const { data, error } = await supabase.from("equipment").select("id, name").order("name");
  if (error) throw new Error(`Could not load equipment: ${error.message}`);
  return data;
}
