import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
// Run with a disposable PGlite module installed outside the application.
const { PGlite } = await import(process.env.STUDIO_TEST_PGLITE_MODULE ?? '@electric-sql/pglite')
const pg = new PGlite()
const ids = {
  manager: '10000000-0000-4000-8000-000000000001',
  staff: '10000000-0000-4000-8000-000000000002',
  client: '10000000-0000-4000-8000-000000000003',
  inactive: '10000000-0000-4000-8000-000000000004',
  a: '20000000-0000-4000-8000-000000000001',
  b: '20000000-0000-4000-8000-000000000002',
}
const day = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10)
const asRole = async (uid, statement, role = 'authenticated') => {
  await pg.exec(`reset role; select set_config('request.jwt.claim.sub','${uid}','false'); set role ${role};`)
  try { return await pg.query(statement) }
  finally { await pg.exec('reset role;') }
}
const state = async (uid, role) => (await asRole(uid, `select public.read_studio_booking_day('${day}') as data`, role)).rows[0].data
const create = (id, time, hours, type = 'rental', checked = false) =>
  `select public.create_internal_studio_booking('${id}', '${day}', '${time}', ${hours}, '${type}', 'Fixture Booking', '+27 82 555 0100', ${checked}) as id`
try {
  await pg.exec(`
    create role anon; create role authenticated; create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table public.profiles(id uuid primary key, role text not null, is_active boolean not null);
    insert into public.profiles values ('${ids.manager}','manager',true), ('${ids.staff}','staff',true),
      ('${ids.client}','client',true), ('${ids.inactive}','admin',false);
    create table public.company_calendar_events(id uuid primary key, start_at timestamptz, end_at timestamptz, status text);
    insert into public.company_calendar_events values
      ('80000000-0000-4000-8000-000000000001','${day}T09:00+02','${day}T15:00+02','planned'),
      ('8d8821e1-f003-4372-980b-31a7d9ec9ad8','${day}T15:00+02','${day}T18:00+02','planned');
  `)
  await pg.exec(await readFile(new URL('../supabase/migrations/20261130100000_internal_studio_bookings.sql', import.meta.url), 'utf8'))
  await assert.rejects(state('', 'anon'), { code: '42501' })
  await assert.rejects(state(ids.client), { code: '42501' })
  await assert.rejects(state(ids.inactive), { code: '42501' })
  await assert.rejects(asRole(ids.staff, 'select * from public.studio_bookings'), { code: '42501' })
  await assert.rejects(asRole(ids.manager, 'select * from public.studio_bookings'), { code: '42501' })
  for (let offset=0; offset<7; offset++) {
    const testDay=new Date(Date.parse(day+'T12:00:00Z')+offset*86_400_000).toISOString().slice(0,10)
    const row=(await asRole(ids.manager, `select public.read_studio_booking_day('${testDay}') as data`)).rows[0].data
    assert.deepEqual(row.hours,{opens_at:'08:00:00',closes_at:'20:00:00'})
  }
  await asRole(ids.manager, `select public.set_studio_booking_hours('${day}',null,null)`)
  assert.equal((await state(ids.manager)).hours, null)
  assert.equal((await state(ids.staff)).seasonal_windows.length, 1)
  await assert.rejects(asRole(ids.manager, create(ids.a, '09:00', 2)), { code: '22023' })
  const hours = `select public.set_studio_booking_hours('${day}','09:00','18:00')`
  await assert.rejects(asRole(ids.staff, hours), { code: '42501' })
  await asRole(ids.manager, hours)
  await assert.rejects(asRole(ids.staff, create(ids.a, '09:00', 1)), { code: '42501' })
  await assert.rejects(asRole(ids.manager, create(ids.a, '09:00', 2, 'lighting')), { code: '22023' })
  await assert.rejects(asRole(ids.manager, create(ids.a, '09:20', 2)), { code: '22023' })
  // The unrelated company shoot covers 09:00–15:00, but a studio-only rental may coexist.
  assert.equal((await asRole(ids.manager, create(ids.a, '09:00', 2))).rows[0].id, ids.a)
  assert.equal((await asRole(ids.manager, create(ids.a, '09:00', 2))).rows[0].id, ids.a)
  assert.equal((await state(ids.manager)).bookings[0].customer_phone, '+27 82 555 0100')
  const publicStaffRow = (await state(ids.staff)).bookings[0]
  assert.equal('customer_phone' in publicStaffRow || 'customer_name' in publicStaffRow || 'id' in publicStaffRow, false)
  await assert.rejects(asRole(ids.manager, create(ids.b, '10:00', 2)), { code: '23P01' })
  await assert.rejects(asRole(ids.manager, create(ids.b, '15:00', 1)), { code: '23P01' })
  assert.equal((await asRole(ids.manager, create(ids.b, '11:00', 1, 'lighting', true))).rows[0].id, ids.b)
  await assert.rejects(asRole(ids.staff, `select public.cancel_internal_studio_booking('${ids.a}')`), { code: '42501' })
  await asRole(ids.manager, `select public.cancel_internal_studio_booking('${ids.a}')`)
  assert.equal((await state(ids.staff)).bookings.length, 1)
  assert.equal((await pg.query('select count(*)::int as count from public.company_calendar_events')).rows[0].count, 2)
  console.log('PASS: staff/client/anonymous/inactive role privacy, seven-day 08:00–20:00 seed, closing and recurring hours, idempotency, studio overlap/adjacency, seasonal block, crew acknowledgement, cancellation and unchanged company events')
} finally { await pg.close() }
