// Keep the first 512 characters useful on hosts that truncate MCP instructions.
export const CONNECTOR_FIRST_INSTRUCTIONS =
  'Use this authenticated CG Dynamics connector for Dynamics work; a Chrome website login is not required. For CA-authorised company operations resolve company_admin context on the existing admin connection. Keep personal staff work in its exact staff context. Read the live bootstrap before claiming an action is unavailable. A missing tool is a catalogue/implementation issue, not a request for CA to sign into the website. '

export type McpToolDependency = 'main' | '#241/#294' | '#305' | '#307' | '#313' | '#341' | '#361' | '#450'

export type JsonSchema = Readonly<Record<string, unknown>>

export interface CgDynamicsMcpTool {
  name: string
  title: string
  description: string
  inputSchema: JsonSchema
  annotations: {
    readOnlyHint: boolean
    destructiveHint: false
    openWorldHint: false
    idempotentHint?: boolean
  }
  dependency: McpToolDependency
  canonicalContract: string
}

// Per-tool OAuth declaration required by current OpenAI Plugins auth docs ("Triggering
// authentication UI"): every tool advertises the scheme even though the whole server shares
// one policy. Scopes stay narrowed to what Supabase Auth actually issues for this connector
// (#318) — deliberately no `openid` and no `offline_access`.
export const CG_DYNAMICS_MCP_SECURITY_SCHEMES = [
  { type: 'oauth2', scopes: ['email', 'profile'] },
] as const

const uuid = { type: 'string', format: 'uuid' }
const date = { type: 'string', format: 'date' }
const strategyMonth = {
  type: 'string', format: 'date', pattern: '^\\d{4}-(0[1-9]|1[0-2])-01$',
  description: 'First day of the current Johannesburg month or either of the next two months, YYYY-MM-01. November planning can include January across the year boundary. Past months, later months and YYYY-MM keys are not accepted.',
}
const idempotencyKeySchema = {
  type: 'string',
  minLength: 1,
  maxLength: 240,
  description: 'Caller-scoped idempotency key. Any non-empty string is accepted; retries with the same key and identical inputs return the original result without re-executing.',
}

/** Schema with no Project context — only the context-bootstrap tool uses this. */
const rawObjectSchema = (properties: JsonSchema, required: string[] = []): JsonSchema => ({
  type: 'object', properties, required, additionalProperties: false,
})

// #319: CG Production House shares ONE communal ChatGPT account and ONE OAuth connection
// (the company admin). The OAuth principal is therefore not the staff identity, so every
// operational call must state which Project it is acting for. Context is per call — never
// remembered server-side — so switching Projects can never reuse another Project's context.
const projectContextSchema: JsonSchema = {
  type: 'object',
  description:
    'Required. Which CG Project this call acts for. The single OAuth connection is the shared company admin account, so the effective staff/client subject must be stated explicitly on every call. Obtain the exact values from resolve_project_context and reuse them for every call in this Project.',
  properties: {
    context_kind: { enum: ['staff', 'client', 'company_admin'] },
    staff_profile_id: { ...uuid, description: 'Exact canonical staff profile id. Required when context_kind="staff".' },
    client_id: { ...uuid, description: 'Exact canonical client id. Required when context_kind="client".' },
  },
  required: ['context_kind'],
  additionalProperties: false,
}

/** Every operational tool carries the required Project context. */
const objectSchema = (properties: JsonSchema, required: string[] = []): JsonSchema => ({
  type: 'object',
  properties: { ...properties, context: projectContextSchema },
  required: [...required, 'context'],
  additionalProperties: false,
})

const GUIDELINE_SHARING_TOOLS: readonly CgDynamicsMcpTool[] = [
  {
    name: 'publish_content_guideline', title: 'Publish guideline and get client review link',
    description: 'When staff asks to publish a saved Content Guideline, make it client-ready, or produce the official link to send the client, use this action for its exact Content Run. Validates every saved script, publishes a client-safe snapshot and returns client_share_url with the client name. The client opens it without signing in. Later draft edits do not change the shared snapshot until published again. This is publication FOR REVIEW, not client approval, and never sends a message or changes posts/calendar. Return client_share_url, never an /admin/ link. Read get_content_guideline_share to verify the current link.',
    inputSchema: objectSchema({ content_run_id: uuid, idempotency_key: idempotencyKeySchema }, ['content_run_id','idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#450', canonicalContract: 'manage_content_guideline_share_as_actor: exact-client publication snapshot and revocable public link',
  },
  {
    name: 'get_content_guideline_share', title: 'Get the client guideline link',
    description: 'Read the active client_share_url for one exact Content Run guideline. This is the client-facing, no-login review link, distinct from staff guideline_url. Missing/revoked links are explicit. If staff requested a client-ready link and none exists, use publish_content_guideline; do not send an admin URL or tell staff to publish manually. No client approval is implied.',
    inputSchema: objectSchema({ content_run_id: uuid }, ['content_run_id']),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: '#450', canonicalContract: 'manage_content_guideline_share_as_actor get: read-only exact-client share state',
  },
  {
    name: 'revoke_content_guideline_share', title: 'Revoke the public guideline link',
    description: 'On explicit staff request, revoke the no-login client review link for one exact Content Run. Preserves videos, client approvals, Client Schedule and the signed-in portal. A later publication issues a new link; the revoked link stays unusable.',
    inputSchema: objectSchema({ content_run_id: uuid, idempotency_key: idempotencyKeySchema }, ['content_run_id','idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#450', canonicalContract: 'manage_content_guideline_share_as_actor revoke: retained audit and source content',
  },
]

const VIDEO_TRACKER_TOOLS: readonly CgDynamicsMcpTool[] = [
  {
    name: 'list_video_tracker', title: 'Read canonical video tracker',
    description: 'Read the existing Video Pipeline for one exact client, optionally month YYYY-MM or video_id. Returns saved video IDs, current status, editor, updated_at revision and available workflow actions. Internal staff/client/company Projects supported with current permissions; ordinary staff see only their assigned edits. A client Project is pinned to its own client. Page with offset; no empty-success fallback on failed reads. Use this before updating; never use raw SQL or a parallel notes tracker.',
    inputSchema: objectSchema({ client_id: uuid, video_id: uuid, month: { type: 'string', pattern: '^\\d{4}-(0[1-9]|1[0-2])$' }, offset: { type: 'integer', minimum: 0, maximum: 100000 } }, ['client_id']),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: 'main', canonicalContract: 'canonical content_guide_ideas Video Pipeline, scoped by current actor/client',
  },
  {
    name: 'update_video_tracker', title: 'Update video progress or editor',
    description: 'Update ONE existing canonical video after explicit staff direction; first read list_video_tracker and copy its exact client/video IDs and updated_at. Uses the same production transitions as the UI, with optimistic concurrency and independent readback. Managers can assign an exact active editor, approve internal review, or reconcile_internal_progress for work genuinely completed/reviewed outside Dynamics; supply the confirmed internal production_status and evidence_note without inventing intermediate activity. Ordinary staff update only their assigned edits and cannot approve or reassign. Internal ready_for_client is NOT client approval. Client approval needs its distinct workflow and evidence. No public publishing, file movement, calendar or schedule changes. Reuse the same idempotency_key. A lost response is unverified: reread the same video before retrying, never overwrite a newer version. Missing films use register_existing_internal_video with actual export identity/hash, not a duplicate task or fake guideline.',
    inputSchema: objectSchema({ client_id: uuid, video_id: uuid, expected_updated_at: { type: 'string', format: 'date-time' },
      action: { enum: ['assign_editor','reconcile_internal_progress','mark_shot','mark_footage_uploaded','start_editing','send_to_internal_review','request_internal_changes','approve_internal','resume_editing','mark_sent_to_client','request_client_changes','mark_client_approved'] },
      production_status: { enum: ['not_shot','shot','ready_to_edit','editing','internal_review','internal_changes','ready_for_client'] },
      editor_profile_id: uuid, evidence_note: { type: 'string', minLength: 5, maxLength: 2000 },
      footage_url: { type: 'string', format: 'uri' }, client_approval_url: { type: 'string', format: 'uri' }, idempotency_key: idempotencyKeySchema,
    }, ['client_id','video_id','expected_updated_at','action','evidence_note','idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: 'main', canonicalContract: 'content_guide_ideas + shared applyVideoTransition + saved MCP result receipt',
  },
]

export const CG_DYNAMICS_MCP_TOOLS: readonly CgDynamicsMcpTool[] = [
  {
    name: 'resolve_project_context', title: 'Resolve this Project\'s context',
    description: 'Resolve the exact canonical CG Project context for this chat (one staff member, one client, or explicit company admin) and return it to carry on every later tool call. Call this first in a fresh Project chat. Accepts an exact canonical id, or an exact-equality name that matches exactly one active record — never a fuzzy or partial match.',
    inputSchema: rawObjectSchema({
      context_kind: { enum: ['staff', 'client', 'company_admin'] },
      staff_profile_id: uuid,
      staff_full_name: { type: 'string', description: 'Exact full name of an active staff profile. Exact equality only.' },
      client_id: uuid,
      client_name: { type: 'string', description: 'Exact canonical client name. Exact equality only; never fuzzy-matched.' },
    }, ['context_kind']),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: 'main', canonicalContract: 'profiles + clients canonical registry (#319)',
  },
  {
    name: 'register_existing_internal_video', title: 'Track an existing internal video (admin)',
    description: 'Company-admin only. Register ONE genuinely existing private edit or internal delivery in the canonical Video Pipeline using its exact active client, release month, actual filename/stable identity, full SHA-256, revision, responsible editor and handoff evidence. Read complete client history including archived films first. Reuses staff Pipeline registration and duplicate/readback guards. A verified local export may be tracked with source_device/source_path while online filing is pending; never put a local path in media_url. Does not create a shoot, guideline, schedule slot, file copy, approval or publication. Existing matches must be reconciled, never overwritten or duplicated.',
    inputSchema: objectSchema({
      client_id: uuid, month: { type: 'string', pattern: '^\\d{4}-(0[1-9]|1[0-2])$' },
      title: { type: 'string' }, identity: { type: 'string', description: 'Actual stable MP4 stem, uppercase without revision/extension. Preserve existing legacy naming.' },
      filename: { type: 'string' }, sha256: { type: 'string', pattern: '^[a-fA-F0-9]{64}$' },
      revision: { type: 'string' }, editor_name: { type: 'string' },
      media_url: { type: 'string', description: 'Exact ordinary HTTPS private media/package link, if already filed.' },
      source_device: { type: 'string', description: 'Exact verified workstation when the internal export has not been filed online.' },
      source_path: { type: 'string', description: 'Exact existing Windows MP4 path on that workstation. Private evidence text only.' },
      evidence_url: { type: 'string', description: 'Ordinary HTTPS reference to the existing handoff/project evidence.' },
      evidence: { type: 'string', description: 'Source, delivery date, recipient, revision/hash verification and what remains unverified.' },
      evidence_kind: { enum: ['private_edit', 'internal_delivery'] }, idempotency_key: idempotencyKeySchema,
    }, ['client_id', 'month', 'title', 'identity', 'filename', 'sha256', 'revision', 'editor_name', 'evidence_url', 'evidence', 'evidence_kind', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: 'main', canonicalContract: 'content_guide_ideas + existingVideoRegistration canonical staff Pipeline contract; no schedule/approval/publication',
  },
  {
    name: 'get_microsoft_sync_status', title: 'Get Microsoft sync status',
    description: 'Read the current collection lifecycle (active/paused/complete/unverified) plus latest Microsoft to Dynamics reconciliation health, status, source completeness and freshness. Active collection is separate from a fresh or fully reconciled mirror. Call this BEFORE relying on Dynamics task/calendar mirrors in a daily brief; never assume a scheduled job ran. Read-only: it reports state and triggers nothing.',
    inputSchema: objectSchema({ history_limit: { type: 'integer', minimum: 1, maximum: 20 }, freshness_threshold_minutes: { type: 'integer', minimum: 1 } }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: 'main', canonicalContract: 'microsoft_sync_runs canonical reconciliation history (#325)',
  },
    {
      name: 'read_microsoft_schedule_source', title: 'Read captured Microsoft schedule evidence (admin)',
      description: 'Company-admin-only read of an exact finished run\'s existing captured Client Schedule source. No Graph refresh or job stamp. Returns at most50 privacy-safe, exact-active-client numbered slot references per page; historical/unresolved entries are held, never current work. Follow next_offset with BOTH returned source_revision and directory_revision, unchanged run_id/source_id. Page-only coverage; no package/date/publication inference, no sync/apply.',
      inputSchema: objectSchema({ run_id: uuid, source_id: { type: 'string', minLength: 1, maxLength: 512 }, offset: { type: 'integer', minimum: 0, maximum: 100000 }, source_revision: { type: 'string', pattern: '^[a-f0-9]{32}$' }, directory_revision: { type: 'string', pattern: '^[a-f0-9]{64}$' } }, ['run_id', 'source_id']),
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
      dependency: 'main', canonicalContract: 'Existing run.preview_job_id -> captured microsoft_sync_job_sources; prepared service-only read RPC required (#325)',
    },
  {
    name: 'list_company_tasks', title: 'List company-wide tasks (admin audit)',
    description: 'Company-wide read-only Planner task inventory for reconciliation audit. Requires an explicit company_admin Project context. Returns active/completed/archived/source-removed states, assigned staff, and durable Microsoft plan/task identity plus sync freshness so mirrors are reconciled by ID, never by title. Performs no cleanup.',
    inputSchema: objectSchema({
      state: { enum: ['active', 'completed', 'archived', 'source_removed', 'all'] },
      assigned_to_name: { type: 'string' },
      microsoft_plan_id: { type: 'string' },
      limit: { type: 'integer', minimum: 1, maximum: 200 },
      offset: { type: 'integer', minimum: 0 },
    }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: 'main', canonicalContract: 'planner_tasks + phase-15a/17a Microsoft source tracking (#325)',
  },
  {
    name: 'list_company_recurring_tasks', title: 'List company-wide recurring templates (admin audit)',
    description: 'Company-wide read-only inventory of Dynamics recurring task templates with ownership and source classification, so legitimate Dynamics-only recurrence is distinguishable from Microsoft-backed recurrence. Requires an explicit company_admin Project context. Performs no cleanup.',
    inputSchema: objectSchema({
      assigned_to_name: { type: 'string' },
      include_archived: { type: 'boolean' },
      limit: { type: 'integer', minimum: 1, maximum: 200 },
      offset: { type: 'integer', minimum: 0 },
    }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: 'main', canonicalContract: 'planner_tasks recurrence templates (#325)',
  },
  {
    name: 'run_microsoft_sync', title: 'Run Microsoft reconciliation',
    description: 'Company-admin only. Runs the EXISTING durable Microsoft reconciliation PREVIEW job (job_start then bounded job_process units), returning IN_PROGRESS while safely collecting, or PASS/DEGRADED/FAIL after the bounded preview step. Each call processes at most four source units; continue the same job_id. Per-source completeness is explicit. It fetches Microsoft truth but does not claim Dynamics mirrors were applied or fresh. It cannot auto-apply Client Schedule/monthly_deliverables decisions and never changes MASTER CLIENT TO DO or protected Client Socials plans. If unfinished, call again with the returned job_id.',
    inputSchema: objectSchema({
      job_id: { type: 'string', description: 'Resume an in-flight job returned by a previous call.' },
      range_start: { type: 'string' }, range_end: { type: 'string' },
      max_steps: { type: 'integer', minimum: 1, maximum: 40 },
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    dependency: 'main', canonicalContract: 'microsoft-transition-sync durable job architecture (#325)',
  },
  {
    name: 'get_provider_health', title: 'Get provider health',
    description: 'Company-admin only. Read provider connection status. Meta grades exact mapped-platform checkpoints; TikTok grades exact-account refresh evidence, coverage, completeness and pending token refresh. A connection alone cannot PASS failed/partial/stale/unavailable reporting. Google Ads connection status alone does not verify campaign/report freshness: use get_google_ads_audit for exact-client evidence. Read-only: no OAuth, permission, secret, account-mapping or publishing change. Unreadable evidence is UNKNOWN, never a confirmed empty state.',
    inputSchema: objectSchema({
      providers: { type: 'array', items: { enum: ['meta', 'google_ads', 'tiktok'] } },
      client_id: { ...uuid, description: 'Optional exact client mapping to inspect. Required for a targeted TikTok health check; omit for company-wide TikTok mapping inventory.' },
    }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: 'main', canonicalContract: 'meta/google-ads/tiktok connection-status functions (#325)',
  },
  {
    name: 'get_google_ads_audit', title: 'Read exact-client Google Ads audit',
    description: 'Company-admin only. Read canonical stored Google Ads V2 account mapping, sync freshness, campaign daily facts and timestamped observed settings for one exact Dynamics client UUID and explicit account-local date range. A covering account sync with no mapped-campaign daily rows is no_campaign_rows, not available or verified zero activity. No live provider request or mutation. Missing audit surfaces are explicit.',
    inputSchema: objectSchema({ client_id: uuid, start_date: date, end_date: date }, ['client_id', 'start_date', 'end_date']),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: 'main', canonicalContract: 'google_ads_accounts + exact dedicated/shared links + google_ads_campaign_daily_metrics + google_ads_sync_runs (#237/#435)',
  },
  {
    name: 'run_provider_sync', title: 'Run routine provider sync',
    description: 'Company-admin only. Targeted routine sync for ONE already-authorised, already-mapped provider account via its existing sync function. Refuses to run when the provider is not already connected. Never authorises an account, changes mappings or permissions, or publishes.',
    inputSchema: objectSchema({
      provider: { enum: ['meta', 'google_ads', 'tiktok'] },
      client_id: uuid,
      month: { type: 'string', pattern: '^\\d{4}-\\d{2}$', description: 'Meta completed month (YYYY-MM).' },
      start_date: date,
      end_date: date,
      period_month: { type: 'string', pattern: '^\\d{4}-\\d{2}$', description: 'TikTok reporting month (YYYY-MM).' },
    }, ['provider', 'client_id']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    dependency: 'main', canonicalContract: 'meta-sync / google-ads-sync / tiktok-sync (#325)',
  },
  {
    name: 'find_content_runs', title: 'Find Content Runs',
    description: 'Find exact Content Runs by date, date range, client, CG Calendar event or monthly deliverable, and return the linked canonical Content Guideline, ordered videos, Client Schedule linkage counts, OneDrive readiness and upload status. Available in internal client Projects, automatically pinned to that exact client; no staff-context switch is needed for guideline discovery. Lets Morning Ops and Franco EOD work without guessing a Content Run ID. With an exact client and date filters, saved undated guidelines are returned separately in undated_preparations; they are not bookings or date matches. Inspect these before concluding no guideline exists. Use get_content_guideline_share for an existing client review link; no booked shoot is required. Read-only; raw OneDrive drive/item identifiers and URLs are never returned. Returns guideline_url for the exact saved document and, when resolved, content_run_url. When asked for the Dynamics link, return guideline_url as a clickable staff review link (staff sign-in required); never invent URLs or present a draft as client-published. Read list_content_guideline_videos after edits to verify saved content.',
    inputSchema: objectSchema({
      client_id: uuid, run_date: date, from: date, to: date,
      calendar_event_id: uuid, deliverable_id: uuid,
      limit: { type: 'integer', minimum: 1, maximum: 25 },
    }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: '#313', canonicalContract: 'content_runs + content_guidelines + content_guide_ideas + content_run_onedrive_folders (#325)',
  },
  {
    name: 'link_content_run_deliverables', title: 'Link Content Run to deliverables',
    description: 'Internal Assistant-owned linkage: resolves Content Run -> its one canonical Content Guideline -> ordered videos -> exact SAME-CLIENT monthly deliverables using canonical month/video-number or a unique exact title/code match. Staff confirm only real-world shoot facts and are never asked to choose IDs. Defaults to dry_run. Cross-client, already-claimed and ambiguous candidates fail closed. Client Schedule rows are read-only.',
    inputSchema: objectSchema({
      content_run_id: uuid,
      dry_run: { type: 'boolean', description: 'Default true. Set false to apply the resolved plan.' },
      idempotency_key: idempotencyKeySchema,
    }, ['content_run_id', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#313', canonicalContract: 'content_guide_ideas.deliverable_id same-client linkage (#325)',
  },
  {
    name: 'upsert_calendar_event', title: 'Create/update/cancel a CG Calendar event',
    description: 'Create, update or cancel the exact requested operational CG Calendar event. For intentionally Dynamics-native work set sync_intent=dynamics_only: no Microsoft identity/write/freshness is claimed. This cannot detach or edit an Outlook-linked event. Default coexistence preserves the existing dual-write outcome contract: explicit outlook_write_succeeded=false means PARTIAL SYNC. Match existing records by exact event_id or complete Outlook calendar/event identity, never title. Client Schedule is separate and never written here.',
    inputSchema: objectSchema({
      action: { enum: ['create', 'update', 'cancel'] },
      sync_intent: { enum: ['coexistence', 'dynamics_only'], description: 'Default coexistence requires explicit Outlook outcome. Dynamics-only is explicit native work, not a global cutover or fallback for a linked Outlook item.' },
      event_id: uuid,
      microsoft_event_id: { type: 'string' }, microsoft_calendar_id: { type: 'string' },
      title: { type: 'string' },
      event_type: { enum: ['meeting', 'shoot', 'content_run', 'client_event', 'internal', 'deadline'] },
      start_at: { type: 'string' }, end_at: { type: 'string' }, all_day: { type: 'boolean' },
      location: { type: 'string' }, notes: { type: 'string' }, assigned_to_name: { type: 'string' },
      client_id: uuid, client_name: { type: 'string' },
      status: { enum: ['planned', 'confirmed', 'completed', 'cancelled'] },
      outlook_write_succeeded: { type: 'boolean', description: 'Required for coexistence; omit for explicit Dynamics-only work. False records PARTIAL SYNC; true requires a complete durable Outlook calendar/event identity.' },
      idempotency_key: idempotencyKeySchema,
    }, ['action', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: 'main', canonicalContract: 'company_calendar_events CG Calendar truth + durable Outlook identity (#325)',
  },
  {
    name: 'get_my_day', title: 'Get my day',
    description: 'Read current priorities for the exact authenticated active staff profile from the canonical Work, Calendar and Client Schedule authorities.',
    inputSchema: objectSchema({}), annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: 'main', canonicalContract: 'src/lib/workforceMyDay.ts#getMyDayContext',
  },
  {
    name: 'list_my_tasks', title: 'List my tasks',
    description: 'List canonical active Planner tasks assigned to the exact authenticated staff profile. Never infer an owner from a name or Project.',
    inputSchema: objectSchema({ status: { type: 'string' }, due_before: date }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: 'main', canonicalContract: 'planner_tasks + canonical active-task and assignment views',
  },
  {
    name: 'get_task', title: 'Get task',
    description: 'Read one exact canonical task if current Dynamics permissions allow it.',
    inputSchema: objectSchema({ task_id: uuid }, ['task_id']),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: 'main', canonicalContract: 'planner task visibility/RLS',
  },
  {
    name: 'list_my_calendar', title: 'List my calendar',
    description: 'Read operational CG Calendar events overlapping inclusive Johannesburg-local dates. Excludes cancelled, superseded and source-removed rows. At most 50 events per page: follow pagination.next_offset as offset with unchanged dates until has_more=false. Failed reads have unknown coverage. Never includes Client Schedule.',
    inputSchema: objectSchema({ from: date, to: date, offset: { type: 'integer', minimum: 0, maximum: 100000 } }, ['from', 'to']),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: 'main', canonicalContract: 'src/lib/companyCalendar.ts',
  },
  {
    name: 'list_client_schedule', title: 'List Client Schedule',
    description: 'Read authorised Client Schedule rows by scheduled_date, separate from CG Calendar. Returns at most 50 per page: follow pagination.next_offset as offset with the same dates/client until has_more=false. Missing/failed reads have unknown coverage. Undated and legacy due-date-only work are not included; no total or full monthly plan is implied.',
    inputSchema: objectSchema({ from: date, to: date, client_id: uuid, offset: { type: 'integer', minimum: 0, maximum: 100000, description: 'Start at 0; then use the preceding pagination.next_offset with unchanged dates/client. Narrow the date range if continuation_blocked is set.' } }, ['from', 'to']),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: 'main', canonicalContract: 'monthly_deliverables visibility/RLS',
  },
  {
    name: 'get_client_context', title: 'Get exact client context',
    description: 'Retrieve the ready exact-client guide and recorded updates; never fall back to a sibling or national brand. For a monthly strategy, use get_monthly_strategy_brief in company_admin context too: this tool alone does NOT include canonical package, report findings or draft state.',
    inputSchema: objectSchema({ client_id: uuid, task_type: { enum: ['caption','content_idea','script','image_edit','factual_lookup','strategy','general'] }, scope_key: { type: 'string' }, supplied_context: { type: 'string', maxLength: 4000 } }, ['client_id','task_type']),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: '#241/#294', canonicalContract: 'supabase/functions/get-client-context',
  },
  {
    name: 'list_monthly_strategy_clients', title: 'List exact strategy clients',
    description: 'Company-admin only. Page through active canonical clients by exact ID for a weekly strategy pass; has_more/next_after_client_id make fleet coverage explicit. This does not imply each client has enough approved evidence for a strategy.',
    inputSchema: objectSchema({ after_client_id: uuid, limit: { type: 'integer', minimum: 1, maximum: 100 } }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: 'main', canonicalContract: 'clients active exact-ID registry + #391 monthly strategy',
  },
  {
    name: 'get_monthly_strategy_brief', title: 'Get monthly strategy evidence',
    description: 'Company-admin only. Read one exact client and the current month or either of the next two months: confirmed package, prior published findings, incorporated notes, ready client guide, approved research, dated opportunities, current draft/version, source windows and blockers. Future planning does not establish future facts or approval. No generic substitute. Use its evidence_fingerprint and citations for submit_monthly_strategy_draft (gap filling), or amend_monthly_strategy_draft only for explicitly requested exact-field editorial changes. Read-only and no model/provider call.',
    inputSchema: objectSchema({ client_id: uuid, strategy_month: strategyMonth }, ['client_id', 'strategy_month']),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: 'main', canonicalContract: '#391/#731 prepareDraft + monthly_client_strategies exact-client read',
  },
  {
    name: 'submit_monthly_strategy_draft', title: 'Save cited monthly strategy draft',
    description: 'Company-admin only. Validate a ChatGPT-authored proposal against the fresh exact-client/month brief, confirmed formats and cited source IDs; save ONLY an unpublished canonical draft through the existing version-fenced audited strategy RPC. Never approve/publish or overwrite staff wording. A changed source/version returns a conflict. Call after get_monthly_strategy_brief; do not promise a client-visible result.',
    inputSchema: objectSchema({
      client_id: uuid, strategy_month: strategyMonth,
      evidence_fingerprint: { type: 'string', pattern: '^[a-f0-9]{64}$' },
      expected_version: { type: ['integer', 'null'], minimum: 1, description: 'Canonical draft version from brief; null only when no row exists.' },
      proposal: {
        type: 'object', additionalProperties: false,
        properties: {
          clientId: uuid, strategyMonth,
          sourceIds: { type: 'array', minItems: 1, items: { type: 'string' } },
          goldStandard: { type: 'object', description: 'All ten client-facing fields are required; each must be 20–1200 cleaned characters. Put citations only in sourceIds, never internal IDs or evidence-system jargon in this copy.', additionalProperties: { type: 'string', minLength: 20, maxLength: 1200 } },
          actionPlan: { type: 'object', description: 'Use only confirmed format keys. Each item must be 12–300 cleaned characters; keep concepts concise and actionable. Each format accepts up to six concepts by default; when a verified monthly package quantity is higher, it accepts up to that quantity, capped at 24. Do not promise extra deliverables.', additionalProperties: { type: 'array', items: { type: 'string', minLength: 12, maxLength: 300 } } },
        },
        required: ['clientId', 'strategyMonth', 'sourceIds', 'goldStandard', 'actionPlan'],
      },
      idempotency_key: idempotencyKeySchema,
    }, ['client_id', 'strategy_month', 'evidence_fingerprint', 'expected_version', 'proposal', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: 'main', canonicalContract: '#391 seed_monthly_client_strategy / #731 propose_monthly_client_strategy_generation guarded RPC',
  },
  {
    name: 'amend_monthly_strategy_draft', title: 'Amend exact reviewed strategy fields',
    description: 'Company-admin only, on explicit staff request. Amend selected fields of an EXISTING unpublished draft for the current month or either of the next two months, comparing the exact original field values and fresh brief version/source fingerprint. Unlike automatic gap filling this is an intentional audited staff amendment. Use only existing cited research and preserve all unselected staff wording. Refreshes verified canonical source receipts while preserving unrelated seed history. For an explicitly requested provenance-only refresh, compare one exact current field with an identical replacement; changed_fields is empty and context_refreshed confirms the receipt update. If neither content nor provenance changed, no write occurs. Changed fields/sources/versions refuse the write. Never approve/publish or change scope, quantities, dates, calendar, packages or permissions. Read back changed fields and provenance after saving.',
    inputSchema: objectSchema({
      client_id: uuid, strategy_month: strategyMonth,
      evidence_fingerprint: { type: 'string', pattern: '^[a-f0-9]{64}$' },
      expected_version: { type: 'integer', minimum: 1 },
      source_ids: { type: 'array', minItems: 1, maxItems: 25, items: { type: 'string' }, description: 'Exact source IDs from the fresh monthly strategy brief.' },
      changes: { type: 'array', minItems: 1, maxItems: 20, items: {
        type: 'object', additionalProperties: false,
        properties: {
          path: { type: 'string', enum: [
            'goldStandard.objective', 'goldStandard.audienceAndIntent', 'goldStandard.coreMessage',
            'goldStandard.formatsAndRationale', 'goldStandard.testAndChange', 'goldStandard.pillarsAndHooks',
            'goldStandard.mustAvoid', 'goldStandard.channelIntegration', 'goldStandard.successSignals', 'goldStandard.nextMonthGamePlan',
            'actionPlan.professional_video.items', 'actionPlan.reels.items', 'actionPlan.photo_content.items',
            'actionPlan.design_poster.items', 'actionPlan.animated_poster.items', 'actionPlan.campaign_recommendation.items',
          ] },
          expected: { anyOf: [{ type: 'string', maxLength: 12000 }, { type: 'array', maxItems: 24, items: { type: 'string', maxLength: 3000 } }], description: 'Exact current full text or complete concept array. Never a substring or normalized paraphrase.' },
          replacement: { anyOf: [{ type: 'string', maxLength: 12000 }, { type: 'array', maxItems: 24, items: { type: 'string', maxLength: 3000 } }], description: 'Replacement field only. Gold text must meet 20–1200 cleaned characters; concepts 12–300 each, within confirmed scope. Preserve unchanged array items.' },
        }, required: ['path', 'expected', 'replacement'],
      } },
      idempotency_key: idempotencyKeySchema,
    }, ['client_id', 'strategy_month', 'evidence_fingerprint', 'expected_version', 'source_ids', 'changes', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: 'main', canonicalContract: '#731 explicit staff editorial changes through existing amend_monthly_client_strategy_with_context audited RPC',
  },
  {
    name: 'list_assignable_staff', title: 'List assignable CG staff',
    description: 'Read the active CG staff directory for assigning work: exact profile_id, full name and role only — never email, phone, pay or any other profile data. Use it to turn a name such as "Sydney" into one exact assignee_profile_id before create_client_followup_task or record_client_request. Reading or assigning never changes who is acting.',
    inputSchema: objectSchema({ query: { type: 'string', maxLength: 80, description: 'Optional case-insensitive name fragment.' } }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: '#341', canonicalContract: 'profiles (active workforce roles) — id, full_name, role only',
  },
  {
    name: 'record_client_request', title: 'Record a client request',
    description: 'Client Project only (#341). Record one real request from THIS exact client as a canonical Dynamics client request (Operations board, Client Requests bucket, priority client_request). The client always comes from the Project context, never from input. Optionally assign one exact active staff member (assignee_profile_id from list_assignable_staff); the assignee is the target, not the caller, and gains no permissions. Give a due date only when one was explicitly stated — never invent one. If the request changes the Client Schedule, pass schedule_change to create a PENDING proposal for admin approval: monthly_deliverables is never edited here. Only say "recorded" after this returns a task id.',
    inputSchema: objectSchema({
      title: { type: 'string', minLength: 1, maxLength: 240 },
      notes: { type: 'string', maxLength: 4000 },
      due_date: date,
      assignee_profile_id: uuid,
      assignee_name: { type: 'string', maxLength: 120, description: 'Exact full name; prefer assignee_profile_id.' },
      schedule_change: {
        type: 'object',
        description: 'Optional Client Schedule change the request implies. Creates a pending proposal for admin approval only.',
        properties: { deliverable_id: uuid, change: { type: 'object' }, reason: { type: 'string', maxLength: 4000 } },
        required: ['deliverable_id', 'change'],
        additionalProperties: false,
      },
      meeting_reference: { type: 'string', maxLength: 240 },
      idempotency_key: idempotencyKeySchema,
    }, ['title', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#341', canonicalContract: 'record_client_workspace_task RPC -> planner_tasks client request + client_schedule_change_requests proposal',
  },
  {
    name: 'create_client_followup_task', title: 'Create a client follow-up task',
    description: 'Client Project only (#341). Create one follow-up task for THIS exact client and assign it to one exact active CG staff member (assignee_profile_id from list_assignable_staff). The assignee is the target of the task, not the caller, and gains no permissions; this never acts as that staff member. A due date is used only when explicitly given — never invented. #325: content/package workflow follow-ups may stay Dynamics-only (microsoft_write="not_requested"). For a normal Microsoft-backed operational task, create it in Planner first, then pass microsoft_write="succeeded" with its microsoft_task_id and microsoft_plan_id so Dynamics links that same task by durable id; pass "failed" when the Planner write failed, which records PARTIAL SYNC. Never create tasks in MASTER CLIENT TO DO or Client Socials. Only say "created/assigned" after this returns a task id.',
    inputSchema: objectSchema({
      title: { type: 'string', minLength: 1, maxLength: 240 },
      notes: { type: 'string', maxLength: 4000 },
      due_date: date,
      assignee_profile_id: uuid,
      assignee_name: { type: 'string', maxLength: 120, description: 'Exact full name; prefer assignee_profile_id.' },
      microsoft_write: { enum: ['not_requested', 'succeeded', 'failed'], description: 'Required evidence of the Planner side of this follow-up.' },
      microsoft_task_id: { type: 'string' },
      microsoft_plan_id: { type: 'string' },
      microsoft_bucket_id: { type: 'string' },
      meeting_reference: { type: 'string', maxLength: 240 },
      idempotency_key: idempotencyKeySchema,
    }, ['title', 'microsoft_write', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#341', canonicalContract: 'record_client_workspace_task RPC -> planner_tasks + canonical assignee projection (#325 durable Planner linkage)',
  },
  {
    name: 'record_client_update', title: 'Record a client update',
    description: 'Client Project only (#341). Persist durable post-meeting or content-direction intelligence for THIS exact client as an append-only record with provenance — never a rewrite of the client guide. meeting_outcome also creates a canonical meeting debrief. Link the follow-up task ids created for this client. Recorded updates are returned by get_client_context under recorded_client_updates until they are reviewed into the client guide. Only say "recorded" after this returns an update id.',
    inputSchema: objectSchema({
      update_kind: { enum: ['content_direction', 'meeting_outcome', 'client_preference', 'client_fact'] },
      title: { type: 'string', minLength: 1, maxLength: 240 },
      body: { type: 'string', minLength: 1, maxLength: 8000 },
      decisions: { type: 'array', maxItems: 20, items: { type: 'string', maxLength: 500 } },
      unresolved: { type: 'array', maxItems: 20, items: { type: 'string', maxLength: 500 } },
      linked_task_ids: { type: 'array', maxItems: 20, items: uuid },
      meeting_title: { type: 'string', maxLength: 240 },
      meeting_date: date,
      calendar_event_id: uuid,
      idempotency_key: idempotencyKeySchema,
    }, ['update_kind', 'title', 'body', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#341', canonicalContract: 'record_client_workspace_update RPC -> client_context_updates (append-only) + meeting_debriefs',
  },
  {
    name: 'list_my_leads', title: 'List my leads',
    description: 'List leads owned by the exact authenticated staff profile, subject to canonical manager visibility.',
    inputSchema: objectSchema({ stage: { type: 'string' } }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: '#305', canonicalContract: 'business_development_leads RLS/service',
  },
  {
    name: 'get_lead', title: 'Get lead',
    description: 'Read one exact lead only when canonical owner/manager policy permits it.',
    inputSchema: objectSchema({ lead_id: uuid }, ['lead_id']),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: '#305', canonicalContract: 'business_development_leads RLS/service',
  },
  {
    name: 'create_task', title: 'Create task',
    description: 'Create one canonical Dynamics task through the audited CG Assistant action. The task is assigned to you unless assignee_name names another active staff member, which only a manager may do. Repeated calls require a caller-scoped idempotency key.',
    inputSchema: objectSchema({ title: { type: 'string', minLength: 1, maxLength: 240 }, assignee_name: { type: 'string' }, due_date: date, client_id: uuid, notes: { type: 'string', maxLength: 4000 }, idempotency_key: idempotencyKeySchema }, ['title','idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: 'main', canonicalContract: 'create_assistant_task RPC',
  },
  {
    name: 'update_task', title: 'Update task',
    description: 'Update one exact Dynamics-native task through existing audited actor/assignment RPCs: start, complete, reopen, block, comment, due date or assign/reassign. Assignment requires one exact active assignee_name and manager authority. Archived/removed work is refused. Linked Microsoft tasks require the exact Microsoft change and reconciliation during coexistence; never change only the mirror.',
    inputSchema: objectSchema({ task_id: uuid, action: { enum: ['due','complete','reopen','start','block','comment','assign','reassign'] }, assignee_name: { type: 'string', minLength: 1, maxLength: 200 }, due_date: date, note: { type: 'string', maxLength: 4000 }, idempotency_key: idempotencyKeySchema }, ['task_id','action','idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: 'main', canonicalContract: 'update_assistant_task + update_planner_task_status audited explicit-actor RPCs',
  },
  {
    name: 'update_lead', title: 'Update lead',
    description: 'Update one owned/managed lead state, qualification, last or next action, or follow-up date through the canonical lead service.',
    inputSchema: objectSchema({ lead_id: uuid, stage: { type: 'string' }, qualification: { type: 'string' }, last_action: { type: 'string', maxLength: 2000 }, next_action: { type: 'string', maxLength: 2000 }, follow_up_at: { type: 'string', format: 'date-time' }, idempotency_key: idempotencyKeySchema }, ['lead_id','idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#305', canonicalContract: 'update_business_development_lead_as_actor RPC (app RLS owner/manager rule)',
  },
  {
    name: 'add_lead_research', title: 'Add lead research',
    description: 'Append a bounded sourced note to one exact visible lead; never overwrite prior research.',
    inputSchema: objectSchema({ lead_id: uuid, summary: { type: 'string', minLength: 1, maxLength: 4000 }, source_url: { type: 'string', format: 'uri' }, idempotency_key: idempotencyKeySchema }, ['lead_id','summary','idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#305', canonicalContract: 'business_development_lead_research RLS/service',
  },
  {
    name: 'get_my_profile', title: 'Get my assistant profile',
    description: 'Read the exact authenticated staff member\'s durable Assistant profile: working style, preferences, recurring responsibilities, repeated corrections, and approved access scope. Never expose another staff member\'s profile.',
    inputSchema: objectSchema({}),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: '#305', canonicalContract: 'staff_assistant_profiles RLS',
  },
  {
    name: 'update_my_preferences', title: 'Update my preferences',
    description: 'Update one or more durable working-style preferences, recurring responsibilities, repeated corrections, or lead-research criteria for the exact authenticated staff member. Preserves existing values for fields not provided.',
    inputSchema: objectSchema({
      responsibilities: { type: 'array', items: { type: 'string', maxLength: 240 }, maxItems: 20 },
      recurring_duties: { type: 'array', items: { type: 'string', maxLength: 240 }, maxItems: 20 },
      working_preferences: { type: 'array', items: { type: 'string', maxLength: 240 }, maxItems: 20 },
      output_preferences: { type: 'array', items: { type: 'string', maxLength: 240 }, maxItems: 20 },
      lead_research_criteria: { type: 'array', items: { type: 'string', maxLength: 240 }, maxItems: 20 },
      repeated_corrections: { type: 'array', items: { type: 'string', maxLength: 240 }, maxItems: 20 },
      common_task_types: { type: 'array', items: { type: 'string', maxLength: 240 }, maxItems: 20 },
      idempotency_key: idempotencyKeySchema,
    }, ['idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#305', canonicalContract: 'save_my_staff_assistant_profile RPC',
  },
  {
    name: 'get_my_assistant_bootstrap', title: 'Get my assistant bootstrap',
    description: 'Self-brief for a fresh Project chat: returns the canonical shared Staff Assistant runtime policy (#325 mandatory Microsoft + Dynamics cross-reference, sync-health gate, freshness authority, dual-write/PARTIAL SYNC, active-only queue, Client Schedule protection, content/OneDrive linkage, draft-only mail, degraded-source handling) with its policy version and effective timestamp, plus this exact staff member profile deltas. This runtime policy overrides any stale Project Instruction wording. Supports staff and company_admin contexts.',
    inputSchema: objectSchema({}),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: '#305', canonicalContract: 'staff_assistant_profiles + capabilityManifest.ts',
  },
  {
    name: 'get_my_recurring_tasks', title: 'List my recurring task templates',
    description: 'List recurring task templates assigned to the exact authenticated staff profile. Templates define recurrence rules; instances are materialised automatically. Templates do not appear in normal task lists.',
    inputSchema: objectSchema({}),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: 'main', canonicalContract: 'planner_tasks where recurrence_rule is not null',
  },
  {
    name: 'create_recurring_task', title: 'Create recurring task template',
    description: 'Create a recurring Dynamics task template with a recurrence rule. Instances are materialised automatically within a 14-day window. The template is assigned to you unless assignee_name names another active staff member, which only a manager may do. Repeated calls require a caller-scoped idempotency key.',
    inputSchema: objectSchema({
      title: { type: 'string', minLength: 1, maxLength: 240 },
      recurrence_rule: { type: 'string', minLength: 1, maxLength: 100, description: 'RRULE subset: FREQ=DAILY|WEEKLY|MONTHLY, optional INTERVAL (1-12). DAILY/WEEKLY BYDAY=MO..SU; MONTHLY BYMONTHDAY=1..28 OR one explicit ordinal BYDAY=1MO..5SU or -1MO..-5SU (for example first Monday or last Friday). Do not infer a rule from dates, combine selectors or convert a Microsoft series without reviewed authority.' },
      recurrence_until: date,
      assignee_name: { type: 'string' },
      client_id: uuid,
      notes: { type: 'string', maxLength: 4000 },
      idempotency_key: idempotencyKeySchema,
    }, ['title', 'recurrence_rule', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: 'main', canonicalContract: 'create_assistant_recurring_task RPC + recurrence.ts materialisation',
  },
  {
    name: 'compose_mail_draft', title: 'Compose email draft',
    description: 'Return a governed Gmail draft payload for the connected Gmail plugin to create the real draft. Dynamics stores staff mail config, collateral references, lead linkage and provenance — never draft content. STAFF EMAIL IS DRAFT-ONLY: never send directly. After the Gmail plugin creates the draft, explicitly instruct staff to review content, verify correct CG From identity and professional signature, then send manually. Governed collateral (CG Business Profile PDF, Wedding Packages PDF) is referenced by asset key, not frozen into Project Instructions.',
    inputSchema: objectSchema({
      to_address: { type: 'string', format: 'email', description: 'Recipient email address.' },
      subject: { type: 'string', minLength: 1, maxLength: 320 },
      body: { type: 'string', minLength: 1, maxLength: 10000, description: 'Draft email body text. Signature will be appended. Staff will review and send manually via Gmail.' },
      lead_id: uuid,
      draft_id: { type: 'string', description: 'Existing Gmail draft ID to update. Omit to create a new draft.' },
      collateral: { type: 'array', items: { type: 'string', maxLength: 500 }, maxItems: 5, description: 'Governed collateral keys to attach (e.g. cg_business_profile, cg_wedding_packages). Retrieved from Google Drive by asset key, not frozen IDs.' },
      include_business_profile: { type: 'boolean', description: 'Attach current approved CG Business Profile PDF by default for new lead/outreach drafts.' },
      include_wedding_packages: { type: 'boolean', description: 'Attach current approved CG Wedding Packages PDF for wedding-related enquiries.' },
      idempotency_key: idempotencyKeySchema,
    }, ['to_address', 'subject', 'body', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#305', canonicalContract: 'staff_assistant_profiles email fields + Gmail plugin draft creation',
  },
  {
    name: 'log_lead_email_activity', title: 'Log lead email activity',
    description: 'Write back outbound or inbound lead-thread activity to canonical Dynamics lead/activity state so sales progress is shared with authorised management/team. Updates last_action, last_action_at, next_action and follow_up_at on the lead record.',
    inputSchema: objectSchema({
      lead_id: uuid,
      activity_type: { enum: ['outbound_draft', 'outbound_sent', 'inbound_received', 'follow_up_scheduled'], description: 'Type of email activity being logged.' },
      summary: { type: 'string', minLength: 1, maxLength: 2000, description: 'Brief summary of the email activity (subject, key points, outcome).' },
      thread_reference: { type: 'string', maxLength: 500, description: 'Optional mail thread/message ID for traceability.' },
      next_action: { type: 'string', maxLength: 2000, description: 'Suggested next action after this email activity.' },
      follow_up_at: { type: 'string', format: 'date-time', description: 'Suggested follow-up date/time if a response is expected.' },
      idempotency_key: idempotencyKeySchema,
    }, ['lead_id', 'activity_type', 'summary', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#305', canonicalContract: 'update_business_development_lead_as_actor RPC (owner-only) for last_action/next_action fields',
  },
  {
    name: 'ensure_content_guideline', title: 'Ensure content guideline',
    description: '#450. Prepare or return the canonical saved guideline. Supply ONE of content_run_id, an exact saved content-run calendar_event_id, or month (YYYY-MM) with the exact client. In a client Project the client is automatically pinned. If staff needs a guideline before a shoot is booked, use client + month: reuse the existing monthly document/run or create ONE undated planning workspace and draft. A shoot date, calendar event, package slot or production folder is NOT required to author or share a guideline. Never ask staff to create a blank run manually or book a fake shoot. Existing wording, scripts and publications are preserved; retries reuse the original document. Multiple real candidates return their saved identities for disambiguation. Return guideline_url for staff; when staff asks for the client review link, publish the saved scripts through publish_content_guideline and verify client_share_url. Preparation never books a shoot, approves content, changes packages or writes Client Schedule.',
    inputSchema: {
      ...objectSchema({ content_run_id: uuid, calendar_event_id: uuid, client_id: uuid,
        month: { type: 'string', pattern: '^\\d{4}-(0[1-9]|1[0-2])(?:-01)?$', description: 'Requested content coverage month, not a fabricated shoot date.' },
        idempotency_key: idempotencyKeySchema }, ['idempotency_key']),
      oneOf: [{ required: ['content_run_id'] }, { required: ['calendar_event_id'] }, { required: ['month'] }],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#450', canonicalContract: 'get_or_create_content_guideline_as_actor service-only RPC with server-resolved workforce actor (one guideline per run)',
  },
  {
    name: 'list_content_guideline_videos', title: 'List content guideline videos',
    description: '#450. Read the full saved scripts, shot breakdown, requirements and visual direction of the ordered videos in one exact Content Run guideline, plus canonical "Video XX - Name", coverage month, real Client Schedule linkage and edit readiness. Includes client_idea_responses: per-video shared-link approvals, change requests, declines and comments. Names are self-reported; check current_publication AND matches_current_video before describing current idea approval. Earlier-version responses do not approve a rewrite; idea approval never approves final assets or posting. Unavailable responses are explicit, never assumed approved. Read before editing and again after add/update to verify the saved wording. For normal ChatGPT authoring use add/update, not the separately funded generator. Never creates a missing guideline; explicitly use ensure_content_guideline first if needed. Raw OneDrive IDs and URLs are never returned. Returns guideline_url for the exact saved document and, when resolved, content_run_url. When asked for the Dynamics link, return guideline_url as a clickable staff review link (staff sign-in required); never invent URLs or present a draft as client-published. Read list_content_guideline_videos after edits to verify saved content.',
    inputSchema: objectSchema({ content_run_id: uuid }, ['content_run_id']),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: '#450', canonicalContract: 'content_guidelines + content_guide_ideas ordered by position',
  },
  {
    name: 'add_content_guideline_video', title: 'Add draft guideline video',
    description: '#450. Append ONE new DRAFT video to the exact run guideline. Draft only: it is never published, never approved and never written into monthly_deliverables. A future video with no Client Schedule slot yet is legitimate and stays unallocated until a real slot exists. Returns guideline_url for the exact saved document and, when resolved, content_run_url. When asked for the Dynamics link, return guideline_url as a clickable staff review link (staff sign-in required); never invent URLs or present a draft as client-published. Read list_content_guideline_videos after edits to verify saved content.',
    inputSchema: objectSchema({
      content_run_id: uuid,
      title: { type: 'string', maxLength: 200, description: 'Descriptive name only — never include a "Video 01 -" prefix; numbering comes from the saved order.' },
      objective: { type: 'string', maxLength: 1000 },
      hook: { type: 'string', maxLength: 500 },
      cta: { type: 'string', maxLength: 500 },
      month: { type: 'string', description: 'Target coverage month, YYYY-MM. Optional: a planned video may have no month yet.' },
      inspiration_url: { type: 'string', maxLength: 2048, description: 'Optional HTTPS TikTok, Instagram, Facebook or YouTube example for this video. Add only a supplied/verified reference, never invent a URL.' },
      inspiration_note: { type: 'string', maxLength: 1000, description: 'Optional short client-facing vision: what we will take from the reference and how we will adapt it for this client. Leave absent for original scripts with no reference.' },
      idempotency_key: idempotencyKeySchema,
    }, ['content_run_id', 'title', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#450', canonicalContract: 'content_guide_ideas appended to the run guideline',
  },
  {
    name: 'update_content_guideline_video', title: 'Update guideline video',
    description: '#450. Update named fields of ONE exact saved video by id. Position, client, deliverable link, status and canonical name cannot be set here — use the reorder and link actions. Only the fields supplied are changed; nothing else on the video is touched. Returns guideline_url for the exact saved document and, when resolved, content_run_url. When asked for the Dynamics link, return guideline_url as a clickable staff review link (staff sign-in required); never invent URLs or present a draft as client-published. Read list_content_guideline_videos after edits to verify saved content.',
    inputSchema: objectSchema({
      content_guide_idea_id: uuid,
      title: { type: 'string', maxLength: 200 },
      objective: { type: 'string', maxLength: 1000 },
      hook: { type: 'string', maxLength: 500 },
      cta: { type: 'string', maxLength: 500 },
      script: { type: 'string', maxLength: 20000 },
      shot_breakdown: { type: 'string', maxLength: 8000 },
      requirements: { type: 'string', maxLength: 4000 },
      visual_notes: { type: 'string', maxLength: 4000 },
      inspiration_url: { type: 'string', maxLength: 2048, description: 'Optional HTTPS TikTok, Instagram, Facebook or YouTube example. Empty string removes it. Update only when staff requests an addition/change; never invent a link.' },
      inspiration_note: { type: 'string', maxLength: 1000, description: 'Short client-facing vision for adapting the reference. Empty string removes it. Omitted inspiration fields preserve existing values; original scripts need no reference.' },
      notes: { type: 'string', maxLength: 4000 },
      month: { type: 'string', description: 'Target coverage month, YYYY-MM.' },
      idempotency_key: idempotencyKeySchema,
    }, ['content_guide_idea_id', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#450', canonicalContract: 'content_guide_ideas exact-id update',
  },
  {
    name: 'reorder_content_guideline_videos', title: 'Reorder guideline videos',
    description: '#450. Set the canonical order of an exact guideline through the existing reorder authority, which rewrites position and video_number as 1..n. Every video in the guideline must appear exactly once; a video from another guideline is refused. Renumbering is what changes each "Video XX - Name". Returns guideline_url for the exact saved document and, when resolved, content_run_url. When asked for the Dynamics link, return guideline_url as a clickable staff review link (staff sign-in required); never invent URLs or present a draft as client-published. Read list_content_guideline_videos after edits to verify saved content.',
    inputSchema: objectSchema({
      content_run_id: uuid,
      video_ids: { type: 'array', items: uuid, description: 'Every video id of this guideline, in the exact new order.' },
      idempotency_key: idempotencyKeySchema,
    }, ['content_run_id', 'video_ids', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#450', canonicalContract: 'reorder_content_guideline_videos RPC',
  },
  {
    name: 'link_content_guideline_video_deliverable', title: 'Link video to schedule slot',
    description: '#450. Link ONE exact video to ONE real Client Schedule video/reel slot of the SAME client, or unlink it. The Client Schedule is never created or rewritten here: an unallocated video stays unallocated until a real slot exists. Cross-client linkage is refused. Returns guideline_url for the exact saved document and, when resolved, content_run_url. When asked for the Dynamics link, return guideline_url as a clickable staff review link (staff sign-in required); never invent URLs or present a draft as client-published. Read list_content_guideline_videos after edits to verify saved content.',
    inputSchema: objectSchema({
      content_guide_idea_id: uuid,
      deliverable_id: { ...uuid, description: 'Exact monthly_deliverables id of the same client. Omit with unlink=true to clear the link.' },
      unlink: { type: 'boolean', description: 'Clear the existing link instead of setting one.' },
      idempotency_key: idempotencyKeySchema,
    }, ['content_guide_idea_id', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#450', canonicalContract: 'content_guide_ideas.deliverable_id same-client linkage',
  },
  {
    name: 'generate_content_guideline_drafts', title: 'Generate guideline drafts',
    description: '#450. Invoke the existing provider-funded AI Content Director for DRAFT ideas or script development. This is not normal ChatGPT authoring: when ChatGPT should write without a separate model API, use ensure/add/update guideline tools instead. Draft only: human wording is never overwritten, saved order is preserved, and missing provider/client context returns GENERATION_BLOCKED.',
    inputSchema: objectSchema({
      content_run_id: uuid,
      mode: { enum: ['ideas', 'develop'], description: 'ideas = plan concepts for the coverage window; develop = write scripts/shot plans for saved videos.' },
      video_ids: { type: 'array', items: uuid, description: 'develop only: the exact saved videos to develop. Defaults to those with no script.' },
      idempotency_key: idempotencyKeySchema,
    }, ['content_run_id', 'mode', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#450', canonicalContract: 'suggest-content-videos ideas/develop modes (#224)',
  },
  {
    name: 'get_content_video_readiness', title: 'Get content video readiness',
    description: '#450. One truthful answer per video for an exact run: canonical production folder state, raw-upload evidence (UNVERIFIED/MISSING/PARTIAL/VERIFIED), derived edit readiness with its reason and exact next action, editor, and whether a client-safe final output is published. Unreadable or unmapped evidence is reported as UNVERIFIED — never as "no files". No OneDrive IDs or URLs are returned. Returns guideline_url for the exact saved document and, when resolved, content_run_url. When asked for the Dynamics link, return guideline_url as a clickable staff review link (staff sign-in required); never invent URLs or present a draft as client-published. Read list_content_guideline_videos after edits to verify saved content.',
    inputSchema: objectSchema({ content_run_id: uuid }, ['content_run_id']),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: '#450', canonicalContract: 'content_guide_video_onedrive_folders + content_run_closeouts + client_portal_assets',
  },
  {
    name: 'get_content_run_plan', title: 'Get content run plan',
    description: 'Read the canonical planned shot list for one exact content run and client. Derives the plan from existing Content Run items and its Content Guideline videos; never asks staff to recreate the plan or falls back to another client. Returns guideline_url for the exact saved document and, when resolved, content_run_url. When asked for the Dynamics link, return guideline_url as a clickable staff review link (staff sign-in required); never invent URLs or present a draft as client-published. Read list_content_guideline_videos after edits to verify saved content.',
    inputSchema: objectSchema({ content_run_id: uuid }, ['content_run_id']),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: '#313', canonicalContract: 'content_runs + content_run_items + content_guidelines + content_guide_ideas',
  },
  {
    name: 'get_content_run_closeout', title: 'Get content run closeout',
    description: 'Read the closeout record for a specific content run. Returns planned vs captured items, missed items, field notes, upload verification status and scope changes. Used by staff to check closeout state before updating.',
    inputSchema: objectSchema({ content_run_id: uuid }, ['content_run_id']),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: '#313', canonicalContract: 'content_run_closeouts table + get_content_run_closeout RPC',
  },
  {
    name: 'verify_content_run_upload', title: 'Verify content run upload',
    description: 'Read-only authorised inspection of the exact durable OneDrive folder mapped to one content run and exact client. Compares observed media with the canonical closeout captured-item count: VERIFIED requires complete inspection and sufficient observed media; MISSING means none; PARTIAL means incomplete coverage, incomplete expected upload, or no canonical expected count; UNVERIFIED means the exact mapping or authorised connector could not be used. Staff self-report never upgrades this result. Raw Graph IDs, URLs and tokens are never returned.',
    inputSchema: objectSchema({ content_run_id: uuid }, ['content_run_id']),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: '#307', canonicalContract: 'get_content_run_onedrive_folder RPC + delegated OneDrive adapter durable-ID read helpers',
  },
  {
    name: 'close_content_run', title: 'Close content run',
    description: 'Create or update a content run closeout record. Collects planned vs captured items, missed items with reasons, cancelled items, field notes and reshoot needs. New closeouts remain UNVERIFIED and later field updates preserve prior connector evidence; the caller cannot supply upload status, evidence or a second folder reference. Use the dedicated verification/status tools for the mapped OneDrive folder.',
    inputSchema: objectSchema({
      content_run_id: uuid,
      planned_items: { type: 'array', description: 'Planned content items/shot list from content guideline. Structure: [{name, type, position}].' },
      completed_items: { type: 'array', description: 'Items actually captured during the content run. Structure: [{name, type, position, notes}].' },
      missed_items: { type: 'array', description: 'Planned items that were not captured. Structure: [{name, type, position}].' },
      missed_reasons: { type: 'array', description: 'Reasons for missed items. Structure: [{item_name, reason}].' },
      cancelled_items: { type: 'array', description: 'Items cancelled by client or no longer approved. Structure: [{name, reason}].' },
      field_notes: { type: 'string', maxLength: 4000, description: 'Useful field notes / client feedback from the content run.' },
      reshoot_needed: { type: 'boolean', description: 'Whether a reshoot is needed for any items.' },
      reshoot_notes: { type: 'string', maxLength: 2000, description: 'Details about what needs reshooting.' },
      scope_changes: { type: 'string', maxLength: 2000, description: 'Any scope/content-guideline change that should be written back to Dynamics.' },
      idempotency_key: idempotencyKeySchema,
    }, ['content_run_id', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#313', canonicalContract: 'close_content_run RPC + content_run_closeouts table',
  },
  {
    name: 'update_closeout_upload_status', title: 'Update closeout upload status',
    description: 'After explicit staff approval, re-inspect the exact durable OneDrive folder mapped to this content run and persist the resulting VERIFIED, MISSING, PARTIAL or UNVERIFIED state. The caller cannot supply or promote status/evidence; staff self-report remains UNVERIFIED.',
    inputSchema: objectSchema({
      content_run_id: uuid,
      idempotency_key: idempotencyKeySchema,
    }, ['content_run_id', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#313', canonicalContract: 'update_closeout_upload_status RPC + content_run_closeouts table',
  },
  // ──────────────────────────────────────────────────────────────────────────────
  // CG Hours — authenticated staff actions for time, kilometre/travel, and corrections
  // ──────────────────────────────────────────────────────────────────────────────
  {
    name: 'log_ordinary_hours', title: 'Log ordinary hours',
    description: 'Save explicitly supplied work and duration as a draft for the exact staff Project. Read read_my_recent_entries for that day first to reconcile already logged work; use its canonical CG Hours client_id and optional task_template_id. Convert minutes to hours (minutes / 60), minimum one whole minute. Never invent time from tasks/calendar or add an end-of-day recap as additional time. Ask one short question for missing facts. Reuse the same idempotency_key and inputs for retries. Only say saved after a durable time_entries id and verify the day read-back; staff review and submit the week manually in CG Hours.',
    inputSchema: objectSchema({
      date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'YYYY-MM-DD' },
      hours: { type: 'number', minimum: 1 / 60, maximum: 24 },
      task_description: { type: 'string', minLength: 1, maxLength: 240 },
      notes: { type: 'string', maxLength: 240 },
      client_id: uuid,
      task_template_id: uuid,
      idempotency_key: idempotencyKeySchema,
    }, ['date', 'hours', 'task_description', 'client_id', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#361', canonicalContract: 'CG Hours main (b301e13967862e348da96b1483303739b66f273d) POST /api/staff-logger/invoke → add_my_time_entry with a short-lived staff capability; draft-only canonical time_entries persistence',
  },
  {
    name: 'log_kilometre_entry', title: 'Log kilometre/travel entry',
    description: 'Attach explicitly confirmed travel kilometres to one existing draft CG Hours time entry owned by the exact authenticated staff member. Log the hours first and use its entry_id. This never creates fuel, vehicle-expense, reimbursement, submit, approval or payroll records. Only says saved after CG Hours returns the durable time_entries id.',
    inputSchema: objectSchema({
      entry_id: uuid,
      distance_km: { type: 'number', minimum: 0.1, maximum: 2000 },
      origin: { type: 'string', maxLength: 120 },
      destination: { type: 'string', maxLength: 120 },
      notes: { type: 'string', maxLength: 500 },
      idempotency_key: idempotencyKeySchema,
    }, ['entry_id', 'distance_km', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#361', canonicalContract: 'CG Hours main (b301e13967862e348da96b1483303739b66f273d) POST /api/staff-logger/invoke → add_my_travel_km on canonical time_entries km columns; no reimbursement path',
  },
  {
    name: 'read_my_recent_entries', title: 'Read my recent entries',
    description: 'Read one day of ordinary-hours and optional travel entries for the exact staff Project, plus canonical active CG Hours client/task logging options. Use before logging, during daily/EOD reconciliation and after a write to verify it. A recap is not extra time: compare existing entries before adding or correcting. Resolve relative dates in Africa/Johannesburg; from_date and to_date must be the same date. A failed read is not an empty day.',
    inputSchema: objectSchema({
      from_date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'YYYY-MM-DD' },
      to_date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'YYYY-MM-DD' },
      include_vehicle: { type: 'boolean', description: 'Also include travel kilometres attached to the day\'s canonical time entries.' },
    }, ['from_date', 'to_date']),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    dependency: '#361', canonicalContract: 'CG Hours main (b301e13967862e348da96b1483303739b66f273d) POST /api/staff-logger/invoke → get_my_hours_today / get_my_travel_today / list_my_logging_options',
  },
  {
    name: 'correct_my_entry', title: 'Correct my entry',
    description: 'Correct hours/notes or travel kilometres on one draft entry owned by the exact authenticated staff member. CG Hours enforces ownership, draft-week lifecycle, kilometre approval state, audit and idempotency. This cannot submit, approve or reopen a week.',
    inputSchema: objectSchema({
      entry_id: uuid,
      entry_type: { enum: ['time', 'mileage'] },
      correction: {
        type: 'object',
        properties: {
          hours: { type: 'number', minimum: 1 / 60, maximum: 24 },
          notes: { type: 'string', maxLength: 500 },
          distance_km: { type: 'number', minimum: 0.1, maximum: 2000 },
          origin: { type: 'string', maxLength: 120 },
          destination: { type: 'string', maxLength: 120 },
        },
        additionalProperties: false,
      },
      idempotency_key: idempotencyKeySchema,
    }, ['entry_id', 'entry_type', 'correction', 'idempotency_key']),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    dependency: '#361', canonicalContract: 'CG Hours main (b301e13967862e348da96b1483303739b66f273d) POST /api/staff-logger/invoke → edit_my_time_entry / edit_my_travel_km with canonical ownership and draft-only enforcement',
  },
  ...GUIDELINE_SHARING_TOOLS,
  ...VIDEO_TRACKER_TOOLS,
] as const

const VIDEO_TRACKER_INSTRUCTIONS = 'For video progress/editor updates, read list_video_tracker for the exact client/video and use update_video_tracker with its saved updated_at and the same retry key. Managers can reconcile confirmed internal progress without inventing intermediate events; internal ready_for_client never means client approval. Register genuinely missing existing exports through register_existing_internal_video, preserving actual hash/identity and duplicate checks. Never attempt direct SQL or replace tracker rows with task notes. '

export const CG_DYNAMICS_MCP_SERVER_INSTRUCTIONS = CONNECTOR_FIRST_INSTRUCTIONS + VIDEO_TRACKER_INSTRUCTIONS +
  'This connector is shared by the whole CG Production House ChatGPT account. The OAuth connection is the company admin account and is NOT the staff identity. In a fresh Project chat call resolve_project_context once, then pass that exact context object on every later tool call: a staff Project acts as that exact staff member, a client Project is pinned to that exact client, and broader company-admin work must be requested explicitly. Never reuse another Project\'s context, never infer identity from chat history or the connected account, and never fuzzy-match a staff or client name. Read before write when a target is ambiguous. Use only canonical Dynamics actions and RLS. Company-admin monthly strategy work must page through list_monthly_strategy_clients, read each exact get_monthly_strategy_brief, use only its cited approved evidence and confirmed package, and submit only an unpublished draft with its fingerprint/version. Surface blocked clients rather than inventing facts; monthly strategy tools do not approve or publish strategies. In a client Project, workspace updates use record_client_request, create_client_followup_task and record_client_update, pinned to that exact client; an assignee is the target of work, never the caller. Exact-client Content Guideline creation/editing and sharing tools are also available. When staff asks for a client-ready guideline or a link to send the client, use publish_content_guideline and return its client_share_url: this named public review link requires NO login, is distinct from staff guideline_url, and publishes only the saved client-safe snapshot. Use get_content_guideline_share to verify current sharing, and revoke_content_guideline_share when explicitly asked. Do not send /admin/ links to clients or ask staff to publish manually when this action is available. Publication for review is not client approval. Say created, assigned, published or recorded only after the action confirms the saved record. CG Hours actions require an exact staff Project and are draft-only: never submit, approve, reopen, run payroll or claim success without the durable CG Hours time-entry id. Never expose SQL, raw tables, service keys, cross-client fallbacks, or destructive actions.'

