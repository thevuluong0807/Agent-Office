// Kanban tasks (dev/KANBAN.md): derived from what each CLI agent is asked and does. Pure except readQueues.
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

const clip = (s, n) => (typeof s === 'string' && s.trim() ? (s = s.trim().replace(/\s+/g, ' '), s.length > n ? s.slice(0, n - 1) + '…' : s) : null)
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36) }

const KINDS = [ // first match wins
  ['fix', /\b(lỗi|bug|fix|crash|hỏng|kẹt|sai|không chạy|kh chạy|error)\b/i],
  ['test', /\b(test|kiểm thử|unit test|e2e)\b/i],
  ['ui', /(giao diện|\bui\b|\bux\b|css|màu|thiết kế|design|animation|hoạt cảnh|layout|mascot|icon|hiển thị|nút|button|panel|thẻ)/i],
  ['docs', /(tài liệu|readme|\bdocs?\b|docx|báo cáo|hướng dẫn|viết lại)/i],
  ['ops', /\b(commit|push|deploy|triển khai|build|cài đặt|đóng gói|release|docker)\b/i],
  ['research', /(tìm hiểu|tra cứu|research|phân tích|review|rà soát|so sánh|đánh giá|đọc)/i]
]
export function kindOf(t) {
  for (const [k, re] of KINDS) if (re.test(t)) return k
  return /\?\s*$/.test(t) || t.split(/\s+/).length < 6 ? 'chat' : 'code'
}
export const priorityOf = (t) => /(gấp|khẩn|urgent|ngay lập tức|critical|asap|!!)/i.test(t) ? 'high' : /(khi rảnh|nếu được|low priority|không gấp)/i.test(t) ? 'low' : 'normal'

/** One request → its separate work items: bullet / numbered lines, else " + " or "; " segments. Max 8. */
export function splitRequest(text) {
  const t = (text ?? '').trim()
  if (!t || /^This session is being continued from a previous conversation/.test(t)) return [] // context-compaction summary, not a request
  const lines = t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const bullet = /^([-*•+]|\d+[.)])\s+/
  const items = lines.filter((l) => bullet.test(l)).map((l) => l.replace(bullet, ''))
  const lead = lines.filter((l) => !bullet.test(l)).join(' ')
  let parts = items.length >= 2 ? items : null
  if (!parts) {
    const flat = lines.join(' ')
    for (const sep of [/\s\+\s/, /;\s+/, /\s\d+[.)]\s+/]) {
      const p = flat.split(sep).map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 2)
      if (p.length >= 2) { parts = p; break }
    }
  }
  if (!parts) return [{ title: firstSentence(t), desc: t }]
  return parts.slice(0, 8).map((p) => ({ title: firstSentence(p), desc: items.length >= 2 && lead ? `${p} — ${lead}` : p }))
}
const firstSentence = (s) => s.split(/(?<=[.!?:])\s|\n/)[0]

const TODO_MS = 4000, DOING_MS = 3000, REVIEW_MS = 3000
// The agent is checking its work (tests / build / lint) → the card sits in "Kiểm tra" until it edits again or finishes.
const VERIFY = /\b(test|tests|pytest|jest|vitest|mocha|playwright|tsc|lint|eslint|ruff|mypy|build|cargo (test|check|build|clippy)|go (test|vet|build)|make|npm (run|test)|pnpm|yarn)\b|\.test\.[cm]?[jt]s/i
export const verifying = (a) => a.state === 'blocked' || a.state === 'waiting' || (a.tool === 'Bash' && VERIFY.test(a.toolInput ?? ''))
const nextKey = (tasks) => { let n = 0; for (const t of tasks) n = Math.max(n, +t.key?.slice(3) || 0); return () => `AO-${++n}` }

/** prevTasks + this snapshot → new task list (or prevTasks itself when nothing changed).
 *  agents: live.agents; prompts: id → full prompt; queues: id → [queued text]; todos: id → the agent's own checklist
 *  ([{ content, status: pending|in_progress|completed }], this turn only). */
export function buildTasks(prevTasks, agents, prompts = {}, queues = {}, now = Date.now(), todos = {}) {
  const tasks = (prevTasks ?? []).map((t) => ({ ...t }))
  let changed = false
  const key = nextKey(tasks), byAgent = new Map(agents.map((a) => [a.id, a]))
  const add = (a, text, status, src, extra = {}) => {
    const parts = extra.sub || extra.check ? [{ title: clip(text, 90), desc: null }] : splitRequest(text)
    if (!parts.length) return
    let parentKey = extra.parentKey ?? null
    parts.forEach((p, i) => {
      const k = key()
      if (parts.length > 1 && i === 0) parentKey ??= k
      tasks.push({
        id: `t:${hash(a.id + '\u0000' + src)}:${i}`, key: k, title: clip(p.title, 90) ?? 'Yêu cầu', desc: clip(p.desc !== p.title ? p.desc : null, 280),
        status, kind: extra.sub && kindOf(p.title) === 'chat' ? 'code' : kindOf(p.desc ?? p.title), priority: priorityOf(text), agent: a.id, agentLabel: a.title ?? null, agentType: a.agentType ?? null,
        workspace: a.workspace ?? null, wsId: a.wsId ?? null, parentKey: parts.length > 1 || extra.parentKey ? parentKey : null,
        ...(extra.sub && { sub: true, from: extra.from ?? null }), ...(extra.check && { check: true, from: extra.from ?? null }),
        src, created: now, moved: now, started: status === 'doing' ? now : null, finished: null, outcome: null
      })
    })
    changed = true
  }
  const move = (t, status, outcome = null) => {
    if (t.status === status) return
    t.status = status; t.moved = now; changed = true
    if (status === 'doing') t.started ??= now
    if (status === 'done') { t.finished = now; t.started ??= now; t.outcome = outcome }
  }
  const open = (id) => tasks.filter((t) => t.agent === id && t.status !== 'done')
  const since = (t) => now - (t.moved ?? t.started ?? t.created) // time in the current column

  for (const a of agents) {
    if (a.parent) { // subagent = one delegated task
      const src = 'sub'
      let t = tasks.find((x) => x.agent === a.id && x.src === src && x.status !== 'done')
      if (!t && a.state === 'working' && !tasks.some((x) => x.agent === a.id && x.src === src && x.created >= (a.since ?? now) - 1000)) {
        const pk = open(a.parent).find((x) => x.status !== 'todo' && !x.check && !x.sub)
        add(a, a.title, 'doing', src, { sub: true, parentKey: pk?.parentKey ?? pk?.key ?? null, from: pk?.key ?? null })
      } else if (t && a.state !== 'working') move(t, 'done', 'ok')
      continue
    }
    const full = prompts[a.id] ?? a.prompt
    const src = full ? hash(full) : null
    const busy = a.state === 'working' || a.state === 'blocked' || a.state === 'waiting'
    // queued requests → to-do; once out of the queue they are either the current prompt (doing) or absorbed (doing too)
    const queued = (queues[a.id] ?? []).map((q) => ({ q, src: hash(q) }))
    const outcome = a.outcome === 'cancellation' ? 'cancel' : 'ok'
    // Every request queues in To-do for TODO_MS and works in In-progress for DOING_MS at least, even when the CLI
    // already answered: the board shows each step (the editor animates every move) instead of skipping columns.
    const check = verifying(a)
    for (const t of open(a.id)) {
      if (t.check) continue
      if (t.status === 'todo') { if (!queued.some((x) => x.src === t.src) && since(t) >= TODO_MS) move(t, 'doing') } // picked up
      else if (since(t) < (t.status === 'review' ? REVIEW_MS : DOING_MS)) continue
      else if (!busy) move(t, 'done', t.src === src ? outcome : 'ok')
      else if (t.src !== src && (a.since ?? 0) > t.started) move(t, 'done', 'ok') // a newer turn started: agent moved on
      else if (t.src === src) move(t, check ? 'review' : 'doing') // doing ⇄ review as the agent tests, waits for approval, edits again
    }
    // a new current prompt: seen while working, or just finished between two polls (not an old one at first load)
    const fresh = busy || (a.state === 'done' && a.since && now - a.since < 30000)
    if (fresh && src && !tasks.some((t) => t.agent === a.id && t.src === src && (t.status !== 'done' || t.created >= (a.since ?? 0) - 5000 || t.finished >= (a.since ?? 0) - 5000))) {
      // ponytail: same prompt sent twice before the first finished counts once; since separates later repeats
      add(a, full, 'todo', src)
    }
    for (const { q, src: s } of queued) if (s !== src && !tasks.some((t) => t.agent === a.id && t.src === s && t.status !== 'done')) add(a, q, 'todo', s)
    // the agent's own checklist (TodoWrite) for this turn: one small card per item, following its status
    const list = todos[a.id], req = open(a.id).find((t) => t.src === src && !t.check && !t.sub)
    const want = (it) => it.status === 'completed' ? 'done' : it.status === 'in_progress' ? 'doing' : 'todo'
    for (const it of list ?? []) {
      const s = 'chk:' + hash((src ?? '') + '\u0000' + it.content)
      if (!tasks.some((t) => t.agent === a.id && t.src === s)) add(a, it.content, 'todo', s, { check: true, from: req?.key ?? null, parentKey: req?.parentKey ?? req?.key ?? null })
    }
    for (const t of open(a.id)) {
      if (!t.check) continue
      const it = list?.find((x) => 'chk:' + hash((src ?? '') + '\u0000' + x.content) === t.src)
      const goal = it ? want(it) : busy ? t.status : 'done' // item gone from the list: finished with the turn
      if (goal === 'todo' || since(t) < (t.status === 'todo' ? TODO_MS : DOING_MS)) continue
      if (t.status === 'todo') move(t, 'doing'); else if (goal === 'done') move(t, 'done', 'ok')
    }
  }
  for (const t of tasks) if (t.status !== 'done' && !byAgent.has(t.agent)) move(t, 'done', t.status === 'todo' ? 'cancel' : 'ok') // CLI closed
  // ponytail: full history kept forever (~300 B/task); cap or archive done tasks if offices pass ~50k tasks
  return changed ? tasks : prevTasks ?? []
}

// ---------- Claude Code queue (to-do): ~/.claude/projects/<dir>/<session>.jsonl, queue-operation lines ----------
const PROJECTS = path.join(os.homedir(), '.claude/projects')
const TAIL = 512 << 10
const tailCache = new Map() // file → { mtime, size, text }
async function tail(file, st) {
  const c = tailCache.get(file)
  if (c && c.mtime === st.mtimeMs && c.size === st.size) return c.text
  const fh = await fs.open(file, 'r')
  try {
    const n = Math.min(TAIL, st.size), buf = Buffer.alloc(n)
    await fh.read(buf, 0, n, st.size - n)
    const text = buf.toString('utf8')
    tailCache.set(file, { mtime: st.mtimeMs, size: st.size, text })
    return text
  } finally { await fh.close() }
}
/** Pending queued user messages in one transcript tail: enqueue pushes, dequeue pops the front, remove drops by content. */
export function pendingQueue(text) {
  const q = []
  for (const line of text.split('\n')) {
    if (!line.includes('"queue-operation"')) continue
    let o; try { o = JSON.parse(line) } catch { continue }
    if (o.operation === 'enqueue') q.push(typeof o.content === 'string' ? o.content : '')
    else if (o.operation === 'dequeue') q.shift()
    else if (o.operation === 'remove') { const i = q.indexOf(o.content); if (i >= 0) q.splice(i, 1) }
  }
  return q.filter((s) => s && !s.startsWith('<'))
}
/** id → queued messages (and id → checklist into `todos`), for Claude agents whose current prompt appears in a transcript touched in the last 30 min. */
export async function readQueues(agents, prompts, now = Date.now(), todos = {}) {
  const want = agents.filter((a) => !a.parent && a.agentType === 'claude' && (prompts[a.id] ?? a.prompt))
  if (!want.length) return {}
  const files = []
  for (const d of await fs.readdir(PROJECTS).catch(() => [])) {
    for (const f of await fs.readdir(path.join(PROJECTS, d)).catch(() => [])) {
      if (!f.endsWith('.jsonl')) continue
      const p = path.join(PROJECTS, d, f), st = await fs.stat(p).catch(() => null)
      if (st && now - st.mtimeMs < 30 * 60000) files.push({ p, st })
    }
  }
  files.sort((a, b) => b.st.mtimeMs - a.st.mtimeMs)
  const out = {}
  for (const a of want) {
    const needle = JSON.stringify((prompts[a.id] ?? a.prompt).slice(0, 60)).slice(1, -1)
    for (const { p, st } of files) {
      const t = await tail(p, st).catch(() => '')
      if (t.includes(needle)) { const q = pendingQueue(t), td = turnTodos(t); if (q.length) out[a.id] = q; if (td) todos[a.id] = td; break }
    }
  }
  return out
}
/** The agent's latest TodoWrite checklist in the current turn (null once a new user prompt starts a turn). */
export function turnTodos(text) {
  let todos = null
  for (const line of text.split('\n')) {
    const tw = line.includes('"name":"TodoWrite"'), user = !tw && line.includes('"type":"user"') && !line.includes('"tool_result"')
    if (!tw && !user) continue
    let o; try { o = JSON.parse(line) } catch { continue }
    if (user) { const c = o.message?.content; if (!o.isMeta && !o.isCompactSummary && typeof c === 'string' && !c.startsWith('<')) todos = null; continue }
    const b = (o.message?.content ?? []).findLast?.((x) => x?.type === 'tool_use' && x.name === 'TodoWrite')
    if (Array.isArray(b?.input?.todos)) todos = b.input.todos.filter((x) => typeof x?.content === 'string').slice(0, 20).map((x) => ({ content: x.content, status: x.status }))
  }
  return todos
}
