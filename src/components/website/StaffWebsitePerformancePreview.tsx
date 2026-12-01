import { useEffect, useState } from 'react'
import type { CgManagedWebsite } from '../../lib/cgWebsiteFleet'
import { getWebsiteLeadMetrics } from '../../lib/db/websiteLeads'
import { formatNumber } from '../../lib/reportStats'
import { getWebsitePerformance, type WebsiteReport } from '../../lib/websitePerformance'

const day = 86_400_000
const dateLabel = new Intl.DateTimeFormat('en-ZA', { dateStyle: 'medium', timeZone: 'UTC' })
const timeLabel = new Intl.DateTimeFormat('en-ZA', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Johannesburg' })
const isCount = (value: number | null | undefined): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

type PreviewRead = { clientId: string; host: string; start: number; end: number; traffic: WebsiteReport | null; enquiries: number | null }

/** Staff uses the existing exact-client, read-only report endpoint. */
export function StaffWebsitePerformancePreview({ website: { clientId, canonicalHost } }: { website: CgManagedWebsite }) {
  const [loaded, setLoaded] = useState<PreviewRead | null>(null)
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    let active = true
    async function load() {
      const end = Math.floor(Date.now() / day) * day
      const start = end - 30 * day
      const from = new Date(start).toISOString().slice(0, 10)
      const to = new Date(end).toISOString().slice(0, 10)
      const [performance, leads] = await Promise.allSettled([
        getWebsitePerformance(clientId, from, to), getWebsiteLeadMetrics(clientId, from, to),
      ])
      if (!active) return
      const report = performance.status === 'fulfilled' ? performance.value.report : null
      const traffic = report?.identity.canonicalHost === canonicalHost && report.dataQuality?.trafficProvider === 'vercel'
        && report.dataQuality.sourceReadAt && Number.isFinite(Date.parse(report.dataQuality.sourceReadAt)) ? report : null
      const enquiries = leads.status === 'fulfilled' && leads.value.state === 'ready' && leads.value.data.state === 'available'
        && isCount(leads.value.data.total) ? leads.value.data.total : null
      setLoaded({ clientId, host: canonicalHost, start, end, traffic, enquiries })
    }
    void load()
    return () => { active = false }
  }, [clientId, canonicalHost, refresh])

  const result = loaded?.clientId === clientId && loaded.host === canonicalHost ? loaded : null
  const metrics = [
    { label: 'Page views', value: result?.traffic?.traffic?.pageviews },
    { label: 'Daily visitors summed', value: result?.traffic?.traffic?.visitors },
    { label: 'Website enquiries', value: result?.enquiries },
  ].filter((item): item is { label: string; value: number } => isCount(item.value))
  const sourceReadAt = result?.traffic?.dataQuality.sourceReadAt
  const coverageFrom = result?.traffic?.period.coverageFrom

  return <section aria-label="Recent website performance" className="mb-6 rounded-2xl border border-[#d4ded6] bg-[#f6f8f3] text-[#182b23] shadow-sm">
    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#d4ded6] px-4 py-4 sm:px-6">
      <div className="min-w-0">
        <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Website performance</h2>
        <p className="mt-1 break-all text-sm text-[#4d6055]">{canonicalHost}</p>
      </div>
      {result && <button type="button" onClick={() => { setLoaded(null); setRefresh(value => value + 1) }}
        className="min-h-11 rounded-lg border border-[#c4d1c7] px-3 text-sm font-semibold hover:bg-[#e6ede5]">Refresh</button>}
    </header>
    <div className="p-4 sm:p-6">
      <p className="text-sm font-semibold">Last 30 complete days</p>
      {result ? <>
        <p className="mt-1 text-sm text-[#4d6055]">{dateLabel.format(result.start)} – {dateLabel.format(result.end - day)}</p>
        {metrics.length > 0 ? <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {metrics.map(({ label, value }) => <div key={label} className="min-w-0 rounded-xl border border-[#d4ded6] bg-white px-3 py-3">
            <dt className="text-sm font-medium text-[#42594c]">{label}</dt>
            <dd className="mt-1 break-words text-2xl font-semibold tabular-nums">{formatNumber(value)}</dd>
          </div>)}
        </dl> : <p className="mt-4 text-sm text-[#4d6055]">No verified figures returned for this period. Refresh to try again.</p>}
        {coverageFrom && Date.parse(coverageFrom) > result.start && <p className="mt-3 text-xs text-[#4d6055]">Traffic recorded from {dateLabel.format(Date.parse(coverageFrom))}.</p>}
        {sourceReadAt && <p className="mt-3 text-xs text-[#4d6055]">Traffic updated <time dateTime={sourceReadAt}>{timeLabel.format(Date.parse(sourceReadAt))} SAST</time></p>}
      </> : <p role="status" className="mt-2 text-sm text-[#4d6055]">Loading recent performance…</p>}
    </div>
  </section>
}
