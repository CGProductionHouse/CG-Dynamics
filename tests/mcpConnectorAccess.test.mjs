import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import ts from 'typescript'

const sourceRoot = process.env.CG_CONNECTOR_ACCESS_SOURCE_ROOT ?? 'supabase/functions/cg-dynamics-mcp'
const access = await import(pathToFileURL(resolve(sourceRoot, 'connectorAccessPolicy.ts')))
const { CG_DYNAMICS_MCP_TOOLS, CG_DYNAMICS_MCP_SERVER_INSTRUCTIONS, CG_DYNAMICS_MCP_SECURITY_SCHEMES } = await import(pathToFileURL(resolve(sourceRoot, 'toolCatalog.ts')))
const source = readFileSync(resolve(sourceRoot, 'index.ts'), 'utf8')
const ast = ts.createSourceFile('index.ts', source, ts.ScriptTarget.Latest, true)
function actual(names, dependencies) {
  const statements = ast.statements.filter(s => names.includes(s.name?.text)
    || s.declarationList?.declarations.some(d => names.includes(d.name?.text)))
  assert.equal(statements.length, names.length)
  const js = ts.transpileModule(statements.map(s => s.getText(ast)).join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  return new Function(...Object.keys(dependencies), `${js}; return {${names.join(',')}}`)(...Object.values(dependencies))
}

test('actual initialize transmits the connector-first instructions, not just an unused source constant', async () => {
  const { handleInitialize, handleToolsList } = actual(['handleInitialize', 'handleToolsList'], {
    ...access, CG_DYNAMICS_MCP_TOOLS, CG_DYNAMICS_MCP_SERVER_INSTRUCTIONS, CG_DYNAMICS_MCP_SECURITY_SCHEMES,
    MCP_PROTOCOL_VERSION: '2025-03-26', jsonRpcResponse: (id, result) => Response.json({ id, result }),
  })
  const init = (await handleInitialize(17).json()).result
  assert.equal(init.instructions, CG_DYNAMICS_MCP_SERVER_INSTRUCTIONS)
  assert.equal(init.serverInfo.version, access.CONNECTOR_ACCESS_VERSION)
  assert.match(init.instructions.slice(0, 512), /Chrome website login is not required/)
  assert.match(init.instructions.slice(0, 512), /company_admin/)
  assert.deepEqual(init.capabilities, { tools: {} }, 'do not advertise unimplemented change notifications')
  const tools = (await handleToolsList(18).json()).result.tools
  assert.equal(tools.length, CG_DYNAMICS_MCP_TOOLS.length)
  assert(tools.find(t => t.name === 'update_video_tracker'))
  assert(tools.every(t => t.securitySchemes[0].type === 'oauth2'))
})

test('live coverage is explicit and scoped; an admin connection does not make a staff/client Project admin', () => {
  const admin = access.buildConnectorAccessPolicy('admin', 'company_admin', CG_DYNAMICS_MCP_TOOLS)
  assert.equal(admin.admin_context_active, true)
  assert.equal(admin.website_login_required_for_connector, false)
  assert.equal(admin.coverage, 'advertised_actions_only')
  assert(admin.catalog.tools.find(t => t.name === 'update_video_tracker' && !t.read_only))
  assert(!admin.catalog.tools.some(t => t.name === 'log_ordinary_hours'))
  for (const [role, kind] of [['admin','staff'], ['admin','client'], ['manager','company_admin'], ['staff','staff']]) {
    const policy = access.buildConnectorAccessPolicy(role, kind, CG_DYNAMICS_MCP_TOOLS)
    assert.equal(policy.admin_context_active, false)
    if (kind === 'client') assert(!policy.catalog.tools.some(t => t.name === 'list_company_tasks'))
    if (kind === 'staff') assert(policy.catalog.tools.some(t => t.name === 'log_ordinary_hours'))
  }
  assert.match(JSON.stringify(admin.instructions), /stale metadata/)
  assert.match(JSON.stringify(admin.instructions), /OAuth authentication failure/)
  assert.match(JSON.stringify(admin.instructions), /absent from the live catalog/)
})

test('actual existing bootstrap returns connector access even when its optional assistant workspace is missing or broken', async () => {
  for (const state of ['normal', 'missing-workspace', 'failed-profile']) {
    let reads = 0
    const { handleGetMyAssistantBootstrap } = actual(['handleGetMyAssistantBootstrap'], {
      ...access, CG_DYNAMICS_MCP_TOOLS,
      tableExists: async () => state !== 'missing-workspace',
      buildStaffAssistantPolicy: () => ({ existing_policy: true }),
      buildCgHoursLoggingPolicy: () => null,
      buildDailyUpdateContract: () => ({ existing_presentation: true }),
      STAFF_ASSISTANT_POLICY_VERSION: 'existing', ASSISTANT_PRESENTATION_VERSION: 'existing', STAFF_ASSISTANT_POLICY_EFFECTIVE_AT: 'existing',
      filterCapabilitiesByScope: () => [],
    })
    const q = { select() { return q }, eq() { return q }, maybeSingle: async () => {
      reads++; return { data: null, error: state === 'failed-profile' ? { message: 'fixture read unavailable' } : null }
    } }
    const staff = { profileId: 'fixture', fullName: 'Company admin', role: 'admin', isActive: true,
      contextKind: 'company_admin', connection: { role: 'admin', accessToken: 'DO_NOT_EXPOSE' }, supabase: { from: () => q } }
    const result = await handleGetMyAssistantBootstrap(staff)
    assert.equal(result.connector_access.admin_context_active, true)
    assert.equal(result.connector_access.connection_authenticated, true)
    assert.equal(result.connector_access.website_login_required_for_connector, false)
    assert.equal(result.staff_assistant_policy.existing_policy, true)
    assert(!JSON.stringify(result).includes('DO_NOT_EXPOSE'))
    assert.equal(reads, state === 'missing-workspace' ? 0 : 1)
    if (state !== 'normal') assert(result.error, 'optional workspace error remains honest, without denying connector authentication')
  }
})

test('existing context bootstrap tells an authorised admin how to work without a browser; refuses non-manager escalation', async () => {
  const { handleResolveProjectContext } = actual(['handleResolveProjectContext'], {
    ...access, CG_DYNAMICS_MCP_TOOLS, ADMIN_CONTEXT_ROLES: new Set(['admin', 'manager']),
  })
  const allowed = await handleResolveProjectContext({}, { role: 'admin', fullName: 'Company admin' }, { context_kind: 'company_admin' })
  assert.equal(allowed.connector_access.admin_context_active, true)
  assert.deepEqual(allowed.resolved_context, { context_kind: 'company_admin' })
  for (const role of ['staff','team','client']) {
    const denied = await handleResolveProjectContext({}, { role }, { context_kind: 'company_admin' })
    assert(denied.error)
    assert.equal(denied.connector_access, undefined)
  }
})

test('repair leaves bearer verification, per-call context and write receipts enforced', () => {
  assert.match(source, /supabase\.auth\.getUser\(match\[1\]\)/)
  assert.match(source, /const auth = await authenticateStaff\(req\)/)
  assert.match(source, /if \(!auth.ok\)/)
  assert.match(source, /resolveOperatingContext\(supabase, connection, parsed.context\)/)
  assert.match(source, /assertToolAllowedInContext\(toolName, parsed.context.contextKind\)/)
  assert.match(source, /Write tools require an idempotency_key/)
  assert.match(source, /recordIdempotency\(/)
})

function authFixture(error, { throws = false, profileError = null, active = true } = {}) {
  let providerCalls = 0
  const profile = { id: 'fixture-user', full_name: 'Fixture admin', role: 'admin', is_active: active }
  const q = { select() { return q }, eq() { return q }, maybeSingle: async () => ({ data: profile, error: profileError }) }
  const { authenticateStaff } = actual(['authenticateStaff'], {
    ...access,
    Deno: { env: { get: () => 'fixture-config' } },
    STAFF_ROLES: new Set(['admin','manager','staff','team']),
    createClient: () => ({ auth: { getUser: async () => {
      providerCalls++
      if (throws) throw Error('PRIVATE_NETWORK_DETAIL')
      return { data: { user: error ? null : { id: profile.id } }, error }
    } }, from: () => q }),
    jsonResponse: (data, status) => Response.json(data, { status }),
    unauthorizedResponse: () => Response.json({ error: 'Authentication required.' }, { status: 401 }),
  })
  return { run: (bearer = true) => authenticateStaff(new Request('https://fixture.invalid/mcp', {
    headers: bearer ? { Authorization: 'Bearer PRIVATE_TEST_TOKEN' } : {},
  })), calls: () => providerCalls }
}

test('token-verifier outages fail closed as retryable service errors without an OAuth challenge', async () => {
  for (const error of [{ status: 503 }, { status: 429 }, { status: 0 }, { status: 400 }, { status: 403 }, { status: 422 },
    { status: 401, code: 'unexpected_failure' }, { name: 'AuthRetryableFetchError' }, { name: 'AuthUnknownError' }]) {
    const result = await authFixture(error).run()
    assert.equal(result.ok, false)
    assert.equal(result.response.status, 503)
    assert.equal(result.challenge, undefined)
    const body = await result.response.text()
    assert.doesNotMatch(body, /PRIVATE|expired|sign in|reconnect/i)
  }
  const thrown = await authFixture(null, { throws: true }).run()
  assert.equal(thrown.response.status, 503)
  assert.equal(thrown.challenge, undefined)
})

test('real token rejection still requires app reauthorisation; valid admin and profile-denial boundaries remain intact', async () => {
  for (const error of [{ status: 401 }, { status: 400, code: 'bad_jwt' }, { status: 403, code: 'session_not_found' },
    { status: 422, code: 'session_expired' }, { code: 'user_not_found' }]) {
    const result = await authFixture(error).run()
    assert.equal(result.response.status, 401)
    assert.equal(result.challenge.error, 'invalid_token')
    assert.match(result.challenge.description, /app connection/)
  }
  const absent = authFixture(null), missing = await absent.run(false)
  assert.equal(missing.response.status, 401)
  assert.equal(absent.calls(), 0)
  assert.match(missing.challenge.description, /app connection/)
  const valid = await authFixture(null).run()
  assert.equal(valid.ok, true)
  assert.equal(valid.connection.role, 'admin')
  const inactive = await authFixture(null, { active: false }).run()
  assert.equal(inactive.response.status, 403)
  const unavailable = await authFixture(null, { profileError: { code: 'TIMEOUT' } }).run()
  assert.equal(unavailable.response.status, 503)
  assert.equal(unavailable.challenge, undefined)
})
