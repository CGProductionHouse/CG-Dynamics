import assert from 'node:assert/strict'
import test from 'node:test'
import { calendarCrewEvidence } from '../src/lib/calendarCrew.ts'
const event=(id,start,end,extra={})=>({id,start_at:`2027-01-04T${start}:00Z`,end_at:end?`2027-01-04T${end}:00Z`:null,all_day:false,status:'confirmed',...extra})
const index=memberships=>({state:'available',error:null,memberships:memberships.map(([event_id,profile_id])=>({event_id,profile_id}))})

test('only shared canonical staff IDs establish an overlap, never matching display names',()=>{
  const events=[event('a','07:00','08:00',{assigned_to_name:'Same name'}),event('b','07:30','08:30',{assigned_to_name:'Same name'})]
  assert.equal(calendarCrewEvidence(events,index([['a','person-a'],['b','person-b']])).overlaps.length,0)
  const result=calendarCrewEvidence(events,index([['a','person-a'],['b','person-a'],['a','person-b'],['b','person-b']]))
  assert.equal(result.overlaps.length,1)
  assert.deepEqual(result.overlaps[0].profileIds,['person-a','person-b'])
})
test('adjacent, cancelled, completed and removed events do not create active assignment warnings',()=>{
  const events=[event('a','07:00','08:00'),event('b','08:00','09:00'),event('c','07:30','08:30',{status:'cancelled'}),event('d','07:30','08:30',{status:'completed'}),event('e','07:30','08:30',{microsoft_source_removed_at:'removed'})]
  assert.equal(calendarCrewEvidence(events,index(events.map(row=>[row.id,'person-a']))).overlaps.length,0)
})
test('missing end and legacy names remain incomplete evidence, not invented availability or definite conflict',()=>{
  const events=[event('a','07:00',null),event('b','07:30','08:30'),event('legacy','07:30','08:30',{assigned_to_name:'A person'})]
  const result=calendarCrewEvidence(events,index([['a','person-a'],['b','person-a']]))
  assert.equal(result.missingEnd,1);assert.equal(result.namedOnly,1);assert.equal(result.unlinked,1);assert.equal(result.overlaps.length,0)
})
test('an event with no linked staff remains incomplete even when it has no legacy name',()=>{
  const result=calendarCrewEvidence([event('unassigned','07:00','08:00')],index([]))
  assert.equal(result.unlinked,1);assert.equal(result.namedOnly,0);assert.equal(result.overlaps.length,0)
})
test('staff selection matches exact membership; unavailable readers cannot return a verified personal zero',()=>{
  const events=[event('a','07:00','08:00'),event('b','07:30','08:30')]
  assert.deepEqual(calendarCrewEvidence(events,index([['a','person-a'],['b','person-b']]),'person-b').filtered.map(row=>row.id),['b'])
  for(const state of ['not_installed','unavailable']){
    const result=calendarCrewEvidence(events,{state,error:'unavailable',memberships:[]},'person-a')
    assert.equal(result.verified,false);assert.deepEqual(result.overlaps,[])
  }
})
test('warning pairs are bounded and read-only; repeated names and reverse input do not alter identity',()=>{
  const events=Array.from({length:10},(_,i)=>event('event-'+i,'07:00','09:00'))
  const before=JSON.stringify(events), result=calendarCrewEvidence(events,index(events.map(row=>[row.id,'person-a'])))
  assert.equal(result.overlaps.length,20);assert.equal(result.more,true)
  assert.equal(JSON.stringify(events),before)
  assert.deepEqual(calendarCrewEvidence([...events].reverse(),index(events.map(row=>[row.id,'person-a']))).overlaps,result.overlaps)
})
