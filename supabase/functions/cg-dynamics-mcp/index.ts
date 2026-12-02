// cg-dynamics-mcp — Private authenticated MCP connector for ChatGPT ↔ CG Dynamics.
//
// Streamable HTTP MCP endpoint. POST /mcp with JSON-RPC 2.0.
// Authentication: Bearer token resolved to one exact active CG staff profile.
// Never exposes SQL, raw tables, service keys, cross-client fallbacks, or destructive actions.
//
// Tool catalog: supabase/functions/cg-dynamics-mcp/toolCatalog.ts
// Idempotency: mcp_idempotency_log via mcp_check_idempotency / mcp_record_idempotency RPCs.
// Canonical services: same RPCs and tables used by CG Dynamics UI and #208 CG Assistant.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { readMicrosoftScheduleSource } from './microsoftScheduleSource.ts'
import { registerExistingInternalVideo } from './existingVideoTracking.ts'
import { listVideoTracker, updateVideoTracker } from './videoTrackerActions.ts'
import { resolveGuidelinePreparation, setPreparedGuidelineMonth } from './guidelinePreparation.ts'
import { fetchAllRows, fetchAllRowsByIdChunks } from '../_shared/paginatedRows.ts'
import { withMicrosoftTransitionHealth } from '../../../src/lib/microsoftTransitionHealth.ts'
import { CG_DYNAMICS_MCP_TOOLS, CG_DYNAMICS_MCP_SECURITY_SCHEMES, CG_DYNAMICS_MCP_SERVER_INSTRUCTIONS } from './toolCatalog.ts'
import { buildConnectorAccessPolicy, CONNECTOR_FIRST_INSTRUCTIONS, CONNECTOR_ACCESS_VERSION, isDefiniteTokenRejection } from './connectorAccessPolicy.ts'
import { filterCapabilitiesByScope } from './capabilityManifest.ts'
import {
  inspectExactOneDriveFolder,
  unavailableOneDriveEvidence,
  validateExactContentRunFolderMapping,
  validateExactFolderMetadata,
  type OneDriveInspectionEvidence,
  type OneDriveReadAdapter,
} from './oneDriveFolderVerification.ts'
import {
  buildProtectedResourceMetadata,
  buildWwwAuthenticateChallenge,
  deriveMcpOAuthUrls,
  isProtectedResourceMetadataRequest,
  buildMcpAuthChallengeMeta,
  type McpAuthChallengeError,
} from './oauthDiscovery.ts'
import { cgDate, cgDatePlusDays, cgDayBounds, CG_TIMEZONE } from './cgTime.ts'
import {
  deriveEditReadiness as deriveVideoEditReadiness,
  deriveRawEvidence as deriveVideoRawEvidence, shapeVideoForAssistant, buildGuidelineNavigation,
  GUIDELINE_WRITE_TOOLS, withGuidelineWriteReceipt, ownsGuidelineWriteReceipt,
  shapeGuidelineShare, shapeGuidelineClientReviews,
  validateDeliverableLink, validateNewVideo, validateReorder, validateVideoPatch,
} from './contentGuidelineActions.ts'
import { buildGoogleAdsAudit, planGoogleAdsMetricReads, validateGoogleAdsAuditInput, type AuditAccount, type AuditLink, type AuditMetric, type AuditSync } from './googleAdsAudit.ts'
import {
  classifyOneDriveReadiness,
  gradeProviderSyncResponse,
  gradeSyncRun,
  planGuidelineVideoLinks,
  summarizeProviderHealth,
  summarizeMetaReportingHealth,
  summarizeTiktokReportingHealth,
} from './opsActions.ts'
import {
  buildStaffAssistantPolicy,
  STAFF_ASSISTANT_POLICY_VERSION,
  STAFF_ASSISTANT_POLICY_EFFECTIVE_AT,
} from './coexistencePolicy.ts'
import {
  buildDailyUpdateContract,
  ASSISTANT_PRESENTATION_VERSION,
} from './assistantPresentationPolicy.ts'
import {
  CALENDAR_MICROSOFT_FIELDS,
  PLANNER_MICROSOFT_FIELDS,
  summarizeSyncHealth,
  withSourceLinkage,
} from './microsoftSourceFields.ts'
import {
  CLIENT_SCHEDULE_SELECT,
  MY_DAY_DELIVERABLE_SELECT,
  flattenDeliverableClient,
} from './clientScheduleRows.ts'
import {
  ASSIGNABLE_STAFF_SELECT,
  buildClientTaskWrite,
  buildClientUpdateWrite,
  gradeFollowupSync,
  isProtectedMicrosoftPlanName,
  listAssignableStaff,
  planMicrosoftLinkage,
  RECORDED_CLIENT_UPDATES_NOTE,
  resolveAssignee,
  shapeClientTaskResult,
  shapeClientUpdateResult,
  summarizeClientUpdates,
  WORKFORCE_ROLES,
  type AssignableStaff,
  type ClientTaskKind,
  type ClientWorkspaceScope,
  type StaffDirectoryRow,
} from './clientWorkspace.ts'
import {
  assertRecordClientMatchesContext,
  assertToolAllowedInContext,
  buildAuditEnvelope,
  CLIENT_WORKSPACE_ACTIONS,
  CONTEXT_BOOTSTRAP_TOOL,
  deriveMcpIdempotencyKey,
  isUuid,
  parseProjectContext,
  resolveClientScopeForInput,
  type ContextAuditEnvelope,
  type ParsedProjectContext,
  type ProjectContextKind,
} from './projectContext.ts'
import {
  buildCgHoursLoggingPolicy,
  cgHoursDurationMinutes,
  durableCgHoursRecordId,
  invokeCgHoursStaffLogger,
  validateCgHoursStaffLoggerConfig,
  CG_HOURS_BACKEND_AUTHORITY,
  type CgHoursStaffLoggerResult,
} from './cgHoursStaffLogger.ts'
import { canReadPlannerTask } from './taskReadPolicy.ts'
import { commitOperationalWrite, ownsOperationalReceipt, parseIdempotencyRead } from './operationalReceipts.ts'
import { parseRecurrenceRule } from '../../../src/lib/recurrenceRule.ts'
import { loadMonthlyStrategyWorkspace, shapeMonthlyStrategyBrief, strategyMcpInputHash, submitMonthlyStrategyProposal } from './monthlyStrategyWorkspace.ts'
import { amendMonthlyStrategyFields } from './monthlyStrategyAmendment.ts'
import type { StrategyAutopilotClient } from '../_shared/monthlyStrategyAutopilot.ts'

const STAFF_ROLES = new Set(['admin', 'manager', 'staff', 'team'])
const MCP_PROTOCOL_VERSION = '2025-03-26'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  // GET is allowed for the public OAuth discovery document; MCP tool calls are POST.
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  // Let browser clients read the OAuth challenge on a 401.
  'Access-Control-Expose-Headers': 'WWW-Authenticate',
  'Content-Type': 'application/json',
}

// RFC 6750 `WWW-Authenticate` challenge headers pointing an unauthenticated caller at the
// Protected Resource Metadata document. Falls back to the plain CORS headers if the
// project origin is unavailable (never guessed).
function challengeHeaders(opts?: { error?: string; errorDescription?: string }): HeadersInit {
  const urls = deriveMcpOAuthUrls(Deno.env.get('SUPABASE_URL'))
  if (!urls) return corsHeaders
  return {
    ...corsHeaders,
    'WWW-Authenticate': buildWwwAuthenticateChallenge(urls.protectedResourceMetadataUrl, opts),
  }
}

// 401 with an OAuth Bearer challenge so ChatGPT can discover how to authenticate.
function unauthorizedResponse(message: string, opts?: { error?: string; errorDescription?: string }) {
  return new Response(JSON.stringify({ error: message }), { status: 401, headers: challengeHeaders(opts) })
}

/**
 * MCP tool error result for a rejected tool call, carrying `_meta["mcp/www_authenticate"]`
 * per current OpenAI Plugins auth docs so ChatGPT shows the account-linking UI. Contains no
 * token, key or internal detail — only the public PRM URL and a clear description.
 */
function authChallengeToolResult(challenge: { error: McpAuthChallengeError; description: string }) {
  const urls = deriveMcpOAuthUrls(Deno.env.get('SUPABASE_URL'))
  return {
    content: [{ type: 'text', text: `Authentication required. ${challenge.description}` }],
    isError: true,
    ...(urls
      ? { _meta: buildMcpAuthChallengeMeta(urls.protectedResourceMetadataUrl, challenge.error, challenge.description) }
      : {}),
  }
}

function authChallengeResponse(
  id: string | number | null,
  challenge: AuthChallenge,
  transportResponse: Response,
) {
  return new Response(JSON.stringify({
    jsonrpc: '2.0',
    id,
    result: authChallengeToolResult(challenge),
  }), {
    status: transportResponse.status,
    headers: transportResponse.headers,
  })
}

function jsonRpcResponse(id: string | number | null, result: unknown) {
  return new Response(JSON.stringify({ jsonrpc: '2.0', id, result }), { status: 200, headers: corsHeaders })
}

function jsonRpcError(id: string | number | null, code: number, message: string, data?: unknown) {
  return new Response(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message, ...(data ? { data } : {}) } }), { status: 200, headers: corsHeaders })
}

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders })
}

// ── Auth ────────────────────────────────────────────────────────────────────

// The communal ChatGPT account holds ONE OAuth connection, signed in as the company admin.
// That principal proves the connector is authorised — it is NOT the staff identity. See
// projectContext.ts for the connection-principal vs operating-context split (#319).
interface ConnectionPrincipal {
  userId: string
  profileId: string
  fullName: string | null
  role: string
  /**
   * The caller's validated bearer token. Retained ONLY so company-admin actions can delegate
   * to the existing durable Edge Functions (microsoft-transition-sync, provider
   * connection-status/sync) as the same authenticated admin, instead of duplicating those
   * engines here. Never logged, never returned in any tool result.
   */
  accessToken: string
}

// Handed to every tool handler. `profileId` / `fullName` / `role` are the EFFECTIVE Project
// subject (Franco in Franco's Project), never the shared OAuth principal, so existing
// handlers act for the right person unchanged. `connection` is kept alongside for audit.
interface AuthenticatedStaff {
  supabase: SupabaseClient
  profileId: string
  fullName: string | null
  role: string
  isActive: boolean
  contextKind: ProjectContextKind
  effectiveStaffProfileId: string | null
  effectiveClientId: string | null
  effectiveClientName: string | null
  connection: ConnectionPrincipal
}

function isMcpErrorResult(result: unknown): result is { error: string } {
  return Boolean(
    result
    && typeof result === 'object'
    && 'error' in result
    && typeof (result as Record<string, unknown>).error === 'string'
    && (result as Record<string, unknown>).error,
  )
}

interface AuthChallenge {
  error: McpAuthChallengeError
  description: string
}

async function authenticateStaff(request: Request): Promise<{ ok: true; connection: ConnectionPrincipal; supabase: SupabaseClient } | { ok: false; response: Response; challenge?: AuthChallenge }> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) {
    return { ok: false, response: jsonResponse({ error: 'Server configuration error.' }, 500) }
  }

  const match = /^Bearer\s+(.+)$/i.exec(request.headers.get('Authorization') ?? '')
  if (!match?.[1]) {
    return {
      ok: false,
      response: unauthorizedResponse('Authentication required.'),
      challenge: { error: 'invalid_token', description: 'Authorise the CG Dynamics app connection to use this action. A website login does not connect the app.' },
    }
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const unavailable = () => ({ ok: false as const, response: jsonResponse({
    error: 'Connection verification temporarily unavailable.',
    code: 'CONNECTOR_AUTH_SERVICE_UNAVAILABLE', retryable: true,
  }, 503) })
  let userRead
  try {
    userRead = await supabase.auth.getUser(match[1])
  } catch {
    return unavailable()
  }
  const { data: { user }, error: authError } = userRead
  if (authError && !isDefiniteTokenRejection(authError) || !authError && !user) return unavailable()
  if (authError || !user) {
    return {
      ok: false,
      response: unauthorizedResponse('Invalid or expired token.', { error: 'invalid_token', errorDescription: 'The bearer token is invalid or expired.' }),
      challenge: { error: 'invalid_token', description: 'The CG Dynamics app connection rejected its token. Reauthorise that app connection; a separate website login is not required.' },
    }
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, role, is_active')
    .eq('id', user.id)
    .maybeSingle()

  if (profileError) {
    return { ok: false, response: jsonResponse({ error: 'Authorization check unavailable.' }, 503) }
  }
  if (!profile || !STAFF_ROLES.has(profile.role) || profile.is_active !== true) {
    return {
      ok: false,
      response: jsonResponse({ error: 'Active staff access required.' }, 403),
      challenge: { error: 'insufficient_scope', description: 'The connected CG Dynamics account is not an active staff member.' },
    }
  }

  return {
    ok: true,
    supabase,
    connection: {
      userId: user.id,
      profileId: profile.id,
      fullName: profile.full_name,
      role: profile.role,
      accessToken: match[1],
    },
  }
}

// ── Operating context (#319) ────────────────────────────────────────────────

const ADMIN_CONTEXT_ROLES = new Set(['admin', 'manager'])

/**
 * Resolve the per-call Project context against canonical Dynamics records. Exact IDs only,
 * active records only, fail closed. The shared admin OAuth principal never widens scope by
 * itself — a staff Project acts as that exact staff member, a client Project is pinned to
 * that exact client, and company_admin must be asked for explicitly.
 */
async function resolveOperatingContext(
  supabase: SupabaseClient,
  connection: ConnectionPrincipal,
  context: ParsedProjectContext,
): Promise<{ ok: true; staff: AuthenticatedStaff } | { ok: false; error: string }> {
  const base = {
    supabase,
    contextKind: context.contextKind,
    effectiveStaffProfileId: context.staffProfileId,
    effectiveClientId: context.clientId,
    effectiveClientName: null as string | null,
    connection,
  }

  if (context.contextKind === 'staff') {
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('id, full_name, role, is_active')
      .eq('id', context.staffProfileId)
      .maybeSingle()
    if (error) return { ok: false, error: 'Staff context lookup unavailable.' }
    if (!profile) return { ok: false, error: 'No canonical staff profile matches that exact staff_profile_id.' }
    if (!STAFF_ROLES.has(profile.role) || profile.is_active !== true) {
      return { ok: false, error: 'That staff profile is not an active CG staff member.' }
    }
    return {
      ok: true,
      staff: { ...base, profileId: profile.id, fullName: profile.full_name, role: profile.role, isActive: true },
    }
  }

  if (context.contextKind === 'client') {
    const { data: client, error } = await supabase
      .from('clients')
      .select('id, name, active')
      .eq('id', context.clientId)
      .maybeSingle()
    if (error) return { ok: false, error: 'Client context lookup unavailable.' }
    if (!client) return { ok: false, error: 'No canonical client matches that exact client_id.' }
    if (!client.active) return { ok: false, error: 'That client is not active.' }
    // A client Project has no staff subject. The communal connection principal is the
    // recorded actor for idempotency/audit; staff-subject tools are refused outright.
    return {
      ok: true,
      staff: {
        ...base,
        effectiveClientName: client.name,
        profileId: connection.profileId,
        fullName: connection.fullName,
        role: connection.role,
        isActive: true,
      },
    }
  }

  // company_admin — must be explicitly requested AND the connection principal must actually
  // hold an admin/manager role. Never inferred.
  if (!ADMIN_CONTEXT_ROLES.has(connection.role)) {
    return { ok: false, error: 'company_admin context requires the connected account to hold an admin or manager role.' }
  }
  return {
    ok: true,
    staff: { ...base, profileId: connection.profileId, fullName: connection.fullName, role: connection.role, isActive: true },
  }
}

/**
 * Bootstrap helper for a fresh Project chat: resolve an exact canonical Project context and
 * echo it back so the Project can carry it on every later call. Accepts an exact uuid, or an
 * EXACT-equality name that matches exactly one active canonical record. Never fuzzy-matches,
 * never guesses, and stores nothing server-side.
 */
async function handleResolveProjectContext(
  supabase: SupabaseClient,
  connection: ConnectionPrincipal,
  input: Record<string, unknown>,
) {
  const kind = input.context_kind
  if (kind === 'company_admin') {
    if (!ADMIN_CONTEXT_ROLES.has(connection.role)) {
      return { error: 'company_admin context requires the connected account to hold an admin or manager role.' }
    }
    return {
      resolved_context: { context_kind: 'company_admin' },
      display: { label: connection.fullName ?? 'CG Production House', role: connection.role },
      connector_access: buildConnectorAccessPolicy(connection.role, 'company_admin', CG_DYNAMICS_MCP_TOOLS),
      usage: 'Pass this exact context object on every subsequent tool call in this Project.',
    }
  }

  if (kind === 'staff') {
    let query = supabase.from('profiles').select('id, full_name, role, is_active')
    if (isUuid(input.staff_profile_id)) {
      query = query.eq('id', (input.staff_profile_id as string).trim())
    } else if (typeof input.staff_full_name === 'string' && input.staff_full_name.trim()) {
      // Exact equality only — no ILIKE, no partial, no fuzzy.
      query = query.eq('full_name', input.staff_full_name.trim())
    } else {
      return { error: 'Provide an exact staff_profile_id (uuid) or an exact staff_full_name.' }
    }
    const { data, error } = await query.eq('is_active', true).limit(5)
    if (error) return { error: 'Staff context lookup unavailable.' }
    const matches = (data ?? []).filter((p: { role: string }) => STAFF_ROLES.has(p.role))
    if (matches.length === 0) return { error: 'No exact active CG staff profile matched. Supply the exact canonical staff_profile_id.' }
    if (matches.length > 1) return { error: 'That name matched more than one active staff profile. Supply the exact canonical staff_profile_id.' }
    const profile = matches[0] as { id: string; full_name: string | null; role: string }
    return {
      resolved_context: { context_kind: 'staff', staff_profile_id: profile.id },
      display: { label: profile.full_name, role: profile.role },
      usage: 'Pass this exact context object on every subsequent tool call in this Project.',
    }
  }

  if (kind === 'client') {
    let query = supabase.from('clients').select('id, name, active')
    if (isUuid(input.client_id)) {
      query = query.eq('id', (input.client_id as string).trim())
    } else if (typeof input.client_name === 'string' && input.client_name.trim()) {
      query = query.eq('name', input.client_name.trim())
    } else {
      return { error: 'Provide an exact client_id (uuid) or an exact client_name.' }
    }
    const { data, error } = await query.eq('active', true).limit(5)
    if (error) return { error: 'Client context lookup unavailable.' }
    const matches = data ?? []
    if (matches.length === 0) return { error: 'No exact active client matched. Supply the exact canonical client_id. Client names are never fuzzy-matched.' }
    if (matches.length > 1) return { error: 'That name matched more than one active client. Supply the exact canonical client_id.' }
    const client = matches[0] as { id: string; name: string }
    return {
      resolved_context: { context_kind: 'client', client_id: client.id },
      display: { label: client.name },
      usage: 'Pass this exact context object on every subsequent tool call in this Project.',
    }
  }

  return { error: 'context_kind must be one of: staff, client, company_admin.' }
}

// ── Idempotency ─────────────────────────────────────────────────────────────

async function computeInputHash(input: Record<string, unknown>): Promise<string> {
  const sorted = Object.keys(input)
    .filter(k => k !== 'idempotency_key')
    .sort()
    .reduce((acc, k) => { acc[k] = input[k]; return acc }, {} as Record<string, unknown>)
  const serialized = JSON.stringify(sorted)
  // Preserve every previously executable Latin-1 fingerprint so existing keys
  // still replay. Non-Latin-1 text previously failed before any handler ran.
  // Reuse the full UTF-8 SHA-256 contract for that new input domain; the prefix
  // cannot collide with a legacy base64 value. Never alter the authored script.
  if (!/[\u0100-\uffff]/.test(serialized)) return btoa(serialized)
  return `utf8-sha256:${await strategyMcpInputHash(input)}`
}

async function checkIdempotency(
  sb: SupabaseClient,
  callerProfileId: string,
  toolName: string,
  idempotencyKey: string,
  inputHash: string,
): Promise<{ duplicate: boolean; result?: unknown }> {
  const { data, error } = await sb.rpc('mcp_check_idempotency', {
    p_caller_profile_id: callerProfileId,
    p_tool_name: toolName,
    p_idempotency_key: idempotencyKey,
    p_input_hash: inputHash,
  })
  return parseIdempotencyRead(data, error)
}

async function recordIdempotency(
  sb: SupabaseClient,
  callerProfileId: string,
  toolName: string,
  idempotencyKey: string,
  inputHash: string,
  status: string,
  audit?: ContextAuditEnvelope,
  result?: unknown,
) {
  if (GUIDELINE_WRITE_TOOLS.has(toolName) || ['register_existing_internal_video', 'update_video_tracker'].includes(toolName)) {
    // The deployed private audit table already has result_payload and its read
    // RPC replays it. Insert the original result + dual-principal audit together;
    // never rewrite historical status-only rows or downgrade to a status receipt.
    const { error } = await sb.from('mcp_idempotency_log').insert({
      caller_profile_id: callerProfileId, tool_name: toolName,
      idempotency_key: idempotencyKey, input_hash: inputHash,
      result_status: status, result_payload: result,
      ...(audit ? {
        connection_principal_user_id: audit.connection_principal_user_id,
        effective_context_kind: audit.effective_context_kind,
        effective_staff_profile_id: audit.effective_staff_profile_id,
        effective_client_id: audit.effective_client_id,
      } : {}),
    })
    if (error?.code === '23505' && ['ensure_content_guideline', 'update_video_tracker'].includes(toolName) && status === 'success') {
      // A canonical ensure may safely recover its earlier failed preparation.
      // Upgrade ONLY that exact errored input receipt; successful/legacy/foreign
      // receipts and other editorial mutations remain immutable.
      const recovered = await sb.from('mcp_idempotency_log').update({ result_status: status, result_payload: result })
        .eq('caller_profile_id', callerProfileId).eq('tool_name', toolName)
        .eq('idempotency_key', idempotencyKey).eq('input_hash', inputHash)
        .eq('result_status', 'error').select('id').maybeSingle()
      if (!recovered.error && recovered.data) return
    }
    if (error) throw new Error(toolName === 'update_video_tracker'
      ? 'Tracker update may have saved but its retry receipt is unverified. Read the exact video before retrying with the same key.'
      : 'Guideline work may have been saved, but its retry receipt could not be confirmed. Read the existing guideline before any new write; do not create a replacement blindly.')
    return
  }
  // Preferred: record the dual principal (#319) — communal connection principal AND the
  // effective Project context. Falls back to the original signature so an environment that
  // has not yet applied the context columns still records the write.
  if (audit) {
    const { error } = await sb.rpc('mcp_record_idempotency_with_context', {
      p_caller_profile_id: callerProfileId,
      p_tool_name: toolName,
      p_idempotency_key: idempotencyKey,
      p_input_hash: inputHash,
      p_result_status: status,
      p_connection_principal_user_id: audit.connection_principal_user_id,
      p_effective_context_kind: audit.effective_context_kind,
      p_effective_staff_profile_id: audit.effective_staff_profile_id,
      p_effective_client_id: audit.effective_client_id,
    })
    if (!error) return
  }
  await sb.rpc('mcp_record_idempotency', {
    p_caller_profile_id: callerProfileId,
    p_tool_name: toolName,
    p_idempotency_key: idempotencyKey,
    p_input_hash: inputHash,
    p_result_status: status,
  })
}

// ── Table existence check ───────────────────────────────────────────────────

async function tableExists(sb: SupabaseClient, tableName: string): Promise<boolean> {
  const { error } = await sb
    .from(tableName)
    .select('*', { count: 'exact', head: true })
  return !error
}

// ── Tool Handlers ───────────────────────────────────────────────────────────

type ToolHandler = (
  staff: AuthenticatedStaff,
  input: Record<string, unknown>,
) => Promise<unknown>

// Every canonical Planner state except terminal `done` remains active work. In particular,
// blocked/waiting/review/scheduled work must not disappear merely to exclude completions.
const ACTIVE_TASK_STATES = [
  'to_do', 'in_progress', 'blocked', 'waiting_client',
  'ready_internal_review', 'approved', 'scheduled',
]

async function listVerifiedPlannerTaskIds(staff: AuthenticatedStaff) {
  return fetchAllRows<{ task_id: string }>(async (from, to) => {
    const result = await staff.supabase
      .from('planner_task_assignees')
      .select('task_id')
      .eq('profile_id', staff.profileId)
      .order('task_id', { ascending: true })
      .range(from, to)
    return { data: result.data as { task_id: string }[] | null, error: result.error }
  })
}

function ownedPlannerTaskQuery(staff: AuthenticatedStaff, taskIds: string[]) {
  return staff.supabase
    .from('planner_tasks_canonical')
    .select(`id, title, assigned_to_name, due_date, status, notes, client_name, client_id, created_at, updated_at, assignment_review_state, ${PLANNER_MICROSOFT_FIELDS.join(', ')}`)
    .in('id', taskIds)
    .eq('assignment_review_state', 'ok')
    .is('microsoft_source_removed_at', null)
}

async function listOwnedPlannerTasks(
  staff: AuthenticatedStaff,
  configure: (query: ReturnType<typeof ownedPlannerTaskQuery>) => ReturnType<typeof ownedPlannerTaskQuery>,
) {
  const assignments = await listVerifiedPlannerTaskIds(staff)
  if (assignments.error || assignments.data.length === 0) {
    return { data: [] as Record<string, unknown>[], error: assignments.error }
  }
  const taskIds = assignments.data.map(row => row.task_id)
  return fetchAllRowsByIdChunks<Record<string, unknown>>(taskIds, async (taskIdChunk, from, to) => {
    let query = ownedPlannerTaskQuery(staff, taskIdChunk)
    query = configure(query)
    const result = await query.order('due_date', { ascending: true }).order('id', { ascending: true }).range(from, to)
    return { data: result.data as Record<string, unknown>[] | null, error: result.error }
  })
}

const handleGetMyDay: ToolHandler = async (staff) => {
  // CG operates in Africa/Johannesburg (UTC+2). Deriving the day from UTC returned the
  // PREVIOUS date between 00:00-02:00 SAST (#325/#327 defect: 00:37 SAST on 10 Sep -> 9 Sep).
  const now = new Date()
  const today = cgDate(now)
  const tomorrow = cgDatePlusDays(1, now)

  const [tasksResult, calendarResult, scheduleResult] = await Promise.all([
    listOwnedPlannerTasks(staff, query => query
      .in('status', ACTIVE_TASK_STATES)
      .or(`due_date.is.null,due_date.lte.${tomorrow}`)),
    staff.supabase
      .from('company_calendar_events')
      .select('id, title, event_type, start_at, end_at, client_name, status, assigned_to_name')
      .gte('start_at', today)
      .lte('start_at', tomorrow + 'T23:59:59')
      .order('start_at', { ascending: true })
      .limit(20),
    staff.supabase
      .from('monthly_deliverables')
      .select(MY_DAY_DELIVERABLE_SELECT)
      .eq('assigned_to_name', staff.fullName)
      .eq('scheduled_date', today)
      .order('scheduled_date', { ascending: true })
      .limit(20),
  ])

  return {
    today,
    timezone: CG_TIMEZONE,
    staff_name: staff.fullName,
    tasks: withSourceLinkage(tasksResult.data, 'planner'),
    calendar_events: calendarResult.data ?? [],
    deliverables: flattenDeliverableClient(scheduleResult.data as Record<string, unknown>[] | null),
    errors: [tasksResult.error?.message, calendarResult.error?.message, scheduleResult.error?.message].filter(Boolean),
  }
}

const handleListMyTasks: ToolHandler = async (staff, input) => {
  const { data, error } = await listOwnedPlannerTasks(staff, query => {
    let filtered = query
    if (input.status) filtered = filtered.eq('status', input.status)
    else filtered = filtered.in('status', ACTIVE_TASK_STATES)
    if (input.due_before) filtered = filtered.lte('due_date', input.due_before)
    return filtered
  })
  // #325: durable Microsoft identity + freshness so the Assistant can reconcile by ID.
  return { tasks: withSourceLinkage(data, 'planner'), error: error?.message ?? null }
}

const handleGetTask: ToolHandler = async (staff, input) => {
  const taskId = input.task_id as string
  const { data, error } = await staff.supabase
    .from('planner_tasks_canonical')
    .select('id, title, assigned_to_name, due_date, status, notes, client_name, client_id, created_at, updated_at, assignment_review_state')
    .eq('id', taskId)
    .maybeSingle()

  if (error) return { error: error.message }
  if (!data) return { error: 'Task not found.' }
  const { data: assignments, error: assignmentError } = await staff.supabase
    .from('planner_task_assignees')
    .select('profile_id')
    .eq('task_id', taskId)
  if (assignmentError) return { error: assignmentError.message }
  if (!canReadPlannerTask(data, (assignments ?? []).map(row => row.profile_id), staff.profileId, staff.role)) {
    return { error: 'You can only read tasks assigned to you.' }
  }
  return data
}

const handleListMyCalendar: ToolHandler = async (staff, input) => {
  const offset = input.offset ?? 0
  const pageSize = 50
  const pagination = { offset: typeof offset === 'number' ? offset : null, page_size: pageSize,
    returned_count: 0, has_more: null as boolean | null, next_offset: null as number | null,
    total_count: null, continuation_blocked: null as string | null }
  const unavailable = { events: [], error: 'CG Calendar could not be loaded safely.', pagination }
  const validDate = (value: unknown): value is string => typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`))
    && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
  if (!validDate(input.from) || !validDate(input.to) || input.from > input.to
    || typeof offset !== 'number' || !Number.isSafeInteger(offset) || offset < 0 || offset > 100000) {
    return { ...unavailable, error: 'Use ordered YYYY-MM-DD calendar dates and an integer offset from 0 to 100000.' }
  }
  const from = cgDayBounds(input.from).start
  const toExclusive = cgDayBounds(cgDatePlusDays(1, new Date(`${input.to}T12:00:00+02:00`))).start
  try {
    const { data: rawData, error } = await staff.supabase
      .from('company_calendar_events')
      .select(`id, title, event_type, start_at, end_at, all_day, location, notes, assigned_to_name, status, client_name, client_id, linked_deliverable_id, linked_task_id, ${CALENDAR_MICROSOFT_FIELDS.join(', ')}`)
      .lt('start_at', toExclusive)
      // Same overlap rule as the canonical company Calendar reader; includes multi-day events.
      .or(`end_at.gt.${from},and(end_at.is.null,start_at.gte.${from})`)
      .neq('status', 'cancelled')
      .is('superseded_by_event_id', null)
      .is('microsoft_source_removed_at', null)
      .order('start_at', { ascending: true }).order('id', { ascending: true })
      .range(offset, offset + pageSize)
    // Dynamic select fragments cannot be inferred by postgrest-js; validate the actual rows.
    const data = rawData as unknown as Record<string, unknown>[] | null
    if (error || !Array.isArray(data) || data.some(row => !row || typeof row.id !== 'string'
      || typeof row.title !== 'string' || typeof row.start_at !== 'string' || !Number.isFinite(Date.parse(row.start_at)))
      || new Set(data.map(row => row.id)).size !== data.length) return unavailable
    const hasMore = data.length > pageSize
    const nextOffset = hasMore && offset + pageSize <= 100000 ? offset + pageSize : null
    return { events: withSourceLinkage(data.slice(0, pageSize), 'calendar'), error: null,
      timezone: CG_TIMEZONE, range: { from, to_exclusive: toExclusive },
      pagination: { ...pagination, returned_count: Math.min(data.length, pageSize), has_more: hasMore,
        next_offset: nextOffset, continuation_blocked: hasMore && nextOffset === null ? 'NARROW_DATE_RANGE' : null },
      scope_note: 'Operational company events overlapping Johannesburg-local dates, excluding cancelled, superseded and source-removed rows. Follow next_offset with unchanged dates; restart if the source changes during paging. Client Schedule is separate.',
    }
  } catch { return unavailable }
}

const handleListClientSchedule: ToolHandler = async (staff, input) => {
  const pageSize = 50
  const offset = input.offset ?? 0
  const pagination = { offset: typeof offset === 'number' ? offset : null, page_size: pageSize,
    returned_count: 0, has_more: null as boolean | null, next_offset: null as number | null,
    total_count: null, continuation_blocked: null as string | null }
  const unavailable = { deliverables: [], error: 'Client Schedule could not be loaded safely.', pagination }
  if (typeof offset !== 'number' || !Number.isSafeInteger(offset) || offset < 0 || offset > 100000) {
    return { ...unavailable, error: 'Use an integer schedule offset from 0 to 100000.' }
  }
  try {
    const query = staff.supabase
      .from('monthly_deliverables')
      .select(CLIENT_SCHEDULE_SELECT)
      .gte('scheduled_date', input.from as string)
      .lte('scheduled_date', input.to as string)
      .order('scheduled_date', { ascending: true })
      .order('id', { ascending: true })
      // Inclusive range: one extra row proves whether another page exists.
      .range(offset, offset + pageSize)

    if (input.client_id) query.eq('client_id', input.client_id)

    const { data, error } = await query
    const rows: unknown = data
    if (error || !Array.isArray(rows) || !rows.every((row: unknown): row is Record<string, unknown> =>
      Boolean(row) && typeof row === 'object' && !Array.isArray(row))) return unavailable
    const hasMore = rows.length > pageSize
    const nextOffset = hasMore && offset + pageSize <= 100000 ? offset + pageSize : null
    return {
      deliverables: flattenDeliverableClient(rows.slice(0, pageSize)), error: null,
      pagination: { ...pagination, returned_count: Math.min(rows.length, pageSize), has_more: hasMore,
        next_offset: nextOffset, continuation_blocked: hasMore && nextOffset === null ? 'NARROW_DATE_RANGE' : null },
      scope_note: 'Scheduled-date rows only; undated and legacy due-date-only work are excluded. Follow next_offset with the same date/client scope until has_more is false. This is not an atomic snapshot; restart if dates change during paging. CG Calendar remains separate.',
    }
  } catch {
    return unavailable
  }
}

/**
 * Internal Content Run discovery (#325 item 3). Finds exact Content Runs by date,
 * client, calendar event or deliverable and returns the linked canonical guideline, ordered
 * videos, Client Schedule linkage and OneDrive readiness, so Morning Ops and Franco EOD
 * never have to guess a Content Run UUID.
 *
 * Read-only. Raw OneDrive drive/item identifiers and web URLs are deliberately withheld.
 */
const handleFindContentRuns: ToolHandler = async (staff, input) => {
  const clientId = (input.client_id as string | undefined) ?? staff.effectiveClientId ?? null
  const selectionScope = assertRecordClientMatchesContext(staff.contextKind, staff.effectiveClientId, clientId, 'content run selection')
  if (!selectionScope.allowed) return { error: selectionScope.error }

  let query = staff.supabase
    .from('content_runs')
    .select('id, client_id, client_name, name, run_date, start_time, location, status, calendar_event_id')
    .order('run_date', { ascending: false })
    .limit(Math.min(Math.max(Number(input.limit ?? 10), 1), 25))

  if (clientId) query = query.eq('client_id', clientId)
  if (input.run_date) query = query.eq('run_date', input.run_date)
  if (input.from) query = query.gte('run_date', input.from)
  if (input.to) query = query.lte('run_date', input.to)
  if (input.calendar_event_id) query = query.eq('calendar_event_id', input.calendar_event_id)

  // Deliverable -> run: resolve through the guideline video that references the deliverable.
  if (input.deliverable_id) {
    let ideaQuery = staff.supabase
      .from('content_guide_ideas')
      .select('content_guideline_id')
      .eq('deliverable_id', input.deliverable_id)
      .neq('status', 'archived')
      .limit(2)
    if (clientId) ideaQuery = ideaQuery.eq('client_id', clientId)
    const { data: ideas, error: ideaError } = await ideaQuery
    if (ideaError) return { error: ideaError.message }
    if ((ideas ?? []).length > 1) {
      return { error: 'More than one active guideline video references that deliverable. Exact Content Run discovery is ambiguous and was refused.' }
    }
    const guidelineId = ideas?.[0]?.content_guideline_id as string | undefined
    if (!guidelineId) {
      return { runs: [], matched_by: 'deliverable_id', note: 'No guideline video references that exact deliverable, so no Content Run could be resolved. Reported rather than guessed.' }
    }
    let guidelineQuery = staff.supabase
      .from('content_guidelines')
      .select('content_run_id, client_id')
      .eq('id', guidelineId)
    if (clientId) guidelineQuery = guidelineQuery.eq('client_id', clientId)
    const { data: guideline, error: guidelineError } = await guidelineQuery.maybeSingle()
    if (guidelineError) return { error: guidelineError.message }
    if (guideline) {
      const scope = assertRecordClientMatchesContext(staff.contextKind, staff.effectiveClientId, guideline.client_id, 'content guideline')
      if (!scope.allowed) return { error: scope.error }
    }
    if (!guideline?.content_run_id) {
      return { runs: [], matched_by: 'deliverable_id', note: 'The referencing guideline has no linked Content Run.' }
    }
    query = query.eq('id', guideline.content_run_id)
  }

  const { data: runs, error } = await query
  if (error) return { error: error.message }
  // Reject a malformed/foreign result before any nested source reads or names,
  // navigation, folder labels and statuses could escape this Project's client.
  for (const run of runs ?? []) {
    const scope = assertRecordClientMatchesContext(staff.contextKind, staff.effectiveClientId, run.client_id, 'content run')
    if (!scope.allowed) return { error: scope.error }
  }

  // Dates filter bookings, not the existence of script preparation. Keep undated
  // documents separate so an assistant cannot mistake them for a dated shoot.
  let undatedRuns: Array<Record<string, unknown>> = []
  let undatedTotal: number | null = null
  if (clientId && (input.run_date || input.from || input.to) && !input.calendar_event_id && !input.deliverable_id) {
    const [planning, documents] = await Promise.all([
      fetchAllRows<Record<string, unknown>>((from, to) => staff.supabase.from('content_runs')
        .select('id, client_id, client_name, name, run_date, start_time, location, status, calendar_event_id')
        .eq('client_id', clientId).is('run_date', null).neq('status', 'cancelled').order('id').range(from, to)),
      fetchAllRows<Record<string, unknown>>((from, to) => staff.supabase.from('content_guidelines')
        .select('id,client_id,content_run_id,status').eq('client_id', clientId).neq('status', 'archived').order('id').range(from, to)),
    ])
    if (planning.error || documents.error) return { error: 'Undated guideline history could not be read completely. Do not conclude that no guideline exists or create a replacement.' }
    if ([...planning.data, ...documents.data].some(row => row.client_id !== clientId)) return { error: 'Cross-client guideline history refused.' }
    const ids = new Set(documents.data.map(row => row.content_run_id))
    const eligible = planning.data.filter(row => row.run_date === null && row.status !== 'cancelled' && ids.has(row.id))
    undatedTotal = eligible.length
    undatedRuns = eligible.slice(0, 25)
  }

  const detailed = await Promise.all([...(runs ?? []), ...undatedRuns].map(async (run: Record<string, unknown>) => {
    const runId = run.id as string
    const [guidelineRes, mappingRes, closeoutRes] = await Promise.all([
      staff.supabase.from('content_guidelines').select('id, title, month, status, client_id').eq('content_run_id', runId).eq('client_id', run.client_id).maybeSingle(),
      staff.supabase.from('content_run_onedrive_folders').select('drive_id, month_folder_item_id, folder_name, web_url, last_verified_at').eq('content_run_id', runId).eq('client_id', run.client_id).maybeSingle(),
      staff.supabase.from('content_run_closeouts').select('upload_status').eq('content_run_id', runId).eq('client_id', run.client_id).maybeSingle(),
    ])

    const detailErrors = [guidelineRes.error, mappingRes.error, closeoutRes.error].filter(Boolean)
    if (detailErrors.length > 0) {
      return {
        content_run: { id: runId, client: { id: run.client_id, name: run.client_name }, run_date: run.run_date },
        error: detailErrors.map(item => item?.message).filter(Boolean).join('; '),
      }
    }

    const guideline = guidelineRes.data as Record<string, unknown> | null
    if (guideline && guideline.client_id !== run.client_id) {
      return {
        content_run: { id: runId, client: { id: run.client_id, name: run.client_name }, run_date: run.run_date },
        error: 'The linked guideline belongs to a different client. Document navigation was refused.',
      }
    }
    let videos: Array<Record<string, unknown>> = []
    if (guideline?.id) {
      const { data: ideaRows, error: ideaRowsError } = await staff.supabase
        .from('content_guide_ideas')
        .select('id, title, position, status, deliverable_id, client_id')
        .eq('content_guideline_id', guideline.id)
        .eq('client_id', run.client_id)
        .order('position', { ascending: true })
      if (ideaRowsError) {
        return {
          content_run: { id: runId, client: { id: run.client_id, name: run.client_name }, run_date: run.run_date },
          error: ideaRowsError.message,
        }
      }
      videos = (ideaRows ?? []) as Array<Record<string, unknown>>
      if (videos.some(video => video.client_id !== run.client_id)) {
        return { error: 'A guideline video belongs to a different client. Video navigation was refused.' }
      }
    }

    return {
      content_run: {
        id: runId,
        client: { id: run.client_id, name: run.client_name },
        name: run.name,
        run_date: run.run_date,
        start_time: run.start_time,
        location: run.location,
        status: run.status,
        calendar_event_id: run.calendar_event_id,
      },
      content_guideline: guideline
        ? { id: guideline.id, title: guideline.title, month: guideline.month, status: guideline.status,
            ...buildGuidelineNavigation(guideline.id, guideline.client_id, runId) }
        : null,
      videos: videos.map(v => ({
        id: v.id, title: v.title, position: v.position, status: v.status,
        linked_deliverable_id: v.deliverable_id ?? null,
      })),
      client_schedule_linkage: {
        linked_video_count: videos.filter(v => !!v.deliverable_id).length,
        unlinked_video_count: videos.filter(v => !v.deliverable_id).length,
      },
      onedrive: classifyOneDriveReadiness(mappingRes.data as Record<string, unknown> | null),
      upload_status: (closeoutRes.data as Record<string, unknown> | null)?.upload_status ?? 'unverified',
    }
  }))

  return {
    runs: detailed.slice(0, (runs ?? []).length),
    undated_preparations: detailed.slice((runs ?? []).length),
    undated_preparation_count: undatedTotal,
    undated_preparations_truncated: undatedTotal !== null && undatedTotal > undatedRuns.length,
    matched_by: input.deliverable_id ? 'deliverable_id' : input.calendar_event_id ? 'calendar_event_id' : input.run_date ? 'run_date' : clientId ? 'client' : 'recent',
    note: undatedTotal !== null && undatedTotal > 0
      ? 'Saved undated guidelines appear separately in undated_preparations. They are not bookings or date matches. Inspect their saved videos and use get_content_guideline_share for the client review link; a shoot date, folder or package slot is not a prerequisite. Do not restore a cancelled booking or create another guideline just to share existing scripts.'
      : detailed.length === 0
      ? 'No Content Run matched those exact criteria. Reported rather than guessed - never substitute a different client or date.'
      : 'One canonical Content Guideline per Content Run. Raw OneDrive identifiers and URLs are internal-only and withheld.',
  }
}

/**
 * Assistant-owned Content Guideline linkage (#325 item 4). Franco confirms only what
 * happened on the shoot; the Assistant resolves the exact linkage itself:
 * Content Run -> one canonical Content Guideline -> ordered videos -> exact same-client
 * monthly deliverables.
 *
 * `dry_run` (default) returns the plan without writing. Same-client and one-active-link
 * constraints fail closed; nothing is guessed and Franco is never asked to choose an ID.
 */
const handleLinkContentRunDeliverables: ToolHandler = async (staff, input) => {
  const runId = input.content_run_id as string
  const scopeError = await assertRunInClientScope(staff, runId)
  if (scopeError) return scopeError

  const { data: run, error: runError } = await staff.supabase
    .from('content_runs')
    .select('id, client_id, client_name, run_date')
    .eq('id', runId)
    .maybeSingle()
  if (runError) return { error: runError.message }
  if (!run) return { error: 'Content Run not found.' }
  if (!run.client_id) return { error: 'Content Run has no exact client assigned; linkage is refused.' }

  const { data: guideline, error: guidelineError } = await staff.supabase
    .from('content_guidelines')
    .select('id, title, month, coverage_start, coverage_end, client_id')
    .eq('content_run_id', runId)
    .maybeSingle()
  if (guidelineError) return { error: guidelineError.message }
  if (!guideline) {
    return { error: 'No canonical Content Guideline is linked to this Content Run. Linkage is refused rather than creating a parallel guideline.' }
  }
  if (guideline.client_id && guideline.client_id !== run.client_id) {
    return { error: 'The linked Content Guideline belongs to a different client than the Content Run. Failing closed.' }
  }

  const { data: videos, error: videosError } = await staff.supabase
    .from('content_guide_ideas')
    .select('id, title, position, month, video_number, status, deliverable_id, client_id')
    .eq('content_guideline_id', guideline.id)
    .order('position', { ascending: true })
  if (videosError) return { error: videosError.message }

  const coverageStart = (guideline.coverage_start as string | null) ?? (guideline.month as string | null)
  const coverageEnd = (guideline.coverage_end as string | null) ?? coverageStart
  let deliverablesQuery = staff.supabase
    .from('monthly_deliverables')
    .select('id, client_id, title, code, deliverable_type, month, instance_number, scheduled_date')
    .eq('client_id', run.client_id)
    .in('deliverable_type', ['video', 'reel'])
    .order('scheduled_date', { ascending: true })
    .limit(250)
  if (coverageStart) deliverablesQuery = deliverablesQuery.gte('month', coverageStart)
  if (coverageEnd) deliverablesQuery = deliverablesQuery.lte('month', coverageEnd)
  const { data: deliverables, error: deliverablesError } = await deliverablesQuery
  if (deliverablesError) return { error: deliverablesError.message }

  const candidateIds = (deliverables ?? []).map(row => row.id).filter(Boolean)
  const claimedElsewhere = new Set<string>()
  if (candidateIds.length > 0) {
    const { data: claimedRows, error: claimedError } = await staff.supabase
      .from('content_guide_ideas')
      .select('id, deliverable_id')
      .in('deliverable_id', candidateIds)
      .neq('status', 'archived')
      .neq('content_guideline_id', guideline.id)
    if (claimedError) return { error: claimedError.message }
    for (const row of claimedRows ?? []) {
      if (row.deliverable_id) claimedElsewhere.add(row.deliverable_id)
    }
  }

  const deliverableCandidates = (deliverables ?? []).map(row => ({
    ...row,
    claimed_elsewhere: claimedElsewhere.has(row.id),
  }))

  const plan = planGuidelineVideoLinks(
    (videos ?? []) as Array<Record<string, unknown>>,
    deliverableCandidates as Array<Record<string, unknown>>,
    run.client_id as string,
  )

  const dryRun = input.dry_run !== false
  const linkable = plan.filter(p => p.outcome === 'linkable')
  const blocked = plan.filter(p => p.outcome === 'blocked_cross_client' || p.outcome === 'ambiguous')

  if (dryRun) {
    return {
      dry_run: true,
      content_run: { id: runId, client: { id: run.client_id, name: run.client_name }, run_date: run.run_date },
      content_guideline: { id: guideline.id, title: guideline.title, month: guideline.month },
      plan,
      summary: { linkable: linkable.length, already_linked: plan.filter(p => p.outcome === 'already_linked').length, blocked: blocked.length, ambiguous: plan.filter(p => p.outcome === 'ambiguous').length, no_candidate: plan.filter(p => p.outcome === 'no_candidate').length },
      note: 'Plan only - nothing was written. The Assistant resolved every link itself; Franco is never asked to choose an ID. Call again with dry_run=false to apply.',
    }
  }

  if (blocked.length > 0) {
    return {
      dry_run: false, applied: 0, blocked: blocked.length, plan,
      error: 'Refusing to apply: one or more video links are cross-client or ambiguous. Resolve the data conflict explicitly first.',
    }
  }

  // Apply only the unambiguous same-client links. Idempotent: already-linked rows are
  // untouched, and each deliverable is claimed at most once by the planner.
  let applied = 0
  const failures: Array<{ video_id: string; error: string }> = []
  for (const item of linkable) {
    const { data: updatedRow, error: updateError } = await staff.supabase
      .from('content_guide_ideas')
      .update({ deliverable_id: item.deliverable_id, updated_at: new Date().toISOString() })
      .eq('id', item.video_id)
      .is('deliverable_id', null)
      .select('id')
      .maybeSingle()
    if (updateError) failures.push({ video_id: item.video_id, error: updateError.message })
    else if (updatedRow) applied += 1
    else failures.push({ video_id: item.video_id, error: 'The video changed before the link was applied. Reload and re-plan.' })
  }

  return {
    dry_run: false,
    content_run: { id: runId, client: { id: run.client_id, name: run.client_name } },
    content_guideline: { id: guideline.id },
    applied,
    failed: failures.length,
    failures,
    plan,
    note: 'Linked exact same-client monthly deliverables only. Guarded by `is deliverable_id null` so a repeat call cannot double-link. Client Schedule rows themselves were NOT modified.',
  }
}

const CALENDAR_EVENT_TYPES = ['meeting', 'shoot', 'content_run', 'client_event', 'internal', 'deadline']
const CALENDAR_STATUSES = ['planned', 'confirmed', 'completed', 'cancelled']

/**
 * Canonical CG Calendar write for coexistence dual-write (#325 item 2).
 *
 * Scope: the Dynamics side of a normal operational meeting/event the staff member explicitly
 * asked the Assistant to create, reschedule or cancel. `company_calendar_events` remains CG
 * Calendar truth. Client Schedule is NEVER written here and is never merged into CG Calendar.
 *
 * Durable Outlook identity is preserved: when `microsoft_event_id` is supplied the write is
 * matched on it (idempotent upsert-by-source-key), never by title. `PARTIAL SYNC` is
 * reported when the caller states the Outlook side did not succeed, so the pair is never
 * claimed as fully written.
 */
const handleUpsertCalendarEvent: ToolHandler = async (staff, input) => {
  const action = String(input.action ?? 'create')
  const syncIntent = input.sync_intent ?? 'coexistence'
  if (!['coexistence', 'dynamics_only'].includes(String(syncIntent))) return { error: 'Use an explicit supported calendar sync intent.' }
  const nativeOnly = syncIntent === 'dynamics_only'
  if (!['create', 'update', 'cancel'].includes(action)) {
    return { error: 'action must be one of: create, update, cancel.' }
  }

  const microsoftEventId = typeof input.microsoft_event_id === 'string' && input.microsoft_event_id.trim()
    ? input.microsoft_event_id.trim() : null
  const eventId = typeof input.event_id === 'string' && input.event_id.trim() ? input.event_id.trim() : null

  if (input.event_type && !CALENDAR_EVENT_TYPES.includes(String(input.event_type))) {
    return { error: `event_type must be one of: ${CALENDAR_EVENT_TYPES.join(', ')}.` }
  }
  if (input.status && !CALENDAR_STATUSES.includes(String(input.status))) {
    return { error: `status must be one of: ${CALENDAR_STATUSES.join(', ')}.` }
  }
  if (!nativeOnly && typeof input.outlook_write_succeeded !== 'boolean') {
    return { error: 'outlook_write_succeeded must explicitly state whether the Outlook side landed. Never infer dual-write success.' }
  }
  const suppliedCalendarId = typeof input.microsoft_calendar_id === 'string' && input.microsoft_calendar_id.trim()
    ? input.microsoft_calendar_id.trim() : null
  if (nativeOnly && (microsoftEventId || suppliedCalendarId || input.outlook_write_succeeded === true)) {
    return { error: 'Dynamics-only events cannot supply or claim Microsoft identity/freshness. Use coexistence for a linked Outlook event.' }
  }
  if (!eventId && microsoftEventId && !suppliedCalendarId) {
    return { error: 'A microsoft_event_id lookup requires its exact microsoft_calendar_id. Refusing an unscoped source lookup.' }
  }

  // Resolve the exact existing row by durable identity only - never by title.
  let existing: Record<string, unknown> | null = null
  if (eventId) {
    const { data, error } = await staff.supabase.from('company_calendar_events').select('id, updated_at, client_id, microsoft_event_id, microsoft_calendar_id, start_at, end_at, superseded_by_event_id, microsoft_source_removed_at').eq('id', eventId).maybeSingle()
    if (error) return { error: 'Calendar identity lookup failed. No event was written; retry with the same idempotency key.' }
    existing = data as Record<string, unknown> | null
    if (!existing) return { error: 'No CG Calendar event matches that exact event_id.' }
  } else if (microsoftEventId) {
    const { data, error } = await staff.supabase.from('company_calendar_events').select('id, updated_at, client_id, microsoft_event_id, microsoft_calendar_id, start_at, end_at, superseded_by_event_id, microsoft_source_removed_at').eq('microsoft_event_id', microsoftEventId).eq('microsoft_calendar_id', suppliedCalendarId).maybeSingle()
    if (error) return { error: 'Calendar identity lookup failed. No event was written; retry with the same idempotency key.' }
    existing = data as Record<string, unknown> | null
  }

  const existingMicrosoftEventId = typeof existing?.microsoft_event_id === 'string' ? existing.microsoft_event_id : null
  const existingMicrosoftCalendarId = typeof existing?.microsoft_calendar_id === 'string' ? existing.microsoft_calendar_id : null
  if (nativeOnly && (existingMicrosoftEventId || existingMicrosoftCalendarId)) {
    return { error: 'This is an Outlook-linked event, not Dynamics-only work. Its durable source cannot be detached or bypassed.' }
  }
  if (existing?.superseded_by_event_id || existing?.microsoft_source_removed_at) {
    return { error: 'This event is superseded or source-removed. Resolve the canonical event before editing.' }
  }
  const startAt = input.start_at ?? existing?.start_at
  const endAt = input.end_at !== undefined ? input.end_at : existing?.end_at
  const validInstant = (value: unknown): value is string => typeof value === 'string'
    && /T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value))
  if ((startAt != null && !validInstant(startAt)) || (endAt != null && !validInstant(endAt))
    || (startAt != null && endAt != null && Date.parse(String(endAt)) <= Date.parse(String(startAt)))) {
    return { error: 'Use explicit-offset event timestamps, with end_at after start_at. No event was written.' }
  }
  if (existing && microsoftEventId && existingMicrosoftEventId && microsoftEventId !== existingMicrosoftEventId) {
    return { error: 'event_id and microsoft_event_id resolve to different durable identities. Refusing to overwrite the existing Outlook identity.' }
  }
  if (existing && suppliedCalendarId && existingMicrosoftCalendarId && suppliedCalendarId !== existingMicrosoftCalendarId) {
    return { error: 'microsoft_calendar_id does not match the existing event identity. Refusing the cross-calendar write.' }
  }

  if ((action === 'update' || action === 'cancel') && !existing) {
    return { error: 'No existing CG Calendar event was resolved by exact id or durable Outlook event id. Refusing to match by title.' }
  }

  // Client-context pinning: a client Project cannot write another client's event.
  if (existing) {
    const existingScope = assertRecordClientMatchesContext(staff.contextKind, staff.effectiveClientId, existing.client_id as string | null, 'existing calendar event')
    if (!existingScope.allowed) return { error: existingScope.error }
  }
  const targetClientId = (input.client_id as string | undefined) ?? (existing?.client_id as string | undefined) ?? null
  const scope = assertRecordClientMatchesContext(staff.contextKind, staff.effectiveClientId, targetClientId, 'calendar event')
  if (!scope.allowed) return { error: scope.error }
  let canonicalClientName: string | undefined
  if (targetClientId) {
    const client = await staff.supabase.from('clients').select('id,name,active').eq('id', targetClientId).eq('active', true).maybeSingle()
    if (client.error || !client.data) return { error: 'The exact active calendar client could not be verified. No event was changed.' }
    canonicalClientName = client.data.name
  }

  const nowIso = new Date().toISOString()
  const partialSync = !nativeOnly && input.outlook_write_succeeded === false
  const effectiveMicrosoftEventId = microsoftEventId ?? existingMicrosoftEventId
  const effectiveMicrosoftCalendarId = suppliedCalendarId ?? existingMicrosoftCalendarId
  if (!nativeOnly && !partialSync && (!effectiveMicrosoftEventId || !effectiveMicrosoftCalendarId)) {
    return { error: 'A successful Outlook-side write requires both microsoft_event_id and microsoft_calendar_id (supplied now or already stored). Otherwise report outlook_write_succeeded=false.' }
  }
  if (microsoftEventId && !suppliedCalendarId && !existingMicrosoftCalendarId) {
    return { error: 'A new microsoft_event_id requires its exact microsoft_calendar_id. Partial Outlook identities are refused.' }
  }

  const writable: Record<string, unknown> = { updated_at: nowIso }
  if (input.title !== undefined) writable.title = input.title
  if (input.event_type !== undefined) writable.event_type = input.event_type
  if (input.start_at !== undefined) writable.start_at = input.start_at
  if (input.end_at !== undefined) writable.end_at = input.end_at
  if (input.all_day !== undefined) writable.all_day = input.all_day
  if (input.location !== undefined) writable.location = input.location
  if (input.notes !== undefined) writable.notes = input.notes
  if (input.assigned_to_name !== undefined) writable.assigned_to_name = input.assigned_to_name
  if (input.client_id !== undefined) writable.client_id = input.client_id
  if (input.client_name !== undefined) writable.client_name = input.client_name
  if (canonicalClientName !== undefined) writable.client_name = canonicalClientName
  if (!partialSync && effectiveMicrosoftEventId && effectiveMicrosoftCalendarId) {
    writable.microsoft_event_id = effectiveMicrosoftEventId
    writable.microsoft_source_type = 'outlook_calendar'
    writable.microsoft_calendar_id = effectiveMicrosoftCalendarId
    // Only claim Microsoft freshness when the caller confirms the Outlook write landed.
    writable.microsoft_last_synced_at = nowIso
  }

  if (action === 'cancel') {
    writable.status = 'cancelled'
  } else if (input.status !== undefined) {
    writable.status = input.status
  }

  if (existing && typeof existing.updated_at !== 'string') return { error: 'Calendar revision could not be verified. No event was changed.' }
  if (!existing && (!input.title || !input.start_at)) return { error: 'Creating a CG Calendar event requires at least title and start_at.' }
  const payload: Record<string, unknown> = {
    ...writable, action, event_id: existing?.id ?? null, expected_updated_at: existing?.updated_at ?? null,
    matched_by: existing ? (eventId ? 'event_id' : 'microsoft_event_id') : 'created',
    sync_intent: syncIntent, outlook_write_succeeded: input.outlook_write_succeeded,
  }
  delete payload.updated_at
  return commitOperationalWrite(staff, 'upsert_calendar_event', input, payload, await computeInputHash(input))
}

// -- #325 coexistence actions ------------------------------------------------

/**
 * Invoke a SIBLING Edge Function as the authenticated caller. This is how the connector
 * reuses the existing durable engines (microsoft-transition-sync, provider status/sync)
 * instead of reimplementing them. The caller token is forwarded, never logged.
 */
async function invokeSiblingFunction(
  connection: ConnectionPrincipal,
  fn: string,
  body: Record<string, unknown>,
): Promise<{ ok: boolean; data: Record<string, unknown> | null; error: string | null }> {
  const baseUrl = Deno.env.get('SUPABASE_URL')
  if (!baseUrl) return { ok: false, data: null, error: 'Server configuration error.' }
  try {
    const res = await fetch(`${baseUrl}/functions/v1/${fn}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${connection.accessToken}`,
        apikey: Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      },
      body: JSON.stringify(body),
    })
    const parsed = await res.json().catch(() => null)
    if (!res.ok) {
      return { ok: false, data: parsed, error: (parsed as { error?: string } | null)?.error ?? `${fn} returned ${res.status}.` }
    }
    return { ok: true, data: parsed, error: null }
  } catch (err) {
    return { ok: false, data: null, error: err instanceof Error ? err.message : String(err) }
  }
}

/** Bounded work units per invocation so the Edge time budget is never exceeded. */
const MAX_SYNC_PROCESS_STEPS = 4

/**
 * Run the EXISTING durable Microsoft reconciliation (#325 item 1). Drives the canonical
 * microsoft-transition-sync job lifecycle (job_start -> bounded job_process loop ->
 * job_status) as the authenticated admin. Builds no second sync engine and holds no
 * Microsoft credentials of its own.
 *
 * Scope guard: fetches and assembles the durable Microsoft preview that the existing reviewed
 * apply path consumes. This tool does not apply any Dynamics mirror. It deliberately cannot
 * change Client Schedule/monthly_deliverables, MASTER CLIENT TO DO or protected Client Socials.
 */
const handleRunMicrosoftSync: ToolHandler = async (staff, input) => {
  const conn = staff.connection
  const resume = typeof input.job_id === 'string' && input.job_id.trim() ? input.job_id.trim() : null

  let jobId = resume
  if (!jobId) {
    if (typeof input.range_start !== 'string' || typeof input.range_end !== 'string') {
      return { verdict: 'FAIL', error: 'Starting a Microsoft reconciliation preview requires exact range_start and range_end timestamps.' }
    }
    const start = await invokeSiblingFunction(conn, 'microsoft-transition-sync', {
      action: 'job_start',
      rangeStart: input.range_start ?? undefined,
      rangeEnd: input.range_end ?? undefined,
    })
    if (!start.ok) {
      return { verdict: 'FAIL', error: start.error, reason: 'The durable reconciliation job could not be started. Flag SYNC FAILED and use the live Microsoft read.' }
    }
    jobId = (start.data?.jobId as string | undefined) ?? null
    if (!jobId) return { verdict: 'FAIL', error: 'No job id was returned.', reason: 'Flag SYNC FAILED.' }
  }

  // Bounded and idempotent: each job_process claims exactly one unit and is safe to repeat.
  let finished = false
  let steps = 0
  let lastError: string | null = null
  let sources: Array<Record<string, unknown>> = []
  let status: string | null = null

  const maxSteps = Math.min(Math.max(Number(input.max_steps ?? MAX_SYNC_PROCESS_STEPS), 1), MAX_SYNC_PROCESS_STEPS)
  while (steps < maxSteps && !finished) {
    steps += 1
    const step = await invokeSiblingFunction(conn, 'microsoft-transition-sync', { action: 'job_process', jobId })
    if (!step.ok) { lastError = step.error; break }
    finished = step.data?.finished === true
    if (Array.isArray(step.data?.sources)) sources = step.data.sources as Array<Record<string, unknown>>
  }

  const statusRes = await invokeSiblingFunction(conn, 'microsoft-transition-sync', { action: 'job_status', jobId })
  if (statusRes.ok) {
    status = (statusRes.data?.status as string | undefined) ?? null
    if (Array.isArray(statusRes.data?.sources)) sources = statusRes.data.sources as Array<Record<string, unknown>>
  } else lastError = statusRes.error

  let assembledRecordCount: number | null = null
  if (finished) {
    const resultRes = await invokeSiblingFunction(conn, 'microsoft-transition-sync', { action: 'job_result', jobId })
    if (!resultRes.ok) lastError = resultRes.error
    const snapshot = resultRes.data?.snapshot as { records?: unknown[] } | undefined
    if (Array.isArray(snapshot?.records)) assembledRecordCount = snapshot.records.length
  }

  const outcome = gradeSyncRun(
    lastError ? 'failed' : finished ? (status ?? 'complete') : (status ?? 'running'),
    sources,
  )
  const collecting = !finished && !lastError && status === 'running' && outcome.sources_failed === 0

  return {
    job_id: jobId,
    finished,
    steps_processed: steps,
    verdict: collecting ? 'IN_PROGRESS' : outcome.verdict,
    reason: collecting
      ? 'The durable preview is still collecting source evidence. Continue with this same job_id. No source failure is recorded; Dynamics mirror freshness is unchanged until reconciliation applies.'
      : outcome.reason,
    coverage: {
      sources_total: outcome.sources_total,
      sources_complete: outcome.sources_complete,
      sources_failed: outcome.sources_failed,
      required_incomplete: outcome.required_incomplete,
      records_fetched: outcome.records_fetched,
    },
    sources,
    transport_error: lastError,
    preview_record_count: assembledRecordCount,
    continuation: finished ? null : { job_id: jobId, note: 'Not finished within the bounded step budget. Call again with this job_id to continue; job_process is idempotent and claims one unit at a time.' },
    scope_note: 'Fetches and assembles a durable reconciliation preview only. It does not claim planner_tasks/company_calendar_events mirrors are applied or fresh. Client Schedule/monthly_deliverables, MASTER CLIENT TO DO and protected Client Socials are untouched.',
    apply_note: 'Reviewed APPLY remains in the existing admin reconciliation path. Until an apply succeeds, get_microsoft_sync_status may correctly remain stale and staff briefs must prefer live Microsoft freshness.',
  }
}

const PROVIDER_STATUS_FUNCTIONS: Record<string, string> = {
  meta: 'meta-connection-status',
  google_ads: 'google-ads-connection-status',
  tiktok: 'tiktok-connection-status',
}

const PROVIDER_SYNC_FUNCTIONS: Record<string, string> = {
  meta: 'meta-sync',
  google_ads: 'google-ads-sync',
  tiktok: 'tiktok-sync',
}

function safeProviderEvidence(provider: string, response: Record<string, unknown> | null) {
  if (!response) return null
  if (provider === 'meta') {
    const connection = response.connection as Record<string, unknown> | undefined
    return {
      status: response.status ?? null,
      schema_ready: response.schemaReady ?? null,
      linked_assets_count: response.linkedAssetsCount ?? null,
      last_connected_at: connection?.lastConnectedAt ?? null,
      last_verified_insight: connection?.lastVerifiedInsight ?? null,
      asset_health: response.assetHealth ?? null,
    }
  }
  if (provider === 'google_ads') {
    return {
      status: response.status ?? null,
      configured: response.configured ?? null,
      linked_accounts_count: response.linkedAccountsCount ?? null,
      last_synced_at: response.lastSyncedAt ?? null,
      last_checked_at: response.lastCheckedAt ?? null,
    }
  }
  const connection = response.connection as Record<string, unknown> | undefined
  return {
    status: response.status ?? null,
    schema_ready: response.schemaReady ?? null,
    last_connected_at: connection?.lastConnectedAt ?? null,
    token_expires_at: connection?.tokenExpiresAt ?? null,
    token_expired: connection?.tokenExpired ?? null,
  }
}

/**
 * Compact Morning Ops provider health (#325 item 5). Reuses each provider EXISTING
 * connection-status function; adds no provider client, no OAuth, no permission change, no
 * account mapping and no publishing behaviour.
 */
const handleGetProviderHealth: ToolHandler = async (staff, input) => {
  const suppliedProviders = Array.isArray(input.providers) && input.providers.length
    ? input.providers as string[]
    : null
  const invalidProviders = (suppliedProviders ?? []).filter(p => !(p in PROVIDER_STATUS_FUNCTIONS))
  if (invalidProviders.length > 0) return { error: `Unsupported provider(s): ${invalidProviders.join(', ')}.` }
  const requested = suppliedProviders ?? Object.keys(PROVIDER_STATUS_FUNCTIONS)

  const results = (await Promise.all(requested.map(async provider => {
    if (provider !== 'tiktok') {
      const res = await invokeSiblingFunction(staff.connection, PROVIDER_STATUS_FUNCTIONS[provider], {})
      return [{
        ...(provider === 'meta'
          ? summarizeMetaReportingHealth(res.data, res.error)
          : summarizeProviderHealth(provider, res.data as Record<string, unknown> | null, res.error)),
        evidence: safeProviderEvidence(provider, res.data),
      }]
    }

    const requestedClientId = typeof input.client_id === 'string' ? input.client_id : null
    let clientIds = requestedClientId ? [requestedClientId] : []
    if (!requestedClientId) {
      const { data, error } = await staff.supabase
        .from('tiktok_connections')
        .select('client_id')
        .not('client_id', 'is', null)
      if (error) return [summarizeProviderHealth('tiktok', null, error.message)]
      clientIds = [...new Set((data ?? []).map(row => row.client_id).filter((id): id is string => typeof id === 'string'))]
    }
    if (clientIds.length === 0) {
      return [{ ...summarizeProviderHealth('tiktok', { connected: false }, null), client_id: null }]
    }
    return Promise.all(clientIds.map(async clientId => {
      const res = await invokeSiblingFunction(staff.connection, PROVIDER_STATUS_FUNCTIONS.tiktok, { clientId })
      return {
        ...summarizeTiktokReportingHealth(res.data, res.error),
        client_id: clientId,
        evidence: safeProviderEvidence('tiktok', res.data),
      }
    }))
  }))).flat()

  const degraded = results.filter(r => r.degraded)
  return {
    providers: results,
    overall: degraded.length === 0 ? 'PASS' : 'DEGRADED',
    degraded_providers: degraded.map(d => d.provider),
    note: degraded.length
      ? 'Report degraded provider coverage explicitly. An unreadable provider is UNKNOWN, never a confirmed empty or disconnected state.'
      : 'All requested providers reported a determinate connection state.',
    scope_note: 'Read-only status via each existing provider connection-status function. No OAuth, permission, secret, account-mapping or publishing change.',
  }
}

/**
 * Targeted routine sync for an already-authorised, already-mapped provider account
 * (#325 item 5). Delegates to the existing provider sync function; it cannot authorise a new
 * account, change mappings or publish.
 */
const handleRunProviderSync: ToolHandler = async (staff, input) => {
  const provider = String(input.provider ?? '')
  const fn = PROVIDER_SYNC_FUNCTIONS[provider]
  if (!fn) return { error: `provider must be one of: ${Object.keys(PROVIDER_SYNC_FUNCTIONS).join(', ')}.` }

  const clientId = typeof input.client_id === 'string' ? input.client_id : null
  if (!clientId) return { error: 'client_id is required so routine sync is pinned to one exact existing provider mapping.' }

  if (provider === 'meta') {
    const { data, error } = await staff.supabase.from('meta_client_assets').select('id').eq('client_id', clientId).eq('is_active', true).limit(1)
    if (error) return { error: error.message }
    if (!data?.length) return { provider, verdict: 'FAIL', skipped: true, reason: 'No active Meta mapping exists for that exact client. No sync or mapping change was attempted.' }
  }
  if (provider === 'google_ads') {
    const [dedicated, campaigns] = await Promise.all([
      staff.supabase.from('google_ads_account_links').select('id').eq('client_id', clientId).eq('is_active', true).limit(1),
      staff.supabase.from('google_ads_campaign_links').select('id').eq('client_id', clientId).eq('is_active', true).limit(1),
    ])
    if (dedicated.error || campaigns.error) return { error: dedicated.error?.message ?? campaigns.error?.message }
    if (!dedicated.data?.length && !campaigns.data?.length) return { provider, verdict: 'FAIL', skipped: true, reason: 'No active Google Ads account/campaign mapping exists for that exact client. No sync or mapping change was attempted.' }
  }

  const healthBody = provider === 'tiktok' ? { clientId } : {}
  const health = await invokeSiblingFunction(staff.connection, PROVIDER_STATUS_FUNCTIONS[provider], healthBody)
  const summary = summarizeProviderHealth(provider, health.data as Record<string, unknown> | null, health.error)
  if (summary.state !== 'connected') {
    return {
      provider, verdict: 'FAIL', skipped: true, health: summary,
      reason: 'Routine sync runs only for an already-authorised provider connection. No authorisation, mapping or permission change was attempted.',
    }
  }

  let body: Record<string, unknown>
  if (provider === 'meta') {
    body = { mode: 'previous_completed_month', clientId }
    if (input.month) body.month = input.month
  } else if (provider === 'google_ads') {
    if (!input.start_date || !input.end_date) return { error: 'Google Ads sync requires exact start_date and end_date.' }
    body = { clientId, startDate: input.start_date, endDate: input.end_date }
  } else {
    body = { clientId }
    if (input.period_month) body.periodMonth = input.period_month
  }
  const res = await invokeSiblingFunction(staff.connection, fn, body)

  return {
    provider,
    verdict: gradeProviderSyncResponse(res.ok, res.data),
    health: summary,
    result: res.data,
    ...(res.error ? { error: res.error } : {}),
    scope_note: 'Routine sync for an already-authorised and already-mapped account only. No OAuth, permission, secret, account-mapping or publishing change.',
  }
}

// ── #325 company-admin observability (read-only) ────────────────────────────

/**
 * Company-wide planner task inventory for reconciliation audit. Deliberately a DISTINCT
 * tool rather than overloading list_my_tasks, which stays scoped to one exact staff member.
 * Read-only: exposes state + durable Microsoft identity so a later dry run can classify
 * stale mirrors without title matching. Executes no cleanup.
 */
const handleListCompanyTasks: ToolHandler = async (staff, input) => {
  const state = (input.state as string | undefined) ?? 'active'
  const limit = Math.min(Math.max(Number(input.limit ?? 100), 1), 200)
  const offset = Math.max(Number(input.offset ?? 0), 0)

  let query = staff.supabase
    .from('planner_tasks')
    .select(`id, title, assigned_to_name, client_name, client_id, status, due_date, start_date, notes, source, original_plan_name, original_bucket_name, recurrence_rule, archived_at, created_at, updated_at, ${PLANNER_MICROSOFT_FIELDS.join(', ')}`, { count: 'exact' })
    .order('updated_at', { ascending: false })
    .range(offset, offset + limit - 1)

  // Explicit, non-inferred state selection. Completion is never inferred from age/due date.
  if (state === 'active') {
    query = query.is('archived_at', null).is('microsoft_source_removed_at', null).in('status', ACTIVE_TASK_STATES)
  } else if (state === 'completed') {
    query = query.is('archived_at', null).not('status', 'in', `(${ACTIVE_TASK_STATES.join(',')})`)
  } else if (state === 'archived') {
    query = query.not('archived_at', 'is', null)
  } else if (state === 'source_removed') {
    query = query.not('microsoft_source_removed_at', 'is', null)
  } else if (state !== 'all') {
    return { error: 'state must be one of: active, completed, archived, source_removed, all.' }
  }

  if (input.assigned_to_name) query = query.eq('assigned_to_name', input.assigned_to_name)
  if (input.microsoft_plan_id) query = query.eq('microsoft_plan_id', input.microsoft_plan_id)

  const { data, error, count } = await query
  if (error) return { error: error.message }

  const tasks = withSourceLinkage(data as unknown as Record<string, unknown>[], 'planner')
  const classification = { microsoft_backed: 0, dynamics_only: 0, microsoft_source_removed: 0 }
  for (const t of tasks) {
    const c = (t.source as { classification: keyof typeof classification }).classification
    classification[c] = (classification[c] ?? 0) + 1
  }

  return {
    state,
    tasks,
    counts: { returned: tasks.length, total_matching: count ?? null, by_classification: classification },
    pagination: { limit, offset, next_offset: count !== null && offset + tasks.length < count ? offset + tasks.length : null },
    audit_note: 'Read-only inventory. No cleanup, archive or suppression was performed. Reconcile by durable Microsoft IDs only.',
  }
}

/**
 * Company-wide Dynamics recurring-task template inventory with ownership + source
 * classification, so legitimate Dynamics-only recurrence is distinguishable from
 * Microsoft-backed recurrence at audit time. Read-only.
 */
const handleListCompanyRecurringTasks: ToolHandler = async (staff, input) => {
  const limit = Math.min(Math.max(Number(input.limit ?? 100), 1), 200)
  const offset = Math.max(Number(input.offset ?? 0), 0)

  let query = staff.supabase
    .from('planner_tasks')
    .select(`id, title, assigned_to_name, client_name, client_id, status, due_date, notes, source, original_plan_name, recurrence_rule, recurrence_until, archived_at, created_at, updated_at, ${PLANNER_MICROSOFT_FIELDS.join(', ')}`, { count: 'exact' })
    .not('recurrence_rule', 'is', null)
    .order('updated_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (input.include_archived !== true) query = query.is('archived_at', null)
  if (input.assigned_to_name) query = query.eq('assigned_to_name', input.assigned_to_name)

  const { data, error, count } = await query
  if (error) return { error: error.message }

  const templates = withSourceLinkage(data as unknown as Record<string, unknown>[], 'planner')
  const dynamicsOnly = templates.filter(t => (t.source as { classification: string }).classification === 'dynamics_only')

  return {
    templates,
    counts: {
      returned: templates.length,
      total_matching: count ?? null,
      dynamics_only: dynamicsOnly.length,
      microsoft_backed: templates.length - dynamicsOnly.length,
    },
    pagination: { limit, offset, next_offset: count !== null && offset + templates.length < count ? offset + templates.length : null },
    audit_note: 'Dynamics-only recurrence is legitimate CG-native work and must remain visible even with no Microsoft counterpart.',
  }
}

/**
 * Latest Microsoft -> Dynamics reconciliation health/freshness (#325 §2). Read-only view of
 * the EXISTING canonical sync-run architecture — no second sync subsystem, and it triggers
 * nothing. The Assistant must call this before relying on Dynamics mirrors in a daily brief.
 */
const handleGetMicrosoftSyncStatus: ToolHandler = async (staff, input) => {
  const hasTable = await tableExists(staff.supabase, 'microsoft_sync_runs')
  if (!hasTable) {
    return {
      sync_health: summarizeSyncHealth(null, new Date().toISOString()),
      latest_run: null,
      error: 'Microsoft reconciliation run history is not available in this environment. Treat Dynamics mirrors as unverified.',
    }
  }

  const { data, error } = await staff.supabase
    .from('microsoft_sync_runs')
    .select('id, trigger_type, status, snapshot_exported_at, snapshot_exported_by, range_start, range_end, source_completeness, summary, safe_error, started_at, applied_at, finished_at, created_at')
    .order('created_at', { ascending: false })
    .limit(Math.min(Math.max(Number(input.history_limit ?? 5), 1), 20))

  if (error) return { error: error.message }

  const runs = data ?? []
  const latest = runs[0] ?? null
  const thresholdMinutes = Number(input.freshness_threshold_minutes ?? 0) || undefined
  const transition = await staff.supabase.from('microsoft_sync_settings')
    .select('transition_status,updated_at').eq('id', true).maybeSingle()
  const health = withMicrosoftTransitionHealth(
    summarizeSyncHealth(latest, new Date().toISOString(), thresholdMinutes),
    transition.data?.transition_status, !transition.error && !!transition.data,
  )

  return {
    sync_health: health,
    collection_status: {
      state: health.transition_status,
      observed_at: new Date().toISOString(),
      changed_at: transition.error ? null : transition.data?.updated_at ?? null,
      ...(transition.error ? { error: 'Microsoft collection status could not be verified.' } : {}),
    },
    latest_run: latest,
    recent_runs: runs.map((r: Record<string, unknown>) => ({
      id: r.id, status: r.status, trigger_type: r.trigger_type,
      started_at: r.started_at, finished_at: r.finished_at, safe_error: r.safe_error,
    })),
    source_completeness: latest?.source_completeness ?? null,
    operating_rule: health.degraded
      ? `Report the exact sync state: ${health.state.toUpperCase()}. Prefer live Microsoft for Microsoft-backed work. Inspect source_completeness and apply summary separately; a partial apply does not by itself prove a source-fetch failure.`
      : 'Reconciliation is fresh. Still perform the live Microsoft read — a successful sync never replaces it.',
  }
}

const handleGetClientContext: ToolHandler = async (staff, input) => {
  const hasTable = await tableExists(staff.supabase, 'clients')
  if (!hasTable) return { error: 'Client intelligence tables not yet available.' }

  const clientId = input.client_id as string
  const { data: client, error: clientError } = await staff.supabase
    .from('clients')
    .select('id, name, active')
    .eq('id', clientId)
    .maybeSingle()

  if (clientError || !client) return { error: 'Client not found.' }
  if (!client.active) return { error: 'Client is not active.' }

  // Canonical exact-client knowledge is the #241/#294 client guide, keyed by exact
  // client_id with no sibling/group fallback. Previous code queried
  // marketing_library_sources (a COMPANY-WIDE library with no client_id and no
  // content_type column) and public.client_notes (which does not exist), so this tool
  // returned schema errors and silently empty context. Both are corrected here.
  const { data: guide, error: guideError } = await staff.supabase
    .from('client_guides')
    .select('id, client_id, guide_markdown, project_instructions, version, generated_at, source_pack_path, source_revision, source_observed_at, runtime_readiness, readiness_reason')
    .eq('client_id', clientId)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle()

  // Report coverage explicitly instead of presenting an unavailable source as empty (#325).
  const unavailable: string[] = []
  if (guideError) unavailable.push(`client_guides: ${guideError.message}`)

  // #341: durable updates recorded from this exact client's Project. Returned whether or not the
  // reviewed guide is ready, so a later chat sees them without relying on the old transcript.
  const recordedUpdates = await loadRecordedClientUpdates(staff, clientId)
  if (recordedUpdates.status === 'unavailable') unavailable.push(`client_context_updates: ${recordedUpdates.error}`)

  const ready = Boolean(
    guide &&
    guide.client_id === clientId &&
    guide.runtime_readiness === 'ready' &&
    typeof guide.guide_markdown === 'string' &&
    guide.guide_markdown.trim().length > 0
  )
  if (!ready) {
    return {
      error: 'CLIENT CONTEXT NOT READY',
      code: 'CLIENT_CONTEXT_NOT_READY',
      client: { id: client.id, name: client.name },
      task_type: input.task_type,
      scope_key: input.scope_key ?? null,
      runtime_readiness: 'not_ready',
      reason: guideError
        ? 'Exact-client intelligence readiness could not be verified.'
        : guide?.readiness_reason ?? 'No reviewed exact-client intelligence projection is ready.',
      instruction: 'Do not generate generic client creative or borrow a sibling, group, billing or national client. Surface this readiness gap.',
      recorded_client_updates: recordedUpdates.view,
      context_coverage: {
        client_guide: guideError ? 'unavailable' : 'not_ready',
        client_updates: recordedUpdates.status,
        unavailable_sources: unavailable,
      },
    }
  }

  const needsCaptionContacts = ['caption', 'script', 'general'].includes(String(input.task_type))
  let contactFooter: Record<string, unknown> | null = null
  if (needsCaptionContacts) {
    let contactsQuery = staff.supabase
      .from('client_contacts')
      .select('contact_type,display_label,person_name,person_role,value,approved_for_caption,visibility,provenance_summary,last_verified_at,freshness_state,lifecycle_state,platforms,content_modes,footer_order,blocks_caption')
      .eq('client_id', clientId)
    let policyQuery = staff.supabase
      .from('client_contact_footer_policies')
      .select('requirement,format_template,review_state,provenance_summary,last_verified_at')
      .eq('client_id', clientId)
      .eq('content_mode', 'caption')
      .is('platform', null)
    const scopeKey = typeof input.scope_key === 'string' ? input.scope_key : null
    contactsQuery = scopeKey ? contactsQuery.eq('scope_key', scopeKey) : contactsQuery.is('scope_key', null)
    policyQuery = scopeKey ? policyQuery.eq('scope_key', scopeKey) : policyQuery.is('scope_key', null)
    const [contactsResult, policyResult] = await Promise.all([contactsQuery, policyQuery.maybeSingle()])
    if (contactsResult.error || policyResult.error) {
      contactFooter = {
        status: 'unavailable',
        contacts: [],
        can_generate_footer: false,
        reason: 'Exact-client contact/footer policy could not be verified.',
      }
    } else {
      const eligible = (contactsResult.data ?? [])
        .filter((contact: Record<string, unknown>) =>
          contact.approved_for_caption === true &&
          contact.visibility === 'public_marketing' &&
          contact.freshness_state === 'current_verified' &&
          contact.lifecycle_state === 'active' &&
          (!Array.isArray(contact.content_modes) || contact.content_modes.length === 0 || contact.content_modes.includes('caption')))
        .sort((a: Record<string, unknown>, b: Record<string, unknown>) => Number(a.footer_order) - Number(b.footer_order))
      const held = (contactsResult.data ?? []).filter((contact: Record<string, unknown>) =>
        contact.lifecycle_state === 'active' &&
        (contact.blocks_caption === true || ['possible_change', 'stale_unverified'].includes(String(contact.freshness_state))))
      const policy = policyResult.data
      const contactSlotKey = (contact: Record<string, unknown>) => {
        const type = String(contact.contact_type)
        const person = String(contact.person_name || '').trim().toLowerCase()
        const label = String(contact.display_label || '').trim().toLowerCase()
        return `${type}::${person}::${label}`
      }
      const valuesBySlot = new Map<string, Set<string>>()
      for (const contact of eligible) {
        const slot = contactSlotKey(contact)
        const values = valuesBySlot.get(slot) ?? new Set<string>()
        values.add(String(contact.value))
        valuesBySlot.set(slot, values)
      }
      const ambiguous = [...valuesBySlot.values()].some(values => values.size > 1)
      const blocked = !policy || policy.review_state !== 'current_verified' || ambiguous || held.some((contact: Record<string, unknown>) => contact.blocks_caption === true) || (policy.requirement === 'mandatory' && eligible.length === 0)
      contactFooter = {
        status: blocked ? 'not_ready' : 'ready',
        requirement: policy?.requirement ?? 'unresolved',
        format_template: blocked ? null : policy?.format_template ?? null,
        contacts: blocked ? [] : eligible.map((contact: Record<string, unknown>) => ({
          contact_type: contact.contact_type,
          display_label: contact.display_label,
          person_name: contact.person_name,
          person_role: contact.person_role,
          value: contact.value,
          provenance: contact.provenance_summary,
          last_verified_at: contact.last_verified_at,
        })),
        can_generate_footer: !blocked && policy?.requirement !== 'omitted',
        reason: !policy
          ? 'No current exact-client footer policy is recorded for this exact scope.'
          : blocked
            ? 'Exact-client footer/contact evidence is unresolved. Continue unrelated creative work, but do not invent a footer.'
            : null,
        exact_scope_only: true,
      }
    }
  }

  // Record that this exact client's live runtime was actually used. The standalone
  // get-client-context function already does this; the MCP tool did not, so a Project
  // driven through the connector left last_context_retrieved_at null even on success and
  // there was no way to tell real runtime usage from a Project answering without it.
  // Best-effort: a telemetry write must never fail the client context response.
  try {
    await staff.supabase
      .from('client_project_mappings')
      .update({ last_context_retrieved_at: new Date().toISOString() })
      .eq('client_id', clientId)
  } catch { /* telemetry only */ }

  return {
    client: { id: client.id, name: client.name },
    task_type: input.task_type,
    scope_key: input.scope_key ?? null,
    runtime_readiness: 'ready',
    client_guide: guide
      ? {
          id: guide.id,
          version: guide.version,
          generated_at: guide.generated_at,
          source_pack_path: guide.source_pack_path,
          source_revision: guide.source_revision,
          source_observed_at: guide.source_observed_at,
          guide_markdown: guide.guide_markdown,
          project_instructions: guide.project_instructions,
        }
      : null,
    contact_footer: contactFooter,
    recorded_client_updates: recordedUpdates.view,
    context_coverage: {
      client_guide: guide ? 'available' : (guideError ? 'unavailable' : 'none_recorded'),
      client_updates: recordedUpdates.status,
      unavailable_sources: unavailable,
      note: guide
        ? 'Exact-client guide resolved by exact client_id. No sibling, group or national fallback was used.'
        : 'No canonical client guide is recorded for this exact client. Do not substitute another client, a group/national record, or stale Project memory.',
    },
    errors: unavailable,
  }
}

const handleListMonthlyStrategyClients: ToolHandler = async (staff, input) => {
  if (staff.contextKind !== 'company_admin' || !ADMIN_CONTEXT_ROLES.has(staff.connection.role)) return { error: 'COMPANY_ADMIN_REQUIRED' }
  const limit = Math.min(Math.max(Number(input.limit ?? 50), 1), 100)
  if (!Number.isSafeInteger(limit)) return { error: 'INVALID_LIMIT' }
  const after = typeof input.after_client_id === 'string' ? input.after_client_id : null
  if (after && !isUuid(after)) return { error: 'INVALID_CURSOR' }
  let query = staff.supabase.from('clients').select('id,name').eq('active', true).order('id', { ascending: true }).limit(limit + 1)
  if (after) query = query.gt('id', after)
  const { data, error } = await query
  if (error) return { error: 'STRATEGY_CLIENT_LIST_UNAVAILABLE' }
  const rows = data ?? []
  const page = rows.slice(0, limit)
  return {
    clients: page, has_more: rows.length > limit,
    next_after_client_id: rows.length > limit ? page[page.length - 1]?.id ?? null : null,
    returned: page.length, coverage: 'active_clients_page',
  }
}

const handleGetMonthlyStrategyBrief: ToolHandler = async (staff, input) => {
  if (staff.contextKind !== 'company_admin' || !ADMIN_CONTEXT_ROLES.has(staff.connection.role)) return { error: 'COMPANY_ADMIN_REQUIRED' }
  if (!isUuid(input.client_id)) return { error: 'EXACT_CLIENT_ID_REQUIRED' }
  try {
    const workspace = await loadMonthlyStrategyWorkspace(staff.supabase as unknown as StrategyAutopilotClient, String(input.client_id), String(input.strategy_month), cgDate(new Date()))
    return shapeMonthlyStrategyBrief(workspace)
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'STRATEGY_BRIEF_UNAVAILABLE' }
  }
}

const handleSubmitMonthlyStrategyDraft: ToolHandler = async (staff, input) => {
  if (staff.contextKind !== 'company_admin' || !ADMIN_CONTEXT_ROLES.has(staff.connection.role)) return { error: 'COMPANY_ADMIN_REQUIRED' }
  if (!isUuid(input.client_id) || typeof input.evidence_fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(input.evidence_fingerprint)) {
    return { error: 'INVALID_EXACT_STRATEGY_INPUT' }
  }
  if (input.expected_version !== null && (!Number.isSafeInteger(input.expected_version) || Number(input.expected_version) < 1)) return { error: 'INVALID_EXPECTED_VERSION' }
  try {
    return await submitMonthlyStrategyProposal(staff.supabase as unknown as StrategyAutopilotClient, {
      clientId: String(input.client_id), strategyMonth: String(input.strategy_month), today: cgDate(new Date()),
      evidenceFingerprint: input.evidence_fingerprint, expectedVersion: input.expected_version as number | null,
      proposal: input.proposal, actorProfileId: staff.connection.profileId,
      idempotencyKey: String(input.idempotency_key),
    })
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'STRATEGY_DRAFT_UNAVAILABLE' }
  }
}

const handleAmendMonthlyStrategyDraft: ToolHandler = async (staff, input) => {
  if (staff.contextKind !== 'company_admin' || !ADMIN_CONTEXT_ROLES.has(staff.connection.role)) return { error: 'COMPANY_ADMIN_REQUIRED' }
  if (!isUuid(input.client_id) || typeof input.evidence_fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(input.evidence_fingerprint)) return { error: 'INVALID_EXACT_STRATEGY_INPUT' }
  if (!Number.isSafeInteger(input.expected_version) || Number(input.expected_version) < 1) return { error: 'INVALID_EXPECTED_VERSION' }
  try {
    return await amendMonthlyStrategyFields(staff.supabase as unknown as StrategyAutopilotClient, {
      clientId: String(input.client_id), strategyMonth: String(input.strategy_month), today: cgDate(new Date()),
      evidenceFingerprint: input.evidence_fingerprint, expectedVersion: Number(input.expected_version),
      sourceIds: input.source_ids, changes: input.changes, actorProfileId: staff.connection.profileId,
      idempotencyKey: String(input.idempotency_key),
    })
  } catch {
    return { error: 'STRATEGY_AMENDMENT_UNAVAILABLE', instruction: 'Read the fresh brief and preserve the current draft; never bypass the failed source or write.' }
  }
}

const handleListMyLeads: ToolHandler = async (staff, input) => {
  const hasTable = await tableExists(staff.supabase, 'business_development_leads')
  if (!hasTable) return { error: 'Lead workspace not yet available. Complete #305 setup first.' }

  const query = staff.supabase
    .from('business_development_leads')
    .select('id, company_name, website_url, industry, location, stage, qualification, qualification_summary, last_action, next_action, follow_up_at, created_at, updated_at')
    .eq('owner_profile_id', staff.profileId)
    .is('archived_at', null)
    .order('updated_at', { ascending: false })
    .limit(50)

  if (input.stage) query.eq('stage', input.stage)

  const { data, error } = await query
  return { leads: data ?? [], error: error?.message ?? null }
}

const handleGetLead: ToolHandler = async (staff, input) => {
  const hasTable = await tableExists(staff.supabase, 'business_development_leads')
  if (!hasTable) return { error: 'Lead workspace not yet available.' }

  const leadId = input.lead_id as string
  const { data: lead, error } = await staff.supabase
    .from('business_development_leads')
    .select('id, owner_profile_id, company_name, website_url, industry, location, contact_name, contact_title, contact_email, contact_phone, stage, qualification, qualification_summary, last_action, last_action_at, next_action, follow_up_at, source_kind, source_url, confidence, do_not_contact, created_at, updated_at')
    .eq('id', leadId)
    .maybeSingle()

  if (error) return { error: error.message }
  if (!lead) return { error: 'Lead not found.' }
  if (lead.owner_profile_id !== staff.profileId && !ADMIN_CONTEXT_ROLES.has(staff.role)) {
    return { error: 'You can only read your own leads.' }
  }

  const [researchResult, eventsResult] = await Promise.all([
    staff.supabase
      .from('business_development_lead_research')
      .select('id, entry_type, summary, source_url, source_title, observed_at, confidence, created_at')
      .eq('lead_id', leadId)
      .order('created_at', { ascending: false })
      .limit(20),
    staff.supabase
      .from('business_development_lead_events')
      .select('id, event_type, state_snapshot, created_at')
      .eq('lead_id', leadId)
      .order('created_at', { ascending: false })
      .limit(10),
  ])

  return {
    lead,
    research: researchResult.data ?? [],
    events: eventsResult.data ?? [],
  }
}

const handleCreateTask: ToolHandler = async (staff, input) => {
  return commitOperationalWrite(staff, 'create_task', input, {
    title: input.title, assignee_name: input.assignee_name ?? staff.fullName,
    due_date: input.due_date ?? null, client_id: input.client_id ?? null,
    client_name: input.client_name ?? null, notes: input.notes ?? null,
  }, await computeInputHash(input))
}

const handleUpdateTask: ToolHandler = async (staff, input) => {
  const action = input.action as string
  const taskId = input.task_id as string

  if (!['due', 'complete', 'reopen', 'start', 'block', 'comment', 'assign', 'reassign'].includes(action)) {
    return { error: 'Unsupported task action.' }
  }
  if (['assign', 'reassign'].includes(action) && (typeof input.assignee_name !== 'string' || !input.assignee_name.trim())) {
    return { error: 'Assignment requires one exact active staff name. This action does not silently unassign work.' }
  }
  const visibleTask = await handleGetTask(staff, { task_id: taskId })
  if (!visibleTask || typeof visibleTask !== 'object' || 'error' in visibleTask) return { error: 'This exact task is not available to the acting staff context. No task was changed.' }
  // Never mutate a stale Microsoft mirror or revive archived/source-removed history.
  const { data: existing, error: readError } = await staff.supabase.from('planner_tasks')
    .select('id, archived_at, superseded_by_task_id, microsoft_source_removed_at, microsoft_task_id')
    .eq('id', taskId).maybeSingle()
  if (readError || !existing) return { error: 'Task identity could not be verified. No task was changed.' }
  if (existing.archived_at || existing.superseded_by_task_id || existing.microsoft_source_removed_at) {
    return { error: 'Archived, superseded or source-removed work cannot be changed through this action.' }
  }
  if (existing.microsoft_task_id) {
    return { error: 'MICROSOFT_WRITE_REQUIRED: this is a linked Planner task. During coexistence update that exact Microsoft item and reconcile; do not change only the Dynamics mirror.' }
  }
  return commitOperationalWrite(staff, 'update_task', input, {
    task_id: taskId, action, assignee_name: input.assignee_name ?? null,
    due_date: input.due_date ?? null, note: input.note ?? null,
  }, await computeInputHash(input))
}

const handleUpdateLead: ToolHandler = async (staff, input) => {
  const hasTable = await tableExists(staff.supabase, 'business_development_leads')
  if (!hasTable) return { error: 'Lead workspace not yet available.' }

  const leadId = input.lead_id as string
  const { data: existing } = await staff.supabase
    .from('business_development_leads')
    .select('owner_profile_id')
    .eq('id', leadId)
    .maybeSingle()

  if (!existing) return { error: 'Lead not found.' }
  if (existing.owner_profile_id !== staff.profileId && staff.role === 'staff') {
    return { error: 'You can only update your own leads.' }
  }

  const updateFields: Record<string, unknown> = {}
  for (const key of ['stage', 'qualification', 'qualification_summary', 'last_action', 'next_action', 'follow_up_at', 'source_url', 'do_not_contact', 'archived_at']) {
    if (input[key] !== undefined) updateFields[key] = input[key]
  }

  // Through the service-role RPC: the lead audit trigger needs the acting staff member and the
  // service-role connection has no auth.uid(). The RPC re-checks the app's owner/manager rule.
  const { data, error } = await staff.supabase.rpc('update_business_development_lead_as_actor', {
    p_actor_profile_id: staff.profileId,
    p_lead_id: leadId,
    p_changes: updateFields,
  })

  if (error) return { error: error.message }
  return { lead: data, message: 'Lead updated.' }
}

const handleAddLeadResearch: ToolHandler = async (staff, input) => {
  const hasTable = await tableExists(staff.supabase, 'business_development_lead_research')
  if (!hasTable) return { error: 'Lead research workspace not yet available.' }

  const leadId = input.lead_id as string
  const { data: existing } = await staff.supabase
    .from('business_development_leads')
    .select('owner_profile_id, archived_at')
    .eq('id', leadId)
    .maybeSingle()

  if (!existing) return { error: 'Lead not found.' }
  if (existing.archived_at) return { error: 'Cannot add research to an archived lead.' }
  if (existing.owner_profile_id !== staff.profileId && staff.role === 'staff') {
    return { error: 'You can only add research to your own leads.' }
  }

  const { data, error } = await staff.supabase
    .from('business_development_lead_research')
    .insert({
      lead_id: leadId,
      created_by: staff.profileId,
      entry_type: 'observation',
      summary: input.summary,
      source_url: input.source_url ?? null,
      confidence: 'needs_review',
    })
    .select()
    .single()

  if (error) return { error: error.message }
  return { research: data, message: 'Research appended.' }
}

const handleGetMyProfile: ToolHandler = async (staff) => {
  const hasTable = await tableExists(staff.supabase, 'staff_assistant_profiles')
  if (!hasTable) {
    // The canonical policy must still reach the Project even before the staff workspace
    // exists, otherwise a fresh chat falls back to stale Project Instructions (#325).
    return {
      staff_assistant_policy: buildStaffAssistantPolicy(staff.contextKind),
      policy_meta: {
        policy_version: STAFF_ASSISTANT_POLICY_VERSION,
        effective_at: STAFF_ASSISTANT_POLICY_EFFECTIVE_AT,
        context_kind: staff.contextKind,
        retrieved_at: new Date().toISOString(),
      },
      identity: { profile_id: staff.profileId, full_name: staff.fullName, role: staff.role, is_active: staff.isActive, context_kind: staff.contextKind },
      assistant_profile: null,
      error: 'Staff assistant workspace not yet available. Complete #305 setup first.',
    }
  }

  const { data, error } = await staff.supabase
    .from('staff_assistant_profiles')
    .select('profile_id, responsibilities, recurring_duties, working_preferences, output_preferences, lead_research_criteria, repeated_corrections, common_task_types, approved_access_scope, chatgpt_project_name, chatgpt_project_url, instructions_version, instructions_refreshed_at, instructions_applied_at, profile_verified_at, created_at, updated_at')
    .eq('profile_id', staff.profileId)
    .maybeSingle()

  if (error) return { error: error.message }
  if (!data) return { profile: null, message: 'No assistant profile yet. Use update_my_preferences to create one.' }
  return { profile: data }
}

const handleUpdateMyPreferences: ToolHandler = async (staff, input) => {
  const hasTable = await tableExists(staff.supabase, 'staff_assistant_profiles')
  if (!hasTable) return { error: 'Staff assistant workspace not yet available. Complete #305 setup first.' }

  const { data: existing, error: readError } = await staff.supabase
    .from('staff_assistant_profiles')
    .select('responsibilities, recurring_duties, working_preferences, output_preferences, lead_research_criteria, repeated_corrections, common_task_types, chatgpt_project_name, chatgpt_project_url')
    .eq('profile_id', staff.profileId)
    .maybeSingle()

  if (readError) return { error: readError.message }

  const merged = {
    responsibilities: input.responsibilities ?? existing?.responsibilities ?? [],
    recurring_duties: input.recurring_duties ?? existing?.recurring_duties ?? [],
    working_preferences: input.working_preferences ?? existing?.working_preferences ?? [],
    output_preferences: input.output_preferences ?? existing?.output_preferences ?? [],
    lead_research_criteria: input.lead_research_criteria ?? existing?.lead_research_criteria ?? [],
    repeated_corrections: input.repeated_corrections ?? existing?.repeated_corrections ?? [],
    common_task_types: input.common_task_types ?? existing?.common_task_types ?? [],
  }

  const { data, error } = await staff.supabase.rpc('save_my_staff_assistant_profile', {
    p_responsibilities: merged.responsibilities,
    p_recurring_duties: merged.recurring_duties,
    p_working_preferences: merged.working_preferences,
    p_output_preferences: merged.output_preferences,
    p_lead_research_criteria: merged.lead_research_criteria,
    p_repeated_corrections: merged.repeated_corrections,
    p_common_task_types: merged.common_task_types,
    p_chatgpt_project_name: existing?.chatgpt_project_name ?? null,
    p_chatgpt_project_url: existing?.chatgpt_project_url ?? null,
    p_project_instructions: '',  // will be regenerated by the RPC
    p_confirm_instructions_applied: false,
    // The service-role connection has no auth.uid(); the RPC trusts this only for the service role.
    p_actor_profile_id: staff.profileId,
  })

  if (error) return { error: error.message }
  return { profile: data, message: 'Preferences updated.' }
}

const handleGetMyAssistantBootstrap: ToolHandler = async (staff) => {
  const connectorAccess = buildConnectorAccessPolicy(staff.connection.role, staff.contextKind, CG_DYNAMICS_MCP_TOOLS)
  const staffAssistantPolicy = buildStaffAssistantPolicy(staff.contextKind)
  const cgHoursLoggingPolicy = buildCgHoursLoggingPolicy(staff.contextKind)
  const dailyUpdateContract = buildDailyUpdateContract(staff.fullName)
  const policyMeta = {
    policy_version: STAFF_ASSISTANT_POLICY_VERSION,
    presentation_version: ASSISTANT_PRESENTATION_VERSION,
    effective_at: STAFF_ASSISTANT_POLICY_EFFECTIVE_AT,
    context_kind: staff.contextKind,
    retrieved_at: new Date().toISOString(),
  }
  const identity = { profile_id: staff.profileId, full_name: staff.fullName, role: staff.role, is_active: staff.isActive, context_kind: staff.contextKind }

  const hasTable = await tableExists(staff.supabase, 'staff_assistant_profiles')
  if (!hasTable) return {
    connector_access: connectorAccess,
    staff_assistant_policy: staffAssistantPolicy,
    cg_hours_logging_policy: cgHoursLoggingPolicy,
    daily_update_contract: dailyUpdateContract,
    policy_meta: policyMeta,
    identity,
    assistant_profile: null,
    error: 'Staff assistant workspace not yet available. Complete #305 setup first.',
  }

  const { data: profile, error: profileError } = await staff.supabase
    .from('staff_assistant_profiles')
    .select('profile_id, responsibilities, recurring_duties, working_preferences, output_preferences, lead_research_criteria, repeated_corrections, common_task_types, approved_access_scope, project_instructions, instructions_version, instructions_refreshed_at, instructions_applied_at, profile_verified_at, preferred_company_from, professional_display_name, role_title, approved_work_phone, signature_text, signature_asset_reference, email_setup_status, mail_scope, approved_collateral_set')
    .eq('profile_id', staff.profileId)
    .maybeSingle()

  if (profileError) return {
    connector_access: connectorAccess,
    staff_assistant_policy: staffAssistantPolicy,
    cg_hours_logging_policy: cgHoursLoggingPolicy,
    daily_update_contract: dailyUpdateContract,
    policy_meta: policyMeta,
    identity,
    assistant_profile: null,
    error: `Staff profile unavailable: ${profileError.message}`,
  }

  const scopes = profile?.approved_access_scope ?? []
  const capabilities = filterCapabilitiesByScope(scopes)

  const mcpTools = CG_DYNAMICS_MCP_TOOLS.map(t => ({
    name: t.name,
    title: t.title,
    description: t.description,
    dependency: t.dependency,
    readOnly: t.annotations.readOnlyHint,
  }))

  // Mail scope and sender readiness for bootstrap
  const mailScope = profile?.mail_scope ?? 'owned_threads_only'
  const senderReady = !!(profile?.preferred_company_from && profile?.signature_text)

  return {
    // #325: the canonical shared runtime policy. This OVERRIDES any stale hand-maintained
    // ChatGPT Project Instruction wording (e.g. "Dynamics is fallback-only").
    connector_access: connectorAccess,
    staff_assistant_policy: staffAssistantPolicy,
    cg_hours_logging_policy: cgHoursLoggingPolicy,
    policy_meta: policyMeta,
    identity,
    assistant_profile: profile ? {
      responsibilities: profile.responsibilities,
      recurring_duties: profile.recurring_duties,
      working_preferences: profile.working_preferences,
      output_preferences: profile.output_preferences,
      lead_research_criteria: profile.lead_research_criteria,
      repeated_corrections: profile.repeated_corrections,
      common_task_types: profile.common_task_types,
      approved_access_scope: profile.approved_access_scope,
      instructions_version: profile.instructions_version,
      instructions_refreshed_at: profile.instructions_refreshed_at,
    } : null,
    mail_readiness: profile ? {
      mail_scope: mailScope,
      email_setup_status: profile.email_setup_status,
      preferred_company_from: profile.preferred_company_from,
      professional_display_name: profile.professional_display_name,
      role_title: profile.role_title,
      approved_work_phone: profile.approved_work_phone,
      signature_configured: !!profile.signature_text,
      signature_asset_reference: profile.signature_asset_reference,
      approved_collateral_set: profile.approved_collateral_set ?? [],
      sender_ready: senderReady,
      instructions: senderReady
        ? [
            'Your email sender identity and professional signature are configured.',
            'You may compose drafts using compose_mail_draft.',
            'STAFF EMAIL IS DRAFT-ONLY: never send directly.',
            'After creating a draft, review content, verify correct CG From identity, verify correct professional signature, then send manually.',
            mailScope === 'company_mail_manager'
              ? 'Your scope: company_mail_manager — you may triage and draft replies for the full authorised CG inbox.'
              : 'Your scope: owned_threads_only — email only for leads/tasks you own or materially participate in.',
          ]
        : [
            'EMAIL SETUP REQUIRED WITH CA.',
            'Your approved CG company From identity or professional signature is not yet configured.',
            'Contact CA to set up your email sender identity and professional signature before drafting emails.',
            'Drafts created without proper sender identity will be flagged for manual review.',
          ],
    } : null,
    capability_manifest: capabilities.map(cap => ({
      key: cap.key,
      label: cap.label,
      description: cap.description,
      usefulFor: cap.usefulFor,
      exampleActions: cap.exampleActions,
      operatingStandards: cap.operatingStandards,
      expectedConnectedInCompanyWorkspace: cap.expectedConnectedInCompanyWorkspace,
      sessionMissingGuidance: cap.sessionMissingGuidance,
    })),
    daily_update_contract: dailyUpdateContract,
    mcp_tools: mcpTools,
    operating_rules: [
      CONNECTOR_FIRST_INSTRUCTIONS.trim(),
      'CG Dynamics is the durable source of truth. Retrieve current personal operating context before operational work.',
      'All CG company capabilities in this manifest are company-standard and expected to be connected. Before claiming a capability is unavailable, inspect the tools/plugins actually available in the current ChatGPT session and try the relevant connected tool.',
      'For CG Dynamics, use connector_access to distinguish current OAuth authority, stale installed tool metadata and a genuinely missing action. Never request a Chrome website login as a substitute. For a different missing company-standard plugin, check its existing connection and the correct CG workspace account.',
      'Distinguish company-standard (always true for CG) from available-in-this-session (runtime result). The absence of a tool in one session does not change the company-standard fact.',
      'When a request can be materially reduced by a connected tool, proactively offer or perform the work within permission rules.',
      'Use exact client IDs and canonical CG standards for file/task/client actions.',
      'Never invent ownership, deadlines, status, or a second task list.',
      'Never merge CG Calendar and Client Schedule.',
      'Never retrieve another staff member\'s private assistant profile.',
      'All writes through this MCP are audited and idempotent.',
      'Gmail remains the actual draft/thread system. Dynamics stores only staff mail config, collateral references, lead linkage, follow-up state, provenance and audit metadata — never draft content.',
      'STAFF EMAIL IS DRAFT-ONLY: never send email directly, even if the connected Gmail/mail plugin technically supports sending.',
      'After the Gmail plugin creates a draft, explicitly instruct staff to: review content, verify correct CG From identity, verify correct professional signature, then send manually.',
      'Normal staff = owned_threads_only: email only for leads/tasks you own or materially participate in. Not general inbox managers.',
      'Amonique = company_mail_manager: full authorised CG inbox triage, read, reply-draft preparation, but still requires human review + correct From + correct signature + manual send.',
      'Attach governed collateral by Drive asset key — never freeze binary IDs into Project Instructions and never use stale/superseded collateral.',
      'DAILY UPDATE CONTRACT: morning = greeting → summary → Today timeline → Work Queue → optional blocker → action prompt. Evening = closing → Done Today → Still Open → Tomorrow → Prep.',
      'PERSONALITY: derived from staff profile (working_preferences, output_preferences, repeated_corrections). Never hardcode tone across staff. Personality belongs in greeting/closing; work body stays operational.',
      'NATURAL TASK REPLIES: during coexistence, "done", "50%", "waiting on client", "move to Friday", "add note" and "follow up Monday" update the exact live Teams/Planner task first. The existing worker refreshes Dynamics. Staff verify get_microsoft_sync_status and the exact linked task; run_microsoft_sync is company_admin-only, so never switch identity to invoke it. If reconciliation is delayed, report DYNAMICS SYNC PENDING; never duplicate the Microsoft-backed task or repeat a successful Microsoft write.',
      'CONTENT-RUN CLOSEOUT: When a staff member had client shoots/content runs that day, use get_content_run_plan to retrieve the canonical shot list, then collect per-client field updates, reconcile planned vs captured items, record missed/cancelled items with reasons, capture field notes, flag reshoots, verify OneDrive upload status and write approved updates to Dynamics via close_content_run. Never ask staff to recreate a plan already in Dynamics. Never mark closeout complete if upload is missing/partial/unverified.',
      'GUIDELINE PREPARATION: When staff needs a content guideline, use ensure_content_guideline with the exact client and content month if no run is known. It reuses saved planning or prepares one undated run/draft; a shoot booking, package slot and production folder are not prerequisites for writing or sharing scripts. Never create a fake booking or tell staff to create a blank run manually. A saved calendar content-run event can instead be supplied by exact calendar_event_id. Ask only for a genuinely missing client/month or which of multiple real shoots is intended. Verify saved wording; when staff requests the client link, publish the saved guideline for review and verify client_share_url. Calendar changes still use the existing exact-staff/company-admin operational action and real requested date/time; never claim an undated plan booked a shoot.',
      'ONEDRIVE UPLOAD GATE: For every content run, use verify_content_run_upload to inspect the exact mapped client/content-run folder. If footage is missing/partial/unverified, keep the item unresolved and give the staff member the exact next action. After staff approval, use update_closeout_upload_status; it performs a fresh authorised inspection and persists only that evidence. Staff self-report alone always remains unverified.',
    ],
    message: profile
      ? `Bootstrap ready for ${staff.fullName}. This payload contains your durable profile, mail readiness, capability manifest, MCP tools and operating rules. Use it to initialise a fresh Project.`
      : `No assistant profile found for ${staff.fullName}. Use update_my_preferences to create one, then call bootstrap again.`,
  }
}

const handleGetMyRecurringTasks: ToolHandler = async (staff) => {
  const { data, error } = await staff.supabase
    .from('planner_tasks')
    .select('id, title, assigned_to_name, due_date, status, notes, client_name, client_id, recurrence_rule, recurrence_until, created_at, updated_at')
    .eq('assigned_to_name', staff.fullName)
    .not('recurrence_rule', 'is', null)
    .is('archived_at', null)
    .order('created_at', { ascending: false })
    .limit(50)

  return { templates: data ?? [], error: error?.message ?? null }
}

const handleCreateRecurringTask: ToolHandler = async (staff, input) => {
  if (typeof input.recurrence_rule !== 'string' || !parseRecurrenceRule(input.recurrence_rule)) return { error: 'Unsupported recurrence rule. Use the existing DAILY/WEEKLY/MONTHLY subset; no template was created.' }
  return commitOperationalWrite(staff, 'create_recurring_task', input, {
    title: input.title, recurrence_rule: input.recurrence_rule, recurrence_until: input.recurrence_until ?? null,
    assignee_name: input.assignee_name ?? staff.fullName, client_id: input.client_id ?? null,
    client_name: input.client_name ?? null, notes: input.notes ?? null,
  }, await computeInputHash(input))
}

// ── Mail Draft Handler (HARD DRAFT-ONLY GATE) ───────────────────────────────
//
// compose_mail_draft does NOT create a Dynamics mail_drafts table.
// Gmail remains the actual draft/thread system. Dynamics stores only:
//   - staff mail configuration (preferred_from, signature, setup_status, scope)
//   - governed collateral references (asset keys, not frozen IDs)
//   - lead/thread linkage, follow-up state, provenance, audit metadata
//
// This handler returns a complete governed Gmail draft payload that ChatGPT
// passes to the connected Gmail plugin to create the real draft. Staff must
// then manually review, verify From/identity/signature, and send.

const GOVERNED_COLLATERAL: Record<string, { label: string; drive_asset_key: string; description: string }> = {
  cg_business_profile: {
    label: 'CG Business Profile (compressed)',
    drive_asset_key: 'collateral/cg-business-profile-latest.pdf',
    description: 'Current approved CG business profile PDF. Attach to new prospective-client lead emails and outreach by default.',
  },
  cg_wedding_packages: {
    label: 'CG Wedding Packages',
    drive_asset_key: 'collateral/cg-wedding-packages-latest.pdf',
    description: 'Current approved CG wedding packages PDF. Attach to wedding-related enquiries and responses by default.',
  },
}

const handleComposeMailDraft: ToolHandler = async (staff, input) => {
  const hasTable = await tableExists(staff.supabase, 'staff_assistant_profiles')
  if (!hasTable) return { error: 'Staff assistant workspace not yet available. Complete #305 setup first.' }

  const { data: profile, error: profileError } = await staff.supabase
    .from('staff_assistant_profiles')
    .select('profile_id, preferred_company_from, professional_display_name, role_title, approved_work_phone, signature_text, signature_asset_reference, email_setup_status, mail_scope, approved_collateral_set')
    .eq('profile_id', staff.profileId)
    .maybeSingle()

  if (profileError) return { error: profileError.message }

  if (!profile) return { error: 'No assistant profile found. Create your profile first with update_my_preferences.' }

  if (profile.email_setup_status !== 'ready') {
    return {
      error: 'EMAIL SETUP REQUIRED WITH CA',
      detail: 'Your email sender identity and professional signature are not yet configured. Contact CA to set up your approved CG company From identity and professional signature before drafting emails.',
      email_setup_status: profile.email_setup_status,
      mail_scope: profile.mail_scope,
    }
  }

  if (!profile.preferred_company_from || !profile.signature_text) {
    return {
      error: 'EMAIL SETUP REQUIRED WITH CA',
      detail: 'Your approved CG company From identity or professional signature is missing. Contact CA to configure these before drafting emails.',
      email_setup_status: profile.email_setup_status,
      missing_fields: [
        ...(!profile.preferred_company_from ? ['preferred_company_from'] : []),
        ...(!profile.signature_text ? ['signature_text'] : []),
      ],
    }
  }

  // Scope check: normal staff = owned_threads_only
  if (profile.mail_scope === 'owned_threads_only' && input.lead_id) {
    const { data: lead } = await staff.supabase
      .from('business_development_leads')
      .select('owner_profile_id, company_name, contact_name')
      .eq('id', input.lead_id)
      .maybeSingle()

    if (lead && lead.owner_profile_id !== staff.profileId) {
      return { error: 'You can only compose drafts for leads you own or are materially involved in. This lead is owned by another staff member.' }
    }
  }

  // Build governed collateral list with resolved asset references
  const collateralRefs: Array<{ key: string; label: string; drive_asset_key: string }> = []
  if (input.collateral !== undefined && (!Array.isArray(input.collateral) || input.collateral.some(ref => typeof ref !== 'string'))) {
    return { error: 'collateral must be an array of strings.' }
  }
  if (Array.isArray(input.collateral) && input.collateral.length) {
    for (const ref of input.collateral) {
      const governed = GOVERNED_COLLATERAL[ref]
      if (governed) {
        collateralRefs.push({ key: ref, label: governed.label, drive_asset_key: governed.drive_asset_key })
      } else {
        collateralRefs.push({ key: ref, label: ref, drive_asset_key: ref })
      }
    }
  }
  if (input.include_business_profile && !collateralRefs.find(c => c.key === 'cg_business_profile')) {
    collateralRefs.push({ key: 'cg_business_profile', ...GOVERNED_COLLATERAL.cg_business_profile })
  }
  if (input.include_wedding_packages && !collateralRefs.find(c => c.key === 'cg_wedding_packages')) {
    collateralRefs.push({ key: 'cg_wedding_packages', ...GOVERNED_COLLATERAL.cg_wedding_packages })
  }

  // Compose the draft body with approved signature appended
  const signatureBlock = profile.signature_text
    ? `\n\n--\n${profile.signature_text}`
    : ''

  const bodyWithSignature = input.body + signatureBlock

  // Return governed Gmail draft payload — ChatGPT uses the connected Gmail
  // plugin to create the real draft. No Dynamics table write for draft content.
  return {
    gmail_draft_payload: {
      to: input.to_address,
      subject: input.subject,
      body: bodyWithSignature,
      ...(input.draft_id ? { draft_id: input.draft_id } : {}),
    },
    sender: {
      from: profile.preferred_company_from,
      display_name: profile.professional_display_name,
      role_title: profile.role_title,
      work_phone: profile.approved_work_phone,
      signature_asset_ref: profile.signature_asset_reference,
    },
    collateral_to_attach: collateralRefs.map(c => ({
      label: c.label,
      drive_asset_key: c.drive_asset_key,
      instruction: `Retrieve the current approved ${c.label} from Google Drive by governed asset key: ${c.drive_asset_key}. Attach to the Gmail draft. Never use a stale or superseded version.`,
    })),
    lead_linkage: input.lead_id ? {
      lead_id: input.lead_id,
      activity_type: 'outbound_draft',
      summary: `Draft prepared: ${input.subject}`,
      thread_reference: input.draft_id ?? null,
    } : null,
    manual_send_instructions: [
      'HARD RULE: DO NOT SEND THIS EMAIL AUTOMATICALLY.',
      '1. Use the Gmail plugin to create the draft with the payload above.',
      '2. Retrieve and attach the governed collateral from Google Drive by asset key.',
      '3. Review the draft content for accuracy and professionalism.',
      '4. In your Gmail client, verify the correct CG From identity is selected (not the raw Gmail address).',
      '5. Verify the correct professional signature/banner is visible.',
      '6. Send the email manually from Gmail.',
      'Gmail plugin send-email actions must NOT be used for CG outreach. This policy overrides connector capability.',
    ],
    provenance: {
      prepared_by_profile_id: staff.profileId,
      prepared_at: new Date().toISOString(),
      idempotency_key: input.idempotency_key,
      mail_scope: profile.mail_scope,
    },
  }
}

// ── Lead Email Activity Write-Back ──────────────────────────────────────────

const handleLogLeadEmailActivity: ToolHandler = async (staff, input) => {
  const hasTable = await tableExists(staff.supabase, 'business_development_leads')
  if (!hasTable) return { error: 'Lead management not yet available. Complete #305 setup first.' }

  const { data: lead, error: leadError } = await staff.supabase
    .from('business_development_leads')
    .select('id, owner_profile_id, last_action, last_action_at, next_action, follow_up_at')
    .eq('id', input.lead_id)
    .maybeSingle()

  if (leadError) return { error: leadError.message }
  if (!lead) return { error: 'Lead not found.' }

  // Scope check: normal staff = owned_threads_only
  if (lead.owner_profile_id !== staff.profileId) {
    return { error: 'You can only log email activity for leads you own.' }
  }

  const now = new Date().toISOString()
  const activitySummary = `[${input.activity_type}] ${input.summary}`

  // Build update payload
  const updatePayload: Record<string, unknown> = {
    last_action: activitySummary,
    last_action_at: now,
  }

  if (input.next_action) {
    updatePayload.next_action = input.next_action
  }
  if (input.follow_up_at) {
    updatePayload.follow_up_at = input.follow_up_at
  }

  // Owner-only, through the same service-role RPC as update_lead (see handleUpdateLead).
  const { data: updatedLead, error: updateError } = await staff.supabase.rpc('update_business_development_lead_as_actor', {
    p_actor_profile_id: staff.profileId,
    p_lead_id: input.lead_id,
    p_changes: updatePayload,
    p_owner_only: true,
  })

  if (updateError) return { error: updateError.message }
  const updated = updatedLead
    ? {
        id: updatedLead.id,
        last_action: updatedLead.last_action,
        last_action_at: updatedLead.last_action_at,
        next_action: updatedLead.next_action,
        follow_up_at: updatedLead.follow_up_at,
      }
    : null

  // Append to lead research as a record of the email activity
  const { error: researchError } = await staff.supabase
    .from('business_development_lead_research')
    .insert({
      lead_id: input.lead_id,
      created_by: staff.profileId,
      entry_type: 'outreach_result',
      summary: activitySummary,
      source_url: input.thread_reference ?? null,
      source_title: `Email ${input.activity_type}`,
      observed_at: now,
      confidence: 'supported',
    })

  if (researchError) {
    // Non-fatal: activity logged to lead fields even if research append fails
    console.error('Failed to append lead research:', researchError.message)
  }

  return {
    lead_activity: updated,
    message: `Email activity (${input.activity_type}) logged to lead. ${input.next_action ? 'Next action updated.' : ''} ${input.follow_up_at ? 'Follow-up scheduled.' : ''}`,
  }
}

async function handleGetContentRunPlan(staff: AuthenticatedStaff, input: Record<string, unknown>) {
  const runId = input.content_run_id as string
  const { data: run, error: runError } = await staff.supabase
    .from('content_runs')
    .select('id, client_id, client_name, name, run_date, start_time, location, status')
    .eq('id', runId)
    .maybeSingle()

  if (runError) return { error: runError.message }
  if (!run) return { error: 'Content Run not found.' }
  if (!run.client_id) return { error: 'Content Run has no exact client assigned.' }
  // A client Project may only read its own runs, even under the shared admin connection.
  const runScope = assertRecordClientMatchesContext(staff.contextKind, staff.effectiveClientId, run.client_id as string, 'content run')
  if (!runScope.allowed) return { error: runScope.error }

  const { data: guideline, error: guidelineError } = await staff.supabase
    .from('content_guidelines')
    .select('id, content_run_id, client_id, title, month, status')
    .eq('content_run_id', runId)
    .eq('client_id', run.client_id)
    .maybeSingle()

  if (guidelineError) return { error: guidelineError.message }

  const { data: runItems, error: runItemsError } = await staff.supabase
    .from('content_run_items')
    .select('id, run_id, guide_idea_id, sort_order, title, shot_notes, requirements, completed')
    .eq('run_id', runId)
    .order('sort_order', { ascending: true })

  if (runItemsError) return { error: runItemsError.message }

  let guidelineVideos: Array<Record<string, unknown>> = []
  if (guideline) {
    const { data, error } = await staff.supabase
      .from('content_guide_ideas')
      .select('id, content_guideline_id, client_id, title, objective, platform, format, hook, script, shot_breakdown, requirements, inspiration_url, inspiration_note, position, status')
      .eq('content_guideline_id', guideline.id)
      .eq('client_id', run.client_id)
      .neq('status', 'archived')
      .order('position', { ascending: true })

    if (error) return { error: error.message }
    guidelineVideos = data ?? []
  }

  const videosById = new Map(guidelineVideos.map(video => [video.id, video]))
  const linkedVideoIds = new Set<string>()
  const plannedItems = (runItems ?? []).map(item => {
    const video = item.guide_idea_id ? videosById.get(item.guide_idea_id) : undefined
    if (video && typeof video.id === 'string') linkedVideoIds.add(video.id)
    return {
      source: video ? 'content_guideline_video' : 'content_run_item',
      run_item_id: item.id,
      guideline_item_id: video?.id ?? null,
      position: item.sort_order,
      name: item.title ?? video?.title ?? null,
      platform: video?.platform ?? null,
      format: video?.format ?? null,
      objective: video?.objective ?? null,
      hook: video?.hook ?? null,
      script: video?.script ?? null,
      inspiration_url: video?.inspiration_url ?? null,
      inspiration_note: video?.inspiration_note ?? null,
      shot_breakdown: video?.shot_breakdown ?? null,
      shot_notes: item.shot_notes,
      requirements: item.requirements ?? video?.requirements ?? null,
      completed: item.completed,
    }
  })

  for (const video of guidelineVideos) {
    if (typeof video.id !== 'string' || linkedVideoIds.has(video.id)) continue
    plannedItems.push({
      source: 'content_guideline_video',
      run_item_id: null,
      guideline_item_id: video.id,
      position: typeof video.position === 'number' ? video.position : plannedItems.length + 1,
      name: video.title ?? null,
      platform: video.platform ?? null,
      format: video.format ?? null,
      objective: video.objective ?? null,
      hook: video.hook ?? null,
      script: video.script ?? null,
      inspiration_url: video.inspiration_url ?? null,
      inspiration_note: video.inspiration_note ?? null,
      shot_breakdown: video.shot_breakdown ?? null,
      shot_notes: null,
      requirements: video.requirements ?? null,
      completed: false,
    })
  }

  plannedItems.sort((left, right) => left.position - right.position)

  return {
    content_run: run,
    content_guideline: guideline ? { ...guideline, ...buildGuidelineNavigation(guideline.id, guideline.client_id, run.id) } : null,
    planned_items: plannedItems,
    source: 'canonical Dynamics Content Run and Content Guideline records',
  }
}

async function handleGetContentRunCloseout(staff: AuthenticatedStaff, input: Record<string, unknown>) {
  const scopeError = await assertRunInClientScope(staff, input.content_run_id)
  if (scopeError) return scopeError

  const { data, error } = await staff.supabase
    .rpc('get_content_run_closeout', {
      p_actor_profile_id: staff.profileId,
      p_content_run_id: input.content_run_id,
    })

  if (error) return { error: error.message }
  return data
}

async function handleVerifyContentRunUpload(staff: AuthenticatedStaff, input: Record<string, unknown>) {
  const runId = input.content_run_id as string
  const { data: run, error: runError } = await staff.supabase
    .from('content_runs')
    .select('id, client_id, client_name, name, run_date')
    .eq('id', runId)
    .maybeSingle()

  if (runError) return { error: runError.message }
  if (!run) return { error: 'Content Run not found.' }
  if (!run.client_id) {
    return {
      content_run: { id: run.id, name: run.name, run_date: run.run_date },
      exact_client: null,
      evidence: unavailableOneDriveEvidence('content_run_has_no_exact_client'),
    }
  }
  // A client Project may only verify its own runs, even under the shared admin connection.
  const uploadScope = assertRecordClientMatchesContext(staff.contextKind, staff.effectiveClientId, run.client_id as string, 'content run')
  if (!uploadScope.allowed) return { error: uploadScope.error }

  const { data: mappingResult, error: mappingError } = await staff.supabase
    .rpc('get_content_run_onedrive_folder', { p_content_run_id: runId })

  if (mappingError) {
    return {
      content_run: { id: run.id, name: run.name, run_date: run.run_date },
      exact_client: { id: run.client_id, name: run.client_name },
      evidence: unavailableOneDriveEvidence('canonical_content_run_mapping_contract_unavailable'),
    }
  }

  const mapping = Array.isArray(mappingResult) ? mappingResult[0] : mappingResult
  const mappingValidation = validateExactContentRunFolderMapping(mapping, run.id, run.client_id)
  if (!mappingValidation.ok) {
    return {
      content_run: { id: run.id, name: run.name, run_date: run.run_date },
      exact_client: { id: run.client_id, name: run.client_name },
      evidence: unavailableOneDriveEvidence(mappingValidation.blocker),
    }
  }
  const exactMapping = mappingValidation.mapping

  const adapter = await import('../client-onboarding/onedrive-adapter.ts') as unknown as OneDriveReadAdapter
  if (!adapter.getItem || !adapter.listChildren) {
    return {
      content_run: { id: run.id, name: run.name, run_date: run.run_date },
      exact_client: { id: run.client_id, name: run.client_name },
      mapped_folder: { name: exactMapping.folder_name ?? null },
      evidence: unavailableOneDriveEvidence('delegated_onedrive_folder_reader_unavailable'),
    }
  }

  const folder = await adapter.getItem(exactMapping.drive_id, exactMapping.month_folder_item_id)
  const folderBlocker = validateExactFolderMetadata(folder, exactMapping)
  if (folderBlocker || !folder) {
    return {
      content_run: { id: run.id, name: run.name, run_date: run.run_date },
      exact_client: { id: run.client_id, name: run.client_name },
      mapped_folder: { name: exactMapping.folder_name ?? null },
      evidence: unavailableOneDriveEvidence(folderBlocker ?? 'authorised_folder_metadata_unavailable'),
    }
  }

  const { data: closeout } = await staff.supabase
    .from('content_run_closeouts')
    .select('completed_items')
    .eq('content_run_id', runId)
    .maybeSingle()
  const expectedMediaFileCount = Array.isArray(closeout?.completed_items) && closeout.completed_items.length > 0
    ? closeout.completed_items.length
    : null
  const evidence = await inspectExactOneDriveFolder(
    adapter,
    exactMapping.drive_id,
    exactMapping.month_folder_item_id,
    expectedMediaFileCount,
  )
  return {
    content_run: { id: run.id, name: run.name, run_date: run.run_date },
    exact_client: { id: run.client_id, name: run.client_name },
    mapped_folder: { name: folder.name },
    inspected_at: new Date().toISOString(),
    evidence,
    source: 'authorised delegated OneDrive inspection of the exact durable content-run folder mapping',
    persistence_note: 'Use update_closeout_upload_status only after staff approval; pass the lowercase evidence status. Staff self-report alone remains unverified.',
  }
}

/**
 * In a client Project, refuse a content run that belongs to a different client. Read-only
 * pre-check before the closeout RPCs, which take only a run id.
 */
async function assertRunInClientScope(staff: AuthenticatedStaff, runId: unknown): Promise<{ error: string } | null> {
  if (staff.contextKind !== 'client' || !staff.effectiveClientId) return null
  const { data: run, error } = await staff.supabase
    .from('content_runs')
    .select('id, client_id')
    .eq('id', runId)
    .maybeSingle()
  if (error) return { error: 'Content Run scope check unavailable.' }
  if (!run) return { error: 'Content Run not found.' }
  const scope = assertRecordClientMatchesContext(staff.contextKind, staff.effectiveClientId, run.client_id as string, 'content run')
  return scope.allowed ? null : { error: scope.error }
}

async function handleCloseContentRun(staff: AuthenticatedStaff, input: Record<string, unknown>) {
  const scopeError = await assertRunInClientScope(staff, input.content_run_id)
  if (scopeError) return scopeError

  const { data: existingCloseout } = await staff.supabase
    .from('content_run_closeouts')
    .select('upload_status, upload_evidence')
    .eq('content_run_id', input.content_run_id)
    .maybeSingle()

  const { data, error } = await staff.supabase
    .rpc('close_content_run', {
      p_actor_profile_id: staff.profileId,
      p_content_run_id: input.content_run_id,
      p_planned_items: input.planned_items ?? '[]',
      p_completed_items: input.completed_items ?? '[]',
      p_missed_items: input.missed_items ?? '[]',
      p_missed_reasons: input.missed_reasons ?? '[]',
      p_cancelled_items: input.cancelled_items ?? '[]',
      p_field_notes: input.field_notes ?? null,
      p_reshoot_needed: input.reshoot_needed ?? false,
      p_reshoot_notes: input.reshoot_notes ?? null,
      // Preserve prior connector evidence when staff update field notes, but
      // never accept a caller-supplied upload state. The dedicated status
      // action re-inspects the exact durable mapping before changing it.
      p_upload_status: existingCloseout?.upload_status ?? 'unverified',
      p_upload_evidence: existingCloseout?.upload_evidence ?? null,
      p_onedrive_folder_ref: null,
      p_scope_changes: input.scope_changes ?? null,
      p_idempotency_key: input.idempotency_key,
    })

  if (error) return { error: error.message }
  return data
}

async function handleUpdateCloseoutUploadStatus(staff: AuthenticatedStaff, input: Record<string, unknown>) {
  const verification = await handleVerifyContentRunUpload(staff, input) as {
    error?: string
    inspected_at?: string
    evidence?: OneDriveInspectionEvidence
  }
  if (verification.error) return verification
  if (!verification.evidence) {
    return { error: 'Exact-folder upload verification did not return evidence.' }
  }

  const uploadEvidence = JSON.stringify({
    source: 'authorised_exact_content_run_folder_inspection',
    inspected_at: verification.inspected_at ?? new Date().toISOString(),
    ...verification.evidence,
  })
  const { data, error } = await staff.supabase
    .rpc('update_closeout_upload_status', {
      p_actor_profile_id: staff.profileId,
      p_content_run_id: input.content_run_id,
      p_upload_status: verification.evidence.status.toLowerCase(),
      p_upload_evidence: uploadEvidence,
      p_idempotency_key: input.idempotency_key,
    })

  if (error) return { error: error.message }
  return { closeout: data, verification }
}

// ── #341 Client-Project operational actions ─────────────────────────────────
// A client Project is an internal company workspace pinned to one exact client. These handlers
// always take the client from the resolved Project scope (never from input), record the communal
// connection principal as the caller, and treat an assignee as the target of the action. The
// pure rules live in clientWorkspace.ts; the canonical writes are the
// record_client_workspace_task / record_client_workspace_update RPCs.

function clientWorkspaceScope(staff: AuthenticatedStaff): ClientWorkspaceScope | { error: string } {
  // Defence in depth: the router's context policy already refuses these tools elsewhere.
  if (staff.contextKind !== 'client' || !staff.effectiveClientId) {
    return { error: 'This action is only available inside an exact client Project (context_kind="client").' }
  }
  return { clientId: staff.effectiveClientId, actorProfileId: staff.connection.profileId, connectionUserId: staff.connection.userId }
}

async function loadStaffDirectory(staff: AuthenticatedStaff): Promise<{ rows: StaffDirectoryRow[] } | { error: string }> {
  const { data, error } = await staff.supabase
    .from('profiles')
    .select(ASSIGNABLE_STAFF_SELECT)
    .in('role', [...WORKFORCE_ROLES])
  if (error) return { error: 'The CG staff directory is unavailable. Nothing was assigned.' }
  return { rows: (data ?? []) as StaffDirectoryRow[] }
}

const handleListAssignableStaff: ToolHandler = async (staff, input) => {
  const directory = await loadStaffDirectory(staff)
  if ('error' in directory) return directory
  return {
    staff: listAssignableStaff(directory.rows, input.query),
    note: 'Active CG staff only: profile id, name and role. Pass the exact profile_id as assignee_profile_id. Assigning work never changes who is acting.',
  }
}

async function writeClientWorkspaceTask(staff: AuthenticatedStaff, kind: ClientTaskKind, toolName: string, input: Record<string, unknown>) {
  const scope = clientWorkspaceScope(staff)
  if ('error' in scope) return scope

  let assignee: AssignableStaff | null = null
  const wantsAssignee = kind === 'follow_up' || input.assignee_profile_id !== undefined || input.assignee_name !== undefined
  if (wantsAssignee) {
    const directory = await loadStaffDirectory(staff)
    if ('error' in directory) return { ...directory, verdict: 'FAIL', created: false }
    const resolved = resolveAssignee(directory.rows, input)
    if (!resolved.ok) {
      return { error: resolved.error, code: resolved.code, candidates: resolved.candidates, verdict: 'FAIL', created: false }
    }
    assignee = resolved.assignee
  }

  const linkage = planMicrosoftLinkage(input)
  if (linkage.ok && linkage.mode === 'microsoft_linked') {
    const { data: planRows } = await staff.supabase
      .from('planner_tasks')
      .select('original_plan_name')
      .eq('microsoft_plan_id', linkage.microsoftPlanId)
      .limit(5)
    if ((planRows ?? []).some((row: Record<string, unknown>) => isProtectedMicrosoftPlanName(row.original_plan_name))) {
      return { error: 'That Planner plan is MASTER CLIENT TO DO or Client Socials, which are protected and never written from a client Project.', verdict: 'FAIL', created: false }
    }
  }

  const built = buildClientTaskWrite(kind, scope, input, assignee, linkage, toolName)
  if (!built.ok) return { error: built.error, verdict: 'FAIL', created: false }

  const { data, error } = await staff.supabase.rpc('record_client_workspace_task', built.params)
  const sync = kind === 'follow_up' && linkage.ok ? gradeFollowupSync(linkage.mode, !error) : null
  if (error) {
    return { error: error.message, verdict: 'FAIL', created: false, ...(sync ? { sync_state: sync.sync_state, note: sync.note } : {}) }
  }
  return shapeClientTaskResult(kind, data, sync)
}

const handleRecordClientRequest: ToolHandler = (staff, input) =>
  writeClientWorkspaceTask(staff, 'client_request', 'record_client_request', input)

const handleCreateClientFollowupTask: ToolHandler = (staff, input) =>
  writeClientWorkspaceTask(staff, 'follow_up', 'create_client_followup_task', input)

const handleRecordClientUpdate: ToolHandler = async (staff, input) => {
  const scope = clientWorkspaceScope(staff)
  if ('error' in scope) return scope
  const built = buildClientUpdateWrite(scope, input)
  if (!built.ok) return { error: built.error, verdict: 'FAIL', created: false }
  const { data, error } = await staff.supabase.rpc('record_client_workspace_update', built.params)
  if (error) return { error: error.message, verdict: 'FAIL', created: false }
  return shapeClientUpdateResult(data)
}

// ──────────────────────────────────────────────────────────────────────────────
// CG Hours handlers — authenticated staff actions for time, kilometre/travel, corrections
// ──────────────────────────────────────────────────────────────────────────────

const CG_HOURS_NOT_CONFIGURED = {
  ok: false as const,
  error: 'CG_HOURS_NOT_CONFIGURED' as const,
  message: 'CG Hours staff logging is not configured, so nothing was read or changed.',
  contract: {
    endpoint: 'POST /api/staff-logger/invoke',
    capability_header: 'x-cg-staff-capability',
    required_configuration: ['CG_HOURS_STAFF_LOGGER_URL', 'CG_HOURS_STAFF_LOGGER_SECRET'],
    idempotency_strategy: 'Dynamics keeps the same idempotency_key across retries; CG Hours returns the original durable time_entries record.',
    staff_isolation: 'A short-lived single-use capability is issued only from the exact authenticated staff Project context. CG Hours maps capability.sub to its own staff identity via staff_logger_identity_map.',
    lifecycle: 'Draft-only. This caller cannot submit, approve, reopen, run payroll, or perform admin actions.',
    backend: CG_HOURS_BACKEND_AUTHORITY,
  },
}

function cgHoursStaffLoggerConfig() {
  return validateCgHoursStaffLoggerConfig(
    Deno.env.get('CG_HOURS_STAFF_LOGGER_URL'),
    Deno.env.get('CG_HOURS_STAFF_LOGGER_SECRET'),
  )
}

function cgHoursStaffSubject(staff: AuthenticatedStaff): string | null {
  if (staff.contextKind !== 'staff') return null
  return staff.effectiveStaffProfileId
}

function cgHoursReceipt(result: CgHoursStaffLoggerResult, idempotencyKey: string) {
  const recordId = durableCgHoursRecordId(result)
  if (!recordId) {
    return {
      ok: false as const,
      error: 'CG_HOURS_INVALID_RECEIPT' as const,
      message: 'CG Hours did not return a durable time entry id, so no success is claimed.',
    }
  }
  return {
    ok: true as const,
    receipt: {
      provider: 'cg-hours-staff-logger',
      record_id: recordId,
      idempotency_key: idempotencyKey,
      replayed: result.ok && result.data?.replayed === true,
    },
  }
}

async function cgHoursInvokeForStaff(
  staff: AuthenticatedStaff,
  tool: Parameters<typeof invokeCgHoursStaffLogger>[2],
  input: Record<string, unknown>,
): Promise<CgHoursStaffLoggerResult> {
  const staffProfileId = cgHoursStaffSubject(staff)
  if (!staffProfileId) {
    return {
      ok: false as const,
      error: 'CG_HOURS_REFUSED' as const,
      message: 'CG Hours actions require the exact authenticated staff Project context.',
    }
  }
  const config = cgHoursStaffLoggerConfig()
  if (!config) return CG_HOURS_NOT_CONFIGURED
  return invokeCgHoursStaffLogger(config, staffProfileId, tool, input)
}

async function handleLogOrdinaryHours(staff: AuthenticatedStaff, input: Record<string, unknown>) {
  const { date, hours, task_description, notes, client_id, task_template_id, idempotency_key } = input as {
    date: string
    hours: number
    task_description: string
    notes?: string
    client_id: string
    task_template_id?: string
    idempotency_key: string
  }
  const minutes = cgHoursDurationMinutes(hours)
  if (minutes === null) {
    return { ok: false, error: 'INVALID_DURATION', message: 'Hours must resolve to a whole number of minutes between 1 minute and 24 hours.' }
  }
  const combinedNotes = notes ? `${task_description}\n${notes}` : task_description
  if (combinedNotes.length > 500) {
    return { ok: false, error: 'INVALID_NOTES', message: 'Task description and notes must be 500 characters or fewer in total.' }
  }

  const options = await cgHoursInvokeForStaff(staff, 'list_my_logging_options', {})
  if (!options.ok) return options
  const clients = Array.isArray(options.data?.clients) ? options.data.clients as Array<Record<string, unknown>> : []
  if (!clients.some(client => client.client_id === client_id)) {
    return { ok: false, error: 'CG_HOURS_CLIENT_NOT_AVAILABLE', message: 'That exact CG Hours client is not available for this staff logger, so nothing was logged.' }
  }
  if (task_template_id) {
    const tasks = Array.isArray(options.data?.tasks) ? options.data.tasks as Array<Record<string, unknown>> : []
    if (!tasks.some(task => task.task_template_id === task_template_id)) {
      return { ok: false, error: 'CG_HOURS_TASK_NOT_AVAILABLE', message: 'That exact CG Hours task is not available for this staff logger, so nothing was logged.' }
    }
  }

  const result = await cgHoursInvokeForStaff(staff, 'add_my_time_entry', {
    date,
    client_id,
    ...(task_template_id ? { task_template_id } : {}),
    minutes,
    notes: combinedNotes,
    idempotency_key,
  })
  if (!result.ok) return result
  const durable = cgHoursReceipt(result, idempotency_key)
  if (!durable.ok) return durable
  return {
    ok: true,
    logged: true,
    draft: true,
    message: `${result.message} Saved as a draft in CG Hours; review and submit the week manually in CG Hours.`,
    record: result.data,
    receipt: durable.receipt,
  }
}

async function handleLogKilometreEntry(staff: AuthenticatedStaff, input: Record<string, unknown>) {
  const { entry_id, distance_km, origin, destination, notes, idempotency_key } = input as {
    entry_id: string
    distance_km: number
    origin?: string
    destination?: string
    notes?: string
    idempotency_key: string
  }
  const result = await cgHoursInvokeForStaff(staff, 'add_my_travel_km', {
    entry_id,
    km: distance_km,
    ...(origin ? { origin } : {}),
    ...(destination ? { destination } : {}),
    ...(notes ? { notes } : {}),
    idempotency_key,
  })
  if (!result.ok) return result
  const durable = cgHoursReceipt(result, idempotency_key)
  if (!durable.ok) return durable
  return {
    ok: true,
    logged: true,
    draft: true,
    message: `${result.message} Saved on the draft time entry in CG Hours; review and submit the week manually in CG Hours.`,
    record: result.data,
    receipt: durable.receipt,
  }
}

async function handleReadMyRecentEntries(staff: AuthenticatedStaff, input: Record<string, unknown>) {
  const { from_date, to_date, include_vehicle } = input as {
    from_date: string
    to_date: string
    include_vehicle?: boolean
  }
  if (from_date !== to_date) {
    return {
      ok: false,
      error: 'CG_HOURS_SINGLE_DAY_REQUIRED',
      message: 'The canonical CG Hours staff logger reads one day at a time. Use the same from_date and to_date.',
    }
  }

  const hours = await cgHoursInvokeForStaff(staff, 'get_my_hours_today', { date: from_date })
  if (!hours.ok) return hours
  const travel = include_vehicle
    ? await cgHoursInvokeForStaff(staff, 'get_my_travel_today', { date: from_date })
    : null
  if (travel) {
    if (!travel.ok) return travel
  }
  const options = await cgHoursInvokeForStaff(staff, 'list_my_logging_options', {})
  if (!options.ok) return options

  return {
    ok: true,
    date: from_date,
    time_entries: Array.isArray(hours.data?.entries) ? hours.data.entries : [],
    vehicle_entries: travel && Array.isArray(travel.data?.entries) ? travel.data.entries : [],
    logging_options: options.data ?? { clients: [], tasks: [] },
    summary: {
      total_minutes: hours.data?.total_minutes ?? null,
      total_km: travel?.data?.total_km ?? null,
      editable: hours.data?.editable ?? null,
    },
  }
}

async function handleCorrectMyEntry(staff: AuthenticatedStaff, input: Record<string, unknown>) {
  const { entry_id, entry_type, correction, idempotency_key } = input as {
    entry_id: string
    entry_type: 'time' | 'mileage'
    correction: Record<string, unknown>
    idempotency_key: string
  }
  if (entry_type !== 'time' && entry_type !== 'mileage') {
    return { ok: false, error: 'INVALID_ENTRY_TYPE', message: 'Entry type must be time or mileage.' }
  }
  if (!correction || typeof correction !== 'object' || Array.isArray(correction)) {
    return { ok: false, error: 'INVALID_CORRECTION', message: 'Provide one closed correction object.' }
  }
  let tool: 'edit_my_time_entry' | 'edit_my_travel_km'
  let patch: Record<string, unknown>
  if (entry_type === 'time') {
    if (correction.distance_km !== undefined || correction.origin !== undefined || correction.destination !== undefined) {
      return { ok: false, error: 'INVALID_CORRECTION', message: 'A time correction may change only hours or notes.' }
    }
    tool = 'edit_my_time_entry'
    patch = { entry_id, idempotency_key }
    if (correction.hours !== undefined) {
      const minutes = cgHoursDurationMinutes(correction.hours)
      if (minutes === null) {
        return { ok: false, error: 'INVALID_DURATION', message: 'Corrected hours must resolve to a whole number of minutes between 1 minute and 24 hours.' }
      }
      patch.minutes = minutes
    }
    if (typeof correction.notes === 'string') patch.notes = correction.notes
  } else {
    if (correction.hours !== undefined) {
      return { ok: false, error: 'INVALID_CORRECTION', message: 'A mileage correction may change only distance, origin, destination or notes.' }
    }
    tool = 'edit_my_travel_km'
    patch = { entry_id, idempotency_key }
    if (correction.distance_km !== undefined) patch.km = correction.distance_km
    if (typeof correction.origin === 'string') patch.origin = correction.origin
    if (typeof correction.destination === 'string') patch.destination = correction.destination
    if (typeof correction.notes === 'string') patch.notes = correction.notes
  }
  if (Object.keys(patch).length === 2) {
    return { ok: false, error: 'EMPTY_CORRECTION', message: 'There is nothing to change.' }
  }

  const result = await cgHoursInvokeForStaff(staff, tool, patch)
  if (!result.ok) return result
  const durable = cgHoursReceipt(result, idempotency_key)
  if (!durable.ok) return durable
  return {
    ok: true,
    corrected: true,
    draft: true,
    message: `${result.message} The entry remains a draft in CG Hours; review and submit the week manually there.`,
    record: result.data,
    receipt: durable.receipt,
  }
}

// #435: Stored Google Ads V2 facts only. The communal service-role connection is
// restricted here to an explicit manager/admin Project and exact client UUID.
const handleGetGoogleAdsAudit: ToolHandler = async (staff, input) => {
  const unavailable = (reason: string) => ({ data_state: 'unavailable', error: reason })
  const validation = validateGoogleAdsAuditInput(input)
  if (validation) return { error: validation }
  const clientId = input.client_id as string
  const startDate = input.start_date as string
  const endDate = input.end_date as string
  const clientResult = await staff.supabase.from('clients').select('id, active').eq('id', clientId).maybeSingle()
  if (clientResult.error) return unavailable('Exact client lookup unavailable.')
  if (!clientResult.data?.active) return { error: 'No active client matches that exact client_id.' }
  const [dedicatedResult, campaignResult] = await Promise.all([
    staff.supabase.from('google_ads_account_links').select('google_ads_account_id, client_id, is_active').eq('client_id', clientId).eq('is_active', true),
    staff.supabase.from('google_ads_campaign_links').select('google_ads_account_id, customer_id, campaign_id, campaign_name, client_id, is_active').eq('client_id', clientId).eq('is_active', true),
  ])
  if (dedicatedResult.error || campaignResult.error) return unavailable('Google Ads mapping lookup unavailable.')
  const dedicated = (dedicatedResult.data ?? []) as AuditLink[]
  const campaigns = (campaignResult.data ?? []) as AuditLink[]
  const accountIds = [...new Set([...dedicated, ...campaigns].map(link => link.google_ads_account_id))]
  const empty = { accounts: [] as AuditAccount[], dedicatedLinks: dedicated, campaignLinks: campaigns,
    metrics: [] as AuditMetric[], syncRuns: [] as AuditSync[] }
  if (!accountIds.length) return buildGoogleAdsAudit({ client_id: clientId, start_date: startDate, end_date: endDate }, empty)
  const [accountResult, allDedicatedResult, syncResult] = await Promise.all([
    staff.supabase.from('google_ads_accounts').select('id, customer_id, account_name, account_mode, currency_code, time_zone, is_active').in('id', accountIds),
    staff.supabase.from('google_ads_account_links').select('google_ads_account_id, client_id, is_active').in('google_ads_account_id', accountIds).eq('is_active', true),
    staff.supabase.from('google_ads_sync_runs').select('google_ads_account_id, status, period_start, period_end, finished_at, rows_upserted, unmapped_campaigns')
      .in('google_ads_account_id', accountIds).eq('status', 'succeeded').order('finished_at', { ascending: false }).limit(1000),
  ])
  if (accountResult.error || allDedicatedResult.error || syncResult.error) return unavailable('Canonical Google Ads account or sync history unavailable.')
  // Isolation happens before the read: each account is queried on its own exact
  // customer_id, and a shared account only by this client's exact campaign IDs, so no
  // other client's rows enter this process or consume this client's row budget.
  const reads = planGoogleAdsMetricReads(clientId, {
    accounts: (accountResult.data ?? []) as AuditAccount[],
    dedicatedLinks: (allDedicatedResult.data ?? []) as AuditLink[],
    campaignLinks: campaigns,
  })
  const metrics: AuditMetric[] = []
  let truncated = (syncResult.data ?? []).length === 1000
  for (const read of reads) {
    for (let offset = 0; offset < 10000; offset += 1000) {
      let query = staff.supabase.from('google_ads_campaign_daily_metrics')
        .select('google_ads_account_id, client_id, customer_id, campaign_id, campaign_name, campaign_status, campaign_type, metric_date, impressions, clicks, interactions, cost_micros, conversions, conversion_value, native_settings')
        .eq('google_ads_account_id', read.google_ads_account_id).eq('customer_id', read.customer_id)
      if (read.campaign_ids) query = query.in('campaign_id', read.campaign_ids)
      const page = await query.gte('metric_date', startDate).lte('metric_date', endDate)
        .order('campaign_id').order('metric_date').range(offset, offset + 999)
      if (page.error) return unavailable('Canonical Google Ads period metrics unavailable.')
      metrics.push(...((page.data ?? []) as AuditMetric[]))
      if ((page.data ?? []).length < 1000) break
      if (offset === 9000) truncated = true
    }
  }
  return buildGoogleAdsAudit({ client_id: clientId, start_date: startDate, end_date: endDate }, {
    accounts: (accountResult.data ?? []) as AuditAccount[],
    dedicatedLinks: (allDedicatedResult.data ?? []) as AuditLink[], campaignLinks: campaigns,
    metrics, syncRuns: (syncResult.data ?? []) as AuditSync[], truncated,
  })
}

const MISSING_RELATION_CODES = new Set(['42P01', 'PGRST205'])

async function loadRecordedClientUpdates(staff: AuthenticatedStaff, clientId: string) {
  const { data, error } = await staff.supabase
    .from('client_context_updates')
    .select('id, update_kind, title, body, decisions, unresolved, linked_task_ids, meeting_debrief_id, source_kind, source_meeting_title, source_meeting_date, review_state, created_at')
    .eq('client_id', clientId)
    .neq('review_state', 'rejected')
    .order('created_at', { ascending: false })
    .limit(20)
  if (error) {
    const status = MISSING_RELATION_CODES.has(String(error.code ?? '')) ? 'not_installed' : 'unavailable'
    return {
      status,
      error: error.message,
      view: {
        status,
        note: status === 'not_installed'
          ? 'Recorded client updates are not installed in this environment yet (#341 migration pending). Report this rather than implying there are none.'
          : 'Recorded client updates could not be read. Report them as unknown, not as none.',
        updates: [],
      },
    }
  }
  return {
    status: 'available',
    error: null,
    view: { status: 'available', note: RECORDED_CLIENT_UPDATES_NOTE, updates: summarizeClientUpdates(data ?? []) },
  }
}

// ── #450 Content preparation actions ────────────────────────────────────────
//
// Every action is addressed by an exact run or video id, re-checked against the
// Project's pinned client, and audited through the shared write path. Nothing here
// writes monthly_deliverables, publishes a guideline, or returns a Graph id or URL.

interface ContentRunScope {
  runId: string
  clientId: string
  clientName: string | null
  runDate: string | null
  shortCode: string | null
}

async function resolveContentRunScope(
  staff: AuthenticatedStaff,
  runId: string,
): Promise<ContentRunScope | { error: string }> {
  const { data: run, error } = await staff.supabase
    .from('content_runs')
    .select('id, client_id, client_name, run_date')
    .eq('id', runId)
    .maybeSingle()
  if (error) return { error: error.message }
  if (!run) return { error: 'Content Run not found.' }
  if (!run.client_id) return { error: 'Content Run has no exact client assigned.' }
  const scope = assertRecordClientMatchesContext(staff.contextKind, staff.effectiveClientId, run.client_id as string, 'content run')
  if (!scope.allowed) return { error: scope.error }
  const { data: client } = await staff.supabase
    .from('clients').select('short_code').eq('id', run.client_id).maybeSingle()
  return {
    runId: run.id as string,
    clientId: run.client_id as string,
    clientName: (run.client_name as string | null) ?? null,
    runDate: (run.run_date as string | null) ?? null,
    shortCode: (client?.short_code as string | null) ?? null,
  }
}

const GUIDELINE_VIDEO_SELECT =
  'id, content_guideline_id, client_id, title, objective, hook, cta, month, script, shot_breakdown, requirements, visual_notes, inspiration_url, inspiration_note, notes, deliverable_id, position, status, production_status, editor_name'

async function loadGuidelineVideos(staff: AuthenticatedStaff, guidelineId: string, clientId: string) {
  const { data, error } = await staff.supabase
    .from('content_guide_ideas')
    .select(GUIDELINE_VIDEO_SELECT)
    .eq('content_guideline_id', guidelineId)
    .eq('client_id', clientId)
    .neq('status', 'archived')
    .order('position', { ascending: true })
    .order('created_at', { ascending: true })
  if (error) return { error: error.message }
  return { videos: (data ?? []) as Array<Record<string, unknown>> }
}

/** The one canonical guideline for this run, created as a draft when it is missing. */
async function ensureGuideline(staff: AuthenticatedStaff, scope: ContentRunScope, allowCreate = false) {
  const existing = await staff.supabase
    .from('content_guidelines')
    .select('id, content_run_id, client_id, title, month, coverage_start, coverage_end, status, updated_at')
    .eq('content_run_id', scope.runId)
    .maybeSingle()
  if (existing.error) return { error: existing.error.message }
  const existingGuideline = existing.data as Record<string, unknown> | null
  if (existingGuideline) {
    if (existingGuideline.client_id !== scope.clientId || existingGuideline.content_run_id !== scope.runId) {
      return { error: 'The canonical guideline does not match the exact client and Content Run.' }
    }
    return { guideline: existingGuideline, created: false }
  }
  if (!allowCreate) return { error: 'No canonical Content Guideline exists for this run. Use ensure_content_guideline to prepare a draft explicitly.' }
  // This MCP uses a service client, not a human auth.uid() session. Reuse the
  // existing service-only RPC with the server-resolved active workforce actor.
  const { data, error } = await staff.supabase.rpc('get_or_create_content_guideline_as_actor', {
    p_run_id: scope.runId, p_actor_profile_id: staff.profileId,
  })
  if (error) return { error: error.message }
  const guideline = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null
  if (!guideline) return { error: 'The canonical Content Guideline could not be prepared for that run.' }
  if (guideline.client_id !== scope.clientId || guideline.content_run_id !== scope.runId) {
    return { error: 'The canonical guideline does not match the exact client and Content Run.' }
  }
  return { guideline: guideline as Record<string, unknown>, created: true }
}

/** Resolve the run's guideline and videos in one step; both actions need the pair. */
async function loadRunGuideline(staff: AuthenticatedStaff, runId: string, allowCreate = false) {
  const scope = await resolveContentRunScope(staff, runId)
  if ('error' in scope) return { error: scope.error }
  const ensured = await ensureGuideline(staff, scope, allowCreate)
  if ('error' in ensured) return { error: ensured.error }
  const loaded = await loadGuidelineVideos(staff, ensured.guideline.id as string, scope.clientId)
  if ('error' in loaded) return { error: loaded.error }
  return { scope, guideline: ensured.guideline, created: ensured.created, videos: loaded.videos }
}

const handleEnsureContentGuideline: ToolHandler = async (staff, input) => {
  if ([input.content_run_id, input.calendar_event_id, input.month].filter(value => value !== undefined).length !== 1) {
    return { error: 'Use one exact Content Run, one saved calendar event, or the client content month. No shoot date is needed for preparation.' }
  }
  const preparation = input.content_run_id === undefined ? await resolveGuidelinePreparation(staff, input) : null
  if (preparation && 'error' in preparation) return preparation
  const runId = preparation?.runId ?? input.content_run_id as string
  const loaded = await loadRunGuideline(staff, runId, true)
  if ('error' in loaded) return { error: loaded.error, content_run_id: runId, message: 'Re-use this saved run when retrying guideline preparation; no replacement booking is needed.' }
  if (preparation) {
    const covered = await setPreparedGuidelineMonth(staff, loaded.guideline, preparation.requestedMonth)
    if ('error' in covered) return { ...covered, content_run_id: runId }
    loaded.guideline = covered.guideline
  }
  return {
    ...buildGuidelineNavigation(loaded.guideline.id, loaded.scope.clientId, loaded.scope.runId),
    content_run_id: loaded.scope.runId,
    client_name: loaded.scope.clientName,
    guideline_id: loaded.guideline.id,
    status: loaded.guideline.status,
    title: loaded.guideline.title,
    coverage_start: loaded.guideline.coverage_start ?? null,
    coverage_end: loaded.guideline.coverage_end ?? null,
    month: loaded.guideline.month ?? null,
    booking_state: loaded.scope.runDate ? 'dated_run' : 'unbooked_preparation',
    run_date: loaded.scope.runDate,
    created: loaded.created,
    video_count: loaded.videos.length,
    note: loaded.created
      ? 'A canonical draft Content Guideline was prepared for this run.'
      : 'This run already had its one canonical Content Guideline; it was returned unchanged.',
  }
}

/** Per-video evidence for one run: folder mapping, raw upload, portal final output. */
async function loadVideoEvidence(staff: AuthenticatedStaff, scope: ContentRunScope) {
  const [folders, closeout, assets] = await Promise.all([
    staff.supabase.from('content_guide_video_onedrive_folders')
      .select('content_guide_idea_id, folder_name, upload_status')
      .eq('content_run_id', scope.runId).eq('client_id', scope.clientId),
    staff.supabase.from('content_run_closeouts')
      .select('upload_status').eq('content_run_id', scope.runId).maybeSingle(),
    staff.supabase.from('client_portal_assets')
      .select('content_guide_idea_id, active').eq('client_id', scope.clientId),
  ])
  const folderByVideo = new Map<string, { folder_name: string; upload_status: string }>()
  for (const row of (folders.data ?? []) as Array<Record<string, unknown>>) {
    folderByVideo.set(row.content_guide_idea_id as string, {
      folder_name: row.folder_name as string,
      upload_status: row.upload_status as string,
    })
  }
  const publishedVideos = new Set<string>()
  for (const row of (assets.data ?? []) as Array<Record<string, unknown>>) {
    if (row.active && typeof row.content_guide_idea_id === 'string') publishedVideos.add(row.content_guide_idea_id)
  }
  return {
    folderByVideo,
    publishedVideos,
    // A table that is not installed yet is UNKNOWN evidence, not proof of absence.
    foldersReadable: !folders.error,
    portalReadable: !assets.error,
    closeoutUploadStatus: (closeout.data?.upload_status as string | undefined) ?? null,
  }
}

function shapeRunVideos(
  scope: ContentRunScope,
  videos: Array<Record<string, unknown>>,
  evidence: Awaited<ReturnType<typeof loadVideoEvidence>>,
) {
  return videos.map((video, index) => {
    const position = typeof video.position === 'number' && video.position > 0 ? video.position : index + 1
    const mapped = evidence.folderByVideo.get(video.id as string) ?? null
    const folderState: 'mapped' | 'ready_to_create' | 'blocked' = mapped
      ? 'mapped'
      : !scope.shortCode ? 'blocked' : 'ready_to_create'
    const folderBlocked = folderState === 'blocked' ? 'BLOCKED_MISSING_SHORT_CODE' as const : null
    const raw = deriveVideoRawEvidence({
      folderState,
      providerReadable: evidence.foldersReadable,
      closeoutUploadStatus: (evidence.closeoutUploadStatus as 'verified' | 'missing' | 'partial' | 'unverified' | null) ?? null,
      videoUploadStatus: (mapped?.upload_status as 'verified' | 'missing' | 'partial' | null) ?? null,
    })
    const published = evidence.publishedVideos.has(video.id as string)
    const readiness = deriveVideoEditReadiness({
      folderState, folderBlocked, raw,
      productionStatus: String(video.production_status ?? 'not_shot'),
      finalPublished: published,
    })
    return shapeVideoForAssistant({
      video, position,
      folderName: mapped?.folder_name ?? null,
      folderState, folderBlocked, raw, readiness,
      finalOutputState: !evidence.portalReadable ? 'unverified' : published ? 'published' : 'not_published',
    })
  })
}

const handleListContentGuidelineVideos: ToolHandler = async (staff, input) => {
  const loaded = await loadRunGuideline(staff, input.content_run_id as string)
  if ('error' in loaded) return { error: loaded.error }
  const evidence = await loadVideoEvidence(staff, loaded.scope)
  const videos = shapeRunVideos(loaded.scope, loaded.videos, evidence)
  let clientReviews: unknown = null
  try {
    const result = await staff.supabase.rpc('get_guideline_client_reviews_as_actor', {
      p_run_id: loaded.scope.runId, p_actor_profile_id: staff.profileId,
    })
    if (!result.error) clientReviews = result.data
  } catch { /* Keep full scripts readable; response availability stays explicit. */ }
  return {
    ...buildGuidelineNavigation(loaded.guideline.id, loaded.scope.clientId, loaded.scope.runId),
    content_run_id: loaded.scope.runId,
    client_name: loaded.scope.clientName,
    guideline_id: loaded.guideline.id,
    guideline_status: loaded.guideline.status,
    coverage_start: loaded.guideline.coverage_start ?? null,
    coverage_end: loaded.guideline.coverage_end ?? null,
    videos,
    client_idea_responses: shapeGuidelineClientReviews(clientReviews, loaded.scope.runId, loaded.guideline.id),
    unallocated_count: videos.filter(video => !video.allocated).length,
    note: 'Order is canonical: "Video XX" comes from the saved position, never from the title.',
  }
}

const handleGetContentVideoReadiness: ToolHandler = async (staff, input) => {
  const loaded = await loadRunGuideline(staff, input.content_run_id as string)
  if ('error' in loaded) return { error: loaded.error }
  const evidence = await loadVideoEvidence(staff, loaded.scope)
  const videos = shapeRunVideos(loaded.scope, loaded.videos, evidence)
  const blockers: string[] = []
  if (!loaded.scope.shortCode) blockers.push('BLOCKED_MISSING_SHORT_CODE')
  if (!evidence.foldersReadable) blockers.push('PRODUCTION_FOLDER_STATE_UNREADABLE')
  return {
    ...buildGuidelineNavigation(loaded.guideline.id, loaded.scope.clientId, loaded.scope.runId),
    content_run_id: loaded.scope.runId,
    client_name: loaded.scope.clientName,
    run_date: loaded.scope.runDate,
    videos,
    ready_to_edit: videos.filter(video => video.edit_readiness === 'READY_TO_EDIT').length,
    blocked: videos.filter(video => String(video.edit_readiness).startsWith('BLOCKED')).length,
    blockers,
    note: 'UNVERIFIED means nobody has checked that folder yet — it never means the footage is missing.',
  }
}

const handleAddContentGuidelineVideo: ToolHandler = async (staff, input) => {
  const loaded = await loadRunGuideline(staff, input.content_run_id as string, true)
  if ('error' in loaded) return { error: loaded.error }
  if (input.client_id !== undefined && input.client_id !== loaded.scope.clientId) {
    return { error: 'The routing client does not match this content run.' }
  }
  const fields = { ...input }
  delete fields.content_run_id
  // The dispatcher pins client Projects to their exact client. That proven
  // routing scope is not an editable video field; ownership comes from the run.
  delete fields.client_id
  const validated = validateNewVideo(fields)
  if (!validated.ok) return { error: validated.error }
  const position = loaded.videos.reduce((max, video) => Math.max(max, Number(video.position ?? 0)), 0) + 1
  const { data, error } = await staff.supabase
    .from('content_guide_ideas')
    .insert({
      ...validated.value,
      content_guideline_id: loaded.guideline.id,
      client_id: loaded.scope.clientId,
      client_name: loaded.scope.clientName,
      position,
      video_number: position,
      status: 'idea',
      created_by: staff.connection.profileId,
    })
    .select(GUIDELINE_VIDEO_SELECT)
    .single()
  if (error) return { error: error.message }
  return {
    ...buildGuidelineNavigation(loaded.guideline.id, loaded.scope.clientId, loaded.scope.runId),
    content_guide_idea_id: data.id,
    name: `Video ${String(position).padStart(2, '0')} - ${data.title}`,
    position,
    allocated: false,
    created: true,
    note: 'Added as a DRAFT video. It is not published, not approved, and no Client Schedule row was created.',
  }
}

/** Load one video and prove it belongs to this Project's client before any write. */
async function resolveVideoScope(staff: AuthenticatedStaff, videoId: string) {
  const { data, error } = await staff.supabase
    .from('content_guide_ideas')
    .select('id, client_id, content_guideline_id, title, position, status, deliverable_id')
    .eq('id', videoId)
    .maybeSingle()
  if (error) return { error: error.message }
  if (!data) return { error: 'That guideline video was not found.' }
  if (data.status === 'archived') return { error: 'That guideline video is archived.' }
  if (!data.client_id) return { error: 'That guideline video has no exact client.' }
  const scope = assertRecordClientMatchesContext(staff.contextKind, staff.effectiveClientId, data.client_id as string, 'guideline video')
  if (!scope.allowed) return { error: scope.error }
  return { video: data as Record<string, unknown> }
}

const handleUpdateContentGuidelineVideo: ToolHandler = async (staff, input) => {
  const resolved = await resolveVideoScope(staff, input.content_guide_idea_id as string)
  if ('error' in resolved) return { error: resolved.error }
  if (input.client_id !== undefined && input.client_id !== resolved.video.client_id) {
    return { error: 'The routing client does not match this guideline video.' }
  }
  const fields = { ...input }
  delete fields.client_id
  const validated = validateVideoPatch(fields)
  if (!validated.ok) return { error: validated.error }
  const { data, error } = await staff.supabase
    .from('content_guide_ideas')
    .update(validated.value)
    .eq('id', resolved.video.id)
    .eq('client_id', resolved.video.client_id)
    .select(GUIDELINE_VIDEO_SELECT)
    .single()
  if (error) return { error: error.message }
  return {
    ...buildGuidelineNavigation(resolved.video.content_guideline_id, resolved.video.client_id),
    content_guide_idea_id: data.id,
    updated_fields: Object.keys(validated.value),
    name: `Video ${String(data.position ?? 0).padStart(2, '0')} - ${data.title}`,
    note: 'Only the supplied fields were changed; the rest of the video was left exactly as it was.',
  }
}

const handleReorderContentGuidelineVideos: ToolHandler = async (staff, input) => {
  const loaded = await loadRunGuideline(staff, input.content_run_id as string)
  if ('error' in loaded) return { error: loaded.error }
  const validated = validateReorder(input.video_ids, loaded.videos.map(video => video.id as string))
  if (!validated.ok) return { error: validated.error }
  const { error } = await staff.supabase.rpc('reorder_content_guideline_videos', {
    p_guideline_id: loaded.guideline.id,
    p_video_ids: validated.value,
  })
  if (error) return { error: error.message }
  const reloaded = await loadGuidelineVideos(staff, loaded.guideline.id as string, loaded.scope.clientId)
  if ('error' in reloaded) return { error: reloaded.error }
  return {
    ...buildGuidelineNavigation(loaded.guideline.id, loaded.scope.clientId, loaded.scope.runId),
    content_run_id: loaded.scope.runId,
    order: reloaded.videos.map((video, index) => ({
      content_guide_idea_id: video.id,
      name: `Video ${String(video.position ?? index + 1).padStart(2, '0')} - ${video.title}`,
    })),
    note: 'Order is canonical: position and video_number were rewritten as 1..n, so every surface renumbers together.',
  }
}

const handleLinkContentGuidelineVideoDeliverable: ToolHandler = async (staff, input) => {
  const resolved = await resolveVideoScope(staff, input.content_guide_idea_id as string)
  if ('error' in resolved) return { error: resolved.error }
  const unlink = input.unlink === true
  let deliverable: { id: string; client_id: string | null; month: string | null; deliverable_type: string } | null = null
  if (!unlink) {
    if (typeof input.deliverable_id !== 'string') return { error: 'Supply an exact deliverable_id, or unlink=true.' }
    const { data, error } = await staff.supabase
      .from('monthly_deliverables')
      .select('id, client_id, month, deliverable_type')
      .eq('id', input.deliverable_id)
      .maybeSingle()
    if (error) return { error: error.message }
    deliverable = (data as typeof deliverable) ?? null
  }
  const validated = validateDeliverableLink({
    videoClientId: resolved.video.client_id as string,
    deliverable,
    unlink,
  })
  if (!validated.ok) return { error: validated.error }
  const { error } = await staff.supabase
    .from('content_guide_ideas')
    .update({ deliverable_id: unlink ? null : deliverable!.id })
    .eq('id', resolved.video.id)
    .eq('client_id', resolved.video.client_id)
  if (error) return { error: error.message }
  return {
    ...buildGuidelineNavigation(resolved.video.content_guideline_id, resolved.video.client_id),
    content_guide_idea_id: resolved.video.id,
    allocated: !unlink,
    deliverable_id: unlink ? null : deliverable!.id,
    note: unlink
      ? 'The video is now unallocated. Its Client Schedule slot was not changed or removed.'
      : 'Linked to an existing Client Schedule slot of the same client. No Client Schedule row was created or rewritten.',
  }
}

const handleGenerateContentGuidelineDrafts: ToolHandler = async (staff, input) => {
  const loaded = await loadRunGuideline(staff, input.content_run_id as string, true)
  if ('error' in loaded) return { error: loaded.error }
  if (loaded.guideline.status !== 'draft') {
    return { error: 'GENERATION_BLOCKED', reason: 'GUIDELINE_APPROVED', note: 'This guideline is no longer a draft, so automatic generation will not touch it.' }
  }
  const mode = input.mode === 'develop' ? 'develop' : 'ideas'
  const targets = mode === 'develop'
    ? (Array.isArray(input.video_ids) && input.video_ids.length
      ? loaded.videos.filter(video => (input.video_ids as string[]).includes(video.id as string))
      : loaded.videos.filter(video => !String(video.script ?? '').trim()))
    : []
  if (mode === 'develop' && !targets.length) {
    return { ...buildGuidelineNavigation(loaded.guideline.id, loaded.scope.clientId, loaded.scope.runId), content_run_id: loaded.scope.runId, mode, generated: 0, note: 'Every saved video already has a script. Nothing was regenerated.' }
  }
  const result = await invokeSiblingFunction(staff.connection, 'suggest-content-videos', {
    mode,
    clientId: loaded.scope.clientId,
    guidelineId: loaded.guideline.id,
    contentRunId: loaded.scope.runId,
    videoIds: targets.map(video => video.id as string),
  })
  if (!result.ok) {
    return {
      error: 'GENERATION_BLOCKED',
      reason: result.error ?? 'The AI Content Director could not be reached.',
      note: 'No draft content was invented. Report this as unavailable rather than writing placeholder content.',
    }
  }
  return {
    ...buildGuidelineNavigation(loaded.guideline.id, loaded.scope.clientId, loaded.scope.runId),
    content_run_id: loaded.scope.runId,
    mode,
    result: result.data,
    note: 'Draft only. Review each draft before it is saved; a field a human wrote is never overwritten.',
  }
}

async function manageGuidelineShare(staff: AuthenticatedStaff, input: Record<string, unknown>, action: 'publish' | 'get' | 'revoke') {
  const scope = await resolveContentRunScope(staff, input.content_run_id as string)
  if ('error' in scope) return { error: scope.error }
  const { data, error } = await staff.supabase.rpc('manage_content_guideline_share_as_actor', {
    p_run_id: scope.runId, p_actor_profile_id: staff.profileId, p_action: action,
  })
  if (error) return { error: 'GUIDELINE_SHARING_FAILED', message: error.message }
  return shapeGuidelineShare(data, scope)
}
const handlePublishContentGuideline: ToolHandler = (staff, input) => manageGuidelineShare(staff, input, 'publish')
const handleGetContentGuidelineShare: ToolHandler = (staff, input) => manageGuidelineShare(staff, input, 'get')
const handleRevokeContentGuidelineShare: ToolHandler = (staff, input) => manageGuidelineShare(staff, input, 'revoke')

// ── Tool Router ─────────────────────────────────────────────────────────────

const WRITE_TOOLS = new Set([
  'update_video_tracker',
  'register_existing_internal_video',
  'submit_monthly_strategy_draft',
  'amend_monthly_strategy_draft',
  'create_task',
  'update_task',
  'update_lead',
  'add_lead_research',
  'update_my_preferences',
  'create_recurring_task',
  'compose_mail_draft',
  'log_lead_email_activity',
  'close_content_run',
  'update_closeout_upload_status',
  'link_content_run_deliverables',
  'upsert_calendar_event',
  // #361 CG Hours draft staff-logger writes.
  'log_ordinary_hours',
  'log_kilometre_entry',
  'correct_my_entry',
  ...CLIENT_WORKSPACE_ACTIONS,
  // #450 content preparation writes. Reads in that set stay out of this list.
  'ensure_content_guideline',
  'add_content_guideline_video',
  'update_content_guideline_video',
  'reorder_content_guideline_videos',
  'link_content_guideline_video_deliverable',
  'generate_content_guideline_drafts',
  'publish_content_guideline', 'revoke_content_guideline_share',
])

// These backends own the durable idempotency receipt. An identical MCP retry must reach them so
// they can return the original record id; the generic Dynamics log stores status/audit only.
const CANONICAL_RECEIPT_REPLAY_TOOLS = new Set([
  'update_video_tracker',
  'submit_monthly_strategy_draft',
  'amend_monthly_strategy_draft',
  ...CLIENT_WORKSPACE_ACTIONS,
  'log_ordinary_hours',
  'log_kilometre_entry',
  'correct_my_entry',
])

const toolHandlers: Record<string, ToolHandler> = {
  register_existing_internal_video: registerExistingInternalVideo,
  list_video_tracker: listVideoTracker,
  update_video_tracker: updateVideoTracker,
  publish_content_guideline: handlePublishContentGuideline,
  get_content_guideline_share: handleGetContentGuidelineShare,
  revoke_content_guideline_share: handleRevokeContentGuidelineShare,
  get_my_day: handleGetMyDay,
  list_my_tasks: handleListMyTasks,
  get_task: handleGetTask,
  list_my_calendar: handleListMyCalendar,
  list_client_schedule: handleListClientSchedule,
  get_client_context: handleGetClientContext,
  list_monthly_strategy_clients: handleListMonthlyStrategyClients,
  get_monthly_strategy_brief: handleGetMonthlyStrategyBrief,
  submit_monthly_strategy_draft: handleSubmitMonthlyStrategyDraft,
  amend_monthly_strategy_draft: handleAmendMonthlyStrategyDraft,
  list_my_leads: handleListMyLeads,
  get_lead: handleGetLead,
  create_task: handleCreateTask,
  update_task: handleUpdateTask,
  update_lead: handleUpdateLead,
  add_lead_research: handleAddLeadResearch,
  get_my_profile: handleGetMyProfile,
  update_my_preferences: handleUpdateMyPreferences,
  get_my_assistant_bootstrap: handleGetMyAssistantBootstrap,
  get_my_recurring_tasks: handleGetMyRecurringTasks,
  list_company_tasks: handleListCompanyTasks,
  list_company_recurring_tasks: handleListCompanyRecurringTasks,
  get_microsoft_sync_status: handleGetMicrosoftSyncStatus,
  read_microsoft_schedule_source: readMicrosoftScheduleSource,
  run_microsoft_sync: handleRunMicrosoftSync,
  get_provider_health: handleGetProviderHealth,
  get_google_ads_audit: handleGetGoogleAdsAudit,
  run_provider_sync: handleRunProviderSync,
  find_content_runs: handleFindContentRuns,
  link_content_run_deliverables: handleLinkContentRunDeliverables,
  upsert_calendar_event: handleUpsertCalendarEvent,
  create_recurring_task: handleCreateRecurringTask,
  compose_mail_draft: handleComposeMailDraft,
  log_lead_email_activity: handleLogLeadEmailActivity,
  get_content_run_plan: handleGetContentRunPlan,
  ensure_content_guideline: handleEnsureContentGuideline,
  list_content_guideline_videos: handleListContentGuidelineVideos,
  add_content_guideline_video: handleAddContentGuidelineVideo,
  update_content_guideline_video: handleUpdateContentGuidelineVideo,
  reorder_content_guideline_videos: handleReorderContentGuidelineVideos,
  link_content_guideline_video_deliverable: handleLinkContentGuidelineVideoDeliverable,
  generate_content_guideline_drafts: handleGenerateContentGuidelineDrafts,
  get_content_video_readiness: handleGetContentVideoReadiness,
  get_content_run_closeout: handleGetContentRunCloseout,
  verify_content_run_upload: handleVerifyContentRunUpload,
  close_content_run: handleCloseContentRun,
  update_closeout_upload_status: handleUpdateCloseoutUploadStatus,
  list_assignable_staff: handleListAssignableStaff,
  record_client_request: handleRecordClientRequest,
  create_client_followup_task: handleCreateClientFollowupTask,
  record_client_update: handleRecordClientUpdate,
  log_ordinary_hours: handleLogOrdinaryHours,
  log_kilometre_entry: handleLogKilometreEntry,
  read_my_recent_entries: handleReadMyRecentEntries,
  correct_my_entry: handleCorrectMyEntry,
}

// ── MCP Server ──────────────────────────────────────────────────────────────

function handleInitialize(id: string | number | null) {
  return jsonRpcResponse(id, {
    protocolVersion: MCP_PROTOCOL_VERSION,
    capabilities: { tools: {} },
    serverInfo: { name: 'cg-dynamics-mcp', version: CONNECTOR_ACCESS_VERSION },
    instructions: CG_DYNAMICS_MCP_SERVER_INSTRUCTIONS,
  })
}

function handleToolsList(id: string | number | null) {
  return jsonRpcResponse(id, {
    tools: CG_DYNAMICS_MCP_TOOLS.map(tool => ({
      name: tool.name,
      title: tool.title,
      description: tool.description,
      inputSchema: tool.inputSchema,
      annotations: tool.annotations,
      // Per-tool OAuth declaration so ChatGPT exposes each action and can trigger the
      // linking UI (current OpenAI Plugins auth docs).
      securitySchemes: CG_DYNAMICS_MCP_SECURITY_SCHEMES,
    })),
  })
}

async function handleToolsCall(
  id: string | number | null,
  supabase: SupabaseClient,
  connection: ConnectionPrincipal,
  toolName: string,
  rawToolInput: Record<string, unknown>,
) {
  // The context-bootstrap tool runs before any operating context exists.
  if (toolName === CONTEXT_BOOTSTRAP_TOOL) {
    const result = await handleResolveProjectContext(supabase, connection, rawToolInput)
    const isError = isMcpErrorResult(result)
    return jsonRpcResponse(id, { content: [{ type: 'text', text: JSON.stringify(result) }], isError: !!isError })
  }

  const handler = toolHandlers[toolName]
  if (!handler) {
    return jsonRpcError(id, -32602, `Unknown tool: ${toolName}`)
  }

  // Every operational call must state whose Project it is acting for. One shared connection
  // serves every Project, so context is per-call and never inherited or cached (#319).
  const { context: rawContext, ...toolInputWithoutContext } = rawToolInput
  const parsed = parseProjectContext(rawContext)
  if (!parsed.ok) {
    return jsonRpcError(id, -32602, parsed.error)
  }

  const policy = assertToolAllowedInContext(toolName, parsed.context.contextKind)
  if (!policy.allowed) {
    return jsonRpcError(id, -32602, policy.error)
  }

  const resolved = await resolveOperatingContext(supabase, connection, parsed.context)
  if (!resolved.ok) {
    return jsonRpcError(id, -32602, resolved.error)
  }
  const staff = resolved.staff

  // In a client Project, pin every client-scoped call to that exact client.
  const scoped = resolveClientScopeForInput(staff.contextKind, staff.effectiveClientId, toolInputWithoutContext)
  if (!scoped.ok) {
    return jsonRpcError(id, -32602, scoped.error)
  }
  const toolInput = scoped.input

  const audit = buildAuditEnvelope(connection, parsed.context)

  const rawIdempotencyKey = toolInput.idempotency_key as string | undefined
  const isWrite = WRITE_TOOLS.has(toolName)

  if (isWrite && (!rawIdempotencyKey || typeof rawIdempotencyKey !== 'string' || rawIdempotencyKey.trim().length === 0)) {
    return jsonRpcError(id, -32602, 'Write tools require an idempotency_key.')
  }

  // ChatGPT sends readable idempotency keys; the DB/log path expects UUIDs. Hash to a
  // deterministic, caller+tool-scoped canonical UUID before any handler or RPC sees the key,
  // so retries are idempotent without forcing UUIDs on the model.
  let canonicalIdempotencyKey: string | undefined
  if (isWrite && rawIdempotencyKey) {
    canonicalIdempotencyKey = await deriveMcpIdempotencyKey(staff.profileId, toolName, rawIdempotencyKey.trim())
    toolInput.idempotency_key = canonicalIdempotencyKey
  }

  // #341 client-workspace writes replay through their own canonical per-client key, which returns
  // the ORIGINAL record ids. The generic log only knows a status, so for these tools an identical
  // repeat falls through to the handler instead of answering without the record. A reused key
  // with different input is still refused.
  let replayThroughCanonicalKey = false
  const operationalCreate = ['create_task', 'create_recurring_task', 'update_task', 'upsert_calendar_event'].includes(toolName)
  if (isWrite && canonicalIdempotencyKey) {
    const inputHash = ['submit_monthly_strategy_draft', 'amend_monthly_strategy_draft'].includes(toolName)
      ? await strategyMcpInputHash(toolInput) : await computeInputHash(toolInput)
    let existing: { duplicate: boolean; result?: unknown }
    try {
      existing = await checkIdempotency(staff.supabase, staff.profileId, toolName, canonicalIdempotencyKey, inputHash)
    } catch {
      return jsonRpcError(id, -32603, 'Write receipt lookup unavailable. No action was attempted; retry the same idempotency key.')
    }
    if (existing.duplicate) {
      const conflict = (existing.result as { status?: string } | undefined)?.status === 'conflict'
      const previousError = (existing.result as { status?: string } | undefined)?.status === 'error' || isMcpErrorResult(existing.result)
      if (toolName === 'update_video_tracker' && !conflict && !previousError) {
        const prior = existing.result as { id?: unknown; tracker_receipt?: { contract?: unknown; actor_id?: unknown; idempotency_key?: unknown; video_id?: unknown } }
        if (prior?.id !== toolInput.video_id || prior.tracker_receipt?.contract !== 'video_tracker_update_v1'
          || prior.tracker_receipt.actor_id !== staff.profileId || prior.tracker_receipt.idempotency_key !== canonicalIdempotencyKey
          || prior.tracker_receipt.video_id !== toolInput.video_id) return jsonRpcError(id, -32603, 'Tracker receipt is unverified. Read the saved video before any new write.')
      }
      if (toolName === 'register_existing_internal_video' && !conflict && !previousError
        && typeof (existing.result as { id?: unknown } | undefined)?.id !== 'string') {
        return jsonRpcError(id, -32603, 'Video tracking receipt has no original record ID. Read the Pipeline before any new write.')
      }
      if (GUIDELINE_WRITE_TOOLS.has(toolName) && !conflict && !previousError
        && !ownsGuidelineWriteReceipt(existing.result, toolName, staff.profileId, canonicalIdempotencyKey)) {
        const nextRead = typeof toolInput.content_run_id === 'string'
          ? { tool: 'list_content_guideline_videos', arguments: { content_run_id: toolInput.content_run_id } }
          : { tool: 'find_content_runs', arguments: staff.effectiveClientId ? { client_id: staff.effectiveClientId } : {} }
        return jsonRpcResponse(id, { content: [{ type: 'text', text: JSON.stringify({
          error: 'GUIDELINE_RECEIPT_UNVERIFIED',
          message: 'This request was recorded previously, but its old receipt has no verified original record. No change was repeated. Read the saved guideline before any new write; do not create a replacement blindly.',
          next_read: nextRead, _context: audit,
        }) }], isError: true })
      }
      if (['ensure_content_guideline', 'update_video_tracker'].includes(toolName) && previousError && !conflict) {
        // Retry the exact idempotent ensure against current canonical records.
        // A transient source failure must not trap staff in a cached error loop.
      } else if (operationalCreate && !conflict && !ownsOperationalReceipt(toolName, existing.result, { actorId: staff.profileId, key: canonicalIdempotencyKey })) {
        return jsonRpcError(id, -32603, 'Legacy operational receipt has no original record projection. Re-read before creating any replacement; do not retry with a new key blindly.')
      } else if (CANONICAL_RECEIPT_REPLAY_TOOLS.has(toolName) && !conflict) {
        replayThroughCanonicalKey = true
      } else {
        const repeatError = conflict || (existing.result as { status?: string } | undefined)?.status === 'error' || isMcpErrorResult(existing.result)
        return jsonRpcResponse(id, { content: [{ type: 'text', text: JSON.stringify({ ...(existing.result as object), _context: audit }) }], isError: repeatError })
      }
    }
  }

  let handlerCompleted = false
  try {
    let result = await handler(staff, toolInput)
    handlerCompleted = true
    const hasError = isMcpErrorResult(result)
    if (isWrite && canonicalIdempotencyKey && GUIDELINE_WRITE_TOOLS.has(toolName) && !hasError) {
      result = withGuidelineWriteReceipt(result, toolName, staff.profileId, canonicalIdempotencyKey)
    }

    if (isWrite && canonicalIdempotencyKey && !replayThroughCanonicalKey && !ownsOperationalReceipt(toolName, result) && !(operationalCreate && hasError)) {
      const inputHash = ['submit_monthly_strategy_draft', 'amend_monthly_strategy_draft'].includes(toolName)
        ? await strategyMcpInputHash(toolInput) : await computeInputHash(toolInput)
      await recordIdempotency(staff.supabase, staff.profileId, toolName, canonicalIdempotencyKey, inputHash, hasError ? 'error' : 'success', audit, result)
    }

    const isError = isMcpErrorResult(result)
    // Dual-principal audit on every call: communal connection principal + effective context.
    const payload = result && typeof result === 'object' && !Array.isArray(result)
      ? { ...(result as Record<string, unknown>), _context: audit }
      : { result, _context: audit }
    return jsonRpcResponse(id, {
      content: [{ type: 'text', text: JSON.stringify(payload) }],
      isError: !!isError,
    })
  } catch (err) {
    if (isWrite && canonicalIdempotencyKey && !operationalCreate && !handlerCompleted) {
      const inputHash = ['submit_monthly_strategy_draft', 'amend_monthly_strategy_draft'].includes(toolName)
        ? await strategyMcpInputHash(toolInput) : await computeInputHash(toolInput)
      try {
        await recordIdempotency(staff.supabase, staff.profileId, toolName, canonicalIdempotencyKey, inputHash, 'error', audit, { error: 'Tool execution failed. Read saved state before any new write.' })
      } catch { /* Preserve the MCP recovery response even if audit storage is unavailable. */ }
    }
    return jsonRpcError(id, -32603, `Tool execution failed: ${err instanceof Error ? err.message : String(err)}`)
  }
}

// ── HTTP Handler ────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  // Public OAuth discovery: RFC 9728 Protected Resource Metadata. Served WITHOUT a bearer
  // token so ChatGPT can learn which authorization server (Supabase Auth) protects this
  // MCP resource and where its Dynamic Client Registration endpoint lives. No tool access.
  const url = new URL(req.url)
  if (req.method === 'GET' && isProtectedResourceMetadataRequest(url.pathname)) {
    const urls = deriveMcpOAuthUrls(Deno.env.get('SUPABASE_URL'))
    if (!urls) return jsonResponse({ error: 'Server configuration error.' }, 500)
    return jsonResponse(buildProtectedResourceMetadata(urls), 200)
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'MCP requires POST.' }, 405)
  }

  // Authenticate before parsing JSON-RPC. The envelope is parsed once after the auth check
  // only so a rejected tools/call can preserve its request id in the MCP challenge body.
  const auth = await authenticateStaff(req)

  let body: Record<string, unknown> | null
  try {
    body = await req.json()
  } catch {
    body = null
  }

  if (!auth.ok) {
    // A rejected tools/call additionally gets the OpenAI-compatible MCP auth-challenge
    // result so ChatGPT surfaces the account-linking UI instead of a bare transport error.
    // Preserve the transport status and headers: rejected bearers remain HTTP 401 and keep
    // the canonical WWW-Authenticate challenge while the JSON-RPC body carries MCP `_meta`.
    if (auth.challenge && body && body.method === 'tools/call') {
      return authChallengeResponse(
        (body.id as string | number | null) ?? null,
        auth.challenge,
        auth.response,
      )
    }
    return auth.response
  }

  // Connection principal only — the communal admin account. The effective Project subject
  // is resolved per tool call from explicit context (#319).
  const { connection, supabase: connectionSupabase } = auth

  if (!body) {
    return jsonRpcError(null, -32700, 'Parse error.')
  }

  const { id, method, params } = body
  if (typeof method !== 'string') {
    return jsonRpcError(id as string | number | null ?? null, -32600, 'Invalid request.')
  }

  // Observability: record which method/tool was actually invoked. Names only - never
  // arguments, tokens or client data. This is what tells us whether a ChatGPT Project
  // genuinely called a client tool or only listed the catalogue.
  const invokedTool = method === 'tools/call'
    ? ((params as { name?: string } | undefined)?.name ?? 'unknown')
    : null
  console.log(`mcp method=${method}${invokedTool ? ` tool=${invokedTool}` : ''}`)

  switch (method) {
    case 'initialize':
      return handleInitialize(id as string | number | null)

    case 'notifications/initialized':
      return jsonResponse({})

    case 'tools/list':
      return handleToolsList(id as string | number | null)

    case 'tools/call': {
      const args = params as { name?: string; arguments?: Record<string, unknown> } | undefined
      if (!args?.name) {
        return jsonRpcError(id as string | number | null, -32602, 'Missing tool name.')
      }
      return handleToolsCall(id as string | number | null, connectionSupabase, connection, args.name, args.arguments ?? {})
    }

    case 'ping':
      return jsonRpcResponse(id as string | number | null, {})

    default:
      return jsonRpcError(id as string | number | null, -32601, `Method not found: ${method}`)
  }
})
