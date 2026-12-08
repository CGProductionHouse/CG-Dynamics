import { staffWorkspaceVisual } from './lib/staff-workspace-visual.mjs'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

if (!process.env.CG_PLAYWRIGHT_MODULE) throw new Error('Set CG_PLAYWRIGHT_MODULE to a local Playwright module')
const { chromium } = await import(pathToFileURL(process.env.CG_PLAYWRIGHT_MODULE).href)
const fixture = {
  name: 'planning-workspace-fixture', enforce: 'pre',
  resolveId(id) { if (id === 'virtual:planning-workspace' || id === 'virtual:planning-data') return `\0${id}` },
  transform(code, id) {
    if (!id.replaceAll('\\', '/').endsWith('/pages/admin/ClientSchedulePage.tsx')) return
    code = code.replaceAll(/from '\.\.\/\.\.\/(?:lib|components|contexts)\/[^']+'/g, source => source.includes('/businessTime') ? source : "from 'virtual:planning-data'")
    return `${code}\nexport { ScheduleReviewSection };`
  },
  load(id) {
    if (id === '\0virtual:planning-data') return `
      import React from 'react';
      export const ContentProductionPanel = () => null;
      export const ClientSchedulePlanSharing = () => null;
      export const VIDEO_STATUS_LABELS = {};
      export const ActionButton = () => null;
      export const EmptyState = () => null;
      export { ClientPicker } from '/src/components/ClientPicker.tsx';
      export const listGuideIdeasForDeliverables = async () => ({data:[]});
      export const listActiveClients = async () => ({data:[{id:'client-1',name:'Example client'}],error:null});
      export const useVisualViewportBottomInset = () => 0;
      export const useAuth = () => ({profile:{role:'admin'}});
      export const isManagerRole = () => true;
      export { CALENDAR_HEADERS, monthGridCells, todayIso } from '/src/lib/scheduleCalendar.ts';
      export const listPendingScheduleChanges = async () => ({data:window.__planningRequests ?? [],error:window.__planningError ? {message:'Read unavailable'} : null});
      export const listMyScheduleChangeRequests = async () => ({data:[],error:null});
      export const approveScheduleChange = async () => ({error:null});
      export const rejectScheduleChange = async () => ({error:null});
      export const saveScheduleDeliverable = async () => ({error:null});
      export const updateAssignedScheduleStatus = async () => ({error:null});
      export { PACKAGE_DELIVERABLE_TYPES, SIMPLIFIED_STATUS_LABELS, SIMPLIFIED_STATUS_OPTIONS, SIMPLIFIED_TO_BACKEND_STATUS, isNeedsActionStatus, isPostedOrHistoryStatus, matchesScheduleStatusFilter, monthKey, normalizeScheduleStatus, listPastDatedScheduleItems } from '/src/lib/planner.ts';
      const rows=month=>[{id:'schedule-1',client_id:'client-1',title:'Product showcase photo',code:'F',instance_number:1,deliverable_type:'photo',month:month.slice(0,7)+'-01',production_status:'not_started',scheduled_date:month.slice(0,7)+'-16',due_date:month.slice(0,7)+'-16',assigned_to_name:'Example teammate',channels:['facebook','instagram'],notes:null,updated_at:'2026-12-01T08:00:00Z'}];
      export const listMonthlyDeliverablesByMonth = async month => ({data:rows(month),error:null});
      export const listMonthlyDeliverablesByYear = async year => ({data:rows(year+'-12'),error:null});
    `
    if (id === '\0virtual:planning-workspace') return `
      import React from 'react'; import { createRoot } from 'react-dom/client';
      import { MemoryRouter } from 'react-router-dom';
      import Page, { ScheduleReviewSection } from '/src/pages/admin/ClientSchedulePage.tsx'; import '/src/index.css';
      const request = new URLSearchParams(location.search).get('state');
      window.__planningError = request === 'error';
      window.__planningRequests = request === 'pending' ? [{id:'request-1',requested_by_name:'Staff member',reason:'Client requested a date change',change:{scheduled_date:'2026-10-14'},deliverable:{code:'DP',instance_number:1,title:'Exact client post',scheduled_date:'2026-10-12'}}] : [];
      createRoot(document.getElementById('root')).render(React.createElement(MemoryRouter,null,request==='workspace'?React.createElement(Page):React.createElement(ScheduleReviewSection,{canReview:true,onApplied:async()=>{}})));
    `
  },
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (!req.url?.startsWith('/__planning-workspace')) return next()
      res.setHeader('Content-Type', 'text/html')
      res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="background:#060d0c"><div id="root"></div><script type="module" src="/@id/virtual:planning-workspace"></script></body></html>')
    })
  },
}
const server = await createServer({ configFile: false, plugins: [staffWorkspaceVisual(fixture), react()], cacheDir: join(tmpdir(), 'cg-planning-workspace-cache'), optimizeDeps: { noDiscovery: true, include: ['react', 'react-dom/client', 'react/jsx-dev-runtime', 'react-router-dom'] }, server: { host: '127.0.0.1', port: 53996, strictPort: true, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({headless:true,channel:process.env.CG_PLAYWRIGHT_CHANNEL||undefined})
  for (const width of [1440, 375]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } })
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin === new URL(server.resolvedUrls.local[0]).origin && route.request().method() === 'GET') return route.continue()
      if (url.origin === 'http://127.0.0.1:1' && route.request().method() === 'GET') return route.fulfill({json:[]})
      errors.push('Workspace fixture refused non-local or write request')
      return route.abort()
    })
    const errors = []
    page.on('pageerror', error => { errors.push(error.message); console.error('Fixture runtime:',error.message) })
    await page.goto('http://127.0.0.1:53996/__planning-workspace?state=empty')
    await page.getByText('No pending or personal requests.').waitFor()
    assert.ok(await page.getByRole('button', { name: 'Refresh requests' }).isVisible())
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px empty overflow`)
    await page.screenshot({ path: join(tmpdir(), `cg-planning-empty-${width}.png`), fullPage: true })
    await page.goto('http://127.0.0.1:53996/__planning-workspace?state=pending')
    await page.getByText('Exact client post').waitFor()
    assert.ok(await page.getByRole('button', { name: 'Approve' }).isVisible())
    assert.ok(await page.getByRole('button', { name: 'Reject' }).isVisible())
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px pending overflow`)
    await page.goto('http://127.0.0.1:53996/__planning-workspace?state=error')
    await page.getByRole('alert').getByText('Read unavailable').waitFor()
    assert.equal(await page.getByText('No pending or personal requests.').count(), 0)
    await page.goto('http://127.0.0.1:53996/__planning-workspace?state=workspace')
    await page.getByRole('heading',{name:'Client Schedule',exact:true}).waitFor()
    await page.getByRole('button',{name:'Grid',exact:true}).click()
    await page.getByText('Product showcase photo',{exact:true}).filter({visible:true}).first().waitFor()
    await page.screenshot({path:join(tmpdir(),`cg-client-schedule-${width}.png`),fullPage:true})
    for(const name of ['Board','Calendar','Charts','Year overview','Grid']){
      await page.getByRole('button',{name,exact:true}).click()
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${width}px ${name} schedule overflow`)
    }
    assert.deepEqual(errors, [])
    await page.close()
    console.log(`PASS ${width}px: compact empty, pending controls, read error and no overflow`)
  }
} finally { if (browser) await browser.close(); await server.close() }
