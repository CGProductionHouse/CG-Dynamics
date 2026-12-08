import { calendarAssignmentBasis, readCalendarMembershipIndex } from '../_shared/calendarRecipients.ts'

type ReadMembers = Parameters<typeof readCalendarMembershipIndex>[1]
export async function personalCalendarReadback(rows: unknown, profileId: string, fullName: string | null, readMembers: ReadMembers) {
  const failed = { assigned_calendar_events: [], calendar_assignment_status: { state: 'unavailable', event_range_complete: false }, error: 'Personal calendar assignments could not be verified.' }
  if (!Array.isArray(rows) || rows.length > 501 || rows.some(row => !row || typeof row.id !== 'string'
    || typeof row.title !== 'string' || typeof row.start_at !== 'string' || !Number.isFinite(Date.parse(row.start_at)))
    || new Set(rows.map(row => row.id)).size !== rows.length) return failed
  const observed = rows.slice(0, 500) as Array<{ id: string; title: string; start_at: string; assigned_to_name: string | null; status: string }>
  const evidence = await readCalendarMembershipIndex(observed.map(row => row.id), readMembers)
  return {
    assigned_calendar_events: observed.flatMap(row => {
      const basis = calendarAssignmentBasis(row, evidence, profileId, fullName)
      return basis && basis !== 'company_context' ? [{ ...row, assignment_basis: basis }] : []
    }),
    calendar_assignment_status: { state: evidence.state, event_range_complete: rows.length <= 500 },
    error: evidence.error ?? (rows.length > 500 ? 'Calendar range exceeds500 events; personal event coverage is incomplete.' : null),
  }
}
