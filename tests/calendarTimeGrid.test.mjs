import assert from 'node:assert/strict'
import test from 'node:test'
import { calendarDateRange, calendarEventOnDay, isCalendarDate, layoutCalendarDay } from '../src/lib/calendarTimeGrid.ts'

const event=(id,start,end,all_day=false)=>({id,start_at:start,end_at:end,all_day})

test('valid dates reject empty, impossible/leap, incomplete and out-of-range values',()=>{
  for(const value of ['', '2027-02-29','2026-04-31','2027-1-01','1899-12-31','10000-01-01']) assert.equal(isCalendarDate(value),false,value)
  assert.equal(isCalendarDate('2028-02-29'),true)
})
test('work week reads the complete Monday to exclusive Saturday range across month/year',()=>{
  assert.deepEqual(calendarDateRange('workweek','2027-01','2027-01-01'),{start:'2026-12-28',end:'2027-01-02',dates:['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01']})
  assert.equal(calendarDateRange('workweek','2027-01','2027-01-03').start,'2026-12-28')
  assert.equal(calendarDateRange('week','2027-01','2027-01-03').end,'2027-01-04')
})
test('month, agenda and day use exact exclusive endpoints; stale focus cannot select another month',()=>{
  assert.equal(calendarDateRange('calendar','2028-02','2028-02-10').dates.length,29)
  assert.equal(calendarDateRange('agenda','2027-12','2027-12-10').end,'2028-01-01')
  assert.deepEqual(calendarDateRange('day','2027-01','2026-12-31'),{start:'2027-01-01',end:'2027-01-02',dates:['2027-01-01']})
})
test('midnight/all-day boundaries remain exclusive in SAST, including cross-month events',()=>{
  const row=event('all','2026-12-31T22:00:00Z','2027-01-01T22:00:00Z',true)
  assert.equal(calendarEventOnDay(row,'2026-12-31'),false)
  assert.equal(calendarEventOnDay(row,'2027-01-01'),true)
  assert.equal(calendarEventOnDay(row,'2027-01-02'),false)
  assert.deepEqual(layoutCalendarDay([row],'2027-01-01'),[])
})
test('time layout clips overnight events without changing source timestamps',()=>{
  const row=event('overnight','2026-12-31T21:30:00Z','2026-12-31T23:30:00Z'), before=JSON.stringify(row)
  const dec=layoutCalendarDay([row],'2026-12-31')[0], jan=layoutCalendarDay([row],'2027-01-01')[0]
  assert.deepEqual([dec.start,dec.end],[1410,1440])
  assert.deepEqual([jan.start,jan.end],[0,90])
  assert.equal(JSON.stringify(row),before)
})
test('overlaps occupy separate columns; adjacent sessions reuse the full width',()=>{
  const rows=[event('a','2027-01-04T07:00:00Z','2027-01-04T09:00:00Z'),event('b','2027-01-04T08:00:00Z','2027-01-04T10:00:00Z'),event('c','2027-01-04T10:00:00Z','2027-01-04T11:00:00Z')]
  const layout=layoutCalendarDay(rows,'2027-01-04')
  assert.deepEqual(layout.map(r=>[r.event.id,r.column,r.columns]),[['a',0,2],['b',1,2],['c',0,1]])
  assert.deepEqual(layoutCalendarDay([...rows].reverse(),'2027-01-04'),layout,'ordering is deterministic by durable IDs, never title')
})
test('invalid/reversed intervals are skipped; absent end retains existing one-hour visual convention',()=>{
  const rows=[event('bad','invalid',null),event('reverse','2027-01-04T09:00:00Z','2027-01-04T08:00:00Z'),event('unknown','2027-01-04T07:00:00Z',null)]
  assert.deepEqual(layoutCalendarDay(rows,'2027-01-04').map(r=>[r.event.id,r.start,r.end]),[['unknown',540,600]])
})
test('short adjacent bookings remain independently clickable when cards have a minimum hit height',()=>{
  const rows=[event('short-a','2027-01-04T07:00:00Z','2027-01-04T07:05:00Z'),event('short-b','2027-01-04T07:05:00Z','2027-01-04T07:10:00Z')]
  const layout=layoutCalendarDay(rows,'2027-01-04',35)
  assert.deepEqual(layout.map(r=>[r.event.id,r.column,r.columns,r.start,r.end]),[['short-a',0,2,540,545],['short-b',1,2,545,550]])
})
