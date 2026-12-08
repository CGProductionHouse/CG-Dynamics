import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { websiteReportingDay } from './websiteTrafficHighlights'

export interface WebsiteReport {
  version: 1
  websiteId: number
  generatedAt: string
  identity: { dynamicsClientId?: string; canonicalHost: string; environment: 'production' | 'preview' }
  period: { from: string; to: string; timezone: string; coverageFrom: string | null }
  traffic: {
    visitors: number | null; pageviews: number | null
    topPages: { label: string; visitors: number; pageviews: number }[]
    sources: { label: string; visitors: number; pageviews: number }[]
  }
  conversions: { total: number | null; byType: { type: string; count: number }[] }
  commerce: { currency: 'ZAR'; orderCount: number; trackedRevenue: number; refunds: number; averageOrderValue: number | null; unitsSold: number } | null
  dataQuality: {
    state: 'not_connected' | 'not_tracked' | 'collecting' | 'partial' | 'available' | 'permission_required' | 'provider_error'
    gaps: string[]
    trafficProvider: 'vercel' | 'unavailable'
    sourceReadAt: string | null
  }
}

export type WebsitePerformanceState = WebsiteReport['dataQuality']['state'] | 'unavailable'

export interface WebsitePerformanceResult {
  clientId: string
  state: WebsitePerformanceState
  report: WebsiteReport | null
  saved?: { reportId: string; snapshotId: string; revision: number }
}

export type WebsiteCoverageRow = {
  websiteId: number
  name: string
  canonicalHost: string | null
  state: 'inactive' | 'domain_required' | 'identity_conflict' | 'reporting_setup_required' | 'identity_ready' | 'dynamics_link_required'
  clientId: string | null
}

export async function getWebsiteCoverage(): Promise<WebsiteCoverageRow[]> {
  const { data, error } = await supabase.functions.invoke('website-performance-report', { body: { action: 'coverage' } })
  if (error || data?.version !== 1 || !Array.isArray(data.websites)) throw new Error('Website coverage unavailable')
  return data.websites
}

export type RecentWebsiteTraffic = {
  clientId: string; canonicalHost: string; coverageFrom: string; to: string; sourceReadAt: string; visitors: number; pageviews: number
  series: { date: string; visitors: number; pageviews: number }[]
}

function isReportingDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const time = Date.parse(value)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
}

export async function getRecentWebsiteTraffic(clientId: string): Promise<RecentWebsiteTraffic | 'access_denied' | null> {
  const { data, error } = await supabase.functions.invoke('website-performance-report', { body: { action: 'recent_traffic' } })
  if (error instanceof FunctionsHttpError && [401, 403].includes(error.context.status)) return 'access_denied'
  const row = data?.traffic
  if (error || row?.clientId !== clientId || typeof row.canonicalHost !== 'string' ||
    typeof row.sourceReadAt !== 'string' || !Number.isFinite(Date.parse(row.sourceReadAt)) ||
    !isReportingDate(row.coverageFrom) || !isReportingDate(row.to) || row.coverageFrom >= row.to ||
    Date.parse(row.to) - Date.parse(row.coverageFrom) > 30 * websiteReportingDay ||
    !Number.isSafeInteger(row.visitors) || row.visitors < 0 || !Number.isSafeInteger(row.pageviews) || row.pageviews < 0 ||
    !Array.isArray(row.series) || !row.series.length || row.series.length > 30 || !row.series.every((point: RecentWebsiteTraffic['series'][number]) =>
      point && isReportingDate(point.date) &&
      point.date >= row.coverageFrom && point.date < row.to && Number.isSafeInteger(point.visitors) && point.visitors >= 0 &&
      Number.isSafeInteger(point.pageviews) && point.pageviews >= 0) ||
    new Set(row.series.map((point: RecentWebsiteTraffic['series'][number]) => point.date)).size !== row.series.length) return null
  return row as RecentWebsiteTraffic
}

async function invokeWebsitePerformance(clientId: string, from: string, to: string, action: 'preview' | 'save_draft') {
  const { data, error } = await supabase.functions.invoke('website-performance-report', { body: { clientId, from, to, action } })
  if (error || !data || typeof data !== 'object' || data.clientId !== clientId || typeof data.state !== 'string') {
    throw new Error('Website performance is unavailable for this client.')
  }
  if (data.report && (data.report.version !== 1 || data.report.identity?.dynamicsClientId !== clientId ||
    data.report.identity?.environment !== 'production' || data.report.period?.from !== from || data.report.period?.to !== to)) {
    throw new Error('Website reporting identity mismatch.')
  }
  return data as WebsitePerformanceResult
}

export const getWebsitePerformance = (clientId: string, from: string, to: string) =>
  invokeWebsitePerformance(clientId, from, to, 'preview')

export const saveWebsitePerformanceDraft = (clientId: string, from: string, to: string) =>
  invokeWebsitePerformance(clientId, from, to, 'save_draft')
