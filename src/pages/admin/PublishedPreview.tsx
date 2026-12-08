import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { listClients, type Client } from '../../lib/db/clients'
import {
  getReportWithPosts,
  listReports,
  updateReportStatus,
  type Report,
  type ReportWithPosts,
} from '../../lib/db/reports'
import {
  listManualMetricsForClientMonth,
  type ManualPlatformMetric,
} from '../../lib/db/manualMetrics'
import { getReportMonthFromPeriod, isMonthComplete, monthDisplayLabel, previousReportMonth, selectMonthlyReports } from '../../lib/reportPeriod'
import { PublicationConfirmation } from '../../components/ui/PublicationConfirmation'
import { ClientDashboardShell, ClientReportView, type MonthlyStrategyPresentation } from '../client/ClientReportView'
import { ClientMonthAhead } from '../../components/client/ClientMonthAhead'
import { ClientPackageSummary } from '../../components/client/ClientPackageSummary'
import { ClientPortalContext } from '../../components/client/ClientPortalContext'
import { EmptyState } from '../../components/ui/States'
import {
  loadGoogleAdsDashboard,
  type GoogleAdsDashboardData,
  type GoogleAdsDashboardState,
} from '../../lib/googleAdsDashboard'
import {
  loadReportContentExclusions,
  loadReportFactHealth,
  loadReportPlatformFacts,
  setReportContentExclusion,
  type ReportContentExclusion,
  type ReportFactHealth,
} from '../../lib/db/reportingTruth'
import type { PlatformFact } from '../../lib/overviewModel'
import type { ReportStatsPost } from '../../lib/reportStats'
import { actionMonthForReport } from '../../lib/clientPortal'
import { getMonthlyStrategy } from '../../lib/monthlyStrategy'
import { readStrategyData } from '../../lib/strategyEngine'
import { isManagerRole, isStaffRole } from '../../lib/roles'
import { cgManagedWebsiteForClient } from '../../lib/cgWebsiteFleet'
import { portalPreviewPath } from '../../lib/clientPortalPreviewPolicy'
import { lazyRoute } from '../../lib/lazyRoute'
import { loadStaffSetupPreview } from '../../features/client-onboarding/api'
import { ClientSetupContent } from '../../features/client-onboarding/ClientSetupPage'
import type { ClientOnboardingState } from '../../features/client-onboarding/types'

const ClientPlanPage = lazyRoute(() => import('../client/ClientPlanPage'))

function errorMessage(_error: unknown, fallback: string) {
  return fallback
}

function reportLabel(report: Report) {
  return monthDisplayLabel(getReportMonthFromPeriod(report))
}

type DashboardMode = 'client' | 'staff' | 'editor'
type PreviewSurface = 'strategy' | 'dashboard' | 'setup'
type ReportPublication = { reportId: string; clientId: string; month: string; previousStatus: Report['status']; status: Report['status'] }

function statusLabel(status: Report['status']) {
  return status === 'published' ? 'Published' : 'Draft'
}

export default function PublishedPreview() {
  const navigate = useNavigate()
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'
  const isStaff = isStaffRole(profile?.role)
  const canPreviewPortal = isManagerRole(profile?.role)
  const [searchParams, setSearchParams] = useSearchParams()
  const [initialReportId] = useState(searchParams.get('reportId') ?? '')
  const [initialClientId] = useState(searchParams.get('client') ?? '')
  const [initialMonth] = useState(searchParams.get('month') ?? '')
  const [initialView] = useState(searchParams.get('view'))
  const [surface, setSurface] = useState<PreviewSurface>(() => initialView === 'setup' ? 'setup'
    : canPreviewPortal && (initialView === 'strategy' || (!initialView && !initialReportId && !initialMonth && cgManagedWebsiteForClient(initialClientId)))
      ? 'strategy' : 'dashboard')
  const [clients, setClients] = useState<Client[]>([])
  const [reports, setReports] = useState<Report[]>([])
  const [selectedClientId, setSelectedClientId] = useState('')
  const [requestedReportId, setSelectedReportId] = useState(initialReportId)
  const [report, setReport] = useState<ReportWithPosts | null>(null)
  const [manualMetrics, setManualMetrics] = useState<ManualPlatformMetric[]>([])
  const [previousReport, setPreviousReport] = useState<ReportWithPosts | null>(null)
  const [previousManualMetrics, setPreviousManualMetrics] = useState<ManualPlatformMetric[]>([])
  const [googleAds, setGoogleAds] = useState<GoogleAdsDashboardData | null>(null)
  const [googleAdsState, setGoogleAdsState] = useState<GoogleAdsDashboardState>('no-activity')
  const [googleAdsError, setGoogleAdsError] = useState<string | null>(null)
  const [facts, setFacts] = useState<PlatformFact[]>([])
  const [previousFacts, setPreviousFacts] = useState<PlatformFact[]>([])
  const [normalizedFactsAttempted, setNormalizedFactsAttempted] = useState(false)
  const [monthlyStrategy, setMonthlyStrategy] = useState<MonthlyStrategyPresentation | null>(null)
  const [strategyReadUnavailable, setStrategyReadUnavailable] = useState(false)
  const [dataHealth, setDataHealth] = useState<ReportFactHealth[]>([])
  const [contentExclusions, setContentExclusions] = useState<ReportContentExclusion[]>([])
  const [curationBusyId, setCurationBusyId] = useState<string | null>(null)
  const [mode, setMode] = useState<DashboardMode>('client')
  const [loading, setLoading] = useState(true)
  const [reportLoading, setReportLoading] = useState(false)
  const [setup, setSetup] = useState<ClientOnboardingState | null>(null)
  const [setupClientId, setSetupClientId] = useState<string | null>(null)
  const [setupLoading, setSetupLoading] = useState(false)
  const [setupError, setSetupError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [publication, setPublication] = useState<ReportPublication | null>(null)

  const clientReports = useMemo(() => {
    return selectMonthlyReports(reports.filter(report => report.client_id === selectedClientId))
  }, [reports, selectedClientId])
  const latestClientReport = clientReports.find(item => item.status === 'published') ?? clientReports[0]
  const selectedReportId = requestedReportId || (searchParams.get('view') === 'reports' ? latestClientReport?.id ?? '' : '')

  const currentReportScope = useRef('')
  useEffect(() => { currentReportScope.current = `${selectedClientId}:${selectedReportId}` }, [selectedClientId, selectedReportId])
  const scope = `${selectedClientId}:${selectedReportId}:${mode}:${surface}:${profile?.role}`
  const [publicationScope, setPublicationScope] = useState(scope)
  if (publicationScope !== scope) {
    setPublicationScope(scope)
    setPublication(null)
  }

  const reportOptions = useMemo(() => {
    const selected = reports.find(report => report.id === selectedReportId)
    if (!selected || clientReports.some(report => report.id === selected.id)) return clientReports
    return [selected, ...clientReports]
  }, [clientReports, reports, selectedReportId])

  const selectedClient = useMemo(
    () => clients.find(client => client.id === selectedClientId) ?? null,
    [clients, selectedClientId]
  )
  const planParams = new URLSearchParams({ tab: searchParams.get('tab') ?? 'strategy' })
  const planMonth = searchParams.get('month')
  if (planMonth) planParams.set('month', planMonth)
  const portalPath = surface === 'strategy' ? `/client/plan?${planParams}` : '/client'
  const loadedRef = useRef(false)
  useEffect(() => {
    let active = true

    async function loadOptions() {
      setLoading(true)
      setError(null)
      try {
        const [clientsRes, reportsRes] = await Promise.all([
          listClients(),
          surface === 'dashboard' ? listReports() : Promise.resolve({ data: [] as Report[], error: null }),
        ])
        if (!active) return
        const loadError = clientsRes.error ?? reportsRes.error
        if (loadError) {
          setError(surface === 'setup' ? 'Could not load client options.' : 'Could not load dashboard options.')
          return
        }
        setClients(clientsRes.data)
        setReports(reportsRes.data)

        if (!loadedRef.current) {
          loadedRef.current = true
          const queryClientId = clientsRes.data.some(client => client.id === initialClientId) ? initialClientId : ''
          if (surface !== 'dashboard') {
            setSelectedClientId(queryClientId || clientsRes.data[0]?.id || '')
            setSelectedReportId('')
            return
          }
          const queryClientReports = queryClientId
            ? selectMonthlyReports(reportsRes.data.filter(report => report.client_id === queryClientId))
            : []
          const exactMonthReport = queryClientId && initialMonth
            ? reportsRes.data.find(report => report.client_id === queryClientId && getReportMonthFromPeriod(report) === initialMonth)
            : undefined
          const selectedReport = initialReportId
            ? reportsRes.data.find(report => report.id === initialReportId)
            : queryClientId
              ? initialMonth
                ? exactMonthReport
                : queryClientReports.find(report => report.status === 'published')
                  ?? queryClientReports[0]
                  ?? reportsRes.data.find(report => report.client_id === queryClientId)
              : reportsRes.data.find(report => report.status === 'published') ?? reportsRes.data[0]
          const nextClientId = ((selectedReport?.client_id ?? queryClientId) || clientsRes.data[0]?.id) ?? ''
          const nextReportId = selectedReport?.id ?? ''
          setSelectedClientId(nextClientId)
          setSelectedReportId(nextReportId)
        }
      } catch (error) {
        if (active) setError(errorMessage(error, 'Could not load preview options.'))
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadOptions()
    return () => { active = false }
  }, [initialClientId, initialMonth, initialReportId, surface])

  useEffect(() => {
    if (surface !== 'strategy' || !selectedClientId || searchParams.get('view') === 'strategy') return
    setSearchParams(current => {
      const params = new URLSearchParams(current)
      params.set('client', selectedClientId)
      params.set('view', 'strategy')
      return params
    }, { replace: true })
  }, [searchParams, selectedClientId, setSearchParams, surface])

  useEffect(() => {
    let active = true

    if (surface !== 'dashboard' || !selectedReportId) {
      return () => { active = false }
    }

    async function loadReport() {
      setReport(null)
      setManualMetrics([])
      setPreviousReport(null)
      setPreviousManualMetrics([])
      setGoogleAds(null)
      setGoogleAdsState('no-activity')
      setGoogleAdsError(null)
      setFacts([])
      setPreviousFacts([])
      setNormalizedFactsAttempted(false)
      setMonthlyStrategy(null)
      setStrategyReadUnavailable(false)
      setDataHealth([])
      setContentExclusions([])
      setReportLoading(true)
      setError(null)
      try {
        const { data, error } = await getReportWithPosts(selectedReportId)
        if (!active) return
        if (error) {
          setError('Could not load this dashboard.')
          return
        }
        setReport(data)
        setSearchParams(current => {
          const params = new URLSearchParams({ client: data?.client_id ?? selectedClientId, reportId: selectedReportId })
          if (current.get('view') === 'reports') params.set('view', 'reports')
          return params
        }, { replace: true })
        if (data) {
          const currentMonth = getReportMonthFromPeriod(data)
          const previousMonth = previousReportMonth(currentMonth)
          const previous = previousMonth
            ? reports.find(report => report.client_id === data.client_id && getReportMonthFromPeriod(report) === previousMonth)
            : null
          const actionMonth = actionMonthForReport(data)
          const [metricsResult, previousReportResult, previousMetricsResult, googleAdsResult, factsResult, healthResult, exclusionsResult, strategyResult] = await Promise.all([
            listManualMetricsForClientMonth(data.client_id, currentMonth),
            previous ? getReportWithPosts(previous.id) : Promise.resolve({ data: null, error: null }),
            previousMonth ? listManualMetricsForClientMonth(data.client_id, previousMonth) : Promise.resolve({ data: [], error: null }),
            loadGoogleAdsDashboard(data.id, currentMonth),
            loadReportPlatformFacts(data.id, currentMonth, previousMonth),
            loadReportFactHealth(data.id),
            loadReportContentExclusions(data.id),
            actionMonth ? getMonthlyStrategy(data.client_id, actionMonth) : Promise.resolve({ data: null, error: null }),
          ])
          if (!active) return
          if (factsResult.error || healthResult.error || exclusionsResult.error) {
            setError('Verified reporting data could not be loaded safely.')
            return
          }
          setManualMetrics(metricsResult.data)
          setPreviousReport(previousReportResult.data)
          setPreviousManualMetrics(previousMetricsResult.data)
          setGoogleAds(googleAdsResult.data)
          setGoogleAdsState(googleAdsResult.state)
          setGoogleAdsError(googleAdsResult.error)
          setFacts(factsResult.facts)
          setPreviousFacts(factsResult.previousFacts)
          setNormalizedFactsAttempted(factsResult.normalizedAttempted)
          setDataHealth(healthResult.data)
          setContentExclusions(exclusionsResult.data)
          setStrategyReadUnavailable(Boolean(strategyResult.error))
          setMonthlyStrategy(strategyResult.data ? {
            month: strategyResult.data.strategy_month,
            status: strategyResult.data.workflow_status,
            strategyData: readStrategyData(strategyResult.data.strategy_data),
          } : null)
        }
      } catch (error) {
        if (!active) return
        setError(errorMessage(error, 'Could not load this report preview.'))
      } finally {
        if (active) setReportLoading(false)
      }
    }

    void loadReport()
    return () => { active = false }
  }, [reports, selectedClientId, selectedReportId, setSearchParams, surface])

  useEffect(() => {
    let active = true
    if (surface !== 'setup' || !selectedClientId) {
      return () => { active = false }
    }

    async function loadSetup() {
      setSetupLoading(true)
      setSetup(null)
      setSetupClientId(null)
      setSetupError(null)
      const result = await loadStaffSetupPreview(selectedClientId)
      if (!active) return
      setSetup(result.data)
      setSetupClientId(result.data ? selectedClientId : null)
      setSetupError(result.error)
      setSetupLoading(false)
      setSearchParams({ client: selectedClientId, view: 'setup' }, { replace: true })
    }

    void loadSetup()
    return () => { active = false }
  }, [selectedClientId, setSearchParams, surface])

  function handleClientChange(clientId: string) {
    setSetup(null)
    setSetupClientId(null)
    setSetupError(null)
    if (surface === 'setup') setSetupLoading(true)
    setSelectedClientId(clientId)
    const eligible = selectMonthlyReports(reports.filter(report => report.client_id === clientId))
    const nextReport = eligible.find(report => report.status === 'published') ?? eligible[0]
    setSelectedReportId(nextReport?.id ?? '')
    const nextSurface = surface === 'dashboard' && mode === 'client' && !searchParams.has('view')
      && canPreviewPortal && cgManagedWebsiteForClient(clientId) ? 'strategy' : surface
    setSurface(nextSurface)
    setSearchParams(nextSurface === 'dashboard'
      ? { client: clientId, ...(searchParams.get('view') === 'reports' ? { view: 'reports' } : {}), ...(nextReport ? { reportId: nextReport.id } : {}) }
      : { client: clientId, view: nextSurface }, { replace: true })
    if (!nextReport) {
      setReport(null)
      setManualMetrics([])
      setPreviousReport(null)
      setPreviousManualMetrics([])
      setGoogleAds(null)
      setGoogleAdsState('no-activity')
      setGoogleAdsError(null)
      setFacts([])
      setPreviousFacts([])
      setNormalizedFactsAttempted(false)
      setMonthlyStrategy(null)
      setDataHealth([])
      setContentExclusions([])
    }
  }

  function selectSurface(nextSurface: PreviewSurface) {
    setSurface(nextSurface)
    setMode('client')
    setError(null)
    setSuccess(null)
    setSearchParams(nextSurface === 'dashboard'
      ? { client: selectedClientId, view: 'reports', ...(selectedReportId ? { reportId: selectedReportId } : {}) }
      : { client: selectedClientId, view: nextSurface }, { replace: true })
  }

  async function handleContentExcluded(post: ReportStatsPost, excluded: boolean) {
    if (!report || !post.metaObjectId || !post.platform || !isAdmin) return
    setCurationBusyId(post.metaObjectId)
    setError(null)
    setSuccess(null)
    try {
      const result = await setReportContentExclusion({
        reportId: report.id,
        clientId: report.client_id,
        postId: post.id,
        platform: post.platform,
        metaObjectId: post.metaObjectId,
        excluded,
        reason: excluded ? 'Skipped from client-facing report highlights' : null,
      })
      if (result.error || !result.data) {
        setError('Could not update report curation.')
        return
      }
      setContentExclusions(current => [
        ...current.filter(item => !(item.platform === result.data!.platform && item.meta_object_id === result.data!.meta_object_id)),
        result.data!,
      ])
      setSuccess(excluded ? 'Post skipped from report highlights.' : 'Post restored to report highlights.')
    } catch (error) {
      setError(errorMessage(error, 'Could not update report curation.'))
    } finally {
      setCurationBusyId(null)
    }
  }

  function requestStatusChange(status: Report['status']) {
    if (!isAdmin || !report || reportLoading || busy || report.client_id !== selectedClientId || report.id !== selectedReportId) return
    const month = getReportMonthFromPeriod(report)
    if (status === 'published' && !isMonthComplete(month)) {
      setError('This month is still in progress. Publish the dashboard after month-end.')
      return
    }
    setError(null)
    setSuccess(null)
    setPublication({ reportId: report.id, clientId: report.client_id, month, previousStatus: report.status, status })
  }

  async function handleStatusChange(action: ReportPublication): Promise<boolean> {
    const { status, reportId, clientId } = action
    if (!isAdmin || busy || reportLoading || mode !== 'editor' || surface !== 'dashboard'
      || !report || report.id !== reportId || report.client_id !== clientId
      || selectedClientId !== clientId || selectedReportId !== reportId || report.status !== action.previousStatus
      || (status === 'published' && !isMonthComplete(action.month))) return false

    setBusy(true)
    setError(null)
    setSuccess(null)
    try {
      const { error } = await updateReportStatus(reportId, status)
      if (error) {
        setError(status === 'published' ? 'Could not publish this dashboard.' : 'Could not unpublish this dashboard.')
        return false
      }
      const { data, error: readError } = await getReportWithPosts(reportId)
      if (readError || !data || data.id !== reportId || data.client_id !== clientId || data.status !== status) {
        if (currentReportScope.current === `${clientId}:${reportId}`) setError('Could not confirm the saved dashboard status. Refresh before trying again.')
        return false
      }
      if (currentReportScope.current === `${clientId}:${reportId}`) {
        setSuccess(status === 'published' ? 'Dashboard published.' : 'Dashboard unpublished.')
        setReport(data)
      }
      if (data) {
        setReports(current => current.map(item => item.id === data.id ? data : item))
      }
      return true
    } catch (error) {
      setError(errorMessage(error, status === 'published' ? 'Could not publish this dashboard.' : 'Could not unpublish this dashboard.'))
      return false
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="w-full p-4 sm:p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-white sm:text-3xl">Client Preview</h1>
      </div>

      {error && <Message tone="error" text={error} />}
      {success && <Message tone="success" text={success} />}

      <section className="mb-6 rounded-xl border border-brand-muted bg-brand-surface p-4 sm:p-5">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 lg:items-end">
          <label className="block">
            <span className="block text-sm font-medium text-brand-accent mb-1.5">Client</span>
            <select
              value={selectedClientId}
              onChange={event => handleClientChange(event.target.value)}
              disabled={loading}
              className="w-full bg-brand-bg border border-brand-muted rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-accent"
            >
              {clients.map(client => (
                <option key={client.id} value={client.id}>{client.name}</option>
              ))}
            </select>
          </label>

          <div>
            <span className="mb-1.5 block text-sm font-medium text-brand-accent">Preview</span>
            <div className={`grid rounded-lg border border-brand-muted bg-brand-bg p-1 ${canPreviewPortal ? 'grid-cols-3' : 'grid-cols-2'}`} role="group" aria-label="Client preview section">
              {canPreviewPortal && <button type="button" aria-pressed={surface === 'strategy'} onClick={() => selectSurface('strategy')} className={`min-h-11 rounded-md px-2 text-sm font-semibold transition ${surface === 'strategy' ? 'bg-brand-accent text-black' : 'text-brand-primary hover:text-white'}`}>Strategy</button>}
              <button type="button" aria-pressed={surface === 'dashboard'} onClick={() => selectSurface('dashboard')} className={`min-h-11 rounded-md px-2 text-sm font-semibold transition ${surface === 'dashboard' ? 'bg-brand-accent text-black' : 'text-brand-primary hover:text-white'}`}>Reports</button>
              <button type="button" aria-pressed={surface === 'setup'} onClick={() => selectSurface('setup')} className={`min-h-11 rounded-md px-2 text-sm font-semibold transition ${surface === 'setup' ? 'bg-brand-accent text-black' : 'text-brand-primary hover:text-white'}`}>Setup</button>
            </div>
          </div>

          {surface === 'dashboard' && <label className="block">
            <span className="block text-sm font-medium text-brand-accent mb-1.5">Monthly report history</span>
            <select
              value={selectedReportId}
              onChange={event => setSelectedReportId(event.target.value)}
              disabled={loading || reportOptions.length === 0}
              className="w-full bg-brand-bg border border-brand-muted rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-accent"
            >
              {reportOptions.map(report => (
                <option key={report.id} value={report.id}>
                  {reportLabel(report)} - {report.status}
                </option>
              ))}
            </select>
          </label>}

          {surface === 'dashboard' && <div className="grid grid-cols-3 rounded-lg border border-brand-muted bg-brand-bg p-1">
            <button
              type="button"
              onClick={() => setMode('client')}
              className={`rounded-md px-3 py-2 text-sm font-semibold transition ${mode === 'client' ? 'bg-brand-accent text-black' : 'text-brand-primary hover:text-white'}`}
            >
              Client View
            </button>
            <button type="button" onClick={() => setMode('staff')} className={`min-h-11 rounded-md px-3 text-sm font-semibold transition ${mode === 'staff' ? 'bg-brand-accent text-black' : 'text-brand-primary hover:text-white'}`}>
              Staff review
            </button>
            <button
              type="button"
              onClick={() => setMode('editor')}
              className={`rounded-md px-3 py-2 text-sm font-semibold transition ${mode === 'editor' ? 'bg-brand-accent text-black' : 'text-brand-primary hover:text-white'}`}
            >
              Editor
            </button>
          </div>}
        </div>
      </section>

      {selectedClient?.active && canPreviewPortal && <Link to={portalPreviewPath(selectedClient.id, portalPath)} className="mb-6 inline-flex min-h-11 items-center rounded-full border border-teal-300/25 bg-teal-300/[0.07] px-5 py-2 text-sm font-bold text-teal-200">Open full client portal preview</Link>}

      {surface === 'strategy' && canPreviewPortal ? (
        loading || (selectedClient?.active && searchParams.get('view') !== 'strategy') ? <p className="text-sm text-brand-primary">Loading client preview…</p>
          : selectedClient?.active ? <ClientPortalContext.Provider value={{ client: selectedClient, previewClientId: selectedClient.id }}>
            <Suspense fallback={<p className="text-sm text-brand-primary">Loading strategy…</p>}>
              <ClientPlanPage key={selectedClient.id} />
            </Suspense>
          </ClientPortalContext.Provider>
            : <EmptyState title="Choose an active client" message="Select a client above to preview their plan." compact />
      ) : surface === 'setup' ? (
        setupLoading ? (
          <p className="text-sm text-brand-primary">Loading Setup preview...</p>
        ) : setup && setupClientId === selectedClientId ? (
          <div className="overflow-hidden rounded-xl border border-brand-muted">
            <ClientDashboardShell action={<span className="rounded-full bg-report-elevated px-3 py-1 text-xs font-medium text-report-accent">Setup preview</span>} client={selectedClient}>
              <ClientSetupContent state={setup} audience="staff" />
            </ClientDashboardShell>
          </div>
        ) : (
          <EmptyState title="Setup not available" message={setupError ?? 'This client does not have onboarding setup yet.'} compact />
        )
      ) : reportLoading ? (
        <p className="text-sm text-brand-primary">Loading dashboard...</p>
      ) : report && mode === 'editor' ? (
        <EditorPanel
          report={report}
          isAdmin={isAdmin}
          busy={busy}
          onEdit={() => navigate(`/admin/reports/${report.id}/edit`)}
          onPublish={() => requestStatusChange('published')}
          onUnpublish={() => requestStatusChange('draft')}
        />
      ) : report && (mode === 'staff' || report.status === 'published') ? (
        <div className="overflow-hidden rounded-xl border border-brand-muted">
          <ClientDashboardShell action={<span className="rounded-full bg-report-elevated px-3 py-1 text-xs font-medium text-report-accent">{mode === 'staff' ? 'Staff review · may include drafts' : 'Client view'}</span>} client={selectedClient}>
            <ClientReportView
              report={report}
              client={selectedClient}
              manualMetrics={manualMetrics}
              previousReport={previousReport}
              previousManualMetrics={previousManualMetrics}
              googleAds={googleAds}
              googleAdsState={googleAdsState}
              googleAdsError={googleAdsError}
              facts={facts}
              previousFacts={previousFacts}
              normalizedFactsAttempted={normalizedFactsAttempted}
              monthlyStrategy={mode === 'staff' || monthlyStrategy?.status === 'published' ? monthlyStrategy : null}
              strategyReadUnavailable={strategyReadUnavailable}
              dataHealth={dataHealth}
              contentExclusions={contentExclusions}
              onSetContentExcluded={mode === 'staff' && isAdmin ? handleContentExcluded : undefined}
              curationBusyId={curationBusyId}
              showEmptyStrategy
              showAdminDiagnostics={mode === 'staff' && isStaff}
            />
            <ClientPackageSummary packageSettings={selectedClient?.package_settings} clientId={selectedClient?.id} />
            {selectedClientId && <ClientMonthAhead clientId={selectedClientId} />}
          </ClientDashboardShell>
        </div>
      ) : (
        <EmptyState
          title={report ? 'This report is not visible to clients' : initialMonth ? 'No dashboard for this synced month' : 'No report selected'}
          message={report ? 'Use Staff review to inspect the draft. Client View shows only published reports and strategies.' : initialMonth ? 'No monthly dashboard exists for this period.' : 'Choose a client and report period above.'}
          compact
        />
      )}
      <div className="mt-5 text-right">
        <Link to="/admin/reports" className="text-xs font-medium text-brand-primary/45 underline-offset-4 hover:text-brand-primary hover:underline">
          All reports
        </Link>
      </div>
      {publication && isAdmin && mode === 'editor' && surface === 'dashboard' && !reportLoading
        && publication.reportId === report?.id && publication.clientId === selectedClientId && (
        <PublicationConfirmation
          title={`${publication.status === 'published' ? 'Publish' : 'Unpublish'} ${selectedClient?.name ?? 'this client'}’s ${monthDisplayLabel(publication.month)} dashboard?`}
          description={publication.status === 'published' ? 'This dashboard will become available in this client’s portal.' : 'This dashboard will no longer be visible in this client’s portal.'}
          confirmLabel={publication.status === 'published' ? 'Confirm publication' : 'Confirm unpublish'}
          onConfirm={() => handleStatusChange(publication)}
          onCancel={() => setPublication(null)}
        />
      )}
    </div>
  )
}

function EditorPanel({
  report,
  isAdmin,
  busy,
  onEdit,
  onPublish,
  onUnpublish,
}: {
  report: ReportWithPosts
  isAdmin: boolean
  busy: boolean
  onEdit: () => void
  onPublish: () => void
  onUnpublish: () => void
}) {
  return (
    <section className="rounded-xl border border-brand-muted bg-brand-surface p-5 sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-white">Dashboard controls</h2>
        </div>
        <span className={`w-fit rounded-full border px-3 py-1 text-xs font-bold ${report.status === 'published' ? 'border-brand-teal/30 bg-brand-teal/10 text-[#66d0c3]' : 'border-white/10 bg-white/[0.04] text-brand-primary'}`}>
          {statusLabel(report.status)}
        </span>
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {isAdmin ? (
          <>
            <button
              type="button"
              onClick={onEdit}
              className="rounded-lg bg-brand-accent px-4 py-2.5 text-sm font-semibold text-brand-bg hover:brightness-110"
            >
              Edit strategy/action plan
            </button>
            <button
              type="button"
              onClick={onPublish}
              disabled={busy || report.status === 'published'}
              className="rounded-lg border border-brand-teal/30 bg-brand-teal/[0.08] px-4 py-2.5 text-sm font-semibold text-[#66d0c3] hover:text-white disabled:opacity-55"
            >
              {busy ? 'Working...' : 'Publish'}
            </button>
            <button
              type="button"
              onClick={onUnpublish}
              disabled={busy || report.status !== 'published'}
              className="rounded-lg border border-brand-muted px-4 py-2.5 text-sm text-brand-primary hover:text-white disabled:opacity-55"
            >
              {busy ? 'Working...' : 'Unpublish'}
            </button>
          </>
        ) : (
          <p className="rounded-lg border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-brand-primary/75">
            Admin access is required to edit strategy/action plan content or change publishing status.
          </p>
        )}
      </div>
    </section>
  )
}

function Message({ tone, text }: { tone: 'success' | 'error'; text: string }) {
  const styles = tone === 'success'
    ? 'text-brand-accent bg-brand-accent/10 border-brand-accent/20'
    : 'text-red-400 bg-red-400/10 border-red-400/20'
  return <p className={`mb-4 rounded-lg border px-3 py-2 text-sm ${styles}`}>{text}</p>
}
