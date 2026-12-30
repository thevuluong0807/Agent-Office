import assert from 'node:assert/strict'
import { buildTasks, splitRequest, kindOf, pendingQueue, turnTodos, verifying } from './tasks.mjs'

assert.equal(splitRequest('sửa giao diện nút lưu').length, 1, 'one job → one card')
assert.deepEqual(splitRequest('chỉnh code worker + sửa giao diện A + sửa giao diện B').map((p) => p.title), ['chỉnh code worker', 'sửa giao diện A', 'sửa giao diện B'])
assert.equal(splitRequest('Làm các việc sau:\n- thêm nút\n- sửa lỗi zoom\n- viết README').length, 3, 'bullets split')
assert.equal(kindOf('sửa lỗi zoom'), 'fix'); assert.equal(kindOf('đổi màu nút'), 'ui'); assert.equal(kindOf('commit và push lên repo'), 'ops')
assert.deepEqual(pendingQueue([
  '{"type":"queue-operation","operation":"enqueue","content":"a"}', '{"type":"queue-operation","operation":"enqueue","content":"<task-notification>"}',
  '{"type":"queue-operation","operation":"enqueue","content":"b"}', '{"type":"queue-operation","operation":"dequeue"}',
  '{"type":"queue-operation","operation":"remove","content":"b"}', '{"type":"queue-operation","operation":"enqueue","content":"c"}'].join('\n')), ['c'])

const A = (state, since, extra = {}) => ({ id: 'A', title: 'cli', agentType: 'claude', workspace: 'W', wsId: 'w', state, since, ...extra })
const P = { A: 'thêm nút + sửa lỗi zoom' }, st = (l) => l.map((x) => x.status).join(',')
let t = buildTasks([], [A('working', 100)], P, { A: ['viết README'] }, 110)
assert.deepEqual(t.map((x) => [x.key, x.status, x.parentKey]), [['AO-1', 'todo', 'AO-1'], ['AO-2', 'todo', 'AO-1'], ['AO-3', 'todo', null]], 'new request + queued → To-do first')
assert.equal(buildTasks(t, [A('working', 100)], P, { A: ['viết README'] }, 2000), t, 'still queuing → same list')
t = buildTasks(t, [A('working', 100)], P, { A: ['viết README'] }, 4200)
assert.equal(st(t), 'doing,doing,todo', 'picked up after 4 s')
t = buildTasks(t, [A('done', 5000)], P, { A: ['viết README'] }, 5500)
assert.equal(st(t), 'doing,doing,todo', 'CLI already done: stays In-progress 3 s')
t = buildTasks(t, [A('done', 5000)], P, { A: ['viết README'] }, 7300)
assert.equal(st(t), 'done,done,todo', 'then done; queued stays')
assert.equal(buildTasks(t, [A('done', 5000)], P, { A: ['viết README'] }, 7400), t, 'finished prompt not re-added while CLI idle')
t = buildTasks(t, [A('working', 8000)], { A: 'viết README' }, {}, 8000)
assert.equal(st(t), 'done,done,doing', 'dequeued after queuing > 4 s: picked up, no duplicate card')
const fast = buildTasks([], [A('done', 20000)], { A: 'đổi màu nút' }, {}, 21000)
assert.equal(st(fast), 'todo', 'answered between two polls: still shown in To-do')
assert.equal(buildTasks([], [A('done', 0)], { A: 'cũ' }, {}, 999999).length, 0, 'old prompt at first load: no card')
t = buildTasks(t, [A('working', 8000), { id: 'A#s', parent: 'A', title: 'Design', state: 'working', since: 13000 }], { A: 'viết README' }, {}, 13000)
assert.ok(t[3].sub && t[3].status === 'doing' && t[3].from === t[2].key, 'subagent → its own card, split from the request')
t = buildTasks(t, [], {}, {}, 20000)
assert.ok(t.every((x) => x.status === 'done'), 'CLI closed → open cards done')
assert.equal(t.length, 4, 'history kept')
{ // review column: tests / approval → Kiểm tra, editing again → back, turn end → done
  const B = (state, tool, toolInput) => ({ id: 'B', title: 'b', agentType: 'claude', state, since: 0, tool, toolInput })
  const Q = { B: 'sửa lỗi lưu' }
  let r = buildTasks([], [B('working', 'Edit', 'a.js')], Q, {}, 1000)
  r = buildTasks(r, [B('working', 'Edit', 'a.js')], Q, {}, 5100)
  assert.equal(r[0].status, 'doing')
  r = buildTasks(r, [B('working', 'Bash', 'npm test')], Q, {}, 6000)
  assert.equal(r[0].status, 'doing', 'In-progress keeps its 3 s')
  r = buildTasks(r, [B('working', 'Bash', 'npm test')], Q, {}, 8200)
  assert.equal(r[0].status, 'review', 'running tests → Kiểm tra')
  r = buildTasks(r, [B('working', 'Edit', 'a.js')], Q, {}, 11300)
  assert.equal(r[0].status, 'doing', 'editing again → back to In-progress')
  r = buildTasks(r, [B('blocked', 'Bash', 'rm x')], Q, {}, 14400)
  assert.equal(r[0].status, 'review', 'waiting for approval → Kiểm tra')
  r = buildTasks(r, [B('done')], Q, {}, 17500)
  assert.equal(r[0].status, 'done')
  assert.ok(verifying({ tool: 'Bash', toolInput: 'node worker.test.mjs' }) && !verifying({ tool: 'Bash', toolInput: 'ls src' }))
}
{ // the agent's own checklist → small cards following it
  const C = (state) => ({ id: 'C', title: 'c', agentType: 'claude', state, since: 0 })
  const Q = { C: 'làm trang đăng nhập' }
  const L = (a, b) => ({ C: [{ content: 'Form', status: a }, { content: 'Validate', status: b }] })
  let r = buildTasks([], [C('working')], Q, {}, 1000, L('in_progress', 'pending'))
  assert.deepEqual(r.map((x) => [x.status, !!x.check, x.from ?? null]), [['todo', false, null], ['todo', true, 'AO-1'], ['todo', true, 'AO-1']], 'request + its checklist cards, all in To-do')
  r = buildTasks(r, [C('working')], Q, {}, 5100, L('in_progress', 'pending'))
  assert.deepEqual(r.map((x) => x.status), ['doing', 'doing', 'todo'], 'in_progress item picked up, pending waits')
  r = buildTasks(r, [C('working')], Q, {}, 8200, L('completed', 'in_progress'))
  assert.deepEqual(r.map((x) => x.status), ['doing', 'done', 'doing'], 'items follow the checklist')
  r = buildTasks(r, [C('done')], Q, {}, 11300, {})
  assert.ok(r.every((x) => x.status === 'done'), 'turn end closes all')
  assert.deepEqual(turnTodos([
    '{"type":"user","message":{"content":"làm A"}}',
    '{"type":"assistant","message":{"content":[{"type":"tool_use","name":"TodoWrite","input":{"todos":[{"content":"x","status":"pending"}]}}]}}'].join('\n')), [{ content: 'x', status: 'pending' }])
  assert.equal(turnTodos('{"type":"assistant","message":{"content":[{"type":"tool_use","name":"TodoWrite","input":{"todos":[{"content":"x","status":"pending"}]}}]}}\n{"type":"user","message":{"content":"việc mới"}}'), null, 'new turn clears it')
}
console.log('ok')
