-- Run only against an isolated database after applying the report migrations.
begin;

insert into public.clients (id, name) values
  ('67000000-0000-4000-8000-000000000001', 'Report publication fixture A'),
  ('67000000-0000-4000-8000-000000000002', 'Report publication fixture B');

insert into auth.users (id, email) values
  ('67000000-0000-4000-8000-000000000003', 'report-admin@example.invalid'),
  ('67000000-0000-4000-8000-000000000004', 'report-client@example.invalid');

insert into public.profiles (id, role, client_id, is_active) values
  ('67000000-0000-4000-8000-000000000003', 'admin', null, true),
  ('67000000-0000-4000-8000-000000000004', 'client', '67000000-0000-4000-8000-000000000002', true)
on conflict (id) do update
  set role = excluded.role, client_id = excluded.client_id, is_active = true;

insert into public.reports (id, client_id, period_start, period_end) values
  ('67000000-0000-4000-8000-000000000010', '67000000-0000-4000-8000-000000000001', '2026-11-01', '2026-11-30'),
  ('67000000-0000-4000-8000-000000000011', '67000000-0000-4000-8000-000000000002', '2026-11-01', '2026-11-30'),
  ('67000000-0000-4000-8000-000000000012', '67000000-0000-4000-8000-000000000002', '2026-10-01', '2026-10-31');

insert into public.website_report_snapshots
  (id, report_id, client_id, website_id, revision, period_start, period_end, source_state, source_read_at, snapshot, created_by)
values
  ('67000000-0000-4000-8000-000000000020', '67000000-0000-4000-8000-000000000010', '67000000-0000-4000-8000-000000000001',
    7, 1, '2026-11-01', '2026-12-01', 'available', now(), '{"identity":{"environment":"production"}}', '67000000-0000-4000-8000-000000000003'),
  ('67000000-0000-4000-8000-000000000021', '67000000-0000-4000-8000-000000000011', '67000000-0000-4000-8000-000000000001',
    7, 1, '2026-11-01', '2026-12-01', 'available', now(), '{"identity":{"environment":"production"}}', '67000000-0000-4000-8000-000000000003'),
  ('67000000-0000-4000-8000-000000000022', '67000000-0000-4000-8000-000000000011', '67000000-0000-4000-8000-000000000002',
    8, 2, '2026-11-01', '2026-12-01', 'partial', now(), '{"identity":{}}', '67000000-0000-4000-8000-000000000003'),
  ('67000000-0000-4000-8000-000000000023', '67000000-0000-4000-8000-000000000011', '67000000-0000-4000-8000-000000000002',
    8, 3, '2026-11-01', '2026-12-01', 'partial', now(), '{"identity":{"environment":"preview"}}', '67000000-0000-4000-8000-000000000003'),
  ('67000000-0000-4000-8000-000000000024', '67000000-0000-4000-8000-000000000011', '67000000-0000-4000-8000-000000000002',
    8, 4, '2026-11-01', '2026-12-01', 'partial', now(), '{"identity":{"environment":"production"}}', '67000000-0000-4000-8000-000000000003');

update public.reports
set website_report_snapshot_id = '67000000-0000-4000-8000-000000000020'
where id = '67000000-0000-4000-8000-000000000010';

set local role authenticated;
set local request.jwt.claim.sub = '67000000-0000-4000-8000-000000000003';

do $$
declare
  rejected_snapshot uuid;
begin
  if public.is_admin() is not true then raise exception 'Admin fixture did not authenticate'; end if;
  if has_table_privilege('public.website_report_snapshots', 'SELECT') then
    raise exception 'Raw snapshot access must stay private';
  end if;

  update public.reports set status = 'published'
  where id = '67000000-0000-4000-8000-000000000010';
  if not found then raise exception 'Exact production snapshot report was not published'; end if;
  if has_schema_privilege('cg_report_private', 'USAGE')
    or exists (
      select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'cg_report_private' and p.proname = 'enforce_publishable_website_snapshot'
        and has_function_privilege(p.oid, 'EXECUTE')
    ) then
    raise exception 'Report trigger schema must stay private';
  end if;

  foreach rejected_snapshot in array array[
    '67000000-0000-4000-8000-000000000020'::uuid,
    '67000000-0000-4000-8000-000000000021'::uuid,
    '67000000-0000-4000-8000-000000000022'::uuid,
    '67000000-0000-4000-8000-000000000023'::uuid
  ] loop
    begin
      update public.reports
      set status = 'published', website_report_snapshot_id = rejected_snapshot
      where id = '67000000-0000-4000-8000-000000000011';
      raise exception 'An invalid website snapshot was publishable: %', rejected_snapshot;
    exception when check_violation then
      if sqlerrm <> 'Website snapshot is not publishable' then raise; end if;
    end;
  end loop;

  update public.reports set status = 'published'
  where id = '67000000-0000-4000-8000-000000000012';
  if not found then raise exception 'A report without a website snapshot could not be published'; end if;
end
$$;

set local request.jwt.claim.sub = '67000000-0000-4000-8000-000000000004';
do $$
begin
  if public.is_admin() is true then raise exception 'Client fixture became admin'; end if;
  update public.reports set status = 'published'
  where id = '67000000-0000-4000-8000-000000000011';
  if found then raise exception 'A client was able to publish a report'; end if;
end
$$;

set local request.jwt.claim.sub = '67000000-0000-4000-8000-000000000003';
do $$
begin
  update public.reports
  set status = 'published', website_report_snapshot_id = '67000000-0000-4000-8000-000000000024'
  where id = '67000000-0000-4000-8000-000000000011';
  if not found then raise exception 'Exact partial production snapshot report was not published'; end if;
end
$$;

rollback;
