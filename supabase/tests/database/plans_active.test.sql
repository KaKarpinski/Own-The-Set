-- One active plan per athlete (pgTAP). Run: pnpm db:test.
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

-- T1 and T2: trainers, P1: athlete of T1 (later also of T2, to simulate a trainer change).
insert into auth.users (id, email) values
  ('11111111-0000-4000-8000-000000000000', 't1@test.local'),
  ('22222222-0000-4000-8000-000000000000', 't2@test.local'),
  ('33333333-0000-4000-8000-000000000001', 'p1@test.local');
update public.profiles set role = 'trainer'
  where id in ('11111111-0000-4000-8000-000000000000', '22222222-0000-4000-8000-000000000000');
update public.profiles set role = 'athlete' where id = '33333333-0000-4000-8000-000000000001';
insert into public.trainer_athletes (trainer_id, athlete_id, status, accepted_at) values
  ('11111111-0000-4000-8000-000000000000', '33333333-0000-4000-8000-000000000001', 'active', now());

select tests.act_as('11111111-0000-4000-8000-000000000000');
create temporary table ids as select
  public.create_plan('33333333-0000-4000-8000-000000000001', 'Blok 1', 1, array['A']) as first,
  public.create_plan('33333333-0000-4000-8000-000000000001', 'Blok 2', 1, array['A']) as second;

update public.plans set status = 'active' where id = (select first from ids);
select is(
  (select count(*)::int from public.plans where status = 'active'),
  1,
  'activating a plan works'
);

update public.plans set status = 'active' where id = (select second from ids);
select is(
  (select status::text from public.plans where id = (select first from ids)),
  'archived',
  'activating the next plan archives the previous active one'
);
select is(
  (select status::text from public.plans where id = (select second from ids)),
  'active',
  'the newly activated plan is active'
);
select is(
  (select count(*)::int from public.plans where status = 'draft'),
  0,
  'drafts are not touched'
);

-- Another trainer cannot archive T1's plan, so activation is refused instead.
reset role;
insert into public.trainer_athletes (trainer_id, athlete_id, status, accepted_at) values
  ('22222222-0000-4000-8000-000000000000', '33333333-0000-4000-8000-000000000001', 'active', now());
select tests.act_as('22222222-0000-4000-8000-000000000000');
create temporary table other as select
  public.create_plan('33333333-0000-4000-8000-000000000001', 'Blok T2', 1, array['A']) as id;
select throws_ok(
  $$ update public.plans set status = 'active' where id = (select id from other) $$,
  '23505',
  null,
  'an active plan of another trainer blocks activation'
);

reset role;
select is(
  (select status::text from public.plans where id = (select second from ids)),
  'active',
  'the other trainer''s active plan stays active'
);

select * from finish();
rollback;
