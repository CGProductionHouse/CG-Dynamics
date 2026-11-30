-- Local candidate. Staff-only room availability, separate from staff/Outlook calendars.
begin;

create table public.studio_booking_hours (
  iso_weekday integer primary key check (iso_weekday between 1 and 7),
  opens_at time not null,
  closes_at time not null,
  check (opens_at < closes_at and closes_at - opens_at >= interval '1 hour'),
  check (extract(minute from opens_at) = 0 and extract(second from opens_at) = 0 and
         extract(minute from closes_at) = 0 and extract(second from closes_at) = 0)
);
create table public.studio_bookings (
  id uuid primary key,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  service text not null check (service in ('rental', 'lighting', 'cg_shoot')),
  customer_name text not null check (char_length(customer_name) between 1 and 100),
  customer_phone text not null check (customer_phone ~ '^[+0-9 ()-]{7,30}$' and char_length(regexp_replace(customer_phone, '[^0-9]', '', 'g')) between 7 and 15),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid,
  check (ends_at - starts_at in (interval '1 hour', interval '2 hours', interval '3 hours')),
  check ((cancelled_at is null) = (cancelled_by is null)),
  exclude using gist (tstzrange(starts_at, ends_at, '[)') with &&)
    where (cancelled_at is null)
);
-- Approved operating window. This seeds only the internal room calendar when
-- the migration is approved and applied; it does not publish services or rates.
insert into public.studio_booking_hours (iso_weekday, opens_at, closes_at)
select day, time '08:00', time '20:00' from generate_series(1, 7) as days(day);

alter table public.studio_booking_hours enable row level security;
alter table public.studio_bookings enable row level security;
revoke all on public.studio_booking_hours, public.studio_bookings from public, anon, authenticated;

create function public.studio_booking_role()
returns text language sql stable security definer set search_path = ''
as $$ select p.role::text from public.profiles p where p.id = auth.uid() and p.is_active $$;
revoke all on function public.studio_booking_role() from public, anon, authenticated;

create function public.read_studio_booking_day(p_day date)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_role text := public.studio_booking_role();
  v_from timestamptz;
  v_to timestamptz;
  v_seasonal boolean;
begin
  if v_role is null or v_role not in ('admin','manager','staff','team') then
    raise exception 'Studio calendar is staff-only' using errcode = '42501';
  end if;
  if p_day is null or not isfinite(p_day) or p_day < current_date - 366 or p_day > current_date + 366 then
    raise exception 'Choose a day within one year' using errcode = '22023';
  end if;
  v_from := p_day::timestamp at time zone 'Africa/Johannesburg';
  v_to := (p_day + 1)::timestamp at time zone 'Africa/Johannesburg';
  select exists(select 1 from public.company_calendar_events e where e.id in (
    '8d8821e1-f003-4372-980b-31a7d9ec9ad8', '14dcc2c6-de66-443c-8660-4a8969b70d3e', '4a6a3f47-5262-4d2a-b956-5f82fd9e9bc2',
    '67cff456-c919-452a-b0a9-86340f02f6fe', '73eab41a-dae2-4948-ba0b-735d72736c76',
    '34533174-e0f8-401e-96ac-fb12e429a657', 'a287d54a-73cd-4e02-95d6-b7d62bcb5875'
  ) and e.status <> 'cancelled' and e.start_at < v_to and e.end_at > v_from) into v_seasonal;

  return jsonb_build_object(
    'hours', (select jsonb_build_object('opens_at', h.opens_at, 'closes_at', h.closes_at)
      from public.studio_booking_hours h where h.iso_weekday = extract(isodow from p_day)),
    'seasonal', v_seasonal,
    'seasonal_windows', (select coalesce(jsonb_agg(jsonb_build_object('starts_at', e.start_at, 'ends_at', e.end_at)), '[]'::jsonb)
      from public.company_calendar_events e where e.id in ('8d8821e1-f003-4372-980b-31a7d9ec9ad8',
      '14dcc2c6-de66-443c-8660-4a8969b70d3e', '4a6a3f47-5262-4d2a-b956-5f82fd9e9bc2',
    '67cff456-c919-452a-b0a9-86340f02f6fe', '73eab41a-dae2-4948-ba0b-735d72736c76',
    '34533174-e0f8-401e-96ac-fb12e429a657', 'a287d54a-73cd-4e02-95d6-b7d62bcb5875')
      and e.status <> 'cancelled' and e.start_at < v_to and e.end_at > v_from),
    'bookings', (select coalesce(jsonb_agg(
      case when v_role in ('admin','manager') then jsonb_build_object('id', b.id, 'starts_at', b.starts_at,
        'ends_at', b.ends_at, 'service', b.service, 'customer_name', b.customer_name, 'customer_phone', b.customer_phone)
      else jsonb_build_object('starts_at', b.starts_at, 'ends_at', b.ends_at, 'service', b.service) end
      order by b.starts_at), '[]'::jsonb)
      from public.studio_bookings b where b.starts_at < v_to and b.ends_at > v_from and b.cancelled_at is null)
  );
end $$;

create function public.set_studio_booking_hours(p_day date, p_opens_at time, p_closes_at time)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(public.studio_booking_role(), '') not in ('admin','manager') then
    raise exception 'A manager must set studio hours' using errcode = '42501';
  end if;
  if p_day is null or not isfinite(p_day) or (p_opens_at is null) <> (p_closes_at is null) then
    raise exception 'Provide both studio hours, or close the day' using errcode = '22023';
  end if;
  if p_opens_at is null then
    delete from public.studio_booking_hours where iso_weekday = extract(isodow from p_day);
  else
    insert into public.studio_booking_hours values (extract(isodow from p_day), p_opens_at, p_closes_at)
    on conflict (iso_weekday) do update set opens_at = excluded.opens_at, closes_at = excluded.closes_at;
  end if;
end $$;

create function public.create_internal_studio_booking(
  p_id uuid, p_day date, p_start time, p_hours integer, p_service text, p_name text, p_phone text, p_crew_checked boolean
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_open time;
  v_close time;
  v_start timestamptz;
  v_end timestamptz;
  v_prior public.studio_bookings%rowtype;
begin
  if coalesce(public.studio_booking_role(), '') not in ('admin','manager') then
    raise exception 'A manager must make a studio booking' using errcode = '42501';
  end if;
  if p_id is null or p_day is null or not isfinite(p_day) or p_start is null or p_hours is null
    or p_hours not between 1 and 3 or p_service is null or p_service not in ('rental','lighting','cg_shoot')
    or (p_service <> 'rental' and p_crew_checked is distinct from true)
    or p_name is null or p_phone is null then
    raise exception 'Check the booking details and confirm crew availability when required' using errcode = '22023';
  end if;
  v_start := (p_day + p_start) at time zone 'Africa/Johannesburg';
  v_end := v_start + make_interval(hours => p_hours);
  -- Serialize retries of this exact caller-supplied operation. The exclusion constraint
  -- separately arbitrates overlaps between different booking requests.
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  select * into v_prior from public.studio_bookings where id = p_id;
  if found then
    if v_prior.created_by = auth.uid() and v_prior.starts_at = v_start and v_prior.ends_at = v_end
      and v_prior.service = p_service and v_prior.customer_name = btrim(p_name)
      and v_prior.customer_phone = btrim(p_phone) and v_prior.cancelled_at is null then
      return p_id;
    end if;
    raise exception 'Booking reference is not reusable' using errcode = '22023';
  end if;
  if v_start <= now() or v_start > now() + interval '366 days' then
    raise exception 'Choose a future time within one year' using errcode = '22023';
  end if;
  select h.opens_at, h.closes_at into v_open, v_close from public.studio_booking_hours h
    where h.iso_weekday = extract(isodow from p_day) for share;
  if not found or p_start < v_open or extract(minute from p_start) <> 0 or extract(second from p_start) <> 0
    or v_end > ((p_day + v_close) at time zone 'Africa/Johannesburg') then
    raise exception 'Time is outside the studio booking hours' using errcode = '22023';
  end if;
  -- The established Christmas blocks are left untouched and never counted as crew work.
  if exists(select 1 from public.company_calendar_events e where e.id in (
    '8d8821e1-f003-4372-980b-31a7d9ec9ad8', '14dcc2c6-de66-443c-8660-4a8969b70d3e', '4a6a3f47-5262-4d2a-b956-5f82fd9e9bc2',
    '67cff456-c919-452a-b0a9-86340f02f6fe', '73eab41a-dae2-4948-ba0b-735d72736c76',
    '34533174-e0f8-401e-96ac-fb12e429a657', 'a287d54a-73cd-4e02-95d6-b7d62bcb5875'
  ) and e.status <> 'cancelled' and e.start_at < v_end and e.end_at > v_start) then
    raise exception 'This time is reserved for the Christmas booking tracker' using errcode = '23P01';
  end if;
  insert into public.studio_bookings (id, starts_at, ends_at, service, customer_name, customer_phone, created_by)
  values (p_id, v_start, v_end, p_service, btrim(p_name), btrim(p_phone), auth.uid());
  return p_id;
end $$;

create function public.cancel_internal_studio_booking(p_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(public.studio_booking_role(), '') not in ('admin','manager') then
    raise exception 'A manager must cancel a studio booking' using errcode = '42501';
  end if;
  update public.studio_bookings set cancelled_at = now(), cancelled_by = auth.uid()
    where id = p_id and cancelled_at is null and starts_at > now();
  if found or exists (select 1 from public.studio_bookings where id = p_id and cancelled_at is not null) then
    return p_id;
  end if;
  raise exception 'No future studio booking found' using errcode = '22023';
end $$;

revoke all on function public.read_studio_booking_day(date), public.set_studio_booking_hours(date,time,time),
  public.create_internal_studio_booking(uuid,date,time,integer,text,text,text,boolean),
  public.cancel_internal_studio_booking(uuid) from public, anon, authenticated;
grant execute on function public.read_studio_booking_day(date), public.set_studio_booking_hours(date,time,time),
  public.create_internal_studio_booking(uuid,date,time,integer,text,text,text,boolean),
  public.cancel_internal_studio_booking(uuid) to authenticated;
commit;
