-- Step 3: trainer → athlete invitations by link.
--
-- A trainer creates an invite (single-use token, valid for 7 days) and shares /invite/<token>.
-- The athlete (including a fresh account without a role) accepts it via the accept_invite RPC:
-- they get the athlete role and an active trainer_athletes relation. Looking up an invite by
-- token (get_invite) also works signed out, so the invite page can show the trainer's name.

create table public.trainer_invites (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_by uuid references public.profiles (id) on delete set null,
  accepted_at timestamptz
);
comment on table public.trainer_invites is 'Single-use invite links created by trainers.';
create index trainer_invites_trainer_id_idx on public.trainer_invites (trainer_id);

alter table public.trainer_invites enable row level security;

revoke all on public.trainer_invites from anon;
-- The database sets the token, expiry and acceptance, never the client.
revoke insert, update on public.trainer_invites from authenticated;
grant insert (trainer_id) on public.trainer_invites to authenticated;

create policy "trainer_invites: trainer reads own"
  on public.trainer_invites for select to authenticated
  using (trainer_id = (select auth.uid()));

create policy "trainer_invites: trainer creates own"
  on public.trainer_invites for insert to authenticated
  with check (trainer_id = (select auth.uid()) and private.is_trainer());

create policy "trainer_invites: trainer deletes own"
  on public.trainer_invites for delete to authenticated
  using (trainer_id = (select auth.uid()));

-- Invite preview by token: trainer's name and state (valid | used | expired).
-- No row means the invite does not exist.
create function public.get_invite(p_token text)
returns table (trainer_name text, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.display_name,
    case
      when i.accepted_at is not null then 'used'
      when i.expires_at < now() then 'expired'
      else 'valid'
    end
  from public.trainer_invites i
  join public.profiles p on p.id = i.trainer_id
  where i.token = p_token;
$$;

revoke all on function public.get_invite(text) from public;
grant execute on function public.get_invite(text) to anon, authenticated;

-- Accepts an invite for the signed-in user and returns the trainer's id.
-- Accepting again by the same user is a no-op (idempotent).
-- Exception messages are user-facing (Polish UI copy).
create function public.accept_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  inv public.trainer_invites;
  my_role public.user_role;
begin
  if uid is null then
    raise exception 'Musisz być zalogowany.' using errcode = '42501';
  end if;

  select * into inv from public.trainer_invites where token = p_token for update;
  if not found then
    raise exception 'Zaproszenie nie istnieje.' using errcode = 'P0002';
  end if;

  if inv.accepted_at is not null then
    if inv.accepted_by = uid then
      return inv.trainer_id;
    end if;
    raise exception 'To zaproszenie zostało już wykorzystane.' using errcode = 'P0001';
  end if;
  if inv.expires_at < now() then
    raise exception 'To zaproszenie wygasło. Poproś trenera o nowy link.' using errcode = 'P0001';
  end if;
  if inv.trainer_id = uid then
    raise exception 'Nie możesz przyjąć własnego zaproszenia.' using errcode = 'P0001';
  end if;

  select role into my_role from public.profiles where id = uid;
  if my_role is null then
    update public.profiles set role = 'athlete' where id = uid;
  elsif my_role <> 'athlete' then
    raise exception 'Zaproszenie jest dla podopiecznego, a Twoje konto ma inną rolę.'
      using errcode = 'P0001';
  end if;

  insert into public.trainer_athletes (trainer_id, athlete_id, status, invited_at, accepted_at)
  values (inv.trainer_id, uid, 'active', inv.created_at, now())
  on conflict (trainer_id, athlete_id)
    do update set status = 'active', accepted_at = now();

  update public.trainer_invites set accepted_by = uid, accepted_at = now() where id = inv.id;

  return inv.trainer_id;
end;
$$;

revoke all on function public.accept_invite(text) from public, anon;
grant execute on function public.accept_invite(text) to authenticated;
