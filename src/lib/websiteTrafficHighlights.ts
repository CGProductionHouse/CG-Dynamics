import type { RecentWebsiteTraffic, WebsiteReport } from './websitePerformance'

export const websiteReportingDay = 86_400_000

export function selectWebsiteTrafficRange(traffic: RecentWebsiteTraffic, days: 7 | 30) {
  const end = Date.parse(traffic.to)
  const start = Math.max(end - days * websiteReportingDay, Date.parse(traffic.coverageFrom))
  const points = traffic.series.filter(point => Date.parse(point.date) >= start)
    .sort((left, right) => left.date.localeCompare(right.date))
  const busiestDay = points.reduce<(typeof points)[number] | null>((best, point) =>
    point.pageviews > (best?.pageviews ?? 0) ? point : best, null)
  const comparisonStart = end - 14 * websiteReportingDay
  let weekGrowth: { current: number; previous: number } | null = null
  if (days === 7 && Date.parse(traffic.coverageFrom) <= comparisonStart) {
    const recent = new Map(traffic.series.map(point => [Date.parse(point.date), point.pageviews]))
    const weeks = Array.from({ length: 14 }, (_, index) => recent.get(comparisonStart + index * websiteReportingDay))
    if (weeks.every((count): count is number => count !== undefined)) {
      const previous = weeks.slice(0, 7).reduce((sum, count) => sum + count, 0)
      const current = weeks.slice(7).reduce((sum, count) => sum + count, 0)
      if (previous > 0 && current > previous) weekGrowth = { current, previous }
    }
  }
  return { start, end, points, busiestDay, weekGrowth }
}

export function websiteDiscoveryHighlights(traffic: WebsiteReport['traffic']) {
  const topPage = traffic.topPages.reduce<WebsiteReport['traffic']['topPages'][number] | null>((best, page) =>
    page.label.trim() && Number.isSafeInteger(page.pageviews) && page.pageviews > (best?.pageviews ?? 0) ? page : best, null)
  const searchRows = traffic.sources.filter(source => source.label.trim().toLowerCase() === 'organic search')
  const search = searchRows.length === 1 && Number.isSafeInteger(searchRows[0].visitors) && searchRows[0].visitors > 0
    ? searchRows[0] : null
  return { topPage, search }
}
