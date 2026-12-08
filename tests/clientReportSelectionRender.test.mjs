import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { createServer } from 'vite'

let server, Dashboard, hooks, context
const first = { id: 'report-september', platform: null, period_start: '2026-09-01', period_end: '2026-09-30', status: 'published', posts: [] }
const second = { ...first, id: 'report-august', period_start: '2026-08-01', period_end: '2026-08-31' }

before(async () => {
  server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true },
    esbuild: { jsx: 'automatic' }, define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('http://127.0.0.1:1'),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('local-public-fixture'),
    }, plugins: [{
      name: 'report-selection-render-fixture', enforce: 'pre',
      resolveId(id) { if (id.startsWith('virtual:report-selection-')) return `\0${id}` },
      load(id) {
        if (id === '\0virtual:report-selection-hooks') return `let values=[],index=0;export function reset(next){values=next;index=0}
          export function useState(){return[values[index++],()=>{}]}export function useEffect(){}export function useMemo(fn){return fn()}export function useRef(value){return{current:value}}`
        if (id === '\0virtual:report-selection-context') return `export let scope;export function setScope(value){scope=value}export function useClientPortal(){return{client:{id:scope.clientId,name:'Fixture client',active:scope.active},previewClientId:scope.preview?scope.clientId:null}}`
        if (id === '\0virtual:report-selection-auth') return `import{scope}from'virtual:report-selection-context';export function useAuth(){return{profile:{id:'fixture-profile',client_id:scope.clientId,role:scope.role??(scope.preview?'admin':'client')}}}`
        if (id === '\0virtual:report-selection-view') return `import React from'react';export function ClientReportView({report,initialTab}){return React.createElement('p',{'data-report-id':report.id,'data-report-tab':initialTab},report.id)}export function ClientPerformanceWithoutReport({tab,clientWebsiteTraffic,websiteReport,websitePanel}){return React.createElement('p',{'data-website-tab':tab,'data-live-traffic':String(clientWebsiteTraffic),'data-staff-host':websitePanel?.props.website.canonicalHost,'data-history-host':websiteReport?.identity.canonicalHost})}export function EmptyReportState({title}){return React.createElement('p',null,title)}`
        if (id === '\0virtual:report-selection-empty') return `export function ClientMonthAhead(){return null}export function ClientServiceExpansion(){return null}`
      },
      transform(source, id) {
        if (!id.replaceAll('\\', '/').endsWith('/pages/client/Dashboard.tsx')) return
        return source.replace("from 'react'", "from 'virtual:report-selection-hooks'")
          .replace("from '../../components/client/ClientPortalContext'", "from 'virtual:report-selection-context'")
          .replace("from '../../contexts/AuthContext'", "from 'virtual:report-selection-auth'")
          .replace("from './ClientReportView'", "from 'virtual:report-selection-view'")
          .replace("from '../../components/client/ClientMonthAhead'", "from 'virtual:report-selection-empty'")
          .replace("from '../../components/client/ClientServiceExpansion'", "from 'virtual:report-selection-empty'")
      },
    }] })
  Dashboard = (await server.ssrLoadModule('/src/pages/client/Dashboard.tsx')).default
  hooks = await server.ssrLoadModule('virtual:report-selection-hooks')
  context = await server.ssrLoadModule('virtual:report-selection-context')
})
after(async () => { await server?.close() })

function render({ selected = second.id, loaded = first, pending = false, error = null, clientId = 'fixture-client', preview = false, active = true, role, path = '/client/performance' } = {}) {
  // Real Dashboard render at the state immediately after selection, before its
  // passive effect clears the preceding report and begins the next read.
  hooks.reset([[first, second], selected, loaded, [], null, 'no-activity', null, [], [], false, null, false, false, pending, error])
  context.setScope({ clientId, preview, active, role })
  return renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, createElement(Dashboard)))
}

test('new month selection cannot display the previous report before its loading effect runs', () => {
  const html = render()
  assert.doesNotMatch(html, /data-report-id="report-september"/)
  assert.match(html, /aria-busy="true"/)
  assert.match(html, /aria-pressed="true"[^>]*>August 2026/)
})

test('settled matching reports render normally and unavailable reads keep their existing state', () => {
  assert.match(render({ selected: first.id }), /data-report-id="report-september"/)
  assert.match(render({ loaded: null }), /Select a month/)
  assert.doesNotMatch(render({ pending: true }), /data-report-id=/)
  assert.match(render({ error: 'Unavailable' }), /Performance is temporarily unavailable/)
})

test('an exact managed client opens recent Website traffic even when September is the only loaded report', () => {
  const clientId = 'ed7aa1ae-de21-4151-a8f9-54796b234c1f'
  const loaded = { ...first, website_report: { identity: { canonicalHost: 'www.piekgroup.co.za' } } }
  const result = render({ clientId, loaded, selected: first.id })
  assert.match(result, /data-website-tab="web" data-live-traffic="true" data-history-host="www\.piekgroup\.co\.za"/)
  assert.doesNotMatch(result, /data-report-id|Choose a month|September 2026/)
  assert.match(render({ clientId, loaded: null, pending: true }), /data-website-tab="web" data-live-traffic="true"/)
  assert.doesNotMatch(render({ clientId, loaded, selected: second.id }), /data-history-host/)
  assert.doesNotMatch(render({ clientId, loaded: { ...loaded, website_report: { identity: { canonicalHost: 'other.example' } } }, selected: first.id }), /data-history-host/)
  assert.match(render({ clientId, loaded, selected: first.id, path: '/client/performance?tab=overview' }), /data-report-id="report-september" data-report-tab="overview"/)
  assert.match(render({ clientId, loaded, selected: first.id, path: '/client/performance?tab=google' }), /data-report-id="report-september" data-report-tab="google"/)
})

test('staff Performance preview opens the exact managed website without using the client traffic session', () => {
  const clientId = 'ed7aa1ae-de21-4151-a8f9-54796b234c1f'
  const preview = { clientId, preview: true, selected: first.id }
  const path = '/admin/client-portal-preview?client=' + clientId + '&area=performance'
  const result = render({ ...preview, path })
  assert.match(result, /data-website-tab="web" data-live-traffic="false" data-staff-host="www\.piekgroup\.co\.za"/)
  assert.doesNotMatch(result, /data-report-id|September 2026/)
  assert.match(render({ ...preview, path: path + '&tab=overview' }), /Published report history/)
  assert.doesNotMatch(render({ ...preview, path, role: 'staff' }), /data-staff-host/)
  assert.doesNotMatch(render({ ...preview, path, active: false }), /data-staff-host/)
  assert.doesNotMatch(render({ ...preview, path, clientId: 'unknown-client' }), /data-staff-host/)
})
