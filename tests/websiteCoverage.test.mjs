import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { coverageForDynamics } from '../supabase/functions/website-performance-report/coverage.ts'

const client = '11111111-1111-4111-8111-111111111111'
const other = '22222222-2222-4222-8222-222222222222'
const site = { websiteId: 7, name: 'Exact client', canonicalHost: 'example.test', state: 'identity_ready', dynamicsClientId: client }
const roster = (...websites) => ({ version: 1, websites })

test('coverage preserves unlinked sites and only projects an exact unique Dynamics mapping', () => {
  const unlinked = { websiteId: 8, name: 'Unlinked', canonicalHost: null, state: 'domain_required', dynamicsClientId: null }
  const result = coverageForDynamics(roster(site, unlinked), { [client]: 7 })
  assert.deepEqual(result.websites.map(({ state, clientId }) => [state, clientId]), [['identity_ready', client], ['domain_required', null]])
  for (const mappings of [{}, { [other]: 7 }, { [client]: 7, [other]: 7 }]) {
    const row = coverageForDynamics(roster(site), mappings).websites[0]
    assert.equal(row.state, 'dynamics_link_required')
    assert.equal(row.clientId, null)
  }
})

test('coverage rejects duplicate or malformed rows and never forwards unexpected provider fields', () => {
  assert.equal(coverageForDynamics(roster(site, site), {}), null)
  assert.equal(coverageForDynamics(roster({ ...site, canonicalHost: 'https://example.test/private' }), {}), null)
  const row = coverageForDynamics(roster({ ...site, providerProject: 'private', rawReport: { sample: 12 } }), { [client]: 7 }).websites[0]
  assert.deepEqual(Object.keys(row), ['websiteId', 'name', 'canonicalHost', 'state', 'clientId'])
})

test('the Edge handler enforces active roles and exact client identity before and after Builder reads', async () => {
  let role = 'staff'
  let isActive = true
  let clientAssignment = client
  let duringRead = () => {}
  let handler
  let requests = 0
  const coverageUrl = new URL('../supabase/functions/website-performance-report/coverage.ts', import.meta.url)
  const trafficUrl = new URL('../supabase/functions/website-performance-report/recent-traffic.ts', import.meta.url)
  const edgeUrl = new URL('../supabase/functions/website-performance-report/index.ts', import.meta.url)
  const source = readFileSync(edgeUrl, 'utf8')
    .replace(/^import .*supabase-js@2'$/m, 'const createClient = globalThis.websiteCoverageFixture.createClient')
    .replace("'./coverage.ts'", JSON.stringify(coverageUrl.href))
    .replace("'./recent-traffic.ts'", JSON.stringify(trafficUrl.href))
  const globals = {
    Deno: globalThis.Deno, fetch: globalThis.fetch,
  }
  globalThis.Deno = {
    serve(fn) { handler = fn },
    env: { get(key) { return key === 'WEBSITE_REPORTING_CLIENT_MAP' ? JSON.stringify({ [client]: 7 }) : 'https://builder.invalid' } },
  }
  globalThis.websiteCoverageFixture = { createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'fixture-user' } } }) },
    from: (table) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === 'profiles' ? { role, client_id: clientAssignment, is_active: isActive } : { active: true } }) }) }) }),
  }) }
  globalThis.fetch = async (url, options) => {
    requests += 1
    assert.equal(options.redirect, 'error')
    duringRead()
    if (url.searchParams.get('view') === 'recent-traffic') {
      assert.equal(url.pathname, '/api/reporting/websites/7')
      assert.equal(url.searchParams.get('clientId'), client)
      const { from, to } = Object.fromEntries(url.searchParams)
      assert.equal(Date.parse(to) - Date.parse(from), 30 * 86_400_000)
      return Response.json({ version: 1, websiteId: 7, clientId: client, canonicalHost: 'example.test', from, to, coverageFrom: from, sourceReadAt: new Date().toISOString(), visitors: 0, pageviews: 0, privateRecord: 'internal', series: [{ date: from, visitors: 0, pageviews: 0, privateRecord: 'internal' }] })
    }
    if (url.pathname === '/api/reporting/websites/7') {
      const { from, to } = Object.fromEntries(url.searchParams)
      return Response.json({ version: 1, websiteId: 7, identity: { dynamicsClientId: client, environment: 'production' }, period: { from, to }, dataQuality: { state: 'available' } })
    }
    assert.equal(String(url), 'https://builder.invalid/api/reporting/websites')
    return Response.json(roster(site))
  }
  try {
    const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
    await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)
    const request = () => new Request('https://fixture.invalid', {
      method: 'POST', headers: { authorization: 'Bearer fixture' }, body: JSON.stringify({ action: 'coverage' }),
    })
    assert.equal((await handler(request())).status, 403)
    assert.equal(requests, 0)
    role = 'manager'
    const response = await handler(request())
    assert.equal(response.status, 200)
    assert.equal((await response.json()).websites[0].clientId, client)
    assert.equal(requests, 1)
    role = 'client'
    const live = (data) => new Request('https://fixture.invalid', {
      method: 'POST', headers: { authorization: 'Bearer fixture' }, body: JSON.stringify(data),
    })
    assert.equal((await handler(live({ action: 'coverage' }))).status, 403)
    assert.equal((await handler(live({ action: 'recent_traffic', clientId: other }))).status, 400)
    assert.equal(requests, 1)
    const recent = await (await handler(live({ action: 'recent_traffic' }))).json()
    assert.equal(recent.traffic.pageviews, 0)
    assert.equal(recent.traffic.clientId, client)
    assert.equal(recent.traffic.privateRecord, undefined)
    assert.deepEqual(recent.traffic.series, [{ date: recent.traffic.coverageFrom, visitors: 0, pageviews: 0 }])
    assert.equal(requests, 2)

    duringRead = () => { clientAssignment = other }
    const reassigned = await handler(live({ action: 'recent_traffic' }))
    assert.equal(reassigned.status, 403)
    assert.deepEqual(await reassigned.json(), { error: 'Forbidden' })

    role = 'manager'
    duringRead = () => { role = 'staff' }
    assert.equal((await handler(request())).status, 403)

    const preview = () => live({ action: 'preview', clientId: client, from: '2026-11-01', to: '2026-12-01' })
    duringRead = () => { isActive = false }
    assert.equal((await handler(preview())).status, 403)
    assert.equal(requests, 5)
    assert.equal((await handler(preview())).status, 403)
    assert.equal(requests, 5)
  } finally {
    globalThis.Deno = globals.Deno
    globalThis.fetch = globals.fetch
    delete globalThis.websiteCoverageFixture
  }
})
