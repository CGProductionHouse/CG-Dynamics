// Actual CG Calendar; synthetic data/auth only. No external requests or live writes.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
if (!process.env.CG_PLAYWRIGHT_MODULE) throw Error('Local Playwright module required')
const { chromium } = await import(pathToFileURL(process.env.CG_PLAYWRIGHT_MODULE).href)
if(process.argv.includes('--all')){
  for(const mode of ['timed','crew','controls','base']) execFileSync(process.execPath,['--max-old-space-size=768',fileURLToPath(import.meta.url)],{env:{...process.env,CG_CALENDAR_CASE:mode},stdio:'inherit',timeout:180000})
  process.exit(0)
}
const adapter = `
 import React from 'react';
 import {businessDateKey} from '/src/lib/businessTime';
 export {EVENT_TYPES,EVENT_TYPE_LABELS,EVENT_STATUS_LABELS} from '/src/lib/companyCalendar';
 export {PLANNER_TASK_STATUS_LABELS} from '/src/lib/planner';
 export const useAuth=()=>({profile:{id:'synthetic-person',role:new URLSearchParams(location.search).has('staff')?'staff':'admin'}});
 export const ClientPicker=()=>null;
 export const listCompanyEvents=async(from,to)=>{window.__ranges=[...(window.__ranges??[]),[from,to]];window.__eventReads=(window.__eventReads??0)+1;if(window.__holdEventRead)await new Promise(resolve=>window.__finishEventRead=resolve);if(window.__eventReadFail)return {data:null,error:{message:'Synthetic refresh unavailable'}};const month=businessDateKey(from).slice(0,7);const editing=new URLSearchParams(location.search).has('edit');const event={id:'event',title:'Verified studio meeting '+month,event_type:'meeting',start_at:month+'-20T08:00:45.123Z',end_at:editing?null:month+'-20T09:00:00Z',all_day:false,status:'confirmed',client_id:null,client_name:null,location:'',notes:null,assigned_to_name:'  Existing staff  ',linked_task_id:null,updated_at:'2026-10-20T11:00:00Z',...(editing?{microsoft_source_type:'outlook_event',microsoft_event_id:'synthetic-source-event',microsoft_calendar_id:'synthetic-calendar'}:{})};window.__event=window.__savedEvent??event;return {data:[window.__event,...(window.__extraEvents??[]),...(window.__createdEvent?[window.__createdEvent]:[])].filter(e=>!window.__rangeFilter||(Date.parse(e.start_at)<Date.parse(to)&&(Date.parse(e.end_at??e.start_at)>=Date.parse(from)))),error:null}};
 export const materializeRecurringTasks=async()=>{window.__recurrenceCalls=(window.__recurrenceCalls??0)+1;await new Promise(resolve=>{window.__finishRecurrence=resolve});return {created:0,error:window.__recurrenceSucceeds?null:'Synthetic recurrence unavailable',migrationNeeded:false}};
 export const listPlannerTasksDueBetween=async(start,end)=>{
   window.__taskRanges=[...(window.__taskRanges??[]),[start,end]];
   window.__taskReads=(window.__taskReads??0)+1;
   if(window.__holdTaskRead) await new Promise(resolve=>{window.__finishTaskRead=resolve});
   if(window.__taskReadError)return {data:null,error:{message:'Synthetic read unavailable'}};
   const month=start.slice(0,7);
   if(window.__timedTasks)return {data:window.__timedTasks.filter(t=>t.due_date>=start&&t.due_date<end),error:null};return {data:['approved','scheduled','to_do','done'].map(status=>({id:status+'-'+month,title:'Exact '+status+' task '+month,due_date:month+'-20',status,client_id:null,assigned_to_name:null})),error:null};
 };
 const refuse=async()=>{window.__writes=(window.__writes??0)+1;throw Error('No live writes allowed')};
 export const updateCompanyEvent=async(id,patch,expectedUpdatedAt)=>{
   if(!new URLSearchParams(location.search).has('edit'))return refuse();
   window.__patch=patch;window.__expectedUpdatedAt=expectedUpdatedAt;window.__writes=(window.__writes??0)+1;
   if(window.__holdSave)await new Promise(resolve=>{window.__finishSave=resolve});
   if(window.__staleEvent)return {data:null,error:{message:'Event changed or is no longer available. Reload before saving.'}};
   if(window.__nullSave)return {data:null,error:null};
   if(patch.status==='cancelled'){
     window.__cancelCalls=(window.__cancelCalls??0)+1;
     if(window.__foreignCancel)return {data:{id:'different-event',status:'cancelled'},error:null};
     if(window.__unconfirmedCancel)return {data:{id,status:'confirmed'},error:null};
     if(window.__throwCancel)throw Error('Synthetic cancellation transport failure');
     if(window.__holdCancel)await new Promise(resolve=>{window.__finishCancel=resolve});
   }
   window.__savedEvent={...window.__event,...patch};return {data:window.__savedEvent,error:null};
 };
 export const createCompanyEvent=async(input,id)=>{
   if(!new URLSearchParams(location.search).has('create'))return refuse();
   window.__createCalls=(window.__createCalls??0)+1;window.__creationId=id;
   window.__createdEvent={...input,id,updated_at:'2026-10-25T12:00:00.123456Z'};
   const mode=new URLSearchParams(location.search).get('mode');
   if(mode==='throw')throw Error('Synthetic lost create response');
   if(mode==='error')return {data:null,error:{message:'Synthetic creation response unavailable'}};
   if(mode==='success')return {data:window.__createdEvent,error:null};
   return {data:null,error:null};
 };
 export const getCompanyEvent=async id=>{
   window.__readIds=[...(window.__readIds??[]),id];
   if(new URLSearchParams(location.search).has('linked')) {
     if(window.__holdLinked)await new Promise(resolve=>window.__finishLinked=resolve);
     return {data:window.__linkedMissing?null:{...window.__event,id:window.__linkedForeign?'wrong-id':id,title:'Exact linked event',start_at:'2027-01-04T07:00:00Z',end_at:'2027-01-04T08:00:00Z',superseded_by_event_id:window.__linkedRemoved?'removed':null},error:null};
   }
   const row=window.__createdEvent;
   if(window.__readMode==='throw')throw Error('Synthetic read unavailable');
   if(window.__readMode==='missing')return {data:null,error:null};
   if(window.__readMode==='denied')return {data:null,error:{message:'Synthetic denied'}};
   if(window.__readMode==='foreign')return {data:{...row,id:'foreign-event'},error:null};
   if(window.__readMode==='client')return {data:{...row,client_id:'foreign-client'},error:null};
   return {data:row??null,error:null};
 };
 export const deleteCompanyEvent=refuse,setCompanyEventClientVisibility=refuse;
 export const supersedeNativeCompanyEvent=async(...args)=>{if(!new URLSearchParams(location.search).has('controls'))return refuse();window.__resolveCalls=[...(window.__resolveCalls??[]),args];return {error:{message:'Synthetic reviewed resolution refusal'}}};
`
const peopleAdapter = `
 export const readCalendarAssignments=async ids=>{window.__crewReads=(window.__crewReads??0)+1;window.__crewReadIds=ids;if(window.__holdCrew)await new Promise(resolve=>window.__finishCrew=resolve);return {state:window.__crewState??'available',memberships:window.__crewMemberships??[],error:window.__crewState?'Synthetic crew unavailable':null}};
 export const listCalendarStaff=async()=>window.__directoryFail?{data:null,error:{message:'Synthetic directory failure'}}:{data:[{id:'person-a',full_name:'Camera operator',role:'team',is_active:true},{id:'person-b',full_name:'Producer',role:'manager',is_active:true}],error:null};
 export const readCalendarPeople=async(eventId,requestId)=>{
   if(window.__peopleReadFail)return {data:null,error:'People could not be loaded. Retry before editing.'};
   const e=window.__event;
   return {data:{event_id:eventId,updated_at:window.__peopleRevision??e.updated_at,people:window.__people??[],editable:!e.microsoft_event_id,legacy_lead:e.assigned_to_name,receipt:requestId?window.__peopleReceipt??null:null},error:null};
 };
 export const saveCalendarPeople=async attempt=>{
   if(!new URLSearchParams(location.search).has('people'))throw Error('No assignment writes allowed');
   window.__peopleWrites=(window.__peopleWrites??0)+1;window.__peopleAttempt=attempt;
   if(window.__holdPeople)await new Promise(resolve=>{window.__finishPeople=resolve});
   if(window.__rejectPeople)return {data:null,rejected:true,error:'Event changed. Reload and review people before saving.'};
   window.__people=attempt.profileIds.map(id=>({id,full_name:id==='person-a'?'Camera operator':'Producer',is_active:true}));
   window.__peopleRevision='2026-10-20T12:00:00.123456Z';
   window.__peopleReceipt={event_id:attempt.eventId,updated_at:window.__peopleRevision,people:window.__people,editable:true,request_id:attempt.requestId,saved:true};
   if(window.__losePeopleResponse){window.__peopleReadFail=true;return {data:null,error:'Save not confirmed. Check the saved people before trying again.'};}
   return {data:window.__peopleReceipt,error:null};
 };
`
const fixture={
 name:'company-calendar-readiness',enforce:'pre',
 resolveId(id){if(id.endsWith('/lib/calendarPeople')||id.endsWith('/lib/calendarPeople.ts')||id.endsWith('/lib/calendarRecipients')||id.endsWith('/lib/calendarRecipients.ts'))return '\0virtual:company-calendar-people';if(id.startsWith('virtual:company-calendar-'))return '\0'+id},
 transform(code,id){if(id.replaceAll('\\','/').endsWith('/components/CalendarPeoplePanel.tsx'))return code.replace("from '../lib/calendarPeople'","from 'virtual:company-calendar-people'");if(!id.replaceAll('\\','/').endsWith('/pages/admin/CompanyCalendarPage.tsx'))return;if(process.env.CG_CALENDAR_BASELINE==='1')code=execFileSync('git',['show','HEAD:src/pages/admin/CompanyCalendarPage.tsx'],{encoding:'utf8'});return code.replace(/from '(\.\.\/\.\.\/(?:lib\/(?:companyCalendar|planner|recurrence)|contexts\/AuthContext|components\/ClientPicker))'/g,"from 'virtual:company-calendar-data'")},
 load(id){if(id==='\0virtual:company-calendar-people')return peopleAdapter;if(id==='\0virtual:company-calendar-data')return adapter;if(id==='\0virtual:company-calendar-entry')return `import React from 'react';import{createRoot}from'react-dom/client';import{BrowserRouter}from'react-router-dom';import Page from '/src/pages/admin/CompanyCalendarPage.tsx';import '/src/index.css';import '/src/styles/staff-workspace.css';createRoot(document.getElementById('root')).render(React.createElement(BrowserRouter,null,React.createElement('div',{'data-staff-shell':true},React.createElement(Page))));`},
 configureServer(server){server.middlewares.use((req,res,next)=>{if(!req.url?.startsWith('/__company-calendar'))return next();res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="background:#080e0d"><div id="root"></div><script type="module" src="/@id/virtual:company-calendar-entry"></script></body></html>')})},
}
// Explicit synthetic configuration: the constants-only real modules must never inherit production env.
process.env.VITE_SUPABASE_URL='http://127.0.0.1:54043'
process.env.VITE_SUPABASE_PUBLISHABLE_KEY='synthetic-local-key'
const server=await createServer({configFile:false,plugins:[fixture,react()],cacheDir:join(tmpdir(),'cg-company-calendar-readiness-20261020'),optimizeDeps:{noDiscovery:true,include:['react','react-dom/client','react/jsx-dev-runtime','react-router-dom']},server:{host:'127.0.0.1',port:54043,strictPort:true,hmr:false}})
let browser
try{
 await server.listen();browser=await chromium.launch({headless:true,...(process.env.CG_PLAYWRIGHT_CHANNEL?{channel:process.env.CG_PLAYWRIGHT_CHANNEL}:{})})
 for(const width of [1440,375]){
  const page=await browser.newPage({viewport:{width,height:900},timezoneId:'Pacific/Kiritimati'}),errors=[]
  page.setDefaultTimeout(12000)
  page.on('pageerror',e=>{errors.push(e.message);console.error('Local calendar page error:',e.stack)})
  await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  await page.goto('http://127.0.0.1:54043/__company-calendar',{waitUntil:'domcontentloaded',timeout:30000})
  await page.getByRole('heading',{name:'CG Calendar',exact:true}).waitFor()
  assert.equal(await page.getByRole('checkbox',{name:/^Events/}).isVisible(),false,'secondary filters stay closed on entry')
  assert.ok(await page.locator('.calendar-filters > summary .workspace-icon').evaluate(icon=>getComputedStyle(icon).backgroundColor===getComputedStyle(icon).color),'imported filter icon keeps its foreground contrast')
  if(process.env.CG_CALENDAR_CASE==='controls')await page.screenshot({path:join(tmpdir(),`cg-calendar-clean-entry-${width}.png`),fullPage:true})
  await page.locator('.calendar-filters > summary').click()
  if(process.env.CG_CALENDAR_CASE==='crew'){
    assert.equal(await page.evaluate(()=>window.__crewReads??0),0,'membership reads stay opt-in')
    await page.locator('input[type=month]').fill('2027-01')
    await page.getByRole('button',{name:'Agenda',exact:true}).click()
    await page.getByRole('button').filter({hasText:'Verified studio meeting 2027-01'}).waitFor()
    await page.evaluate(()=>{
      const base=window.__event;
      window.__extraEvents=[
        {...base,id:'second',title:'Second staff event',start_at:'2027-01-20T08:30:00Z',end_at:'2027-01-20T09:30:00Z'},
        {...base,id:'unknown-end',title:'End needs review',start_at:'2027-01-20T08:10:00Z',end_at:null},
        {...base,id:'legacy',title:'Legacy named event',start_at:'2027-01-20T08:30:00Z',end_at:'2027-01-20T09:30:00Z',assigned_to_name:'Camera operator'},
      ];
      window.__crewMemberships=[{event_id:'event',profile_id:'person-a'},{event_id:'second',profile_id:'person-a'},{event_id:'second',profile_id:'person-b'},{event_id:'unknown-end',profile_id:'person-a'}];
    })
    await page.getByRole('button',{name:'Refresh calendar',exact:true}).click()
    await page.getByRole('button',{name:'People',exact:true}).click()
    const crew=page.getByRole('region',{name:'Calendar people',exact:true})
    await crew.getByText('1 overlapping assignment to review',{exact:true}).waitFor()
    await crew.getByText(/1 event need an end time/).waitFor()
    assert.equal(await page.evaluate(()=>window.__crewReads),1)
    assert.deepEqual((await page.evaluate(()=>window.__crewReadIds)).sort(),['event','second','unknown-end','legacy'].sort())
    await crew.getByRole('button',{name:'Second staff event',exact:true}).click()
    await page.getByRole('heading',{name:'Edit Event',exact:true}).waitFor()
    assert.equal(await page.getByLabel('Title',{exact:true}).inputValue(),'Second staff event')
    await page.getByRole('button',{name:'Close event details',exact:true}).click()
    await crew.getByRole('combobox',{name:'Filter event people',exact:true}).selectOption('person-b')
    await crew.getByText('No overlaps found among linked assignments.',{exact:true}).waitFor()
    assert.equal(await page.locator('.calendar-event-card').count(),1)
    assert.ok(await page.locator('.calendar-event-card').filter({hasText:'Second staff event'}).isVisible())
    assert.equal(await page.evaluate(()=>window.__crewReads),1,'selecting a person is a local filter, not another API fetch')
    await page.evaluate(()=>{window.__holdCrew=true})
    await crew.getByRole('button',{name:'Check again',exact:true}).click()
    await page.waitForFunction(()=>typeof window.__finishCrew==='function')
    await page.getByText('Reading assigned events…',{exact:true}).waitFor()
    await page.getByRole('checkbox',{name:'Events (Checking…)',exact:true}).waitFor()
    assert.equal(await page.locator('.calendar-event-card').count(),0,'pending personal coverage cannot fall back to unrelated company events')
    assert.equal(await page.getByText('No events or dated tasks.',{exact:true}).count(),0,'pending read cannot pretend to be a verified empty day')
    await page.evaluate(()=>{window.__holdCrew=false;window.__crewState='unavailable';window.__finishCrew()})
    await crew.getByRole('alert').filter({hasText:'Staff links could not be checked'}).waitFor()
    await page.getByRole('checkbox',{name:'Events (Unavailable)',exact:true}).waitFor()
    await page.getByRole('button',{name:'Show full calendar',exact:true}).click()
    await page.locator('.calendar-event-card').filter({hasText:'Legacy named event'}).waitFor()
    await page.evaluate(()=>{window.__crewState='available';window.__directoryFail=true})
    await crew.getByRole('button',{name:'Check again',exact:true}).click()
    await crew.getByText('Staff names could not be loaded. Saved assignment checks are still available.',{exact:true}).waitFor()
    await crew.getByText('1 overlapping assignment to review',{exact:true}).waitFor()
    await page.evaluate(()=>{window.__directoryFail=false;window.__crewState='not_installed'})
    await crew.getByRole('button',{name:'Check again',exact:true}).click()
    await crew.getByRole('alert').filter({hasText:'Staff links could not be checked'}).waitFor()
    assert.equal(await crew.getByText('No overlaps found among linked assignments.',{exact:true}).count(),0,'missing installation never establishes clear availability')
    await page.getByRole('button',{name:'People',exact:true}).click()
    await crew.waitFor({state:'hidden'})
    assert.equal(await page.evaluate(()=>window.__writes??0),0)
    assert.deepEqual(errors,[])
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    console.log('PASS '+width+'px actual crew controls: opt-in batch reads, exact-ID event filter and overlap links, incomplete end/name evidence, same-scope retry, pending/failed read refuses false personal zero, full-calendar recovery and directory/installation failures. No writes.')
    await page.close();continue
  }
  if(process.env.CG_CALENDAR_CASE==='timed'){
    await page.goto('http://127.0.0.1:54043/__company-calendar?create=1&mode=success')
    await page.locator('.calendar-filters > summary').click()
    await page.locator('input[type=month]').fill('2027-01')
    await page.getByRole('button',{name:'Work week',exact:true}).click()
    await page.getByRole('region',{name:'Work week calendar',exact:true}).waitFor()
    await page.waitForFunction(()=>window.__ranges?.at(-1)?.[0]==='2026-12-27T22:00:00.000Z')
    assert.deepEqual(await page.evaluate(()=>window.__ranges.at(-1)),['2026-12-27T22:00:00.000Z','2027-01-01T22:00:00.000Z'],'read full week including previous-month dates')
    await page.evaluate(()=>{
      window.__rangeFilter=true;window.__recurrenceSucceeds=true;const base={...window.__event,client_id:null,client_name:null,microsoft_event_id:null,microsoft_calendar_id:null,microsoft_source_type:null};
      window.__savedEvent={...base,id:'timed-a',title:'Camera shoot',start_at:'2026-12-29T07:00:00Z',end_at:'2026-12-29T08:00:00Z',all_day:false};
      window.__extraEvents=[
        {...base,id:'timed-b',title:'Overlapping company meeting',start_at:'2026-12-29T07:30:00Z',end_at:'2026-12-29T08:30:00Z',all_day:false},
        {...base,id:'all-day',title:'New year planning',start_at:'2026-12-31T22:00:00Z',end_at:'2027-01-01T22:00:00Z',all_day:true},
        {...base,id:'overnight',title:'Overnight event',start_at:'2026-12-31T21:30:00Z',end_at:'2027-01-01T00:00:00Z',all_day:false},
        {...base,id:'no-end',title:'End not confirmed',start_at:'2027-01-01T07:00:00Z',end_at:null,all_day:false},
        {...base,id:'weekend',title:'Saturday event',start_at:'2027-01-02T07:00:00Z',end_at:'2027-01-02T08:00:00Z',all_day:false},
        {...base,id:'short-a',title:'Quick review',start_at:'2026-12-29T10:00:00Z',end_at:'2026-12-29T10:05:00Z',all_day:false},
        {...base,id:'short-b',title:'Next quick review',start_at:'2026-12-29T10:05:00Z',end_at:'2026-12-29T10:10:00Z',all_day:false},
      ];
      window.__timedTasks=[{id:'dated-task',title:'Date-only approved task',due_date:'2026-12-30',status:'approved',client_id:null,assigned_to_name:null}];
    })
    await page.getByRole('button',{name:'Refresh calendar',exact:true}).click()
    const workweek=page.getByRole('region',{name:'Work week calendar',exact:true})
    await workweek.getByRole('button',{name:/Open Camera shoot/}).waitFor()
    assert.equal(await workweek.locator('[data-time-date]').count(),5)
    assert.equal(await workweek.getByRole('button',{name:/Open Saturday event/}).count(),0)
    assert.equal(await workweek.getByRole('button',{name:/Open Overnight event/}).count(),2,'overnight event is clipped into both actual SAST days')
    assert.equal(await workweek.getByRole('button',{name:'New year planning',exact:true}).count(),1,'exclusive midnight end does not create a second all-day entry')
    if(width===1440){
      const a=await workweek.getByRole('button',{name:/Open Camera shoot/}).boundingBox(),b=await workweek.getByRole('button',{name:/Open Overlapping company meeting/}).boundingBox()
      assert.ok(a.x+a.width<=b.x||b.x+b.width<=a.x,'simultaneous events have separate hit targets')
      const shortA=await workweek.getByRole('button',{name:/Open Quick review,/}).boundingBox(),shortB=await workweek.getByRole('button',{name:/Open Next quick review,/}).boundingBox()
      assert.ok(shortA.x+shortA.width<=shortB.x||shortB.x+shortB.width<=shortA.x,'short adjacent cards do not cover each other despite minimum hit height')
    }
    await page.getByRole('checkbox',{name:/Planner tasks/}).check()
    await workweek.getByRole('link').filter({hasText:'Date-only approved task'}).waitFor()
    assert.deepEqual(await page.evaluate(()=>window.__taskRanges.at(-1)),['2026-12-28','2027-01-02'])
    await page.evaluate(()=>window.__finishRecurrence())
    assert.equal(await workweek.locator('.calendar-timed-column').getByRole('link').count(),0,'date-only task is not invented as a timed booking')
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'time grid scroll stays inside the page')
    await page.screenshot({path:join(tmpdir(),`cg-calendar-workweek-${width}.png`),fullPage:false})
    await workweek.locator('[data-slot-day="0"][data-slot-hour="9"]').focus()
    for(let i=0;i<4;i++) await page.keyboard.press('ArrowRight')
    assert.ok(await workweek.locator('[data-slot-day="4"][data-slot-hour="9"]').evaluate(el=>el===document.activeElement))
    await workweek.getByRole('button',{name:/Show Tuesday,? 29 December/}).click()
    const day=page.getByRole('region',{name:'Day calendar',exact:true})
    await day.waitFor()
    assert.equal(await day.locator('.calendar-time-slot[tabindex="0"]').count(),1,'week column focus resets safely when switching to a single day')
    assert.equal(await page.getByLabel('Displayed date',{exact:true}).inputValue(),'2026-12-29')
    await page.waitForFunction(()=>window.__ranges?.at(-1)?.[1]==='2026-12-29T22:00:00.000Z')
    const slot=day.locator('[data-slot-day="0"][data-slot-hour="9"]')
    await slot.focus();await page.keyboard.press('ArrowDown')
    assert.ok(await day.locator('[data-slot-hour="10"]').evaluate(el=>el===document.activeElement))
    await page.keyboard.press('Home')
    assert.ok(await day.locator('[data-slot-hour="0"]').evaluate(el=>el===document.activeElement))
    await page.keyboard.press('End')
    assert.ok(await day.locator('[data-slot-hour="23"]').evaluate(el=>el===document.activeElement))
    assert.equal(await day.locator('.calendar-time-slot[tabindex="0"]').count(),1,'one keyboard entry point for the hourly grid')
    await day.locator('[data-slot-hour="11"]').click()
    await page.getByRole('heading',{name:'New event',exact:true}).waitFor()
    assert.equal(await page.getByLabel('Start',{exact:true}).inputValue(),'2026-12-29T11:00','clicked time is SAST in a foreign browser timezone')
    assert.ok(await page.getByRole('button',{name:'Next',exact:true}).isDisabled(),'date navigation cannot move behind an open draft')
    await page.getByLabel('Title',{exact:true}).fill('Local timed draft')
    await page.getByRole('button',{name:'Create Event',exact:true}).click()
    await day.getByRole('button',{name:/Open Local timed draft/}).waitFor()
    assert.equal(await page.evaluate(()=>window.__createCalls),1,'time grid reuses the existing single-insert flow')
    await page.screenshot({path:join(tmpdir(),`cg-calendar-day-${width}.png`),fullPage:false})
    await page.getByLabel('Displayed date',{exact:true}).fill('')
    assert.equal(await page.getByLabel('Displayed date',{exact:true}).inputValue(),'2026-12-29')
    await page.getByRole('button',{name:'Next',exact:true}).click()
    assert.equal(await page.getByLabel('Displayed date',{exact:true}).inputValue(),'2026-12-30')
    await page.getByRole('button',{name:'Prev',exact:true}).click()
    await page.getByRole('button',{name:'Week',exact:true}).click()
    await page.getByRole('region',{name:'Week calendar',exact:true}).getByRole('button',{name:/Open Saturday event/}).waitFor()
    assert.equal(await page.locator('[data-time-date]').count(),7)
    await page.getByRole('button',{name:'Next',exact:true}).click()
    assert.equal(await page.getByLabel('Displayed date',{exact:true}).inputValue(),'2027-01-04')
    await page.getByRole('button',{name:'Prev',exact:true}).click()
    assert.equal(await page.getByLabel('Displayed date',{exact:true}).inputValue(),'2026-12-28')
    await page.getByRole('button',{name:'Today',exact:true}).click()
    const today=await page.getByLabel('Displayed date',{exact:true}).inputValue()
    assert.match(today,/^\d{4}-\d{2}-\d{2}$/)
    await page.getByRole('button',{name:'Month',exact:true}).click()
    assert.equal(await page.getByLabel('Displayed month',{exact:true}).inputValue(),today.slice(0,7))
    await page.goto('http://127.0.0.1:54043/__company-calendar?staff=1')
    await page.getByRole('button',{name:'Day',exact:true}).click()
    await page.getByRole('region',{name:'Day calendar',exact:true}).waitFor()
    assert.equal(await page.locator('.calendar-time-slot').count(),0,'read-only staff cannot create with a time slot')
    assert.equal(await page.getByRole('button',{name:/^Add event/}).count(),0)
    assert.deepEqual(errors,[])
    console.log('PASS '+width+'px actual Day/Work week/Week: cross-year read bounds, date/period navigation, overlapping hit targets, all-day/overnight/end-unknown truth, due tasks, keyboard slots, SAST single-create/readback, staff refusal, no root overflow. Local data only.')
    await page.close();continue
  }
  if(process.env.CG_CALENDAR_CASE==='controls'){
    await page.locator('input[type=month]').fill('2027-01')
    await page.getByRole('button',{name:'Prev',exact:true}).click()
    assert.equal(await page.locator('input[type=month]').inputValue(),'2026-12')
    await page.getByRole('button',{name:'Next',exact:true}).click()
    assert.equal(await page.locator('input[type=month]').inputValue(),'2027-01')
    await page.getByRole('button',{name:'Today',exact:true}).click()
    assert.equal(await page.locator('input[type=month]').inputValue(),await page.evaluate(()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Johannesburg',year:'numeric',month:'2-digit'}).format(new Date())))
    await page.locator('input[type=month]').fill('2027-01')
    await page.locator('input[type=month]').fill('')
    assert.equal(await page.locator('input[type=month]').inputValue(),'2027-01','clearing the month cannot invalidate calendar state')
    await page.evaluate(()=>{window.__holdEventRead=true})
    const refresh=page.getByRole('button',{name:'Refresh calendar',exact:true})
    await refresh.click()
    await page.waitForFunction(()=>typeof window.__finishEventRead==='function')
    assert.ok(await refresh.isDisabled(),'refresh cannot issue overlapping requests')
    await page.evaluate(()=>{window.__holdEventRead=false;window.__finishEventRead()})
    await refresh.waitFor({state:'visible'})
    await page.getByRole('button',{name:'Agenda',exact:true}).click()
    const eventCard=page.getByRole('button').filter({hasText:'Verified studio meeting 2027-01'})
    await eventCard.waitFor()
    for(const value of ['shoot','content_run','client_event','deadline','internal','cancelled']){
      await page.getByRole('combobox',{name:'Event type',exact:true}).selectOption(value)
      assert.equal(await eventCard.count(),0,value+' filter must hide the meeting')
    }
    for(const value of ['meeting','all']){
      await page.getByRole('combobox',{name:'Event type',exact:true}).selectOption(value)
      await eventCard.waitFor()
    }
    await page.getByRole('checkbox',{name:/^Events/}).uncheck()
    assert.equal(await eventCard.count(),0)
    await page.getByRole('checkbox',{name:/^Events/}).check()
    await eventCard.waitFor()
    await page.getByRole('checkbox',{name:/Planner tasks/}).check()
    await page.getByRole('link').filter({hasText:'Exact approved task 2027-01'}).waitFor()
    await page.evaluate(()=>window.__finishRecurrence())
    await page.getByRole('checkbox',{name:/Planner tasks/}).uncheck()
    assert.equal(await page.getByRole('link').filter({hasText:'Exact approved task 2027-01'}).count(),0)
    await page.getByRole('button',{name:'Month',exact:true}).click()
    if(width<640){
      const day=page.locator('button[aria-label*="0 items"]').filter({hasText:/^4$/})
      await day.click()
      let panel=page.getByRole('dialog',{name:/Monday.*January/})
      await panel.getByRole('button',{name:'Add event',exact:true}).waitFor()
      await page.keyboard.press('Shift+Tab')
      assert.ok(await panel.getByRole('button',{name:'Add event',exact:true}).evaluate(el=>el===document.activeElement))
      await page.keyboard.press('Tab')
      assert.ok(await panel.getByRole('button',{name:'Close day details',exact:true}).evaluate(el=>el===document.activeElement))
      await page.keyboard.press('Escape')
      await panel.waitFor({state:'hidden'})
      assert.ok(await day.evaluate(el=>el===document.activeElement),'closing the day restores the tapped date')
      await day.click()
      await page.getByTestId('calendar-day-backdrop').dispatchEvent('click')
      await panel.waitFor({state:'hidden'})
      await day.click()
      await panel.getByRole('button',{name:'Close day details',exact:true}).click()
      await day.click()
      await panel.getByRole('button',{name:'Add event',exact:true}).click()
    }else{
      await page.locator('[data-calendar-date="2027-01-04"]').getByRole('button',{name:'4',exact:true}).click()
    }
    await page.getByRole('heading',{name:'New event',exact:true}).waitFor()
    assert.equal(await page.getByLabel('Start',{exact:true}).inputValue(),'2027-01-04T09:00')
    assert.ok(await refresh.isDisabled(),'background refresh cannot replace the open draft')
    const drawer=page.locator('.calendar-editor').last()
    await page.getByLabel('Title',{exact:true}).fill('Local control acceptance')
    for(const [name,value] of [['Event Type','shoot'],['Status','confirmed']]) await page.getByLabel(name,{exact:true}).selectOption(value)
    await page.getByLabel('Location',{exact:true}).fill('Example studio')
    await page.getByLabel('Notes',{exact:true}).fill('Local draft only')
    await page.getByLabel('All day',{exact:true}).check()
    assert.equal(await page.getByLabel('Start',{exact:true}).getAttribute('type'),'date')
    assert.equal(await page.getByLabel('Start',{exact:true}).inputValue(),'2027-01-04')
    await page.getByLabel('All day',{exact:true}).uncheck()
    await drawer.getByRole('button',{name:'Close',exact:true}).click()
    await page.getByRole('alertdialog').getByRole('button',{name:'Discard changes',exact:true}).click()
    await page.getByRole('button',{name:'New event',exact:true}).first().click()
    await page.getByRole('button',{name:'Close event details',exact:true}).click()
    await page.evaluate(()=>{window.__extraEvents=Array.from({length:5},(_,i)=>({...window.__event,id:'extra-'+i,title:'Additional local event '+i}))})
    await refresh.click()
    if(width<640) await page.locator('button[aria-label*="6 items"]').click()
    else await page.locator('[data-calendar-date="2027-01-20"]').getByRole('button',{name:'+2 more',exact:true}).click()
    const dayPanel=page.getByRole('dialog',{name:/January/})
    await dayPanel.getByRole('button').filter({hasText:'Additional local event 4'}).waitFor()
    assert.equal(await dayPanel.getByRole('button').filter({hasText:'Additional local event'}).count(),5,'all overflowed events remain reachable')
    await page.screenshot({path:join(tmpdir(),`cg-calendar-day-controls-${width}.png`),fullPage:true})
    await page.evaluate(()=>{window.__extraEvents=window.__extraEvents.map(e=>({...e,title:'Updated from another device '+e.id}));window.dispatchEvent(new Event('online'))})
    await dayPanel.getByRole('button').filter({hasText:'Updated from another device extra-4'}).waitFor()
    await dayPanel.getByRole('button').filter({hasText:'Updated from another device extra-4'}).click()
    assert.equal(await page.getByLabel('Title',{exact:true}).inputValue(),'Updated from another device extra-4')
    await page.getByRole('button',{name:'Close event details',exact:true}).click()
    assert.equal(await page.evaluate(()=>window.__writes??0),0,'all navigation and abandoned drafts are read-only')
    await page.goto('http://127.0.0.1:54043/__company-calendar?controls=1')
    await page.locator('input[type=month]').fill('2027-01')
    await page.waitForFunction(()=>window.__event?.title?.includes('2027-01'))
    await page.evaluate(()=>{window.__extraEvents=[{...window.__event,id:'outlook-copy',microsoft_calendar_id:'local-calendar',microsoft_event_id:'local-outlook-event',microsoft_source_type:'outlook_event'}]})
    await page.getByRole('button',{name:'Refresh calendar',exact:true}).click()
    assert.equal(await page.getByRole('status',{name:'Calendar duplicate review',exact:true}).count(),0,'duplicate checks do not become a warning banner')
    await page.getByRole('button',{name:'Review possible duplicates',exact:true}).click()
    await page.getByRole('heading',{name:'Calendar Duplicate Review',exact:true}).waitFor()
    await page.getByRole('button',{name:'Open native',exact:true}).click()
    await page.getByRole('heading',{name:'Edit Event',exact:true}).waitFor()
    assert.equal(await page.getByLabel('Title',{exact:true}).inputValue(),'Verified studio meeting 2027-01')
    assert.ok(await page.getByRole('button',{name:'Turn on',exact:true}).isDisabled(),'unlinked internal meeting cannot be published to a client')
    await page.getByRole('button',{name:'Close event details',exact:true}).click()
    await page.getByRole('button',{name:'Review possible duplicates',exact:true}).click()
    await page.getByRole('button',{name:'Open Outlook',exact:true}).click()
    await page.getByText('Outlook import',{exact:true}).waitFor()
    await page.getByRole('button',{name:'Close event details',exact:true}).click()
    await page.getByRole('button',{name:'Review possible duplicates',exact:true}).click()
    page.once('dialog',dialog=>dialog.dismiss())
    await page.getByRole('button',{name:'Use Outlook record',exact:true}).click()
    assert.equal(await page.evaluate(()=>window.__resolveCalls?.length??0),0,'declining resolution cannot mutate a record')
    page.once('dialog',dialog=>dialog.accept())
    await page.getByRole('button',{name:'Use Outlook record',exact:true}).click()
    await page.getByText('Synthetic reviewed resolution refusal',{exact:true}).waitFor()
    assert.deepEqual(await page.evaluate(()=>window.__resolveCalls),[['event','outlook-copy','2026-10-20T11:00:00Z','2026-10-20T11:00:00Z']],'resolution uses both exact IDs and reviewed revisions')
    await page.getByRole('button',{name:'Close duplicate review',exact:true}).click()
    await page.getByRole('heading',{name:'Calendar Duplicate Review',exact:true}).waitFor({state:'hidden'})
    await page.goto('http://127.0.0.1:54043/__company-calendar?staff=1')
    await page.locator('input[type=month]').fill('2027-01')
    if(width<640){
      await page.locator('button[aria-label*="0 items"]').filter({hasText:/^4$/}).click()
      assert.equal(await page.getByRole('dialog').getByRole('button',{name:'Add event',exact:true}).count(),0,'staff cannot create through a day-panel shortcut')
      await page.keyboard.press('Escape')
    }
    assert.equal(await page.getByRole('button',{name:'New event',exact:true}).count(),0)
    assert.deepEqual(errors,[])
    console.log('PASS '+width+'px Calendar controls: Today/year boundary/month clear, refresh guard, all filters/layers/views, selected-date add, day close/backdrop/Escape/focus, overflow and fresh day readback, form controls/all-day/draft discard, duplicate review/source opening/confirm refusal and exact revision, client-visibility eligibility, staff create refusal. Isolated adapters; zero live writes.')
    await page.close();continue
  }
  if(process.env.CG_CALENDAR_CASE==='default-time'){
    await page.locator('input[type=month]').fill('2027-01')
    await page.getByRole('button',{name:'New event',exact:true}).first().click()
    assert.equal(await page.locator('input[type=datetime-local]').first().inputValue(),'2027-01-01T09:00','January default must remain 09:00 SAST outside the browser timezone')
    console.log('PASS '+width+'px January 09:00 SAST default in Pacific/Kiritimati')
    await page.close();continue
  }
  assert.equal(await page.evaluate(()=>window.__taskReads??0),0,'task layer stays opt-in')
  await page.locator('input[type=month]').fill('2026-10')
  await page.getByRole('button',{name:'Next',exact:true}).click()
  assert.equal(await page.locator('input[type=month]').inputValue(),'2026-11','Next month cannot depend on the browser timezone')
  await page.getByRole('button',{name:'Prev',exact:true}).click()
  assert.equal(await page.locator('input[type=month]').inputValue(),'2026-10')
  await page.getByRole('checkbox',{name:/Planner tasks/}).check()
  await page.getByRole('button',{name:'Agenda',exact:true}).click()
  const approved=page.getByRole('link').filter({hasText:'Exact approved task 2026-10'})
  await approved.waitFor({timeout:5000})
  assert.ok(await page.evaluate(()=>typeof window.__finishRecurrence==='function'),'saved work is visible before recurrence settles')
  assert.equal(new URL(await approved.getAttribute('href'),'http://local').searchParams.get('id'),'approved-2026-10')
  assert.equal(await page.getByText('Exact done task 2026-10',{exact:true}).count(),0)
  await page.getByRole('link').filter({hasText:'Exact scheduled task 2026-10'}).waitFor()
  await page.evaluate(()=>window.__finishRecurrence())
  await page.getByText('Recurring tasks could not be refreshed.',{exact:true}).waitFor()
  assert.ok(await approved.isVisible(),'recurrence failure cannot hide active work')
  await page.evaluate(()=>{window.__holdTaskRead=true})
  await page.locator('input[type=month]').fill('2026-11')
  await page.waitForFunction(()=>typeof window.__finishTaskRead==='function')
  assert.equal(await page.getByText('Exact approved task 2026-10',{exact:true}).count(),0,'old month rows cannot appear in a new month')
  await page.evaluate(()=>window.__finishTaskRead())
  await page.getByRole('link').filter({hasText:'Exact approved task 2026-11'}).waitFor()
  await page.evaluate(()=>{window.__holdTaskRead=false;window.__taskReadError=true})
  await page.locator('input[type=month]').fill('2026-12')
  await page.getByText('Dated tasks could not be loaded.',{exact:true}).waitFor()
  assert.equal(await page.getByRole('checkbox',{name:'Planner tasks (0)',exact:true}).count(),0,'unavailable tasks must not be a verified zero')
  await page.getByRole('button').filter({hasText:'Verified studio meeting 2026-12'}).waitFor()
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+'px root overflow')
  await page.screenshot({path:join(tmpdir(),`cg-company-calendar-independent-errors-${width}.png`),fullPage:true})
  assert.equal(await page.evaluate(()=>window.__writes??0),0)
  await page.goto('http://127.0.0.1:54043/__company-calendar?staff=1')
  await page.getByRole('heading',{name:'CG Calendar',exact:true}).waitFor()
  await page.locator('.calendar-filters > summary').click()
  await page.locator('input[type=month]').fill('2026-10')
  await page.getByRole('checkbox',{name:/Planner tasks/}).check()
  await page.getByRole('button',{name:'Agenda',exact:true}).click()
  await page.getByRole('link').filter({hasText:'Exact approved task 2026-10'}).waitFor()
  assert.equal(await page.evaluate(()=>window.__recurrenceCalls??0),0,'ordinary staff reads cannot materialise instances')
  assert.equal(await page.getByRole('button',{name:'New event',exact:true}).count(),0)
  await page.getByRole('button').filter({hasText:'Verified studio meeting 2026-10'}).click()
  await page.getByRole('heading',{name:'Event details',exact:true}).waitFor()
  assert.equal(await page.getByRole('button',{name:'Cancel this event',exact:true}).count(),0,'ordinary staff cannot cancel meetings')
  await page.goto('http://127.0.0.1:54043/__company-calendar?edit=1')
  await page.getByRole('heading',{name:'CG Calendar',exact:true}).waitFor()
  await page.locator('input[type=month]').fill('2026-10')
  await page.getByRole('button',{name:'Agenda',exact:true}).click()
  await page.getByRole('button').filter({hasText:'Verified studio meeting 2026-10'}).click()
  const drawer=page.locator('div.fixed.inset-y-0.right-0')
  await drawer.locator('textarea').fill('Unsaved calendar wording')
  await page.keyboard.press('Escape')
  const discardDialog=page.getByRole('alertdialog',{name:'Discard unsaved calendar changes?',exact:true})
  await discardDialog.waitFor({timeout:5000})
  assert.ok(await discardDialog.getByRole('button',{name:'Stay',exact:true}).evaluate(element=>element===document.activeElement),'discard defaults to keeping edits')
  await page.keyboard.press('Shift+Tab')
  assert.ok(await discardDialog.getByRole('button',{name:'Discard changes',exact:true}).evaluate(element=>element===document.activeElement))
  await page.keyboard.press('Tab')
  assert.ok(await discardDialog.getByRole('button',{name:'Stay',exact:true}).evaluate(element=>element===document.activeElement),'keyboard focus stays inside the discard decision')
  await discardDialog.getByRole('button',{name:'Stay',exact:true}).click()
  assert.equal(await drawer.locator('textarea').inputValue(),'Unsaved calendar wording','Escape cannot discard staff wording')
  assert.equal(await page.evaluate(()=>window.__writes??0),0)
  await page.getByTestId('company-event-backdrop').dispatchEvent('click')
  await discardDialog.waitFor()
  await page.screenshot({path:join(tmpdir(),`cg-calendar-unsaved-discard-${width}.png`),fullPage:true})
  await discardDialog.getByRole('button',{name:'Stay',exact:true}).click()
  await page.getByRole('button',{name:'Close event details',exact:true}).click()
  await discardDialog.waitFor()
  await discardDialog.getByRole('button',{name:'Discard changes',exact:true}).click()
  await page.getByRole('heading',{name:'Edit Event',exact:true}).waitFor({state:'hidden'})
  await page.getByRole('button').filter({hasText:'Verified studio meeting 2026-10'}).click()
  await drawer.locator('textarea').fill('Local reviewed note')
  await page.evaluate(()=>{window.__holdSave=true})
  await drawer.getByRole('button',{name:'Save',exact:true}).click()
  await page.waitForFunction(()=>typeof window.__finishSave==='function')
  await page.keyboard.press('Escape')
  await page.getByTestId('company-event-backdrop').dispatchEvent('click')
  assert.equal(await page.getByRole('heading',{name:'Edit Event',exact:true}).count(),1,'Escape/backdrop cannot close an in-flight save')
  assert.ok(await page.getByRole('button',{name:'Close event details',exact:true}).isDisabled())
  assert.ok(await drawer.getByRole('button',{name:'Close',exact:true}).isDisabled())
  assert.ok(await drawer.locator('textarea').isDisabled(),'staff text cannot change while an in-flight save may close the drawer')
  assert.equal(await discardDialog.count(),0,'pending write is not presented as a discard decision')
  assert.equal(await page.evaluate(()=>window.__writes),1,'close attempts never retry the write')
  await page.evaluate(()=>{window.__holdSave=false;window.__finishSave()})
  await page.getByRole('heading',{name:'Edit Event',exact:true}).waitFor({state:'hidden'})
  assert.deepEqual(await page.evaluate(()=>window.__patch),{notes:'Local reviewed note'},'notes-only save must not resubmit source timestamps or untouched staff fields')
  assert.equal(await page.evaluate(()=>window.__savedEvent.start_at),'2026-10-20T08:00:45.123Z')
  assert.equal(await page.evaluate(()=>window.__savedEvent.end_at),null)
  assert.equal(await page.evaluate(()=>window.__savedEvent.assigned_to_name),'  Existing staff  ')
  assert.equal(await page.evaluate(()=>window.__expectedUpdatedAt),'2026-10-20T11:00:00Z')
  await page.getByRole('button').filter({hasText:'Verified studio meeting 2026-10'}).click()
  await drawer.getByText(/Saving here does not send invitations/).waitFor()
  await drawer.getByText(/Outlook remains the source/).waitFor()
  await drawer.locator('textarea').fill('Local unverified save')
  await page.evaluate(()=>{window.__nullSave=true})
  await drawer.getByRole('button',{name:'Save',exact:true}).click()
  await drawer.getByText('Save could not be verified. Check the calendar before trying again.',{exact:true}).waitFor()
  assert.equal(await page.getByRole('heading',{name:'Edit Event',exact:true}).count(),1,'null saved row is not success')
  await page.evaluate(()=>{window.__nullSave=false;window.__staleEvent=true})
  await drawer.getByRole('button',{name:'Save',exact:true}).click()
  await drawer.getByText('Event changed or is no longer available. Reload before saving.',{exact:true}).waitFor()
  assert.equal(await page.evaluate(()=>window.__savedEvent.notes),'Local reviewed note','stale drawer cannot overwrite the saved staff edit')
  await drawer.getByTestId('calendar-event-fields').evaluate(e=>{e.scrollTop=0})
  await page.screenshot({path:join(tmpdir(),`cg-company-calendar-metadata-meeting-${width}.png`),fullPage:true})
  assert.equal(await drawer.getByRole('button',{name:'Delete',exact:true}).count(),0,'normal drawer must not hard-delete audit/source-linked history')
  await drawer.getByRole('button',{name:'Cancel this event',exact:true}).click()
  await drawer.getByText('Keep this record in Cancelled. No invitations or Outlook cancellation will be sent.',{exact:true}).waitFor()
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+'px cancellation confirmation overflow')
  await page.screenshot({path:join(tmpdir(),`cg-company-calendar-cancellation-confirm-${width}.png`),fullPage:true})
  await drawer.getByRole('button',{name:'Confirm cancellation',exact:true}).click()
  await drawer.getByText('Save your changes or close and reopen before cancelling this event.',{exact:true}).waitFor()
  assert.equal(await drawer.locator('textarea').inputValue(),'Local unverified save','cancellation must not discard unsaved staff wording')
  await drawer.locator('textarea').fill('Local reviewed note')
  await drawer.getByRole('button',{name:'Confirm cancellation',exact:true}).click()
  await drawer.getByText('Event changed or is no longer available. Reload before saving.',{exact:true}).waitFor()
  assert.deepEqual(await page.evaluate(()=>window.__patch),{status:'cancelled'},'cancellation cannot resubmit unsaved staff notes or source fields')
  assert.equal(await drawer.locator('textarea').inputValue(),'Local reviewed note')
  await page.evaluate(()=>{window.__staleEvent=false;window.__nullSave=true})
  await drawer.getByRole('button',{name:'Confirm cancellation',exact:true}).click()
  const cancelUnverified=drawer.getByText('Cancellation could not be verified. Check the calendar before trying again.',{exact:true})
  await cancelUnverified.waitFor()
  await page.evaluate(()=>{window.__nullSave=false;window.__foreignCancel=true})
  await drawer.getByRole('button',{name:'Confirm cancellation',exact:true}).click()
  await cancelUnverified.waitFor()
  await page.evaluate(()=>{window.__foreignCancel=false;window.__unconfirmedCancel=true})
  await drawer.getByRole('button',{name:'Confirm cancellation',exact:true}).click()
  await cancelUnverified.waitFor()
  await page.evaluate(()=>{window.__unconfirmedCancel=false;window.__throwCancel=true})
  await drawer.getByRole('button',{name:'Confirm cancellation',exact:true}).click()
  await drawer.getByText('Could not cancel event. Check the calendar before trying again.',{exact:true}).waitFor()
  await page.evaluate(()=>{window.__throwCancel=false;window.__holdCancel=true})
  await drawer.getByRole('button',{name:'Confirm cancellation',exact:true}).click()
  await page.waitForFunction(()=>typeof window.__finishCancel==='function')
  assert.ok(await drawer.getByRole('button',{name:'Save',exact:true}).isDisabled(),'pending cancellation cannot race a notes save')
  assert.ok(await drawer.getByRole('button',{name:'Cancelling...',exact:true}).isDisabled())
  assert.ok(await drawer.getByRole('button',{name:'Keep event',exact:true}).isDisabled())
  assert.ok(await drawer.locator('textarea').isDisabled(),'cancellation cannot discard edits typed after its request started')
  await page.keyboard.press('Escape')
  await page.getByTestId('company-event-backdrop').dispatchEvent('click')
  assert.equal(await page.getByRole('heading',{name:'Edit Event',exact:true}).count(),1,'in-flight cancellation cannot be hidden by close paths')
  await page.evaluate(()=>window.__finishCancel())
  await page.getByRole('heading',{name:'Edit Event',exact:true}).waitFor({state:'hidden'})
  await page.locator('.calendar-filters > summary').click()
  await page.getByRole('combobox',{name:'Event type',exact:true}).selectOption('cancelled')
  await page.getByRole('button').filter({hasText:'Verified studio meeting 2026-10'}).click()
  await page.getByRole('heading',{name:'Edit Event',exact:true}).waitFor()
  assert.equal(await drawer.getByRole('button',{name:'Cancel this event',exact:true}).count(),0,'already cancelled record cannot produce another cancellation')
  assert.equal(await drawer.locator('textarea').inputValue(),'Local reviewed note','cancelling preserves saved notes, not unsaved drawer text')
  assert.equal(await page.evaluate(()=>window.__savedEvent.microsoft_event_id),'synthetic-source-event')
  assert.equal(await page.evaluate(()=>window.__savedEvent.start_at),'2026-10-20T08:00:45.123Z')
  assert.equal(await page.evaluate(()=>window.__savedEvent.end_at),null)
  assert.equal(await page.evaluate(()=>window.__savedEvent.assigned_to_name),'  Existing staff  ')
  assert.equal(await page.evaluate(()=>window.__expectedUpdatedAt),'2026-10-20T11:00:00Z')
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+'px cancellation overflow')
  await page.screenshot({path:join(tmpdir(),`cg-company-calendar-cancelled-history-${width}.png`),fullPage:true})
  await drawer.locator('select').filter({has:page.locator('option[value="confirmed"]')}).selectOption('confirmed')
  await drawer.getByRole('button',{name:'Save',exact:true}).click()
  await page.getByRole('heading',{name:'Edit Event',exact:true}).waitFor({state:'hidden'})
  assert.deepEqual(await page.evaluate(()=>window.__patch),{status:'confirmed'},'restoring is a revision-fenced update of the SAME row')
  assert.equal(await page.evaluate(()=>window.__savedEvent.id),'event')
  assert.equal(await page.evaluate(()=>window.__savedEvent.notes),'Local reviewed note')
  if(await page.locator('.calendar-filters').getAttribute('open')===null)await page.locator('.calendar-filters > summary').click()
  await page.getByRole('combobox',{name:'Event type',exact:true}).selectOption('all')
  assert.equal(await page.getByRole('button').filter({hasText:'Verified studio meeting 2026-10'}).count(),1,'cancel/restore never creates another calendar card')
  for(const response of ['null','error','throw','success']){
    await page.goto('http://127.0.0.1:54043/__company-calendar?create=1&mode='+response)
    await page.getByRole('heading',{name:'CG Calendar',exact:true}).waitFor()
    await page.locator('input[type=month]').fill('2026-10')
    await page.getByRole('button',{name:'Agenda',exact:true}).click()
    await page.getByRole('button',{name:'New event',exact:true}).click()
    assert.equal(await drawer.locator('input[type=\"datetime-local\"]').first().inputValue(),'2026-10-01T09:00','new event starts at 09:00 SAST in the selected month, independent of browser timezone')
    await drawer.locator('input').first().fill('One local creation attempt')
    await drawer.locator('textarea').fill('Original unsent wording')
    await drawer.getByRole('button',{name:'Create Event',exact:true}).click()
    if(response==='success'){
      await page.getByRole('heading',{name:'New event',exact:true}).waitFor({state:'hidden'})
      assert.equal(await page.evaluate(()=>window.__createCalls),1)
      await page.getByRole('button').filter({hasText:'One local creation attempt'}).waitFor()
     assert.equal(await page.getByRole('button').filter({hasText:'One local creation attempt'}).count(),1)
      continue
    }
    await drawer.getByRole('button',{name:'Retry readback',exact:true}).waitFor()
    assert.equal(await page.evaluate(()=>window.__createCalls),1)
    assert.match(await page.evaluate(()=>window.__creationId),/^[0-9a-f-]{36}$/)
    assert.equal(await drawer.getByRole('button',{name:'Create Event',exact:true}).count(),0)
    assert.ok(await drawer.locator('textarea').isDisabled())
    await page.keyboard.press('Escape')
    const unknownSave=page.getByRole('alertdialog',{name:'Leave unverified calendar save?',exact:true})
    await unknownSave.waitFor()
    await unknownSave.getByText(/The event may already exist/).waitFor()
    await unknownSave.getByRole('button',{name:'Stay',exact:true}).click()
    for(const mode of ['missing','denied','foreign','client','throw']){
      await page.evaluate(mode=>{window.__readMode=mode},mode)
      await drawer.getByRole('button',{name:'Retry readback',exact:true}).click()
      await drawer.getByText(mode==='throw'?'Readback is unavailable. No additional event was submitted.':'The exact event is still unverified. Retry readback or check the calendar; no additional event was submitted.',{exact:true}).waitFor()
      assert.equal(await page.evaluate(()=>window.__createCalls),1,'readback cannot repeat creation')
    }
    await page.evaluate(()=>{window.__readMode=null;window.__createdEvent.notes='Newer staff wording'})
    await page.screenshot({path:join(tmpdir(),`cg-calendar-creation-readback-${response}-${width}.png`),fullPage:true})
    await drawer.getByRole('button',{name:'Retry readback',exact:true}).click()
    await page.getByRole('heading',{name:'New event',exact:true}).waitFor({state:'hidden'})
    await page.getByRole('button').filter({hasText:'One local creation attempt'}).waitFor()
    assert.equal(await page.getByRole('button').filter({hasText:'One local creation attempt'}).count(),1)
    assert.equal(await page.evaluate(()=>window.__createCalls),1)
    assert.ok(await page.evaluate(()=>window.__readIds.every(id=>id===window.__creationId)))
    assert.equal(await page.evaluate(()=>window.__createdEvent.notes),'Newer staff wording')
  }
  // Teams-referenced labels/order keep current saved routes and authority intact.
  // Native multi-person assignment uses the ACTUAL page/panel, isolated data only.
  await page.goto('http://127.0.0.1:54043/__company-calendar?people=1')
  await page.getByRole('heading',{name:'CG Calendar',exact:true}).waitFor()
  await page.getByRole('group',{name:'Calendar view',exact:true}).getByRole('button',{name:'Month',exact:true}).waitFor()
  assert.equal(await page.getByRole('button',{name:'Work week',exact:true}).count(),1,'implemented Work week stays reachable alongside Month and Agenda')
  await page.getByLabel('Displayed month',{exact:true}).fill('2026-10')
  await page.getByRole('button',{name:'Agenda',exact:true}).click()
  await page.getByRole('button').filter({hasText:'Verified studio meeting 2026-10'}).click()
  const people=page.getByRole('region',{name:'Event people'})
  assert.ok(await page.evaluate(()=>{const people=document.querySelector('[aria-label=\"Event people\"]');const title=document.getElementById('calendar-event-title');const start=document.getElementById('calendar-event-start');return !!people&&!!title&&!!start&&!!(title.compareDocumentPosition(people)&Node.DOCUMENT_POSITION_FOLLOWING)&&!!(people.compareDocumentPosition(start)&Node.DOCUMENT_POSITION_FOLLOWING)}),'event flow follows Teams: title then people before scheduling details')
  await people.getByRole('checkbox',{name:'Camera operator',exact:true}).check()
  await people.getByRole('checkbox',{name:'Producer',exact:true}).check()
  const nativeDrawer=page.getByRole('heading',{name:'Edit Event',exact:true}).locator('..').locator('..')
  assert.ok(await nativeDrawer.getByRole('button',{name:'Save',exact:true}).isDisabled(),'people drafts cannot be lost through the separate event save')
  await page.keyboard.press('Escape')
  await page.getByRole('alertdialog').getByRole('button',{name:'Stay',exact:true}).click()
  await page.screenshot({path:join(tmpdir(),`cg-calendar-people-${width}.png`),fullPage:true})
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+'px event people overflow')
  await page.evaluate(()=>{window.__holdPeople=true})
  await people.getByRole('button',{name:'Save people',exact:true}).click()
  await page.waitForFunction(()=>typeof window.__finishPeople==='function')
  await page.keyboard.press('Escape')
  assert.equal(await page.getByRole('alertdialog').count(),0,'in-flight assignment cannot be abandoned as an unsaved draft')
  assert.ok(await nativeDrawer.getByRole('button',{name:'Close',exact:true}).isDisabled(),'close stays disabled during assignment submission')
  await page.evaluate(()=>{window.__holdPeople=false;window.__finishPeople()})
  await page.getByRole('heading',{name:'Edit Event',exact:true}).waitFor({state:'hidden'})
  assert.equal(await page.evaluate(()=>window.__peopleWrites),1)
  assert.deepEqual(await page.evaluate(()=>window.__peopleAttempt.profileIds),['person-a','person-b'])
  assert.equal(await page.evaluate(()=>window.__peopleAttempt.expectedUpdatedAt),'2026-10-20T11:00:00Z')
  await page.getByRole('button').filter({hasText:'Verified studio meeting 2026-10'}).click()
  await people.getByText('2 assigned',{exact:true}).waitFor()
  await people.getByRole('checkbox',{name:'Producer',exact:true}).uncheck()
  await page.evaluate(()=>{window.__losePeopleResponse=true})
  await people.getByRole('button',{name:'Save people',exact:true}).click()
  await people.getByRole('alert').waitFor()
  assert.equal(await page.evaluate(()=>window.__peopleWrites),2)
  await page.keyboard.press('Escape')
  await page.getByRole('alertdialog',{name:'Leave unverified calendar save?',exact:true}).getByText(/People may already be saved/).waitFor()
  await page.getByRole('alertdialog').getByRole('button',{name:'Stay',exact:true}).click()
  await page.evaluate(()=>{window.__peopleReadFail=false})
  await people.getByRole('button',{name:'Check saved people',exact:true}).click()
  await people.getByText('People saved.',{exact:true}).waitFor()
  assert.equal(await page.evaluate(()=>window.__peopleWrites),2,'readback must not repeat a lost-response write')
  assert.deepEqual(await page.evaluate(()=>window.__people.map(p=>p.id)),['person-a'])
  assert.ok(await nativeDrawer.getByRole('button',{name:'Save',exact:true}).isEnabled())
  await people.getByRole('checkbox',{name:'Producer',exact:true}).check()
  await page.evaluate(()=>{window.__rejectPeople=true;window.__losePeopleResponse=false})
  await people.getByRole('button',{name:'Save people',exact:true}).click()
  await people.getByText('Event changed. Reload and review people before saving.',{exact:true}).waitFor()
  assert.equal(await people.getByRole('button',{name:'Retry same save',exact:true}).count(),0,'definite revision refusal must allow a fresh reviewed attempt')
  assert.deepEqual(await page.evaluate(()=>window.__people.map(p=>p.id)),['person-a'])
  await nativeDrawer.getByRole('button',{name:'Close',exact:true}).click()
  await page.evaluate(()=>{window.__directoryFail=true})
  await page.getByRole('button').filter({hasText:'Verified studio meeting 2026-10'}).click()
  await people.getByText('Staff directory unavailable. Saved people are read-only; retry before editing.',{exact:true}).waitFor()
  assert.equal(await people.getByText('Camera operator',{exact:true}).count(),1,'saved people remain visible when directory fails')
  assert.equal(await people.getByRole('button',{name:'Save people',exact:true}).count(),0)
  await page.evaluate(()=>{window.__directoryFail=false;window.__rejectPeople=false;window.__people.push({id:'former-person',full_name:'Former helper',is_active:false})})
  await people.getByRole('button',{name:'Check saved people',exact:true}).click()
  await people.getByRole('checkbox',{name:/Former helper/}).uncheck()
  assert.ok(await people.getByRole('checkbox',{name:/Former helper/}).isDisabled(),'removed inactive identities cannot be re-added')
  await people.getByRole('button',{name:'Save people',exact:true}).click()
  await page.getByRole('heading',{name:'Edit Event',exact:true}).waitFor({state:'hidden'})
  assert.deepEqual(await page.evaluate(()=>window.__people.map(p=>p.id)),['person-a'])
  console.log('PASS '+width+'px: actual native event multi-person selection/save, dirty-details protection, SAST revision, lost-response receipt readback; assignment transport is simulated, not a provider or production write.')
  await page.goto('http://127.0.0.1:54043/__company-calendar?linked=1&event=00000000-0000-4000-8000-000000000010',{waitUntil:'domcontentloaded'})
  await page.getByRole('heading',{name:'Edit Event',exact:true}).waitFor()
  assert.equal(await page.locator('#calendar-event-title').inputValue(),'Exact linked event')
  assert.equal(await page.locator('input[type=month]').inputValue(),'2027-01','notice opens the event month, not current month')
  assert.equal(await page.evaluate(()=>window.__writes??0),0,'opening a notification cannot write')
  await page.getByRole('button',{name:'Close event details',exact:true}).click()
  await page.goto('http://127.0.0.1:54043/__company-calendar?linked=1&event=bad-id',{waitUntil:'domcontentloaded'})
  await page.getByText('This calendar link is invalid. Choose an event below.',{exact:true}).waitFor()
  assert.equal(await page.evaluate(()=>window.__readIds?.length??0),0,'invalid event IDs cannot query')
  await page.goto('http://127.0.0.1:54043/__company-calendar',{waitUntil:'domcontentloaded'})
  await page.getByRole('heading',{name:'CG Calendar',exact:true}).waitFor()
  await page.locator('input[type=month]').fill('2026-10')
  await page.getByRole('button',{name:'Agenda',exact:true}).click()
  await page.getByRole('button').filter({hasText:'Verified studio meeting 2026-10'}).waitFor()
  const beforeResume=await page.evaluate(()=>window.__eventReads)
  await page.evaluate(()=>{window.__savedEvent={...window.__event,title:'Updated from another device'};window.__holdEventRead=true;window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'))})
  await page.waitForFunction(()=>typeof window.__finishEventRead==='function')
  assert.ok(await page.getByRole('heading',{name:'CG Calendar',exact:true}).isVisible(),'background read cannot replace the page with a skeleton')
  await page.evaluate(()=>{window.__holdEventRead=false;window.__finishEventRead()})
  await page.getByRole('button').filter({hasText:'Updated from another device'}).waitFor()
  assert.equal(await page.evaluate(()=>window.__eventReads),beforeResume+1)
  await page.getByRole('button').filter({hasText:'Updated from another device'}).click()
  await page.locator('div.fixed.inset-y-0.right-0 textarea').fill('Protected local draft')
  const beforeDraft=await page.evaluate(()=>window.__eventReads)
  await page.evaluate(()=>{window.__savedEvent={...window.__event,title:'Second remote update'};window.dispatchEvent(new Event('focus'))})
  await page.waitForTimeout(400)
  assert.equal(await page.evaluate(()=>window.__eventReads),beforeDraft,'open drawer defers background reads')
  assert.equal(await page.locator('div.fixed.inset-y-0.right-0 textarea').inputValue(),'Protected local draft')
  await page.getByRole('button',{name:'Close event details',exact:true}).click()
  await page.getByRole('alertdialog').getByRole('button',{name:'Discard changes',exact:true}).click()
  await page.getByRole('button').filter({hasText:'Second remote update'}).waitFor()
  await page.evaluate(()=>{window.__eventReadFail=true;window.dispatchEvent(new Event('online'))})
  await page.getByText(/Could not refresh the calendar/).waitFor()
  assert.ok(await page.getByRole('button').filter({hasText:'Second remote update'}).isVisible(),'read failure retains observed event plus stale warning')
  await page.evaluate(()=>{window.__eventReadFail=false;window.dispatchEvent(new Event('online'))})
  await page.getByText(/Could not refresh the calendar/).waitFor({state:'hidden'})
  console.log('PASS '+width+'px: actual Calendar coalesced resume, retained page while reading, draft deferral, catch-up, failed-read truth/recovery')
  await page.goto('http://127.0.0.1:54043/__company-calendar?edit=1',{waitUntil:'domcontentloaded'})
  await page.getByRole('heading',{name:'CG Calendar',exact:true}).waitFor()
  await page.locator('input[type=month]').fill('2026-10')
  await page.getByRole('button',{name:'Agenda',exact:true}).click()
  await page.getByRole('button').filter({hasText:'Verified studio meeting 2026-10'}).click()
  await page.locator('div.fixed.inset-y-0.right-0 textarea').fill('Preserve this unsaved draft')
  await page.evaluate(()=>{window.__holdLinked=true;history.pushState({},'',location.pathname+'?edit=1&linked=1&event=00000000-0000-4000-8000-000000000010');window.dispatchEvent(new PopStateEvent('popstate'));window.dispatchEvent(new Event('focus'))})
  await page.waitForFunction(()=>typeof window.__finishLinked==='function')
  await page.evaluate(()=>window.__finishLinked())
  await page.getByText('Close the current event before opening the linked event.',{exact:true}).waitFor()
  assert.ok(await page.getByRole('button',{name:'Open linked event',exact:true}).isDisabled())
  assert.equal(await page.locator('div.fixed.inset-y-0.right-0 textarea').inputValue(),'Preserve this unsaved draft')
  await page.getByRole('button',{name:'Close event details',exact:true}).click()
  await page.getByRole('alertdialog').getByRole('button',{name:'Discard changes',exact:true}).click()
  await page.evaluate(()=>{window.__holdLinked=false;window.__linkedMissing=true})
  await page.getByRole('button',{name:'Open linked event',exact:true}).click()
  await page.getByText('This event could not be opened. It may have changed or no longer be available.',{exact:true}).waitFor()
  assert.equal(await page.getByRole('heading',{name:'Edit Event',exact:true}).count(),0,'delayed link is re-read, not an obsolete snapshot')
  await page.evaluate(()=>window.__linkedMissing=false)
  await page.getByRole('button',{name:'Retry linked event',exact:true}).click()
  await page.getByRole('heading',{name:'Edit Event',exact:true}).waitFor()
  assert.equal(await page.locator('#calendar-event-title').inputValue(),'Exact linked event')
  assert.equal(await page.evaluate(()=>window.__writes??0),0,'refresh and link opening never save or discard a draft automatically')
  console.log('PASS '+width+'px: exact calendar notice link/month, invalid-ID refusal and in-flight link protects unsaved draft')
  assert.deepEqual(errors,[])
  await page.close();console.log('PASS '+width+'px: actual Calendar layers/month/save/cancel/history/dirty-close guards; creation success and null/error/lost-response recovery use one insert with exact-ID read-only retries, cross-client refusal and newer staff preservation. Local adapter only; zero live writes.')
 }
}finally{await browser?.close();await server.close()}
