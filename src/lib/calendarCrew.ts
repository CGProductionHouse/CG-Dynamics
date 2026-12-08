import type { CalendarMembershipIndex } from '../../supabase/functions/_shared/calendarRecipients.ts'
import type { CalendarInterval } from './calendarTimeGrid.ts'

type CrewEvent = CalendarInterval & { status: string; assigned_to_name?: string | null; microsoft_source_removed_at?: unknown; superseded_by_event_id?: unknown }
export function calendarCrewEvidence<T extends CrewEvent>(events: readonly T[], index: CalendarMembershipIndex, profileId = '') {
  const active = events.filter(event => !['cancelled', 'completed'].includes(event.status) && !event.microsoft_source_removed_at && !event.superseded_by_event_id)
  const members = new Map<string, Set<string>>()
  if (index.state === 'available') for (const row of index.memberships) {
    if (!members.has(row.event_id)) members.set(row.event_id, new Set())
    members.get(row.event_id)!.add(row.profile_id)
  }
  const filtered = profileId ? index.state === 'available' ? events.filter(event => members.get(event.id)?.has(profileId)) : [] : [...events]
  const missingEnd = active.filter(event => members.get(event.id)?.size && (!profileId || members.get(event.id)?.has(profileId)) && !event.end_at).length
  const namedOnly = active.filter(event => !members.get(event.id)?.size && event.assigned_to_name?.trim()).length
  const unlinked = active.filter(event => !members.get(event.id)?.size).length
  const rows = active.filter(event => members.get(event.id)?.size && event.end_at && Number.isFinite(Date.parse(event.start_at)) && Date.parse(event.end_at) > Date.parse(event.start_at))
    .sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at) || a.id.localeCompare(b.id))
  const overlaps: { first: T; second: T; profileIds: string[] }[] = []
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    if (Date.parse(rows[j].start_at) >= Date.parse(rows[i].end_at!)) break
    const shared = [...members.get(rows[i].id)!].filter(id => members.get(rows[j].id)?.has(id) && (!profileId || id === profileId)).sort()
    if (shared.length) {
      if (overlaps.length === 20) return { filtered, overlaps, more: true, missingEnd, namedOnly, unlinked, verified: index.state === 'available' }
      overlaps.push({ first: rows[i], second: rows[j], profileIds: shared })
    }
  }
  return { filtered, overlaps, more: false, missingEnd, namedOnly, unlinked, verified: index.state === 'available' }
}
