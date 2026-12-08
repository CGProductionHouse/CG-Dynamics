// Read-only recipient evidence shared by the staff UI and MCP. Labels are never IDs.
export interface CalendarMembership { event_id: string; profile_id: string }
export interface CalendarMembershipIndex {
  state: 'available' | 'not_installed' | 'unavailable'
  memberships: CalendarMembership[]
  error: string | null
}
type ReadPage = (eventIds: string[], from: number, to: number) => PromiseLike<{ data: unknown; error: { code?: string } | null }>
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value)
const unavailable = (): CalendarMembershipIndex => ({ state: 'unavailable', memberships: [], error: 'Calendar staff assignments could not be verified. Personal event coverage is incomplete.' })

export async function readCalendarMembershipIndex(eventIds: string[], readPage: ReadPage): Promise<CalendarMembershipIndex> {
  if (eventIds.length > 1000 || eventIds.some(id => !uuid(id)) || new Set(eventIds).size !== eventIds.length) return unavailable()
  const memberships: CalendarMembership[] = [], seen = new Set<string>()
  try {
    for (let offset = 0; offset < eventIds.length; offset += 100) {
      const ids = eventIds.slice(offset, offset + 100), allowed = new Set(ids)
      const counts = new Map<string, number>()
      // Assignment schema permits at most32 people/event. One final empty page is allowed.
      for (let from = 0; from <= ids.length * 32; from += 250) {
        const result = await readPage(ids, from, from + 249)
        if (result.error) return offset === 0 && from === 0 && ['42P01', 'PGRST205'].includes(result.error.code ?? '')
          ? { state: 'not_installed', memberships: [], error: 'Calendar staff assignments are not installed here. Only legacy-name matches are available.' }
          : unavailable()
        if (!Array.isArray(result.data) || result.data.length > 250) return unavailable()
        for (const row of result.data as CalendarMembership[]) {
          if (!row || !allowed.has(row.event_id) || !uuid(row.profile_id)) return unavailable()
          const key = `${row.event_id}/${row.profile_id}`
          const count = (counts.get(row.event_id) ?? 0) + 1
          if (seen.has(key) || count > 32) return unavailable()
          seen.add(key); counts.set(row.event_id, count); memberships.push({ event_id: row.event_id, profile_id: row.profile_id })
        }
        if (result.data.length < 250) break
      }
    }
    return { state: 'available', memberships, error: null }
  } catch { return unavailable() }
}

export type CalendarAssignmentBasis = 'verified_staff' | 'legacy_name' | 'company_context'
type EventOwnership = { id: string; assigned_to_name?: string | null; status?: string; superseded_by_event_id?: unknown; microsoft_source_removed_at?: unknown }
export function calendarAssignmentBasis(event: EventOwnership, index: CalendarMembershipIndex, profileId: string | null | undefined, fullName: string | null | undefined): CalendarAssignmentBasis | null {
  if (!profileId || index.state === 'unavailable' || ['completed', 'cancelled'].includes(event.status ?? '')
    || event.superseded_by_event_id || event.microsoft_source_removed_at) return null
  const members = index.memberships.filter(row => row.event_id === event.id)
  if (members.length) return members.some(row => row.profile_id === profileId) ? 'verified_staff' : null
  if (!event.assigned_to_name?.trim()) return 'company_context'
  return fullName?.trim() && event.assigned_to_name.trim().toLowerCase() === fullName.trim().toLowerCase() ? 'legacy_name' : null
}

export const CALENDAR_ASSIGNMENT_LABELS: Record<CalendarAssignmentBasis, string> = {
  verified_staff: 'Assigned to you', legacy_name: 'Recorded by name', company_context: 'Company calendar',
}
