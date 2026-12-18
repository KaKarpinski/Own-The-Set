-- Step 5.3: create a plan with its empty weeks and days in one transaction.
-- Runs as the caller (security invoker), so the RLS policies on plans, plan_weeks and plan_days
-- decide who may create what. Exception messages are user-facing (Polish UI copy).
create function public.create_plan(
  p_athlete_id uuid,
  p_name text,
  p_weeks integer,
  p_day_labels text[],
  p_starts_on date default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_plan_id uuid;
  v_week_id uuid;
  v_name text := btrim(coalesce(p_name, ''));
  v_labels text[];
begin
  if v_name = '' then
    raise exception 'Podaj nazwę planu.' using errcode = '22023';
  end if;
  if p_weeks is null or p_weeks < 1 or p_weeks > 52 then
    raise exception 'Plan może mieć od 1 do 52 tygodni.' using errcode = '22023';
  end if;

  select array_agg(btrim(label) order by ord)
    into v_labels
    from unnest(p_day_labels) with ordinality as l(label, ord)
    where btrim(label) <> '';
  if v_labels is null or cardinality(v_labels) < 1 or cardinality(v_labels) > 7 then
    raise exception 'Tydzień może mieć od 1 do 7 dni.' using errcode = '22023';
  end if;
  if cardinality(v_labels) <> (select count(distinct l) from unnest(v_labels) as l) then
    raise exception 'Nazwy dni muszą być różne.' using errcode = '22023';
  end if;

  insert into public.plans (trainer_id, athlete_id, name, starts_on, status)
  values ((select auth.uid()), p_athlete_id, v_name, p_starts_on, 'draft')
  returning id into v_plan_id;

  for v_week in 1..p_weeks loop
    insert into public.plan_weeks (plan_id, week_no)
    values (v_plan_id, v_week)
    returning id into v_week_id;

    for v_day in 1..cardinality(v_labels) loop
      insert into public.plan_days (plan_week_id, label, position)
      values (v_week_id, v_labels[v_day], v_day - 1);
    end loop;
  end loop;

  return v_plan_id;
end;
$$;

revoke all on function public.create_plan(uuid, text, integer, text[], date) from public, anon;
grant execute on function public.create_plan(uuid, text, integer, text[], date) to authenticated;
