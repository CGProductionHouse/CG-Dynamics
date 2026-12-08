import { useEffect, useEffectEvent, useState } from 'react'
import { readCalendarAssignments, type CalendarMembershipIndex } from '../lib/calendarRecipients'
import { listCalendarStaff } from '../lib/calendarPeople'
import type { CompanyCalendarEvent } from '../lib/companyCalendar'
import type { PlannerAssignmentDirectoryEntry } from '../lib/planner'
import { isStaffRole } from '../lib/roles'

const unavailable: CalendarMembershipIndex = { state: 'unavailable', memberships: [], error: 'Staff assignments could not be checked. Retry when connected.' }
interface Snapshot { key: string; attempt: number; index: CalendarMembershipIndex; staff: PlannerAssignmentDirectoryEntry[]; directoryError: boolean }

// Opt-in bounded reads reuse the same paged membership reader as My Day/MCP.
// A changed actor/range/revision cannot display the previous scope's evidence.
export function useCalendarCrew(enabled: boolean, events: CompanyCalendarEvent[], actorId: string | undefined, rangeKey: string) {
  const revision = events.map(event => `${event.id}/${event.updated_at}`).sort().join('|')
  const key = `${actorId}/${rangeKey}/${revision}`
  const [attempt, setAttempt] = useState(0)
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const readScope = useEffectEvent(() => Promise.all([readCalendarAssignments(events.map(event => event.id)), listCalendarStaff()]))
  useEffect(() => {
    if (!enabled || !actorId) return
    let cancelled = false
    void readScope().then(([index, directory]) => {
      if (!cancelled) setSnapshot({ key, attempt, index, staff: (directory.data ?? []).filter(person => person.is_active && isStaffRole(person.role)), directoryError: !!directory.error })
    }).catch(() => { if (!cancelled) setSnapshot({ key, attempt, index: unavailable, staff: [], directoryError: true }) })
    return () => { cancelled = true }
  }, [enabled, actorId, key, attempt])
  const current = enabled && snapshot?.key === key && snapshot.attempt === attempt ? snapshot : null
  return { loading: enabled && !current, index: current?.index ?? unavailable, staff: current?.staff ?? [], directoryError: current?.directoryError ?? false, retry: () => setAttempt(value => value + 1) }
}
