-- LOCAL REVIEW ONLY. Native CG Calendar people, not Outlook invitees, tasks or posting work.
-- Event times, visibility and Microsoft identity stay unchanged. Explicit assignment
-- saves synchronise the existing display text; the previous text stays in the receipt.
create schema calendar_people_internal;
revoke all on schema calendar_people_internal from public, anon, authenticated;

create table public.company_calendar_event_assignees (
  event_id uuid not null references public.company_calendar_events(id) on delete cascade,
  profile_id uuid not null references public.profiles(id),
  position integer not null check (position between 1 and 32),
  assigned_by uuid not null references public.profiles(id),
  assigned_at timestamptz not null default now(),
  primary key(event_id, profile_id), unique(event_id, position)
);
create table calendar_people_internal.receipts (
  actor_id uuid not null references public.profiles(id),
  request_id uuid not null,
  -- Keep immutable receipt evidence if an existing authorised workflow later deletes the event.
  event_id uuid not null,
  payload jsonb not null,
  result jsonb not null,
  recorded_at timestamptz not null default now(),
  primary key(actor_id, request_id)
);
create index calendar_people_receipts_event_idx on calendar_people_internal.receipts(event_id);
alter table public.company_calendar_event_assignees enable row level security;
alter table calendar_people_internal.receipts enable row level security;
revoke all on public.company_calendar_event_assignees from public, anon, authenticated;
revoke all on calendar_people_internal.receipts from public, anon, authenticated;
grant select on public.company_calendar_event_assignees to authenticated;
create policy calendar_people_staff_read on public.company_calendar_event_assignees
for select to authenticated using (exists (
  select 1 from public.profiles where id=auth.uid() and is_active and role in ('admin','manager','staff','team')
));

create function calendar_people_internal.read_event(p_actor uuid, p_event_id uuid, p_request_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_event public.company_calendar_events; v_people jsonb; v_receipt jsonb;
begin
  if not exists(select 1 from public.profiles where id=p_actor and is_active and role in ('admin','manager','staff','team')) then
    raise exception 'Calendar access denied' using errcode='42501';
  end if;
  select * into v_event from public.company_calendar_events where id=p_event_id;
  if not found then raise exception 'Calendar event unavailable' using errcode='P0002'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'full_name',coalesce(p.full_name,'Staff member'),'is_active',p.is_active) order by a.position),'[]'::jsonb)
    into v_people from public.company_calendar_event_assignees a join public.profiles p on p.id=a.profile_id where a.event_id=p_event_id;
  select result into v_receipt from calendar_people_internal.receipts where actor_id=p_actor and request_id=p_request_id and event_id=p_event_id;
  return jsonb_build_object('event_id',v_event.id,'updated_at',v_event.updated_at,'people',v_people,
    'legacy_lead',v_event.assigned_to_name,'receipt',v_receipt,
    'editable',v_event.microsoft_event_id is null and v_event.microsoft_calendar_id is null and nullif(v_event.microsoft_source_type,'') is null
      and v_event.superseded_by_event_id is null and v_event.microsoft_source_removed_at is null
      and v_event.status not in ('cancelled','completed') and v_event.event_type<>'content_run',
    'scope','Dynamics event assignment only; no invitations, reminders or Microsoft writes');
end $$;

create function calendar_people_internal.set_people(p_actor uuid, p_event_id uuid, p_profile_ids uuid[], p_expected_updated_at timestamptz, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_event public.company_calendar_events; v_payload jsonb; v_previous calendar_people_internal.receipts; v_result jsonb;
begin
  if not exists(select 1 from public.profiles where id=p_actor and is_active and role in ('admin','manager')) then
    raise exception 'Calendar manager required' using errcode='42501';
  end if;
  if p_request_id is null or p_event_id is null or p_expected_updated_at is null or p_profile_ids is null
     or cardinality(p_profile_ids)>32 or array_position(p_profile_ids,null) is not null
     or cardinality(p_profile_ids)<>(select count(distinct x) from unnest(p_profile_ids) x) then
    raise exception 'Use an exact event revision and up to 32 distinct staff IDs' using errcode='22023';
  end if;
  v_payload:=jsonb_build_object('event_id',p_event_id,'profile_ids',p_profile_ids,'expected_updated_at',p_expected_updated_at);
  perform pg_advisory_xact_lock(hashtextextended('calendar-people/'||p_actor::text||'/'||p_request_id::text,0));
  select * into v_previous from calendar_people_internal.receipts where actor_id=p_actor and request_id=p_request_id;
  if found then
    if v_previous.payload is distinct from v_payload then raise exception 'Calendar request key already used for different input' using errcode='22023'; end if;
    return v_previous.result;
  end if;
  select * into v_event from public.company_calendar_events where id=p_event_id for update;
  if not found then raise exception 'Calendar event unavailable' using errcode='P0002'; end if;
  if v_event.updated_at is distinct from p_expected_updated_at then raise exception 'Event changed; reload before assigning people' using errcode='40001'; end if;
  if v_event.microsoft_event_id is not null or v_event.microsoft_calendar_id is not null or nullif(v_event.microsoft_source_type,'') is not null
     or v_event.superseded_by_event_id is not null or v_event.microsoft_source_removed_at is not null
     or v_event.status in ('cancelled','completed') or v_event.event_type='content_run' then
    raise exception 'Use the linked source or Content Run crew workflow for this event' using errcode='22023';
  end if;
  -- Lock resolved profiles against concurrent deactivation/role changes until commit.
  perform 1 from public.profiles where id=any(p_profile_ids) order by id for share;
  if cardinality(p_profile_ids)<>(select count(*) from public.profiles where id=any(p_profile_ids) and nullif(btrim(full_name),'') is not null and is_active and role in ('admin','manager','staff','team')) then
    raise exception 'Every person must be an exact active staff member' using errcode='22023';
  end if;
  delete from public.company_calendar_event_assignees where event_id=p_event_id;
  insert into public.company_calendar_event_assignees(event_id,profile_id,position,assigned_by)
    select p_event_id,x.id,x.position::integer,p_actor from unnest(p_profile_ids) with ordinality x(id,position);
  update public.company_calendar_events set assigned_to_name=(
    select string_agg(p.full_name,'; ' order by a.position)
    from public.company_calendar_event_assignees a join public.profiles p on p.id=a.profile_id where a.event_id=p_event_id
  ), updated_at=clock_timestamp() where id=p_event_id;
  v_result:=calendar_people_internal.read_event(p_actor,p_event_id);
  v_result:=v_result||jsonb_build_object('request_id',p_request_id,'actor_id',p_actor,'saved',true,'previous_lead',v_event.assigned_to_name);
  insert into calendar_people_internal.receipts(actor_id,request_id,event_id,payload,result) values(p_actor,p_request_id,p_event_id,v_payload,v_result);
  return v_result;
end $$;

-- Older writers cannot contradict a canonical people list through the free-text field.
create function calendar_people_internal.guard_assignment_display()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_label text;
begin
  if exists(select 1 from public.company_calendar_event_assignees where event_id=old.id)
    or exists(select 1 from calendar_people_internal.receipts where event_id=old.id) then
    select string_agg(p.full_name,'; ' order by a.position) into v_label
      from public.company_calendar_event_assignees a join public.profiles p on p.id=a.profile_id where a.event_id=old.id;
    if new.assigned_to_name is distinct from v_label then
      raise exception 'Use event People to change the staff assignment' using errcode='22023';
    end if;
  end if;
  return new;
end $$;
create trigger calendar_people_display_guard before update of assigned_to_name on public.company_calendar_events
for each row execute function calendar_people_internal.guard_assignment_display();

create function public.read_company_calendar_event_people(p_event_id uuid,p_request_id uuid default null)
returns jsonb language sql security definer set search_path='' as $$
  select calendar_people_internal.read_event(auth.uid(),p_event_id,p_request_id)
$$;
create function public.set_company_calendar_event_people(p_event_id uuid,p_profile_ids uuid[],p_expected_updated_at timestamptz,p_request_id uuid)
returns jsonb language sql security definer set search_path='' as $$
  select calendar_people_internal.set_people(auth.uid(),p_event_id,p_profile_ids,p_expected_updated_at,p_request_id)
$$;
revoke all on function public.read_company_calendar_event_people(uuid,uuid) from public,anon;
revoke all on function public.set_company_calendar_event_people(uuid,uuid[],timestamptz,uuid) from public,anon;
grant execute on function public.read_company_calendar_event_people(uuid,uuid) to authenticated;
grant execute on function public.set_company_calendar_event_people(uuid,uuid[],timestamptz,uuid) to authenticated;

-- Service-only bridge rechecks BOTH identities; the effective actor comes from authenticated MCP context.
create function public.mcp_calendar_event_people(p_actor uuid,p_principal uuid,p_context text,p_event_id uuid,p_profile_ids uuid[] default null,p_expected_updated_at timestamptz default null,p_request_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor public.profiles; v_principal public.profiles;
begin
  if auth.role() is distinct from 'service_role' or auth.uid() is not null then raise exception 'Service-only calendar bridge' using errcode='42501'; end if;
  select * into v_actor from public.profiles where id=p_actor and is_active and role in ('admin','manager','staff','team');
  select * into v_principal from public.profiles where id=p_principal and is_active and role in ('admin','manager','staff','team');
  if v_actor.id is null or v_principal.id is null or p_context is null or p_context not in ('company_admin','staff')
    or (p_context='company_admin' and (v_actor.id<>v_principal.id or v_principal.role<>'admin'))
    or (p_context='staff' and v_principal.role<>'admin' and v_actor.id<>v_principal.id) then
    raise exception 'Exact authorised calendar identity required' using errcode='42501';
  end if;
  if p_profile_ids is null then return calendar_people_internal.read_event(p_actor,p_event_id,p_request_id); end if;
  return calendar_people_internal.set_people(p_actor,p_event_id,p_profile_ids,p_expected_updated_at,p_request_id);
end $$;
revoke all on function public.mcp_calendar_event_people(uuid,uuid,text,uuid,uuid[],timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.mcp_calendar_event_people(uuid,uuid,text,uuid,uuid[],timestamptz,uuid) to service_role;
revoke all on all functions in schema calendar_people_internal from public,anon,authenticated,service_role;
