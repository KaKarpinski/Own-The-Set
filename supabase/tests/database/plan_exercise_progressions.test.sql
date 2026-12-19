-- Progression rule per exercise in a plan (pgTAP): public.plan_exercise_progressions and
-- the p_progressions argument of public.save_plan_day. Run: pnpm db:test.
begin;

create extension if not exists pgtap with schema extensions;

select plan(12);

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

-- Rules: R1 of T1, R2 of T2, and the system rule from the seed.
insert into public.progression_rules (id, trainer_id, name, algorithm, params) values
  ('aaaaaaaa-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000000', 'R1',
   'conditions', '{}'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '22222222-0000-4000-8000-000000000000', 'R2',
   'conditions', '{}');
create temporary table refs as select
  (select id from public.progression_rules where trainer_id is null limit 1) as system_rule,
  (select array_agg(id order by name) from public.exercises where owner_trainer_id is null) as ex;
grant select on refs to authenticated;

select tests.act_as('11111111-0000-4000-8000-000000000000');
create temporary table ids as
  select public.create_plan('33333333-0000-4000-8000-000000000001', 'Blok', 1, array['A']) as plan_id;
create temporary table days as
  select d.id from public.plan_days d
  join public.plan_weeks w on w.id = d.plan_week_id
  where w.plan_id = (select plan_id from ids);

reset role;
-- Saves day A with one exercise and the given progressions.
create function tests.save(p_progressions jsonb) returns void language sql as $$
  select public.save_plan_day(
    (select id from days),
    jsonb_build_array(jsonb_build_object(
      'exercise_id', (select ex[1] from refs), 'sets', 3, 'rep_min', 8, 'rep_max', 12)),
    p_progressions
  );
$$;
grant execute on function tests.save(jsonb) to authenticated;
select tests.act_as('11111111-0000-4000-8000-000000000000');

select lives_ok(
  $$ select tests.save(jsonb_build_array(
       jsonb_build_object('exercise_id', (select ex[1] from refs),
         'rule_id', 'aaaaaaaa-0000-4000-8000-000000000001',
         'params', '{"increase": {"amount": 5, "unit": "kg"}}'::jsonb),
       jsonb_build_object('exercise_id', (select ex[2] from refs),
         'rule_id', (select system_rule from refs)))) $$,
  'the trainer saves the day with an own and a system rule'
);
select results_eq(
  $$ select rule_id, params from public.plan_exercise_progressions
     where exercise_id = (select ex[1] from refs) $$,
  $$ values ('aaaaaaaa-0000-4000-8000-000000000001'::uuid,
       '{"increase": {"amount": 5, "unit": "kg"}}'::jsonb) $$,
  'the rule and its overrides are stored for the exercise in the plan'
);

select tests.save(jsonb_build_array(
  jsonb_build_object('exercise_id', (select ex[1] from refs), 'rule_id', null,
    'params', '{"decrease": {"amount": 1, "unit": "step"}}'::jsonb)));
select results_eq(
  $$ select rule_id, params from public.plan_exercise_progressions
     where exercise_id = (select ex[1] from refs) $$,
  $$ values (null::uuid, '{"decrease": {"amount": 1, "unit": "step"}}'::jsonb) $$,
  'saving again replaces the setting (one row per plan and exercise)'
);

select tests.save(jsonb_build_array(
  jsonb_build_object('exercise_id', (select ex[2] from refs), 'rule_id', null, 'params', '{}'::jsonb)));
select is(
  (select count(*)::int from public.plan_exercise_progressions),
  1,
  'no rule and no overrides removes the setting'
);

select throws_ok(
  $$ select tests.save(jsonb_build_array(jsonb_build_object(
       'exercise_id', (select ex[1] from refs),
       'rule_id', 'aaaaaaaa-0000-4000-8000-000000000002'))) $$,
  '42501',
  'Nie możesz użyć tej reguły progresji.',
  'another trainer''s rule cannot be used'
);
select throws_ok(
  $$ select tests.save(jsonb_build_array(jsonb_build_object(
       'exercise_id', (select ex[1] from refs), 'params', '[]'::jsonb))) $$,
  '22023',
  'Nieprawidłowe ustawienia progresji.',
  'overrides must be an object'
);
select is(
  (select params from public.plan_exercise_progressions where exercise_id = (select ex[1] from refs)),
  '{"decrease": {"amount": 1, "unit": "step"}}'::jsonb,
  'a failed save changes nothing'
);

-- Another trainer: sees nothing and cannot write to the plan directly.
select tests.act_as('22222222-0000-4000-8000-000000000000');
select is(
  (select count(*)::int from public.plan_exercise_progressions),
  0,
  'another trainer does not see the plan''s progressions'
);
select throws_ok(
  $$ insert into public.plan_exercise_progressions (plan_id, exercise_id)
     values ((select plan_id from ids), (select ex[3] from refs)) $$,
  '42501',
  null,
  'another trainer cannot add a progression to the plan'
);

-- The athlete reads them once the plan is active (the workout needs them).
select tests.act_as('33333333-0000-4000-8000-000000000001');
select is(
  (select count(*)::int from public.plan_exercise_progressions),
  0,
  'the athlete does not see a draft plan''s progressions'
);
reset role;
update public.plans set status = 'active' where id = (select plan_id from ids);
select tests.act_as('33333333-0000-4000-8000-000000000001');
select is(
  (select count(*)::int from public.plan_exercise_progressions),
  1,
  'the athlete reads the progressions of an active plan'
);

-- Deleting a rule sends its exercises back to the default rule.
reset role;
update public.plan_exercise_progressions set rule_id = 'aaaaaaaa-0000-4000-8000-000000000001';
delete from public.progression_rules where id = 'aaaaaaaa-0000-4000-8000-000000000001';
select is(
  (select rule_id from public.plan_exercise_progressions),
  null,
  'a deleted rule leaves the exercise on the default rule'
);

select * from finish();
rollback;
