import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { ruleOption, type RuleOption } from "@/lib/plans/progression";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Rules a trainer can attach to an exercise: the system ones first, then their own. */
export async function loadRuleOptions(
  supabase: Supabase,
  trainerId: string,
): Promise<RuleOption[]> {
  const { data, error } = await supabase
    .from("progression_rules")
    .select("id, trainer_id, name, algorithm, params, is_default")
    .or(`trainer_id.is.null,trainer_id.eq.${trainerId}`)
    .order("trainer_id", { nullsFirst: true })
    .order("created_at");
  if (error) throw new Error(`Could not load the progression rules: ${error.message}`);
  return data.map(ruleOption);
}
