-- Own The Set: schemat MVP (model danych v2, docs/plan-mvp.md sekcja 3) z politykami RLS.
--
-- Role (sekcja 2 pkt 7):
--   admin       – zarządza biblioteką bazową ćwiczeń (exercises.owner_trainer_id IS NULL).
--   trainer     – czyta bibliotekę bazową, zarządza własnymi ćwiczeniami, nadpisaniami i planami
--                 swoich podopiecznych, czyta ich treningi, serie i notatki.
--   athlete     – czyta swoje plany (poza szkicami) i ćwiczenia, zapisuje swoje treningi i serie.
--   (brak roli) – świeże konto przed wyborem roli: nie może niczego zapisać.
--
-- Funkcje pomocnicze RLS żyją w schemacie `private`, którego API (PostgREST) nie wystawia.
-- Są SECURITY DEFINER, żeby polityki nie wywoływały się rekurencyjnie i żeby łańcuch
-- seria → ćwiczenie w treningu → trening → podopieczny był liczony jednym zapytaniem.

-- ---------------------------------------------------------------------------
-- Typy
-- ---------------------------------------------------------------------------

create type public.user_role as enum ('admin', 'trainer', 'athlete');
create type public.trainer_athlete_status as enum ('pending', 'active', 'ended');
create type public.load_type as enum (
  'weight_total',     -- kg łącznie (sztanga, maszyna)
  'weight_per_hand',  -- kg na jedną hantlę / rękę
  'bodyweight',       -- tylko masa ciała, podpowiadamy powtórzenia
  'bodyweight_plus',  -- masa ciała + obciążenie dodatkowe (podciąganie +10 kg)
  'time'              -- czas (plank), podpowiadamy sekundy
);
create type public.plan_status as enum ('draft', 'active', 'archived');
create type public.workout_status as enum ('in_progress', 'finished', 'abandoned');
create type public.workout_exercise_status as enum ('done', 'skipped', 'substituted');
create type public.set_kind as enum ('warmup', 'working');

-- ---------------------------------------------------------------------------
-- Schemat prywatny i trigger updated_at
-- ---------------------------------------------------------------------------

create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tabele: wspólne
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role, -- NULL = jeszcze nie wybrał (ekran wyboru przy pierwszym logowaniu)
  display_name text not null default '' check (char_length(display_name) <= 80),
  body_weight_kg numeric(5, 2) check (body_weight_kg > 0 and body_weight_kg < 400),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.profiles is 'Profil użytkownika (1:1 z auth.users).';
comment on column public.profiles.role is 'NULL do pierwszego wyboru (public.choose_role). Admin tylko ręcznie w bazie.';

create table public.trainer_athletes (
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  athlete_id uuid not null references public.profiles (id) on delete cascade,
  status public.trainer_athlete_status not null default 'pending',
  invited_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (trainer_id, athlete_id),
  check (trainer_id <> athlete_id)
);
comment on table public.trainer_athletes is 'Relacja trener–podopieczny. Uprawnienia daje tylko status active. Zaproszenia: krok 3.';
create index trainer_athletes_athlete_id_idx on public.trainer_athletes (athlete_id);

create table public.equipment (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  weight_step_kg numeric(5, 2) not null check (weight_step_kg > 0),
  min_kg numeric(6, 2) not null default 0 check (min_kg >= 0),
  max_kg numeric(6, 2) check (max_kg is null or max_kg >= min_kg)
);
comment on table public.equipment is 'Sprzęt i skok ciężaru, do którego zaokrąglamy podpowiedzi.';

-- ---------------------------------------------------------------------------
-- Tabele: biblioteka ćwiczeń (trener / admin)
-- ---------------------------------------------------------------------------

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  owner_trainer_id uuid references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  aliases text[] not null default '{}',
  equipment_id uuid references public.equipment (id) on delete set null,
  load_type public.load_type not null default 'weight_total',
  is_unilateral boolean not null default false,
  muscle_groups text[] not null default '{}',
  default_cues text,
  video_url text check (video_url is null or video_url ~ '^https?://'),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.exercises.owner_trainer_id is 'NULL = biblioteka bazowa (edytuje tylko admin).';
-- Nazwa unikalna w obrębie właściciela (biblioteka bazowa to jeden "właściciel" NULL).
create unique index exercises_owner_name_key
  on public.exercises (owner_trainer_id, lower(name)) nulls not distinct;
create index exercises_equipment_id_idx on public.exercises (equipment_id);

create table public.trainer_exercise_overrides (
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  default_cues text,
  video_url text check (video_url is null or video_url ~ '^https?://'),
  updated_at timestamptz not null default now(),
  primary key (trainer_id, exercise_id)
);
comment on table public.trainer_exercise_overrides is 'Uwagi trenera do ćwiczenia z biblioteki bazowej; zastępują exercises.default_cues.';
create index trainer_exercise_overrides_exercise_id_idx on public.trainer_exercise_overrides (exercise_id);

-- ---------------------------------------------------------------------------
-- Tabele: plany (trener)
-- ---------------------------------------------------------------------------

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  athlete_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  starts_on date,
  status public.plan_status not null default 'draft',
  source_file text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.plans.status is 'draft jest widoczny tylko dla trenera.';
create index plans_trainer_id_idx on public.plans (trainer_id);
create index plans_athlete_id_idx on public.plans (athlete_id);

create table public.plan_weeks (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans (id) on delete cascade,
  week_no smallint not null check (week_no between 1 and 52),
  unique (plan_id, week_no)
);

create table public.plan_days (
  id uuid primary key default gen_random_uuid(),
  plan_week_id uuid not null references public.plan_weeks (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 20),
  position smallint not null default 0,
  unique (plan_week_id, label)
);
comment on column public.plan_days.position is 'Kolejność dnia w tygodniu ("order" w planie).';

create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  plan_day_id uuid not null references public.plan_days (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  position smallint not null default 0,
  superset_group text check (superset_group is null or char_length(superset_group) between 1 and 10),
  sets smallint not null check (sets between 1 and 20),
  rep_min smallint check (rep_min between 0 and 200),
  rep_max smallint check (rep_max between 0 and 200),
  duration_s integer check (duration_s between 1 and 3600),
  rir_min smallint check (rir_min between 0 and 10),
  rir_max smallint check (rir_max between 0 and 10),
  rest_s integer check (rest_s between 0 and 1800),
  tempo text check (tempo is null or char_length(tempo) <= 20),
  target_weight_kg numeric(6, 2) check (target_weight_kg >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (rep_min is null or rep_max is null or rep_min <= rep_max),
  check (rir_min is null or rir_max is null or rir_min <= rir_max)
);
comment on column public.prescriptions.position is 'Kolejność ćwiczenia w dniu ("order" w planie).';
comment on column public.prescriptions.notes is 'Uwagi do tego planu; wyświetlane razem z default_cues.';
create index prescriptions_plan_day_id_idx on public.prescriptions (plan_day_id);
create index prescriptions_exercise_id_idx on public.prescriptions (exercise_id);

create table public.progression_rules (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid references public.profiles (id) on delete cascade,
  name text not null,
  algorithm text not null,
  params jsonb not null default '{}',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.progression_rules.trainer_id is 'NULL = reguła systemowa (z seeda).';
comment on column public.progression_rules.algorithm is 'Identyfikator implementacji w lib/progression/, np. e1rm-autoreg.';
create unique index progression_rules_one_default_key
  on public.progression_rules (trainer_id) nulls not distinct where is_default;

-- ---------------------------------------------------------------------------
-- Tabele: przebieg treningu (podopieczny). Id generuje klient (offline, idempotencja).
-- ---------------------------------------------------------------------------

create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles (id) on delete cascade,
  plan_day_id uuid references public.plan_days (id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status public.workout_status not null default 'in_progress',
  notes text,
  client_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (finished_at is null or finished_at >= started_at)
);
create index workouts_athlete_id_started_at_idx on public.workouts (athlete_id, started_at desc);
create index workouts_plan_day_id_idx on public.workouts (plan_day_id);

create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts (id) on delete cascade,
  prescription_id uuid references public.prescriptions (id) on delete set null,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  position smallint not null default 0,
  status public.workout_exercise_status not null default 'done',
  prescription_snapshot jsonb not null default '{}',
  note text,
  client_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.workout_exercises.exercise_id is 'Faktycznie wykonane ćwiczenie (przy zamianie różne od prescriptions.exercise_id).';
comment on column public.workout_exercises.prescription_snapshot is 'Wytyczne z chwili treningu; chronią historię przed edycją planu.';
create index workout_exercises_workout_id_idx on public.workout_exercises (workout_id);
create index workout_exercises_prescription_id_idx on public.workout_exercises (prescription_id);
create index workout_exercises_exercise_id_idx on public.workout_exercises (exercise_id);

create table public.set_logs (
  id uuid primary key default gen_random_uuid(),
  workout_exercise_id uuid not null references public.workout_exercises (id) on delete cascade,
  set_no smallint not null check (set_no between 1 and 50),
  kind public.set_kind not null default 'working',
  weight_kg numeric(6, 2) check (weight_kg >= 0),
  reps smallint check (reps between 0 and 500),
  duration_s integer check (duration_s between 0 and 7200),
  rir_actual smallint check (rir_actual between 0 and 10),
  suggested_weight numeric(6, 2) check (suggested_weight >= 0),
  suggested_reps smallint check (suggested_reps between 0 and 500),
  followed_suggestion boolean,
  rule_id uuid references public.progression_rules (id) on delete set null,
  note text,
  logged_at timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.set_logs.kind is 'warmup nie wchodzi do reguł progresji ani statystyk.';
create index set_logs_workout_exercise_id_idx on public.set_logs (workout_exercise_id);
create index set_logs_rule_id_idx on public.set_logs (rule_id);

-- updated_at
create trigger set_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.exercises
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.trainer_exercise_overrides
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.plans
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.prescriptions
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.progression_rules
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.workouts
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.workout_exercises
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.set_logs
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Profil zakładany automatycznie przy rejestracji
-- ---------------------------------------------------------------------------

-- Profil powstaje bez roli. Rolę użytkownik wybiera raz po pierwszym logowaniu (public.choose_role);
-- metadanych rejestracji celowo nie czytamy, bo przy OAuth (Google) i tak ich nie ma.
-- Admina nadaje się ręcznie: update public.profiles set role = 'admin' where id = '…';
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(
      coalesce(
        new.raw_user_meta_data ->> 'full_name',
        new.raw_user_meta_data ->> 'name',
        split_part(new.email, '@', 1),
        ''
      ),
      80
    )
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Funkcje pomocnicze RLS
-- ---------------------------------------------------------------------------

create function private.current_user_role()
returns public.user_role
language sql stable security definer set search_path = ''
as $$
  select role from public.profiles where id = (select auth.uid());
$$;

create function private.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(private.current_user_role() = 'admin', false);
$$;

create function private.is_trainer()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(private.current_user_role() = 'trainer', false);
$$;

create function private.is_athlete()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(private.current_user_role() = 'athlete', false);
$$;

-- Czy zalogowany użytkownik jest aktywnym trenerem danego podopiecznego.
create function private.is_trainer_of(p_athlete_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.trainer_athletes
    where trainer_id = (select auth.uid()) and athlete_id = p_athlete_id and status = 'active'
  );
$$;

-- Czy zalogowany użytkownik jest aktywnym podopiecznym danego trenera.
create function private.is_athlete_of(p_trainer_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.trainer_athletes
    where athlete_id = (select auth.uid()) and trainer_id = p_trainer_id and status = 'active'
  );
$$;

-- Ćwiczenie widoczne dla użytkownika: bazowe, własne albo trenera, z którym jest w relacji.
create function private.can_read_exercise(p_exercise_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.exercises e
    where e.id = p_exercise_id
      and (
        e.owner_trainer_id is null
        or e.owner_trainer_id = (select auth.uid())
        or private.is_athlete_of(e.owner_trainer_id)
      )
  );
$$;

-- Ćwiczenie, którego trener może użyć w planie: bazowe albo własne.
create function private.can_use_exercise_in_plan(p_exercise_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.exercises e
    where e.id = p_exercise_id
      and (e.owner_trainer_id is null or e.owner_trainer_id = (select auth.uid()))
  );
$$;

create function private.can_read_plan(p_plan_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.plans p
    where p.id = p_plan_id
      and (
        p.trainer_id = (select auth.uid())
        or (p.athlete_id = (select auth.uid()) and p.status <> 'draft')
      )
  );
$$;

-- Edytować plan może jego autor, dopóki relacja z podopiecznym jest aktywna.
create function private.can_edit_plan(p_plan_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.plans p
    where p.id = p_plan_id
      and p.trainer_id = (select auth.uid())
      and private.is_trainer()
      and private.is_trainer_of(p.athlete_id)
  );
$$;

create function private.plan_id_of_week(p_plan_week_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select plan_id from public.plan_weeks where id = p_plan_week_id;
$$;

create function private.plan_id_of_day(p_plan_day_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select w.plan_id
  from public.plan_days d join public.plan_weeks w on w.id = d.plan_week_id
  where d.id = p_plan_day_id;
$$;

create function private.plan_id_of_prescription(p_prescription_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select w.plan_id
  from public.prescriptions pr
  join public.plan_days d on d.id = pr.plan_day_id
  join public.plan_weeks w on w.id = d.plan_week_id
  where pr.id = p_prescription_id;
$$;

create function private.athlete_id_of_workout(p_workout_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select athlete_id from public.workouts where id = p_workout_id;
$$;

create function private.athlete_id_of_workout_exercise(p_workout_exercise_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select w.athlete_id
  from public.workout_exercises we join public.workouts w on w.id = we.workout_id
  where we.id = p_workout_exercise_id;
$$;

-- Odczyt treningu: podopieczny (właściciel) albo jego aktywny trener.
create function private.can_read_athlete_data(p_athlete_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_athlete_id = (select auth.uid()) or private.is_trainer_of(p_athlete_id);
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- RPC: wybór roli przy pierwszym logowaniu (supabase.rpc('choose_role', { p_role }))
-- ---------------------------------------------------------------------------

create function public.choose_role(p_role public.user_role)
returns public.user_role
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'Musisz być zalogowany.' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('trainer', 'athlete') then
    raise exception 'Można wybrać tylko rolę trenera albo podopiecznego.' using errcode = '22023';
  end if;

  update public.profiles set role = p_role where id = uid and role is null;
  if not found then
    raise exception 'Rola jest już wybrana.' using errcode = 'P0001';
  end if;

  return p_role;
end;
$$;
comment on function public.choose_role is 'Jednorazowy wybór roli (trainer | athlete). Zmiana później tylko ręcznie w bazie.';

revoke all on function public.choose_role(public.user_role) from public, anon;
grant execute on function public.choose_role(public.user_role) to authenticated;

-- ---------------------------------------------------------------------------
-- Uprawnienia tabel: anon nie ma dostępu do niczego, authenticated przez RLS.
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon;

-- Profil: użytkownik zmienia tylko nazwę i wagę. Rola i id są poza zasięgiem API.
revoke insert, update, delete on public.profiles from authenticated;
grant update (display_name, body_weight_kg) on public.profiles to authenticated;

-- Relacje trener–podopieczny powstają w kroku 3 (zaproszenia przez funkcje RPC).
revoke insert, update, delete on public.trainer_athletes from authenticated;

alter table public.profiles enable row level security;
alter table public.trainer_athletes enable row level security;
alter table public.equipment enable row level security;
alter table public.exercises enable row level security;
alter table public.trainer_exercise_overrides enable row level security;
alter table public.plans enable row level security;
alter table public.plan_weeks enable row level security;
alter table public.plan_days enable row level security;
alter table public.prescriptions enable row level security;
alter table public.progression_rules enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.set_logs enable row level security;

-- ---------------------------------------------------------------------------
-- Polityki
-- ---------------------------------------------------------------------------

-- profiles
create policy "profiles: odczyt własnego i powiązanych"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or private.is_trainer_of(id)
    or private.is_athlete_of(id)
  );

create policy "profiles: edycja własnego"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- trainer_athletes
create policy "trainer_athletes: odczyt stron relacji"
  on public.trainer_athletes for select to authenticated
  using (trainer_id = (select auth.uid()) or athlete_id = (select auth.uid()));

-- equipment
create policy "equipment: odczyt dla zalogowanych"
  on public.equipment for select to authenticated
  using (true);

create policy "equipment: zapis tylko admin"
  on public.equipment for all to authenticated
  using (private.is_admin())
  with check (private.is_admin());

-- exercises
create policy "exercises: odczyt bazowych, własnych i trenera"
  on public.exercises for select to authenticated
  using (
    owner_trainer_id is null
    or owner_trainer_id = (select auth.uid())
    or private.is_athlete_of(owner_trainer_id)
  );

create policy "exercises: admin tworzy bazowe"
  on public.exercises for insert to authenticated
  with check (owner_trainer_id is null and private.is_admin());

create policy "exercises: admin edytuje bazowe"
  on public.exercises for update to authenticated
  using (owner_trainer_id is null and private.is_admin())
  with check (owner_trainer_id is null and private.is_admin());

create policy "exercises: admin usuwa bazowe"
  on public.exercises for delete to authenticated
  using (owner_trainer_id is null and private.is_admin());

create policy "exercises: trener tworzy własne"
  on public.exercises for insert to authenticated
  with check (owner_trainer_id = (select auth.uid()) and private.is_trainer());

create policy "exercises: trener edytuje własne"
  on public.exercises for update to authenticated
  using (owner_trainer_id = (select auth.uid()) and private.is_trainer())
  with check (owner_trainer_id = (select auth.uid()) and private.is_trainer());

create policy "exercises: trener usuwa własne"
  on public.exercises for delete to authenticated
  using (owner_trainer_id = (select auth.uid()) and private.is_trainer());

-- trainer_exercise_overrides (tylko do ćwiczeń z biblioteki bazowej)
create policy "overrides: odczyt trenera i jego podopiecznych"
  on public.trainer_exercise_overrides for select to authenticated
  using (trainer_id = (select auth.uid()) or private.is_athlete_of(trainer_id));

create policy "overrides: trener zarządza swoimi"
  on public.trainer_exercise_overrides for all to authenticated
  using (trainer_id = (select auth.uid()) and private.is_trainer())
  with check (
    trainer_id = (select auth.uid())
    and private.is_trainer()
    and exists (
      select 1 from public.exercises e where e.id = exercise_id and e.owner_trainer_id is null
    )
  );

-- plans
create policy "plans: odczyt autora i podopiecznego (bez szkiców)"
  on public.plans for select to authenticated
  using (
    trainer_id = (select auth.uid())
    or (athlete_id = (select auth.uid()) and status <> 'draft')
  );

create policy "plans: trener tworzy dla swojego podopiecznego"
  on public.plans for insert to authenticated
  with check (
    trainer_id = (select auth.uid()) and private.is_trainer() and private.is_trainer_of(athlete_id)
  );

create policy "plans: trener edytuje swoje"
  on public.plans for update to authenticated
  using (
    trainer_id = (select auth.uid()) and private.is_trainer() and private.is_trainer_of(athlete_id)
  )
  with check (
    trainer_id = (select auth.uid()) and private.is_trainer() and private.is_trainer_of(athlete_id)
  );

create policy "plans: trener usuwa swoje"
  on public.plans for delete to authenticated
  using (trainer_id = (select auth.uid()));

-- plan_weeks
create policy "plan_weeks: odczyt jak plan"
  on public.plan_weeks for select to authenticated
  using (private.can_read_plan(plan_id));

create policy "plan_weeks: zapis jak edycja planu"
  on public.plan_weeks for all to authenticated
  using (private.can_edit_plan(plan_id))
  with check (private.can_edit_plan(plan_id));

-- plan_days
create policy "plan_days: odczyt jak plan"
  on public.plan_days for select to authenticated
  using (private.can_read_plan(private.plan_id_of_week(plan_week_id)));

create policy "plan_days: zapis jak edycja planu"
  on public.plan_days for all to authenticated
  using (private.can_edit_plan(private.plan_id_of_week(plan_week_id)))
  with check (private.can_edit_plan(private.plan_id_of_week(plan_week_id)));

-- prescriptions
create policy "prescriptions: odczyt jak plan"
  on public.prescriptions for select to authenticated
  using (private.can_read_plan(private.plan_id_of_day(plan_day_id)));

create policy "prescriptions: zapis jak edycja planu"
  on public.prescriptions for all to authenticated
  using (private.can_edit_plan(private.plan_id_of_day(plan_day_id)))
  with check (
    private.can_edit_plan(private.plan_id_of_day(plan_day_id))
    and private.can_use_exercise_in_plan(exercise_id)
  );

-- progression_rules
create policy "progression_rules: odczyt systemowych, własnych i trenera"
  on public.progression_rules for select to authenticated
  using (
    trainer_id is null
    or trainer_id = (select auth.uid())
    or private.is_athlete_of(trainer_id)
  );

create policy "progression_rules: trener zarządza swoimi"
  on public.progression_rules for all to authenticated
  using (trainer_id = (select auth.uid()) and private.is_trainer())
  with check (trainer_id = (select auth.uid()) and private.is_trainer());

-- workouts
create policy "workouts: odczyt podopiecznego i trenera"
  on public.workouts for select to authenticated
  using (private.can_read_athlete_data(athlete_id));

create policy "workouts: podopieczny tworzy swoje"
  on public.workouts for insert to authenticated
  with check (
    athlete_id = (select auth.uid())
    and private.is_athlete()
    and (plan_day_id is null or private.can_read_plan(private.plan_id_of_day(plan_day_id)))
  );

create policy "workouts: podopieczny edytuje swoje"
  on public.workouts for update to authenticated
  using (athlete_id = (select auth.uid()))
  with check (
    athlete_id = (select auth.uid())
    and private.is_athlete()
    and (plan_day_id is null or private.can_read_plan(private.plan_id_of_day(plan_day_id)))
  );

create policy "workouts: podopieczny usuwa swoje"
  on public.workouts for delete to authenticated
  using (athlete_id = (select auth.uid()));

-- workout_exercises
create policy "workout_exercises: odczyt jak trening"
  on public.workout_exercises for select to authenticated
  using (private.can_read_athlete_data(private.athlete_id_of_workout(workout_id)));

create policy "workout_exercises: podopieczny zapisuje w swoim treningu"
  on public.workout_exercises for all to authenticated
  using (private.athlete_id_of_workout(workout_id) = (select auth.uid()))
  with check (
    private.athlete_id_of_workout(workout_id) = (select auth.uid())
    and private.can_read_exercise(exercise_id)
    and (
      prescription_id is null
      or private.can_read_plan(private.plan_id_of_prescription(prescription_id))
    )
  );

-- set_logs
create policy "set_logs: odczyt jak trening"
  on public.set_logs for select to authenticated
  using (private.can_read_athlete_data(private.athlete_id_of_workout_exercise(workout_exercise_id)));

create policy "set_logs: podopieczny zapisuje w swoim treningu"
  on public.set_logs for all to authenticated
  using (private.athlete_id_of_workout_exercise(workout_exercise_id) = (select auth.uid()))
  with check (private.athlete_id_of_workout_exercise(workout_exercise_id) = (select auth.uid()));
