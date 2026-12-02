import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { getWebsiteLeadMetrics } from '../../lib/db/websiteLeads'
import { formatNumber } from '../../lib/reportStats'
import { getRecentWebsiteTraffic, type RecentWebsiteTraffic as Observation } from '../../lib/websitePerformance'
import { selectWebsiteTrafficRange, websiteReportingDay as day } from '../../lib/websiteTrafficHighlights'
import { WebsiteHighlight, WebsiteResultHighlights, WebsiteResultsCard, websiteInsetClass, websiteStatClass } from './WebsiteResultsCard'

const refreshInterval = 15 * 60 * 1000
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
  return <>
    {traffic ? <TrafficOverview key={clientId} traffic={traffic} /> : fallback}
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
  const [leadResult, setLeadResult] = useState<{ key: string; total: number } | null>(null)
  const end = Date.parse(traffic.to)
  const hasWeek = traffic.series.some(point => Date.parse(point.date) >= end - 7 * day)
  const { start, points, busiestDay, weekGrowth } = selectWebsiteTrafficRange(traffic, hasWeek ? range : 30)
  const from = new Date(start).toISOString().slice(0, 10)
  const to = traffic.to
  const periodKey = `${traffic.clientId}:${from}:${to}`
  const leadTotal = leadResult?.key === periodKey ? leadResult.total : null
  const selected = points.find(point => point.date === selectedDate) ?? busiestDay ?? points[points.length - 1]
  const ceiling = Math.max(2, Math.ceil(Math.max(...points.map(point => point[metric.key])) / 2) * 2)
  const totals = {
    pageviews: points.reduce((sum, point) => sum + point.pageviews, 0),
    visitors: Math.round(points.reduce((sum, point) => sum + point.visitors, 0) / points.length),
  }
  const indexed = new Map(points.map(point => [point.date, point]))
  const dates = Array.from({ length: (end - start) / day }, (_, index) => new Date(start + index * day).toISOString().slice(0, 10))

  useEffect(() => {
    let active = true
    void getWebsiteLeadMetrics(traffic.clientId, from, to).then(result => {
      if (!active) return
      setLeadResult(result.state === 'ready' && result.data.state === 'available' ? { key: periodKey, total: result.data.total } : null)
    })
    return () => { active = false }
  }, [traffic.clientId, traffic.sourceReadAt, from, to, periodKey])

  return <WebsiteResultsCard host={traffic.canonicalHost} title="Website performance"
    controls={<div role="group" aria-label="Traffic date range" className="inline-flex items-center gap-1 rounded-lg bg-[#e6ede5] p-1">
        {([7, 30] as const).map(days => <button key={days} type="button" disabled={days === 7 && !hasWeek} aria-pressed={(hasWeek ? range : 30) === days}
          onClick={() => { setRange(days); setSelectedDate(null) }}
          className="min-h-10 rounded-md px-3 text-sm font-medium text-[#42594c] outline-offset-2 aria-pressed:bg-white aria-pressed:text-[#182b23] aria-pressed:shadow-sm disabled:opacity-50">
          {days} days
        </button>)}
      </div>}
    footer={<span>Updated <time dateTime={traffic.sourceReadAt}>{sourceTime.format(new Date(traffic.sourceReadAt))} SAST</time></span>}>

    <div className={`grid gap-3 pt-5 sm:pt-6 ${websiteInsetClass}`}>
      <p className="text-sm font-medium text-[#42594c]">{formatDay(start)} – {formatDay(end - day)}</p>
      <div role="group" aria-label="Traffic metric" className="grid grid-cols-2 gap-3">
        {metrics.map(item => <button key={item.key} type="button" aria-pressed={metric.key === item.key} onClick={() => setMetric(item)}
          className={`${websiteStatClass} outline-offset-2 aria-pressed:border-[#277753] aria-pressed:bg-[#eaf4eb]`}>
          <span className="block text-sm font-medium text-[#42594c]">{item.label}</span>
          <span className="mt-1 block break-words text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">{formatNumber(totals[item.key])}</span>
        </button>)}
      </div>
      {leadTotal !== null && <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-[#d7dfd5] bg-white px-4 py-2.5 text-sm text-[#42594c] sm:px-5">
        <span><strong className="mr-1.5 text-lg font-semibold tabular-nums text-[#172d24]">{formatNumber(leadTotal)}</strong> website {leadTotal === 1 ? 'enquiry' : 'enquiries'}</span>
        <Link className="inline-flex min-h-11 items-center rounded-sm font-semibold text-[#20553e] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2" to="/client/leads">View enquiries</Link>
      </div>}
    </div>

    <div className={`pb-5 pt-5 sm:pb-6 ${websiteInsetClass}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-semibold">Traffic by day</p>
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
                  style={{ height: `${point[metric.key] / ceiling * 100}%` }} />}
              </div>
            })}
          </div>
          <div className="mt-2 flex justify-between text-xs text-[#4d6055]">
            <span>{formatDay(start)}</span>{start !== end - day && <span>{formatDay(end - day)}</span>}
          </div>
        </div>
      </div>
      {(busiestDay || weekGrowth) && <div className="mt-5">
        <WebsiteResultHighlights>
          {busiestDay && <WebsiteHighlight label="Busiest recorded day"><strong>{formatDay(busiestDay.date)}</strong> · {formatNumber(busiestDay.pageviews)} {busiestDay.pageviews === 1 ? 'page view' : 'page views'}</WebsiteHighlight>}
          {weekGrowth && <WebsiteHighlight label="More page views this week"><strong>{formatNumber(weekGrowth.current)}</strong> in these 7 days, up from {formatNumber(weekGrowth.previous)} in the previous 7 days</WebsiteHighlight>}
        </WebsiteResultHighlights>
      </div>}
    </div>
  </WebsiteResultsCard>
}
