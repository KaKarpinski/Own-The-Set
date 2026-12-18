-- Step 5.4: save a whole plan day from the day editor in one transaction.
-- p_items is the full, ordered list of the day's prescriptions (position = array index).
-- Items with an id update that prescription, items without one are inserted, and the day's
-- prescriptions missing from the list are deleted. Updating in place keeps the link from
-- logged workouts (workout_exercises.prescription_id) to the prescriptions that stay.
-- Runs as the caller (security invoker): the RLS policies on prescriptions decide access.
create function public.save_plan_day(p_day_id uuid, p_items jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item record;
  v_found boolean;
begin
  if not private.can_edit_plan(private.plan_id_of_day(p_day_id)) then
    raise exception 'Nie możesz edytować tego dnia.' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Nieprawidłowa lista ćwiczeń.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 40 then
    raise exception 'Dzień może mieć najwyżej 40 ćwiczeń.' using errcode = '22023';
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
end;
$$;

revoke all on function public.save_plan_day(uuid, jsonb) from public, anon;
grant execute on function public.save_plan_day(uuid, jsonb) to authenticated;
