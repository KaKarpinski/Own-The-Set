export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      equipment: {
        Row: {
          id: string;
          max_kg: number | null;
          min_kg: number;
          name: string;
          weight_step_kg: number;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          max_kg?: number | null;
          min_kg?: number;
          name: string;
          weight_step_kg: number;
        };
        Update: {
          id?: string;
          max_kg?: number | null;
          min_kg?: number;
          name?: string;
          weight_step_kg?: number;
        };
        Relationships: [];
      };
      exercises: {
        Row: {
          aliases: string[];
          archived_at: string | null;
          created_at: string;
          default_cues: string | null;
          equipment_id: string | null;
          id: string;
          is_unilateral: boolean;
          load_type: Database["public"]["Enums"]["load_type"];
          muscle_groups: string[];
          name: string;
          owner_trainer_id: string | null;
          updated_at: string;
          video_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          aliases?: string[];
          archived_at?: string | null;
          created_at?: string;
          default_cues?: string | null;
          equipment_id?: string | null;
          id?: string;
          is_unilateral?: boolean;
          load_type?: Database["public"]["Enums"]["load_type"];
          muscle_groups?: string[];
          name: string;
          owner_trainer_id?: string | null;
          updated_at?: string;
          video_url?: string | null;
        };
        Update: {
          aliases?: string[];
          archived_at?: string | null;
          created_at?: string;
          default_cues?: string | null;
          equipment_id?: string | null;
          id?: string;
          is_unilateral?: boolean;
          load_type?: Database["public"]["Enums"]["load_type"];
          muscle_groups?: string[];
          name?: string;
          owner_trainer_id?: string | null;
          updated_at?: string;
          video_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "exercises_equipment_id_fkey";
            columns: ["equipment_id"];
            isOneToOne: false;
            referencedRelation: "equipment";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "exercises_owner_trainer_id_fkey";
            columns: ["owner_trainer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      plan_days: {
        Row: {
          id: string;
          label: string;
          plan_week_id: string;
          position: number;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          label: string;
          plan_week_id: string;
          position?: number;
        };
        Update: {
          id?: string;
          label?: string;
          plan_week_id?: string;
          position?: number;
        };
        Relationships: [
          {
            foreignKeyName: "plan_days_plan_week_id_fkey";
            columns: ["plan_week_id"];
            isOneToOne: false;
            referencedRelation: "plan_weeks";
            referencedColumns: ["id"];
          },
        ];
      };
      plan_exercise_progressions: {
        Row: {
          created_at: string;
          exercise_id: string;
          id: string;
          params: NonNullable<Json>;
          plan_id: string;
          rule_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          exercise_id: string;
          id?: string;
          params?: NonNullable<Json>;
          plan_id: string;
          rule_id?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          exercise_id?: string;
          id?: string;
          params?: NonNullable<Json>;
          plan_id?: string;
          rule_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plan_exercise_progressions_exercise_id_fkey";
            columns: ["exercise_id"];
            isOneToOne: false;
            referencedRelation: "exercises";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "plan_exercise_progressions_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "plan_exercise_progressions_rule_id_fkey";
            columns: ["rule_id"];
            isOneToOne: false;
            referencedRelation: "progression_rules";
            referencedColumns: ["id"];
          },
        ];
      };
      plan_weeks: {
        Row: {
          id: string;
          plan_id: string;
          week_no: number;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          plan_id: string;
          week_no: number;
        };
        Update: {
          id?: string;
          plan_id?: string;
          week_no?: number;
        };
        Relationships: [
          {
            foreignKeyName: "plan_weeks_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
        ];
      };
      plans: {
        Row: {
          athlete_id: string;
          created_at: string;
          id: string;
          name: string;
          source_file: string | null;
          starts_on: string | null;
          status: Database["public"]["Enums"]["plan_status"];
          trainer_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          created_at?: string;
          id?: string;
          name: string;
          source_file?: string | null;
          starts_on?: string | null;
          status?: Database["public"]["Enums"]["plan_status"];
          trainer_id: string;
          updated_at?: string;
        };
        Update: {
          athlete_id?: string;
          created_at?: string;
          id?: string;
          name?: string;
          source_file?: string | null;
          starts_on?: string | null;
          status?: Database["public"]["Enums"]["plan_status"];
          trainer_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plans_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "plans_trainer_id_fkey";
            columns: ["trainer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      prescriptions: {
        Row: {
          created_at: string;
          duration_s: number | null;
          exercise_id: string;
          id: string;
          notes: string | null;
          plan_day_id: string;
          position: number;
          rep_max: number | null;
          rep_min: number | null;
          rest_s: number | null;
          rir_max: number | null;
          rir_min: number | null;
          sets: number;
          superset_group: string | null;
          target_weight_kg: number | null;
          tempo: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          duration_s?: number | null;
          exercise_id: string;
          id?: string;
          notes?: string | null;
          plan_day_id: string;
          position?: number;
          rep_max?: number | null;
          rep_min?: number | null;
          rest_s?: number | null;
          rir_max?: number | null;
          rir_min?: number | null;
          sets: number;
          superset_group?: string | null;
          target_weight_kg?: number | null;
          tempo?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          duration_s?: number | null;
          exercise_id?: string;
          id?: string;
          notes?: string | null;
          plan_day_id?: string;
          position?: number;
          rep_max?: number | null;
          rep_min?: number | null;
          rest_s?: number | null;
          rir_max?: number | null;
          rir_min?: number | null;
          sets?: number;
          superset_group?: string | null;
          target_weight_kg?: number | null;
          tempo?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "prescriptions_exercise_id_fkey";
            columns: ["exercise_id"];
            isOneToOne: false;
            referencedRelation: "exercises";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "prescriptions_plan_day_id_fkey";
            columns: ["plan_day_id"];
            isOneToOne: false;
            referencedRelation: "plan_days";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          body_weight_kg: number | null;
          created_at: string;
          display_name: string;
          id: string;
          role: Database["public"]["Enums"]["user_role"] | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          body_weight_kg?: number | null;
          created_at?: string;
          display_name?: string;
          id: string;
          role?: Database["public"]["Enums"]["user_role"] | null;
          updated_at?: string;
        };
        Update: {
          body_weight_kg?: number | null;
          created_at?: string;
          display_name?: string;
          id?: string;
          role?: Database["public"]["Enums"]["user_role"] | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      progression_rules: {
        Row: {
          algorithm: string;
          created_at: string;
          id: string;
          is_default: boolean;
          name: string;
          params: NonNullable<Json>;
          trainer_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          algorithm: string;
          created_at?: string;
          id?: string;
          is_default?: boolean;
          name: string;
          params?: NonNullable<Json>;
          trainer_id?: string | null;
          updated_at?: string;
        };
        Update: {
          algorithm?: string;
          created_at?: string;
          id?: string;
          is_default?: boolean;
          name?: string;
          params?: NonNullable<Json>;
          trainer_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "progression_rules_trainer_id_fkey";
            columns: ["trainer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      set_logs: {
        Row: {
          client_updated_at: string;
          created_at: string;
          duration_s: number | null;
          followed_suggestion: boolean | null;
          id: string;
          kind: Database["public"]["Enums"]["set_kind"];
          logged_at: string;
          note: string | null;
          reps: number | null;
          rir_actual: number | null;
          rule_id: string | null;
          set_no: number;
          suggested_reps: number | null;
          suggested_weight: number | null;
          updated_at: string;
          weight_kg: number | null;
          workout_exercise_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_updated_at?: string;
          created_at?: string;
          duration_s?: number | null;
          followed_suggestion?: boolean | null;
          id?: string;
          kind?: Database["public"]["Enums"]["set_kind"];
          logged_at?: string;
          note?: string | null;
          reps?: number | null;
          rir_actual?: number | null;
          rule_id?: string | null;
          set_no: number;
          suggested_reps?: number | null;
          suggested_weight?: number | null;
          updated_at?: string;
          weight_kg?: number | null;
          workout_exercise_id: string;
        };
        Update: {
          client_updated_at?: string;
          created_at?: string;
          duration_s?: number | null;
          followed_suggestion?: boolean | null;
          id?: string;
          kind?: Database["public"]["Enums"]["set_kind"];
          logged_at?: string;
          note?: string | null;
          reps?: number | null;
          rir_actual?: number | null;
          rule_id?: string | null;
          set_no?: number;
          suggested_reps?: number | null;
          suggested_weight?: number | null;
          updated_at?: string;
          weight_kg?: number | null;
          workout_exercise_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "set_logs_rule_id_fkey";
            columns: ["rule_id"];
            isOneToOne: false;
            referencedRelation: "progression_rules";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "set_logs_workout_exercise_id_fkey";
            columns: ["workout_exercise_id"];
            isOneToOne: false;
            referencedRelation: "workout_exercises";
            referencedColumns: ["id"];
          },
        ];
      };
      trainer_athletes: {
        Row: {
          accepted_at: string | null;
          athlete_id: string;
          invited_at: string;
          status: Database["public"]["Enums"]["trainer_athlete_status"];
          trainer_id: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          athlete_id: string;
          invited_at?: string;
          status?: Database["public"]["Enums"]["trainer_athlete_status"];
          trainer_id: string;
        };
        Update: {
          accepted_at?: string | null;
          athlete_id?: string;
          invited_at?: string;
          status?: Database["public"]["Enums"]["trainer_athlete_status"];
          trainer_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trainer_athletes_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trainer_athletes_trainer_id_fkey";
            columns: ["trainer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      trainer_exercise_overrides: {
        Row: {
          default_cues: string | null;
          exercise_id: string;
          trainer_id: string;
          updated_at: string;
          video_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          default_cues?: string | null;
          exercise_id: string;
          trainer_id: string;
          updated_at?: string;
          video_url?: string | null;
        };
        Update: {
          default_cues?: string | null;
          exercise_id?: string;
          trainer_id?: string;
          updated_at?: string;
          video_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "trainer_exercise_overrides_exercise_id_fkey";
            columns: ["exercise_id"];
            isOneToOne: false;
            referencedRelation: "exercises";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trainer_exercise_overrides_trainer_id_fkey";
            columns: ["trainer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      trainer_invites: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          created_at: string;
          expires_at: string;
          id: string;
          token: string;
          trainer_id: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          expires_at?: string;
          id?: string;
          token?: string;
          trainer_id: string;
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          expires_at?: string;
          id?: string;
          token?: string;
          trainer_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trainer_invites_accepted_by_fkey";
            columns: ["accepted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trainer_invites_trainer_id_fkey";
            columns: ["trainer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      workout_exercises: {
        Row: {
          client_updated_at: string;
          created_at: string;
          exercise_id: string;
          id: string;
          note: string | null;
          position: number;
          prescription_id: string | null;
          prescription_snapshot: NonNullable<Json>;
          status: Database["public"]["Enums"]["workout_exercise_status"];
          updated_at: string;
          workout_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_updated_at?: string;
          created_at?: string;
          exercise_id: string;
          id?: string;
          note?: string | null;
          position?: number;
          prescription_id?: string | null;
          prescription_snapshot?: NonNullable<Json>;
          status?: Database["public"]["Enums"]["workout_exercise_status"];
          updated_at?: string;
          workout_id: string;
        };
        Update: {
          client_updated_at?: string;
          created_at?: string;
          exercise_id?: string;
          id?: string;
          note?: string | null;
          position?: number;
          prescription_id?: string | null;
          prescription_snapshot?: NonNullable<Json>;
          status?: Database["public"]["Enums"]["workout_exercise_status"];
          updated_at?: string;
          workout_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "workout_exercises_exercise_id_fkey";
            columns: ["exercise_id"];
            isOneToOne: false;
            referencedRelation: "exercises";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "workout_exercises_prescription_id_fkey";
            columns: ["prescription_id"];
            isOneToOne: false;
            referencedRelation: "prescriptions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "workout_exercises_workout_id_fkey";
            columns: ["workout_id"];
            isOneToOne: false;
            referencedRelation: "workouts";
            referencedColumns: ["id"];
          },
        ];
      };
      workouts: {
        Row: {
          athlete_id: string;
          client_updated_at: string;
          created_at: string;
          finished_at: string | null;
          id: string;
          notes: string | null;
          plan_day_id: string | null;
          started_at: string;
          status: Database["public"]["Enums"]["workout_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          client_updated_at?: string;
          created_at?: string;
          finished_at?: string | null;
          id?: string;
          notes?: string | null;
          plan_day_id?: string | null;
          started_at?: string;
          status?: Database["public"]["Enums"]["workout_status"];
          updated_at?: string;
        };
        Update: {
          athlete_id?: string;
          client_updated_at?: string;
          created_at?: string;
          finished_at?: string | null;
          id?: string;
          notes?: string | null;
          plan_day_id?: string | null;
          started_at?: string;
          status?: Database["public"]["Enums"]["workout_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "workouts_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "workouts_plan_day_id_fkey";
            columns: ["plan_day_id"];
            isOneToOne: false;
            referencedRelation: "plan_days";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_invite: { Args: { p_token: string }; Returns: string };
      choose_role: {
        Args: { p_role: Database["public"]["Enums"]["user_role"] };
        Returns: Database["public"]["Enums"]["user_role"];
      };
      create_plan: {
        Args: {
          p_athlete_id: string;
          p_day_labels: string[];
          p_name: string;
          p_starts_on?: string;
          p_weeks: number;
        };
        Returns: string;
      };
      duplicate_plan_week: { Args: { p_week_id: string }; Returns: number };
      get_invite: {
        Args: { p_token: string };
        Returns: {
          status: string;
          trainer_name: string;
        }[];
      };
      save_plan_day: {
        Args: { p_day_id: string; p_items: Json; p_progressions?: Json };
        Returns: undefined;
      };
      set_default_progression_rule: { Args: { p_rule_id: string }; Returns: undefined };
      start_workout: {
        Args: {
          p_exercise_ids?: Json;
          p_plan_day_id: string;
          p_started_at?: string;
          p_workout_id: string;
        };
        Returns: string;
      };
    };
    Enums: {
      load_type: "weight_total" | "weight_per_hand" | "bodyweight" | "bodyweight_plus" | "time";
      plan_status: "draft" | "active" | "archived";
      set_kind: "warmup" | "working";
      trainer_athlete_status: "pending" | "active" | "ended";
      user_role: "admin" | "trainer" | "athlete";
      workout_exercise_status: "done" | "skipped" | "substituted";
      workout_status: "in_progress" | "finished" | "abandoned";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      load_type: ["weight_total", "weight_per_hand", "bodyweight", "bodyweight_plus", "time"],
      plan_status: ["draft", "active", "archived"],
      set_kind: ["warmup", "working"],
      trainer_athlete_status: ["pending", "active", "ended"],
      user_role: ["admin", "trainer", "athlete"],
      workout_exercise_status: ["done", "skipped", "substituted"],
      workout_status: ["in_progress", "finished", "abandoned"],
    },
  },
} as const;
