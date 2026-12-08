import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { CompanyCalendarEvent } from '../lib/companyCalendar'
import type { CalendarTaskRow } from '../lib/planner'
import { businessDateKey, formatBusinessDate, formatBusinessTime } from '../lib/businessTime'
import { calendarEventOnDay, layoutCalendarDay, type TimedCalendarView } from '../lib/calendarTimeGrid'
import { WorkspaceIcon } from './ui/WorkspaceIcon'

const HOUR_HEIGHT = 56
const time = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`
const label = (date: string) => formatBusinessDate(`${date}T12:00:00+02:00`, { weekday: 'long', day: 'numeric', month: 'long' })

export function CalendarTimeGrid({ view, dates, events, tasksByDate, canManage, onOpen, onAdd, onSelectDate, renderTask }: {
  view: TimedCalendarView
  dates: string[]
  events: CompanyCalendarEvent[]
  tasksByDate: Map<string, CalendarTaskRow[]>
  canManage: boolean
  onOpen: (event: CompanyCalendarEvent) => void
  onAdd: (date: string, minutes: number) => void
  onSelectDate: (date: string) => void
  renderTask: (task: CalendarTaskRow) => ReactNode
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const rangeKey = dates.join('/')
  const [slotFocus, setSlotFocus] = useState({ scope: rangeKey, slot: '0/9' })
  const activeSlot = slotFocus.scope === rangeKey ? slotFocus.slot : '0/9'
  useEffect(() => { if (scrollRef.current) scrollRef.current.scrollTop = 8 * HOUR_HEIGHT }, [rangeKey])
  const title = view === 'day' ? 'Day calendar' : view === 'workweek' ? 'Work week calendar' : 'Week calendar'
  return <section className="calendar-timed" aria-label={title}>
    <h2 className="calendar-timed-range">{formatBusinessDate(`${dates[0]}T12:00:00+02:00`, { day: 'numeric', month: 'short', year: 'numeric' })}{dates.length > 1 && ` – ${formatBusinessDate(`${dates[dates.length - 1]}T12:00:00+02:00`, { day: 'numeric', month: 'short', year: 'numeric' })}`}</h2>
    <div className="calendar-timed-caption"><span><WorkspaceIcon name="clock" />South Africa · SAST</span><span>{canManage ? 'Choose a time to add an event' : 'Open an event for details'}</span></div>
    <div className="calendar-timed-scroll" ref={scrollRef} tabIndex={0} aria-label="Calendar time grid, scroll to see all hours and days">
      <div className="calendar-timed-surface" style={{ minWidth: dates.length === 1 ? 300 : 56 + dates.length * 170 }}>
        <div className="calendar-timed-head" style={{ gridTemplateColumns: `56px repeat(${dates.length}, minmax(0, 1fr))` }}>
          <span className="calendar-timed-zone">SAST</span>
          {dates.map(date => <div className={`calendar-timed-day ${date === businessDateKey() ? 'is-today' : ''}`} key={date}>
            <button type="button" onClick={() => onSelectDate(date)} aria-label={`Show ${label(date)}`}><span>{formatBusinessDate(`${date}T12:00:00+02:00`, { weekday: 'short' })} · {formatBusinessDate(`${date}T12:00:00+02:00`, { month: 'short' })}</span><strong>{date.slice(-2)}</strong></button>
            {canManage && <button type="button" className="calendar-timed-add" aria-label={`Add event on ${label(date)}`} onClick={() => onAdd(date, 9 * 60)}><WorkspaceIcon name="plus" /></button>}
          </div>)}
        </div>
        <div className="calendar-timed-summary" style={{ gridTemplateColumns: `56px repeat(${dates.length}, minmax(0, 1fr))` }}>
          <span className="calendar-timed-zone">All day<br />& due</span>
          {dates.map(date => <div className="calendar-timed-day-summary" key={date} aria-label={`All-day events and due tasks for ${label(date)}`}>
            {events.filter(event => event.all_day && calendarEventOnDay(event, date)).map(event => <button className="calendar-timed-all-day" key={event.id} type="button" onClick={() => onOpen(event)}><WorkspaceIcon name="calendar" /><span>{event.title}</span></button>)}
            {(tasksByDate.get(date) ?? []).map(task => <div className="calendar-timed-due" key={task.id}>{renderTask(task)}</div>)}
          </div>)}
        </div>
        <div className="calendar-timed-body" style={{ gridTemplateColumns: `56px repeat(${dates.length}, minmax(0, 1fr))` }}>
          <div className="calendar-timed-hours">{Array.from({ length: 24 }, (_, hour) => <span style={{ height: HOUR_HEIGHT }} key={hour}>{time(hour * 60)}</span>)}</div>
          {dates.map((date, day) => <div key={date} className="calendar-timed-column" data-time-date={date} style={{ height: 24 * HOUR_HEIGHT }}>
            {Array.from({ length: 24 }, (_, hour) => canManage ? <button
              key={hour} type="button" className="calendar-time-slot" style={{ top: hour * HOUR_HEIGHT, height: HOUR_HEIGHT }}
              data-slot-day={day} data-slot-hour={hour} tabIndex={activeSlot === `${day}/${hour}` ? 0 : -1}
              aria-label={`Add event ${label(date)} at ${time(hour * 60)} SAST`}
              onFocus={() => setSlotFocus({ scope: rangeKey, slot: `${day}/${hour}` })} onClick={() => onAdd(date, hour * 60)}
              onKeyDown={event => {
                const nextDay = Math.min(dates.length - 1, Math.max(0, day + (event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0)))
                const nextHour = event.key === 'Home' ? 0 : event.key === 'End' ? 23 : Math.min(23, Math.max(0, hour + (event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0)))
                if (!['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
                event.preventDefault()
                scrollRef.current?.querySelector<HTMLButtonElement>(`[data-slot-day="${nextDay}"][data-slot-hour="${nextHour}"]`)?.focus()
              }}><span><WorkspaceIcon name="plus" />{time(hour * 60)}</span></button> : <div key={hour} className="calendar-time-rule" style={{ top: hour * HOUR_HEIGHT, height: HOUR_HEIGHT }} />)}
            {layoutCalendarDay(events, date, 32 / HOUR_HEIGHT * 60).map(row => <button key={row.event.id} type="button" className={`calendar-timed-event ${row.event.status === 'cancelled' ? 'is-cancelled' : ''}`}
              style={{ top: row.start / 60 * HOUR_HEIGHT, height: Math.max(30, (row.end - row.start) / 60 * HOUR_HEIGHT - 2), left: `calc(${row.column / row.columns * 100}% + 3px)`, width: `calc(${100 / row.columns}% - 6px)` }}
              onClick={() => onOpen(row.event)}
              aria-label={`Open ${row.event.title}, ${label(date)}, ${formatBusinessTime(row.event.start_at)} SAST${row.event.end_at ? ` until ${formatBusinessDate(row.event.end_at, { day: 'numeric', month: 'short' })} ${formatBusinessTime(row.event.end_at)}` : ', end time not set'}`}
              title={`${row.event.title}${row.event.location ? ' · ' + row.event.location : ''}`}>
              <strong>{row.event.title}</strong><span>{time(row.start)}–{row.event.end_at ? time(row.end) : 'End not set'}</span>
              {row.event.assigned_to_name && <small>{row.event.assigned_to_name}</small>}
            </button>)}
          </div>)}
        </div>
      </div>
    </div>
  </section>
}
