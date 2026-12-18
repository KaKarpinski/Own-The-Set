-- Step 6.6: rules panel. A trainer has at most one default rule for all their plans; without
-- one, the system rule applies (src/lib/progression, pickRule).

alter table public.progression_rules
  add constraint progression_rules_name_length check (char_length(name) between 1 and 80),
  add constraint progression_rules_params_object check (jsonb_typeof(params) = 'object');

-- Makes one of the caller's rules their default, or clears it (NULL → the system rule applies).
-- One transaction: the old default is cleared before the new one is set, so the unique index
-- progression_rules_one_default_key never sees two. Runs as the caller (security invoker).
-- Exception messages are user-facing (Polish UI copy).
create function public.set_default_progression_rule(p_rule_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_trainer_id uuid := (select auth.uid());
begin
  if not private.is_trainer() then
    raise exception 'Tylko trener może wybrać domyślną regułę.' using errcode = '42501';
  end if;

  if p_rule_id is not null and not exists (
    select 1 from public.progression_rules r where r.id = p_rule_id and r.trainer_id = v_trainer_id
  ) then
    raise exception 'Nie znaleziono reguły.' using errcode = 'P0002';
  end if;

  update public.progression_rules
  set is_default = false
  where trainer_id = v_trainer_id and is_default and id is distinct from p_rule_id;

  if p_rule_id is not null then
    update public.progression_rules set is_default = true where id = p_rule_id;
  end if;
end;
$$;

revoke all on function public.set_default_progression_rule(uuid) from public, anon;
grant execute on function public.set_default_progression_rule(uuid) to authenticated;
