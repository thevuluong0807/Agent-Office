import assert from 'node:assert/strict'
import { buildTasks, splitRequest, kindOf, pendingQueue } from './tasks.mjs'

assert.equal(splitRequest('sửa giao diện nút lưu').length, 1, 'one job → one card')
assert.deepEqual(splitRequest('chỉnh code worker + sửa giao diện A + sửa giao diện B').map((p) => p.title), ['chỉnh code worker', 'sửa giao diện A', 'sửa giao diện B'])
assert.equal(splitRequest('Làm các việc sau:\n- thêm nút\n- sửa lỗi zoom\n- viết README').length, 3, 'bullets split')
assert.equal(kindOf('sửa lỗi zoom'), 'fix'); assert.equal(kindOf('đổi màu nút'), 'ui'); assert.equal(kindOf('commit và push lên repo'), 'ops')
assert.deepEqual(pendingQueue([
  '{"type":"queue-operation","operation":"enqueue","content":"a"}', '{"type":"queue-operation","operation":"enqueue","content":"<task-notification>"}',
  '{"type":"queue-operation","operation":"enqueue","content":"b"}', '{"type":"queue-operation","operation":"dequeue"}',
  '{"type":"queue-operation","operation":"remove","content":"b"}', '{"type":"queue-operation","operation":"enqueue","content":"c"}'].join('\n')), ['c'])

const A = (state, since, extra = {}) => ({ id: 'A', title: 'cli', agentType: 'claude', workspace: 'W', wsId: 'w', state, since, ...extra })
let t = buildTasks([], [A('working', 100)], { A: 'thêm nút + sửa lỗi zoom' }, { A: ['viết README'] }, 110)
assert.deepEqual(t.map((x) => [x.key, x.status, x.parentKey]), [['AO-1', 'doing', 'AO-1'], ['AO-2', 'doing', 'AO-1'], ['AO-3', 'todo', null]], 'split + queued')
assert.equal(buildTasks(t, [A('working', 100)], { A: 'thêm nút + sửa lỗi zoom' }, { A: ['viết README'] }, 120), t, 'no change → same list')
t = buildTasks(t, [A('done', 100)], { A: 'thêm nút + sửa lỗi zoom' }, { A: ['viết README'] }, 130)
assert.deepEqual(t.map((x) => x.status), ['done', 'done', 'todo'], 'turn end → done, queued stays')
t = buildTasks(t, [A('working', 140)], { A: 'viết README' }, {}, 150)
assert.deepEqual(t.map((x) => x.status), ['done', 'done', 'doing'], 'dequeued → doing, no duplicate card')
t = buildTasks(t, [A('working', 140)], { A: 'viết README' }, { A: ['đổi màu'] }, 160)
t = buildTasks(t, [A('working', 140)], { A: 'viết README' }, {}, 170)
assert.equal(t[3].status, 'doing', 'absorbed mid-turn → doing, not instantly done')
t = buildTasks(t, [A('working', 140), { id: 'A#s', parent: 'A', title: 'Design', state: 'working', since: 175 }], { A: 'viết README' }, {}, 180)
assert.ok(t[4].sub && t[4].status === 'doing', 'subagent → its own card')
assert.equal(t[4].from, t[2].key, 'subagent card split from the request card it serves')
t = buildTasks(t, [], {}, {}, 200)
assert.ok(t.every((x) => x.status === 'done'), 'CLI closed → open cards done')
assert.equal(t.length, 5, 'history kept')
console.log('ok')
