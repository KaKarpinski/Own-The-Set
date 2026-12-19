-- Step 10.1: explicit API privileges on the public tables.
--
-- Local Supabase (and older hosted projects) grant every new table in `public` to `anon`,
-- `authenticated` and `service_role` by default; earlier migrations only revoke what they
-- don't want. New hosted projects no longer do: tables created by `postgres` get no SELECT,
-- INSERT, UPDATE or DELETE for the API roles, so the production app could read nothing.
-- This grants exactly what the local database has. Locally it changes nothing.
-- RLS still decides which rows each user sees and writes.

grant select, insert, update, delete on all tables in schema public to authenticated, service_role;

-- Same exceptions as the earlier migrations. A table-level revoke also drops the column grants
-- of that privilege, so they are granted again right after it, as those migrations did.
revoke insert, update, delete on public.profiles from authenticated;
grant update (display_name, body_weight_kg) on public.profiles to authenticated;
revoke insert, update, delete on public.trainer_athletes from authenticated;
revoke insert, update on public.trainer_invites from authenticated;
grant insert (trainer_id) on public.trainer_invites to authenticated;

-- `anon` keeps no table access (init_schema, trainer_invites).
revoke all on all tables in schema public from anon;

-- The service role may call every RPC, as locally. Users get RPCs one by one in each migration.
grant execute on all functions in schema public to service_role;

-- Tables made by later migrations start with the same rights as locally, minus `anon`.
alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to authenticated, service_role;
