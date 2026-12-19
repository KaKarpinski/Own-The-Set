-- API privileges on public tables (step 10.1). Hosted projects no longer grant them by
-- default, so they are explicit in a migration; this keeps them as the app needs them.
begin;

create extension if not exists pgtap with schema extensions;

select plan(9);

create function pg_temp.can(p_role text, p_table text, p_privilege text)
returns boolean language sql as $$
  select has_table_privilege(p_role, ('public.' || p_table)::regclass, p_privilege);
$$;

select ok(
  (select bool_and(pg_temp.can('authenticated', c.relname, 'select'))
   from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'),
  'authenticated: can select every public table (RLS limits the rows)'
);

select ok(
  (select bool_and(pg_temp.can('authenticated', t, p))
   from unnest(array['plans', 'plan_weeks', 'plan_days', 'prescriptions', 'exercises',
                     'trainer_exercise_overrides', 'progression_rules', 'workouts',
                     'workout_exercises', 'set_logs']) as t,
        unnest(array['insert', 'update', 'delete']) as p),
  'authenticated: can write the tables the app writes'
);

select ok(not pg_temp.can('authenticated', 'profiles', 'insert')
          and not pg_temp.can('authenticated', 'profiles', 'delete'),
  'authenticated: no insert or delete on profiles');
select ok(has_column_privilege('authenticated', 'public.profiles', 'display_name', 'update')
          and not has_column_privilege('authenticated', 'public.profiles', 'role', 'update'),
  'authenticated: updates display_name only, never role');

select ok(not pg_temp.can('authenticated', 'trainer_athletes', 'insert')
          and not pg_temp.can('authenticated', 'trainer_athletes', 'update')
          and not pg_temp.can('authenticated', 'trainer_athletes', 'delete'),
  'authenticated: trainer_athletes read-only (invites go through RPCs)');

select ok(pg_temp.can('authenticated', 'trainer_invites', 'delete')
          and not pg_temp.can('authenticated', 'trainer_invites', 'update'),
  'authenticated: deletes invites, never updates them');
select ok(has_column_privilege('authenticated', 'public.trainer_invites', 'trainer_id', 'insert')
          and not has_column_privilege('authenticated', 'public.trainer_invites', 'token', 'insert'),
  'authenticated: creates invites with trainer_id only (token from the default)');

select ok(
  (select not bool_or(pg_temp.can('anon', c.relname, 'select'))
   from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'),
  'anon: no table access'
);

select ok(
  (select bool_and(pg_temp.can('service_role', c.relname, 'select'))
   from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'),
  'service_role: can select every public table'
);

select * from finish();
rollback;
