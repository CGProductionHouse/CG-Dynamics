import { supabase } from './supabase'
import { readCalendarMembershipIndex } from '../../supabase/functions/_shared/calendarRecipients.ts'

export { calendarAssignmentBasis, CALENDAR_ASSIGNMENT_LABELS } from '../../supabase/functions/_shared/calendarRecipients.ts'
export type { CalendarAssignmentBasis, CalendarMembershipIndex } from '../../supabase/functions/_shared/calendarRecipients.ts'

export function readCalendarAssignments(eventIds: string[]) {
  return readCalendarMembershipIndex(eventIds, (ids, from, to) => supabase.from('company_calendar_event_assignees')
    .select('event_id,profile_id').in('event_id', ids).order('event_id').order('profile_id').range(from, to))
}
