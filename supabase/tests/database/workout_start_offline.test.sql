-- Offline start (pgTAP): public.start_workout with ids and start time from the phone. Run: pnpm db:test.
begin;

create extension if not exists pgtap with schema extensions;

select plan(8);

create schema tests;
grant usage on schema tests to anon, authenticated;

create function tests.act_as(p_user_id uuid) returns void language plpgsql as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user_id, 'role', 'authenticated')::text,
    true
  );
  execute 'set local role authenticated';
end;
$$;
grant execute on function tests.act_as(uuid) to anon, authenticated;

insert into auth.users (id, email) values
  ('11111111-0000-4000-8000-000000000000', 't1@test.local'),
  ('33333333-0000-4000-8000-000000000001', 'p1@test.local');
update public.profiles set role = 'trainer' where id = '11111111-0000-4000-8000-000000000000';
update public.profiles set role = 'athlete' where id = '33333333-0000-4000-8000-000000000001';
insert into public.trainer_athletes (trainer_id, athlete_id, status, accepted_at) values
  ('11111111-0000-4000-8000-000000000000', '33333333-0000-4000-8000-000000000001', 'active', now());

create temporary table ex as
  select array_agg(id order by name) as ids from public.exercises where owner_trainer_id is null;
grant select on ex to authenticated;

select tests.act_as('11111111-0000-4000-8000-000000000000');
create temporary table ids as
  select public.create_plan('33333333-0000-4000-8000-000000000001', 'Blok', 1, array['A']) as plan_id;
create temporary table days as
  select d.id from public.plan_days d
  join public.plan_weeks w on w.id = d.plan_week_id
  where w.plan_id = (select plan_id from ids);
grant select on ids, days to authenticated;
select public.save_plan_day(
  (select id from days),
  jsonb_build_array(
    jsonb_build_object('exercise_id', (select ids[1] from ex), 'sets', 3),
    jsonb_build_object('exercise_id', (select ids[2] from ex), 'sets', 2)
  )
);
update public.plans set status = 'active' where id = (select plan_id from ids);

select tests.act_as('33333333-0000-4000-8000-000000000001');
create temporary table pres as
  select id, position from public.prescriptions where plan_day_id = (select id from days);
grant select on pres to authenticated;

-- The phone knew only the first prescription; it started the workout at 9:00.
select tests.act_as('33333333-0000-4000-8000-000000000001');
select is(
  public.start_workout(
    'aaaaaaaa-0000-4000-8000-000000000001',
    (select id from days),
    '2026-01-10 09:00:00+00',
    jsonb_build_object(
      (select id from pres where position = 0)::text, 'cccccccc-0000-4000-8000-000000000001'
    )
  ),
  'aaaaaaaa-0000-4000-8000-000000000001'::uuid,
  'the athlete starts a workout with ids and a start time from the phone'
);

select is(
  (select started_at from public.workouts where id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  '2026-01-10 09:00:00+00'::timestamptz,
  'the workout keeps the start time from the phone'
);

select is(
  (select id from public.workout_exercises
   where workout_id = 'aaaaaaaa-0000-4000-8000-000000000001'
     and prescription_id = (select id from pres where position = 0)),
  'cccccccc-0000-4000-8000-000000000001'::uuid,
  'the exercise gets the id made on the phone'
);

select is(
  (select count(*)::int from public.workout_exercises
   where workout_id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  2,
  'a prescription the phone did not know still gets an exercise'
);

select is(
  (select count(*)::int from public.workout_exercises
   where workout_id = 'aaaaaaaa-0000-4000-8000-000000000001'
     and client_updated_at = '2026-01-10 09:00:00+00'),
  2,
  'the exercises carry the start time, so changes made offline after it are not skipped'
);

-- A note made offline at 9:10, sent after the start.
update public.workout_exercises set note = 'Offline', client_updated_at = '2026-01-10 09:10:00+00'
  where id = 'cccccccc-0000-4000-8000-000000000001';
select is(
  (select note from public.workout_exercises where id = 'cccccccc-0000-4000-8000-000000000001'),
  'Offline',
  'a change made offline after the start is applied'
);

-- A clock ahead of the server is clamped to now().
select public.start_workout(
  'aaaaaaaa-0000-4000-8000-000000000002', (select id from days), now() + interval '1 day'
);
select ok(
  (select started_at <= now() from public.workouts
   where id = 'aaaaaaaa-0000-4000-8000-000000000002'),
  'a start time in the future is clamped to now'
);

select is(
  public.start_workout(
    'aaaaaaaa-0000-4000-8000-000000000001', (select id from days), now(),
    jsonb_build_object((select id from pres where position = 0)::text, gen_random_uuid())
  ),
  'aaaaaaaa-0000-4000-8000-000000000001'::uuid,
  'a repeated start from the queue returns the same workout'
);

select * from finish();
rollback;
