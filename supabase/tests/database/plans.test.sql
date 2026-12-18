-- Plan skeleton tests (pgTAP): public.create_plan. Run: pnpm db:test.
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

-- T1: trainer, T2: another trainer, P1: athlete of T1, P2: athlete of nobody
insert into auth.users (id, email) values
  ('11111111-0000-4000-8000-000000000000', 't1@test.local'),
  ('22222222-0000-4000-8000-000000000000', 't2@test.local'),
  ('33333333-0000-4000-8000-000000000001', 'p1@test.local'),
  ('33333333-0000-4000-8000-000000000002', 'p2@test.local');
update public.profiles set role = 'trainer'
  where id in ('11111111-0000-4000-8000-000000000000', '22222222-0000-4000-8000-000000000000');
update public.profiles set role = 'athlete'
  where id in ('33333333-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000002');
insert into public.trainer_athletes (trainer_id, athlete_id, status, accepted_at) values
  ('11111111-0000-4000-8000-000000000000', '33333333-0000-4000-8000-000000000001', 'active', now());

select tests.act_as('11111111-0000-4000-8000-000000000000');

create temporary table created as
  select public.create_plan(
    '33333333-0000-4000-8000-000000000001', '  Blok siłowy  ', 3, array['A', 'B'], '2027-01-04'
  ) as id;

select results_eq(
  $$ select name, status::text, starts_on, trainer_id from public.plans where id = (select id from created) $$,
  $$ values ('Blok siłowy', 'draft', '2027-01-04'::date, '11111111-0000-4000-8000-000000000000'::uuid) $$,
  'T1: creates a draft plan with a trimmed name'
);
select results_eq(
  $$ select w.week_no::int, d.label, d.position::int
     from public.plan_weeks w join public.plan_days d on d.plan_week_id = w.id
     where w.plan_id = (select id from created) order by 1, 3 $$,
  $$ values (1, 'A', 0), (1, 'B', 1), (2, 'A', 0), (2, 'B', 1), (3, 'A', 0), (3, 'B', 1) $$,
  'T1: the plan has 3 weeks with days A and B in order'
);
select throws_ok(
  $$ select public.create_plan('33333333-0000-4000-8000-000000000002', 'X', 1, array['A']) $$,
  '42501', null,
  'T1: cannot create a plan for someone who is not their athlete'
);
select throws_ok(
  $$ select public.create_plan('33333333-0000-4000-8000-000000000001', '  ', 1, array['A']) $$,
  '22023', 'Podaj nazwę planu.',
  'a blank name is rejected'
);
select throws_ok(
  $$ select public.create_plan('33333333-0000-4000-8000-000000000001', 'X', 0, array['A']) $$,
  '22023', 'Plan może mieć od 1 do 52 tygodni.',
  'zero weeks are rejected'
);
select throws_ok(
  $$ select public.create_plan('33333333-0000-4000-8000-000000000001', 'X', 1, array['A', ' A ']) $$,
  '22023', 'Nazwy dni muszą być różne.',
  'duplicate day labels are rejected'
);
select throws_ok(
  $$ select public.create_plan('33333333-0000-4000-8000-000000000001', 'X', 1, array[]::text[]) $$,
  '22023', 'Tydzień może mieć od 1 do 7 dni.',
  'a week without days is rejected'
);
reset role;

select tests.act_as('22222222-0000-4000-8000-000000000000');
select is_empty(
  $$ select 1 from public.plans $$,
  'T2: does not see T1''s plan'
);
reset role;

select tests.act_as('33333333-0000-4000-8000-000000000001');
select is_empty(
  $$ select 1 from public.plans $$,
  'P1: does not see a draft plan'
);
select throws_ok(
  $$ select public.create_plan('33333333-0000-4000-8000-000000000001', 'X', 1, array['A']) $$,
  '42501', null,
  'P1: an athlete cannot create plans'
);
reset role;

select * from finish();
rollback;
