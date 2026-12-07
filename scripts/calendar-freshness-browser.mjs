// Actual pages and read-refresh lifecycle, isolated synthetic data only.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
if (!process.env.CG_PLAYWRIGHT_MODULE) throw Error('Existing local Playwright module required')
const { chromium } = await import(pathToFileURL(process.env.CG_PLAYWRIGHT_MODULE).href)
const plugin = {
  name: 'calendar-freshness-fixture', enforce: 'pre',
  resolveId(id) { if (id.startsWith('virtual:freshness-')) return '\0' + id },
  transform(code, id) {
    if (!id.replaceAll('\\', '/').endsWith('/pages/admin/MyDayPage.tsx')) return
    for (const source of ['../../contexts/AuthContext', '../../lib/commandCentre', '../../lib/planner', '../../lib/workforceMyDay']) code = code.replaceAll(`'${source}'`, "'virtual:freshness-data'")
    return code
  },
  load(id) {
    if (id === '\0virtual:freshness-data') return `
      import {useSyncExternalStore} from 'react';
      export const useAuth=()=>({profile:{id:useSyncExternalStore(listener=>{window.addEventListener('fixture-identity',listener);return()=>window.removeEventListener('fixture-identity',listener)},()=>window.__staffId??'fixture-staff'),full_name:'Camera operator',role:'staff'}});
      export const updateTaskStatus=async()=>{throw Error('No writes')};
      export const updatePlannerTaskStatus=updateTaskStatus,updateMonthlyDeliverableStatus=updateTaskStatus;
      export const getMyDayContext=async profile=>{
        window.__reads=(window.__reads??0)+1;
        const assigned=window.__assigned,owner=profile.id;
        if(window.__fail)throw Error('Synthetic unavailable');
        if(window.__hold)await new Promise(resolve=>window.__finish=resolve);
        const items=assigned&&owner==='fixture-staff'?[{id:'fixture-event',eventId:'fixture-event',source:'calendar_event',title:'Newly assigned shoot',date:'2027-01-04',priority:'normal',statusLabel:'Confirmed · Assigned to you',href:'/admin/cg-calendar',calendarAssignment:'verified_staff'}]:[];
        return {today:'2027-01-04',todayLabel:'Monday 4 January',userName:owner==='fixture-staff'?'Camera operator':'Other staff',diagnostics:{errors:window.__partial?['Synthetic source unavailable']:[]},overdue:[],dueToday:items,upcoming:[],tasks:[],events:items,deliverables:[],timelineBlocks:[],summary:{currentTask:null,nextTask:null,plannedMinutes:0,availableMinutes:540,workloadWarning:null}};
      };
      export const myDayDateLabel=item=>item.date,sourceAccent=()=>'',sourceLabel=()=> 'Calendar';
    `
    if (id === '\0virtual:freshness-entry') return `
      import React from 'react';import{createRoot}from'react-dom/client';import{MemoryRouter}from'react-router-dom';
      import MyDayPage from '/src/pages/admin/MyDayPage.tsx';import '/src/index.css';
      createRoot(document.getElementById('root')).render(React.createElement(MemoryRouter,null,React.createElement(MyDayPage)));
    `
  },
  configureServer(server) { server.middlewares.use((req,res,next)=>{
    if(req.url!=='/__calendar-freshness')return next();res.setHeader('Content-Type','text/html');
    res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module" src="/@id/virtual:freshness-entry"></script>')
  }) },
}
const server=await createServer({configFile:false,plugins:[plugin,react()],cacheDir:join(tmpdir(),'cg-calendar-freshness-cache'),optimizeDeps:{noDiscovery:true,include:['react','react-dom/client','react/jsx-dev-runtime','react-router-dom']},server:{host:'127.0.0.1',port:53995,strictPort:true,hmr:false}})
let browser
try {
  await server.listen();browser=await chromium.launch({headless:true,channel:process.env.CG_PLAYWRIGHT_CHANNEL||undefined})
  for(const width of [375,1440]){
    const page=await browser.newPage({viewport:{width,height:850}});const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto('http://127.0.0.1:53995/__calendar-freshness',{waitUntil:'domcontentloaded'})
    await page.getByText(/No assigned work/).waitFor()
    await page.evaluate(()=>{window.__assigned=true;window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'))})
    await page.getByText('Newly assigned shoot',{exact:true}).waitFor({timeout:2500})
    assert.equal(await page.evaluate(()=>window.__reads),2,'focus/visible coalesce into one read')
    await page.evaluate(()=>{window.__assigned=false;window.dispatchEvent(new Event('online'))})
    await page.getByText(/No assigned work/).waitFor()
    assert.equal(await page.getByText('Newly assigned shoot',{exact:true}).count(),0,'removal propagates too')
    await page.evaluate(()=>{window.__fail=true;window.dispatchEvent(new Event('focus'))})
    await page.getByText(/Could not refresh My Day/).waitFor()
    assert.equal(await page.getByText(/No assigned work/).count(),0,'stale empty read cannot claim no work')
    await page.evaluate(()=>{window.__fail=false;window.__assigned=true;window.dispatchEvent(new Event('online'))})
    await page.getByText('Newly assigned shoot',{exact:true}).waitFor()
    assert.equal(await page.getByText(/Could not refresh My Day/).count(),0)
    await page.evaluate(()=>{window.__partial=true;window.dispatchEvent(new Event('online'))})
    await page.getByText(/Could not refresh all My Day sources/).waitFor()
    assert.equal(await page.getByText('Capacity',{exact:true}).count(),0,'partial refresh cannot assert capacity')
    await page.evaluate(()=>{window.__partial=false;window.dispatchEvent(new Event('online'))})
    await page.getByText(/Could not refresh all My Day sources/).waitFor({state:'hidden'})
    await page.evaluate(()=>{window.__hold=true;window.dispatchEvent(new Event('focus'))})
    await page.waitForFunction(()=>typeof window.__finish==='function')
    await page.evaluate(()=>{window.__hold=false;window.__staffId='other-staff';window.dispatchEvent(new Event('fixture-identity'))})
    await page.getByText('Other staff',{exact:true}).waitFor()
    await page.evaluate(()=>window.__finish())
    await page.waitForTimeout(300)
    assert.equal(await page.getByText('Newly assigned shoot',{exact:true}).count(),0,'late old-profile read cannot populate new staff context')
    assert.ok(await page.getByText('Other staff',{exact:true}).isVisible())
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.deepEqual(errors,[])
    console.log('PASS actual My Day '+width+'px: remote assign/remove, coalesced resume, failed-read truth, recovery, no overflow')
    await page.close()
  }
}finally{await browser?.close();await server.close()}
