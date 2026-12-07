import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import ts from 'typescript'
import { calendarEventPeople } from '../supabase/functions/cg-dynamics-mcp/calendarEventPeople.ts'
import { CG_DYNAMICS_MCP_TOOLS } from '../supabase/functions/cg-dynamics-mcp/toolCatalog.ts'
import { assertToolAllowedInContext, deriveMcpIdempotencyKey } from '../supabase/functions/cg-dynamics-mcp/projectContext.ts'
import { personalCalendarReadback } from '../supabase/functions/cg-dynamics-mcp/calendarMyDay.ts'

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const input = { event_id:id(10),profile_ids:[id(3),id(4)],expected_updated_at:'2027-01-04T08:00:00.123456Z',idempotency_key:id(40) }
const snapshot = { event_id:id(10),updated_at:'2027-01-04T09:00:00.123456Z',editable:true,people:[{id:id(3),full_name:'Editor',is_active:true},{id:id(4),full_name:'Producer',is_active:true}],saved:true,request_id:id(40) }
function actor(rpc,extra={}) { return { profileId:id(1),role:'admin',contextKind:'company_admin',connection:{profileId:id(1)},supabase:{rpc},...extra } }

test('actual frontend RPC helpers reject false saves and distinguish definite revision refusal from uncertain transport',async()=>{
  const code=ts.transpileModule(readFileSync('src/lib/calendarPeople.ts','utf8').replace(/^import[^\n]*\n/gm,''),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  let response={data:snapshot,error:null};const calls=[];const exports={}
  new Function('exports','supabase','listPlannerAssignmentDirectory',code)(exports,{rpc:async(...args)=>{calls.push(args);if(response instanceof Error)throw response;return response}},async()=>({data:[],error:null}))
  const attempt={eventId:id(10),profileIds:[id(3),id(4)],expectedUpdatedAt:input.expected_updated_at,requestId:id(40)}
  assert.equal((await exports.saveCalendarPeople(attempt)).data.request_id,id(40))
  assert.equal(calls[0][1].p_expected_updated_at,input.expected_updated_at)
  for(const data of [null,{...snapshot,event_id:id(99)},{...snapshot,people:[]},{...snapshot,request_id:id(99)},{...snapshot,saved:false}]) {
    response={data,error:null};assert.equal((await exports.saveCalendarPeople(attempt)).data,null)
  }
  response={data:null,error:{code:'40001',message:'PRIVATE'}}
  const stale=await exports.saveCalendarPeople(attempt);assert.equal(stale.rejected,true);assert.doesNotMatch(stale.error,/PRIVATE/)
  response=Error('PRIVATE');const lost=await exports.saveCalendarPeople(attempt);assert.equal(lost.data,null);assert.notEqual(lost.rejected,true)
  assert.deepEqual((await exports.readCalendarPeople(id(10))).data,null)
  response={data:{...snapshot,receipt:snapshot},error:null};assert.equal((await exports.readCalendarPeople(id(10),id(40))).data.receipt.request_id,id(40))
})

test('calendar people connector sends exact identities and ordered staff IDs; client and non-manager writes cannot query',async()=>{
  const calls=[]
  const staff=actor(async(...args)=>{calls.push(args);return {data:snapshot,error:null}})
  assert.equal((await calendarEventPeople(staff,input,true)).saved,true)
  assert.deepEqual(calls[0],['mcp_calendar_event_people',{p_actor:id(1),p_principal:id(1),p_context:'company_admin',p_event_id:id(10),p_profile_ids:[id(3),id(4)],p_expected_updated_at:input.expected_updated_at,p_request_id:id(40)}])
  for (const extra of [{contextKind:'client'},{role:'staff',contextKind:'staff'},{role:'client'}]) {
    assert.ok((await calendarEventPeople({...staff,...extra},input,true)).error)
  }
  assert.equal(calls.length,1)
})

test('invalid, duplicate, ambiguous and oversized staff input cannot submit; empty explicitly clears',async()=>{
  let calls=0
  const staff=actor(async()=>{calls++;return {data:{...snapshot,people:[]},error:null}})
  for(const change of [{profile_ids:['Frank']},{profile_ids:[id(3),id(3)]},{profile_ids:null},{profile_ids:Array.from({length:33},(_,i)=>id(i+100))},{expected_updated_at:'04/01/2027'},{idempotency_key:'new key'},{event_id:'meeting title'}]) {
    assert.ok((await calendarEventPeople(staff,{...input,...change},true)).error)
  }
  assert.equal(calls,0)
  assert.equal((await calendarEventPeople(staff,{...input,profile_ids:[]},true)).saved,true)
})

test('foreign/null/mismatched receipts, transport and revision failures never become successful saves',async()=>{
  for(const data of [null,{...snapshot,event_id:id(99)},{...snapshot,saved:false},{...snapshot,request_id:id(99)},{...snapshot,people:[{id:id(99),full_name:'Wrong person',is_active:true}]},{...snapshot,people:null}]) {
    assert.ok((await calendarEventPeople(actor(async()=>({data,error:null})),input,true)).error)
  }
  assert.equal((await calendarEventPeople(actor(async()=>({data:null,error:{code:'40001',message:'PRIVATE'}})),input,true)).error,'CALENDAR_REVISION_CHANGED')
  const failed=await calendarEventPeople(actor(async()=>{throw Error('PRIVATE')}),input,true)
  assert.ok(failed.error);assert.doesNotMatch(JSON.stringify(failed),/PRIVATE/)
})

test('uncertain write readback resolves original caller-scoped key and returns current state separately from receipt',async()=>{
  let args
  const requestId=await deriveMcpIdempotencyKey(id(1),'set_calendar_event_people','shoot-crew-jan4')
  const receipt={...snapshot,request_id:requestId}
  const result=await calendarEventPeople(actor(async(_name,value)=>{args=value;return {data:{...snapshot,receipt},error:null}}),{event_id:id(10),check_request_key:'shoot-crew-jan4'},false)
  assert.equal(args.p_request_id,requestId)
  assert.equal(result.receipt.request_id,requestId)
  assert.equal(args.p_profile_ids,undefined)
  for(const bad of [{...receipt,event_id:id(99)},{...receipt,request_id:id(99)},{...receipt,saved:false},{...receipt,people:null}]) {
    assert.equal((await calendarEventPeople(actor(async()=>({data:{...snapshot,receipt:bad},error:null})),{event_id:id(10),check_request_key:'shoot-crew-jan4'},false)).error,'CALENDAR_PEOPLE_RECEIPT_INVALID')
  }
})

test('missing calendar backend is a release blocker, never a submitted assignment',async()=>{
  for(const code of ['PGRST202','42883']) {
    const result=await calendarEventPeople(actor(async()=>({data:null,error:{code}})),input,true)
    assert.equal(result.error,'CALENDAR_PEOPLE_NOT_RELEASED')
    assert.match(result.message,/No assignment was submitted/)
    assert.notEqual(result.saved,true)
  }
})

test('catalogue and context guards expose a scoped two-step workflow with durable replay, no client tool',()=>{
  for(const name of ['get_calendar_event_people','set_calendar_event_people']) {
    assert.equal(assertToolAllowedInContext(name,'client').allowed,false)
    assert.equal(assertToolAllowedInContext(name,'staff').allowed,true)
  }
  const tool=CG_DYNAMICS_MCP_TOOLS.find(t=>t.name==='set_calendar_event_people')
  assert.equal(tool.annotations.readOnlyHint,false)
  assert.equal(tool.inputSchema.properties.profile_ids.maxItems,32)
  assert.match(tool.description,/partial completion/)
  const router=readFileSync('supabase/functions/cg-dynamics-mcp/index.ts','utf8')
  assert.match(router.slice(router.indexOf('const WRITE_TOOLS'),router.indexOf('const toolHandlers')),/set_calendar_event_people/g)
  assert.match(router.slice(router.indexOf('const CANONICAL_RECEIPT_REPLAY_TOOLS'),router.indexOf('const toolHandlers')),/set_calendar_event_people/)
})

test('actual isolated PostgreSQL: roles, atomic multi-person save, revisions, retry receipts and source boundaries', {skip:!process.env.CG_LOCAL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(pathToFileURL(process.env.CG_LOCAL_PGLITE_MODULE).href)
  const db=await PGlite.create()
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
      create function auth.role() returns text language sql stable as $$select current_setting('test.authrole',true)$$;
      grant usage on schema auth,public to anon,authenticated,service_role;
      create table public.profiles(id uuid primary key,full_name text,role text,is_active boolean);
      create table public.company_calendar_events(id uuid primary key,title text,event_type text default 'shoot',start_at timestamptz default now(),status text default 'planned',notes text default 'Preserved',assigned_to_name text default 'Legacy lead',client_visible boolean default false,updated_at timestamptz default now(),microsoft_event_id text,microsoft_calendar_id text,microsoft_source_type text,superseded_by_event_id uuid,microsoft_source_removed_at timestamptz);
      alter table company_calendar_events enable row level security;
      grant select on company_calendar_events to authenticated;
      create policy staff_read on company_calendar_events for select to authenticated using (exists(select 1 from profiles where id=auth.uid() and is_active and role in ('admin','manager','staff','team')));
      grant select on profiles to authenticated;`)
    for(const [n,name,role,active] of [[1,'Admin','admin',true],[2,'Manager','manager',true],[3,'Editor','staff',true],[4,'Producer','team',true],[5,'Inactive','staff',false],[6,'Client','client',true],[7,null,'team',true],[8,'Other staff','staff',true]]) await db.query('insert into profiles values($1,$2,$3,$4)',[id(n),name,role,active])
    for(let n=10;n<18;n++) await db.query("insert into company_calendar_events(id,title) values($1,'Existing native event')",[id(n)])
    await db.exec(`update company_calendar_events set microsoft_event_id='outlook',microsoft_calendar_id='calendar' where id='${id(11)}';
      update company_calendar_events set event_type='content_run' where id='${id(12)}';update company_calendar_events set status='cancelled' where id='${id(13)}';
      update company_calendar_events set superseded_by_event_id='${id(10)}' where id='${id(14)}';update company_calendar_events set microsoft_source_removed_at=now() where id='${id(15)}';
      update company_calendar_events set microsoft_source_type='outlook_event' where id='${id(16)}';update company_calendar_events set status='completed' where id='${id(17)}';`)
    assert.equal((await db.query("select to_regclass('public.company_calendar_event_assignees') v")).rows[0].v,null,'baseline reproduces missing multi-person model')
    await db.exec(readFileSync('supabase/migrations/20261207085503_calendar_event_people.sql','utf8'))
    async function login(n,role='authenticated') {await db.exec(`reset role;select set_config('test.uid','${n?id(n):''}',false);select set_config('test.authrole','${role}',false);set role ${role}`)}
    async function read(n=10,key=null){return (await db.query('select public.read_company_calendar_event_people($1,$2) result',[id(n),key])).rows[0].result}
    async function save(n,ids,revision,key){return (await db.query('select public.set_company_calendar_event_people($1,$2::uuid[],$3,$4) result',[id(n),ids,revision,key])).rows[0].result}
    await login(1)
    let initial=await read()
    const first=await save(10,[id(3),id(4)],initial.updated_at,id(40))
    assert.deepEqual(first.people.map(p=>p.id),[id(3),id(4)])
    assert.equal(first.saved,true)
    assert.deepEqual(await save(10,[id(3),id(4)],initial.updated_at,id(40)),first,'identical lost-response retry returns ORIGINAL receipt')
    await assert.rejects(save(10,[id(3)],initial.updated_at,id(40)),/different input/)
    await assert.rejects(save(10,[],initial.updated_at,id(41)),/Event changed/)
    assert.equal((await read(10,id(40))).receipt.request_id,id(40))
    for(const people of [[id(99)],[id(5)],[id(6)],[id(7)],[id(3),id(3)],[null]]) await assert.rejects(save(10,people,first.updated_at,crypto.randomUUID()))
    assert.deepEqual((await read()).people.map(p=>p.id),[id(3),id(4)],'all invalid lists roll back without partial clearing')
    for(let n=11;n<18;n++) {const row=await read(n);assert.equal(row.editable,false);await assert.rejects(save(n,[id(3)],row.updated_at,crypto.randomUUID()),/linked source or Content Run/)}
    const preserved=(await db.query('select title,notes,assigned_to_name,client_visible,status,microsoft_event_id from company_calendar_events where id=$1',[id(10)])).rows[0]
    assert.deepEqual(preserved,{title:'Existing native event',notes:'Preserved',assigned_to_name:'Editor; Producer',client_visible:false,status:'planned',microsoft_event_id:null})
    assert.equal(first.previous_lead,'Legacy lead','old display text remains audit evidence')
    await assert.rejects(db.query('insert into company_calendar_event_assignees values($1,$2,3,$3,now())',[id(10),id(8),id(1)]),/permission denied/)
    for(const n of [3,4]) {await login(n);assert.equal((await read()).people.length,2);await assert.rejects(save(10,[],first.updated_at,crypto.randomUUID()),/manager required/)}
    for(const n of [5,6]) {await login(n);await assert.rejects(read(),/access denied/);assert.deepEqual((await db.query('select * from company_calendar_event_assignees')).rows,[])}
    await login(null,'anon');await assert.rejects(read(),/permission denied/)
    await login(2);const second=await save(10,[],first.updated_at,id(42));assert.deepEqual(second.people,[])
    await login(1);assert.equal((await read(10,id(40))).receipt.updated_at,first.updated_at);assert.equal((await read()).updated_at,second.updated_at,'historical receipt is separate from CURRENT event revision')
    await assert.rejects(db.query('select * from calendar_people_internal.receipts'),/permission denied/)
    await login(null,'service_role')
    const bridge=async(actorId,principalId,context,people=null,revision=null,key=null)=> (await db.query('select public.mcp_calendar_event_people($1,$2,$3,$4,$5::uuid[],$6,$7) result',[actorId,principalId,context,id(10),people,revision,key])).rows[0].result
    assert.equal((await bridge(id(3),id(1),'staff')).people.length,0)
    for(const args of [[id(1),id(3),'staff'],[id(3),id(4),'staff'],[id(1),id(1),'client'],[id(2),id(2),'company_admin'],[id(6),id(1),'staff']]) await assert.rejects(bridge(...args),/identity required/)
    const actual=await calendarEventPeople(actor(async(_name,a)=>({data:await bridge(a.p_actor,a.p_principal,a.p_context,a.p_profile_ids,a.p_expected_updated_at,a.p_request_id),error:null})),{...input,expected_updated_at:second.updated_at,idempotency_key:id(43)},true)
    assert.equal(actual.saved,true);assert.deepEqual(actual.people.map(p=>p.id),[id(3),id(4)])
    await login(3)
    const eventRows=(await db.query('select to_jsonb(e) value from company_calendar_events e where id=$1',[id(10)])).rows.map(row=>row.value)
    const recipient=await personalCalendarReadback(eventRows,id(3),'Renamed editor',async(ids,from,to)=>({data:(await db.query('select event_id,profile_id from company_calendar_event_assignees where event_id=any($1::uuid[]) order by event_id,profile_id limit $2 offset $3',[ids,to-from+1,from])).rows,error:null}))
    assert.equal(recipient.assigned_calendar_events[0].id,id(10),'actual SQL assignment survives renamed staff display in recipient readback')
    assert.equal(recipient.assigned_calendar_events[0].assignment_basis,'verified_staff')
    await db.exec('reset role')
    await assert.rejects(db.query("update company_calendar_events set assigned_to_name='Unverified overwrite' where id=$1",[id(10)]),/Use event People/)
    assert.equal((await db.query('select count(*)::int n from calendar_people_internal.receipts')).rows[0].n,3)
    for(const role of ['anon','authenticated','service_role']) assert.equal((await db.query("select has_function_privilege($1,'calendar_people_internal.set_people(uuid,uuid,uuid[],timestamptz,uuid)','EXECUTE') v",[role])).rows[0].v,false)
    t.diagnostic('Actual SQL and actual MCP helper integration passed; no production database or provider calls.')
  } finally {await db.close()}
})
