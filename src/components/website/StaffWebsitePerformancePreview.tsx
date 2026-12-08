import { useEffect, useState } from 'react'
import type { CgManagedWebsite } from '../../lib/cgWebsiteFleet'
import { getWebsiteLeadMetrics } from '../../lib/db/websiteLeads'
import { formatNumber } from '../../lib/reportStats'
import { getWebsitePerformance, type WebsiteReport } from '../../lib/websitePerformance'

import { websiteReportingDay as day } from '../../lib/websiteTrafficHighlights'
import { WebsiteDiscoveryHighlights, WebsiteResultsCard, websiteInsetClass, websiteStatClass } from './WebsiteResultsCard'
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

  return <WebsiteResultsCard host={canonicalHost}
    controls={result && <button type="button" onClick={() => { setLoaded(null); setRefresh(value => value + 1) }}
      className="min-h-11 rounded-lg border border-[#c4d1c7] px-4 text-sm font-semibold hover:bg-[#e6ede5] focus-visible:outline focus-visible:outline-2">Refresh</button>}
    footer={sourceReadAt && <span>Traffic updated <time dateTime={sourceReadAt}>{timeLabel.format(Date.parse(sourceReadAt))} SAST</time></span>}>
    <div className={`py-5 sm:py-6 ${websiteInsetClass}`}>
      {result ? <>
        <p className="text-sm font-medium text-[#42594c]">{dateLabel.format(result.start)} – {dateLabel.format(result.end - day)}</p>
        {metrics.length > 0 ? <dl className={`mt-3 grid gap-3 ${metrics.length > 1 ? 'grid-cols-2' : 'grid-cols-1'} ${metrics.length > 2 ? 'sm:grid-cols-3' : ''}`}>
          {metrics.map(({ label, value }) => <div key={label} className={websiteStatClass}>
            <dt className="text-sm font-medium text-[#42594c]">{label}</dt>
            <dd className="mt-1 break-words text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">{formatNumber(value)}</dd>
          </div>)}
        </dl> : <p className="mt-3 text-sm text-[#4a6254]">Refresh to check for updated results.</p>}
        {coverageFrom && Date.parse(coverageFrom) > result.start && <p className="mt-3 text-xs text-[#4a6254]">Traffic recorded from {dateLabel.format(Date.parse(coverageFrom))}.</p>}
        {result.traffic && <div className="mt-5 empty:hidden"><WebsiteDiscoveryHighlights traffic={result.traffic.traffic} /></div>}
      </> : <p role="status" className="text-sm text-[#4a6254]">Loading website results…</p>}
    </div>
  </WebsiteResultsCard>
}
