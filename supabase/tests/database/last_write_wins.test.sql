-- Last-write-wins on workout writes (pgTAP): private.skip_stale_client_write. Run: pnpm db:test.
-- Client timestamps are in 2099: rows made by the RPCs get now(), which must stay older.
begin;

create extension if not exists pgtap with schema extensions;

select plan(9);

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
  select (array_agg(id order by name))[1] as id from public.exercises where owner_trainer_id is null;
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
  jsonb_build_array(jsonb_build_object('exercise_id', (select id from ex), 'sets', 3))
);
update public.plans set status = 'active' where id = (select plan_id from ids);

select tests.act_as('33333333-0000-4000-8000-000000000001');
select public.start_workout('aaaaaaaa-0000-4000-8000-000000000001', (select id from days));
create temporary table we as
  select id from public.workout_exercises where workout_id = 'aaaaaaaa-0000-4000-8000-000000000001';
grant select on we to authenticated;

-- set_logs: the first write of a set, then an upsert newer and one older than it.
insert into public.set_logs (id, workout_exercise_id, set_no, kind, weight_kg, reps, client_updated_at)
values ('bbbbbbbb-0000-4000-8000-000000000001', (select id from we), 1, 'working', 70, 8,
  '2099-12-19 10:00:00+00');

insert into public.set_logs (id, workout_exercise_id, set_no, kind, weight_kg, reps, client_updated_at)
values ('bbbbbbbb-0000-4000-8000-000000000001', (select id from we), 1, 'working', 72.5, 8,
  '2099-12-19 10:05:00+00')
on conflict (id) do update set weight_kg = excluded.weight_kg,
  client_updated_at = excluded.client_updated_at;
select is(
  (select weight_kg from public.set_logs where id = 'bbbbbbbb-0000-4000-8000-000000000001'),
  72.5::numeric,
  'a newer upsert of a set is applied'
);

select lives_ok(
  $$ insert into public.set_logs (id, workout_exercise_id, set_no, kind, weight_kg, reps, client_updated_at)
     values ('bbbbbbbb-0000-4000-8000-000000000001', (select id from we), 1, 'working', 60, 8,
       '2099-12-19 10:01:00+00')
     on conflict (id) do update set weight_kg = excluded.weight_kg,
       client_updated_at = excluded.client_updated_at $$,
  'an older upsert of a set does not fail'
);
select is(
  (select weight_kg from public.set_logs where id = 'bbbbbbbb-0000-4000-8000-000000000001'),
  72.5::numeric,
  'an older upsert of a set is skipped'
);

update public.set_logs set reps = 9, client_updated_at = '2099-12-19 10:05:00+00'
  where id = 'bbbbbbbb-0000-4000-8000-000000000001';
select is(
  (select reps::int from public.set_logs where id = 'bbbbbbbb-0000-4000-8000-000000000001'),
  9,
  'a write with the same timestamp is applied (the queue may send a change twice)'
);

-- workout_exercises
update public.workout_exercises set note = 'Nowa', client_updated_at = '2099-12-19 10:10:00+00'
  where id = (select id from we);
update public.workout_exercises set note = 'Stara', client_updated_at = '2099-12-19 10:02:00+00'
  where id = (select id from we);
select is(
  (select note from public.workout_exercises where id = (select id from we)),
  'Nowa',
  'an older update of a workout exercise is skipped'
);

-- workouts
update public.workouts
  set status = 'finished', finished_at = '2099-12-19 11:00:00+00',
    client_updated_at = '2099-12-19 11:00:00+00'
  where id = 'aaaaaaaa-0000-4000-8000-000000000001';
update public.workouts set status = 'in_progress', client_updated_at = '2099-12-19 10:30:00+00'
  where id = 'aaaaaaaa-0000-4000-8000-000000000001';
select is(
  (select status::text from public.workouts where id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  'finished',
  'an older update of a workout is skipped'
);

update public.workouts set finished_at = '2099-12-19 11:30:00+00',
    client_updated_at = '2099-12-19 11:30:00+00'
  where id = 'aaaaaaaa-0000-4000-8000-000000000001';
select is(
  (select finished_at from public.workouts where id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  '2099-12-19 11:30:00+00'::timestamptz,
  'a newer update of a workout is applied'
);

-- An update that does not touch client_updated_at keeps working.
reset role;
update public.workout_exercises set note = 'Bez znacznika' where id = (select id from we);
select is(
  (select note from public.workout_exercises where id = (select id from we)),
  'Bez znacznika',
  'an update without a new timestamp is applied'
);

select is(
  (select count(*)::int from pg_trigger
   where tgname = 'skip_stale_client_write' and not tgisinternal),
  3,
  'the trigger is on workouts, workout_exercises and set_logs'
);

select * from finish();
rollback;
