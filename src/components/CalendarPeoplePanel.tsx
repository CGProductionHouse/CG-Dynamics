import { useCallback, useEffect, useRef, useState } from 'react'
import { listCalendarStaff, readCalendarPeople, saveCalendarPeople, type CalendarPeopleAttempt, type CalendarPeopleSnapshot } from '../lib/calendarPeople'
import type { PlannerAssignmentDirectoryEntry } from '../lib/planner'

// Separate explicit save: event details and people never claim to have saved each other.
export function CalendarPeoplePanel({ eventId, canManage, onDirtyChange, onPendingChange, onSavingChange, onSaved }: { eventId: string; canManage: boolean; onDirtyChange?: (dirty: boolean) => void; onPendingChange?: (pending: boolean) => void; onSavingChange?: (saving: boolean) => void; onSaved?: () => void }) {
  const [snapshot, setSnapshot] = useState<CalendarPeopleSnapshot | null>(null)
  const [staff, setStaff] = useState<PlannerAssignmentDirectoryEntry[] | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [pending, setPending] = useState<CalendarPeopleAttempt | null>(null)
  const busy = useRef(false)
  const generation = useRef<symbol | null>(null)
  const acceptRead = useCallback((people: Awaited<ReturnType<typeof readCalendarPeople>>, directory: Awaited<ReturnType<typeof listCalendarStaff>>, requestId?: string) => {
    setLoading(false)
    if (people.error || !people.data) {
      setSnapshot(null); setStaff(null); setError(people.error ?? 'People unavailable. Retry before editing.'); return
    }
    setError(directory.error || !directory.data ? 'Staff directory unavailable. Saved people are read-only; retry before editing.' : null)
    setSnapshot(people.data); setStaff(directory.data); setSelected(people.data.people.map(p => p.id))
    if (requestId) {
      if (people.data.receipt?.request_id === requestId && people.data.receipt.event_id === eventId && people.data.receipt.saved === true) {
        setPending(null)
        setMessage(people.data.receipt.updated_at === people.data.updated_at ? 'People saved.' : 'Your save was recorded. The event changed afterwards; review the current people.')
        return true
      } else setMessage('No saved receipt for this attempt. Retry the same save or reload to review.')
    }
  }, [eventId])
  const load = useCallback(async (requestId?: string) => {
    if (generation.current === null) return
    const run = Symbol('people-read')
    generation.current = run
    const [people, directory] = await Promise.all([readCalendarPeople(eventId, requestId), listCalendarStaff()])
    if (generation.current === run) return acceptRead(people, directory, requestId)
  }, [eventId, acceptRead])
  useEffect(() => {
    const run = Symbol('initial-people-read')
    generation.current = run
    void Promise.all([readCalendarPeople(eventId), listCalendarStaff()]).then(([people, directory]) => {
      if (generation.current === run) acceptRead(people, directory)
    })
    return () => { generation.current = null }
  }, [eventId, acceptRead])
  async function save() {
    if (busy.current || !snapshot) return
    busy.current = true; onSavingChange?.(true); setSaving(true); setError(null); setMessage(null)
    const attempt = pending ?? { eventId, profileIds: [...selected], expectedUpdatedAt: snapshot.updated_at, requestId: crypto.randomUUID() }
    setPending(attempt)
    try {
      const result = await saveCalendarPeople(attempt)
      if (generation.current === null) return
      if (!result.data) {
        if ('rejected' in result && result.rejected) { setPending(null); await load() }
        setError(result.error); return
      }
      // Read current state even for an idempotent historical receipt.
      if (await load(attempt.requestId)) onSaved?.()
    } finally { busy.current = false; onSavingChange?.(false); if (generation.current !== null) setSaving(false) }
  }
  const editable = canManage && snapshot?.editable === true && staff !== null
  const locked = loading || saving || pending !== null
  const dirty = snapshot && JSON.stringify(selected) !== JSON.stringify(snapshot.people.map(p => p.id))
  const directoryIds = new Set((staff ?? []).map(person => person.id))
  const choices = [...(staff ?? []), ...(snapshot?.people ?? []).filter(person => !directoryIds.has(person.id))]
  useEffect(() => { onDirtyChange?.(!!dirty || pending !== null || saving) }, [dirty, pending, saving, onDirtyChange])
  useEffect(() => { onPendingChange?.(pending !== null) }, [pending, onPendingChange])
  return <section aria-label="Event people" className="space-y-3 border-t border-white/10 pt-4">
    <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold text-white">People</h3>
      <span className="text-xs text-white/50">{snapshot ? dirty ? `${selected.length} selected` : `${snapshot.people.length} assigned` : 'Not loaded'}</span></div>
    {snapshot && <div className="flex flex-wrap gap-2">{snapshot.people.map(person => <span key={person.id} className="rounded-full bg-white/[0.07] px-3 py-1.5 text-xs text-white">{person.full_name}{!person.is_active && ' · inactive'}</span>)}
      {snapshot.people.length === 0 && <p className="text-xs text-white/50">No people assigned yet.</p>}</div>}
    {snapshot?.legacy_lead && snapshot.people.length === 0 && <p className="text-xs text-white/50">Previously recorded: {snapshot.legacy_lead}. Choose everyone who should be assigned.</p>}
    {loading && <p role="status" className="text-xs text-white/60">Loading people…</p>}
    {snapshot && !snapshot.editable && <p className="text-xs text-amber-100/80">Use the linked source or Content Run to manage this event’s crew.</p>}
    {editable && <fieldset disabled={locked} className="space-y-2 disabled:opacity-60"><legend className="sr-only">Choose staff</legend>
      <label className="sr-only" htmlFor="calendar-people-search">Find staff</label>
      <input id="calendar-people-search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Find staff" className="w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-white" />
      <div className="max-h-48 space-y-1 overflow-y-auto">{choices.filter(person => person.full_name.toLowerCase().includes(search.toLowerCase())).map(person => <label key={person.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm text-white hover:bg-white/5">
        <input type="checkbox" checked={selected.includes(person.id)} disabled={!directoryIds.has(person.id) && !selected.includes(person.id)} onChange={e => setSelected(ids => e.target.checked ? [...ids, person.id] : ids.filter(id => id !== person.id))} className="h-4 w-4 accent-brand-accent" />{person.full_name}{!directoryIds.has(person.id) && <span className="text-xs text-white/50">No longer available</span>}</label>)}</div>
    </fieldset>}
    {error && <p role="alert" className="text-xs text-amber-100">{error}</p>}
    {message && <p role="status" className="text-xs text-white/70">{message}</p>}
    <div className="flex flex-wrap gap-2">
      {(error || pending) && <button type="button" disabled={loading || saving} onClick={() => { setLoading(true); setError(null); void load(pending?.requestId) }} className="min-h-11 rounded-lg border border-white/15 px-3 text-xs text-white">Check saved people</button>}
      {editable && <button type="button" disabled={loading || saving || (!dirty && !pending) || selected.length > 32} onClick={() => void save()} className="min-h-11 rounded-lg bg-brand-accent px-4 text-xs font-semibold text-black disabled:opacity-40">{saving ? 'Saving people…' : pending ? 'Retry same save' : 'Save people'}</button>}
      {editable && dirty && !pending && <button type="button" disabled={loading || saving} onClick={() => setSelected(snapshot.people.map(p => p.id))} className="min-h-11 rounded-lg border border-white/15 px-3 text-xs text-white">Reset people</button>}
    </div>
  </section>
}
