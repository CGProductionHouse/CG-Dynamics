import { deriveMcpIdempotencyKey, isUuid } from './projectContext.ts'

type CalendarPeopleActor = {
  profileId: string; role: string; contextKind: string; connection: { profileId: string }
  supabase: { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string } | null }> }
}

type PeopleSnapshot = { event_id: string; updated_at: string; people: Array<{ id: string; full_name: string; is_active: boolean }>; editable: boolean; saved?: boolean; request_id?: string; receipt?: unknown }
function validSnapshot(value: unknown, eventId: unknown): value is PeopleSnapshot {
  if (!value || typeof value !== 'object') return false
  const row = value as PeopleSnapshot
  return row.event_id === eventId && typeof row.updated_at === 'string' && Number.isFinite(Date.parse(row.updated_at))
    && typeof row.editable === 'boolean' && Array.isArray(row.people) && row.people.length <= 32
    && new Set(row.people.map(p => p?.id)).size === row.people.length
    && row.people.every(p => p && isUuid(p.id) && typeof p.full_name === 'string' && typeof p.is_active === 'boolean')
}

export async function calendarEventPeople(staff: CalendarPeopleActor, input: Record<string, unknown>, write: boolean) {
  if (!['staff', 'company_admin'].includes(staff.contextKind) || !['admin', 'manager', 'staff', 'team'].includes(staff.role)) {
    return { error: 'Calendar people requires an authorised staff or company-admin context.' }
  }
  if (write && !['admin', 'manager'].includes(staff.role)) return { error: 'A calendar manager must change event assignments.' }
  if (!isUuid(input.event_id)) return { error: 'Read the exact calendar event first; an event_id is required.' }
  const args: Record<string, unknown> = {
    p_actor: staff.profileId, p_principal: staff.connection.profileId, p_context: staff.contextKind, p_event_id: input.event_id,
  }
  if (write) {
    if (!Array.isArray(input.profile_ids) || input.profile_ids.length > 32 || input.profile_ids.some(id => !isUuid(id))
      || new Set(input.profile_ids).size !== input.profile_ids.length || !isUuid(input.idempotency_key)
      || typeof input.expected_updated_at !== 'string' || !/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(input.expected_updated_at)
      || !Number.isFinite(Date.parse(input.expected_updated_at))) return { error: 'Use the exact read revision and distinct active staff profile IDs (maximum 32). Resolve names with list_assignable_staff; never guess IDs.' }
    Object.assign(args, { p_profile_ids: input.profile_ids, p_expected_updated_at: input.expected_updated_at, p_request_id: input.idempotency_key })
  } else if (input.check_request_key !== undefined) {
    if (typeof input.check_request_key !== 'string' || !input.check_request_key.trim()) return { error: 'check_request_key must be the original non-empty request key.' }
    args.p_request_id = await deriveMcpIdempotencyKey(staff.profileId, 'set_calendar_event_people', input.check_request_key.trim())
  }
  try {
    const { data, error } = await staff.supabase.rpc('mcp_calendar_event_people', args)
    if (error && ['PGRST202', '42883'].includes(error.code ?? '')) return { error: 'CALENDAR_PEOPLE_NOT_RELEASED', message: 'The calendar people backend is not installed here. No assignment was submitted.' }
    if (error) return { error: error.code === '40001' ? 'CALENDAR_REVISION_CHANGED' : 'CALENDAR_PEOPLE_UNCONFIRMED',
      message: 'Read current event people before retrying. Preserve the original request key; no Microsoft write or invitation is claimed.' }
    const row = data
    if (!validSnapshot(row, input.event_id)
      || (row.receipt != null && (!validSnapshot(row.receipt, input.event_id) || row.receipt.saved !== true || row.receipt.request_id !== args.p_request_id))
      || (write && (row.saved !== true || row.request_id !== input.idempotency_key || JSON.stringify(row.people.map(p => p.id)) !== JSON.stringify(input.profile_ids)))) return { error: 'CALENDAR_PEOPLE_RECEIPT_INVALID', message: 'The saved assignment could not be verified. Read current event people before another write.' }
    return { ...row, scope: 'Dynamics event assignment only; no Outlook changes, invitations, reminders or tasks created.' }
  } catch { return { error: 'CALENDAR_PEOPLE_UNCONFIRMED', message: 'Read current people with check_request_key before retrying the same request.' } }
}
