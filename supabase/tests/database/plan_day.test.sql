-- Day editor save (pgTAP): public.save_plan_day. Run: pnpm db:test.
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

-- T1: trainer, T2: another trainer, P1: athlete of T1.
insert into auth.users (id, email) values
  ('11111111-0000-4000-8000-000000000000', 't1@test.local'),
  ('22222222-0000-4000-8000-000000000000', 't2@test.local'),
  ('33333333-0000-4000-8000-000000000001', 'p1@test.local');
update public.profiles set role = 'trainer'
  where id in ('11111111-0000-4000-8000-000000000000', '22222222-0000-4000-8000-000000000000');
update public.profiles set role = 'athlete' where id = '33333333-0000-4000-8000-000000000001';
insert into public.trainer_athletes (trainer_id, athlete_id, status, accepted_at) values
  ('11111111-0000-4000-8000-000000000000', '33333333-0000-4000-8000-000000000001', 'active', now());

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

select public.save_plan_day(
  (select id from days where label = 'A'),
  jsonb_build_array(
    jsonb_build_object('exercise_id', (select ids[1] from ex), 'sets', 4, 'rep_min', 8,
      'rep_max', 12, 'rir_min', 2, 'rest_s', 120, 'tempo', '3121', 'target_weight_kg', 70),
    jsonb_build_object('exercise_id', (select ids[2] from ex), 'sets', 3, 'rep_min', 10,
      'superset_group', 'A'),
    jsonb_build_object('exercise_id', (select ids[3] from ex), 'sets', 3, 'rep_min', 10,
      'superset_group', 'A')
  )
);
select results_eq(
  $$ select position::int, sets::int, superset_group from public.prescriptions
     where plan_day_id = (select id from days where label = 'A') order by position $$,
  $$ values (0, 4, null::text), (1, 3, 'A'), (2, 3, 'A') $$,
  'new items are inserted in order'
);

create temporary table first as
  select id from public.prescriptions
  where plan_day_id = (select id from days where label = 'A') and position = 0;

-- Keep the first (moved to the end, changed), drop the superset, add one new item.
select public.save_plan_day(
  (select id from days where label = 'A'),
  jsonb_build_array(
    jsonb_build_object('exercise_id', (select ids[4] from ex), 'sets', 2, 'duration_s', 30),
    jsonb_build_object('id', (select id from first), 'exercise_id', (select ids[1] from ex),
      'sets', 5, 'rep_min', 5, 'rep_max', 5, 'target_weight_kg', 72.5)
  )
);
select is(
  (select count(*)::int from public.prescriptions
   where plan_day_id = (select id from days where label = 'A')),
  2,
  'items missing from the list are deleted'
);
select results_eq(
  $$ select position::int, sets::int, target_weight_kg from public.prescriptions
     where id = (select id from first) $$,
  $$ values (1, 5, 72.5::numeric) $$,
  'an existing item is updated in place and keeps its id'
);
select is(
  (select duration_s from public.prescriptions
   where plan_day_id = (select id from days where label = 'A') and position = 0),
  30,
  'a timed item is inserted at its position'
);

select throws_ok(
  format(
    $$ select public.save_plan_day(%L, jsonb_build_array(jsonb_build_object('id', %L,
       'exercise_id', %L, 'sets', 3))) $$,
    (select id from days where label = 'B'), (select id from first), (select ids[1] from ex)
  ),
  '22023',
  'Ćwiczenie nie należy do tego dnia.',
  'an item of another day is refused'
);
select throws_ok(
  format(
    $$ select public.save_plan_day(%L, jsonb_build_array(jsonb_build_object(
       'exercise_id', %L, 'sets', 3, 'rep_min', 12, 'rep_max', 8))) $$,
    (select id from days where label = 'A'), (select ids[1] from ex)
  ),
  '23514',
  null,
  'table checks still apply (reps min above max)'
);
select is(
  (select count(*)::int from public.prescriptions
   where plan_day_id = (select id from days where label = 'A')),
  2,
  'a failed save changes nothing'
);

select tests.act_as('22222222-0000-4000-8000-000000000000');
select throws_ok(
  format($$ select public.save_plan_day(%L, '[]') $$, (select id from days where label = 'A')),
  '42501',
  'Nie możesz edytować tego dnia.',
  'another trainer cannot save the day'
);

select tests.act_as('33333333-0000-4000-8000-000000000001');
select throws_ok(
  format($$ select public.save_plan_day(%L, '[]') $$, (select id from days where label = 'A')),
  '42501',
  'Nie możesz edytować tego dnia.',
  'the athlete cannot save the day'
);

select * from finish();
rollback;
