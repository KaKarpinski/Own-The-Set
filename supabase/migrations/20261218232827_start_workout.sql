-- Step 8.1: the athlete starts a workout for a day of their active plan.
-- The workout id comes from the phone, so a repeated call (double tap, retry, later the offline
-- queue of step 7) returns the same workout instead of creating a second one.
-- Every exercise of the day gets a workout_exercises row with a snapshot of the prescription, so
-- later edits of the plan do not change the history.
-- Runs as the caller (security invoker): RLS decides what the athlete may write.
-- Exception messages are user-facing (Polish UI copy).
create function public.start_workout(p_workout_id uuid, p_plan_day_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_athlete_id uuid := (select auth.uid());
begin
  if not private.is_athlete() then
    raise exception 'Tylko podopieczny może rozpocząć trening.' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.workouts w where w.id = p_workout_id and w.athlete_id = v_athlete_id
  ) then
    return p_workout_id;
  end if;

  if not exists (
    select 1
    from public.plan_days d
    join public.plan_weeks wk on wk.id = d.plan_week_id
    join public.plans p on p.id = wk.plan_id
    where d.id = p_plan_day_id and p.athlete_id = v_athlete_id and p.status = 'active'
  ) then
    raise exception 'Nie znaleziono dnia w aktywnym planie.' using errcode = 'P0002';
  end if;

  insert into public.workouts (id, athlete_id, plan_day_id)
  values (p_workout_id, v_athlete_id, p_plan_day_id);

  insert into public.workout_exercises (
    workout_id, prescription_id, exercise_id, position, prescription_snapshot
  )
  select p_workout_id, p.id, p.exercise_id, p.position,
    to_jsonb(p) - array['id', 'plan_day_id', 'exercise_id', 'created_at', 'updated_at']
  from public.prescriptions p
  where p.plan_day_id = p_plan_day_id;

  return p_workout_id;
end;
$$;

revoke all on function public.start_workout(uuid, uuid) from public, anon;
grant execute on function public.start_workout(uuid, uuid) to authenticated;
