-- Starting a workout (pgTAP): public.start_workout. Run: pnpm db:test.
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
  ('33333333-0000-4000-8000-000000000001', 'p1@test.local'),
  ('33333333-0000-4000-8000-000000000002', 'p2@test.local');
update public.profiles set role = 'trainer' where id = '11111111-0000-4000-8000-000000000000';
update public.profiles set role = 'athlete'
  where id in ('33333333-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000002');
insert into public.trainer_athletes (trainer_id, athlete_id, status, accepted_at) values
  ('11111111-0000-4000-8000-000000000000', '33333333-0000-4000-8000-000000000001', 'active', now()),
  ('11111111-0000-4000-8000-000000000000', '33333333-0000-4000-8000-000000000002', 'active', now());

create temporary table ex as
  select array_agg(id order by name) as ids from public.exercises where owner_trainer_id is null;
grant select on ex to authenticated;

select tests.act_as('11111111-0000-4000-8000-000000000000');
create temporary table ids as
  select public.create_plan('33333333-0000-4000-8000-000000000001', 'Blok', 1, array['A', 'B']) as plan_id;
create temporary table days as
  select d.id, d.label from public.plan_days d
  join public.plan_weeks w on w.id = d.plan_week_id
  where w.plan_id = (select plan_id from ids);
grant select on ids, days to authenticated;

select public.save_plan_day(
  (select id from days where label = 'A'),
  jsonb_build_array(
    jsonb_build_object('exercise_id', (select ids[1] from ex), 'sets', 3, 'rep_min', 8,
      'rep_max', 12, 'rir_min', 2, 'target_weight_kg', 70, 'notes', 'Bez pasa'),
    jsonb_build_object('exercise_id', (select ids[2] from ex), 'sets', 3, 'rep_min', 10,
      'superset_group', 'A')
  )
);

-- Still a draft: the athlete cannot start it.
select tests.act_as('33333333-0000-4000-8000-000000000001');
select throws_ok(
  format($$ select public.start_workout('aaaaaaaa-0000-4000-8000-000000000001', %L) $$,
    (select id from days where label = 'A')),
  'P0002',
  'Nie znaleziono dnia w aktywnym planie.',
  'a draft plan cannot be started'
);

select tests.act_as('11111111-0000-4000-8000-000000000000');
update public.plans set status = 'active' where id = (select plan_id from ids);

select tests.act_as('33333333-0000-4000-8000-000000000001');
select is(
  public.start_workout('aaaaaaaa-0000-4000-8000-000000000001', (select id from days where label = 'A')),
  'aaaaaaaa-0000-4000-8000-000000000001'::uuid,
  'the athlete starts a workout with the id from the phone'
);

select results_eq(
  $$ select position::int, prescription_snapshot ->> 'sets', prescription_snapshot ->> 'notes',
       prescription_snapshot ->> 'superset_group'
     from public.workout_exercises
     where workout_id = 'aaaaaaaa-0000-4000-8000-000000000001' order by position $$,
  $$ values (0, '3', 'Bez pasa', null), (1, '3', null, 'A') $$,
  'every exercise of the day is copied with a snapshot of the prescription'
);

select is(
  public.start_workout('aaaaaaaa-0000-4000-8000-000000000001', (select id from days where label = 'A')),
  'aaaaaaaa-0000-4000-8000-000000000001'::uuid,
  'a repeated call returns the same workout'
);

select is(
  (select count(*)::int from public.workout_exercises
   where workout_id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  2,
  'a repeated call does not duplicate the exercises'
);

select is(
  (select status::text from public.workouts where id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  'in_progress',
  'the workout is in progress'
);

select tests.act_as('33333333-0000-4000-8000-000000000002');
select throws_ok(
  format($$ select public.start_workout('aaaaaaaa-0000-4000-8000-000000000002', %L) $$,
    (select id from days where label = 'A')),
  'P0002',
  'Nie znaleziono dnia w aktywnym planie.',
  'another athlete cannot start a day of someone else''s plan'
);

select tests.act_as('11111111-0000-4000-8000-000000000000');
select throws_ok(
  format($$ select public.start_workout('aaaaaaaa-0000-4000-8000-000000000003', %L) $$,
    (select id from days where label = 'A')),
  '42501',
  'Tylko podopieczny może rozpocząć trening.',
  'a trainer cannot start a workout'
);

select * from finish();
rollback;
