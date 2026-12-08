// Actual staff shell/Calendar/My Day/task editor and unchanged client benchmark.
// Synthetic reads only; all non-local traffic and application writes are refused.
import assert from 'node:assert/strict'
import { readFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
if(!process.env.CG_PLAYWRIGHT_MODULE)throw Error('Existing local Playwright required')
const {chromium}=await import(pathToFileURL(process.env.CG_PLAYWRIGHT_MODULE).href)
const output=process.env.CG_DESIGN_OUTPUT??join(tmpdir(),'cg-staff-design')
mkdirSync(output,{recursive:true})
const baseline=process.env.CG_DESIGN_BASELINE==='1'
const existing=readFileSync('scripts/company-calendar-readiness-browser.mjs','utf8')
const people=existing.match(/const peopleAdapter = `([\s\S]*?)`\r?\nconst fixture/)[1]
const plannerData=readFileSync('scripts/planner-views-browser.mjs','utf8').match(/const adapter = `([\s\S]*?)`\r?\nconst fixture/)[1]
 .replaceAll('2026-10','2026-12').replaceAll('Synthetic Studio','Example client').replaceAll('Synthetic Producer','Example teammate')
 .replaceAll('Studio work','Production').replaceAll('Studio shoot','Client content shoot').replaceAll('Brief without date','Prepare the shoot brief').replaceAll('Date needs correction','Review the final cut').replaceAll('2026-02-30','2026-12-22');
const contentData=`
 export const listActiveClients=async()=>({data:[{id:'00000000-0000-4000-8000-000000000099',name:'Example client'}],error:null});
 export const listStaffProfiles=async()=>({data:[{id:'person-a',full_name:'Example teammate',role:'staff'}],error:null,migrationNeeded:false});
 export const listRuns=async()=>({data:[{id:'run-1',client_id:'00000000-0000-4000-8000-000000000099',name:'Product content shoot',run_date:'2026-12-16',start_time:'09:00',location:'Client location',lead_user_id:'person-a',lead_name:'Example teammate',helper_names:[],status:'planning',calendar_event_id:null,updated_at:'2026-12-01T08:00:00Z'}],error:null,migrationNeeded:false});
 export const listContentGuidelineDocuments=async()=>({data:[],error:null,migrationNeeded:false}),listCompanyEventsByIds=async()=>({data:[],error:null}),listGuidelineVideos=async()=>({data:[],error:null}),listRunItems=async()=>({data:[],error:null}),getGuidelineForRun=async()=>({data:null,error:null});
 const refuse=async()=>{window.__writes=(window.__writes??0)+1;throw Error('No content mutation in visual fixture')};
 export const addRunItem=refuse,createRunWithCalendarEvent=refuse,ensureGuidelineForRun=refuse,removeRunItem=refuse,transitionVideo=refuse,updateRunLinked=refuse,updateRunItem=refuse;
`;
const data=`
 import {businessMonthKey} from '/src/lib/businessTime';
 export {EVENT_TYPES,EVENT_TYPE_LABELS,EVENT_STATUS_LABELS} from '/src/lib/companyCalendar';
 export {PLANNER_TASK_STATUS_LABELS} from '/src/lib/planner';
 export const useAuth=()=>({profile:{id:'00000000-0000-4000-8000-000000000001',full_name:'Christie-Ann',role:location.pathname.startsWith('/client')?'client':'admin',client_id:'00000000-0000-4000-8000-000000000099'},signOut:async()=>{throw Error('No sign-out in fixture')}});
 export const ClientPicker=()=>null;
 const names=['Studio planning','Content shoot','Client catch-up','Product photography','Edit review','Team planning'];
 export const listCompanyEvents=async from=>{
  const month=businessMonthKey(from);const events=names.map((title,i)=>({id:'00000000-0000-4000-8000-'+String(i+10).padStart(12,'0'),title,event_type:i===1?'shoot':i===3?'shoot':'meeting',client_name:i===1?'Garden & Home':i===3?'Modern Living':null,client_id:null,start_at:month+'-'+String(i+7).padStart(2,'0')+'T'+(i===0?'08':'09')+':00:00+02:00',end_at:month+'-'+String(i+7).padStart(2,'0')+'T11:00:00+02:00',status:'confirmed',all_day:false,location:i===1?'Client location':'CG studio',notes:null,assigned_to_name:i===1?'Camera operator; Producer':'Studio team',client_visible:false,updated_at:'2026-12-01T08:00:00Z'}));window.__event=events[1];window.__events=events;return {data:events,error:null};
 };
 export const getCompanyEvent=async id=>({data:window.__events?.find(e=>e.id===id),error:null});
 export const listPlannerTasksDueBetween=async()=>({data:[],error:null}),materializeRecurringTasks=async()=>({created:0,error:null});
 const refuse=async()=>{window.__writes=(window.__writes??0)+1;throw Error('Fixture refuses all writes')};
 export const createCompanyEvent=refuse,updateCompanyEvent=refuse,supersedeNativeCompanyEvent=refuse,setCompanyEventClientVisibility=refuse;
 export const listPipelineVideos=async()=>({data:[],error:null}),listRuns=async()=>({data:[],error:null});
 export const listPlannerWorkloadSummary=async()=>({data:[],error:null}),listPlannerWorkloadTasks=async()=>({data:[],error:null});
 export const updateTaskStatus=refuse,updatePlannerTaskStatus=refuse,updateMonthlyDeliverableStatus=refuse;
 export const getMyDayContext=async()=>{
  const first={id:'task-1',source:'planner_task',title:'Prepare the December client campaign',date:'2026-12-07',priority:'normal',statusLabel:'In progress',clientName:'Garden & Home',assignedTo:'Christie-Ann',href:'/admin/work?tab=board'};
  const second={...first,id:'task-2',title:'Review the new product photographs',statusLabel:'To do',clientName:'Modern Living'};
  return {today:'2026-12-07',todayLabel:'Monday 7 December',userName:'Christie-Ann',diagnostics:{errors:[]},overdue:[],dueToday:[first,second],upcoming:[],tasks:[first,second],events:[],deliverables:[],timelineBlocks:[],summary:{currentTask:first,nextTask:second,plannedMinutes:180,availableMinutes:540,workloadWarning:null}};
 };
 export const myDayDateLabel=item=>item.date==='2026-12-07'?'Today':item.date,sourceAccent=()=>'',sourceLabel=()=> 'Task';
 export const listMyNotifications=async()=>({data:[],error:null}),unreadNotificationCount=async()=>({count:0,error:null}),refreshAssistantDayNotifications=async()=>{window.__notificationChecks=(window.__notificationChecks??0)+1;return {data:null,error:null}};
 export const markAllNotificationsRead=refuse,markNotificationRead=refuse,dismissAssistantNotification=refuse,snoozeAssistantNotification=refuse,safeNotificationLink=()=>null;
`
const fixture={name:'staff-design',enforce:'pre',
 resolveId(id){if(id.startsWith('virtual:staff-design-'))return '\0'+id},
 transform(code,id){
  const p=id.replaceAll('\\','/');const relative=p.includes('/src/')?'src/'+p.split('/src/').at(-1):'';
  if(baseline&&['src/pages/admin/AdminLayout.tsx','src/pages/admin/CompanyCalendarPage.tsx','src/components/CalendarPeoplePanel.tsx','src/pages/admin/MyDayPage.tsx','src/components/ui/Buttons.tsx','src/components/ui/PremiumCard.tsx','src/components/ui/States.tsx','src/components/layout/PageShell.tsx','src/components/operations/TaskDetailDrawer.tsx'].includes(relative))code=execFileSync('git',['show','41f06424:'+relative],{encoding:'utf8'});
  if(p.endsWith('/contexts/AuthContext.tsx'))return `export {useAuth} from 'virtual:staff-design-data'`;
  if(p.endsWith('/lib/notifications.ts'))return `export * from 'virtual:staff-design-data'`;
  if(p.endsWith('/components/CalendarPeoplePanel.tsx'))return code.replace("from '../lib/calendarPeople'","from 'virtual:staff-design-people'");
  if(p.endsWith('/pages/admin/CompanyCalendarPage.tsx'))return code.replace(/from '(\.\.\/\.\.\/(?:lib\/(?:companyCalendar|planner|recurrence)|contexts\/AuthContext))'/g,"from 'virtual:staff-design-data'");
  if(p.endsWith('/pages/admin/PlannerPage.tsx'))return code.replace(/from '(\.\.\/\.\.\/(?:lib\/(?:planner|recurrence)|contexts\/AuthContext))'/g,"from 'virtual:staff-design-planner'");
  if(p.endsWith('/pages/admin/ContentWorkflowPage.tsx'))return code.replace(/from '(\.\.\/\.\.\/lib\/(?:contentWorkflow|companyCalendar|commandCentre))'/g,"from 'virtual:staff-design-content'");
  if(p.endsWith('/pages/admin/MyDayPage.tsx')){for(const source of ['../../lib/commandCentre','../../lib/planner','../../lib/workforceMyDay'])code=code.replaceAll(`'${source}'`,"'virtual:staff-design-data'");return code}
  if(p.endsWith('/pages/admin/MyWorkPage.tsx'))return code.replace("from '../../lib/contentWorkflow'","from 'virtual:staff-design-data'").replace("from '../../lib/planner'","from 'virtual:staff-design-data'");
  return code
 },
 load(id){if(id==='\0virtual:staff-design-data')return data;if(id==='\0virtual:staff-design-people')return people;if(id==='\0virtual:staff-design-planner')return plannerData;if(id==='\0virtual:staff-design-content')return contentData;
  if(id==='\0virtual:staff-design-entry')return `
   import React from 'react';import{createRoot}from'react-dom/client';import{BrowserRouter,Routes,Route}from'react-router-dom';
   import Layout from '/src/pages/admin/AdminLayout.tsx';import Calendar from '/src/pages/admin/CompanyCalendarPage.tsx';import Work from '/src/pages/admin/MyWorkPage.tsx';
   import Content from '/src/pages/admin/ContentWorkflowPage.tsx';
   import {TaskDetailDrawer} from '/src/components/operations/TaskDetailDrawer.tsx';
   import{ClientPortalShell}from'/src/components/client/ClientPortalShell.tsx';import{ClientPortalContext}from'/src/components/client/ClientPortalContext.ts';import Home from'/src/pages/client/ClientPortalHome.tsx';
   import'/src/index.css';${baseline?'':"import'/src/styles/staff-workspace.css';"}
   const client={id:'00000000-0000-4000-8000-000000000099',name:'Garden & Home',logo_url:null};
   function Task(){return React.createElement(React.Fragment,null,React.createElement(Work),new URLSearchParams(location.search).has('task-editor')&&React.createElement(TaskDetailDrawer,{task:{id:'task-1',title:'Prepare the December client campaign',notes:'Review the finished designs and confirm the client feedback.',status:'to_do',priority:'normal',bucket:'Once-off',client_id:null,client_name:null,assigned_to_user_id:null,data_origin:'command_centre',assigned_to_name:'Camera operator',due_date:'2026-12-10'},staffProfiles:[{id:'person-a',full_name:'Camera operator'},{id:'person-b',full_name:'Producer'}],onClose:()=>{},onSaved:()=>{throw Error('No write')},isAdmin:true}))}
   createRoot(document.getElementById('root')).render(React.createElement(BrowserRouter,null,React.createElement(Routes,null,
    React.createElement(Route,{path:'/admin',element:React.createElement(Layout)},React.createElement(Route,{path:'cg-calendar',element:React.createElement(Calendar)}),React.createElement(Route,{path:'work',element:React.createElement(Task)}),React.createElement(Route,{path:'content',element:React.createElement(Content)})),
    React.createElement(Route,{path:'/client',element:React.createElement(ClientPortalContext.Provider,{value:{client}},React.createElement(ClientPortalShell,{client},React.createElement(Home)))}))));
  `
 },
 configureServer(server){server.middlewares.use((req,res,next)=>{if(!['/admin/','/client'].some(prefix=>req.url?.startsWith(prefix)))return next();res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module" src="/@id/virtual:staff-design-entry"></script>')})},
}
const server=await createServer({configFile:false,plugins:[fixture,react()],cacheDir:join(tmpdir(),'cg-staff-design-'+baseline),optimizeDeps:{noDiscovery:true,include:['react','react-dom/client','react/jsx-dev-runtime','react-router-dom']},define:{'import.meta.env.VITE_SUPABASE_URL':JSON.stringify('http://127.0.0.1:1'),'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY':JSON.stringify('synthetic-local-key')},server:{host:'127.0.0.1',port:54047,strictPort:true,hmr:false}})
let browser
try{
 await server.listen();browser=await chromium.launch({headless:true,channel:process.env.CG_PLAYWRIGHT_CHANNEL||undefined});
 for(const width of [1440,390]){
  const page=await browser.newPage({viewport:{width,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install({time:new Date('2026-12-07T10:00:00+02:00')});
  await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin==='http://127.0.0.1:54047')return route.continue();assert.equal(url.origin,'http://127.0.0.1:1','No external request');const rpc=url.pathname.split('/').at(-1);assert.ok(route.request().method()==='GET'||['client_published_reports','client_monthly_strategy','client_portal_visibility_contract_version','client_portal_month_ahead_posts_v2','client_portal_month_ahead_events','website_lead_metrics'].includes(rpc),'No application write: '+route.request().method()+' '+url.pathname);return route.fulfill({json:rpc==='client_portal_visibility_contract_version'?1:[]})});
  await page.goto('http://127.0.0.1:54047/admin/cg-calendar',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'CG Calendar',exact:true}).waitFor();
  if(!baseline){await page.clock.runFor(2000);await page.waitForFunction(()=>window.__notificationChecks>0);assert.equal(await page.getByRole('button',{name:'Open CG Assistant',exact:true}).count(),0,'actual shell has no legacy floating chat launcher');assert.ok(await page.locator('main').isVisible());}
  await page.screenshot({path:join(output,`${baseline?'before':'after'}-calendar-${width}.png`),fullPage:true});
  if(!baseline){assert.equal(await page.locator('.calendar-weekday').first().textContent(),'Mon');const seventh=page.locator('[data-calendar-date="2026-12-07"]');if(width===1440)assert.equal(await seventh.evaluate(el=>[...el.parentElement.children].indexOf(el)%7),0,'Monday-first aligns7December');}
  if(width<768)await page.getByRole('button',{name:'Agenda',exact:true}).click();
  await page.evaluate(()=>{window.__people=[{id:'person-a',full_name:'Camera operator',is_active:true},{id:'person-b',full_name:'Producer',is_active:true}]});
  await page.getByRole('button').filter({hasText:'Content shoot'}).first().click();await page.getByRole('heading',{name:'Edit Event',exact:true}).waitFor();
  await page.getByRole('checkbox',{name:'Producer',exact:true}).waitFor();
  if(!baseline){await page.getByRole('checkbox',{name:'Producer',exact:true}).uncheck();assert.equal(await page.getByRole('checkbox',{name:'Producer',exact:true}).isChecked(),false);await page.getByRole('checkbox',{name:'Producer',exact:true}).check();}
  await page.screenshot({path:join(output,`${baseline?'before':'after'}-people-${width}.png`),fullPage:false});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(await page.evaluate(()=>window.__writes??0),0);
  await page.goto('http://127.0.0.1:54047/admin/work?tab=my-day',{waitUntil:'domcontentloaded'});await page.getByText('Prepare the December client campaign',{exact:true}).first().waitFor();
  await page.screenshot({path:join(output,`${baseline?'before':'after'}-work-${width}.png`),fullPage:true});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(!baseline&&width===1440){await page.getByRole('button',{name:'Collapse navigation',exact:true}).click();assert.ok(await page.getByRole('button',{name:'Expand navigation',exact:true}).isVisible());await page.getByRole('button',{name:'Expand navigation',exact:true}).click();}
  if(!baseline&&width<768){await page.getByRole('button',{name:'More',exact:true}).click();await page.getByRole('searchbox',{name:'Find a page',exact:true}).fill('Calendar');assert.ok(await page.locator('#staff-mobile-navigation').getByRole('link',{name:'CG Calendar',exact:true}).isVisible());}
  await page.goto('http://127.0.0.1:54047/admin/work?tab=my-day&task-editor=1',{waitUntil:'domcontentloaded'});await page.getByText('Task Detail',{exact:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'task editor cannot overflow the viewport');
  if(width<768&&!baseline)assert.ok(await page.locator('[data-staff-task-editor] input').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=16),'phone task fields must not trigger focus zoom');
  if(!baseline){assert.equal(await page.getByLabel('Status',{exact:true}).locator('option:checked').textContent(),'To do');await page.getByLabel('Assigned to',{exact:true}).selectOption('person-b');assert.equal(await page.getByLabel('Assigned to',{exact:true}).inputValue(),'person-b');await page.getByLabel('Assigned to',{exact:true}).selectOption('');await page.getByRole('button',{name:'Cancel changes',exact:true}).click();assert.equal(await page.getByLabel('Priority',{exact:true}).locator('option:checked').textContent(),'Normal');}
  await page.screenshot({path:join(output,`${baseline?'before':'after'}-task-${width}.png`),fullPage:false});
  if(!baseline){
   await page.goto('http://127.0.0.1:54047/admin/work?tab=board',{waitUntil:'domcontentloaded'});
   const card=page.locator('.planner-work-card').filter({hasText:'Client content shoot'});await card.waitFor();
   const neutral=await card.evaluate(el=>getComputedStyle(el).backgroundColor.match(/[\d.]+/g).map(Number));assert.ok(neutral[1]<=neutral[2]&&neutral[1]-neutral[0]<=8,'task cards must use neutral dark surfaces, not the rejected flat green');
   await page.screenshot({path:join(output,`after-workspace-team-board-${width}.png`),fullPage:true});
   await card.click();await page.getByRole('combobox',{name:'Assigned to',exact:true}).fill('Example');await page.getByRole('listbox',{name:'Active people',exact:true}).waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.screenshot({path:join(output,`after-workspace-team-people-${width}.png`),fullPage:false});
   assert.equal(await page.evaluate(()=>window.__writes??0),0);
   await page.goto('http://127.0.0.1:54047/admin/content',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'Content',exact:true}).waitFor();
   await page.getByText('Product content shoot',{exact:true}).first().waitFor();
   await page.screenshot({path:join(output,`after-content-workspace-${width}.png`),fullPage:true});
   const runs=page.getByRole(width<768?'tab':'button',{name:width<768?/^Runs/:/^Content Runs/}).filter({visible:true});await runs.click();await page.getByText('Product content shoot',{exact:true}).first().waitFor();
   assert.ok(page.url().includes('tab=runs'));assert.equal(await page.evaluate(()=>window.__writes??0),0);
  }
  await page.goto('http://127.0.0.1:54047/client',{waitUntil:'domcontentloaded'});await page.getByRole('link',{name:'View the plan',exact:true}).waitFor();
  await page.getByText('GH',{exact:true}).nth(1).waitFor();
  await page.mouse.move(0,0);await page.screenshot({path:join(output,`${baseline?'before':'after'}-approved-client-benchmark-${width}.png`),fullPage:true});
  const clientStyle=()=>[...document.querySelectorAll('[data-client-portal] h1,[data-client-portal] h2,[data-client-portal] a,[data-client-portal] button,[data-client-portal] .cg-section')].map(el=>{const s=getComputedStyle(el);return [s.color,s.background,s.borderRadius,s.fontSize,s.fontWeight,s.padding]});
  const direct=await page.evaluate(clientStyle);await page.evaluate(()=>document.body.setAttribute('data-staff-shell',''));assert.deepEqual(await page.evaluate(clientStyle),direct,'staff preview wrapper must not restyle the approved client interface');
  assert.deepEqual(errors,[]);console.log(`PASS ${baseline?'baseline':'redesign'} ${width}px: actual staff shell/calendar/people/work/task and unchanged client benchmark; read-only synthetic data`);await page.close();
 }
}finally{await browser?.close();await server.close()}
