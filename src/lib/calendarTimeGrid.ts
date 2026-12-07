import { addBusinessDays, businessDateKey, businessDayBoundaryIso } from './businessTime.ts'

export type CalendarViewMode = 'calendar' | 'agenda' | 'day' | 'workweek' | 'week'
export type TimedCalendarView = 'day' | 'workweek' | 'week'

export function isCalendarDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number(value.slice(0, 4)) >= 1900 &&
    Number(value.slice(0, 4)) <= 9999 && businessDateKey(`${value}T12:00:00+02:00`) === value
}

export function calendarDateRange(view: CalendarViewMode, month: string, focus: string) {
  const anchor = isCalendarDate(focus) && focus.startsWith(month + '-') ? focus : `${month}-01`
  if (view === 'calendar' || view === 'agenda') {
    const [year, number] = month.split('-').map(Number)
    const count = new Date(Date.UTC(year, number, 0)).getUTCDate()
    return { start: `${month}-01`, end: addBusinessDays(`${month}-01`, count), dates: Array.from({ length: count }, (_, i) => addBusinessDays(`${month}-01`, i)) }
  }
  const weekday = new Date(`${anchor}T12:00:00Z`).getUTCDay()
  const start = view === 'day' ? anchor : addBusinessDays(anchor, -((weekday + 6) % 7))
  const count = view === 'day' ? 1 : view === 'workweek' ? 5 : 7
  return { start, end: addBusinessDays(start, count), dates: Array.from({ length: count }, (_, i) => addBusinessDays(start, i)) }
}

export interface CalendarInterval {
  id: string
  start_at: string
  end_at: string | null
  all_day: boolean
}

export function calendarEventEnd(event: CalendarInterval): number {
  return event.end_at ? Date.parse(event.end_at) : Date.parse(event.start_at) + (event.all_day ? 24 : 1) * 3_600_000
}

export function calendarEventOnDay(event: CalendarInterval, date: string): boolean {
  const start = Date.parse(event.start_at), end = calendarEventEnd(event)
  return Number.isFinite(start) && Number.isFinite(end) && end > start &&
    start < Date.parse(businessDayBoundaryIso(date, 1)) && end > Date.parse(businessDayBoundaryIso(date))
}

// Clip to SAST day boundaries before allocating columns. Concurrent company
// events are not a claim that the same crew member is double booked.
export function layoutCalendarDay<T extends CalendarInterval>(events: readonly T[], date: string, minimumDisplayMinutes = 0) {
  const boundary = Date.parse(businessDayBoundaryIso(date))
  const rows = events.filter(event => !event.all_day && calendarEventOnDay(event, date)).map(event => ({
    event, start: Math.max(0, (Date.parse(event.start_at) - boundary) / 60_000),
    end: Math.min(1440, (calendarEventEnd(event) - boundary) / 60_000), column: 0, columns: 1,
  })).sort((a, b) => a.start - b.start || b.end - a.end || a.event.id.localeCompare(b.event.id))
  let group: typeof rows = [], groupEnd = -1, columnEnds: number[] = []
  const finish = () => { for (const row of group) row.columns = columnEnds.length }
  for (const row of rows) {
    if (row.start >= groupEnd) { finish(); group = []; columnEnds = []; groupEnd = -1 }
    let column = columnEnds.findIndex(end => end <= row.start)
    if (column < 0) column = columnEnds.length
    const displayEnd = Math.max(row.end, row.start + minimumDisplayMinutes)
    row.column = column; columnEnds[column] = displayEnd; group.push(row)
    groupEnd = Math.max(groupEnd, displayEnd)
  }
  finish()
  return rows
}
