import { useEffect, useEffectEvent, useMemo, useRef, useState, useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ActionButton } from '../../components/ui/Buttons'
import { EmptyState } from '../../components/ui/States'
import { ClientPicker } from '../../components/ClientPicker'
import { useAuth } from '../../contexts/AuthContext'
import {
  listCompanyEvents,
  createCompanyEvent,
  getCompanyEvent,
  updateCompanyEvent,
  supersedeNativeCompanyEvent,
  setCompanyEventClientVisibility,
  EVENT_TYPES,
  EVENT_TYPE_LABELS,
  EVENT_STATUS_LABELS,
  type CompanyCalendarEvent,
  type CompanyEventType,
  type CompanyEventStatus,
  type CompanyEventInput,
} from '../../lib/companyCalendar'
import {
  PLANNER_TASK_STATUS_LABELS,
  listPlannerTasksDueBetween,
  type CalendarTaskRow,
} from '../../lib/planner'
import { materializeRecurringTasks } from '../../lib/recurrence'
import { addBusinessDays, businessDateKey, businessDayBoundaryIso, businessMonthKey, formatBusinessDate, formatBusinessTime } from '../../lib/businessTime'
import { isManagerRole } from '../../lib/roles'
import { useVisualViewportBottomInset } from '../../lib/mobileViewport'
import { reconcileCalendarLogicalItems } from '../../lib/calendarIdentity'
import { isOperationallyCompletedStatus } from '../../lib/taskLifecycle'
import { isPlannerMonth, shiftPlannerMonth } from '../../lib/plannerViews'
import { changedCompanyEventFields } from '../../lib/companyCalendarDraft'
import { CalendarPeoplePanel } from '../../components/CalendarPeoplePanel'
import { useVisibleReadRefresh } from '../../hooks/useVisibleReadRefresh'
import { isCalendarEventId } from '../../lib/calendarEventLink'
import { WorkspaceIcon } from '../../components/ui/WorkspaceIcon'
import { CalendarTimeGrid } from '../../components/CalendarTimeGrid'
import { calendarDateRange, isCalendarDate, type CalendarViewMode } from '../../lib/calendarTimeGrid'
import { useCalendarCrew } from '../../hooks/useCalendarCrew'
import { calendarCrewEvidence } from '../../lib/calendarCrew'

type EventFilter = 'all' | 'cancelled' | CompanyEventType

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const EVENT_ORDER: Record<CompanyEventType, number> = {
  meeting: 0,
  shoot: 1,
  content_run: 2,
  client_event: 3,
  internal: 4,
  deadline: 5,
}

function sortEvents(events: CompanyCalendarEvent[]): CompanyCalendarEvent[] {
  return [...events].sort((a, b) => {
    const dateCmp = a.start_at.localeCompare(b.start_at)
    if (dateCmp !== 0) return dateCmp
    return (EVENT_ORDER[a.event_type] ?? 99) - (EVENT_ORDER[b.event_type] ?? 99)
  })
}

function formatEventTime(dateStr: string) {
  const d = new Date(dateStr)
  const eventKey = businessDateKey(d)
  const today = businessDateKey()
  const diff = (Date.parse(`${eventKey}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000
  const datePart = diff === 0 ? 'Today'
    : diff === 1 ? 'Tomorrow'
    : diff < 0 && diff > -2 ? 'Yesterday'
    : formatBusinessDate(d, { day: 'numeric', month: 'short', year: 'numeric' })

  const timePart = formatBusinessTime(d)
  return { datePart, timePart, full: `${datePart} · ${timePart}` }
}

function formatShortDate(dateStr: string) {
  return formatBusinessDate(`${dateStr}T12:00:00+02:00`, { weekday: 'short', day: 'numeric', month: 'short' })
}

function formatReviewDateTime(value: string | null): string {
  if (!value) return 'No end time'
  return `${formatBusinessDate(value, { day: 'numeric', month: 'short', year: 'numeric' })} · ${formatBusinessTime(value)}`
}

function monthKey(date: Date) {
  return businessMonthKey(date)
}

function localDateKey(value: string | Date) {
  return businessDateKey(value)
}

function eventEndTimestamp(event: CompanyCalendarEvent): number {
  if (event.end_at) return Date.parse(event.end_at)
  return Date.parse(event.start_at) + (event.all_day ? 24 : 1) * 60 * 60 * 1000
}

function eventOccursOnDate(event: CompanyCalendarEvent, date: string): boolean {
  const dayStart = Date.parse(businessDayBoundaryIso(date))
  const dayEnd = Date.parse(businessDayBoundaryIso(date, 1))
  return Date.parse(event.start_at) < dayEnd && eventEndTimestamp(event) > dayStart
}

function monthDates(month: string): string[] {
  const [year, monthNumber] = month.split('-').map(Number)
  const count = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  return Array.from({ length: count }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`)
}

function isoToLocalDateTimeInput(value: string | null): string {
  if (!value) return ''
  const date = businessDateKey(value)
  return date ? `${date}T${formatBusinessTime(value)}` : ''
}

function localDateTimeInputToIso(value: string): string {
  return new Date(`${value}:00+02:00`).toISOString()
}

function shiftMonth(key: string, amount: number) {
  return shiftPlannerMonth(key, amount)
}

function formatMonthHeading(key: string) {
  const [year, month] = key.split('-').map(Number)
  return new Date(year, month - 1, 1).toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' })
}

function statusStyle(status: CompanyEventStatus) {
  switch (status) {
    case 'confirmed': return 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300'
    case 'completed': return 'border-brand-teal/25 bg-brand-teal/10 text-[#2dd4bf]'
    case 'cancelled': return 'border-red-400/25 bg-red-400/10 text-red-300'
    default: return 'border-amber-400/25 bg-amber-400/10 text-amber-300'
  }
}

function eventTypeStyle(eventType: CompanyEventType) {
  switch (eventType) {
    case 'meeting': return 'border-sky-400/25 bg-sky-400/10 text-sky-300'
    case 'shoot': return 'border-purple-400/25 bg-purple-400/10 text-purple-300'
    case 'content_run': return 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300'
    case 'client_event': return 'border-brand-accent/25 bg-brand-accent/10 text-[#f2b66f]'
    case 'deadline': return 'border-red-400/25 bg-red-400/10 text-red-300'
    default: return 'border-white/20 bg-white/10 text-white/70'
  }
}

// Optional operational layer: dated Planner tasks. Client Schedule package
// deliverables stay in Client Schedule / Master Schedule, not CG Calendar.
const TASK_CHIP_CLS = 'border-amber-300/25 bg-amber-300/[0.08] text-amber-200'

interface CalendarLayers {
  events: boolean
  tasks: boolean
}

interface DayPanelData {
  date: string
  events: CompanyCalendarEvent[]
  tasks: CalendarTaskRow[]
}

export default function CompanyCalendarPage() {
  const { profile } = useAuth()
  const [searchParams] = useSearchParams()
  const requestedEventId = searchParams.get('event')
  const [linkError, setLinkError] = useState<string | null>(null)
  const [pendingLinkedEvent, setPendingLinkedEvent] = useState<CompanyCalendarEvent | null>(null)
  const [linkRetry, setLinkRetry] = useState(0)
  const [events, setEvents] = useState<CompanyCalendarEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshError, setRefreshError] = useState<string | null>(null)
  const [tableMissing, setTableMissing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<EventFilter>('all')
  const [peopleOpen, setPeopleOpen] = useState(false)
  const [crewSelection, setCrewSelection] = useState({ actor: profile?.id, person: '' })
  const [selectedMonth, setSelectedMonth] = useState(monthKey(new Date()))
  const [selectedDate, setSelectedDate] = useState(businessDateKey())
  const [viewMode, setViewMode] = useState<CalendarViewMode>('calendar')
  const timedView = viewMode === 'day' || viewMode === 'workweek' || viewMode === 'week'
  const calendarRange = useMemo(() => calendarDateRange(viewMode, selectedMonth, selectedDate), [viewMode, selectedMonth, selectedDate])
  const rangeStart = calendarRange.start, rangeEnd = calendarRange.end
  const rangeKey = `${rangeStart}/${rangeEnd}`
  const [drawerEvent, setDrawerEvent] = useState<CompanyCalendarEvent | null>(null)
  const [layers, setLayers] = useState<CalendarLayers>({ events: true, tasks: false })
  const [monthTasks, setMonthTasks] = useState<CalendarTaskRow[]>([])
  const [tasksLoadedFor, setTasksLoadedFor] = useState<string | null>(null)
  const [taskLayerRetry, setTaskLayerRetry] = useState(0)
  const [dayPanel, setDayPanel] = useState<DayPanelData | null>(null)
  const [layerErrors, setLayerErrors] = useState<{ tasks: string | null; recurrence: string | null }>({ tasks: null, recurrence: null })
  const [recurrenceMigrationNeeded, setRecurrenceMigrationNeeded] = useState(false)
  const [supersessionMigrationNeeded, setSupersessionMigrationNeeded] = useState(false)
  const [resolvingCandidateId, setResolvingCandidateId] = useState<string | null>(null)
  const [resolutionError, setResolutionError] = useState<string | null>(null)
  const [showReviewPanel, setShowReviewPanel] = useState(false)
  const loadRequestRef = useRef(0)

  const canManage = isManagerRole(profile?.role)

  async function load(background = false) {
    const requestId = ++loadRequestRef.current
    if (background) setRefreshing(true)
    else { setLoading(true); setError(null); setTableMissing(false); setSupersessionMigrationNeeded(false) }
    try {
      const result = await listCompanyEvents(
        businessDayBoundaryIso(rangeStart),
        businessDayBoundaryIso(rangeEnd),
      )
      if (requestId !== loadRequestRef.current) return
      if (background && (result.tableMissing || result.error || !Array.isArray(result.data))) {
        setRefreshError('Could not refresh the calendar. Showing last loaded events; dates and people may have changed.'); return
      }
      setRefreshError(null)
      setSupersessionMigrationNeeded(Boolean(result.supersessionMigrationNeeded))
      if (result.tableMissing) {
        setTableMissing(true)
        setEvents([])
        return
      }
      if (result.error) {
        setError(result.error.message)
        setEvents([])
        return
      }
      setEvents(result.data ?? [])
      if (background && layers.tasks) setTaskLayerRetry(value => value + 1)
    } catch {
      if (requestId !== loadRequestRef.current) return
      if (background) setRefreshError('Could not refresh the calendar. Showing last loaded events; dates and people may have changed.')
      else { setError('Could not load events.'); setEvents([]) }
    } finally {
      if (requestId === loadRequestRef.current) { setLoading(false); setRefreshing(false) }
    }
  }

  const loadEvent = useEffectEvent(load)

  useEffect(() => {
    const requests = loadRequestRef
    const timer = window.setTimeout(() => { void loadEvent() }, 0)
    return () => { window.clearTimeout(timer); requests.current++ }
  }, [rangeStart, rangeEnd, profile?.id])
  useVisibleReadRefresh(() => load(true), profile?.id ? `${profile.id}/${rangeKey}` : undefined, loading || refreshing || drawerEvent !== null)
  const openLinkedEvent = useEffectEvent((event: CompanyCalendarEvent) => {
    if (drawerEvent) { setPendingLinkedEvent(event); return }
    setSelectedMonth(businessMonthKey(event.start_at)); setSelectedDate(businessDateKey(event.start_at)); setDrawerEvent(event)
  })
  useEffect(() => {
    if (!profile?.id || requestedEventId === null) return
    let cancelled = false
    void (async () => {
      if (!isCalendarEventId(requestedEventId)) { if (!cancelled) setLinkError('This calendar link is invalid. Choose an event below.'); return }
      try {
        const result = await getCompanyEvent(requestedEventId)
        if (cancelled) return
        if (result.error || !result.data || result.data.id !== requestedEventId || result.data.superseded_by_event_id || result.data.microsoft_source_removed_at) {
          setLinkError('This event could not be opened. It may have changed or no longer be available.'); return
        }
        setLinkError(null); openLinkedEvent(result.data)
      } catch { if (!cancelled) setLinkError('This event could not be opened. Retry when connected.') }
    })()
    return () => { cancelled = true }
  }, [requestedEventId, profile?.id, linkRetry])

  // Optional instance creation must never block the saved operational layer.
  useEffect(() => {
    if (!canManage || !layers.tasks) return
    let cancelled = false
    void materializeRecurringTasks().then(result => {
      if (cancelled) return
      setRecurrenceMigrationNeeded(result.migrationNeeded)
      setLayerErrors(prev => ({ ...prev, recurrence: result.error }))
      if (result.created > 0) setTaskLayerRetry(value => value + 1)
    }).catch(() => {
      if (!cancelled) setLayerErrors(prev => ({ ...prev, recurrence: 'Recurring task creation could not be verified. Existing saved work remains available.' }))
    })
    return () => { cancelled = true }
  }, [canManage, layers.tasks, profile?.id])

  // Task layer reloads per month. Best-effort and independent: a failure in
  // tasks (or events) never blanks the other layer — errors surface as diagnostics.
  useEffect(() => {
    let cancelled = false
    async function loadLayers() {
      if (!layers.tasks) {
        setMonthTasks([])
        setTasksLoadedFor(null)
        return
      }
      setMonthTasks([])
      setTasksLoadedFor(null)
      let taskResult
      try {
        taskResult = await listPlannerTasksDueBetween(rangeStart, rangeEnd)
      } catch {
        taskResult = { data: null, error: { message: 'Dated task read could not be verified.' } }
      }
      if (cancelled) return
      setTasksLoadedFor(rangeKey)
      setLayerErrors(prev => ({
        ...prev,
        tasks: taskResult.error?.message ?? null,
      }))
      if (taskResult.error) {
        setMonthTasks([])
      } else {
        // Approved/scheduled work is still active. Use the shared completion authority.
        setMonthTasks(((taskResult.data ?? []) as CalendarTaskRow[]).filter(task => !isOperationallyCompletedStatus(task.status)))
      }
    }
    const timer = window.setTimeout(() => {
      setLayerErrors(prev => ({ ...prev, tasks: null }))
      void loadLayers()
    }, 0)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [layers.tasks, rangeStart, rangeEnd, rangeKey, taskLayerRetry, profile?.id])

  const calendarAuthority = useMemo(() => reconcileCalendarLogicalItems(events, []), [events])
  const canonicalEvents = calendarAuthority.events
  const reviewCandidates = calendarAuthority.reviewCandidates
  const crew = useCalendarCrew(peopleOpen, canonicalEvents, profile?.id, rangeKey)
  const selectedPerson = peopleOpen && crewSelection.actor === profile?.id ? crewSelection.person : ''
  const crewEvidence = useMemo(() => calendarCrewEvidence(canonicalEvents, crew.index, selectedPerson), [canonicalEvents, crew.index, selectedPerson])
  const crewPending = !!selectedPerson && (crew.loading || !crewEvidence.verified)

  const filtered = useMemo(() => {
    if (filter === 'cancelled') return sortEvents(canonicalEvents.filter(event => event.status === 'cancelled'))
    const active = canonicalEvents.filter(event => event.status !== 'cancelled')
    if (filter === 'all') return sortEvents(active)
    return sortEvents(active.filter(e => e.event_type === filter))
  }, [canonicalEvents, filter])

  const allMonthEvents = canonicalEvents
  const monthEvents = useMemo(() => {
    if (!selectedPerson) return filtered
    if (crewPending) return []
    const ids = new Set(crewEvidence.filtered.map(event => event.id))
    return filtered.filter(event => ids.has(event.id))
  }, [selectedPerson, crewPending, filtered, crewEvidence.filtered])

  const visibleItems = useMemo(() => reconcileCalendarLogicalItems(
    layers.events ? monthEvents : [],
    layers.tasks && tasksLoadedFor === rangeKey ? monthTasks : [],
  ), [layers.events, layers.tasks, monthEvents, monthTasks, tasksLoadedFor, rangeKey])
  const taskLayerPending = layers.tasks && tasksLoadedFor !== rangeKey
  const taskCount = !layers.tasks || taskLayerPending || layerErrors.tasks ? null : monthTasks.length
  const visibleTasks = visibleItems.tasks
  const visibleEvents = visibleItems.events

  const tasksByDate = useMemo(() => {
    const map = new Map<string, CalendarTaskRow[]>()
    for (const task of visibleTasks) {
      if (!map.has(task.due_date)) map.set(task.due_date, [])
      map.get(task.due_date)!.push(task)
    }
    return map
  }, [visibleTasks])

  // Agenda groups: union of all visible layers per day, sorted by date.
  const grouped = useMemo(() => {
    const days = new Set<string>()
    for (const date of calendarRange.dates) {
      if (visibleEvents.some(event => eventOccursOnDate(event, date))) days.add(date)
    }
    for (const date of tasksByDate.keys()) days.add(date)
    return [...days].sort().map(day => ({
      day,
      events: visibleEvents.filter(event => eventOccursOnDate(event, day)),
      tasks: tasksByDate.get(day) ?? [],
    }))
  }, [calendarRange.dates, visibleEvents, tasksByDate])

  const counts = useMemo(() => {
    const active = canonicalEvents.filter(e => e.status !== 'cancelled')
    return {
      all: active.length,
      meeting: active.filter(e => e.event_type === 'meeting').length,
      shoot: active.filter(e => e.event_type === 'shoot').length,
      content_run: active.filter(e => e.event_type === 'content_run').length,
      client_event: active.filter(e => e.event_type === 'client_event').length,
      deadline: active.filter(e => e.event_type === 'deadline').length,
      internal: active.filter(e => e.event_type === 'internal').length,
      cancelled: canonicalEvents.filter(e => e.status === 'cancelled').length,
    }
  }, [canonicalEvents])

  const handleCreateEvent = useCallback((date?: string, minutes = 9 * 60) => {
    const defaultDate = date ?? (timedView ? (selectedDate.startsWith(selectedMonth + '-') ? selectedDate : `${selectedMonth}-01`) : selectedMonth === businessMonthKey() ? businessDateKey() : `${selectedMonth}-01`)
    const start = `${defaultDate}T${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}:00+02:00`
    setDrawerEvent({ id: '', title: '', event_type: 'internal', client_id: null, client_name: null, start_at: start, end_at: null, all_day: false, location: null, notes: null, assigned_to_name: null, status: 'planned', linked_deliverable_id: null, linked_task_id: null, client_visible: false, client_visibility_updated_at: null, client_visibility_updated_by_profile_id: null, created_at: '', updated_at: '' })
  }, [selectedMonth, selectedDate, timedView])

  function selectDate(date: string) {
    if (!isCalendarDate(date)) return
    setSelectedDate(date); setSelectedMonth(date.slice(0, 7))
  }

  function navigateRange(direction: number) {
    if (!timedView) { setSelectedMonth(shiftMonth(selectedMonth, direction)); return }
    selectDate(addBusinessDays(rangeStart, direction * (viewMode === 'day' ? 1 : 7)))
  }

  function handleSaved() {
    setDrawerEvent(null)
    void load()
  }

  async function handleUseOutlookRecord(nativeEvent: CompanyCalendarEvent, outlookEvent: CompanyCalendarEvent) {
    if (supersessionMigrationNeeded) {
      setResolutionError('Calendar duplicate resolution is not available yet.')
      return
    }
    const confirmed = window.confirm(`Use the Outlook record for "${outlookEvent.title}"? The native record will be retained as superseded audit history.`)
    if (!confirmed) return
    setResolvingCandidateId(nativeEvent.id)
    setResolutionError(null)
    const result = await supersedeNativeCompanyEvent(nativeEvent.id, outlookEvent.id, nativeEvent.updated_at, outlookEvent.updated_at)
    setResolvingCandidateId(null)
    if (result.error) {
      setResolutionError(result.error.message)
      return
    }
    await load()
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6">
          <div className="h-3 w-32 animate-pulse rounded-lg bg-white/10" />
          <div className="mt-3 h-8 w-56 animate-pulse rounded-lg bg-white/10" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-brand-surface border border-brand-muted" />
          ))}
        </div>
      </div>
    )
  }

  const filterTabs: { value: EventFilter; label: string; count: number }[] = [
    { value: 'all', label: 'All', count: counts.all },
    { value: 'meeting', label: 'Meetings', count: counts.meeting },
    { value: 'shoot', label: 'Shoots', count: counts.shoot },
    { value: 'content_run', label: 'Content Runs', count: counts.content_run },
    { value: 'client_event', label: 'Client Events', count: counts.client_event },
    { value: 'deadline', label: 'Deadlines', count: counts.deadline },
    { value: 'internal', label: 'Internal', count: counts.internal },
    { value: 'cancelled', label: 'Cancelled', count: counts.cancelled },
  ]

  return (
    <div className="staff-calendar">
      <div className="calendar-hero">
        <div>
          <p className="calendar-eyebrow"><WorkspaceIcon name="calendar" />Made for your team</p>
          <h1 className="text-white">CG Calendar</h1>
          <p className="calendar-intro">Shoots, meetings and everything ahead. All in one place.</p>
        </div>
        <div className="calendar-hero-actions"><button type="button" disabled={loading || refreshing || drawerEvent !== null} onClick={() => void load(true)} className="calendar-quiet-action" aria-label="Refresh calendar"><WorkspaceIcon name="refresh" />{refreshing ? 'Updating…' : 'Refresh'}</button>{canManage && <ActionButton variant="primary" leftIcon={<WorkspaceIcon name="plus" />} onClick={() => handleCreateEvent()}>
          New event
        </ActionButton>}</div>
      </div>
      {refreshError && <p role="alert" className="mb-4 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-4 py-3 text-sm text-amber-100">{refreshError}</p>}
      {linkError && <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 text-sm text-amber-100"><span>{linkError}</span>{isCalendarEventId(requestedEventId) && <button type="button" onClick={() => setLinkRetry(value => value + 1)} className="min-h-11 rounded-lg border border-white/15 px-3">Retry linked event</button>}</div>}
      {pendingLinkedEvent && <div role="status" className="mb-4 flex flex-wrap items-center gap-3 text-sm text-brand-primary"><span>Close the current event before opening the linked event.</span><button type="button" disabled={drawerEvent !== null} onClick={() => { setPendingLinkedEvent(null); setLinkRetry(value => value + 1) }} className="min-h-11 rounded-lg border border-white/15 px-3 disabled:opacity-50">Open linked event</button></div>}

      <div className="calendar-controls">
        <div className="calendar-date-nav">
        <button type="button" disabled={drawerEvent !== null} onClick={() => selectDate(businessDateKey())}>Today</button>
        <button type="button" disabled={drawerEvent !== null} aria-label="Prev" onClick={() => navigateRange(-1)}><WorkspaceIcon name="left" /></button>
        <button type="button" disabled={drawerEvent !== null} aria-label="Next" onClick={() => navigateRange(1)}><WorkspaceIcon name="right" /></button>
        {timedView ? <input type="date" disabled={drawerEvent !== null} aria-label="Displayed date" value={selectedDate.startsWith(selectedMonth + '-') ? selectedDate : `${selectedMonth}-01`} onChange={event => selectDate(event.target.value)} /> : <input type="month" disabled={drawerEvent !== null} aria-label="Displayed month" value={selectedMonth} onChange={event => { if (isPlannerMonth(event.target.value)) setSelectedMonth(event.target.value) }} />}
        </div>
        <div role="group" aria-label="Calendar view">
          {([['day', 'Day'], ['workweek', 'Work week'], ['week', 'Week'], ['calendar', 'Month'], ['agenda', 'Agenda']] as const).map(([option, label]) => (
            <button key={option} type="button" disabled={drawerEvent !== null} aria-pressed={viewMode === option} onClick={() => setViewMode(option)} className="inline-flex items-center gap-2">{label}</button>
          ))}
        </div>
      </div>

      {/* Events are the default calendar. Planner tasks are an optional operational overlay. */}
      <div className="calendar-display-options">
        <label>
          <input type="checkbox" checked={layers.events} onChange={event => setLayers(prev => ({ ...prev, events: event.target.checked }))} className="h-3.5 w-3.5 accent-teal-400" />
          Events ({error || tableMissing ? 'Unavailable' : crewPending ? crew.loading ? 'Checking…' : 'Unavailable' : monthEvents.length})
        </label>
        <label>
          <input type="checkbox" checked={layers.tasks} onChange={event => setLayers(prev => ({ ...prev, tasks: event.target.checked }))} className="h-3.5 w-3.5 accent-amber-400" />
          Planner tasks ({!layers.tasks ? 'off' : taskLayerPending ? 'Loading…' : layerErrors.tasks ? 'Unavailable' : monthTasks.length})
        </label>
        <button type="button" className="calendar-people-toggle" disabled={drawerEvent !== null} aria-expanded={peopleOpen} aria-controls="calendar-crew-panel" onClick={() => { setPeopleOpen(value => !value); setCrewSelection({ actor: profile?.id, person: '' }) }}><WorkspaceIcon name="users" />People</button>
        <label className="ml-auto">
          <WorkspaceIcon name="filters" /><span className="sr-only">Event type</span>
          <select
            value={filter}
            onChange={event => setFilter(event.target.value as EventFilter)}
          >
            {filterTabs.map(tab => <option key={tab.value} value={tab.value}>{tab.label} ({tab.count})</option>)}
          </select>
        </label>
      </div>

      {peopleOpen && <section id="calendar-crew-panel" aria-label="Calendar people" className="calendar-crew">
        <div className="calendar-crew-heading"><div><h2>People & timing</h2><p>Saved CG assignments. Outlook availability and meeting replies stay separate.</p></div><button type="button" disabled={crew.loading || drawerEvent !== null} onClick={crew.retry}>Check again</button></div>
        {crew.loading ? <p role="status">Checking staff assignments…</p> : !crewEvidence.verified ? <p role="alert">Staff links could not be checked. Keep using the full calendar and try again.</p> : <>
          <label className="calendar-crew-filter">Event people<select aria-label="Filter event people" disabled={drawerEvent !== null} value={selectedPerson} onChange={event => setCrewSelection({ actor: profile?.id, person: event.target.value })}>
            <option value="">All people</option>
            {selectedPerson && !crew.staff.some(person => person.id === selectedPerson) && <option value={selectedPerson}>Selected staff member</option>}
            {crew.staff.map(person => <option key={person.id} value={person.id}>{person.full_name}</option>)}
          </select></label>
          {selectedPerson && <p>Events filtered by linked staff. Dated Planner tasks keep their own assignments.</p>}
          {crew.directoryError && <p role="alert">Staff names could not be loaded. Saved assignment checks are still available.</p>}
          <p className="calendar-crew-result" role="status">{crewEvidence.overlaps.length ? `${crewEvidence.overlaps.length}${crewEvidence.more ? '+' : ''} overlapping assignment${crewEvidence.overlaps.length === 1 ? '' : 's'} to review` : 'No overlaps found among linked assignments.'}</p>
          {(crewEvidence.missingEnd > 0 || crewEvidence.unlinked > 0) && <p>{crewEvidence.missingEnd > 0 && `${crewEvidence.missingEnd} event${crewEvidence.missingEnd === 1 ? '' : 's'} need an end time. `}{crewEvidence.unlinked > 0 && `${crewEvidence.unlinked} event${crewEvidence.unlinked === 1 ? '' : 's'} need staff links${crewEvidence.namedOnly ? ` (${crewEvidence.namedOnly} recorded by name)` : ''}.`} Coverage is incomplete.</p>}
          {crewEvidence.overlaps.length > 0 && <div className="calendar-crew-overlaps">{crewEvidence.overlaps.map(pair => <div key={`${pair.first.id}/${pair.second.id}`}>
            <span>{pair.profileIds.map(id => crew.staff.find(person => person.id === id)?.full_name ?? 'Linked staff member').join(', ')} · {formatBusinessDate(pair.second.start_at, { day: 'numeric', month: 'short' })} {formatBusinessTime(pair.second.start_at)}</span>
            <button type="button" disabled={drawerEvent !== null} onClick={() => setDrawerEvent(pair.first)}>{pair.first.title}</button><button type="button" disabled={drawerEvent !== null} onClick={() => setDrawerEvent(pair.second)}>{pair.second.title}</button>
          </div>)}</div>}
        </>}
      </section>}
      {crewPending && <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-brand-primary"><p role="status">{crew.loading ? 'Reading assigned events…' : 'Assigned-event coverage is unavailable. Retry the assignment check or show the full calendar.'}</p><ActionButton variant="outline" size="sm" onClick={() => setCrewSelection({ actor: profile?.id, person: '' })}>Show full calendar</ActionButton></div>}

      {supersessionMigrationNeeded && (
        <div className="mb-4 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] px-4 py-3 text-xs text-amber-100">
          Calendar events are available, but duplicate resolution is not available yet.
        </div>
      )}

      {canManage && reviewCandidates.length > 0 && (
        <div className="mb-4 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] px-4 py-3 flex items-center justify-between gap-3" role="status" aria-label="Calendar duplicate review">
          <div className="min-w-0">
            <p className="text-xs font-black uppercase tracking-[0.16em] text-amber-200">
              {reviewCandidates.length} possible duplicate{reviewCandidates.length !== 1 ? 's' : ''}
            </p>
            <p className="mt-0.5 text-xs leading-4 text-amber-100/60">
              Native and Outlook records share a title and start time.
            </p>
          </div>
          <button type="button" onClick={() => setShowReviewPanel(true)} className="shrink-0 rounded-lg border border-amber-300/30 bg-amber-300/10 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-300/20">
            Review
          </button>
        </div>
      )}

      {showReviewPanel && reviewCandidates.length > 0 && (
        <>
          <div className="fixed inset-0 z-40 bg-black/60" onClick={() => { setShowReviewPanel(false); setResolutionError(null) }} />
          <div className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-white/[0.08] bg-[#111111] sm:w-[440px]">
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-white">Calendar Duplicate Review</h2>
                <p className="mt-0.5 text-xs text-brand-primary/60">{reviewCandidates.length} possible duplicate{reviewCandidates.length !== 1 ? 's' : ''} to review</p>
              </div>
              <button type="button" onClick={() => { setShowReviewPanel(false); setResolutionError(null) }} className="rounded-lg p-1.5 text-brand-primary hover:text-white">X</button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {resolutionError && <p className="rounded-lg border border-red-300/20 bg-red-300/[0.07] px-3 py-2 text-xs text-red-200">{resolutionError}</p>}
              {reviewCandidates.map(({ nativeEvent, outlookEvent }) => (
                <div key={`${nativeEvent.id}:${outlookEvent.id}`} className="rounded-lg border border-white/[0.08] bg-black/15 p-3">
                  <p className="text-sm font-bold text-white">{outlookEvent.title}</p>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    {([
                      { label: 'Native', event: nativeEvent, outlook: false },
                      { label: 'Microsoft Outlook', event: outlookEvent, outlook: true },
                    ] as const).map(item => (
                      <div key={item.label} className="rounded-lg border border-white/[0.08] bg-white/[0.025] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[10px] font-black uppercase tracking-[0.14em] text-brand-primary/55">{item.label}</p>
                          {item.outlook && <span className="rounded-full border border-blue-300/20 bg-blue-300/[0.07] px-2 py-0.5 text-[10px] font-bold text-blue-200">Outlook</span>}
                        </div>
                        <dl className="mt-2 grid grid-cols-[58px_1fr] gap-x-2 gap-y-1 text-xs">
                          <dt className="text-brand-primary/40">Start</dt><dd className="text-white/80">{formatReviewDateTime(item.event.start_at)}</dd>
                          <dt className="text-brand-primary/40">End</dt><dd className="text-white/80">{formatReviewDateTime(item.event.end_at)}</dd>
                          <dt className="text-brand-primary/40">Location</dt><dd className="text-white/80">{item.event.location || 'No location'}</dd>
                          <dt className="text-brand-primary/40">Client</dt><dd className="text-white/80">{item.event.client_name || (item.event.client_id ? 'Linked client' : 'No client')}</dd>
                          <dt className="text-brand-primary/40">Type</dt><dd className="text-white/80">{EVENT_TYPE_LABELS[item.event.event_type]}</dd>
                          <dt className="text-brand-primary/40">All day</dt><dd className="text-white/80">{item.event.all_day ? 'Yes' : 'No'}</dd>
                          <dt className="text-brand-primary/40">Status</dt><dd className="text-white/80">{EVENT_STATUS_LABELS[item.event.status]}</dd>
                          <dt className="text-brand-primary/40">Client visibility</dt><dd className="text-white/80">{item.event.client_visible ? 'Visible' : 'Internal only'}</dd>
                          <dt className="text-brand-primary/40">Assignee</dt><dd className="text-white/80">{item.event.assigned_to_name || 'Unassigned'}</dd>
                          <dt className="text-brand-primary/40">Notes</dt><dd className="break-words text-white/80">{item.event.notes || 'No notes'}</dd>
                          <dt className="text-brand-primary/40">Links</dt><dd className="text-white/80">{[item.event.linked_task_id ? 'Planner task' : null, item.event.linked_deliverable_id ? 'Deliverable' : null].filter(Boolean).join(', ') || 'No direct links'}</dd>
                        </dl>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => { setDrawerEvent(nativeEvent); setShowReviewPanel(false) }} className="rounded-md border border-white/10 px-2.5 py-1.5 text-xs font-bold text-brand-primary hover:text-white">Open native</button>
                    <button type="button" onClick={() => { setDrawerEvent(outlookEvent); setShowReviewPanel(false) }} className="rounded-md border border-sky-300/20 bg-sky-300/[0.06] px-2.5 py-1.5 text-xs font-bold text-sky-200 hover:text-white">Open Outlook</button>
                    <button type="button" disabled={supersessionMigrationNeeded || resolvingCandidateId === nativeEvent.id} onClick={() => void handleUseOutlookRecord(nativeEvent, outlookEvent)} title={supersessionMigrationNeeded ? 'Calendar duplicate resolution is not available yet.' : undefined} className="rounded-md bg-amber-300 px-2.5 py-1.5 text-xs font-black text-black hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-50">{resolvingCandidateId === nativeEvent.id ? 'Resolving...' : 'Use Outlook record'}</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {(tableMissing || error || layerErrors.tasks || layerErrors.recurrence || recurrenceMigrationNeeded || (allMonthEvents.length + monthTasks.length === 0)) && (
        <CalendarDiagnostics
          month={selectedMonth}
          periodLabel={timedView ? `${formatBusinessDate(`${rangeStart}T12:00:00+02:00`, { day: 'numeric', month: 'short', year: 'numeric' })} – ${formatBusinessDate(`${addBusinessDays(rangeEnd, -1)}T12:00:00+02:00`, { day: 'numeric', month: 'short', year: 'numeric' })}` : undefined}
          eventCount={error || tableMissing ? null : allMonthEvents.length}
          taskCount={taskCount}
          tableMissing={tableMissing}
          eventError={error}
          taskError={layerErrors.tasks}
          recurrenceError={layerErrors.recurrence}
          recurrenceMigrationNeeded={recurrenceMigrationNeeded}
        />
      )}

      {timedView && (viewMode === 'day' || viewMode === 'workweek' || viewMode === 'week') ? <CalendarTimeGrid
        view={viewMode} dates={calendarRange.dates} events={visibleEvents} tasksByDate={tasksByDate} canManage={canManage && !crewPending}
        onOpen={setDrawerEvent} onAdd={handleCreateEvent} onSelectDate={date => { selectDate(date); setViewMode('day') }}
        renderTask={task => <TaskRowLink task={task} />}
      /> : viewMode === 'calendar' ? (
        <CgCalendarGrid
          month={selectedMonth}
          events={visibleEvents}
          tasksByDate={tasksByDate}
          groups={grouped}
          canManage={canManage}
          onAdd={handleCreateEvent}
          onOpen={setDrawerEvent}
          onOpenDay={setDayPanel}
          coveragePending={crewPending || taskLayerPending || Boolean(tableMissing || error || layerErrors.tasks)}
        />
      ) : grouped.length === 0 && (crewPending || taskLayerPending || tableMissing || error || layerErrors.tasks) ? (
        <p role="status" className="py-5 text-sm text-brand-primary/65">{taskLayerPending ? 'Reading saved Planner tasks…' : 'Calendar coverage is incomplete. Check the source diagnostics above.'}</p>
      ) : grouped.length === 0 ? (
        <EmptyState title={`Nothing in ${formatMonthHeading(selectedMonth)}`} message="No events or dated tasks." action={canManage ? <ActionButton variant="outline" size="sm" onClick={() => handleCreateEvent()}>New event</ActionButton> : undefined} compact />
      ) : (
        <div className="space-y-6">
          {grouped.map(group => (
            <div key={group.day}>
              <h3 className="mb-3 text-xs font-black uppercase tracking-[0.2em] text-brand-primary/50">
                {formatShortDate(group.day)}
              </h3>
              {group.events.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {group.events.map(event => (
                    <EventCard
                      key={event.id}
                      event={event}
                      onClick={() => setDrawerEvent(event)}
                    />
                  ))}
                </div>
              )}
              {group.tasks.length > 0 && (
                <div className={`space-y-1.5 ${group.events.length > 0 ? 'mt-2' : ''}`}>
                  {group.tasks.map(task => <TaskRowLink key={task.id} task={task} />)}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {dayPanel && (
        <DayPanel
          data={{ date: dayPanel.date, events: visibleEvents.filter(event => eventOccursOnDate(event, dayPanel.date)), tasks: tasksByDate.get(dayPanel.date) ?? [] }}
          onClose={() => setDayPanel(null)}
          onOpenEvent={event => { setDayPanel(null); setDrawerEvent(event) }}
          onAdd={canManage ? () => { const date = dayPanel.date; setDayPanel(null); handleCreateEvent(date) } : undefined}
        />
      )}

      {drawerEvent && (
        <EventDrawer
          event={drawerEvent}
          canManage={canManage}
          events={events}
          onClose={() => setDrawerEvent(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  )
}

function CalendarDiagnostics({
  month,
  periodLabel,
  eventCount,
  taskCount,
  tableMissing,
  eventError,
  taskError,
  recurrenceError,
  recurrenceMigrationNeeded,
}: {
  month: string
  periodLabel?: string
  eventCount: number | null
  taskCount: number | null
  tableMissing: boolean
  eventError: string | null
  taskError: string | null
  recurrenceError: string | null
  recurrenceMigrationNeeded: boolean
}) {
  return (
    <div className="mb-5 rounded-2xl border border-white/[0.08] bg-white/[0.035] p-4 shadow-[0_20px_60px_rgba(0,0,0,0.22)]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-primary/45">Calendar status</p>
          <p className="mt-1 text-sm font-semibold text-white">{periodLabel ?? formatMonthHeading(month)}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 text-center sm:min-w-[240px]">
          <div className="rounded-xl border border-sky-400/15 bg-sky-400/[0.05] px-3 py-2">
            <p className="text-lg font-black text-white">{eventCount ?? '—'}</p>
            <p className="text-[10px] font-bold uppercase tracking-wide text-sky-200/70">Events</p>
          </div>
          <div className="rounded-xl border border-amber-300/15 bg-amber-300/[0.05] px-3 py-2">
            <p className="text-lg font-black text-white">{taskCount ?? '—'}</p>
            <p className="text-[10px] font-bold uppercase tracking-wide text-amber-100/70">Tasks</p>
          </div>
        </div>
      </div>
      <div className="mt-3 space-y-1 text-xs text-brand-primary/65">
        {tableMissing && <p className="text-amber-200">CG Calendar setup is required before events can be added.</p>}
        {!tableMissing && !eventError && eventCount === 0 && <p>{periodLabel ? 'No calendar events in this period.' : 'No calendar events this month.'}</p>}
        {!taskError && taskCount === 0 && <p>{periodLabel ? 'No dated tasks in this period.' : 'No dated tasks this month.'}</p>}
        {recurrenceMigrationNeeded && <p>Recurring tasks are not available yet. Existing dated tasks remain visible.</p>}
        {eventError && <p className="text-red-300">Calendar events could not be loaded.</p>}
        {taskError && <p className="text-red-300">Dated tasks could not be loaded.</p>}
        {recurrenceError && <p className="text-red-300">Recurring tasks could not be refreshed.</p>}
      </div>
    </div>
  )
}

function CgCalendarGrid({
  month,
  events,
  tasksByDate,
  groups,
  canManage,
  onAdd,
  onOpen,
  onOpenDay,
  coveragePending,
}: {
  month: string
  events: CompanyCalendarEvent[]
  tasksByDate: Map<string, CalendarTaskRow[]>
  groups: Array<{ day: string; events: CompanyCalendarEvent[]; tasks: CalendarTaskRow[] }>
  canManage: boolean
  onAdd: (date?: string) => void
  onOpen: (event: CompanyCalendarEvent) => void
  onOpenDay: (data: DayPanelData) => void
  coveragePending: boolean
}) {
  const [year, m] = month.split('-').map(Number)
  const firstDay = (new Date(year, m - 1, 1).getDay() + 6) % 7
  const daysInMonth = new Date(year, m, 0).getDate()
  const cells: Array<number | null> = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ]
  const today = localDateKey(new Date())
  const byDate = new Map<string, CompanyCalendarEvent[]>()
  for (const date of monthDates(month)) {
    const dayEvents = events.filter(event => eventOccursOnDate(event, date))
    if (dayEvents.length > 0) byDate.set(date, dayEvents)
  }
  return (
    <div>
      <div className="mb-1 hidden grid-cols-7 gap-px sm:grid">
        {DAY_NAMES.map(day => (
          <div key={day} className="calendar-weekday text-center">{day}</div>
        ))}
      </div>
      <div className="calendar-grid-desktop hidden grid-cols-7 gap-px overflow-hidden sm:grid">
        {cells.map((day, index) => {
          if (day === null) return <div key={`empty-${index}`} className="calendar-cell opacity-40" />
          const date = `${month}-${String(day).padStart(2, '0')}`
          const dayEvents = byDate.get(date) ?? []
          const dayTasks = tasksByDate.get(date) ?? []
          const totalCount = dayEvents.length + dayTasks.length
          // Events first, then optional Planner tasks — capped at 4 chips per cell.
          const eventChips = dayEvents.slice(0, 4)
          const taskChips = dayTasks.slice(0, Math.max(0, 4 - eventChips.length))
          const shown = eventChips.length + taskChips.length
          const openDay = () => onOpenDay({ date, events: dayEvents, tasks: dayTasks })
          return (
            <div key={date} data-calendar-date={date} className={`calendar-cell ${date === today ? 'calendar-cell-today' : ''}`}>
              {canManage ? <button type="button" onClick={() => onAdd(date)} className="calendar-day-number" title="Add event">{day}</button>
                : <span className="calendar-day-number">{day}</span>}
              <div className="space-y-0.5">
                {eventChips.map(event => (
                  <button
                    key={event.id}
                    type="button"
                    onClick={() => onOpen(event)}
                    className={`calendar-chip block w-full text-left ${eventTypeStyle(event.event_type)}`}
                  >
                    <time>{event.all_day ? 'All day' : formatBusinessTime(event.start_at)}</time><span className="block min-w-0 truncate font-semibold">{event.title}</span>
                  </button>
                ))}
                {taskChips.map(task => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={openDay}
                    title={`Task: ${task.title}`}
                    className={`calendar-chip flex w-full items-center gap-1 text-left ${TASK_CHIP_CLS}`}
                  >
                    <span className="min-w-0 truncate">{task.title}</span>
                  </button>
                ))}
                {totalCount > shown && (
                  <button
                    type="button"
                    onClick={openDay}
                    className="w-full rounded border border-white/[0.06] bg-white/[0.025] px-1 py-0.5 text-left text-[10px] font-semibold text-white/45 hover:text-white"
                  >
                    +{totalCount - shown} more
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
      <div className="sm:hidden">
        <div className="mb-1 grid grid-cols-7 gap-1">
          {DAY_NAMES.map(day => <div key={day} className="py-1 text-center text-[9px] font-bold uppercase text-white/30">{day.slice(0, 1)}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1 rounded-xl border border-white/[0.08] bg-white/[0.02] p-1.5">
          {cells.map((day, index) => {
            if (day === null) return <div key={`mobile-empty-${index}`} className="aspect-square" />
            const date = `${month}-${String(day).padStart(2, '0')}`
            const dayEvents = byDate.get(date) ?? []
            const dayTasks = tasksByDate.get(date) ?? []
            const count = dayEvents.length + dayTasks.length
            return (
              <button
                key={date}
                type="button"
                onClick={() => onOpenDay({ date, events: dayEvents, tasks: dayTasks })}
                className={`relative aspect-square rounded-lg border text-xs font-black transition-colors ${date === today ? 'border-brand-teal/60 bg-brand-teal/15 text-brand-teal' : count > 0 ? 'border-white/15 bg-white/[0.06] text-white' : 'border-transparent text-white/35'}`}
                aria-label={`${formatShortDate(date)}, ${count} item${count === 1 ? '' : 's'}`}
              >
                {day}
                {count > 0 && <span className="absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-brand-accent" />}
              </button>
            )
          })}
        </div>
        {groups.length === 0 && !coveragePending && <EmptyState className="mt-4" title={`Nothing in ${formatMonthHeading(month)}`} message="No events or dated tasks." action={canManage ? <ActionButton variant="outline" size="sm" onClick={() => onAdd()}>New event</ActionButton> : undefined} compact centered={false} />}
      </div>
    </div>
  )
}

// Compact read-only rows for the agenda + day panel. Task chips link back to
// Planner — the calendar never edits Planner tasks.
function TaskRowLink({ task }: { task: CalendarTaskRow }) {
  return (
    <Link
      to={`/admin/work?tab=board&id=${encodeURIComponent(task.id)}`}
      className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors hover:border-amber-300/50 ${TASK_CHIP_CLS}`}
    >
      <span className="shrink-0 rounded bg-amber-300/15 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide">Task</span>
      <span className="min-w-0 flex-1 truncate font-semibold">{task.title}</span>
      {task.client_name && <span className="hidden shrink-0 text-amber-200/70 sm:inline">{task.client_name}</span>}
      {task.assigned_to_name && <span className="hidden shrink-0 text-amber-200/60 md:inline">@{task.assigned_to_name}</span>}
      <span className="shrink-0 text-amber-200/60">{PLANNER_TASK_STATUS_LABELS[task.status] ?? task.status}</span>
    </Link>
  )
}

function DayPanel({ data, onClose, onOpenEvent, onAdd }: {
  data: DayPanelData
  onClose: () => void
  onOpenEvent: (event: CompanyCalendarEvent) => void
  onAdd?: () => void
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const opener = document.activeElement
    panelRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus() }
  }, [])
  const heading = new Date(`${data.date}T00:00:00`).toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long' })
  const total = data.events.length + data.tasks.length
  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/60" data-testid="calendar-day-backdrop" onClick={onClose} />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="calendar-day-heading" className="calendar-editor fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-white/[0.08] sm:w-[440px]" onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); return }
        if (event.key !== 'Tab') return
        const controls = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]')
        const first = controls[0], last = controls[controls.length - 1]
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
      }}>
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div>
            <h2 id="calendar-day-heading" className="text-base font-bold text-white">{heading}</h2>
            <p className="mt-0.5 text-xs text-brand-primary/60">{total} item{total === 1 ? '' : 's'} across events and Planner tasks</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close day details" className="min-h-11 min-w-11 rounded-lg p-1.5 text-brand-primary hover:text-white"><WorkspaceIcon name="close" /></button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {total === 0 && <EmptyState title="Nothing planned for this day" message={onAdd ? 'Add a meeting, shoot or team event.' : 'No events or dated tasks.'} compact />}
          {data.events.length > 0 && (
            <div>
              <p className="mb-2 text-[10px] font-black uppercase tracking-[0.18em] text-sky-300/70">Events</p>
              <div className="space-y-2">
                {data.events.map(event => <EventCard key={event.id} event={event} onClick={() => onOpenEvent(event)} />)}
              </div>
            </div>
          )}
          {data.tasks.length > 0 && (
            <div>
              <p className="mb-2 text-[10px] font-black uppercase tracking-[0.18em] text-amber-200/70">Planner tasks</p>
              <div className="space-y-1.5">
                {data.tasks.map(task => <TaskRowLink key={task.id} task={task} />)}
              </div>
            </div>
          )}
        </div>
        {onAdd && <div className="calendar-editor-footer border-t border-white/[0.08]"><ActionButton variant="primary" leftIcon={<WorkspaceIcon name="plus" />} onClick={onAdd}>Add event</ActionButton></div>}
      </div>
    </>
  )
}

function EventCard({ event, onClick }: { event: CompanyCalendarEvent; onClick: () => void }) {
  const { datePart, timePart } = formatEventTime(event.start_at)
  const isContentRun = event.event_type === 'content_run'

  return (
    <button
      type="button"
      onClick={onClick}
      className={`calendar-event-card group relative overflow-hidden rounded-xl border text-left transition-all ${
        isContentRun
          ? 'border-emerald-400/20 bg-gradient-to-br from-emerald-400/[0.04] to-transparent hover:border-emerald-400/40'
          : 'border-white/8 bg-brand-surface/90 hover:border-white/20'
      } p-4`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="event-name text-white group-hover:text-[#2dd4bf] transition-colors">
            {event.title}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${eventTypeStyle(event.event_type)}`}>
              {EVENT_TYPE_LABELS[event.event_type]}
            </span>
            {event.client_name && (
              <span className="rounded-full border border-brand-teal/25 bg-brand-teal/[0.08] px-2 py-0.5 text-[10px] font-semibold text-[#2dd4bf]">
                {event.client_name}
              </span>
            )}
            <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusStyle(event.status)}`}>
              {EVENT_STATUS_LABELS[event.status]}
            </span>
            {event.microsoft_source_type === 'outlook_event' && <span className="rounded-full border border-blue-300/20 bg-blue-300/[0.07] px-2 py-0.5 text-[10px] font-bold text-blue-200">Outlook</span>}
          </div>
          <div className="calendar-event-meta">
            <span><WorkspaceIcon name="clock" />{datePart} · {event.all_day ? 'All day' : timePart}</span>
            {event.location && (
              <span><WorkspaceIcon name="pin" />{event.location}</span>
            )}
            {event.assigned_to_name && (
              <span><WorkspaceIcon name="users" />{event.assigned_to_name}</span>
            )}
          </div>
        </div>
      </div>
    </button>
  )
}

function EventDrawer({ event, canManage, events, onClose, onSaved }: {
  event: CompanyCalendarEvent
  canManage: boolean
  events: CompanyCalendarEvent[]
  onClose: () => void
  onSaved: () => void
}) {
  const isNew = !event.id || event.id === ''
  const [title, setTitle] = useState(event.title)
  const [eventType, setEventType] = useState<CompanyEventType>(event.event_type)
  const [clientId, setClientId] = useState(event.client_id ?? '')
  const [clientName, setClientName] = useState(event.client_name ?? '')
  const [startAt, setStartAt] = useState(isoToLocalDateTimeInput(event.start_at))
  const [endAt, setEndAt] = useState(isoToLocalDateTimeInput(event.end_at))
  const [allDay, setAllDay] = useState(event.all_day)
  const [location, setLocation] = useState(event.location ?? '')
  const [notes, setNotes] = useState(event.notes ?? '')
  const [assignedName] = useState(event.assigned_to_name ?? '')
  const [peopleDirty, setPeopleDirty] = useState(false)
  const [peoplePending, setPeoplePending] = useState(false)
  const [peopleSaving, setPeopleSaving] = useState(false)
  const [status, setStatus] = useState<CompanyEventStatus>(event.status)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const keyboardInset = useVisualViewportBottomInset()
  const [confirmCancellation, setConfirmCancellation] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [visibilitySaving, setVisibilitySaving] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const mutationPending = useRef(false)
  const handlePeopleSavingChange = useCallback((pending: boolean) => {
    mutationPending.current = pending
    setPeopleSaving(pending)
  }, [])
  const creationAttempt = useRef<{ id: string; clientId: string | null } | null>(null)
  const [creationReadbackPending, setCreationReadbackPending] = useState(false)

  const hasUnsavedChanges = title !== event.title || eventType !== event.event_type
    || clientId !== (event.client_id ?? '') || clientName !== (event.client_name ?? '')
    || startAt !== isoToLocalDateTimeInput(event.start_at) || endAt !== isoToLocalDateTimeInput(event.end_at)
    || allDay !== event.all_day || location !== (event.location ?? '') || notes !== (event.notes ?? '')
    || assignedName !== (event.assigned_to_name ?? '') || status !== event.status || peopleDirty

  function requestClose() {
    if (mutationPending.current) return
    if (creationReadbackPending || hasUnsavedChanges) setConfirmDiscard(true)
    else onClose()
  }

  useEffect(() => {
    function handleKey(keyEvent: KeyboardEvent) {
      if (keyEvent.key !== 'Escape' || mutationPending.current) return
      if (creationReadbackPending || hasUnsavedChanges) setConfirmDiscard(true)
      else onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [creationReadbackPending, hasUnsavedChanges, onClose])

  const inputCls = 'cg-field w-full focus:outline-none'

  const overlapTitles = useMemo(() => {
    if (!startAt) return []
    const startIso = allDay
      ? new Date(`${startAt.slice(0, 10)}T00:00:00+02:00`).toISOString()
      : localDateTimeInputToIso(startAt)
    const endIso = allDay
      ? new Date(`${(endAt || addBusinessDays(startAt.slice(0, 10), 1)).slice(0, 10)}T00:00:00+02:00`).toISOString()
      : endAt ? localDateTimeInputToIso(endAt) : new Date(Date.parse(startIso) + 60 * 60 * 1000).toISOString()
    return events.filter(item => item.id !== event.id && item.status !== 'cancelled'
      && Date.parse(item.start_at) < Date.parse(endIso)
      && eventEndTimestamp(item) > Date.parse(startIso))
      .map(item => item.title)
  }, [allDay, endAt, event.id, events, startAt])

  async function handleSave() {
    if (mutationPending.current || creationReadbackPending || (isNew && creationAttempt.current) || saving || cancelling || visibilitySaving || !title.trim() || !canManage) return
    mutationPending.current = true
    setSaving(true)
    setSaveError(null)
    try {
      if (!startAt) { setSaveError('Choose a start date and time.'); return }
      const startDate = startAt.slice(0, 10)
      const startChanged = startAt !== isoToLocalDateTimeInput(event.start_at)
      const endChanged = endAt !== isoToLocalDateTimeInput(event.end_at)
      const allDayChanged = allDay !== event.all_day
      const startIso = !isNew && !startChanged && !allDayChanged ? event.start_at : allDay
        ? new Date(`${startDate}T00:00:00+02:00`).toISOString()
        : localDateTimeInputToIso(startAt)
      const endIso = !isNew && !endChanged && !allDayChanged ? event.end_at : allDay
        ? new Date(`${(endAt ? endAt.slice(0, 10) : addBusinessDays(startDate, 1))}T00:00:00+02:00`).toISOString()
        : endAt ? localDateTimeInputToIso(endAt) : null
      if (endIso && Date.parse(endIso) <= Date.parse(startIso)) {
        setSaveError('End must be after start.')
        return
      }
      if (isNew) {
        const input: CompanyEventInput = {
          title: title.trim(),
          event_type: eventType,
          client_id: clientId || null,
          client_name: clientName || null,
          start_at: startIso,
          end_at: endIso,
          all_day: allDay,
          location: location.trim() || null,
          notes: notes.trim() || null,
          assigned_to_name: assignedName.trim() || null,
          status,
        }
        creationAttempt.current = { id: crypto.randomUUID(), clientId: input.client_id ?? null }
        const result = await createCompanyEvent(input, creationAttempt.current.id)
        setCreationReadbackPending(true)
        if (result.tableMissing) {
          setSaveError('CG Calendar setup is required before events can be saved.')
          return
        }
        if (result.error) { setSaveError(result.error.message); return }
        if (!result.data || result.data.id !== creationAttempt.current.id || result.data.client_id !== creationAttempt.current.clientId) {
          setSaveError('Creation could not be verified. Retry readback; no additional event will be submitted.')
          return
        }
      } else {
        const patch = changedCompanyEventFields(event, {
          title: title.trim(),
          event_type: eventType,
          client_id: clientId || null,
          client_name: clientName || null,
          start_at: startIso,
          end_at: endIso,
          all_day: allDay,
          location: location.trim() || null,
          notes: notes.trim() || null,
          assigned_to_name: assignedName.trim() || null,
          status,
        }, {
          title: title !== event.title, event_type: eventType !== event.event_type,
          client_id: clientId !== (event.client_id ?? ''), client_name: clientName !== (event.client_name ?? ''),
          start_at: startChanged || allDayChanged, end_at: endChanged || allDayChanged, all_day: allDayChanged,
          location: location !== (event.location ?? ''), notes: notes !== (event.notes ?? ''),
          assigned_to_name: assignedName !== (event.assigned_to_name ?? ''), status: status !== event.status,
        })
        if (Object.keys(patch).length === 0) { onClose(); return }
        if (!event.updated_at) { setSaveError('Reload the event before saving.'); return }
        const result = await updateCompanyEvent(event.id, patch, event.updated_at)
        if (result.tableMissing) {
          setSaveError('CG Calendar setup is required before events can be saved.')
          return
        }
        if (result.error) { setSaveError(result.error.message); return }
        if (!result.data || result.data.id !== event.id) { setSaveError('Save could not be verified. Check the calendar before trying again.'); return }
      }
      onSaved()
    } catch {
      if (isNew && creationAttempt.current) setCreationReadbackPending(true)
      setSaveError(isNew && creationAttempt.current ? 'Creation could not be verified. Retry readback; no additional event will be submitted.' : 'Could not save event.')
    } finally {
      mutationPending.current = false
      setSaving(false)
    }
  }

  async function retryCreationReadback() {
    const attempt = creationAttempt.current
    if (mutationPending.current || !attempt || !creationReadbackPending) return
    mutationPending.current = true
    setSaving(true)
    setSaveError(null)
    try {
      const result = await getCompanyEvent(attempt.id)
      if (result.tableMissing || result.error || !result.data || result.data.id !== attempt.id || result.data.client_id !== attempt.clientId) {
        setSaveError('The exact event is still unverified. Retry readback or check the calendar; no additional event was submitted.')
        return
      }
      onSaved()
    } catch {
      setSaveError('Readback is unavailable. No additional event was submitted.')
    } finally {
      mutationPending.current = false
      setSaving(false)
    }
  }

  async function handleCancelEvent() {
    if (mutationPending.current || cancelling || saving || visibilitySaving || !canManage || isNew || event.status === 'cancelled') return
    if (hasUnsavedChanges) { setSaveError('Save your changes or close and reopen before cancelling this event.'); return }
    if (!event.updated_at) { setSaveError('Reload the event before cancelling.'); return }
    mutationPending.current = true
    setCancelling(true)
    setSaveError(null)
    try {
      const result = await updateCompanyEvent(event.id, { status: 'cancelled' }, event.updated_at)
      if (result.tableMissing) {
        setSaveError('CG Calendar setup is required before events can be cancelled.')
        return
      }
      if (result.error) {
        setSaveError(result.error.message)
        return
      }
      if (!result.data || result.data.id !== event.id || result.data.status !== 'cancelled') {
        setSaveError('Cancellation could not be verified. Check the calendar before trying again.')
        return
      }
      onSaved()
    } catch {
      setSaveError('Could not cancel event. Check the calendar before trying again.')
    } finally {
      mutationPending.current = false
      setCancelling(false)
    }
  }

  const canPublishToClient = Boolean(
    event.client_id
      && ['shoot', 'content_run', 'client_event'].includes(event.event_type)
      && event.status !== 'cancelled'
      && !event.superseded_by_event_id,
  )

  async function handleClientVisibility() {
    if (mutationPending.current || isNew || !canManage || visibilitySaving || saving || cancelling) return
    const nextVisible = !event.client_visible
    if (nextVisible && !canPublishToClient) return
    if (hasUnsavedChanges) { setSaveError('Save your changes before updating client visibility.'); return }

    mutationPending.current = true
    setVisibilitySaving(true)
    setSaveError(null)
    try {
      const result = await setCompanyEventClientVisibility(event.id, nextVisible)
      if (result.error) {
        setSaveError('Could not update client visibility.')
        return
      }
      onSaved()
    } catch {
      setSaveError('Could not update client visibility.')
    } finally {
      mutationPending.current = false
      setVisibilitySaving(false)
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/60" data-testid="company-event-backdrop" onClick={requestClose} />
      <div className="calendar-editor fixed inset-y-0 right-0 z-50 flex w-full flex-col sm:w-[560px] border-l border-white/[0.08]">
        <div className="calendar-editor-header flex items-center justify-between border-b border-white/[0.08]">
          <h2 className="text-base font-semibold text-white">
            {isNew ? 'New event' : canManage ? 'Edit Event' : 'Event details'}
          </h2>
          {event.microsoft_source_type === 'outlook_event' && <p className="text-[10px] font-bold uppercase tracking-wider text-blue-200">Outlook import</p>}
          <button
            type="button"
            onClick={requestClose}
            disabled={saving || cancelling || visibilitySaving || peopleSaving}
            aria-label="Close event details"
            className="rounded-lg p-1.5 text-brand-primary hover:text-white transition-colors"
          >
            <WorkspaceIcon name="close" />
          </button>
        </div>

        <div data-testid="calendar-event-fields" className="calendar-editor-body flex-1 overflow-y-auto">
        <fieldset disabled={!canManage || saving || cancelling || visibilitySaving || creationReadbackPending || peopleDirty} className="space-y-4 disabled:opacity-75">
          {eventType === 'meeting' && <p className="rounded-lg border border-sky-300/20 bg-sky-300/[0.06] p-3 text-xs text-sky-100">This is an internal CG Calendar record. Assigned staff are not meeting invitees. Saving here does not send invitations, reminders or Outlook updates.</p>}
          {event.microsoft_event_id && <p className="text-xs text-amber-200/80">Microsoft-backed event: Outlook remains the source for meeting time, attendees and cancellation. Changes here affect Dynamics only.</p>}
          {!canManage && <p className="rounded-lg border border-white/10 bg-white/[0.035] px-3 py-2 text-xs text-brand-primary/70">Calendar events are read-only for staff. Ask a manager to make changes.</p>}
          <div>
            <label htmlFor="calendar-event-title" className="mb-1.5 block text-xs font-medium text-brand-primary">Title</label>
            <input id="calendar-event-title" value={title} onChange={e => setTitle(e.target.value)} className={`calendar-title-input ${inputCls}`} placeholder="Give this event a name" />
          </div>
        </fieldset>
        <div className="mt-4">
          {!isNew && <CalendarPeoplePanel key={event.id} eventId={event.id} canManage={canManage && !saving && !cancelling && !visibilitySaving && (!hasUnsavedChanges || peopleDirty)} onDirtyChange={setPeopleDirty} onPendingChange={setPeoplePending} onSavingChange={handlePeopleSavingChange} onSaved={onSaved} />}
          {isNew && <p className="text-xs text-white/50">Save the event first, then add its people.</p>}
        </div>
        <fieldset disabled={!canManage || saving || cancelling || visibilitySaving || creationReadbackPending || peopleDirty} className="mt-4 space-y-4 disabled:opacity-75">
          <h3 className="editor-group-title"><WorkspaceIcon name="calendar" />Schedule & details</h3>
          <div>
            <label htmlFor="calendar-event-type" className="mb-1.5 block text-xs font-medium text-brand-primary">Event Type</label>
            <select id="calendar-event-type" value={eventType} onChange={e => setEventType(e.target.value as CompanyEventType)} className={inputCls}>
              {EVENT_TYPES.map(et => (
                <option key={et} value={et}>{EVENT_TYPE_LABELS[et]}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-brand-primary">Client</label>
            <ClientPicker
              value={clientId}
              label={clientName}
              onChange={client => {
                setClientId(client?.id ?? '')
                setClientName(client?.name ?? '')
              }}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="calendar-event-start" className="mb-1.5 block text-xs font-medium text-brand-primary">Start</label>
              <input id="calendar-event-start" type={allDay ? 'date' : 'datetime-local'} value={allDay ? startAt.slice(0, 10) : startAt} onChange={e => setStartAt(allDay ? `${e.target.value}T00:00` : e.target.value)} className={inputCls} />
            </div>
            <div>
              <label htmlFor="calendar-event-end" className="mb-1.5 block text-xs font-medium text-brand-primary">End</label>
              <input id="calendar-event-end" type={allDay ? 'date' : 'datetime-local'} value={allDay ? endAt.slice(0, 10) : endAt} onChange={e => setEndAt(allDay ? `${e.target.value}T00:00` : e.target.value)} className={inputCls} />
            </div>
          </div>

          {overlapTitles.length > 0 && <p className="rounded-lg border border-amber-300/20 bg-amber-300/[0.07] px-3 py-2 text-xs text-amber-100">Overlaps with: {overlapTitles.slice(0, 3).join(', ')}{overlapTitles.length > 3 ? ` and ${overlapTitles.length - 3} more` : ''}.</p>}

          <label className="flex items-center gap-2 text-xs text-brand-primary/75">
            <input
              type="checkbox"
              checked={allDay}
              onChange={e => setAllDay(e.target.checked)}
              className="h-4 w-4 rounded border-white/20 bg-black"
            />
            All day
          </label>

          <div>
            <label htmlFor="calendar-event-location" className="mb-1.5 block text-xs font-medium text-brand-primary">Location</label>
            <input id="calendar-event-location" value={location} onChange={e => setLocation(e.target.value)} className={inputCls} placeholder="Optional location" />
          </div>

          <div>
            <label htmlFor="calendar-event-status" className="mb-1.5 block text-xs font-medium text-brand-primary">Status</label>
            <select id="calendar-event-status" value={status} onChange={e => setStatus(e.target.value as CompanyEventStatus)} className={inputCls}>
              {(['planned', 'confirmed', 'completed', 'cancelled'] as const).map(s => (
                <option key={s} value={s}>{EVENT_STATUS_LABELS[s]}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="calendar-event-notes" className="mb-1.5 block text-xs font-medium text-brand-primary">Notes</label>
            <textarea
              id="calendar-event-notes"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={3}
              className={`resize-none ${inputCls}`}
            />
          </div>
        </fieldset>
        </div>

        <div className="border-t border-white/[0.08] px-5 py-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-white">Visible to client</p>
              <p className="mt-0.5 text-xs text-brand-primary/60">
                {event.client_visible ? 'On' : 'Off'}
              </p>
            </div>
            {!isNew && canManage && (
              <button
                type="button"
                onClick={() => void handleClientVisibility()}
                disabled={visibilitySaving || saving || cancelling || (!event.client_visible && !canPublishToClient)}
                className={`min-h-10 rounded-full border px-4 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                  event.client_visible
                    ? 'border-brand-teal/30 bg-brand-teal/10 text-[#2dd4bf]'
                    : 'border-white/10 bg-white/[0.04] text-brand-primary hover:text-white'
                }`}
              >
                {visibilitySaving ? 'Updating...' : event.client_visible ? 'Turn off' : 'Turn on'}
              </button>
            )}
          </div>
          {isNew && <p className="mt-2 text-xs text-brand-primary/55">Save the event before making it visible.</p>}
          {!isNew && canManage && !event.client_visible && !canPublishToClient && (
            <p className="mt-2 text-xs text-amber-200/75">Link a client and use Shoot, Content Run or Client Event.</p>
          )}
        </div>

        <div className="calendar-editor-footer border-t border-white/[0.08]" style={{ paddingBottom: keyboardInset > 0 ? `calc(1rem + ${keyboardInset}px)` : undefined }}>
          {!isNew && event.event_type === 'content_run' && (
            <Link
              to={`/admin/content?tab=runs&event=${event.id}`}
              className="mb-3 inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/25 bg-emerald-400/[0.08] px-3 py-1.5 text-xs font-bold text-emerald-200 transition-colors hover:border-emerald-400/50"
            >
              Open Content Run →
            </Link>
          )}
          {saveError && <p className="mb-2 text-xs text-red-400">{saveError}</p>}
          <div className="flex flex-wrap items-center gap-3">
            {canManage && creationReadbackPending ? <ActionButton variant="primary" onClick={retryCreationReadback} disabled={saving} loading={saving}>Retry readback</ActionButton> : canManage && <ActionButton
              variant="primary"
              onClick={handleSave}
              disabled={saving || cancelling || visibilitySaving || peopleDirty || !title.trim()}
              loading={saving}
            >
              {isNew ? 'Create Event' : 'Save'}
            </ActionButton>}
            <button
              type="button"
              onClick={requestClose}
              disabled={saving || cancelling || visibilitySaving || peopleSaving}
              className="rounded-lg border border-white/10 px-4 py-2 text-sm text-brand-primary hover:text-white transition-colors"
            >
              Close
            </button>
            {!isNew && canManage && event.status !== 'cancelled' && !confirmCancellation && (
              <button
                type="button"
                onClick={() => setConfirmCancellation(true)}
                disabled={saving || cancelling || visibilitySaving || peopleDirty}
                className="ml-auto min-h-11 px-2 text-xs text-red-400/70 hover:text-red-400 disabled:opacity-60 transition-colors"
              >
                Cancel this event
              </button>
            )}
            {!isNew && canManage && event.status !== 'cancelled' && confirmCancellation && (
              <div className="flex w-full flex-wrap items-center gap-2">
                <span className="w-full text-xs text-brand-primary">Keep this record in Cancelled. No invitations or Outlook cancellation will be sent.</span>
                <button
                  type="button"
                  onClick={handleCancelEvent}
                  disabled={cancelling || saving || visibilitySaving || peopleDirty}
                  className="min-h-11 rounded-lg border border-red-400/20 px-3 text-xs text-red-400 hover:text-red-300 disabled:opacity-60"
                >
                  {cancelling ? 'Cancelling...' : 'Confirm cancellation'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCancellation(false)}
                  disabled={cancelling}
                  className="min-h-11 rounded-lg border border-white/10 px-3 text-xs text-brand-primary hover:text-white disabled:opacity-60"
                >
                  Keep event
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      {confirmDiscard && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4" role="alertdialog" aria-modal="true" aria-labelledby="calendar-discard-title" onKeyDown={keyEvent => {
        if (keyEvent.key !== 'Tab') return
        const buttons = keyEvent.currentTarget.querySelectorAll<HTMLButtonElement>('button')
        const first = buttons[0], last = buttons[buttons.length - 1]
        if (keyEvent.shiftKey && document.activeElement === first) { keyEvent.preventDefault(); last?.focus() }
        else if (!keyEvent.shiftKey && document.activeElement === last) { keyEvent.preventDefault(); first?.focus() }
      }}>
        <div className="w-full max-w-sm rounded-xl border border-white/10 bg-[#181818] p-5 shadow-2xl">
          <h3 id="calendar-discard-title" className="font-bold text-white">{creationReadbackPending || peoplePending ? 'Leave unverified calendar save?' : 'Discard unsaved calendar changes?'}</h3>
          <p className="mt-2 text-sm text-white/55">{peoplePending ? 'People may already be saved. Closing does not undo that change. Check the saved people before trying again.' : creationReadbackPending ? 'The event may already exist. Closing does not cancel it. Check the calendar before creating another event.' : 'Your changes to this calendar record have not been saved.'}</p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" autoFocus onClick={() => setConfirmDiscard(false)} className="min-h-11 rounded-lg border border-white/10 px-4 text-sm text-white/70">Stay</button>
            <button type="button" onClick={() => { if (!mutationPending.current) onClose() }} className="min-h-11 rounded-lg bg-red-400 px-4 text-sm font-bold text-black">{creationReadbackPending || peoplePending ? 'Close and check calendar' : 'Discard changes'}</button>
          </div>
        </div>
      </div>}
    </>
  )
}
