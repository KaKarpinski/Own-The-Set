-- Progression rules (pgTAP): the trainer's default rule. Run: pnpm db:test.
begin;

create extension if not exists pgtap with schema extensions;

select plan(10);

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

insert into public.progression_rules (id, trainer_id, name, algorithm, params) values
  ('aaaaaaaa-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000000', 'A', 'conditions', '{}'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000000', 'B', 'conditions', '{}'),
  ('aaaaaaaa-0000-4000-8000-000000000003', '22222222-0000-4000-8000-000000000000', 'C', 'conditions', '{}');

create temporary table system_rule as
  select id from public.progression_rules where trainer_id is null and is_default;
grant select on system_rule to authenticated;

select tests.act_as('11111111-0000-4000-8000-000000000000');

select public.set_default_progression_rule('aaaaaaaa-0000-4000-8000-000000000001');
select results_eq(
  $$ select name from public.progression_rules
     where trainer_id = '11111111-0000-4000-8000-000000000000' and is_default $$,
  $$ values ('A') $$,
  'the trainer sets an own rule as default'
);

select public.set_default_progression_rule('aaaaaaaa-0000-4000-8000-000000000002');
select results_eq(
  $$ select name from public.progression_rules
     where trainer_id = '11111111-0000-4000-8000-000000000000' and is_default $$,
  $$ values ('B') $$,
  'switching the default leaves exactly one'
);

select public.set_default_progression_rule(null);
select is_empty(
  $$ select 1 from public.progression_rules
     where trainer_id = '11111111-0000-4000-8000-000000000000' and is_default $$,
  'NULL clears the default, so the system rule applies'
);

select ok(
  (select is_default from public.progression_rules where id = (select id from system_rule)),
  'the system rule stays the system default'
);

select throws_ok(
  $$ select public.set_default_progression_rule('aaaaaaaa-0000-4000-8000-000000000003') $$,
  'P0002',
  'Nie znaleziono reguły.',
  'another trainer''s rule cannot be the default'
);

select throws_ok(
  format($$ select public.set_default_progression_rule(%L) $$, (select id from system_rule)),
  'P0002',
  'Nie znaleziono reguły.',
  'the system rule cannot become the trainer''s own default'
);

select throws_ok(
  $$ insert into public.progression_rules (trainer_id, name, algorithm, params)
     values ('11111111-0000-4000-8000-000000000000', 'X', 'conditions', '[]') $$,
  '23514',
  null,
  'params must be a JSON object'
);

select lives_ok(
  $$ delete from public.progression_rules where id = (select id from system_rule) $$,
  'deleting the system rule is silently filtered by RLS'
);

select isnt_empty(
  $$ select 1 from public.progression_rules where id = (select id from system_rule) $$,
  'the system rule is still there'
);

select tests.act_as('33333333-0000-4000-8000-000000000001');
select throws_ok(
  $$ select public.set_default_progression_rule(null) $$,
  '42501',
  'Tylko trener może wybrać domyślną regułę.',
  'an athlete cannot set a default rule'
);

select * from finish();
rollback;
