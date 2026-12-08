// node worker.test.mjs
import assert from 'node:assert/strict'
import { buildLive, mergeLive, parseTime, keepIdleSubagents, synthMessages } from './worker.mjs'

const ps = {
  worktrees: [{
    displayName: 'Alpha',
    worktreeId: 'folder:alpha',
    agents: [
      { paneKey: 't1:l1', state: 'working', agentType: 'claude', toolName: 'Bash', toolInput: 'x'.repeat(500), hasLivePty: true },
      { paneKey: 't1:l1:sub', parentPaneKey: 't1:l1', state: 'done', mainAgent: { outcome: 'success' } },
      { paneKey: 'dead', state: 'done', hasLivePty: false },
      { paneKey: 't3:l3', state: 'working', subagents: [{ id: 'x1', state: 'working', agentType: 'general-purpose', description: 'Design-Agent' }] }
    ]
  }]
}
const terms = { terminals: [
  { handle: 'term_a', tabId: 't1', leafId: 'l1', title: 'Tài liệu GPS' },
  { handle: 'term_b', tabId: 't2', leafId: 'l2', title: 'Review' }
] }
const NOW = Date.parse('2026-11-27T02:00:00Z')
const inbox = { messages: [
  { id: 'm2', type: 'worker_done', from_handle: 'term_b', to_handle: 'term_a', subject: 'Xong', created_at: '2026-11-27 01:59:30' },
  { id: 'm1', type: 'dispatch', from_handle: 'term_a', to_handle: 'dispatch:d9', subject: 'Viết test', thread_id: 't', created_at: '2026-11-27T01:58:00Z' },
  { id: 'hb', type: 'heartbeat', from_handle: 'term_b', to_handle: 'term_a', subject: 'alive', created_at: '2026-11-27 01:59:59' },
  { id: 'old', type: 'status', from_handle: 'term_b', to_handle: 'term_a', subject: 'cũ', created_at: '2026-11-27 01:00:00' }
] }

assert.equal(parseTime('2026-11-27 01:59:30'), Date.parse('2026-11-27T01:59:30Z'), 'sqlite time is UTC')
const live = buildLive(ps, terms, inbox, NOW)
assert.deepEqual(live.messages.map((m) => m.id), ['m1', 'm2'], 'heartbeat and old mail dropped, oldest first')
assert.equal(live.messages[1].from, 't2:l2', 'handle mapped to pane')
assert.equal(live.messages[1].to, 't1:l1')
assert.equal(live.messages[0].to, null, 'dispatch address has no pane')
assert.equal(live.messages[0].thread, 't')
assert.equal(buildLive(ps, terms, null).messages.length, 0, 'missing inbox is fine')
assert.equal(live.agents.length, 4, 'dead PTY dropped, in-process subagent listed')
{ // a CLI tab Orca has no hook status for yet comes from `terminal list`, as idle, in its workspace
  const t2 = { terminals: [...terms.terminals, { tabId: 't4', leafId: 'l4', title: 'Tab mới', agentIdentity: 'claude', worktreeId: 'folder:alpha' },
    { tabId: 't1', leafId: 'l1', agentIdentity: 'claude' }, { tabId: 't5', leafId: 'l5', agentIdentity: 'claude', orphaned: true }] }
  const n = buildLive(ps, t2, null, NOW).agents.filter((a) => a.id === 't4:l4' || a.id === 't1:l1')
  assert.equal(n.length, 2, 'new tab added once, known pane not duplicated, orphan skipped')
  assert.deepEqual([n[1].title, n[1].workspace, n[1].state], ['Tab mới', 'Alpha', 'done'])
}
const inproc = live.agents.find((a) => a.id === 't3:l3#x1')
assert.equal(inproc.parent, 't3:l3', 'in-process subagent hangs off its parent pane')
assert.equal(inproc.title, 'Design-Agent')
assert.equal(live.agents[0].title, 'Tài liệu GPS', 'title from terminal tab')
assert.equal(live.agents[0].workspace, 'Alpha')
assert.equal(live.agents[0].wsId, 'folder:alpha', 'workspace id for grouping by project')
assert.equal(inproc.wsId, 'folder:alpha', 'subagent shares its parent workspace')
assert.equal(live.agents[0].toolInput.length, 100, 'long input clipped')
assert.equal(live.agents[1].parent, 't1:l1', 'subagent keeps its parent')
assert.equal(live.agents[1].outcome, 'success')

const office = JSON.stringify({ agenticOffice: 1, config: { name: 'A', members: ['t1:l1'] }, live: null })
const next = mergeLive(office, live, 123)
assert.ok(next, 'office gets live data')
const parsed = JSON.parse(next)
assert.deepEqual(parsed.config, { name: 'A', members: ['t1:l1'] }, 'config untouched')
assert.equal(parsed.live.updatedAt, 123)
assert.equal(mergeLive(next, live, 456), null, 'no rewrite when nothing changed')
assert.equal(mergeLive('{"other":1}', live), null, 'non-office JSON left alone')
assert.equal(mergeLive('{broken', live), null, 'broken file never clobbered')
const rich = { name: 'B', members: ['t1:l1'], theme: { floor: '#111111', wall: '#222222', light: 'night' },
  rooms: [{ id: 'r1', name: 'Phòng chính', x: 0, y: 0, w: 13, d: 9, members: ['t1:l1'] }],
  furniture: [{ id: 'f1', type: 'desk', room: 'r1', x: 1, y: 1, rot: 0, agent: 't1:l1' }, { id: 'f2', type: 'art', room: 'r1', x: 3, y: 0, rot: 0, img: 'i1' }],
  images: { i1: 'data:image/webp;base64,AAAA' }, logo: 'i1', avatars: { 't1:l1': 'i1' }, mascot: { 't1:l1': { hair: 2, personality: 'grumpy' } } }
const richNext = mergeLive(JSON.stringify({ agenticOffice: 1, config: rich, live: null }), live, 1)
assert.deepEqual(JSON.parse(richNext).config, rich, 'rooms/furniture/images survive mergeLive untouched')

// Subagents Orca no longer lists stay as idle while their parent is live (user: "không biến mất")
const prev = [{ id: 'P', parent: null, state: 'working' }, { id: 'P#a', parent: 'P', state: 'working', tool: 'Bash', title: 'Design' }, { id: 'Q#b', parent: 'Q', state: 'working' }]
const kept = keepIdleSubagents(prev, { agents: [{ id: 'P', parent: null, state: 'working' }] })
assert.deepEqual(kept.agents.map((a) => a.id), ['P', 'P#a'], 'idle subagent kept; orphan of a gone parent dropped')
assert.equal(kept.agents[1].state, 'done', 'kept subagent is idle')
assert.equal(kept.agents[1].tool, null)
assert.equal(keepIdleSubagents(prev, { agents: [{ id: 'P' }, { id: 'P#a', parent: 'P', state: 'working' }] }).agents.length, 2, 'running subagent not duplicated')
{ // a new subagent replaces an idle sibling (same desk) instead of adding a desk
  const was = [{ id: 'P', parent: null }, { id: 'P#a', parent: 'P', state: 'done' }, { id: 'P#b', parent: 'P', state: 'done' }]
  const r = keepIdleSubagents(was, { agents: [{ id: 'P' }, { id: 'P#c', parent: 'P', state: 'working' }] })
  assert.deepEqual(r.agents.map((a) => a.id), ['P', 'P#c', 'P#b'], 'oldest idle sibling replaced')
  const two = keepIdleSubagents(was.slice(0, 2), { agents: [{ id: 'P' }, { id: 'P#c', parent: 'P' }, { id: 'P#d', parent: 'P' }] })
  assert.equal(two.agents.length, 3, 'concurrent subagents all shown')
}
const doc2 = JSON.stringify({ agenticOffice: 1, config: {}, live: { agents: prev, messages: [] } })
const next2 = JSON.parse(mergeLive(doc2, { agents: [{ id: 'P', parent: null, state: 'working' }], messages: [] }, 1))
assert.ok(next2.live.agents.some((a) => a.id === 'P#a' && a.state === 'done'), 'mergeLive carries idle subagents over')
{ // an on-disk office without updatedAt is stamped once, then left alone (editor's on-disk marker)
  const fresh = JSON.stringify({ agenticOffice: 1, config: {}, live: null })
  const once = mergeLive(fresh, { agents: [], messages: [] }, 5)
  assert.equal(JSON.parse(once).live.updatedAt, 5, 'fresh file stamped')
  assert.equal(mergeLive(once, { agents: [], messages: [] }, 9), null, 'stamped file not rewritten')
}
{ // Orca's untitled file: written, but marked unsaved so the editor never auto-saves it
  const t = JSON.stringify({ agenticOffice: 1, config: {}, live: null })
  const u = JSON.parse(mergeLive(t, { agents: [], messages: [] }, 5, true))
  assert.equal(u.live.saved, false, 'untitled marked')
  assert.equal(mergeLive(JSON.stringify(u), { agents: [], messages: [] }, 9, true), null, 'untitled not rewritten')
  assert.equal(JSON.parse(mergeLive(JSON.stringify(u), { agents: [], messages: [] }, 9, false)).live.saved, undefined, 'saved under a real name: mark cleared')
}
{ // handoffs derived from state changes (agents that never use the mailbox)
  const A = { id: 'A', parent: null, wsId: 'w', state: 'working', title: 'a' }, B = { ...A, id: 'B' }, C = { ...A, id: 'C', wsId: 'x' }
  const prev = { agents: [A, B, C], messages: [] }
  const types = (l) => l.messages.map((m) => `${m.type}:${m.from}>${m.to}`)
  const spawn = synthMessages(prev, { agents: [A, B, C, { id: 'A#s', parent: 'A', wsId: 'w', state: 'working', title: 's' }], messages: [] }, 10)
  assert.deepEqual(types(spawn), ['dispatch:A>A#s'], 'new subagent → dispatch')
  const back = synthMessages({ agents: [A, { id: 'A#s', parent: 'A', state: 'working' }], messages: spawn.messages }, { agents: [A, { id: 'A#s', parent: 'A', state: 'done', title: 's' }], messages: [] }, 20)
  assert.deepEqual(types(back), ['dispatch:A>A#s', 'worker_done:A#s>A'], 'subagent finished → worker_done, earlier derived kept')
  const hand = synthMessages(prev, { agents: [{ ...A, state: 'done' }, B, { ...C, state: 'done' }], messages: [] }, 30)
  assert.deepEqual(types(hand), ['handoff:A>B'], 'turn ended → handoff to a working teammate of the same project only')
  assert.equal(synthMessages(prev, { agents: [A, B, C], messages: [] }, 40).messages.length, 0, 'no change → nothing')
  assert.equal(synthMessages(null, { agents: [A], messages: [] }).messages.length, 0, 'first snapshot → nothing')
  assert.equal(synthMessages({ agents: [A], messages: [{ id: 'syn:x', at: 0 }] }, { agents: [A], messages: [] }, 16 * 60000).messages.length, 0, 'old derived dropped')
}
console.log('ok')
