import { useEffect, useState, type ReactNode } from 'react'
import { formatNumber } from '../../lib/reportStats'
import { getRecentWebsiteTraffic, type RecentWebsiteTraffic as Observation } from '../../lib/websitePerformance'

const refreshInterval = 15 * 60 * 1000
const day = 86_400_000
const sourceTime = new Intl.DateTimeFormat('en-ZA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Johannesburg' })
const calendarDay = new Intl.DateTimeFormat('en-ZA', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const compactNumber = new Intl.NumberFormat('en-ZA', { notation: 'compact', maximumFractionDigits: 1 })
const formatDay = (date: string | number) => calendarDay.format(new Date(date))
const metrics = [{ key: 'pageviews', label: 'Page views', daily: 'page views' }, { key: 'visitors', label: 'Avg. daily visitors', daily: 'visitors' }] as const

export function RecentWebsiteTraffic({ clientId, children, fallback }: { clientId: string; children: ReactNode; fallback: ReactNode }) {
  const [observation, setObservation] = useState<Observation | null>(null)
  useEffect(() => {
    let active = true
    let running = false
    let lastAttempt = 0
    const refresh = async () => {
      if (document.hidden || running || Date.now() - lastAttempt < refreshInterval) return
      lastAttempt = Date.now()
      running = true
      try {
        const data = await getRecentWebsiteTraffic(clientId)
        if (!active) return
        if (data === 'access_denied') setObservation(null)
        else if (data) setObservation(previous => previous?.clientId === clientId && Date.parse(previous.sourceReadAt) > Date.parse(data.sourceReadAt) ? previous : data)
      } catch { /* Keep the last verified figures and their date. */ }
      finally { running = false }
    }
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, refreshInterval)
    document.addEventListener('visibilitychange', refresh)
    return () => { active = false; window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [clientId])

  const traffic = observation?.clientId === clientId ? observation : null
  if (!traffic) return children ?? fallback
  return <>
    <TrafficOverview key={clientId} traffic={traffic} />
    {children && <details className="mb-6 rounded-xl border border-white/10 bg-white/[0.03]">
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-200">Published monthly report</summary>
      <div className="px-4 pb-4">{children}</div>
    </details>}
  </>
}

function TrafficOverview({ traffic }: { traffic: Observation }) {
  const [range, setRange] = useState<7 | 30>(30)
  const [metric, setMetric] = useState<(typeof metrics)[number]>(metrics[0])
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const end = Date.parse(traffic.to)
  const hasWeek = traffic.series.some(point => Date.parse(point.date) >= end - 7 * day)
  const start = Math.max(end - (hasWeek ? range : 30) * day, Date.parse(traffic.coverageFrom))
  const points = traffic.series.filter(point => Date.parse(point.date) >= start)
  const selected = points.find(point => point.date === selectedDate) ?? points[points.length - 1]
  const ceiling = Math.max(2, Math.ceil(Math.max(...points.map(point => point[metric.key])) / 2) * 2)
  const totals = {
    pageviews: points.reduce((sum, point) => sum + point.pageviews, 0),
    visitors: Math.round(points.reduce((sum, point) => sum + point.visitors, 0) / points.length),
  }
  const indexed = new Map(points.map(point => [point.date, point]))
  const dates = Array.from({ length: (end - start) / day }, (_, index) => new Date(start + index * day).toISOString().slice(0, 10))

  return <section aria-label="Website traffic" className="mb-6 overflow-hidden rounded-2xl border border-[#d4ded6] bg-[#f6f8f3] text-[#182b23] shadow-sm">
    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#d4ded6] px-4 py-4 sm:px-6 sm:py-5">
      <div className="min-w-0">
        <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Website traffic</h2>
        <p className="mt-0.5 break-all text-sm text-[#4d6055]">{traffic.canonicalHost}</p>
      </div>
      <div role="group" aria-label="Traffic date range" className="inline-flex items-center gap-1 rounded-lg bg-[#e6ede5] p-1">
        {([7, 30] as const).map(days => <button key={days} type="button" disabled={days === 7 && !hasWeek} aria-pressed={(hasWeek ? range : 30) === days}
          onClick={() => { setRange(days); setSelectedDate(null) }}
          className="min-h-10 rounded-md px-3 text-sm font-medium text-[#42594c] outline-offset-2 aria-pressed:bg-white aria-pressed:text-[#182b23] aria-pressed:shadow-sm disabled:opacity-50">
          {days} days
        </button>)}
      </div>
    </header>

    <div role="group" aria-label="Traffic metric" className="grid grid-cols-2 gap-2 px-4 pt-4 sm:gap-3 sm:px-6 sm:pt-5">
      {metrics.map(item => <button key={item.key} type="button" aria-pressed={metric.key === item.key} onClick={() => setMetric(item)}
        className="rounded-xl border border-[#d4ded6] bg-white px-3 py-3 text-left outline-offset-2 aria-pressed:border-[#277753] aria-pressed:bg-[#eaf4eb] sm:px-5 sm:py-4">
        <span className="block text-sm font-medium text-[#42594c]">{item.label}</span>
        <span className="mt-1 block break-all text-2xl font-semibold tracking-tight tabular-nums sm:text-4xl">{formatNumber(totals[item.key])}</span>
      </button>)}
    </div>

    <div className="px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-medium text-[#42594c]">{formatDay(start)} – {formatDay(end - day)}</p>
        <div className="flex flex-wrap items-center gap-x-2">
          <select aria-label="Chart day" value={selected.date} onChange={event => setSelectedDate(event.target.value)}
            className="min-h-11 rounded-md border border-[#d4ded6] bg-white px-2 text-sm font-medium text-[#182b23]">
            {points.map(point => <option key={point.date} value={point.date}>{formatDay(point.date)}</option>)}
          </select>
          <span aria-live="polite" className="text-sm text-[#42594c]"><strong className="tabular-nums text-[#182b23]">{formatNumber(selected[metric.key])}</strong> {metric.daily}</span>
        </div>
      </div>
      <div aria-hidden="true" className="flex gap-2 sm:gap-4">
        <div className="relative h-36 shrink-0 text-right text-xs tabular-nums text-[#4d6055] sm:h-44">
          <div>{compactNumber.format(ceiling)}</div>
          <div className="absolute right-0 top-1/2 -translate-y-1/2">{compactNumber.format(ceiling / 2)}</div>
          <div className="absolute bottom-0 right-0">0</div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative flex h-36 items-end gap-px border-y border-[#c8d6cc] px-1 sm:h-44 sm:gap-1">
            <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-[#d4ded6]" />
            {dates.map(date => {
              const point = indexed.get(date)
              return <div key={date} className="relative flex h-full min-w-0 flex-1 items-end justify-center">
                {point && <div
                  className={`w-full max-w-14 rounded-t-sm ${date === selected.date ? 'bg-[#18553b]' : 'bg-[#548c71]'}`}
                  style={{ height: `max(2px, ${point[metric.key] / ceiling * 100}%)` }} />}
              </div>
            })}
          </div>
          <div className="mt-2 flex justify-between text-xs text-[#4d6055]">
            <span>{formatDay(start)}</span>{start !== end - day && <span>{formatDay(end - day)}</span>}
          </div>
        </div>
      </div>
    </div>
    <footer className="border-t border-[#d4ded6] px-4 py-2.5 text-xs text-[#4d6055] sm:px-6">
      Updated <time dateTime={traffic.sourceReadAt}>{sourceTime.format(new Date(traffic.sourceReadAt))} SAST</time>
    </footer>
  </section>
}
