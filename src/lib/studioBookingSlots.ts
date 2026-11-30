export type StudioHours = { opens_at: string; closes_at: string }
export type StudioInterval = { starts_at: string; ends_at: string }
export type StudioService = 'rental' | 'lighting' | 'cg_shoot'

export function studioSlots(day: string, hours: StudioHours | null, occupied: StudioInterval[], duration: number, now = Date.now()) {
  if (!hours || ![1, 2, 3].includes(duration) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return []
  const open = Number(hours.opens_at.slice(0, 2))
  const close = Number(hours.closes_at.slice(0, 2))
  if (!Number.isInteger(open) || !Number.isInteger(close) || open < 0 || close > 24 || close <= open) return []
  return Array.from({ length: close - open }, (_, i) => {
    const hour = open + i
    const time = String(hour).padStart(2, '0') + ':00'
    const start = Date.parse(day + 'T' + time + ':00+02:00')
    const end = start + duration * 3_600_000
    const booked = occupied.some(b => Date.parse(b.starts_at) < end && Date.parse(b.ends_at) > start)
    return { time, available: hour + duration <= close && start > now && !booked }
  })
}
