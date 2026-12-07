-- SOURCE ONLY; requires the reviewed calendar_event_people migration first.
-- Reuse canonical notifications + their existing durable Web Push outbox.
-- Generic lock-screen text; no titles, client names, times, notes or staff names.
-- No backfill, notification test send, new cron, transport, subscription or grant.
create function calendar_people_internal.notify_people_change()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_event public.company_calendar_events; v_previous jsonb; v_before uuid[]; v_after uuid[];
begin
  select * into v_event from public.company_calendar_events where id=new.event_id;
  if not found or v_event.microsoft_event_id is not null or v_event.microsoft_calendar_id is not null
    or nullif(v_event.microsoft_source_type,'') is not null or v_event.superseded_by_event_id is not null
    or v_event.microsoft_source_removed_at is not null or v_event.event_type='content_run'
    or v_event.status in ('cancelled','completed') then return new; end if;
  -- Event row is already locked by the setter. Use its clock-based revision,
  -- not transaction-start recorded_at, to order earlier immutable receipts.
  select result into v_previous from calendar_people_internal.receipts r
    where r.event_id=new.event_id and (r.actor_id,r.request_id)<>(new.actor_id,new.request_id)
      and (r.result->>'updated_at')::timestamptz < (new.result->>'updated_at')::timestamptz
    order by (r.result->>'updated_at')::timestamptz desc limit 1;
  select coalesce(array_agg((p->>'id')::uuid),'{}'::uuid[]) into v_before
    from jsonb_array_elements(coalesce(v_previous->'people','[]'::jsonb)) p;
  select coalesce(array_agg((p->>'id')::uuid),'{}'::uuid[]) into v_after
    from jsonb_array_elements(new.result->'people') p;
  insert into public.notifications(user_id,type,title,body,entity_type,entity_id,link,dedupe_key)
  select p.id,'calendar_assignment','Your calendar assignment changed',
    case when p.id=any(v_after) then 'An event has been assigned to you. Open CG Calendar for the current details.'
      else 'You have been removed from an event. Open CG Calendar for the current details.' end,
    'calendar_event',new.event_id,'/admin/cg-calendar?event='||new.event_id::text,
    'calendar-people:'||new.event_id::text||':'||new.actor_id::text||':'||new.request_id::text
  from public.profiles p
  where p.is_active and p.role in ('admin','manager','staff','team')
    and ((p.id=any(v_after) and not p.id=any(v_before)) or (p.id=any(v_before) and not p.id=any(v_after)))
  on conflict(user_id,dedupe_key) where dedupe_key is not null do nothing;
  return new;
end $$;
revoke all on function calendar_people_internal.notify_people_change() from public,anon,authenticated,service_role;
create trigger calendar_people_notify after insert on calendar_people_internal.receipts
for each row execute function calendar_people_internal.notify_people_change();

create function calendar_people_internal.notify_event_change()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if (new.title,new.start_at,new.end_at,new.all_day,new.location,new.status)
    is not distinct from (old.title,old.start_at,old.end_at,old.all_day,old.location,old.status) then return new; end if;
  -- Both old and new must be native. Never announce Microsoft sync/Content Runs.
  if new.microsoft_event_id is not null or new.microsoft_calendar_id is not null or nullif(new.microsoft_source_type,'') is not null
    or old.microsoft_event_id is not null or old.microsoft_calendar_id is not null or nullif(old.microsoft_source_type,'') is not null
    or new.superseded_by_event_id is not null or new.microsoft_source_removed_at is not null
    or old.superseded_by_event_id is not null or old.microsoft_source_removed_at is not null
    or new.event_type='content_run' or old.event_type='content_run' then return new; end if;
  insert into public.notifications(user_id,type,title,body,entity_type,entity_id,link,dedupe_key)
  select p.id,'calendar_update',case when new.status='cancelled' then 'An assigned event was cancelled' else 'An assigned event changed' end,
    'Open CG Calendar for the current details.','calendar_event',new.id,
    '/admin/cg-calendar?event='||new.id::text,
    'calendar-event:'||new.id::text||':'||md5(jsonb_build_array(new.title,new.start_at,new.end_at,new.all_day,new.location,new.status,clock_timestamp())::text)
  from public.company_calendar_event_assignees a join public.profiles p on p.id=a.profile_id
  where a.event_id=new.id and p.is_active and p.role in ('admin','manager','staff','team');
  return new;
end $$;
revoke all on function calendar_people_internal.notify_event_change() from public,anon,authenticated,service_role;
create trigger calendar_event_notify after update of title,start_at,end_at,all_day,location,status on public.company_calendar_events
for each row execute function calendar_people_internal.notify_event_change();
