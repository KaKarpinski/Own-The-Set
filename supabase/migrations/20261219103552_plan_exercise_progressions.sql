-- Step 11.2: a progression rule per exercise in a plan.
-- The trainer picks a rule for an exercise and may override its amounts ("dokładaj o",
-- "odejmuj o"). The setting covers the exercise in every week and day of the plan.
-- No row (or rule_id null) means the trainer's default rule, as before this step.
-- save_plan_day gets a third argument, so the day editor saves the day and the progressions
-- of its exercises in one transaction.

create table public.plan_exercise_progressions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  rule_id uuid references public.progression_rules (id) on delete set null,
  params jsonb not null default '{}' check (jsonb_typeof(params) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint plan_exercise_progressions_plan_exercise_key unique (plan_id, exercise_id)
);
comment on table public.plan_exercise_progressions is
  'The progression rule of an exercise in a plan (all weeks and days).';
comment on column public.plan_exercise_progressions.rule_id is
  'NULL = the trainer''s default rule (also after the rule is deleted).';
comment on column public.plan_exercise_progressions.params is
  'Amount overrides: {"increase": {"amount", "unit"}, "decrease": {"amount", "unit"}}, both optional; validated in lib/plans/progression.ts.';

create index plan_exercise_progressions_exercise_id_idx
  on public.plan_exercise_progressions (exercise_id);
create index plan_exercise_progressions_rule_id_idx
  on public.plan_exercise_progressions (rule_id);

create trigger set_updated_at before update on public.plan_exercise_progressions
  for each row execute function private.set_updated_at();

-- A trainer may attach a system rule or one of their own. Security definer: it reads the rule
-- whatever the caller's policies on progression_rules say.
create function private.can_use_rule(p_rule_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.progression_rules r
    where r.id = p_rule_id
      and (r.trainer_id is null or r.trainer_id = (select auth.uid()))
  );
$$;

alter table public.plan_exercise_progressions enable row level security;

create policy "plan_exercise_progressions: read like the plan"
  on public.plan_exercise_progressions for select to authenticated
  using (private.can_read_plan(plan_id));

create policy "plan_exercise_progressions: write like plan editing"
  on public.plan_exercise_progressions for all to authenticated
  using (private.can_edit_plan(plan_id))
  with check (
    private.can_edit_plan(plan_id)
    and private.can_use_exercise_in_plan(exercise_id)
    and (rule_id is null or private.can_use_rule(rule_id))
  );

-- New tables get the API privileges from the default privileges (grant_api_privileges);
-- locally `anon` would get them too.
revoke all on public.plan_exercise_progressions from anon;

-- save_plan_day: the same day save, plus p_progressions, a list of
-- {exercise_id, rule_id, params}. Each entry replaces the exercise's setting in the plan;
-- an entry without a rule and without overrides removes it (back to the default rule).
drop function public.save_plan_day(uuid, jsonb);

create function public.save_plan_day(
  p_day_id uuid,
  p_items jsonb,
  p_progressions jsonb default '[]'
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_plan_id uuid := private.plan_id_of_day(p_day_id);
  v_item record;
  v_found boolean;
begin
  if not private.can_edit_plan(v_plan_id) then
    raise exception 'Nie możesz edytować tego dnia.' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Nieprawidłowa lista ćwiczeń.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 40 then
    raise exception 'Dzień może mieć najwyżej 40 ćwiczeń.' using errcode = '22023';
  end if;
  if p_progressions is null or jsonb_typeof(p_progressions) <> 'array'
    or jsonb_array_length(p_progressions) > 40 then
    raise exception 'Nieprawidłowe ustawienia progresji.' using errcode = '22023';
  end if;

  delete from public.prescriptions p
  where p.plan_day_id = p_day_id
    and p.id not in (
      select (item ->> 'id')::uuid
      from jsonb_array_elements(p_items) as item
      where item ->> 'id' is not null
    );

  for v_item in
    select (e.ord - 1)::smallint as position, r.*
    from jsonb_array_elements(p_items) with ordinality as e(item, ord)
    cross join lateral jsonb_to_record(e.item) as r(
      id uuid,
      exercise_id uuid,
      superset_group text,
      sets smallint,
      rep_min smallint,
      rep_max smallint,
      duration_s integer,
      rir_min smallint,
      rir_max smallint,
      rest_s integer,
      tempo text,
      target_weight_kg numeric,
      notes text
    )
  loop
    if v_item.id is not null then
      update public.prescriptions
      set exercise_id = v_item.exercise_id,
          position = v_item.position,
          superset_group = v_item.superset_group,
          sets = v_item.sets,
          rep_min = v_item.rep_min,
          rep_max = v_item.rep_max,
          duration_s = v_item.duration_s,
          rir_min = v_item.rir_min,
          rir_max = v_item.rir_max,
          rest_s = v_item.rest_s,
          tempo = v_item.tempo,
          target_weight_kg = v_item.target_weight_kg,
          notes = v_item.notes
      where id = v_item.id and plan_day_id = p_day_id;
      v_found := found;
      if not v_found then
        raise exception 'Ćwiczenie nie należy do tego dnia.' using errcode = '22023';
      end if;
    else
      insert into public.prescriptions (
        plan_day_id, exercise_id, position, superset_group, sets, rep_min, rep_max,
        duration_s, rir_min, rir_max, rest_s, tempo, target_weight_kg, notes
      ) values (
        p_day_id, v_item.exercise_id, v_item.position, v_item.superset_group, v_item.sets,
        v_item.rep_min, v_item.rep_max, v_item.duration_s, v_item.rir_min, v_item.rir_max,
        v_item.rest_s, v_item.tempo, v_item.target_weight_kg, v_item.notes
      );
    end if;
  end loop;

  for v_item in
    select r.exercise_id, r.rule_id, coalesce(r.params, '{}') as params
    from jsonb_array_elements(p_progressions) as e(item)
    cross join lateral jsonb_to_record(e.item) as r(exercise_id uuid, rule_id uuid, params jsonb)
  loop
    if v_item.exercise_id is null or jsonb_typeof(v_item.params) <> 'object' then
      raise exception 'Nieprawidłowe ustawienia progresji.' using errcode = '22023';
    end if;
    if v_item.rule_id is not null and not private.can_use_rule(v_item.rule_id) then
      raise exception 'Nie możesz użyć tej reguły progresji.' using errcode = '42501';
    end if;

    if v_item.rule_id is null and v_item.params = '{}' then
      delete from public.plan_exercise_progressions
      where plan_id = v_plan_id and exercise_id = v_item.exercise_id;
    else
      insert into public.plan_exercise_progressions (plan_id, exercise_id, rule_id, params)
      values (v_plan_id, v_item.exercise_id, v_item.rule_id, v_item.params)
      on conflict (plan_id, exercise_id)
      do update set rule_id = excluded.rule_id, params = excluded.params;
    end if;
  end loop;
end;
$$;

revoke all on function public.save_plan_day(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.save_plan_day(uuid, jsonb, jsonb) to authenticated, service_role;
