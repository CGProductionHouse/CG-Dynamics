import { supabase } from './supabase'
import { listPlannerAssignmentDirectory } from './planner'

export interface CalendarPerson { id: string; full_name: string; is_active: boolean }
export interface CalendarPeopleSnapshot {
  event_id: string
  updated_at: string
  people: CalendarPerson[]
  editable: boolean
  legacy_lead: string | null
  request_id?: string
  saved?: boolean
  receipt?: CalendarPeopleSnapshot | null
}
export interface CalendarPeopleAttempt {
  eventId: string; profileIds: string[]; expectedUpdatedAt: string; requestId: string
}

export function validCalendarPeopleSnapshot(value: unknown, eventId: string): value is CalendarPeopleSnapshot {
  if (!value || typeof value !== 'object') return false
  const row = value as CalendarPeopleSnapshot
  return row.event_id === eventId && typeof row.updated_at === 'string' && Number.isFinite(Date.parse(row.updated_at))
    && typeof row.editable === 'boolean' && Array.isArray(row.people)
    && row.people.length <= 32 && new Set(row.people.map(p => p?.id)).size === row.people.length
    && row.people.every(p => p && typeof p.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p.id) && typeof p.full_name === 'string' && typeof p.is_active === 'boolean')
}

export async function readCalendarPeople(eventId: string, requestId?: string) {
  try {
    const { data, error } = await supabase.rpc('read_company_calendar_event_people', { p_event_id: eventId, p_request_id: requestId ?? null })
    if (error || !validCalendarPeopleSnapshot(data, eventId)
      || (data.receipt != null && (!validCalendarPeopleSnapshot(data.receipt, eventId) || data.receipt.saved !== true || data.receipt.request_id !== requestId))) return { data: null, error: 'People could not be loaded. Retry before editing.' }
    return { data, error: null }
  } catch { return { data: null, error: 'People could not be loaded. Retry before editing.' } }
}

export async function saveCalendarPeople(attempt: CalendarPeopleAttempt) {
  try {
    const { data, error } = await supabase.rpc('set_company_calendar_event_people', {
      p_event_id: attempt.eventId, p_profile_ids: attempt.profileIds,
      p_expected_updated_at: attempt.expectedUpdatedAt, p_request_id: attempt.requestId,
    })
    if (!error && validCalendarPeopleSnapshot(data, attempt.eventId) && data.request_id === attempt.requestId && data.saved === true
      && JSON.stringify(data.people.map(p => p.id)) === JSON.stringify(attempt.profileIds)) return { data, error: null }
    const rejected = !!error && ['40001', '22023', '42501', 'P0002'].includes(error.code ?? '')
    return { data: null, rejected, error: error?.code === '40001' ? 'Event changed. Reload and review people before saving.' : rejected ? 'Assignment refused. Review the current event and active staff before saving.' : 'Save not confirmed. Check the saved people before trying again.' }
  } catch { return { data: null, error: 'Save not confirmed. Check the saved people before trying again.' } }
}

export async function listCalendarStaff() {
  try { return await listPlannerAssignmentDirectory() }
  catch { return { data: null, error: { message: 'Staff directory unavailable' } } }
}
