const DAY = 86_400_000

export function recentTrafficWindow(now = new Date()) {
  const to = new Date(Date.parse(now.toISOString().slice(0, 10)) + DAY).toISOString().slice(0, 10)
  const from = new Date(Date.parse(to) - 30 * DAY).toISOString().slice(0, 10)
  return { from, to }
}

export function projectRecentTraffic(input: unknown, expected: { clientId: string; websiteId: number; from: string; to: string }) {
  if (!input || typeof input !== 'object') return null
  const row = input as Record<string, unknown>
  const { from, to, clientId, websiteId } = expected
  if (row.version !== 1 || row.websiteId !== websiteId || row.clientId !== clientId || row.from !== from || row.to !== to ||
    typeof row.canonicalHost !== 'string' || !/^[a-z0-9.-]+$/.test(row.canonicalHost) ||
    typeof row.coverageFrom !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.coverageFrom) || row.coverageFrom < from || row.coverageFrom >= to ||
    typeof row.sourceReadAt !== 'string' || !Number.isFinite(Date.parse(row.sourceReadAt)) || Date.parse(row.sourceReadAt) < Date.parse(to) - DAY ||
    typeof row.visitors !== 'number' || !Number.isSafeInteger(row.visitors) || row.visitors < 0 ||
    typeof row.pageviews !== 'number' || !Number.isSafeInteger(row.pageviews) || row.pageviews < 0) return null
  if (!Array.isArray(row.series) || !row.series.length || row.series.length > 30) return null
  const series: { date: string; visitors: number; pageviews: number }[] = []
  let previous = ''
  for (const point of row.series) {
    if (!point || typeof point.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(point.date) ||
      !Number.isFinite(Date.parse(point.date)) || new Date(point.date).toISOString().slice(0, 10) !== point.date ||
      point.date <= previous || point.date < row.coverageFrom || point.date >= to ||
      !Number.isSafeInteger(point.visitors) || point.visitors < 0 || !Number.isSafeInteger(point.pageviews) || point.pageviews < 0) return null
    series.push({ date: point.date, visitors: point.visitors, pageviews: point.pageviews })
    previous = point.date
  }
  if (series.reduce((sum, point) => sum + point.visitors, 0) !== row.visitors ||
    series.reduce((sum, point) => sum + point.pageviews, 0) !== row.pageviews) return null
  return { clientId, canonicalHost: row.canonicalHost, coverageFrom: row.coverageFrom, to, sourceReadAt: row.sourceReadAt, visitors: row.visitors, pageviews: row.pageviews, series }
}
