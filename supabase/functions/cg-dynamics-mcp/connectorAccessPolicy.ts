import { assertToolAllowedInContext, type ProjectContextKind } from './projectContext.ts'
import { CONNECTOR_FIRST_INSTRUCTIONS } from './toolCatalog.ts'
export { CONNECTOR_FIRST_INSTRUCTIONS }

export const CONNECTOR_ACCESS_VERSION = '2026-12-02.2'

/** Only definite provider authentication rejections should trigger app reauthorisation. */
export function isDefiniteTokenRejection(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const value = error as { status?: number; code?: string }
  // Supabase's documented codes take precedence over an ambiguous HTTP status.
  if (value.code) return ['bad_jwt', 'session_not_found', 'session_expired', 'user_not_found'].includes(value.code)
  return value.status === 401
}

interface ToolSummary {
  name: string
  annotations: { readOnlyHint: boolean }
}

/** Called only after real OAuth authentication/context resolution, never as proof of a grant. */
export function buildConnectorAccessPolicy(
  connectionRole: string,
  contextKind: ProjectContextKind,
  tools: readonly ToolSummary[],
) {
  const allowed = tools.filter(t => assertToolAllowedInContext(t.name, contextKind).allowed)
  return {
    policy_version: CONNECTOR_ACCESS_VERSION,
    connection_authenticated: true,
    connection_role: connectionRole,
    operating_context: contextKind,
    admin_context_active: connectionRole === 'admin' && contextKind === 'company_admin',
    website_login_required_for_connector: false,
    coverage: 'advertised_actions_only',
    catalog: {
      server_tool_count: tools.length,
      context_tool_count: allowed.length,
      tools: allowed.map(t => ({ name: t.name, read_only: t.annotations.readOnlyHint })),
    },
    instructions: [
      CONNECTOR_FIRST_INSTRUCTIONS.trim(),
      'The existing OAuth connection authenticates every action independently of Chrome cookies. A signed-out website does not mean the connector is disconnected.',
      'Use existing supported read/write actions and verify their saved IDs or receipts. Do not substitute task notes or direct SQL for a missing domain action.',
      'Compare this live catalog with tools actually callable in this session. If a listed action is missing locally, refresh the existing custom app metadata and use a fresh tool snapshot. Do not recreate the connection, copy tokens or request a website login to fix stale metadata.',
      'If a requested action is absent from the live catalog, report the exact missing connector capability for implementation. Never claim complete website/admin feature parity from this catalog.',
      'Only an actual connector OAuth authentication failure calls for the app connection to be reauthorised. Permission, validation, missing-workspace and stale-catalog errors are not website-login failures.',
      'Company-admin operations use the connected account\'s real admin/manager authority. Staff personal hours and preferences retain their staff identity; client-scoped work stays pinned to its client. This policy grants no new roles or permissions.',
      'Specific publication, provider consent, spending and destructive-action requirements remain attached to their actions; a general admin work request does not manufacture approval evidence.',
    ],
  }
}
