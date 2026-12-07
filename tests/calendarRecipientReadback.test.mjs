import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { createClient } from '@supabase/supabase-js'
import { readCalendarMembershipIndex, calendarAssignmentBasis } from '../supabase/functions/_shared/calendarRecipients.ts'
import { personalCalendarReadback } from '../supabase/functions/cg-dynamics-mcp/calendarMyDay.ts'
import { cgDate, cgDatePlusDays, cgDayBounds, CG_TIMEZONE } from '../supabase/functions/cg-dynamics-mcp/cgTime.ts'
import { CALENDAR_MICROSOFT_FIELDS } from '../supabase/functions/cg-dynamics-mcp/microsoftSourceFields.ts'

const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
let server,getMyDayContext
before(async()=>{
  server=await createServer({root:process.cwd(),configFile:false,server:{hmr:false},optimizeDeps:{noDiscovery:true,include:[]},define:{
    'import.meta.env.VITE_SUPABASE_URL':JSON.stringify('http://127.0.0.1:1'),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY':JSON.stringify('synthetic-local-key'),
  }})
  ;({getMyDayContext}=await server.ssrLoadModule('/src/lib/workforceMyDay.ts'))
})
after(async()=>{await server?.close()})
const profile={id:id(1),full_name:'Camera operator',role:'team'}
const now=new Date('2027-01-04T08:30:00+02:00')
const event=(n,extra={})=>({id:id(n),title:'Confirmed shoot',event_type:'shoot',start_at:'2027-01-04T09:00:00+02:00',end_at:'2027-01-04T10:00:00+02:00',all_day:false,status:'confirmed',assigned_to_name:'Camera operator; Producer',client_name:null,...extra})

test('actual My Day must retain a two-person event for its exact staff recipient',async()=>{
  const input={tasks:[],clients:[],deliverables:[],events:[event(10)],calendarAssignments:{state:'available',memberships:[{event_id:id(10),profile_id:id(1)},{event_id:id(10),profile_id:id(2)}],error:null}}
  const result=await getMyDayContext(profile,now,input)
  assert.deepEqual(result.events.map(e=>e.eventId),[id(10)])
  assert.equal(result.events[0].calendarAssignment,'verified_staff')
  assert.match(result.events[0].statusLabel,/Assigned to you/)
})

test('canonical IDs override stale display and identical names; legacy text is never split into guessed ownership',async()=>{
  const index={state:'available',memberships:[{event_id:id(10),profile_id:id(2)}],error:null}
  assert.equal(calendarAssignmentBasis(event(10,{assigned_to_name:'Camera operator'}),index,profile.id,profile.full_name),null)
  assert.equal(calendarAssignmentBasis(event(10),index,id(2),'Renamed producer'),'verified_staff')
  assert.equal(calendarAssignmentBasis(event(11),index,profile.id,profile.full_name),null)
  const legacy=calendarAssignmentBasis(event(11,{assigned_to_name:'  CAMERA OPERATOR '}),index,profile.id,profile.full_name)
  assert.equal(legacy,'legacy_name')
  const result=await getMyDayContext(profile,now,{tasks:[],clients:[],deliverables:[],events:[event(10,{assigned_to_name:'Camera operator'}),event(11,{assigned_to_name:null})],calendarAssignments:index})
  assert.deepEqual(result.events,[])
  assert.deepEqual(result.companyCalendarContext.map(e=>e.eventId),[id(11)])
  assert.equal(result.companyCalendarContext[0].calendarAssignment,'company_context')
  assert.match(result.companyCalendarContext[0].statusLabel,/Company calendar/)
  assert.equal(result.summary.currentTask,null);assert.equal(result.summary.nextTask,null)
  assert.deepEqual(result.dueToday,[],'unassigned company context cannot inflate personal work or capacity')
})

test('cancelled, completed, superseded or source-removed events cannot become personal assignments',()=>{
  const index={state:'available',memberships:[{event_id:id(10),profile_id:profile.id}],error:null}
  for(const extra of [{status:'cancelled'},{status:'completed'},{superseded_by_event_id:id(11)},{microsoft_source_removed_at:'2027-01-03T08:00:00Z'}]) {
    assert.equal(calendarAssignmentBasis(event(10,extra),index,profile.id,profile.full_name),null)
  }
})

test('unavailable recipient evidence is visible incomplete coverage, not inherited company work or verified zero',async()=>{
  const index={state:'unavailable',memberships:[],error:'Personal calendar ownership unavailable'}
  const result=await getMyDayContext(profile,now,{tasks:[],clients:[],deliverables:[],events:[event(10,{assigned_to_name:profile.full_name})],calendarAssignments:index})
  assert.deepEqual(result.events,[])
  assert.ok(result.diagnostics.errors.includes(index.error))
  assert.equal(result.diagnostics.calendarAssignmentsIncomplete,true)
  const failed=await personalCalendarReadback([event(10)],profile.id,profile.full_name,async()=>({data:null,error:{code:'42501'}}))
  assert.equal(failed.calendar_assignment_status.state,'unavailable');assert.deepEqual(failed.assigned_calendar_events,[]);assert.ok(failed.error)
})

test('missing schema permits only explicitly labelled legacy reads; transport/unknown-schema failures do not fall back',async()=>{
  for(const code of ['42P01','PGRST205']) {
    const result=await personalCalendarReadback([event(10,{assigned_to_name:profile.full_name})],profile.id,profile.full_name,async()=>({data:null,error:{code}}))
    assert.equal(result.calendar_assignment_status.state,'not_installed')
    assert.equal(result.assigned_calendar_events[0].assignment_basis,'legacy_name')
    assert.ok(result.error)
  }
  for(const read of [async()=>{throw Error('PRIVATE')},async()=>({data:null,error:{code:'PGRST000'}})]) {
    const result=await personalCalendarReadback([event(10,{assigned_to_name:profile.full_name})],profile.id,profile.full_name,read)
    assert.deepEqual(result.assigned_calendar_events,[]);assert.ok(result.error);assert.doesNotMatch(JSON.stringify(result),/PRIVATE/)
  }
})

test('recipient reader consumes all250-row pages with exact-ID chunks and refuses repeated/foreign/excess membership',async()=>{
  const ids=Array.from({length:9},(_,i)=>id(i+10))
  const rows=ids.flatMap(event_id=>Array.from({length:32},(_,i)=>({event_id,profile_id:id(i+100)})))
  const calls=[]
  const read=await readCalendarMembershipIndex(ids,async(chunk,from,to)=>{calls.push([chunk,from,to]);return {data:rows.slice(from,to+1),error:null}})
  assert.equal(read.state,'available');assert.equal(read.memberships.length,288);assert.equal(calls.length,2)
  assert.deepEqual(calls.map(c=>c.slice(1)),[[0,249],[250,499]])
  const chunks=[]
  await readCalendarMembershipIndex(Array.from({length:101},(_,i)=>id(i+10)),async(chunk)=>{chunks.push(chunk);return {data:[],error:null}})
  assert.deepEqual(chunks.map(c=>c.length),[100,1])
  for(const bad of [[rows[0],rows[0]],[{...rows[0],event_id:id(99)}],[{...rows[0],profile_id:'unknown'}],Array.from({length:33},(_,i)=>({event_id:id(10),profile_id:id(i+100)})),null]) {
    assert.equal((await readCalendarMembershipIndex([id(10)],async()=>({data:bad,error:null}))).state,'unavailable')
  }
  const partial=await readCalendarMembershipIndex(ids,async(_ids,from)=>from===0?{data:rows.slice(0,250),error:null}:{data:null,error:{code:'42P01'}})
  assert.equal(partial.state,'unavailable');assert.deepEqual(partial.memberships,[],'later-page loss cannot downgrade known canonical evidence to legacy')
})

test('invalid event identity or malformed event read cannot query membership; cap remains explicit',async()=>{
  let calls=0;const reader=async()=>{calls++;return {data:[],error:null}}
  for(const rows of [null,[event(10),event(10)],[{id:id(10),title:'Missing date'}]]) assert.ok((await personalCalendarReadback(rows,profile.id,profile.full_name,reader)).error)
  assert.equal(calls,0)
  assert.equal((await readCalendarMembershipIndex(['guessed-id'],reader)).state,'unavailable');assert.equal(calls,0)
  const capped=await personalCalendarReadback(Array.from({length:501},(_,i)=>event(i+10,{assigned_to_name:null})),profile.id,profile.full_name,reader)
  assert.equal(capped.calendar_assignment_status.event_range_complete,false);assert.ok(capped.error)
})

test('actual MCP My Day + SDK reads SAST overlap, source guards and exact recipient IDs while preserving company context',async()=>{
  const source=readFileSync('supabase/functions/cg-dynamics-mcp/index.ts','utf8')
  const a=source.indexOf('const handleGetMyDay:'),b=source.indexOf('const handleListMyTasks:',a)
  const code=ts.transpileModule(source.slice(a,b),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText
  const FrozenDate=class extends Date {constructor(...args){super(...(args.length?args:[now]))}}
  const handler=new Function('Date','cgDate','cgDatePlusDays','cgDayBounds','CG_TIMEZONE','CALENDAR_MICROSOFT_FIELDS','MY_DAY_DELIVERABLE_SELECT','ACTIVE_TASK_STATES','listOwnedPlannerTasks','withSourceLinkage','flattenDeliverableClient','personalCalendarReadback',code+';return handleGetMyDay')(FrozenDate,cgDate,cgDatePlusDays,cgDayBounds,CG_TIMEZONE,CALENDAR_MICROSOFT_FIELDS,'id',[],async()=>({data:[],error:null}),x=>x,x=>x,personalCalendarReadback)
  const requests=[]
  const rows=[event(10),event(11,{assigned_to_name:'Different staff'}),event(12,{assigned_to_name:profile.full_name}),event(13,{assigned_to_name:null})]
  const client=createClient('https://fixture.invalid','synthetic-local-key',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(url)=>{
    const u=new URL(url);requests.push(u)
    const data=u.pathname.endsWith('/company_calendar_events')?rows:u.pathname.endsWith('/company_calendar_event_assignees')?[{event_id:id(10),profile_id:profile.id},{event_id:id(10),profile_id:id(2)},{event_id:id(11),profile_id:id(2)}]:[]
    return new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}})
  }}})
  const result=await handler({profileId:profile.id,fullName:profile.full_name,supabase:client})
  assert.deepEqual(result.assigned_calendar_events.map(e=>e.id),[id(10),id(12)])
  assert.deepEqual(result.assigned_calendar_events.map(e=>e.assignment_basis),['verified_staff','legacy_name'])
  assert.equal(result.calendar_events.length,4);assert.match(result.calendar_scope,/Company calendar context/);assert.deepEqual(result.errors,[])
  const q=requests.find(u=>u.pathname.endsWith('/company_calendar_events')).searchParams
  assert.equal(q.get('start_at'),'lt.2027-01-06T00:00:00+02:00')
  assert.equal(q.get('or'),'(end_at.gt.2027-01-04T00:00:00+02:00,and(end_at.is.null,start_at.gte.2027-01-04T00:00:00+02:00))')
  assert.deepEqual(q.getAll('status'),['neq.cancelled','neq.completed'])
  assert.equal(q.get('superseded_by_event_id'),'is.null');assert.equal(q.get('microsoft_source_removed_at'),'is.null')
  assert.equal(q.get('limit'),'501');assert.equal(q.get('order'),'start_at.asc,id.asc')
  const people=requests.find(u=>u.pathname.endsWith('/company_calendar_event_assignees')).searchParams
  assert.ok(people.get('event_id').includes(id(10)));assert.equal(people.get('order'),'event_id.asc,profile_id.asc')
})
