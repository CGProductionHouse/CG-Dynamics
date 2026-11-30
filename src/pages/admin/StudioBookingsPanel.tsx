import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { businessDateKey, formatBusinessTime } from '../../lib/businessTime'
import { studioSlots, type StudioHours, type StudioInterval, type StudioService } from '../../lib/studioBookingSlots'

const labels: Record<StudioService, string> = { rental: 'Studio only', lighting: 'Studio + lighting setup', cg_shoot: 'CG studio shoot' }
type StudioBooking = StudioInterval & { id?: string; service: StudioService; customer_name?: string; customer_phone?: string }
type StudioDay = { hours: StudioHours | null; seasonal: boolean; seasonal_windows: StudioInterval[]; bookings: StudioBooking[] }
const input = 'min-w-0 rounded-lg border border-white/15 bg-[#121c24] px-3 py-2 text-sm text-white'
const button = 'rounded-lg border border-violet-300/30 bg-violet-300/10 px-3 py-2 text-sm font-semibold text-violet-100 disabled:opacity-40'

export function StudioBookingsPanel({ canManage }: { canManage: boolean }) {
  const [currentTime, setCurrentTime] = useState(() => Date.now())
  const [day, setDay] = useState(() => businessDateKey(new Date()))
  const [state, setState] = useState<{ day: string; data: StudioDay } | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [failed, setFailed] = useState(false)
  const [service, setService] = useState<StudioService>('rental')
  const [duration, setDuration] = useState(1)
  const [start, setStart] = useState('')
  const [customer, setCustomer] = useState('')
  const [phone, setPhone] = useState('')
  const [crew, setCrew] = useState(false)
  const [open, setOpen] = useState('')
  const [close, setClose] = useState('')
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null)
  const readVersion = useRef(0)
  const lock = useRef(false)
  const attempt = useRef<{ signature: string; id: string } | null>(null)
  const data = state?.day === day ? state.data : null

  const read = useCallback(async () => {
    const version = ++readVersion.current
    setLoading(true)
    setFailed(false)
    const result = await supabase.rpc('read_studio_booking_day', { p_day: day }).then(x => x, () => null)
    if (version !== readVersion.current) return null
    setLoading(false)
    if (!result || result.error || !result.data) {
      setState(null)
      setFailed(true)
      return null
    }
    const resultDay = result.data as StudioDay
    setState({ day, data: resultDay })
    setOpen(resultDay.hours?.opens_at.slice(0, 5) ?? '')
    setClose(resultDay.hours?.closes_at.slice(0, 5) ?? '')
    return resultDay
  }, [day])

  const invalidateRead = useCallback(() => { ++readVersion.current }, [])
  useEffect(() => {
    const initialRead = window.setTimeout(() => { void read() }, 0)
    return () => { window.clearTimeout(initialRead); invalidateRead() }
  }, [read, invalidateRead])
  useEffect(() => {
    const tick = window.setInterval(() => setCurrentTime(Date.now()), 30_000)
    return () => window.clearInterval(tick)
  }, [])

  const slots = studioSlots(day, data?.hours ?? null, [...(data?.bookings ?? []), ...(data?.seasonal_windows ?? [])], duration, currentTime)
  const saveAvailable = slots.some(x => x.time === start && x.available)
  const selectedExists = !!data && !loading && !failed

  async function book(event: FormEvent) {
    event.preventDefault()
    if (!selectedExists || !canManage || lock.current || !saveAvailable || (service !== 'rental' && !crew)) return
    lock.current = true
    setBusy(true)
    setNotice('')
    const values = { p_day: day, p_start: start, p_hours: duration, p_service: service, p_name: customer.trim(), p_phone: phone.trim(), p_crew_checked: crew }
    const signature = JSON.stringify(values)
    if (attempt.current?.signature !== signature) attempt.current = { signature, id: crypto.randomUUID() }
    const id = attempt.current.id
    try {
      const result = await supabase.rpc('create_internal_studio_booking', { p_id: id, ...values })
      if (result.error || result.data !== id) {
        setNotice(result.error?.code === '23P01' ? 'That time is already reserved. Pick another slot.' : 'Booking not verified. Check the list before trying again.')
        await read()
        return
      }
      const reviewed = await read()
      setNotice(reviewed?.bookings.some(b => b.id === id) ? 'Studio booking saved.' : 'The server accepted the booking, but it could not be verified in the list.')
      setCustomer('')
      setPhone('')
      setStart('')
      setCrew(false)
      attempt.current = null
    } catch {
      await read()
      setNotice('The change could not be verified. Check the current list before trying again.')
    } finally { setBusy(false); lock.current = false }
  }

  async function changeHours(clear = false) {
    if (!selectedExists || !canManage || lock.current) return
    if (!clear && (!/^\d{2}:00$/.test(open) || !/^\d{2}:00$/.test(close) || open >= close)) {
      setNotice('Enter an opening and closing time on the hour.')
      return
    }
    lock.current = true
    setBusy(true)
    setNotice('')
    try {
      const result = await supabase.rpc('set_studio_booking_hours', { p_day: day, p_opens_at: clear ? null : open, p_closes_at: clear ? null : close })
      setStart('')
      const reviewed = await read()
      const matches = !!reviewed && (clear ? !reviewed.hours : reviewed.hours?.opens_at.slice(0, 5) === open && reviewed.hours.closes_at.slice(0, 5) === close)
      setNotice(result.error ? 'Studio hours were not saved.' : matches ? 'Weekly studio hours saved.' : 'The server accepted the hours, but they could not be verified.')
    } catch {
      await read()
      setNotice('The change could not be verified. Check the current list before trying again.')
    } finally { setBusy(false); lock.current = false }
  }

  async function cancelBooking(id: string) {
    if (!canManage || !selectedExists || lock.current || confirmCancel !== id) return
    lock.current = true
    setBusy(true)
    setNotice('')
    try {
      const result = await supabase.rpc('cancel_internal_studio_booking', { p_id: id })
      setConfirmCancel(null)
      const reviewed = await read()
      setNotice(result.error || result.data !== id ? 'Cancellation not verified. Check the booking before trying again.' : reviewed && !reviewed.bookings.some(b => b.id === id) ? 'Studio booking cancelled.' : 'The server accepted cancellation, but it could not be verified in the list.')
    } catch {
      await read()
      setNotice('The change could not be verified. Check the current list before trying again.')
    } finally { setBusy(false); lock.current = false }
  }

  return (
    <section aria-label="Studio bookings" className="rounded-xl border border-violet-300/25 bg-violet-300/[0.035] p-4 text-white sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-violet-100">Studio bookings</h2>
        <label className="grid gap-1 text-xs text-white/65">Studio date
          <input type="date" value={day} onChange={e => { setDay(e.target.value); setStart(''); setNotice(''); setConfirmCancel(null) }} disabled={busy} className={input} />
        </label>
      </div>
      {loading && <p className="mt-3 text-sm text-white/65" role="status">Loading studio availability…</p>}
      {failed && <p className="mt-3 text-sm" role="alert">Studio availability couldn’t load. <button type="button" className={button} onClick={() => void read()}>Retry</button></p>}
      {notice && <p className="mt-3 text-sm text-violet-100" role="status">{notice}</p>}
      {data && !loading && !failed && <>
        {data.seasonal && <p className="mt-3 text-sm text-violet-100"><Link to="/admin/work?tab=board&id=d8df3797-92a3-46ec-a65f-0361d7cbab86" className="underline">Christmas mini shoot tracker</Link> keeps its reserved times separate.</p>}
        <div className="mt-5">
          <h3 className="font-semibold">Availability</h3>
          {!data.hours && <p className="mt-2 text-sm text-white/65">No recurring studio hours set for this weekday.</p>}
          {canManage && <div className="mt-2">
            <details>
              <summary className="cursor-pointer text-sm text-violet-100">Set weekly hours for this weekday</summary>
              <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); void changeHours() }}>
                <label className="grid gap-1 text-xs">Opens <input type="time" step="3600" value={open} onChange={e => setOpen(e.target.value)} disabled={busy} className={input} required /></label>
                <label className="grid gap-1 text-xs">Closes <input type="time" step="3600" value={close} onChange={e => setClose(e.target.value)} disabled={busy} className={input} required /></label>
                <button className={button} disabled={busy}>Save hours</button>
                {data.hours && <button type="button" className={button} disabled={busy} onClick={() => void changeHours(true)}>Close weekday</button>}
              </form>
              <p className="mt-2 text-xs text-white/60">Changes apply to future availability, not existing bookings.</p>
            </details>
          </div>}
          {canManage && data.hours && <div className="mt-3 max-w-36">
          <label className="grid gap-1 text-xs">Length <select className={input} disabled={busy} value={duration} onChange={e => setDuration(Number(e.target.value))}>
            {[1, 2, 3].map(hours => <option key={hours} value={hours}>{hours} {hours === 1 ? 'hour' : 'hours'}</option>)}
          </select></label>
          </div>}
          {slots.length > 0 && <div className="mt-3 flex flex-wrap gap-2" aria-label="Studio start times">
            {slots.map(slot => canManage ? <button type="button" className={button} key={slot.time} aria-pressed={start === slot.time && slot.available} disabled={busy || !slot.available} onClick={() => setStart(slot.time)}>{slot.time}{start === slot.time && slot.available ? ' selected' : ''}</button> : <span key={slot.time} className={button}>{slot.time}{slot.available ? ' open' : ' unavailable'}</span>)}
          </div>}
        </div>
        {canManage && start && saveAvailable && <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={book}>
          <label className="grid gap-1 text-xs">Service <select className={input} disabled={busy} value={service} onChange={e => { setService(e.target.value as StudioService); setCrew(false) }}>
            {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label className="grid gap-1 text-xs">Customer name <input className={input} required maxLength={100} value={customer} onChange={e => setCustomer(e.target.value)} disabled={busy} /></label>
          <label className="grid gap-1 text-xs">Phone number <input className={input} type="tel" required maxLength={30} value={phone} onChange={e => setPhone(e.target.value)} disabled={busy} /></label>
          {service !== 'rental' && <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={crew} onChange={e => setCrew(e.target.checked)} disabled={busy} required />I’ve checked the crew’s availability separately.</label>}
          <button className={button} disabled={busy || (service !== 'rental' && !crew)}>Save studio booking</button>
        </form>}
        <div className="mt-6">
          <h3 className="font-semibold">Booked</h3>
          {data.bookings.length === 0 && <p className="mt-2 text-sm text-white/65">No studio bookings on this date.</p>}
          <ul className="mt-2 space-y-2">
            {data.bookings.map(b => <li key={b.id ?? b.starts_at} className="rounded-lg border border-violet-300/20 px-3 py-2 text-sm">
              <p>{formatBusinessTime(b.starts_at)} to {formatBusinessTime(b.ends_at)} · {labels[b.service]}</p>
              {canManage && b.customer_name && <p className="mt-1 break-words text-white/65">{b.customer_name} · {b.customer_phone}</p>}
              {canManage && b.id && Date.parse(b.starts_at) > currentTime && <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className={button} disabled={busy} onClick={() => confirmCancel === b.id ? void cancelBooking(b.id!) : setConfirmCancel(b.id!)}>{confirmCancel === b.id ? 'Confirm cancellation' : 'Cancel booking'}</button>
                {confirmCancel === b.id && <button type="button" className={button} disabled={busy} onClick={() => setConfirmCancel(null)}>Keep booking</button>}
              </div>}
            </li>)}
          </ul>
        </div>
      </>}
    </section>
  )
}
