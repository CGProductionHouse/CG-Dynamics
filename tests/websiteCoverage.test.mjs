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

test('the actual Edge handler denies broad staff inventory before calling the Builder', async () => {
  let role = 'staff'
  let handler
  let requests = 0
  const coverageUrl = new URL('../supabase/functions/website-performance-report/coverage.ts', import.meta.url)
  const edgeUrl = new URL('../supabase/functions/website-performance-report/index.ts', import.meta.url)
  const source = readFileSync(edgeUrl, 'utf8')
    .replace(/^import .*supabase-js@2'$/m, 'const createClient = globalThis.websiteCoverageFixture.createClient')
    .replace("'./coverage.ts'", JSON.stringify(coverageUrl.href))
  const globals = {
    Deno: globalThis.Deno, fetch: globalThis.fetch,
  }
  globalThis.Deno = {
    serve(fn) { handler = fn },
    env: { get(key) { return key === 'WEBSITE_REPORTING_CLIENT_MAP' ? JSON.stringify({ [client]: 7 }) : 'https://builder.invalid' } },
  }
  globalThis.websiteCoverageFixture = { createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'fixture-user' } } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role } }) }) }) }),
  }) }
  globalThis.fetch = async (url, options) => {
    requests += 1
    assert.equal(String(url), 'https://builder.invalid/api/reporting/websites')
    assert.equal(options.redirect, 'error')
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
  } finally {
    globalThis.Deno = globals.Deno
    globalThis.fetch = globals.fetch
    delete globalThis.websiteCoverageFixture
  }
})
