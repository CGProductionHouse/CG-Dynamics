-- Report administrators publish through reports RLS. The trigger needs to
-- validate an exact snapshot while its source table stays private.
create schema if not exists cg_report_private;
revoke all on schema cg_report_private from public, anon, authenticated;

-- Moving the existing function preserves the reports trigger binding.
alter function public.enforce_publishable_website_snapshot() set schema cg_report_private;

create or replace function cg_report_private.enforce_publishable_website_snapshot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_state text;
  v_environment text;
begin
  if new.status = 'published' and new.website_report_snapshot_id is not null
    and (old.status is distinct from 'published' or old.website_report_snapshot_id is distinct from new.website_report_snapshot_id)
  then
    if auth.uid() is not null and public.is_admin() is not true then
      raise exception 'Report publication requires an administrator' using errcode = '42501';
    end if;

    select snapshot.source_state, snapshot.snapshot #>> '{identity,environment}'
    into v_state, v_environment
    from public.website_report_snapshots snapshot
    where snapshot.id = new.website_report_snapshot_id
      and snapshot.report_id = new.id
      and snapshot.client_id = new.client_id;

    if not found or v_state is null or v_state not in ('available', 'partial')
      or v_environment is distinct from 'production' then
      raise exception 'Website snapshot is not publishable' using errcode = '23514';
    end if;
  end if;
  return new;
end
$$;

revoke all on function cg_report_private.enforce_publishable_website_snapshot()
from public, anon, authenticated;
