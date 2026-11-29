import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { coverageForDynamics } from './coverage.ts'
import { projectRecentTraffic, recentTrafficWindow } from './recent-traffic.ts'

const json = (body: unknown, status = 200) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info' },
})

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const day = /^\d{4}-\d{2}-\d{2}$/

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' } })
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const bearer = /^Bearer\s+(.+)$/i.exec(request.headers.get('Authorization') ?? '')?.[1]
  if (!bearer) return json({ error: 'Authentication required' }, 401)
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const builderUrl = Deno.env.get('WEBSITE_BUILDER_REPORTING_URL')
  const builderToken = Deno.env.get('WEBSITE_BUILDER_REPORTING_TOKEN')
  if (!supabaseUrl || !serviceKey || !builderUrl || !builderToken) return json({ error: 'Reporting not configured' }, 503)
  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: { user }, error: authError } = await supabase.auth.getUser(bearer)
  if (authError || !user) return json({ error: 'Authentication required' }, 401)
  let input: { clientId?: unknown; from?: unknown; to?: unknown; action?: unknown }
  try { input = await request.json() } catch { return json({ error: 'Malformed request' }, 400) }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return json({ error: 'Invalid report request' }, 400)
  const isRecentTraffic = input.action === 'recent_traffic'
  const requiresManager = input.action === 'coverage' || input.action === 'save_draft'
  const roles = isRecentTraffic ? ['client'] : requiresManager ? ['admin', 'manager'] : ['admin', 'manager', 'staff', 'team']
  const authorize = async () => {
    const { data: profile, error: roleError } = await supabase.from('profiles').select('role, client_id, is_active').eq('id', user.id).maybeSingle()
    if (roleError) return json({ error: 'Authorization unavailable' }, 503)
    if (profile?.is_active !== true || !roles.includes(profile.role)) return json({ error: 'Forbidden' }, 403)
    return profile
  }
  const profile = await authorize()
  if (profile instanceof Response) return profile
  // Service-role reads bypass RLS. Recheck permissions before releasing results.
  const respond = async (body: unknown) => {
    const currentProfile = await authorize()
    if (currentProfile instanceof Response) return currentProfile
    if (isRecentTraffic && currentProfile.client_id !== profile.client_id) return json({ error: 'Forbidden' }, 403)
    return json(body)
  }
  let mappings: Record<string, number>
  try {
    mappings = JSON.parse(Deno.env.get('WEBSITE_REPORTING_CLIENT_MAP') ?? '{}')
    if (!mappings || typeof mappings !== 'object' || Array.isArray(mappings)) return json({ error: 'Reporting mapping invalid' }, 503)
  } catch { return json({ error: 'Reporting mapping invalid' }, 503) }

  if (isRecentTraffic) {
    // Client identity always comes from the authenticated profile. The browser supplies no selector.
    const clientId = profile?.client_id
    if (Object.keys(input).length !== 1 || typeof clientId !== 'string' || !uuid.test(clientId)) return json({ error: 'Invalid report request' }, 400)
    const websiteId = mappings[clientId]
    if (!Number.isSafeInteger(websiteId) || websiteId < 1 || Object.values(mappings).filter(id => id === websiteId).length !== 1) return json({ traffic: null })
    const { data: client, error } = await supabase.from('clients').select('active').eq('id', clientId).maybeSingle()
    if (error || !client?.active) return json({ traffic: null })
    try {
      const { from, to } = recentTrafficWindow()
      const endpoint = new URL(`/api/reporting/websites/${websiteId}`, builderUrl)
      if (endpoint.protocol !== 'https:') return json({ traffic: null })
      endpoint.search = new URLSearchParams({ clientId, from, to, view: 'recent-traffic' }).toString()
      const upstream = await fetch(endpoint, { headers: { Authorization: `Bearer ${builderToken}` }, redirect: 'error', signal: AbortSignal.timeout(8000) })
      if (upstream.ok) return await respond({ traffic: projectRecentTraffic(await upstream.json(), { clientId, websiteId, from, to }) })
    } catch { /* The client portal keeps the last verified observation. */ }
    return json({ traffic: null })
  }

  if (input.action === 'coverage') {
    try {
      const endpoint = new URL('/api/reporting/websites', builderUrl)
      if (endpoint.protocol !== 'https:') return json({ error: 'Reporting endpoint invalid' }, 503)
      const upstream = await fetch(endpoint, { headers: { Authorization: `Bearer ${builderToken}` }, redirect: 'error', signal: AbortSignal.timeout(8000) })
      if (upstream.ok) {
        const coverage = coverageForDynamics(await upstream.json(), mappings)
        if (coverage) return await respond(coverage)
      }
    } catch { /* Inventory is unavailable until the Builder endpoint responds. */ }
    return json({ error: 'Website coverage unavailable' }, 503)
  }
  if (typeof input.clientId !== 'string' || !uuid.test(input.clientId) ||
    typeof input.from !== 'string' || typeof input.to !== 'string' || !day.test(input.from) || !day.test(input.to) ||
    !['preview', 'save_draft'].includes(String(input.action ?? 'preview'))) {
    return json({ error: 'Invalid report request' }, 400)
  }
  const start = Date.parse(`${input.from}T00:00:00Z`)
  const end = Date.parse(`${input.to}T00:00:00Z`)
  if (!Number.isFinite(start) || !Number.isFinite(end) ||
    new Date(start).toISOString().slice(0, 10) !== input.from || new Date(end).toISOString().slice(0, 10) !== input.to ||
    end <= start || end - start > 93 * 86_400_000) {
    return json({ error: 'Invalid date range' }, 400)
  }
  const { data: client, error: clientError } = await supabase.from('clients').select('id, active').eq('id', input.clientId).maybeSingle()
  if (clientError) return json({ error: 'Client lookup unavailable' }, 503)
  if (!client?.active) return json({ error: 'Client not eligible' }, 404)
  const websiteId = mappings[input.clientId]
  if (!Number.isSafeInteger(websiteId) || websiteId < 1) return respond({ clientId: input.clientId, state: 'not_connected', report: null })
  // Fail closed if one Builder website is accidentally assigned to multiple clients.
  if (Object.values(mappings).filter((id) => id === websiteId).length !== 1) return json({ error: 'Reporting mapping ambiguous' }, 503)
  try {
    const endpoint = new URL(`/api/reporting/websites/${websiteId}`, builderUrl)
    if (endpoint.protocol !== 'https:') return json({ error: 'Reporting endpoint invalid' }, 503)
    endpoint.searchParams.set('from', input.from)
    endpoint.searchParams.set('to', input.to)
    endpoint.searchParams.set('clientId', input.clientId)
    const upstream = await fetch(endpoint, { headers: { Authorization: `Bearer ${builderToken}` }, redirect: 'error', signal: AbortSignal.timeout(12000) })
    if (upstream.status === 409) return await respond({ clientId: input.clientId, state: 'not_connected', report: null })
    if ([401, 403].includes(upstream.status)) return await respond({ clientId: input.clientId, state: 'permission_required', report: null })
    if (!upstream.ok) return await respond({ clientId: input.clientId, state: 'unavailable', report: null })
    const report = await upstream.json()
    if (report?.version !== 1 || report.websiteId !== websiteId || report.identity?.dynamicsClientId !== input.clientId || report.identity?.environment !== 'production' ||
      report.period?.from !== input.from || report.period?.to !== input.to) {
      return json({ error: 'Website report contract mismatch' }, 503)
    }
    const action = String(input.action ?? 'preview')
    if (action === 'save_draft') {
      if (report.identity?.environment !== 'production' || !['available', 'partial'].includes(report.dataQuality?.state) || !report.dataQuality?.sourceReadAt) {
        return json({ error: 'Only available production reporting can be saved for review' }, 409)
      }
      const currentProfile = await authorize()
      if (currentProfile instanceof Response) return currentProfile
      const { data: saved, error: saveError } = await supabase.rpc('save_website_report_snapshot', {
        p_client_id: input.clientId,
        p_period_start: input.from,
        p_period_end: input.to,
        p_snapshot: report,
        p_actor_id: user.id,
      })
      if (saveError || !Array.isArray(saved) || !saved[0]) return json({ error: 'Website snapshot could not be saved' }, 503)
      return await respond({
        clientId: input.clientId,
        state: report.dataQuality.state,
        report,
        saved: { reportId: saved[0].report_id, snapshotId: saved[0].snapshot_id, revision: saved[0].revision },
      })
    }
    return await respond({ clientId: input.clientId, state: report.dataQuality.state, report })
  } catch { return json({ error: 'Website report unavailable' }, 503) }
})
