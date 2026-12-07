import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Client } from '../../lib/db/clients'
import { getWebsiteLeadMetrics, type LeadLoad } from '../../lib/db/websiteLeads'
import {
  getWebsitePerformance,
  getWebsiteCoverage,
  saveWebsitePerformanceDraft,
  type WebsiteCoverageRow,
  type WebsitePerformanceResult,
} from '../../lib/websitePerformance'
import { websitePerformanceDashboardModel } from '../../lib/websitePerformanceDashboard'
import { currentReportingMonth, monthWindow, type WebsiteLeadMetrics } from '../../lib/websiteLeads'
import { PremiumCard, PremiumCardHeader } from '../ui/PremiumCard'
import { WebsitePerformanceDashboard } from '../website/WebsitePerformanceDashboard'

const monthLabel = (month: string) => new Intl.DateTimeFormat('en-ZA', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`))
const coverageLabels: Record<WebsiteCoverageRow['state'], string> = {
  inactive: 'Site inactive', domain_required: 'Confirm production domain', identity_conflict: 'Resolve conflicting website identity',
  reporting_setup_required: 'Review Builder reporting setup', identity_ready: 'Website identity matched', dynamics_link_required: 'Confirm Dynamics link',
}
const sourceTime = new Intl.DateTimeFormat('en-ZA', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Johannesburg' })

/**
 * Staff Website Performance: the same premium story the client sees, for any selected client
 * and month. Traffic comes from the provider snapshot; enquiries and lead outcomes come only
 * from canonical #405 lead truth (never a provider conversion aggregate).
 */
export function WebsitePerformancePanel({ clients, canSave, showFreshness = false }: { clients: Client[]; canSave: boolean; showFreshness?: boolean }) {
  const [clientId, setClientId] = useState('')
  const [month, setMonth] = useState(() => currentReportingMonth())
  const [performance, setPerformance] = useState<{ key: string; result: WebsitePerformanceResult | null; failed: boolean } | null>(null)
  const [leads, setLeads] = useState<{ key: string; load: LeadLoad<WebsiteLeadMetrics> } | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saved, setSaved] = useState<WebsitePerformanceResult['saved'] | null>(null)
  const [reload, setReload] = useState(0)
  const [coverage, setCoverage] = useState<WebsiteCoverageRow[] | 'loading' | 'failed' | null>(null)
  const period = useMemo(() => monthWindow(month), [month])
  const key = `${clientId}:${month}`
  const client = clients.find((item) => item.id === clientId) ?? null

  useEffect(() => {
    if (!clientId || !period) return
    let active = true
    void getWebsitePerformance(clientId, period.from, period.to)
      .then((result) => { if (active) setPerformance({ key, result, failed: false }) })
      .catch(() => { if (active) setPerformance({ key, result: null, failed: true }) })
    void getWebsiteLeadMetrics(clientId, period.from, period.to)
      .then((load) => { if (active) setLeads({ key, load }) })
      .catch(() => { if (active) setLeads({ key, load: { state: 'error', message: 'Lead metrics could not be loaded.' } }) })
    return () => { active = false }
  }, [clientId, period, key, reload])

  const currentPerformance = performance?.key === key ? performance : null
  const currentLeads = leads?.key === key ? leads.load : null
  const model = useMemo(() => currentPerformance
    ? websitePerformanceDashboardModel({ performance: currentPerformance.result, performanceFailed: currentPerformance.failed, leads: currentLeads })
    : null, [currentPerformance, currentLeads])

  const report = currentPerformance?.result?.report ?? null
  const trafficReadAt = report?.dataQuality.sourceReadAt ? Date.parse(report.dataQuality.sourceReadAt) : NaN
  const canSaveSnapshot = canSave && report?.identity.environment === 'production' && ['available', 'partial'].includes(currentPerformance?.result?.state ?? '')

  const saveDraft = () => {
    if (!period) return
    setSaving(true)
    setSaveError(null)
    void saveWebsitePerformanceDraft(clientId, period.from, period.to)
      .then((result) => { setPerformance({ key, result, failed: false }); setSaved(result.saved ?? null) })
      .catch(() => setSaveError('The snapshot could not be saved. Check the migration and reporting configuration.'))
      .finally(() => setSaving(false))
  }

  const loadCoverage = () => {
    setCoverage('loading')
    void getWebsiteCoverage().then(setCoverage).catch(() => setCoverage('failed'))
  }

  const selectClient = (id: string) => { setClientId(id); setSaveError(null); setSaved(null) }

  return <section className="mt-6" aria-label="Website performance">
    <PremiumCard padding="lg" className="bg-white/[0.035]">
      <PremiumCardHeader title="Website performance" subtitle="The client's website story: traffic plus canonical website enquiries and lead outcomes." />
      <div className="flex flex-wrap gap-3">
        <label className="text-sm text-brand-primary/75">Client<br />
          <select className="mt-1 rounded-lg border border-white/15 bg-[#14222a] px-3 py-2 text-white" value={clientId} disabled={saving}
            onChange={(event) => selectClient(event.target.value)}>
            <option value="">Select a client</option>
            {clients.filter((item) => item.active).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="text-sm text-brand-primary/75">Month<br />
          <input className="mt-1 rounded-lg border border-white/15 bg-[#14222a] px-3 py-2 text-white" type="month" value={month} disabled={saving}
            onChange={(event) => { setMonth(event.target.value); setSaveError(null); setSaved(null) }} />
        </label>
        <button type="button" className="self-end rounded-lg border border-white/20 px-3 py-2 text-sm text-white disabled:opacity-50"
          disabled={!clientId || !period || saving || !currentPerformance || !currentLeads} onClick={() => {
            setPerformance(null); setLeads(null); setReload((value) => value + 1)
          }}>Refresh performance</button>
      </div>

      {canSave && <details className="mt-4 rounded-xl border border-white/10 p-4" onToggle={(event) => {
        if (event.currentTarget.open && coverage === null) loadCoverage()
      }}>
        <summary className="cursor-pointer text-sm font-semibold text-white">Managed website coverage</summary>
        {coverage === 'loading' && <p role="status" className="mt-3 text-sm text-brand-primary/75">Reading the Builder website list…</p>}
        {coverage === 'failed' && <p role="status" className="mt-3 text-sm text-brand-primary/75">The Builder website list is unavailable. <button type="button" className="underline" onClick={loadCoverage}>Try again</button></p>}
        {Array.isArray(coverage) && <>
          <p className="mt-3 text-sm text-brand-primary/75">{coverage.length} sites in Builder. A matched identity allows a reporting lookup. Provider data and coverage depend on the selected month.</p>
          <ul className="mt-3 divide-y divide-white/10 text-sm">
            {coverage.map((row) => {
              const selectable = row.clientId && clients.some((item) => item.active && item.id === row.clientId)
              return <li key={row.websiteId} className="grid items-center gap-x-4 gap-y-1 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem]">
                <div className="min-w-0"><span className="font-semibold text-white">{row.name}</span><span className="block break-all text-brand-primary/75">{row.canonicalHost}</span></div>
                <span className="text-brand-primary/80">{row.state === 'identity_ready' && !selectable ? 'Review active Dynamics client' : coverageLabels[row.state]}</span>
                {selectable && <button type="button" className="min-h-11 justify-self-start font-semibold text-brand-accent underline" disabled={saving} onClick={() => selectClient(row.clientId!)}>View performance<span className="sr-only"> for {row.name}</span></button>}
              </li>
            })}
          </ul>
        </>}
      </details>}

      {clientId && period && !model && <p className="mt-5 text-sm text-brand-primary/75">Loading website performance…</p>}
      {showFreshness && clientId && currentPerformance && <p className="mt-4 text-sm text-slate-400">Traffic snapshot generated: {report?.generatedAt ?? 'Not available'}. This source timestamp is separate from the directory refresh; canonical enquiry data is read separately for the selected month.</p>}
      {client && period && model && <div className="mt-6">
        {Number.isFinite(trafficReadAt) && <p className="mb-2 text-xs text-brand-primary/75">Traffic source read {sourceTime.format(new Date(trafficReadAt))} SAST</p>}
        <WebsitePerformanceDashboard
          model={model}
          clientName={client.name}
          monthLabel={monthLabel(month)}
          clientId={clientId}
          period={period}
          leadInboxHref={`/admin/website-leads?client=${clientId}`}
          toolbar={canSaveSnapshot ? <button type="button" disabled={saving} onClick={saveDraft}
            className="rounded-xl bg-brand-accent px-4 py-2 text-sm font-bold text-brand-bg disabled:opacity-50">
            {saving ? 'Saving…' : 'Save to monthly report draft'}
          </button> : undefined}
        />
        {saved && <p className="mt-4 text-sm text-brand-primary/80">
          Snapshot revision {saved.revision} saved for staff review.{' '}
          <Link className="font-semibold text-brand-accent underline" to={`/admin/reports/${saved.reportId}/edit`}>Open report draft</Link>
        </p>}
        {saveError && <p className="mt-4 text-sm text-amber-200">{saveError}</p>}
      </div>}
    </PremiumCard>
  </section>
}
