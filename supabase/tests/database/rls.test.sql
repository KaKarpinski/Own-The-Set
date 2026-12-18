-- Testy RLS (pgTAP). Uruchamianie: pnpm db:test  (supabase test db).
-- Wszystko dzieje się w jednej transakcji wycofywanej na końcu.
begin;

create extension if not exists pgtap with schema extensions;

select plan(63);

-- ---------------------------------------------------------------------------
-- Pomocnicze: podszywanie się pod zalogowanego użytkownika
-- ---------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------
-- Dane testowe (jako postgres, z pominięciem RLS)
--   admin                      aaaa…
--   trener T1 ↔ podopieczny P1 (active), trener T1 ↔ P3 (pending)
--   trener T2 ↔ podopieczny P2 (active)
-- ---------------------------------------------------------------------------

--   N1, N2: świeże konta bez roli (N2 próbuje przemycić rolę w metadanych)
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-4000-8000-000000000000', 'admin@test.local', '{}'),
  ('11111111-0000-4000-8000-000000000000', 't1@test.local', '{}'),
  ('22222222-0000-4000-8000-000000000000', 't2@test.local', '{}'),
  ('33333333-0000-4000-8000-000000000001', 'p1@test.local', '{}'),
  ('33333333-0000-4000-8000-000000000002', 'p2@test.local', '{}'),
  ('33333333-0000-4000-8000-000000000003', 'p3@test.local', '{}'),
  ('44444444-0000-4000-8000-000000000001', 'nowy@test.local', '{"full_name": "Jan Nowy"}'),
  ('44444444-0000-4000-8000-000000000002', 'sneaky@test.local', '{"role": "admin"}');

update public.profiles set role = 'admin' where id = 'aaaaaaaa-0000-4000-8000-000000000000';
update public.profiles set role = 'trainer'
  where id in ('11111111-0000-4000-8000-000000000000', '22222222-0000-4000-8000-000000000000');
update public.profiles set role = 'athlete' where id::text like '33333333-%';

insert into public.trainer_athletes (trainer_id, athlete_id, status) values
  ('11111111-0000-4000-8000-000000000000', '33333333-0000-4000-8000-000000000001', 'active'),
  ('11111111-0000-4000-8000-000000000000', '33333333-0000-4000-8000-000000000003', 'pending'),
  ('22222222-0000-4000-8000-000000000000', '33333333-0000-4000-8000-000000000002', 'active');

insert into public.exercises (id, owner_trainer_id, name) values
  ('eeeeeeee-0000-4000-8000-000000000000', null, 'Testowe bazowe'),
  ('eeeeeeee-1111-4000-8000-000000000000', '11111111-0000-4000-8000-000000000000', 'Własne T1'),
  ('eeeeeeee-2222-4000-8000-000000000000', '22222222-0000-4000-8000-000000000000', 'Własne T2');

insert into public.trainer_exercise_overrides (trainer_id, exercise_id, default_cues) values
  ('22222222-0000-4000-8000-000000000000', 'eeeeeeee-0000-4000-8000-000000000000', 'uwagi T2');

-- Plany: PL1 (T1→P1, active), PL1D (T1→P1, draft), PL2 (T2→P2, active)
insert into public.plans (id, trainer_id, athlete_id, name, status) values
  ('d1000000-0000-4000-8000-000000000000', '11111111-0000-4000-8000-000000000000',
    '33333333-0000-4000-8000-000000000001', 'PL1', 'active'),
  ('d1d00000-0000-4000-8000-000000000000', '11111111-0000-4000-8000-000000000000',
    '33333333-0000-4000-8000-000000000001', 'PL1 szkic', 'draft'),
  ('d2000000-0000-4000-8000-000000000000', '22222222-0000-4000-8000-000000000000',
    '33333333-0000-4000-8000-000000000002', 'PL2', 'active');

insert into public.plan_weeks (id, plan_id, week_no) values
  ('d1000000-0000-4000-8000-0000000000a1', 'd1000000-0000-4000-8000-000000000000', 1),
  ('d1d00000-0000-4000-8000-0000000000a1', 'd1d00000-0000-4000-8000-000000000000', 1),
  ('d2000000-0000-4000-8000-0000000000a1', 'd2000000-0000-4000-8000-000000000000', 1);

insert into public.plan_days (id, plan_week_id, label) values
  ('d1000000-0000-4000-8000-0000000000b1', 'd1000000-0000-4000-8000-0000000000a1', 'A'),
  ('d1d00000-0000-4000-8000-0000000000b1', 'd1d00000-0000-4000-8000-0000000000a1', 'A'),
  ('d2000000-0000-4000-8000-0000000000b1', 'd2000000-0000-4000-8000-0000000000a1', 'A');

insert into public.prescriptions (id, plan_day_id, exercise_id, sets, rep_min, rep_max) values
  ('d1000000-0000-4000-8000-0000000000c1', 'd1000000-0000-4000-8000-0000000000b1',
    'eeeeeeee-1111-4000-8000-000000000000', 3, 8, 12),
  ('d1d00000-0000-4000-8000-0000000000c1', 'd1d00000-0000-4000-8000-0000000000b1',
    'eeeeeeee-0000-4000-8000-000000000000', 3, 8, 12),
  ('d2000000-0000-4000-8000-0000000000c1', 'd2000000-0000-4000-8000-0000000000b1',
    'eeeeeeee-2222-4000-8000-000000000000', 3, 8, 12);

-- Treningi: W1 (P1), W2 (P2), W3 (P3, którego T1 tylko zaprosił)
insert into public.workouts (id, athlete_id, plan_day_id) values
  ('f1000000-0000-4000-8000-000000000000', '33333333-0000-4000-8000-000000000001',
    'd1000000-0000-4000-8000-0000000000b1'),
  ('f2000000-0000-4000-8000-000000000000', '33333333-0000-4000-8000-000000000002',
    'd2000000-0000-4000-8000-0000000000b1'),
  ('f3000000-0000-4000-8000-000000000000', '33333333-0000-4000-8000-000000000003', null);

insert into public.workout_exercises (id, workout_id, prescription_id, exercise_id) values
  ('f1000000-0000-4000-8000-0000000000e1', 'f1000000-0000-4000-8000-000000000000',
    'd1000000-0000-4000-8000-0000000000c1', 'eeeeeeee-1111-4000-8000-000000000000'),
  ('f2000000-0000-4000-8000-0000000000e1', 'f2000000-0000-4000-8000-000000000000',
    'd2000000-0000-4000-8000-0000000000c1', 'eeeeeeee-2222-4000-8000-000000000000'),
  ('f3000000-0000-4000-8000-0000000000e1', 'f3000000-0000-4000-8000-000000000000',
    null, 'eeeeeeee-0000-4000-8000-000000000000');

insert into public.set_logs (id, workout_exercise_id, set_no, weight_kg, reps, rir_actual, note) values
  ('f1000000-0000-4000-8000-0000000000f1', 'f1000000-0000-4000-8000-0000000000e1', 1, 70, 8, 2,
    'ból w prawym ramieniu'),
  ('f2000000-0000-4000-8000-0000000000f1', 'f2000000-0000-4000-8000-0000000000e1', 1, 50, 10, 1, null),
  ('f3000000-0000-4000-8000-0000000000f1', 'f3000000-0000-4000-8000-0000000000e1', 1, 40, 10, 1, null);

-- ---------------------------------------------------------------------------
-- Rejestracja
-- ---------------------------------------------------------------------------

select is(
  (select role from public.profiles where id = '44444444-0000-4000-8000-000000000001'),
  null,
  'rejestracja: nowe konto nie ma roli'
);
select is(
  (select display_name from public.profiles where id = '44444444-0000-4000-8000-000000000001'),
  'Jan Nowy',
  'rejestracja: nazwa z full_name (Google)'
);
select is(
  (select role from public.profiles where id = '44444444-0000-4000-8000-000000000002'),
  null,
  'rejestracja: rola z metadanych jest ignorowana'
);

-- ---------------------------------------------------------------------------
-- Wybór roli przy pierwszym logowaniu i konto bez roli
-- ---------------------------------------------------------------------------

set local role anon;
select throws_ok(
  $$ select public.choose_role('trainer') $$, '42501', null,
  'anon: nie może wybrać roli'
);
reset role;

select tests.act_as('44444444-0000-4000-8000-000000000002');
select throws_ok(
  $$ insert into public.workouts (athlete_id) values ('44444444-0000-4000-8000-000000000002') $$,
  '42501', null,
  'bez roli: nie może zapisać treningu'
);
select throws_ok(
  $$ insert into public.exercises (owner_trainer_id, name)
     values ('44444444-0000-4000-8000-000000000002', 'x') $$,
  '42501', null,
  'bez roli: nie może dodać ćwiczenia'
);
select throws_ok(
  $$ select public.choose_role('admin') $$, '22023', null,
  'wybór roli: nie można wybrać admina'
);
select is(
  public.choose_role('athlete'), 'athlete'::public.user_role,
  'wybór roli: podopieczny'
);
select throws_ok(
  $$ select public.choose_role('trainer') $$, 'P0001', null,
  'wybór roli: drugi raz się nie da'
);
select lives_ok(
  $$ insert into public.workouts (athlete_id) values ('44444444-0000-4000-8000-000000000002') $$,
  'po wyborze roli podopieczny zapisuje trening'
);
reset role;

select tests.act_as('44444444-0000-4000-8000-000000000001');
select is(
  public.choose_role('trainer'), 'trainer'::public.user_role,
  'wybór roli: trener'
);
select lives_ok(
  $$ insert into public.exercises (owner_trainer_id, name)
     values ('44444444-0000-4000-8000-000000000001', 'Ćwiczenie nowego trenera') $$,
  'po wyborze roli trener dodaje własne ćwiczenie'
);
select throws_ok(
  $$ insert into public.workouts (athlete_id) values ('44444444-0000-4000-8000-000000000001') $$,
  '42501', null,
  'trener nie zapisuje treningów jako podopieczny'
);
select is_empty(
  $$ select 1 from public.workouts $$,
  'nowy trener bez podopiecznych nie widzi żadnych treningów'
);
reset role;

-- ---------------------------------------------------------------------------
-- Anonim
-- ---------------------------------------------------------------------------

set local role anon;
select throws_ok(
  $$ select * from public.exercises $$, '42501', null,
  'anon: brak dostępu do ćwiczeń'
);
select throws_ok(
  $$ select * from public.set_logs $$, '42501', null,
  'anon: brak dostępu do serii'
);
reset role;

-- ---------------------------------------------------------------------------
-- Podopieczny P1
-- ---------------------------------------------------------------------------

select tests.act_as('33333333-0000-4000-8000-000000000001');

select ok(
  exists (select 1 from public.exercises where id = 'eeeeeeee-0000-4000-8000-000000000000'),
  'P1: widzi ćwiczenie bazowe'
);
select ok(
  exists (select 1 from public.exercises where id = 'eeeeeeee-1111-4000-8000-000000000000'),
  'P1: widzi ćwiczenie własne swojego trenera'
);
select is_empty(
  $$ select 1 from public.exercises where id = 'eeeeeeee-2222-4000-8000-000000000000' $$,
  'P1: nie widzi ćwiczeń innego trenera'
);
select throws_ok(
  $$ insert into public.exercises (owner_trainer_id, name) values (null, 'Hack bazowy') $$,
  '42501', null,
  'P1: nie może dodać ćwiczenia bazowego'
);
select throws_ok(
  $$ insert into public.exercises (owner_trainer_id, name)
     values ('33333333-0000-4000-8000-000000000001', 'Moje') $$,
  '42501', null,
  'P1: nie może dodać własnego ćwiczenia'
);
select results_eq(
  $$ select id from public.plans $$,
  $$ values ('d1000000-0000-4000-8000-000000000000'::uuid) $$,
  'P1: widzi tylko swój aktywny plan (bez szkicu i cudzych)'
);
select results_eq(
  $$ select id from public.prescriptions $$,
  $$ values ('d1000000-0000-4000-8000-0000000000c1'::uuid) $$,
  'P1: widzi tylko wytyczne ze swojego planu'
);
select is_empty(
  $$ update public.prescriptions set sets = 10 returning id $$,
  'P1: nie może edytować planu'
);
select throws_ok(
  $$ insert into public.plans (trainer_id, athlete_id, name)
     values ('11111111-0000-4000-8000-000000000000', '33333333-0000-4000-8000-000000000001', 'x') $$,
  '42501', null,
  'P1: nie może tworzyć planów'
);
select results_eq(
  $$ select id from public.workouts $$,
  $$ values ('f1000000-0000-4000-8000-000000000000'::uuid) $$,
  'P1: widzi tylko swoje treningi'
);
select results_eq(
  $$ select id from public.set_logs $$,
  $$ values ('f1000000-0000-4000-8000-0000000000f1'::uuid) $$,
  'P1: widzi tylko swoje serie'
);
select lives_ok(
  $$ insert into public.workouts (id, athlete_id, plan_day_id)
     values ('f1000000-0000-4000-8000-000000000099', '33333333-0000-4000-8000-000000000001',
             'd1000000-0000-4000-8000-0000000000b1') $$,
  'P1: zaczyna trening z dnia swojego planu'
);
select throws_ok(
  $$ insert into public.workouts (athlete_id) values ('33333333-0000-4000-8000-000000000002') $$,
  '42501', null,
  'P1: nie może założyć treningu za innego podopiecznego'
);
select throws_ok(
  $$ insert into public.workouts (athlete_id, plan_day_id)
     values ('33333333-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-0000000000b1') $$,
  '42501', null,
  'P1: nie może podpiąć treningu pod cudzy plan'
);
select throws_ok(
  $$ insert into public.workouts (athlete_id, plan_day_id)
     values ('33333333-0000-4000-8000-000000000001', 'd1d00000-0000-4000-8000-0000000000b1') $$,
  '42501', null,
  'P1: nie może podpiąć treningu pod szkic planu'
);
select lives_ok(
  $$ insert into public.workout_exercises (id, workout_id, exercise_id, status)
     values ('f1000000-0000-4000-8000-0000000000e9', 'f1000000-0000-4000-8000-000000000099',
             'eeeeeeee-0000-4000-8000-000000000000', 'substituted') $$,
  'P1: zamienia ćwiczenie na bazowe'
);
select throws_ok(
  $$ insert into public.workout_exercises (workout_id, exercise_id)
     values ('f1000000-0000-4000-8000-000000000099', 'eeeeeeee-2222-4000-8000-000000000000') $$,
  '42501', null,
  'P1: nie może użyć ćwiczenia innego trenera'
);
select lives_ok(
  $$ insert into public.set_logs (workout_exercise_id, set_no, weight_kg, reps, rir_actual)
     values ('f1000000-0000-4000-8000-0000000000e9', 1, 60, 10, 2) $$,
  'P1: zapisuje serię w swoim treningu'
);
select throws_ok(
  $$ insert into public.set_logs (workout_exercise_id, set_no, weight_kg, reps)
     values ('f2000000-0000-4000-8000-0000000000e1', 2, 60, 10) $$,
  '42501', null,
  'P1: nie może dopisać serii do cudzego treningu'
);
select is_empty(
  $$ update public.set_logs set reps = 99 where id = 'f2000000-0000-4000-8000-0000000000f1' returning id $$,
  'P1: nie może zmienić cudzej serii'
);
select throws_ok(
  $$ update public.profiles set role = 'admin' where id = '33333333-0000-4000-8000-000000000001' $$,
  '42501', null,
  'P1: nie może zmienić sobie roli'
);
select lives_ok(
  $$ update public.profiles set display_name = 'Kamil'
     where id = '33333333-0000-4000-8000-000000000001' $$,
  'P1: może zmienić swoją nazwę'
);
select results_eq(
  $$ select id from public.profiles order by id $$,
  $$ values ('11111111-0000-4000-8000-000000000000'::uuid),
            ('33333333-0000-4000-8000-000000000001'::uuid) $$,
  'P1: widzi tylko swój profil i profil trenera'
);
select is_empty(
  $$ select 1 from public.trainer_exercise_overrides $$,
  'P1: nie widzi uwag innego trenera'
);

reset role;

-- ---------------------------------------------------------------------------
-- Trener T1
-- ---------------------------------------------------------------------------

select tests.act_as('11111111-0000-4000-8000-000000000000');

select results_eq(
  $$ select id from public.workouts order by id $$,
  $$ values ('f1000000-0000-4000-8000-000000000000'::uuid),
            ('f1000000-0000-4000-8000-000000000099'::uuid) $$,
  'T1: widzi treningi aktywnego podopiecznego, nie zaproszonego ani cudzego'
);
select is(
  (select note from public.set_logs where id = 'f1000000-0000-4000-8000-0000000000f1'),
  'ból w prawym ramieniu',
  'T1: widzi serie i notatki swojego podopiecznego'
);
select is_empty(
  $$ select 1 from public.set_logs where id in ('f2000000-0000-4000-8000-0000000000f1',
                                                'f3000000-0000-4000-8000-0000000000f1') $$,
  'T1: nie widzi serii cudzego ani niepotwierdzonego podopiecznego'
);
select is_empty(
  $$ update public.set_logs set reps = 1 returning id $$,
  'T1: nie może edytować serii podopiecznego (tylko odczyt)'
);
select throws_ok(
  $$ insert into public.workouts (athlete_id) values ('33333333-0000-4000-8000-000000000001') $$,
  '42501', null,
  'T1: nie może zakładać treningów za podopiecznego'
);
select is_empty(
  $$ update public.exercises set name = 'zmienione'
     where id = 'eeeeeeee-0000-4000-8000-000000000000' returning id $$,
  'T1: nie może edytować biblioteki bazowej'
);
select is_empty(
  $$ delete from public.exercises where id = 'eeeeeeee-0000-4000-8000-000000000000' returning id $$,
  'T1: nie może usuwać z biblioteki bazowej'
);
select throws_ok(
  $$ insert into public.exercises (owner_trainer_id, name) values (null, 'Nowe bazowe') $$,
  '42501', null,
  'T1: nie może dodawać do biblioteki bazowej'
);
select is_empty(
  $$ update public.exercises set name = 'zmienione'
     where id = 'eeeeeeee-2222-4000-8000-000000000000' returning id $$,
  'T1: nie może edytować ćwiczeń innego trenera'
);
select lives_ok(
  $$ insert into public.exercises (owner_trainer_id, name, load_type)
     values ('11111111-0000-4000-8000-000000000000', 'Moje nowe', 'bodyweight') $$,
  'T1: dodaje własne ćwiczenie'
);
select throws_ok(
  $$ insert into public.exercises (owner_trainer_id, name)
     values ('22222222-0000-4000-8000-000000000000', 'Podrzucone') $$,
  '42501', null,
  'T1: nie może dodać ćwiczenia w imieniu innego trenera'
);
select lives_ok(
  $$ insert into public.plans (id, trainer_id, athlete_id, name)
     values ('d1e00000-0000-4000-8000-000000000000', '11111111-0000-4000-8000-000000000000',
             '33333333-0000-4000-8000-000000000001', 'Nowy plan') $$,
  'T1: tworzy plan dla swojego podopiecznego'
);
select throws_ok(
  $$ insert into public.plans (trainer_id, athlete_id, name)
     values ('11111111-0000-4000-8000-000000000000', '33333333-0000-4000-8000-000000000002', 'x') $$,
  '42501', null,
  'T1: nie może tworzyć planu dla cudzego podopiecznego'
);
select throws_ok(
  $$ insert into public.plans (trainer_id, athlete_id, name)
     values ('11111111-0000-4000-8000-000000000000', '33333333-0000-4000-8000-000000000003', 'x') $$,
  '42501', null,
  'T1: nie może tworzyć planu dla niepotwierdzonego podopiecznego'
);
select throws_ok(
  $$ insert into public.prescriptions (plan_day_id, exercise_id, sets)
     values ('d1000000-0000-4000-8000-0000000000b1', 'eeeeeeee-2222-4000-8000-000000000000', 3) $$,
  '42501', null,
  'T1: nie może użyć w planie ćwiczenia innego trenera'
);
select lives_ok(
  $$ insert into public.prescriptions (plan_day_id, exercise_id, sets, rep_min, rep_max)
     values ('d1000000-0000-4000-8000-0000000000b1', 'eeeeeeee-0000-4000-8000-000000000000', 4, 6, 8) $$,
  'T1: dodaje ćwiczenie bazowe do planu'
);
select is_empty(
  $$ select 1 from public.plans where id = 'd2000000-0000-4000-8000-000000000000' $$,
  'T1: nie widzi planów innego trenera'
);
select lives_ok(
  $$ insert into public.trainer_exercise_overrides (trainer_id, exercise_id, default_cues)
     values ('11111111-0000-4000-8000-000000000000', 'eeeeeeee-0000-4000-8000-000000000000', 'łokcie 45°') $$,
  'T1: dopisuje uwagi do ćwiczenia bazowego'
);
select throws_ok(
  $$ insert into public.equipment (name, weight_step_kg) values ('Nowy sprzęt', 1) $$,
  '42501', null,
  'T1: nie może dodawać sprzętu'
);

reset role;

-- ---------------------------------------------------------------------------
-- Admin
-- ---------------------------------------------------------------------------

select tests.act_as('aaaaaaaa-0000-4000-8000-000000000000');

select isnt_empty(
  $$ update public.exercises set default_cues = 'plecy proste'
     where id = 'eeeeeeee-0000-4000-8000-000000000000' returning id $$,
  'admin: edytuje bibliotekę bazową'
);
select lives_ok(
  $$ insert into public.exercises (owner_trainer_id, name) values (null, 'Nowe bazowe admina') $$,
  'admin: dodaje ćwiczenie bazowe'
);
select is_empty(
  $$ update public.exercises set name = 'zmienione'
     where id = 'eeeeeeee-1111-4000-8000-000000000000' returning id $$,
  'admin: nie edytuje ćwiczeń własnych trenera'
);
select is_empty(
  $$ select 1 from public.set_logs $$,
  'admin: nie widzi treningów (dane o zdrowiu tylko dla podopiecznego i trenera)'
);

reset role;

select * from finish();
rollback;
