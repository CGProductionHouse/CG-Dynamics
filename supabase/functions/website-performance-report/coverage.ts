const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const states = ['inactive', 'domain_required', 'identity_conflict', 'reporting_setup_required', 'identity_ready'] as const
type EditorState = typeof states[number]

export function coverageForDynamics(value: unknown, mappings: Record<string, number>) {
  if (!value || typeof value !== 'object' || !('version' in value) || value.version !== 1 ||
    !('websites' in value) || !Array.isArray(value.websites) || value.websites.length > 1000) return null

  const mappedCounts = new Map<number, number>()
  for (const id of Object.values(mappings)) mappedCounts.set(id, (mappedCounts.get(id) ?? 0) + 1)
  const seen = new Set<number>()
  const websites = []
  for (const website of value.websites) {
    if (!website || !Number.isSafeInteger(website.websiteId) || website.websiteId < 1 || seen.has(website.websiteId) ||
      typeof website.name !== 'string' || !website.name.trim() || typeof website.state !== 'string' || !states.includes(website.state as EditorState) ||
      (website.canonicalHost !== null && (typeof website.canonicalHost !== 'string' || !/^[a-z0-9.-]+$/.test(website.canonicalHost)))) return null
    seen.add(website.websiteId)
    const clientId = typeof website.dynamicsClientId === 'string' && uuid.test(website.dynamicsClientId) ? website.dynamicsClientId : null
    const exact = website.state === 'identity_ready' && clientId !== null && mappings[clientId] === website.websiteId && mappedCounts.get(website.websiteId) === 1
    websites.push({ websiteId: website.websiteId as number, name: website.name as string, canonicalHost: website.canonicalHost as string | null,
      state: website.state === 'identity_ready' && !exact ? 'dynamics_link_required' : website.state as EditorState,
      clientId: exact ? clientId : null,
    })
  }
  return { version: 1, websites }
}
