import assert from 'node:assert/strict'
import { test } from 'node:test'
import { studioSlots } from '../src/lib/studioBookingSlots.ts'

const day = '2026-12-07'
const hours = { opens_at: '09:00:00', closes_at: '13:00:00' }
const now = Date.parse(day + 'T08:00:00+02:00')
const open = (duration, busy = [], asOf = now) => studioSlots(day, hours, busy, duration, asOf).filter(x => x.available).map(x => x.time)
const clash = { starts_at: day + 'T10:00:00+02:00', ends_at: day + 'T11:00:00+02:00' }

test('each staffed weekday shows its own Johannesburg hourly slot grid', () => {
  assert.deepEqual(open(1), ['09:00', '10:00', '11:00', '12:00'])
  assert.deepEqual(studioSlots(day, null, [], 1, now), [])
})
test('adjacent bookings are open and a two-hour overlap is not', () => {
  assert.deepEqual(open(1, [clash]), ['09:00', '11:00', '12:00'])
  assert.deepEqual(open(2, [clash]), ['11:00'])
})
test('past starts, oversize durations and unknown hours fail closed', () => {
  assert.deepEqual(open(1, [], Date.parse(day + 'T11:00:00+02:00')), ['12:00'])
  assert.deepEqual(open(3), ['09:00', '10:00'])
  assert.deepEqual(open(4), [])
})
test('previous Christmas intervals occupy only their actual hours', () => {
  const seasonal = { starts_at: day + 'T10:30:00+02:00', ends_at: day + 'T12:00:00+02:00' }
  assert.deepEqual(open(1, [seasonal]), ['09:00', '12:00'])
})
