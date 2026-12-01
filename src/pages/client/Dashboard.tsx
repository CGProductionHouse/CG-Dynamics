import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useClientPortal } from '../../components/client/ClientPortalContext'
import { ClientServiceExpansion } from '../../components/client/ClientServiceExpansion'
import { ClientPortalErrorState, ClientPortalLoadingState } from '../../components/client/ClientPortalStates'
import { useAuth } from '../../contexts/AuthContext'
import {
  getClientPublishedReportWithPosts,
  listClientPublishedReports,
  type ClientReport,
  type ClientReportWithPosts,
} from '../../lib/db/reports'
import {
  listClientReportManualMetrics,
  type ReportManualMetric,
} from '../../lib/db/manualMetrics'
import { getReportMonthFromPeriod, monthDisplayLabel, previousReportMonth, selectMonthlyReports } from '../../lib/reportPeriod'
import {
  ClientReportView,
  ClientPerformanceWithoutReport,
  EmptyReportState,
  type ReportTabKey,
} from './ClientReportView'
import { ClientMonthAhead } from '../../components/client/ClientMonthAhead'
import {
  loadGoogleAdsDashboard,
  type GoogleAdsDashboardData,
  type GoogleAdsDashboardState,
} from '../../lib/googleAdsDashboard'
import {
  loadReportPlatformFacts,
} from '../../lib/db/reportingTruth'
import type { PlatformFact } from '../../lib/overviewModel'
import { actionMonthForReport } from '../../lib/clientPortal'
import { getClientPublishedMonthlyStrategy } from '../../lib/monthlyStrategy'
import { readStrategyData } from '../../lib/strategyEngine'
import type { MonthlyStrategyPresentation } from './ClientReportView'
import { getPreviewMetrics, getPreviewReport, getPreviewStrategy, listPreviewReports } from '../../lib/clientPortalPreview'
import { cgManagedWebsiteForClient } from '../../lib/cgWebsiteFleet'
import { isManagerRole } from '../../lib/roles'
import { StaffWebsitePerformancePreview } from '../../components/website/StaffWebsitePerformancePreview'

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error) return error.message
  if (error && typeof error === 'object' && 'message' in error) {
    return String(error.message)
  }
  return fallback
}

function monthLabel(report: ClientReport) {
  return monthDisplayLabel(getReportMonthFromPeriod(report))
}

export default function Dashboard() {
  const { profile } = useAuth()
  const { client, previewClientId } = useClientPortal()
  const scopedClientId = previewClientId ?? profile?.client_id
  const [searchParams, setSearchParams] = useSearchParams()
  const [reports, setReports] = useState<ClientReport[]>([])
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null)
  const [report, setReport] = useState<ClientReportWithPosts | null>(null)
  const [manualMetrics, setManualMetrics] = useState<ReportManualMetric[]>([])
  const [googleAds, setGoogleAds] = useState<GoogleAdsDashboardData | null>(null)
  const [googleAdsState, setGoogleAdsState] = useState<GoogleAdsDashboardState>('no-activity')
  const [googleAdsError, setGoogleAdsError] = useState<string | null>(null)
  const [facts, setFacts] = useState<PlatformFact[]>([])
  const [previousFacts, setPreviousFacts] = useState<PlatformFact[]>([])
  const [normalizedFactsAttempted, setNormalizedFactsAttempted] = useState(false)
  const [monthlyStrategy, setMonthlyStrategy] = useState<MonthlyStrategyPresentation | null>(null)
  const [strategyReadUnavailable, setStrategyReadUnavailable] = useState(false)
  const [loading, setLoading] = useState(true)
  const [reportLoading, setReportLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reportsRevision, setReportsRevision] = useState(0)
  const [reportRevision, setReportRevision] = useState(0)
  const reportsRequestRef = useRef(0)
  const reportRequestRef = useRef(0)

  const months = useMemo(() => selectMonthlyReports(reports), [reports])
  const isClientSession = profile?.role === 'client' && !previewClientId
  const isStaffPreview = Boolean(previewClientId && client?.id === previewClientId && client.active && isManagerRole(profile?.role))
  const managedWebsite = isClientSession || isStaffPreview ? cgManagedWebsiteForClient(scopedClientId) : null
  const defaultTab = managedWebsite ? 'web' : 'overview'
  const requestedTab = parseReportTab(searchParams.get('tab')) ?? defaultTab

  const handleTabChange = (tab: ReportTabKey) => {
    const next = new URLSearchParams(searchParams)
    if (tab === defaultTab) next.delete('tab')
    else next.set('tab', tab)
    next.delete('surface')
    setSearchParams(next, { replace: true })
  }

  useEffect(() => {
    const requestId = ++reportsRequestRef.current
    const requestedProfileId = profile?.id ?? null
    const requestedClientId = scopedClientId ?? null
    const requestIsCurrent = () => requestId === reportsRequestRef.current
      && profile?.id === requestedProfileId
      && scopedClientId === requestedClientId

    async function loadReports() {
      setReports([])
      setSelectedReportId(null)
      setReport(null)
      setManualMetrics([])
      setFacts([])
      setPreviousFacts([])
      setStrategyReadUnavailable(false)
      reportRequestRef.current += 1
      if (!requestedClientId) {
        setLoading(false)
        return
      }

      setLoading(true)
      setError(null)
      try {
        const reportsRes = await (previewClientId ? listPreviewReports(previewClientId) : listClientPublishedReports())
        if (!requestIsCurrent()) return
        const { data, error } = reportsRes
        if (error) {
          setError(error.message)
        } else {
          setReports(data)
          setSelectedReportId(selectMonthlyReports(data)[0]?.id ?? null)
        }
      } catch (error) {
        if (requestIsCurrent()) setError(errorMessage(error, 'Could not load your reports.'))
      } finally {
        if (requestIsCurrent()) setLoading(false)
      }
    }

    void loadReports()
    return () => { reportsRequestRef.current += 1 }
  }, [profile?.client_id, profile?.id, previewClientId, scopedClientId, reportsRevision])

  useEffect(() => {
    const requestId = ++reportRequestRef.current
    const requestedProfileId = profile?.id ?? null
    const requestedClientId = scopedClientId ?? null
    const requestedReportId = selectedReportId
    const requestIsCurrent = () => requestId === reportRequestRef.current
      && profile?.id === requestedProfileId
      && scopedClientId === requestedClientId
      && selectedReportId === requestedReportId

    if (!requestedReportId || !requestedClientId || !requestedProfileId) {
      return () => { reportRequestRef.current += 1 }
    }
    const reportId = requestedReportId

    async function loadReport() {
      setReport(null)
      setManualMetrics([])
      setGoogleAds(null)
      setGoogleAdsState('no-activity')
      setGoogleAdsError(null)
      setFacts([])
      setPreviousFacts([])
      setNormalizedFactsAttempted(false)
      setMonthlyStrategy(null)
      setStrategyReadUnavailable(false)
      setReportLoading(true)
      setError(null)
      try {
        const { data, error } = await (previewClientId ? getPreviewReport(previewClientId, reportId) : getClientPublishedReportWithPosts(reportId))
        if (!requestIsCurrent()) return
        if (error) {
          setError(error.message)
          return
        }
        setReport(data)
        if (data) {
          const currentMonth = getReportMonthFromPeriod(data)
          const previousMonth = previousReportMonth(currentMonth)
          const actionMonth = actionMonthForReport(data)
          const [metricsResult, googleAdsResult, factsResult, strategyResult] = await Promise.all([
            previewClientId ? getPreviewMetrics(previewClientId, currentMonth) : listClientReportManualMetrics(data.id),
            loadGoogleAdsDashboard(data.id, currentMonth),
            loadReportPlatformFacts(data.id, currentMonth, previousMonth),
            actionMonth ? (previewClientId ? getPreviewStrategy(previewClientId, actionMonth) : getClientPublishedMonthlyStrategy(actionMonth)) : Promise.resolve({ data: null, error: null }),
          ])
          if (!requestIsCurrent()) return
          if (factsResult.error || metricsResult.error) {
            setReport(null)
            setManualMetrics([])
            setFacts([])
            setPreviousFacts([])
            setError('Verified reporting data could not be loaded safely. Please try again later.')
            return
          }
          setManualMetrics(metricsResult.data)
          setGoogleAds(googleAdsResult.data)
          setGoogleAdsState(googleAdsResult.state)
          setGoogleAdsError(googleAdsResult.error)
          setFacts(factsResult.facts)
          setPreviousFacts(factsResult.previousFacts)
          setNormalizedFactsAttempted(factsResult.normalizedAttempted)
          setStrategyReadUnavailable(Boolean(strategyResult.error))
          setMonthlyStrategy(strategyResult.data ? {
            month: strategyResult.data.strategy_month,
            status: 'published',
            strategyData: readStrategyData(strategyResult.data.strategy_data),
          } : null)
        }
      } catch (error) {
        if (!requestIsCurrent()) return
        setReport(null)
        setError(errorMessage(error, 'Could not load this report.'))
      } finally {
        if (requestIsCurrent()) setReportLoading(false)
      }
    }

    void loadReport()
    return () => { reportRequestRef.current += 1 }
  }, [profile?.client_id, profile?.id, previewClientId, scopedClientId, selectedReportId, reportRevision])

  if (!scopedClientId) {
    return (
      <EmptyReportState
        title="Your account is pending setup"
        message="Your client access has not been linked yet. Contact your account manager to get access."
      />
    )
  }

  if (requestedTab === 'web' && managedWebsite) {
    const history = report?.id === selectedReportId && report?.website_report?.identity.canonicalHost === managedWebsite.canonicalHost
      ? report.website_report : null
    return (
      <>
        <ClientPerformanceWithoutReport client={client} tab={requestedTab} onTabChange={handleTabChange} clientWebsiteTraffic={isClientSession} websiteReport={history}
          websitePanel={isStaffPreview ? <StaffWebsitePerformancePreview key={managedWebsite.clientId} website={managedWebsite} /> : undefined} />
        <ClientServiceExpansion surface="performance" />
      </>
    )
  }

  if (loading) {
    if (requestedTab === 'web') return <ClientPerformanceWithoutReport client={client} tab={requestedTab} onTabChange={handleTabChange} clientWebsiteTraffic={isClientSession} />
    return <ClientPortalLoadingState variant="report" />
  }

  if (error) {
    if (requestedTab === 'web') return <ClientPerformanceWithoutReport client={client} tab={requestedTab} onTabChange={handleTabChange} clientWebsiteTraffic={isClientSession} />
    return <ClientPortalErrorState title="Performance is temporarily unavailable" message="Your published reporting could not be loaded safely. Please try again shortly." onRetry={() => {
      if (selectedReportId) setReportRevision(value => value + 1)
      else setReportsRevision(value => value + 1)
    }} />
  }

  if (months.length === 0) {
    return (
      <>
      <ClientPerformanceWithoutReport client={client} tab={requestedTab} onTabChange={handleTabChange} clientWebsiteTraffic={isClientSession} />
      <ClientServiceExpansion surface={requestedTab === 'overview' ? 'overview' : 'performance'} />
      </>
    )
  }

  return (
    <>
      {months.length > 1 && (
        <div className="mb-8">
          <p className="mb-3 text-[0.7rem] uppercase tracking-[0.22em] text-report-faint">{managedWebsite ? 'Published report history' : 'Choose a month'}</p>
          <div className="flex flex-wrap gap-1.5">
            {months.map(item => (
              <button
                key={item.id}
                type="button"
                aria-pressed={selectedReportId === item.id}
                onClick={() => setSelectedReportId(item.id)}
                className={`min-h-11 rounded-full px-4 py-1.5 text-sm transition-colors sm:min-h-0 ${
                  selectedReportId === item.id
                    ? 'bg-report-accent/20 font-medium text-report-accent'
                    : 'text-report-faint hover:text-report-muted'
                }`}
              >
                {monthLabel(item)}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Selection changes render before the loading effect clears old data. */}
      {reportLoading || (report !== null && report.id !== selectedReportId) ? (
        requestedTab === 'web'
          ? <ClientPerformanceWithoutReport client={client} tab={requestedTab} onTabChange={handleTabChange} clientWebsiteTraffic={isClientSession} />
          : <ClientPortalLoadingState variant="report" />
      ) : report ? (
        <ClientReportView
          report={report}
          client={client}
          manualMetrics={manualMetrics}
          googleAds={googleAds}
          googleAdsState={googleAdsState}
          googleAdsError={googleAdsError}
          facts={facts}
          previousFacts={previousFacts}
          normalizedFactsAttempted={normalizedFactsAttempted}
          monthlyStrategy={monthlyStrategy}
          strategyReadUnavailable={strategyReadUnavailable}
          clientWebsiteTraffic={isClientSession}
          initialTab={requestedTab}
          onTabChange={handleTabChange}
        />
      ) : (
        <EmptyReportState
          title="Select a month"
          message="Choose a month above to view its master dashboard."
        />
      )}

      {/* Forward-looking: this month's CG plan (client-safe; renders nothing
          until the client has visible schedule data). */}
      {scopedClientId && <ClientMonthAhead clientId={scopedClientId} />}
      <ClientServiceExpansion surface={requestedTab === 'overview' ? 'overview' : 'performance'} />
    </>
  )
}

function parseReportTab(value: string | null): ReportTabKey | null {
  if (value === 'campaigns' || value === 'google_ads') return 'google'
  if (value === 'overview' || value === 'facebook' || value === 'instagram' || value === 'google' || value === 'tiktok' || value === 'linkedin' || value === 'web' || value === 'email') return value
  return null
}
