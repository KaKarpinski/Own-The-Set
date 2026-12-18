-- Week duplication (pgTAP): public.duplicate_plan_week. Run: pnpm db:test.
begin;

create extension if not exists pgtap with schema extensions;

select plan(6);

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
  select public.create_plan('33333333-0000-4000-8000-000000000001', 'Blok', 2, array['A', 'B']) as plan_id;
create temporary table week1 as
  select w.id from public.plan_weeks w where w.plan_id = (select plan_id from ids) and w.week_no = 1;

select public.save_plan_day(
  (select d.id from public.plan_days d where d.plan_week_id = (select id from week1) and d.label = 'A'),
  jsonb_build_array(
    jsonb_build_object('exercise_id', (select ids[1] from ex), 'sets', 4, 'rep_min', 8,
      'rep_max', 12, 'tempo', '3121', 'target_weight_kg', 70, 'notes', 'Uwaga'),
    jsonb_build_object('exercise_id', (select ids[2] from ex), 'sets', 3, 'rep_min', 10,
      'superset_group', 'A'),
    jsonb_build_object('exercise_id', (select ids[3] from ex), 'sets', 3, 'rep_min', 10,
      'superset_group', 'A')
  )
);

select is(public.duplicate_plan_week((select id from week1)), 3, 'the copy becomes the last week');

create temporary table week3 as
  select w.id from public.plan_weeks w where w.plan_id = (select plan_id from ids) and w.week_no = 3;

select results_eq(
  $$ select label, position::int from public.plan_days
     where plan_week_id = (select id from week3) order by position $$,
  $$ values ('A', 0), ('B', 1) $$,
  'days are copied with labels and order'
);

select results_eq(
  $$ select p.exercise_id, p.position::int, p.superset_group, p.sets::int, p.rep_min::int,
       p.tempo, p.target_weight_kg, p.notes
     from public.prescriptions p join public.plan_days d on d.id = p.plan_day_id
     where d.plan_week_id = (select id from week3) order by p.position $$,
  $$ select p.exercise_id, p.position::int, p.superset_group, p.sets::int, p.rep_min::int,
       p.tempo, p.target_weight_kg, p.notes
     from public.prescriptions p join public.plan_days d on d.id = p.plan_day_id
     where d.plan_week_id = (select id from week1) order by p.position $$,
  'prescriptions and supersets are copied'
);

select isnt(
  (select count(*)::int from public.prescriptions p join public.plan_days d on d.id = p.plan_day_id
   where d.plan_week_id = (select id from week1)),
  0,
  'the source week keeps its prescriptions'
);

select tests.act_as('22222222-0000-4000-8000-000000000000');
select throws_ok(
  format($$ select public.duplicate_plan_week(%L) $$, (select id from week1)),
  '42501',
  'Nie możesz edytować tego planu.',
  'another trainer cannot copy the week'
);

select tests.act_as('33333333-0000-4000-8000-000000000001');
select throws_ok(
  format($$ select public.duplicate_plan_week(%L) $$, (select id from week1)),
  '42501',
  'Nie możesz edytować tego planu.',
  'the athlete cannot copy the week'
);

select * from finish();
rollback;
