-- Roster labels identify assignments. Registration does not create a profile,
-- verify an agent, grant table access, or claim a task.
create schema nolan_workbook_internal;
revoke all on schema nolan_workbook_internal from public;
grant usage on schema nolan_workbook_internal to authenticated;

create unique index nolan_workbook_agents_normalized_label_idx
  on public.nolan_workbook_agents (
    pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.btrim(label), '[[:space:]]+', ' ', 'g'))
  );

create function nolan_workbook_internal.register_agent(
  p_label text,
  p_host text,
  p_runtime text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_label text := pg_catalog.btrim(pg_catalog.regexp_replace(p_label, '[[:space:]]+', ' ', 'g'));
  v_host text := pg_catalog.btrim(pg_catalog.regexp_replace(p_host, '[[:space:]]+', ' ', 'g'));
  v_agent public.nolan_workbook_agents%rowtype;
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and is_active and role in ('admin', 'manager')
  ) then
    raise exception 'Workbook access denied' using errcode = '42501';
  end if;

  if v_label is null or pg_catalog.char_length(v_label) not between 2 and 80
     or p_label ~ '[[:cntrl:]<>]' then
    raise exception 'Enter a valid agent name' using errcode = '22023';
  end if;
  if v_host is null or pg_catalog.char_length(v_host) not between 2 and 60
     or p_host ~ '[[:cntrl:]<>]' then
    raise exception 'Enter a valid computer name' using errcode = '22023';
  end if;
  if p_runtime is null or p_runtime not in ('Codex', 'Claude', 'Cloud', 'Not confirmed') then
    raise exception 'Choose a supported runtime' using errcode = '22023';
  end if;

  -- Reuse the existing spelling when the submitted host is already known.
  select coalesce(
    (select host from public.nolan_workbook_agents
      where pg_catalog.lower(host) = pg_catalog.lower(v_host)
      order by host limit 1),
    v_host
  ) into v_host;

  insert into public.nolan_workbook_agents (agent_id, label, runtime, host, lane)
  values ('agent-' || pg_catalog.gen_random_uuid()::text, v_label, p_runtime, v_host, 'General workbook tasks')
  on conflict (pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.btrim(label), '[[:space:]]+', ' ', 'g')))
  do nothing
  returning * into v_agent;

  if not found then
    raise exception 'This name is already on the agent roster' using errcode = '23505';
  end if;
  return pg_catalog.to_jsonb(v_agent);
end;
$$;

revoke all on function nolan_workbook_internal.register_agent(text, text, text) from public, anon;
grant execute on function nolan_workbook_internal.register_agent(text, text, text) to authenticated;

create function public.nolan_workbook_register_agent(p_label text, p_host text, p_runtime text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select nolan_workbook_internal.register_agent(p_label, p_host, p_runtime);
$$;

revoke all on function public.nolan_workbook_register_agent(text, text, text) from public, anon;
grant execute on function public.nolan_workbook_register_agent(text, text, text) to authenticated;
