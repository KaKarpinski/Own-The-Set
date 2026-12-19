-- Step 7.2: last-write-wins for the writes the phone sends from its offline queue.
-- Every queued change carries client_updated_at, the time of the change on the phone. An update
-- older than the stored row is skipped (the row stays as it is, without an error), so a late
-- queue, for example from a second device, cannot overwrite newer data. An equal timestamp is
-- applied: the queue may send the same change twice.
-- Covers plain updates and the update branch of an upsert (insert ... on conflict do update).
-- Deletes carry no timestamp and are not covered.
create function private.skip_stale_client_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.client_updated_at < old.client_updated_at then
    return null;
  end if;
  return new;
end;
$$;

create trigger skip_stale_client_write before update on public.workouts
  for each row execute function private.skip_stale_client_write();
create trigger skip_stale_client_write before update on public.workout_exercises
  for each row execute function private.skip_stale_client_write();
create trigger skip_stale_client_write before update on public.set_logs
  for each row execute function private.skip_stale_client_write();
