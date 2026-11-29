const DAY = 86_400_000

export function recentTrafficWindow(now = new Date()) {
  const to = new Date(Date.parse(now.toISOString().slice(0, 10)) + DAY).toISOString().slice(0, 10)
  const from = new Date(Date.parse(to) - 7 * DAY).toISOString().slice(0, 10)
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
  return { clientId, canonicalHost: row.canonicalHost, coverageFrom: row.coverageFrom, to, sourceReadAt: row.sourceReadAt, visitors: row.visitors, pageviews: row.pageviews }
}
