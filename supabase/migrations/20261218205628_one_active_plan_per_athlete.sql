-- An athlete trains by one plan at a time: at most one active plan per athlete.
-- Drafts are unlimited, so a trainer can prepare the next block while the current one runs.

-- Activating a plan archives the athlete's previous active plan of the same trainer.
-- Security invoker: RLS lets a trainer archive only their own plans, so an active plan
-- of another trainer stays and the unique index below rejects the activation.
create function private.archive_previous_active_plan()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.plans
  set status = 'archived'
  where athlete_id = new.athlete_id
    and status = 'active'
    and id <> new.id;
  return new;
end;
$$;

create trigger archive_previous_active_plan
  before insert or update of status, athlete_id on public.plans
  for each row
  when (new.status = 'active')
  execute function private.archive_previous_active_plan();

create unique index plans_one_active_per_athlete_idx
  on public.plans (athlete_id)
  where status = 'active';
