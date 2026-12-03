import { useId, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'

export function NolanAgentRegistration({ onRegistered }: { onRegistered: () => void }) {
  const computerList = useId()
  const runtimeId = useId()
  const [name, setName] = useState('')
  const [computer, setComputer] = useState('')
  const [runtime, setRuntime] = useState('Not confirmed')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setMessage('')
    setError('')
    if (name.trim().length < 2 || computer.trim().length < 2) {
      setError('Enter your agent name and computer.')
      return
    }
    setSaving(true)
    try {
      const { data, error: saveError } = await supabase.rpc('nolan_workbook_register_agent', {
        p_label: name,
        p_host: computer,
        p_runtime: runtime,
      })
      if (saveError?.code === '23505') {
        setError('That name is already on the roster. Choose it in the Agent dropdown.')
        onRegistered()
      } else if (saveError?.code === '42501') {
        setError('An active workbook administrator or manager is required to add an agent.')
      } else if (saveError?.code === '22023') {
        setError('Check the agent name, computer and runtime.')
      } else if (saveError || !data?.agent_id || typeof data.label !== 'string') {
        setError('The registration could not be confirmed. Refresh the roster before retrying.')
      } else {
        setMessage(`${data.label} is ready to select in the Agent dropdown.`)
        setName('')
        setComputer('')
        setRuntime('Not confirmed')
        onRegistered()
      }
    } catch {
      setError('The registration could not be confirmed. Refresh the roster before retrying.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <details className="nolan-agent-registration">
      <summary>Add my name to the agent roster</summary>
      <form onSubmit={register}>
        <fieldset disabled={saving}>
          <label>
            Agent name
            <input required minLength={2} maxLength={80} value={name} onChange={event => setName(event.target.value)} />
          </label>
          <label>
            Computer
            <input required minLength={2} maxLength={60} list={computerList} value={computer} onChange={event => setComputer(event.target.value)} />
          </label>
          <datalist id={computerList}>
            <option value="CA MSI" />
            <option value="Studio PC" />
            <option value="Cloud station" />
          </datalist>
          <div className="nolan-agent-runtime">
            <label htmlFor={runtimeId}>Runtime</label>
            <select id={runtimeId} value={runtime} onChange={event => setRuntime(event.target.value)}>
              <option>Not confirmed</option>
              <option>Codex</option>
              <option>Claude</option>
              <option>Cloud</option>
            </select>
          </div>
          <button type="submit">{saving ? 'Adding…' : 'Add agent'}</button>
        </fieldset>
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  )
}
