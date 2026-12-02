import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { applyVideoTransition, availableVideoActions, type VideoAction, type VideoProductionStatus } from '../../../src/lib/videoPipelineRules.ts'

interface Actor {
  profileId: string
  contextKind: string
  effectiveClientId?: string | null
  supabase: SupabaseClient
}
const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)
const revision = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(v) && Number.isFinite(Date.parse(v))
const fields = 'id,client_id,client_name,title,month,canonical_name,status,production_status,production_status_updated_at,editor_user_id,editor_name,updated_at,onedrive_footage_url,onedrive_client_approval_url'
const internalStates = ['not_shot','shot','ready_to_edit','editing','internal_review','internal_changes','ready_for_client']
const writeKeys = new Set(['client_id','video_id','expected_updated_at','action','production_status','editor_profile_id','evidence_note','footage_url','client_approval_url','idempotency_key'])
const fail = (error: string, uncertain = false) => ({ error, ...(uncertain ? { outcome: 'unverified', may_have_saved: true,
  next_action: 'Read list_video_tracker for the same exact video before retrying. Reuse the same key; do not overwrite a newer revision.' } : {}) })
function safeLink(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > 2048 || /\s/.test(v)) return false
  try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password } catch { return false }
}
async function role(staff: Actor) {
  const r = await staff.supabase.from('profiles').select('id,role,is_active').eq('id', staff.profileId).maybeSingle()
  return !r.error && r.data?.is_active === true && ['admin','manager','staff','team'].includes(r.data.role) ? r.data.role as string : null
}
const manager = (r: string | null) => r === 'admin' || r === 'manager'
async function activeClient(staff: Actor, client: unknown) {
  const r = await staff.supabase.from('clients').select('id,active').eq('id', client).eq('active', true).maybeSingle()
  return !r.error && r.data !== null && r.data.id === client && r.data.active === true
}
async function requestHash(input: Record<string, unknown>) {
  const bytes = new TextEncoder().encode(JSON.stringify(Object.fromEntries(Object.keys(input).sort().map(k => [k,input[k]]))))
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).map(v => v.toString(16).padStart(2,'0')).join('')
}
function scope(staff: Actor, client: unknown) {
  return uuid(client) && ['company_admin','client','staff'].includes(staff.contextKind)
    && (staff.contextKind !== 'client' || staff.effectiveClientId === client)
}
function project(row: Record<string, unknown>, canManage: boolean) {
  return { id: row.id, client_id: row.client_id, client_name: row.client_name, title: row.title, month: row.month,
    canonical_name: row.canonical_name, production_status: row.production_status,
    editor_profile_id: row.editor_user_id, editor_name: row.editor_name, updated_at: row.updated_at,
    available_actions: availableVideoActions(row.production_status as VideoProductionStatus)
      .filter(a => canManage || !['approve_internal','mark_client_approved'].includes(a)),
    can_assign_editor: canManage, can_reconcile_internal_progress: canManage,
    pipeline_url: 'https://www.cgdynamics.co.za/admin/content?tab=pipeline' }
}

/** Same canonical Pipeline rows as the UI. No raw SQL, calendar, posting or file operation. */
export async function listVideoTracker(staff: Actor, input: Record<string, unknown>) {
  if (!scope(staff, input.client_id) || Object.keys(input).some(k => !['client_id','video_id','month','offset'].includes(k))
    || input.video_id !== undefined && !uuid(input.video_id)
    || input.month !== undefined && (typeof input.month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month))
    || input.offset !== undefined && (!Number.isInteger(input.offset) || Number(input.offset) < 0 || Number(input.offset) > 100000)) return fail('INVALID_TRACKER_SCOPE')
  try {
    const currentRole = await role(staff)
    if (!currentRole) return fail('ACTIVE_STAFF_REQUIRED')
    if (!await activeClient(staff, input.client_id)) return fail('ACTIVE_CLIENT_REQUIRED')
    let q = staff.supabase.from('content_guide_ideas').select(fields).eq('client_id', input.client_id).neq('status','archived')
    if (!manager(currentRole)) q = q.eq('editor_user_id', staff.profileId)
    if (input.video_id) q = q.eq('id', input.video_id)
    if (input.month) q = q.eq('month', input.month + '-01')
    const offset = Number(input.offset ?? 0), r = await q.order('id').range(offset, offset + 50)
    if (r.error || !Array.isArray(r.data) || await role(staff) !== currentRole) return fail('TRACKER_READ_UNAVAILABLE')
    if (r.data.some(v => v.client_id !== input.client_id || !uuid(v.id) || v.status === 'archived'
      || !manager(currentRole) && v.editor_user_id !== staff.profileId)) return fail('TRACKER_SCOPE_UNVERIFIED')
    return { data_state: 'available', videos: r.data.slice(0,50).map(v => project(v, manager(currentRole))),
      has_more: r.data.length > 50, next_offset: r.data.length > 50 && offset + 50 <= 100000 ? offset + 50 : null,
      continuation_blocked: r.data.length > 50 && offset + 50 > 100000 ? 'NARROW_MONTH' : null }
  } catch { return fail('TRACKER_READ_UNAVAILABLE') }
}

export async function updateVideoTracker(staff: Actor, input: Record<string, unknown>) {
  if (!scope(staff, input.client_id) || !uuid(input.video_id) || !revision(input.expected_updated_at)
    || Object.keys(input).some(k => !writeKeys.has(k)) || typeof input.action !== 'string'
    || typeof input.evidence_note !== 'string' || input.evidence_note.trim().length < 5 || input.evidence_note.length > 2000
    || typeof input.idempotency_key !== 'string' || !input.idempotency_key.trim() || input.idempotency_key.length > 240
    || input.editor_profile_id !== undefined && !uuid(input.editor_profile_id)
    || input.footage_url !== undefined && !safeLink(input.footage_url)
    || input.client_approval_url !== undefined && !safeLink(input.client_approval_url)) return fail('INVALID_TRACKER_UPDATE')
  let attempted = false
  try {
    const currentRole = await role(staff)
    if (!currentRole) return fail('ACTIVE_STAFF_REQUIRED')
    if (!await activeClient(staff, input.client_id)) return fail('ACTIVE_CLIENT_REQUIRED')
    const canManage = manager(currentRole)
    const read = () => staff.supabase.from('content_guide_ideas').select(fields).eq('id', input.video_id).eq('client_id', input.client_id).neq('status','archived').maybeSingle()
    const current = await read(), v = current.data
    if (current.error || !v || v.id !== input.video_id || v.client_id !== input.client_id || v.status === 'archived') return fail('EXACT_VIDEO_UNAVAILABLE')
    if (!canManage && v.editor_user_id !== staff.profileId) return fail('ASSIGNED_EDITOR_REQUIRED')
    const fingerprint = await requestHash(input)
    const previous = await staff.supabase.from('mcp_idempotency_log').select('result_status,result_payload')
      .eq('caller_profile_id', staff.profileId).eq('tool_name','update_video_tracker').eq('idempotency_key', input.idempotency_key).maybeSingle()
    if (previous.error) return fail('TRACKER_RECEIPT_UNAVAILABLE')
    if (previous.data?.result_status === 'success') {
      const prior = previous.data.result_payload, receipt = prior?.tracker_receipt
      if (prior?.id !== v.id || prior?.client_id !== v.client_id || receipt?.contract !== 'video_tracker_update_v1'
        || receipt.actor_id !== staff.profileId || receipt.idempotency_key !== input.idempotency_key
        || receipt.video_id !== v.id || receipt.request_hash !== fingerprint || await role(staff) !== currentRole) return fail('TRACKER_RECEIPT_UNVERIFIED')
      return { ...prior, replayed: true, current_video: project(v, canManage),
        message: 'Original saved update receipt. Current tracker state is shown separately; no update was repeated.' }
    }
    if (v.updated_at !== input.expected_updated_at) return fail('VIDEO_CHANGED_RELOAD_FIRST')
    if (!canManage && (['assign_editor','reconcile_internal_progress','approve_internal','mark_client_approved'].includes(input.action)
      || input.editor_profile_id !== undefined)) return fail('MANAGER_REQUIRED')
    if (input.production_status !== undefined && input.action !== 'reconcile_internal_progress') return fail('UNSUPPORTED_TRACKER_OVERRIDE')
    const patch: Record<string, unknown> = {}
    let editor = v.editor_user_id
    if (input.editor_profile_id !== undefined) {
      const p = await staff.supabase.from('profiles').select('id,full_name,role,is_active').eq('id', input.editor_profile_id).maybeSingle()
      if (p.error || p.data?.id !== input.editor_profile_id || p.data.is_active !== true
        || !['admin','manager','staff','team'].includes(p.data.role) || !p.data.full_name) return fail('EXACT_ACTIVE_EDITOR_REQUIRED')
      editor = p.data.id; patch.editor_user_id = p.data.id; patch.editor_name = p.data.full_name
    }
    if (input.action === 'assign_editor') {
      if (!editor || input.editor_profile_id === undefined || input.footage_url !== undefined || input.client_approval_url !== undefined) return fail('EXACT_ACTIVE_EDITOR_REQUIRED')
    } else {
      let next: string | undefined
      if (input.action === 'reconcile_internal_progress') {
        if (typeof input.production_status !== 'string' || !internalStates.includes(input.production_status)
          || ['sent_to_client','client_changes','client_approved'].includes(v.production_status)
          || input.footage_url !== undefined || input.client_approval_url !== undefined) return fail('INTERNAL_PROGRESS_ONLY')
        next = input.production_status
      } else {
        const transition = applyVideoTransition(v.production_status, input.action as VideoAction, {
          editorUserId: editor, footageUrl: input.footage_url as string ?? v.onedrive_footage_url,
          clientApprovalUrl: input.client_approval_url as string ?? v.onedrive_client_approval_url,
        })
        if (!transition.ok) return fail('INVALID_VIDEO_TRANSITION')
        next = transition.next
        if (input.action === 'mark_client_approved' && !safeLink(input.client_approval_url ?? v.onedrive_client_approval_url)) return fail('CLIENT_APPROVAL_EVIDENCE_REQUIRED')
        if (input.footage_url !== undefined) patch.onedrive_footage_url = input.footage_url
        if (input.client_approval_url !== undefined) patch.onedrive_client_approval_url = input.client_approval_url
      }
      if (!next) return fail('INVALID_VIDEO_TRANSITION')
      patch.production_status = next; patch.production_status_updated_at = new Date().toISOString()
    }
    if (await role(staff) !== currentRole) return fail('ACTOR_PERMISSION_CHANGED')
    patch.updated_at = new Date(Math.max(Date.now(), Date.parse(v.updated_at) + 1)).toISOString()
    attempted = true
    let save = staff.supabase.from('content_guide_ideas').update(patch).eq('id', input.video_id).eq('client_id', input.client_id)
      .eq('updated_at', input.expected_updated_at).neq('status','archived')
    if (!canManage) save = save.eq('editor_user_id', staff.profileId)
    const saved = await save.select('id').maybeSingle()
    if (saved.error) return fail('TRACKER_SAVE_UNVERIFIED', true)
    if (!saved.data) return fail('VIDEO_CHANGED_RELOAD_FIRST')
    const after = await read()
    const verified = after.data as Record<string, unknown> | null
    if (after.error || !verified || verified.client_id !== input.client_id || !revision(verified.updated_at)
      || verified.updated_at === input.expected_updated_at || await role(staff) !== currentRole
      || !canManage && verified.editor_user_id !== staff.profileId
      || Object.entries(patch).some(([k,value]) => k === 'updated_at' ? false
        : k === 'production_status_updated_at' ? Date.parse(String(verified[k])) !== Date.parse(String(value))
          : verified[k] !== value)) return fail('TRACKER_READBACK_UNVERIFIED', true)
    return { ...project(verified, canManage), verdict: 'PASS', evidence_note: input.evidence_note.trim(),
      tracker_receipt: { contract: 'video_tracker_update_v1', actor_id: staff.profileId, idempotency_key: input.idempotency_key,
        video_id: input.video_id, previous_updated_at: input.expected_updated_at, action: input.action, request_hash: fingerprint },
      message: 'Canonical tracker updated and re-read. No client publication, posting schedule or file copy performed.' }
  } catch { return fail('TRACKER_UPDATE_UNVERIFIED', attempted) }
}
