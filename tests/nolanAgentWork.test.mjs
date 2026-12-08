import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
let server, rules, Component
const agents = [
  { agent_id: 'studio', label: 'Nolan Studio Studio PC Codex', host: 'Studio PC' },
  { agent_id: 'claude', label: 'Nolan Claude Studio PC', host: 'Studio PC' },
]
const event = { event_id: 'receipt', agent_id: 'studio', action: 'report', state: 'active',
  progress: 'Checked OneDrive', next_action: 'Read exact Dynamics task',
  recorded_at: '2026-12-02T08:00:00Z', check_in_at: '2026-12-02T11:30:00Z' }
before(async () => {
  server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' })
  rules = await server.ssrLoadModule('/src/lib/nolanAgentWork.ts')
  ;({ NolanAgentTask: Component } = await server.ssrLoadModule('/src/pages/admin/NolanAgentTask.tsx'))
})
after(async () => { await server?.close() })
test('canonical identity keeps source and task separate and release removes current assignment', () => {
  assert.notEqual(rules.eventKey('planner_tasks', 'x'), rules.eventKey('command_centre', 'x'))
  assert.equal(rules.activeAgentId(event), 'studio')
  assert.equal(rules.activeAgentId({ ...event, action: 'release' }), null)
})
test('an expired check-in is not a completion, a device outage or a lost owner', () => {
  const now = Date.parse('2026-12-02T11:31:00Z')
  assert.equal(rules.agentWorkLabel(event, false, now), 'Check-in overdue')
  assert.equal(rules.agentWorkLabel({ ...event, state: 'blocked' }, false, now), 'Blocked · check-in overdue')
  assert.equal(rules.agentWorkLabel(event, true, now), 'Task marked complete')
})
test('check-ins convert from SAST independently of device timezone; invalid rollovers fail', () => {
  assert.equal(rules.sastCheckIn('2026-12-02T13:30'), '2026-12-02T11:30:00.000Z')
  assert.equal(rules.sastCheckIn('2026-02-31T23:00'), null)
  assert.equal(rules.sastCheckIn('2026-12-02T13:30Z'), null)
})
function render(props) {
  return renderToStaticMarkup(React.createElement(Component, {
    agents, source: 'planner_tasks', taskId: 'x', complete: false, ready: true, onSaved() {}, ...props,
  }))
}
test('unassigned task offers distinct agents even on one machine', () => {
  const html = render({})
  assert.match(html, /Claim task/)
  assert.match(html, /Nolan Studio Studio PC Codex/)
  assert.match(html, /Nolan Claude Studio PC/)
  assert.match(html, /Next check-in \(SAST\)/)
})
test('claimed task displays progress and next action, not an overwrite form', () => {
  const html = render({ event })
  assert.match(html, /Checked OneDrive/)
  assert.match(html, /Read exact Dynamics task/)
  assert.match(html, /Last report:/)
  assert.doesNotMatch(html, /Select agent/)
  assert.match(html, /Report progress or release/)
})
test('unavailable evidence and completed tasks cannot render the mutation form', () => {
  assert.match(render({ ready: false }), /Tracking unavailable/)
  assert.doesNotMatch(render({ ready: false }), /Claim task|Unassigned/)
  assert.doesNotMatch(render({ complete: true, event }), /Report progress or release/)
})
