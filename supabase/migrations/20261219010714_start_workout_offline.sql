-- Step 7.5: start a workout on the phone without the network.
-- The phone builds the workout from the day it keeps on the device and logs sets against its own
-- workout_exercises ids before the server has seen the workout. The start is sent later from the
-- offline queue, so start_workout now takes:
--   p_started_at   the time of the start on the phone (not later than now(), the phone's clock
--                  may be ahead); defaults to now().
--   p_exercise_ids {"<prescription id>": "<workout_exercises id>"} made on the phone. A
--                  prescription the phone did not know (added after the day was packed) gets an
--                  id from the database; one deleted since then is simply not created.
-- The new rows get the phone's start time as client_updated_at: otherwise changes made offline
-- before the start reached the server (notes, skips, substitutes) would look older than the rows
-- and the last-write-wins trigger (step 7.2) would skip them.
-- Everything else is as in step 8.1: idempotent by the workout id, snapshot of the prescription,
-- security invoker (RLS decides), user-facing exception messages in Polish.
drop function public.start_workout(uuid, uuid);

create function public.start_workout(
  p_workout_id uuid,
  p_plan_day_id uuid,
  p_started_at timestamptz default null,
  p_exercise_ids jsonb default '{}'
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_athlete_id uuid := (select auth.uid());
  v_started_at timestamptz := least(coalesce(p_started_at, now()), now());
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

  insert into public.workouts (id, athlete_id, plan_day_id, started_at, client_updated_at)
  values (p_workout_id, v_athlete_id, p_plan_day_id, v_started_at, v_started_at);

  insert into public.workout_exercises (
    id, workout_id, prescription_id, exercise_id, position, prescription_snapshot,
    client_updated_at
  )
  select coalesce((p_exercise_ids ->> p.id::text)::uuid, gen_random_uuid()),
    p_workout_id, p.id, p.exercise_id, p.position,
    to_jsonb(p) - array['id', 'plan_day_id', 'exercise_id', 'created_at', 'updated_at'],
    v_started_at
  from public.prescriptions p
  where p.plan_day_id = p_plan_day_id;

  return p_workout_id;
end;
$$;

revoke all on function public.start_workout(uuid, uuid, timestamptz, jsonb) from public, anon;
grant execute on function public.start_workout(uuid, uuid, timestamptz, jsonb) to authenticated;
