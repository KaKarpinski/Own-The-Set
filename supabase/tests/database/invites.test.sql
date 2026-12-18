-- Trainer → athlete invite tests (pgTAP). Run: pnpm db:test.
begin;

create extension if not exists pgtap with schema extensions;

select plan(20);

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

-- T1: trainer, T2: another trainer, N: new account without a role, X: another new account, P: athlete
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-0000-4000-8000-000000000000', 't1@test.local', '{"full_name": "Trener Jeden"}'),
  ('22222222-0000-4000-8000-000000000000', 't2@test.local', '{}'),
  ('44444444-0000-4000-8000-000000000001', 'n@test.local', '{}'),
  ('44444444-0000-4000-8000-000000000002', 'x@test.local', '{}'),
  ('33333333-0000-4000-8000-000000000001', 'p@test.local', '{}');
update public.profiles set role = 'trainer'
  where id in ('11111111-0000-4000-8000-000000000000', '22222222-0000-4000-8000-000000000000');
update public.profiles set role = 'athlete' where id = '33333333-0000-4000-8000-000000000001';

-- Fixture created as postgres: an expired invite
insert into public.trainer_invites (trainer_id, token, expires_at) values
  ('11111111-0000-4000-8000-000000000000', 'wygaslo', now() - interval '1 day');

-- ---------------------------------------------------------------------------
-- Trainer creates an invite
-- ---------------------------------------------------------------------------

select tests.act_as('11111111-0000-4000-8000-000000000000');
select lives_ok(
  $$ insert into public.trainer_invites (trainer_id) values ('11111111-0000-4000-8000-000000000000') $$,
  'T1: creates an invite'
);
select is(
  (select count(*)::int from public.trainer_invites where accepted_at is null and expires_at > now()),
  1,
  'T1: sees own active invite'
);
select ok(
  (select length(token) = 32 from public.trainer_invites where expires_at > now()),
  'the database generates the token (32 hex chars)'
);
select throws_ok(
  $$ insert into public.trainer_invites (trainer_id, token)
     values ('11111111-0000-4000-8000-000000000000', 'moj-token') $$,
  '42501', null,
  'T1: cannot set the token'
);
select throws_ok(
  $$ insert into public.trainer_invites (trainer_id) values ('22222222-0000-4000-8000-000000000000') $$,
  '42501', null,
  'T1: cannot create invites for another trainer'
);
reset role;

-- token for the remaining tests
create temporary table invite as
  select token from public.trainer_invites
  where trainer_id = '11111111-0000-4000-8000-000000000000' and token <> 'wygaslo';
grant select on invite to anon, authenticated;

select tests.act_as('22222222-0000-4000-8000-000000000000');
select is_empty(
  $$ select 1 from public.trainer_invites $$,
  'T2: cannot see another trainer''s invites'
);
reset role;

select tests.act_as('33333333-0000-4000-8000-000000000001');
select throws_ok(
  $$ insert into public.trainer_invites (trainer_id) values ('33333333-0000-4000-8000-000000000001') $$,
  '42501', null,
  'athlete cannot create invites'
);
reset role;

-- ---------------------------------------------------------------------------
-- Invite preview (also signed out)
-- ---------------------------------------------------------------------------

set local role anon;
select results_eq(
  $$ select trainer_name, status from public.get_invite((select token from invite)) $$,
  $$ values ('Trener Jeden', 'valid') $$,
  'anon: sees trainer name and invite state'
);
select is(
  (select status from public.get_invite('wygaslo')), 'expired',
  'get_invite: expired invite'
);
select is_empty(
  $$ select * from public.get_invite('nie-ma-takiego') $$,
  'get_invite: unknown token returns nothing'
);
select throws_ok(
  $$ select public.accept_invite((select token from invite)) $$, '42501', null,
  'anon: cannot accept an invite'
);
reset role;

-- ---------------------------------------------------------------------------
-- Accepting an invite
-- ---------------------------------------------------------------------------

select tests.act_as('22222222-0000-4000-8000-000000000000');
select throws_ok(
  $$ select public.accept_invite((select token from invite)) $$, 'P0001', null,
  'a trainer cannot accept an invite as an athlete'
);
reset role;

select tests.act_as('11111111-0000-4000-8000-000000000000');
select throws_ok(
  $$ select public.accept_invite((select token from invite)) $$, 'P0001', null,
  'a trainer cannot accept own invite'
);
reset role;

select tests.act_as('44444444-0000-4000-8000-000000000001');
select throws_ok(
  $$ select public.accept_invite('wygaslo') $$, 'P0001', null,
  'an expired invite cannot be accepted'
);
select is(
  public.accept_invite((select token from invite)),
  '11111111-0000-4000-8000-000000000000'::uuid,
  'a new account accepts the invite'
);
select is(
  (select role from public.profiles where id = '44444444-0000-4000-8000-000000000001'),
  'athlete'::public.user_role,
  'after accepting, the account has the athlete role'
);
select lives_ok(
  $$ select public.accept_invite((select token from invite)) $$,
  'accepting again by the same user does not fail'
);
select ok(
  exists (select 1 from public.profiles where id = '11111111-0000-4000-8000-000000000000'),
  'the athlete sees their new trainer''s profile'
);
reset role;

select tests.act_as('44444444-0000-4000-8000-000000000002');
select throws_ok(
  $$ select public.accept_invite((select token from invite)) $$, 'P0001', null,
  'nobody else can accept a used invite'
);
reset role;

select tests.act_as('11111111-0000-4000-8000-000000000000');
select results_eq(
  $$ select athlete_id, status::text from public.trainer_athletes $$,
  $$ values ('44444444-0000-4000-8000-000000000001'::uuid, 'active') $$,
  'the trainer has an active relation with the new athlete'
);
reset role;

select * from finish();
rollback;
