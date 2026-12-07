export type AgentTaskSource = 'planner_tasks' | 'command_centre'
export type AgentIdentity = { agent_id: string; label: string; host: string; runtime: string; lane: string }
export type AgentWorkEvent = {
  event_id: string
  agent_id: string
  task_source: AgentTaskSource
  task_id: string
  action: 'claim' | 'report' | 'release'
  state: 'active' | 'blocked' | null
  progress: string | null
  next_action: string | null
  check_in_at: string | null
  recorded_at: string
}
export type AgentWorkSnapshot = { agents: AgentIdentity[]; events: AgentWorkEvent[] }

export function eventKey(source: AgentTaskSource, id: string) {
  return source + ':' + id
}
export function activeAgentId(event?: AgentWorkEvent) {
  return event && event.action !== 'release' ? event.agent_id : null
}
export function agentWorkLabel(event: AgentWorkEvent | undefined, done: boolean, now = Date.now()) {
  if (done) return 'Task marked complete'
  if (!event || event.action === 'release') return 'Unassigned'
  const check = Date.parse(event.check_in_at ?? '')
  if (event.state === 'blocked') return check < now ? 'Blocked · check-in overdue' : 'Blocked'
  return check < now ? 'Check-in overdue' : 'Active'
}
export function sastCheckIn(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null
  const time = Date.parse(value + ':00+02:00')
  if (!Number.isFinite(time) || new Date(time + 7_200_000).toISOString().slice(0, 16) !== value) return null
  return new Date(time).toISOString()
}
