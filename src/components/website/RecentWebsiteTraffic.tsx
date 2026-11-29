import { useEffect, useState, type ReactNode } from 'react'
import { formatDate, formatNumber } from '../../lib/reportStats'
import { getRecentWebsiteTraffic, type RecentWebsiteTraffic as Observation } from '../../lib/websitePerformance'

const refreshInterval = 15 * 60 * 1000
const day = 86_400_000
const sourceTime = new Intl.DateTimeFormat('en-ZA', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Johannesburg' })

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
        if (active && data) setObservation(previous => previous?.clientId === clientId && Date.parse(previous.sourceReadAt) > Date.parse(data.sourceReadAt) ? previous : data)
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
  const lastDay = new Date(Date.parse(traffic.to) - day).toISOString().slice(0, 10)
  return <>
    <section aria-label="Recent website traffic" className="mb-7 rounded-2xl border border-white/10 bg-[#071311] p-5 sm:p-6">
      <h2 className="text-xl font-bold text-white">Recent website traffic</h2>
      <p className="mt-2 break-all text-sm text-slate-300">{traffic.canonicalHost}</p>
      <p className="mt-2 text-xs text-slate-400">{formatDate(traffic.coverageFrom)} to {formatDate(lastDay)} (UTC) · Checked {sourceTime.format(new Date(traffic.sourceReadAt))} SAST</p>
      <dl className="mt-5 grid grid-cols-2 gap-4">
        <div><dt className="text-sm text-slate-300">Daily visitors summed</dt><dd className="mt-1 text-3xl font-bold text-white">{formatNumber(traffic.visitors)}</dd></div>
        <div><dt className="text-sm text-slate-300">Page views</dt><dd className="mt-1 text-3xl font-bold text-white">{formatNumber(traffic.pageviews)}</dd></div>
      </dl>
      <p className="mt-3 text-xs text-slate-400">A person can be counted on more than one day. Figures refresh automatically while this tab is visible, and today’s figures can still change.</p>
    </section>
    {children}
  </>
}
