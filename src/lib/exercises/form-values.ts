import type { LibraryExercise, LoadType } from "./library";

/** State of the exercise form (client side, before parseExerciseForm). */
export type ExerciseFormValues = {
  name: string;
  equipmentId: string;
  loadType: LoadType;
  isUnilateral: boolean;
  muscleGroups: string[];
  videoUrl: string;
  defaultCues: string;
};

export const emptyExercise: ExerciseFormValues = {
  name: "",
  equipmentId: "",
  loadType: "weight_total",
  isUnilateral: false,
  muscleGroups: [],
  videoUrl: "",
  defaultCues: "",
};

export function valuesFrom(exercise: LibraryExercise): ExerciseFormValues {
  return {
    name: exercise.name,
    equipmentId: exercise.equipmentId ?? "",
    loadType: exercise.loadType,
    isUnilateral: exercise.isUnilateral,
    muscleGroups: exercise.muscleGroups,
    videoUrl: exercise.videoUrl ?? "",
    defaultCues: exercise.defaultCues ?? "",
  };
}
