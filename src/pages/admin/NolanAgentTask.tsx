import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { type AgentIdentity, type AgentTaskSource, type AgentWorkEvent, activeAgentId, agentWorkLabel, sastCheckIn } from '../../lib/nolanAgentWork'

const localTime = (value: string) => new Date(value).toLocaleString('en-ZA', { timeZone: 'Africa/Johannesburg' })

export function NolanAgentTask({ agents, event, source, taskId, complete, ready, verify, onSaved }: {
  agents: AgentIdentity[]
  event?: AgentWorkEvent
  source: AgentTaskSource
  taskId: string
  complete: boolean
  ready: boolean
  verify: <T>(action: () => Promise<T>) => Promise<T>
  onSaved: () => void
}) {
  const agent = activeAgentId(event)
  const [selected, setSelected] = useState('')
  const [progress, setProgress] = useState('')
  const [next, setNext] = useState('')
  const [check, setCheck] = useState('')
  const [state, setState] = useState<'active' | 'blocked'>('active')
  const [release, setRelease] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(e: FormEvent) {
    e.preventDefault()
    if (!ready || complete || busy || (!agent && !selected)) return
    const when = release ? null : sastCheckIn(check)
    if (!release && (!when || Date.parse(when) <= Date.now())) { setError('Enter a future check-in in SAST.'); return }
    setBusy(true); setError('')
    try {
      const result = await verify(async () => await supabase.rpc('nolan_workbook_record_agent', {
        p_task_source: source, p_task_id: taskId, p_agent_id: agent ?? selected,
        p_action: release ? 'release' : agent ? 'report' : 'claim', p_expected_event: event?.event_id ?? null,
        p_state: release ? null : state, p_progress: progress.trim(), p_next_action: release ? null : next.trim(), p_check_in_at: when,
      }))
      if (result.error || !result.data?.event_id) throw new Error('Not confirmed')
      setProgress(''); setNext(''); setCheck(''); setSelected(''); setRelease(false)
      onSaved()
    } catch {
      setError('Save not confirmed. Refresh the workbook before trying again.')
    } finally { setBusy(false) }
  }
  const owner = agents.find(a => a.agent_id === agent)
  return <div className="nolan-agent-task">
    <p><strong>Agent:</strong> {ready ? owner ? owner.label + ' · ' + owner.host : 'Unassigned' : 'Tracking unavailable'}</p>
    {ready && <p>{agentWorkLabel(event, complete)}</p>}
    {ready && owner && event && <div>
      <p>{event.progress}</p><p><strong>Next:</strong> {event.next_action}</p>
      <p>Last report: {localTime(event.recorded_at)} SAST</p>
      {event.check_in_at && <p>Check-in: {localTime(event.check_in_at)} SAST</p>}
    </div>}
    {ready && !complete && <details><summary>{agent ? 'Report progress or release' : 'Claim task'}</summary>
      <form onSubmit={save}>
        {!agent && <label>Agent<select aria-label="Agent" required value={selected} onChange={e => setSelected(e.target.value)}><option value="">Select agent</option>{agents.map(a => <option key={a.agent_id} value={a.agent_id}>{a.label}</option>)}</select></label>}
        {agent && <label><input type="checkbox" checked={release} onChange={e => setRelease(e.target.checked)} /> Release assignment</label>}
        <label>{release ? 'Reason' : 'Progress'}<input required value={progress} maxLength={500} onChange={e => setProgress(e.target.value)} /></label>
        {!release && <><label>Next action<input required value={next} maxLength={250} onChange={e => setNext(e.target.value)} /></label><label>Next check-in (SAST)<input required type="datetime-local" value={check} onChange={e => setCheck(e.target.value)} /></label><label>State<select aria-label="State" value={state} onChange={e => setState(e.target.value === 'blocked' ? 'blocked' : 'active')}><option value="active">Active</option><option value="blocked">Blocked</option></select></label></>}
        <button className="refresh-data" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </details>}
  </div>
}
