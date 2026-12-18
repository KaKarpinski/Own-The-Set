-- Step 5.5: copy a plan week with all its days and prescriptions as a new last week.
-- Runs as the caller (security invoker): the RLS policies decide who may write to the plan.
-- Exception messages are user-facing (Polish UI copy).
create function public.duplicate_plan_week(p_week_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_plan_id uuid;
  v_week_no smallint;
  v_new_week_id uuid;
begin
  select w.plan_id into v_plan_id from public.plan_weeks w where w.id = p_week_id;
  if v_plan_id is null or not private.can_edit_plan(v_plan_id) then
    raise exception 'Nie możesz edytować tego planu.' using errcode = '42501';
  end if;

  select max(w.week_no) + 1 into v_week_no from public.plan_weeks w where w.plan_id = v_plan_id;
  if v_week_no > 52 then
    raise exception 'Plan może mieć najwyżej 52 tygodnie.' using errcode = '22023';
  end if;

  insert into public.plan_weeks (plan_id, week_no)
  values (v_plan_id, v_week_no)
  returning id into v_new_week_id;

  insert into public.plan_days (plan_week_id, label, position)
  select v_new_week_id, d.label, d.position from public.plan_days d where d.plan_week_id = p_week_id;

  -- A separate statement, so the RLS check on prescriptions sees the new days.
  insert into public.prescriptions (
    plan_day_id, exercise_id, position, superset_group, sets, rep_min, rep_max, duration_s,
    rir_min, rir_max, rest_s, tempo, target_weight_kg, notes
  )
  select n.id, p.exercise_id, p.position, p.superset_group, p.sets, p.rep_min, p.rep_max,
    p.duration_s, p.rir_min, p.rir_max, p.rest_s, p.tempo, p.target_weight_kg, p.notes
  from public.plan_days s
  join public.plan_days n on n.plan_week_id = v_new_week_id and n.label = s.label
  join public.prescriptions p on p.plan_day_id = s.id
  where s.plan_week_id = p_week_id;

  return v_week_no;
end;
$$;

revoke all on function public.duplicate_plan_week(uuid) from public, anon;
grant execute on function public.duplicate_plan_week(uuid) to authenticated;
