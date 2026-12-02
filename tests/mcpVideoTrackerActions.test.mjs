import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { listVideoTracker, updateVideoTracker } from '../supabase/functions/cg-dynamics-mcp/videoTrackerActions.ts'
import { actualOperationalDispatcher } from './helpers/mcpOperationalDispatcher.mjs'
import { CG_DYNAMICS_MCP_TOOLS } from '../supabase/functions/cg-dynamics-mcp/toolCatalog.ts'

function fixture() {
  const actor = randomUUID(), editor = randomUUID(), client = randomUUID(), id = randomUUID()
  const profiles = [{ id: actor, role: 'manager', is_active: true, full_name: 'Manager' }, { id: editor, role: 'staff', is_active: true, full_name: 'Franco' }]
  const videos = [{ id, client_id: client, client_name: 'Fixture', title: 'Existing film', month: '2027-01-01', canonical_name: 'EXISTING_VIDEO',
    status: 'in_production', production_status: 'editing', editor_user_id: editor, editor_name: 'Franco',
    updated_at: '2026-12-01T08:00:00.123456+00:00', onedrive_footage_url: 'https://example.test/raw', onedrive_client_approval_url: null,
    notes: 'DO NOT REPLACE HUMAN NOTES', deliverable_id: randomUUID(), content_guideline_id: randomUUID() }]
  const receipts = [], calls = [], errors = new Set()
  let writes = 0, lost = false, race = () => {}, afterSave = () => {}
  const sb = { async rpc(name, args) {
    assert.equal(name, 'mcp_check_idempotency')
    const old = receipts.find(r => r.idempotency_key === args.p_idempotency_key)
    return { data: [{ already_executed: !!old, existing_result: old ? old.input_hash === args.p_input_hash ? old.result_payload : { status: 'conflict' } : null }], error: null }
  }, from(table) {
    assert(['clients','profiles','content_guide_ideas','mcp_idempotency_log'].includes(table)); const filters = []; let patch, insert
    const rows = () => table === 'clients' ? [{ id: client, active: !errors.has('inactive_client') }] : table === 'profiles' ? profiles : table === 'content_guide_ideas' ? videos : receipts
    const match = r => filters.every(([kind,k,v]) => kind === 'eq' ? r[k] === v : r[k] !== v)
    const q = { select() { return q }, eq(k,v) { filters.push(['eq',k,v]); return q }, neq(k,v) { filters.push(['neq',k,v]); return q }, order() { return q },
      update(v) { patch = v; return q }, insert(v) { insert = v; return q },
      async range(a,b) { return { data: structuredClone(rows().filter(match).slice(a,b+1)), error: errors.has(table) ? { message: 'PRIVATE' } : null } },
      async maybeSingle() {
        calls.push(table)
        if (errors.has(table)) return { data: null, error: { message: 'PRIVATE' } }
        if (patch && table === 'content_guide_ideas') race()
        const found = rows().filter(match)
        if (found.length !== 1) return { data: null, error: null }
        if (patch) {
          Object.assign(found[0], patch); if (table === 'content_guide_ideas') { writes++; afterSave(); if (lost) throw Error('response lost after commit') }
        }
        const value = structuredClone(found[0])
        if (value.production_status_updated_at) value.production_status_updated_at = value.production_status_updated_at.replace('Z','+00:00')
        return { data: value, error: null }
      },
      async then(resolve, reject) {
        try {
          if (insert) { const duplicate = receipts.some(r => r.idempotency_key === insert.idempotency_key); if (!duplicate) receipts.push(structuredClone(insert)); return resolve({ error: duplicate ? { code: '23505' } : null }) }
          if (patch) { const r = rows().find(match); if (r) Object.assign(r,patch); return resolve({ error: null, data: r ?? null }) }
          throw Error('Unexpected query')
        } catch (e) { return reject(e) }
      } }
    return q
  } }
  const staff = { profileId: actor, contextKind: 'company_admin', effectiveClientId: null,
    connection: { userId: actor, profileId: actor, role: 'admin' }, supabase: sb }
  const input = { client_id: client, video_id: id, expected_updated_at: videos[0].updated_at,
    action: 'reconcile_internal_progress', production_status: 'ready_for_client', evidence_note: 'CA confirmed internal review complete.', idempotency_key: 'same-update' }
  const dispatch = actualOperationalDispatcher(staff, { update_video_tracker: updateVideoTracker })
  return { actor, editor, client, id, profiles, videos, staff, input, errors, receipts, calls,
    get writes() { return writes }, set lost(v) { lost = v }, set race(v) { race = v }, set afterSave(v) { afterSave = v },
    update: patch => updateVideoTracker(staff, { ...input, ...patch }),
    read: patch => listVideoTracker(staff, { client_id: client, ...patch }),
    mcp: patch => dispatch({ context: { context_kind: 'company_admin' }, ...input, ...patch }, 'update_video_tracker') }
}

test('new tracker tools are advertised with revision, evidence and write idempotency', () => {
  const read = CG_DYNAMICS_MCP_TOOLS.find(t => t.name === 'list_video_tracker'), write = CG_DYNAMICS_MCP_TOOLS.find(t => t.name === 'update_video_tracker')
  assert(read.annotations.readOnlyHint); assert.equal(write.annotations.readOnlyHint,false)
  for (const field of ['client_id','video_id','expected_updated_at','evidence_note','idempotency_key']) assert(write.inputSchema.required.includes(field))
  assert.match(write.description,/No public publishing/)
})
test('manager records externally reviewed progress without fake intermediate steps or collateral changes', async () => {
  const f = fixture(), original = structuredClone(f.videos[0]), r = await f.update()
  assert.equal(r.verdict,'PASS'); assert.equal(r.production_status,'ready_for_client'); assert.equal(f.writes,1)
  for (const field of ['notes','deliverable_id','content_guideline_id','month','editor_name','canonical_name']) assert.deepEqual(f.videos[0][field], original[field])
  assert.equal(f.videos[0].status,'in_production'); assert.equal(r.tracker_receipt.actor_id,f.actor)
})
test('editor assignment resolves an active exact profile and preserves production state', async () => {
  const f = fixture(), r = await f.update({ action: 'assign_editor', production_status: undefined, editor_profile_id: f.editor })
  assert.equal(r.verdict,'PASS'); assert.equal(r.editor_name,'Franco'); assert.equal(r.production_status,'editing')
  const inactive = fixture(); inactive.profiles[1].is_active = false
  assert.equal((await inactive.update({ action:'assign_editor',production_status:undefined,editor_profile_id:inactive.editor })).error,'EXACT_ACTIVE_EDITOR_REQUIRED')
})
test('ordinary assigned staff can submit editing for review but cannot approve, reconcile or reassign', async () => {
  const f = fixture(); f.profiles[0].role = 'staff'; f.videos[0].editor_user_id = f.actor
  assert.equal((await f.update({ action:'approve_internal',production_status:undefined })).error,'MANAGER_REQUIRED')
  assert.equal((await f.update()).error,'MANAGER_REQUIRED')
  assert.equal((await f.update({ action:'send_to_internal_review',production_status:undefined })).verdict,'PASS')
  const other = fixture(); other.profiles[0].role = 'staff'
  assert.equal((await other.update({ action:'send_to_internal_review',production_status:undefined })).error,'ASSIGNED_EDITOR_REQUIRED')
})
test('wrong client/project, inactive actor/client, archived and caller-controlled fields fail without mutation', async () => {
  const cases = [f => ({client_id:randomUUID()}), f => ({status:'approved'}), f => ({production_note:'replace notes'}), f => ({action:'raw_sql'}),
    f => { f.staff.contextKind='client'; f.staff.effectiveClientId=randomUUID(); return {} },
    f => { f.profiles[0].is_active=false; return {} }, f => { f.errors.add('inactive_client'); return {} }, f => { f.videos[0].status='archived'; return {} }]
  for (const mutate of cases) { const f = fixture(); assert((await f.update(mutate(f))).error); assert.equal(f.writes,0) }
})
test('list uses real month and current assignment, exposes saved IDs/revision and fails on partial source error', async () => {
  const f = fixture(); assert.equal((await f.read({month:'2027-01'})).videos[0].id,f.id)
  assert.equal((await f.read({month:'2026-12'})).videos.length,0)
  f.profiles[0].role='staff'; assert.equal((await f.read()).videos.length,0)
  f.videos[0].editor_user_id=f.actor; assert.equal((await f.read()).videos.length,1)
  f.errors.add('content_guide_ideas'); assert((await f.read()).error)
})
test('stale source and a race at the compare-and-swap boundary never overwrite newer work', async () => {
  const f = fixture(); assert.equal((await f.update({expected_updated_at:'2026-11-01T00:00:00Z'})).error,'VIDEO_CHANGED_RELOAD_FIRST')
  f.race = () => { f.videos[0].updated_at='2026-12-01T19:00:00Z' }
  assert.equal((await f.update()).error,'VIDEO_CHANGED_RELOAD_FIRST'); assert.equal(f.writes,0)
})
test('lost save or revoked access after a save is unverified and never blindly repeated', async () => {
  const f = fixture(); f.lost=true
  assert.equal((await f.update()).may_have_saved,true); assert.equal(f.writes,1)
  f.lost=false; assert.equal((await f.update()).error,'VIDEO_CHANGED_RELOAD_FIRST'); assert.equal(f.writes,1)
  const revoked=fixture(); revoked.afterSave=()=>{revoked.profiles[0].is_active=false}
  assert.equal((await revoked.update()).may_have_saved,true)
})
test('client approval is distinct: internal reconciliation cannot manufacture it or downgrade client-reviewed work', async () => {
  const f = fixture(); assert.equal((await f.update({production_status:'client_approved'})).error,'INTERNAL_PROGRESS_ONLY')
  f.videos[0].production_status='sent_to_client'
  assert.equal((await f.update()).error,'INTERNAL_PROGRESS_ONLY')
  assert.equal((await f.update({action:'mark_client_approved',production_status:undefined})).error,'CLIENT_APPROVAL_EVIDENCE_REQUIRED')
  assert.equal(f.writes,0)
})
test('actual dispatcher saves an original receipt, replays without a second write, and rejects changed-key reuse', async () => {
  const f=fixture(), a=await f.mcp(), b=await f.mcp()
  assert.equal(a.result.isError,false); assert.equal(b.result.isError,false)
  assert.equal(JSON.parse(b.result.content[0].text).replayed,true); assert.equal(f.writes,1)
  assert.equal(f.receipts.length,1)
  const conflict=await f.mcp({evidence_note:'Different request with same key'})
  assert(conflict.result.isError); assert.equal(f.writes,1)
})
test('receipt replay rechecks current permissions and shows later progress without reverting it', async () => {
  const f=fixture(); await f.mcp(); f.videos[0].production_status='sent_to_client'; f.videos[0].updated_at='2027-01-01T00:00:00Z'
  const replay=JSON.parse((await f.mcp()).result.content[0].text)
  assert.equal(replay.production_status,'ready_for_client'); assert.equal(replay.current_video.production_status,'sent_to_client'); assert.equal(f.writes,1)
  f.profiles[0].role='staff'; f.videos[0].editor_user_id=f.editor
  assert((await f.mcp()).result.isError); assert.equal(f.writes,1)
})
