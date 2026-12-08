import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import ts from 'typescript'
import vm from 'node:vm'
import { calendarEventHref, isCalendarEventId } from '../src/lib/calendarEventLink.ts'

const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const read=p=>readFileSync(p,'utf8')
test('existing worker and service worker retain the exact calendar link through a simulated push click',async()=>{
  const worker=read('supabase/functions/background-worker/index.ts')
  const safeSource=worker.slice(worker.indexOf('function safePushLink('),worker.indexOf('\nasync function runWebPushDelivery('))
  const safeCode=ts.transpileModule(safeSource,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText
  const safeLink=new Function(safeCode+';return safePushLink')()
  const link=calendarEventHref(id(10)),handlers=new Map(),navigated=[]
  let shown
  vm.runInNewContext(read('public/sw.js'),{URL,self:{
    location:{origin:'https://fixture.example'},addEventListener:(name,handler)=>handlers.set(name,handler),
    registration:{showNotification:async(title,options)=>{shown={title,...options}}},
    clients:{matchAll:async()=>[{url:'https://fixture.example/admin/work',navigate:async url=>navigated.push(url),focus:async()=>{}}]},
  }})
  let completion
  handlers.get('push')({data:{json:()=>({notificationId:id(40),title:'Your calendar assignment changed',body:'Open CG Calendar for the current details.',url:safeLink(link)})},waitUntil:promise=>completion=promise})
  await completion
  assert.equal(shown.data.url,link);assert.equal(shown.tag,'cg-dynamics:'+id(40))
  handlers.get('notificationclick')({notification:{data:shown.data,close(){}},waitUntil:promise=>completion=promise})
  await completion;assert.deepEqual(navigated,['https://fixture.example'+link])
})

test('exact calendar links preserve one event and reject malformed or executable IDs',()=>{
  assert.equal(calendarEventHref(id(10)),`/admin/cg-calendar?event=${id(10)}`)
  for(const value of ['javascript:alert(1)','../admin','Frank',null,'']) assert.equal(isCalendarEventId(value),false)
  const exports={}
  const code=ts.transpileModule(read('src/lib/notifications.ts').replace(/^import[^\n]*\n/gm,''),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  new Function('exports','supabase','calendarEventHref','isCalendarEventId',code)(exports,{},calendarEventHref,isCalendarEventId)
  assert.equal(exports.safeNotificationLink({entity_type:'calendar_event',entity_id:id(10),link:'https://bad.example/'}),calendarEventHref(id(10)),'canonical exact event overrides supplied path')
  assert.equal(exports.safeNotificationLink({entity_type:'calendar_event',entity_id:'bad',link:'//bad.example/'}),null)
})

test('actual isolated SQL: canonical recipient delta → notification → existing durable outbox', {skip:!process.env.CG_LOCAL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(pathToFileURL(process.env.CG_LOCAL_PGLITE_MODULE).href)
  const db=await PGlite.create()
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
      create function auth.role() returns text language sql stable as $$select current_setting('test.authrole',true)$$;
      grant usage on schema auth,public to anon,authenticated,service_role;
      create table profiles(id uuid primary key,full_name text,role text,is_active boolean);
      grant select on profiles to authenticated;
      create table company_calendar_events(id uuid primary key,title text,event_type text default 'shoot',start_at timestamptz default now(),end_at timestamptz,all_day boolean default false,location text,status text default 'planned',notes text,assigned_to_name text,client_visible boolean default false,updated_at timestamptz default now(),microsoft_event_id text,microsoft_calendar_id text,microsoft_source_type text,superseded_by_event_id uuid,microsoft_source_removed_at timestamptz);
      grant select on company_calendar_events to authenticated;
    `)
    for(const [n,role,active] of [[1,'admin',true],[2,'staff',true],[3,'team',true],[4,'client',true],[5,'staff',false],[6,'staff',true]]) await db.query('insert into profiles values($1,$2,$3,$4)',[id(n),'Private name '+n,role,active])
    await db.exec(read('supabase/migrations/20260731100000_assistant_notifications.sql'))
    await db.exec(`alter table notifications add column dedupe_key text;
      create unique index notification_dedupe on notifications(user_id,dedupe_key) where dedupe_key is not null;
      grant select on notifications to authenticated;
      create table web_push_subscriptions(id uuid primary key,user_id uuid,is_active boolean default true,expires_at timestamptz);
      create table web_push_deliveries(id uuid primary key default gen_random_uuid(),notification_id uuid references notifications(id),subscription_id uuid,user_id uuid,status text default 'queued',unique(notification_id,subscription_id));
      create table background_jobs(id uuid primary key default gen_random_uuid(),job_type text,payload jsonb,requested_by uuid,requested_by_name text,idempotency_key text unique,max_attempts int);
    `)
    const push=read('supabase/migrations/20260804070651_iphone_web_push_notifications.sql')
    await db.exec(push.slice(push.indexOf('create or replace function public.queue_notification_web_push()'),push.indexOf('create or replace function public.generate_due_assistant_notifications()')))
    for(const [n,user,active,expires] of [[20,2,true,null],[21,2,true,null],[22,3,false,null],[23,3,true,'2000-01-01'],[24,4,true,null]]) await db.query('insert into web_push_subscriptions values($1,$2,$3,$4)',[id(n),id(user),active,expires])
    for(const n of [10,11,12])await db.query("insert into company_calendar_events(id,title,notes) values($1,'PRIVATE CLIENT SHOOT','PRIVATE NOTES')",[id(n)])
    await db.exec(read('supabase/migrations/20261207200223_calendar_event_people.sql'))
    const revision=async n=>(await db.query('select updated_at::text v from company_calendar_events where id=$1',[id(n)])).rows[0].v
    const save=async(n,people,key=crypto.randomUUID())=>(await db.query('select public.set_company_calendar_event_people($1,$2::uuid[],$3,$4) v',[id(n),people.map(id),await revision(n),key])).rows[0].v
    const count=async table=>(await db.query(`select count(*)::int n from ${table}`)).rows[0].n
    await db.exec(`select set_config('test.uid','${id(1)}',false)`)
    await save(12,[2,3]);assert.equal(await count('notifications'),0,'baseline proves people saves create no notifications/outbox')
    await db.exec(read('supabase/migrations/20261207200307_calendar_people_notifications.sql'))
    const rev=await revision(10),key=id(40)
    const first=(await db.query('select public.set_company_calendar_event_people($1,$2::uuid[],$3,$4) v',[id(10),[id(2),id(3)],rev,key])).rows[0].v
    assert.equal(await count('notifications'),2)
    assert.equal(await count('web_push_deliveries'),2,'one notification fans out to each active device; inactive/expired/client devices excluded')
    assert.equal(await count('background_jobs'),1,'existing outbox schedules only subscribed staff, not a new transport')
    assert.equal((await db.query("select count(*)::int n from web_push_deliveries where status='queued'")).rows[0].n,2,'queued is not provider sent or phone-delivered')
    await db.query('select public.set_company_calendar_event_people($1,$2::uuid[],$3,$4)',[id(10),[id(2),id(3)],rev,key])
    assert.equal(await count('notifications'),2,'lost-response retry replays receipt, not delivery')
    await save(10,[3,2]);assert.equal(await count('notifications'),2,'same people or reorder does not notify again')
    await save(10,[3,6]);assert.equal(await count('notifications'),4,'only removed2 and added6 receive delta')
    assert.equal(await count('web_push_deliveries'),4)
    const notices=(await db.query('select * from notifications')).rows
    for(const notice of notices){assert.equal(notice.entity_id,id(10));assert.equal(notice.link,calendarEventHref(id(10)));assert.doesNotMatch(notice.title+' '+notice.body,/PRIVATE|Private name|2027|Producer/)}
    await db.exec(`set role authenticated;select set_config('test.uid','${id(2)}',false)`)
    assert.equal(await count('notifications'),2,'staff recipient reads only own notices')
    await assert.rejects(db.query("insert into notifications(user_id,type,title) values($1,'calendar_assignment','fake')",[id(3)]),/permission denied/)
    await assert.rejects(db.query('select * from calendar_people_internal.receipts'),/permission denied/)
    await db.exec(`select set_config('test.uid','${id(4)}',false)`);assert.equal(await count('notifications'),0,'client cannot read staff notices')
    await db.exec('reset role')
    let total=await count('notifications')
    await db.exec(`update company_calendar_events set notes='DIFFERENT PRIVATE NOTES',updated_at=clock_timestamp() where id='${id(10)}'`)
    assert.equal(await count('notifications'),total,'internal notes and people display refresh do not fan out')
    await db.exec(`update company_calendar_events set start_at=start_at+interval '1 hour',updated_at=clock_timestamp() where id='${id(10)}'`)
    assert.equal(await count('notifications'),total+2,'reschedule targets current exact members only')
    total=await count('notifications')
    await db.exec(`update company_calendar_events set start_at=start_at where id='${id(10)}'`);assert.equal(await count('notifications'),total,'identical provider retry produces no notice')
    await db.exec(`update company_calendar_events set status='cancelled' where id='${id(10)}'`)
    assert.equal(await count('notifications'),total+2)
    assert.equal((await db.query("select count(*)::int n from notifications where title='An assigned event was cancelled'")).rows[0].n,2)
    total=await count('notifications')
    await db.exec(`update company_calendar_events set microsoft_event_id='source' where id='${id(12)}';update company_calendar_events set title='Microsoft changed title' where id='${id(12)}'`)
    assert.equal(await count('notifications'),total,'Microsoft source updates cannot produce duplicate native notices')
    await db.exec(`update company_calendar_events set microsoft_event_id=null,event_type='content_run' where id='${id(12)}';update company_calendar_events set title='Crew changed title' where id='${id(12)}'`)
    assert.equal(await count('notifications'),total,'Content Run crew retains existing notification authority')
    await db.exec(`select set_config('test.uid','${id(1)}',false)`)
    await assert.rejects(save(10,[2]),/linked source or Content Run/)
    await assert.rejects(save(11,[4]),/exact active staff/)
    await assert.rejects(save(11,[5]),/exact active staff/)
    const beforeFailure=await count('notifications')
    // Existing transport queuing failure rolls back both membership and receipt.
    await db.exec(`alter table background_jobs add constraint reject_fixture_job check(false) not valid`)
    await assert.rejects(save(11,[2]),/reject_fixture_job/)
    assert.equal((await db.query('select count(*)::int n from company_calendar_event_assignees where event_id=$1',[id(11)])).rows[0].n,0)
    assert.equal(await count('notifications'),beforeFailure)
    await db.exec('alter table background_jobs drop constraint reject_fixture_job')
    for(const role of ['anon','authenticated','service_role'])assert.equal((await db.query("select has_function_privilege($1,'calendar_people_internal.notify_people_change()','EXECUTE') v",[role])).rows[0].v,false)
    t.diagnostic('Actual migration + existing notification SQL/outbox executed locally; no worker/provider dispatch or real staff notifications.')
    assert.equal(first.saved,true)
  }finally{await db.close()}
})
