// Agentic Office worker: polls the `orca` CLI for live agents and writes them into every
// saved .office file, because Orca gives plugin frames no channel from the worker other
// than the document itself.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import net from 'node:net'
import { randomUUID } from 'node:crypto'
import { buildTasks, readQueues } from './tasks.mjs'

const run = promisify(execFile)
const SHIM = path.join(os.homedir(), '.config/orca/linux-orca-cli-shim/orca')
const POLL_MS = 2000
const SLOT_MS = 2000 // must match ft_SLOT in src/10-core.js
const RESCAN_MS = 15000
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', '__pycache__'])

const clip = (s, n) => (typeof s === 'string' && s ? (s.length > n ? s.slice(0, n - 1) + '…' : s) : null)

// The CLI is a Node process per call (~0.35 s CPU); it only forwards one JSON line to the running app's runtime
// socket, so talk to that socket directly (~10 ms) and keep the CLI as the fallback.
const RUNTIME = [path.join(os.homedir(), '.config/orca/orca-runtime.json'), path.join(os.homedir(), 'Library/Application Support/orca/orca-runtime.json')]
async function rpc(method, params) {
  let meta = null
  for (const f of RUNTIME) { try { meta = JSON.parse(await fs.readFile(f, 'utf8')); break } catch {} }
  const ep = meta?.transports?.find((t) => t.kind === 'unix' || t.kind === 'named-pipe')?.endpoint
  if (!ep || !meta.authToken) throw new Error('no runtime')
  return await new Promise((resolve, reject) => {
    const s = net.createConnection(ep), id = randomUUID()
    let buf = ''
    const done = (e, r) => { clearTimeout(t); s.destroy(); e ? reject(e) : resolve(r) }
    const t = setTimeout(() => done(new Error('runtime timeout')), 10000)
    s.setEncoding('utf8')
    s.on('connect', () => s.write(JSON.stringify({ id, authToken: meta.authToken, method, params }) + '\n'))
    s.on('error', (e) => done(e))
    s.on('close', () => done(new Error('runtime closed')))
    s.on('data', (c) => {
      buf += c
      for (let i; (i = buf.indexOf('\n')) >= 0;) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1)
        if (!line.trim()) continue
        let o; try { o = JSON.parse(line) } catch { return done(new Error('bad runtime frame')) }
        if (o._keepalive) { t.refresh(); continue }
        return o.ok === false || !o.result ? done(new Error(o.error?.message ?? 'runtime error')) : done(null, o.result)
      }
    })
  })
}
const METHOD = { 'worktree ps': () => ({}), 'terminal list': () => ({}), 'orchestration inbox': (a) => ({ limit: +a[a.indexOf('--limit') + 1] || undefined }) }

// Shim first: on Linux `/usr/bin/orca` is usually the GNOME screen reader, not Orca's CLI.
export async function orca(args) {
  const m = METHOD[args.slice(0, 2).join(' ')]
  if (m) try { return await rpc(args.slice(0, 2).join('.'), m(args)) } catch {}
  for (const bin of [SHIM, 'orca']) {
    try {
      const { stdout } = await run(bin, [...args, '--json'], { timeout: 10000, maxBuffer: 32 << 20 })
      return JSON.parse(stdout).result
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
    }
  }
  throw new Error('orca CLI not found on PATH or at ' + SHIM)
}

const MESSAGE_WINDOW_MS = 15 * 60 * 1000
const MAX_MESSAGES = 30

/** SQLite `datetime('now')` is UTC without a zone; ISO strings pass through. */
export function parseTime(s) {
  if (typeof s !== 'string') return null
  const t = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s.replace(' ', 'T') + 'Z')
  return Number.isFinite(t) ? t : null
}

/** Live snapshot from `orca worktree ps`, `terminal list` and `orchestration inbox`. Pure, so it is testable. */
export function buildLive(ps, terms, inbox, now = Date.now()) {
  const titles = new Map((terms?.terminals ?? []).map((t) => [`${t.tabId}:${t.leafId}`, t.title]))
  const paneOfHandle = new Map((terms?.terminals ?? []).map((t) => [t.handle, `${t.tabId}:${t.leafId}`]))
  const agents = [], prompts = {}
  for (const w of ps?.worktrees ?? []) {
    for (const a of w.agents ?? []) {
      if (a.hasLivePty === false) continue
      if (a.prompt) prompts[a.paneKey] = a.prompt
      agents.push({
        id: a.paneKey,
        parent: a.parentPaneKey ?? null,
        title: clip(a.displayName || a.taskTitle || titles.get(a.paneKey) || a.agentType || 'agent', 60),
        workspace: clip(w.displayName, 60),
          wsId: w.worktreeId ?? w.path ?? null,
        agentType: a.agentType ?? null,
        state: a.state,
        outcome: a.mainAgent?.outcome ?? (a.interrupted ? 'cancellation' : null),
        tool: a.toolName ?? null,
        toolInput: clip(a.toolInput, 100),
        prompt: clip(a.prompt, 160),
        said: clip(a.lastAssistantMessage, 240),
        since: a.stateStartedAt ?? null
      })
      // In-process subagents (e.g. Claude Code's Agent tool) are not panes of their own:
      // Orca lists them inside their parent's `subagents`.
      for (const sub of a.subagents ?? []) {
        if (!sub?.id) continue
        agents.push({
          id: `${a.paneKey}#${sub.id}`,
          parent: a.paneKey,
          title: clip(sub.description || sub.agentType || 'subagent', 60),
          workspace: clip(w.displayName, 60),
          wsId: w.worktreeId ?? w.path ?? null,
          agentType: sub.agentType ?? null,
          state: sub.state ?? 'working',
          outcome: null,
          tool: null,
          toolInput: null,
          prompt: null,
          said: null,
          since: sub.startedAt ?? null
        })
      }
    }
  }
  // `worktree ps` only lists an agent once Orca has its status from a hook: a freshly opened CLI tab (or one whose
  // status expired) is missing there, but `terminal list` already knows it runs an agent → add it as idle.
  const seen = new Set((ps?.worktrees ?? []).flatMap((w) => (w.agents ?? []).map((a) => a.paneKey))), wsName = new Map((ps?.worktrees ?? []).map((w) => [w.worktreeId, w.displayName]))
  for (const t of terms?.terminals ?? []) {
    const id = `${t.tabId}:${t.leafId}`
    if (!t.agentIdentity || t.orphaned || seen.has(id)) continue
    agents.push({
      id, parent: null,
      title: clip(t.title || t.agentIdentity, 60),
      workspace: clip(wsName.get(t.worktreeId) ?? (t.worktreePath ? path.basename(t.worktreePath) : null), 60),
      wsId: t.worktreeId ?? t.worktreePath ?? null,
      agentType: t.agentIdentity, state: 'done', outcome: null, tool: null, toolInput: null, prompt: null, said: null, since: null
    })
  }
  const messages = []
  for (const m of inbox?.messages ?? []) {
    const at = parseTime(m.created_at)
    if (m.type === 'heartbeat' || at === null || now - at > MESSAGE_WINDOW_MS) continue
    messages.push({
      id: m.id,
      type: m.type ?? 'status',
      from: m.sender_pane_key || paneOfHandle.get(m.from_handle) || null,
      fromLabel: clip(m.from_handle, 40),
      to: paneOfHandle.get(m.to_handle) || null,
      toLabel: clip(m.to_handle, 40),
      subject: clip(m.subject, 100),
      thread: m.thread_id || m.id,
      at
    })
  }
  messages.sort((a, b) => a.at - b.at)
  return { agents, messages: messages.slice(-MAX_MESSAGES), prompts }
}

/** Orca lists only subagents that are running right now. A subagent the office has already shown
 *  stays (as idle, state 'done') for as long as its parent agent is live, instead of vanishing
 *  between tasks. The previous snapshot lives in the office file itself, so this survives worker
 *  restarts. Pure, so it is testable. */
export function keepIdleSubagents(prevAgents, live) {
  const ids = new Set(live.agents.map((a) => a.id))
  const prev = (prevAgents ?? []).filter((p) => p?.parent)
  const count = (list, parent) => list.filter((a) => a.parent === parent).length
  // A new subagent takes the place (and desk) of an idle sibling instead of adding one: a parent keeps at most
  // as many subagents as it had before (or runs at once), so desks don't pile up with every Agent call.
  const room = new Map()
  for (const p of prev) if (!room.has(p.parent)) room.set(p.parent, count(prev, p.parent) - count(live.agents, p.parent))
  const kept = prev
    .filter((p) => ids.has(p.parent) && !ids.has(p.id))
    .reverse().filter((p) => room.get(p.parent) > 0 && room.set(p.parent, room.get(p.parent) - 1)).reverse() // newest idle ones stay
    .map((p) => ({ ...p, state: 'done', outcome: null, tool: null, toolInput: null }))
  return kept.length ? { ...live, agents: [...live.agents, ...kept] } : live
}

/** Agents that never use Orca's mailbox still hand work over: derive messages from state changes between two
 *  snapshots so the office shows handoffs and meetings. Subagent spawned → dispatch parent→sub; subagent finished →
 *  worker_done sub→parent; a top-level agent ends its turn while a teammate in the same project works → handoff
 *  (one thread per project, so 2 within MEET_MS make a meeting). Earlier derived messages are kept in the window.
 *  Pure, so it is testable. */
export function synthMessages(prev, live, now = Date.now()) {
  if (!prev?.agents) return live
  const was = new Map(prev.agents.map((a) => [a.id, a])), cur = new Map(live.agents.map((a) => [a.id, a]))
  const msg = (type, from, to, subject, thread) => ({ id: `syn:${type}:${from}:${to}:${now}`, type, from, fromLabel: null, to, toLabel: null, subject: clip(subject, 100), thread, at: now })
  const out = []
  for (const a of live.agents) {
    const p = was.get(a.id)
    if (a.parent && !p && cur.has(a.parent)) out.push(msg('dispatch', a.parent, a.id, a.title, a.id))
    if (a.parent && p?.state === 'working' && a.state === 'done' && cur.has(a.parent)) out.push(msg('worker_done', a.id, a.parent, a.title, a.id))
    if (!a.parent && p?.state === 'working' && a.state === 'done') {
      const mate = live.agents.find((b) => b !== a && !b.parent && b.wsId === a.wsId && b.state === 'working')
      if (mate) out.push(msg('handoff', a.id, mate.id, a.title, `ws:${a.wsId}`))
    }
  }
  const kept = (prev.messages ?? []).filter((m) => m.id?.startsWith('syn:') && now - m.at <= MESSAGE_WINDOW_MS)
  if (!out.length && !kept.length) return live
  const messages = [...live.messages, ...kept, ...out].sort((a, b) => a.at - b.at).slice(-MAX_MESSAGES)
  return { ...live, messages }
}

/** New file text with `live` replaced, or null when the file is not an office or nothing changed. */
export function mergeLive(text, live, now = Date.now(), untitled = false) {
  let doc
  try {
    doc = JSON.parse(text)
  } catch {
    return null // half-written or hand-edited: never clobber it
  }
  if (!doc || doc.agenticOffice !== 1) return null
  const { prompts, queues, todos, ...rest } = live
  live = synthMessages(doc.live, keepIdleSubagents(doc.live?.agents, rest), now)
  live.tasks = buildTasks(doc.live?.tasks, live.agents, prompts, queues, now, todos)
  const same = (k) => JSON.stringify(doc.live?.[k] ?? []) === JSON.stringify(live[k] ?? [])
  // A file without `updatedAt` gets stamped once: it tells the editor the file lives on disk (see ft_save).
  // Orca's unsaved files live on disk as untitled(-N).office: `saved: false` stops the editor's auto-save there
  // (saving an untitled file opens Orca's "Save as" dialog, which forces .md).
  if (same('agents') && same('messages') && same('tasks') && doc.live?.updatedAt && (doc.live.saved === false) === untitled) return null
  doc.live = { ...live, updatedAt: now, ...(untitled && { saved: false }) }
  return JSON.stringify(doc, null, 2) + '\n'
}

// ponytail: depth-2 scan of each workspace root; add a registry file if offices live deeper.
async function findOffices(roots, depth = 2) {
  const found = []
  async function walk(dir, d) {
    // A plugin source folder may sit inside a workspace (Orca runs an installed copy, so its own
    // path differs): never stamp live data into a plugin's templates or fixtures.
    if (await fs.access(path.join(dir, 'orca-plugin.json')).then(() => true, () => false)) return
    let entries
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      const p = path.join(dir, e.name)
      if (e.isFile() && e.name.endsWith('.office')) found.push(p)
      else if (e.isDirectory() && d > 0 && !e.name.startsWith('.') && !SKIP_DIRS.has(e.name)) await walk(p, d - 1)
    }
  }
  for (const r of roots) await walk(r, depth)
  return [...new Set(found)]
}

export default async function activate(ctx) {
  let offices = []
  let lastScan = 0
  let timer = null
  let stopped = false
  let busy = false
  let again = false

  async function tick() {
    clearTimeout(timer)
    if (busy) return void (again = true)
    busy = true
    try {
      const [ps, terms, inbox] = await Promise.all([
        orca(['worktree', 'ps']),
        orca(['terminal', 'list']),
        orca(['orchestration', 'inbox', '--limit', '60']).catch(() => null) // mailbox is optional
      ])
      if (Date.now() - lastScan > RESCAN_MS) {
        const roots = [...new Set((ps.worktrees ?? []).map((w) => w.path).filter(Boolean))]
        offices = await findOffices(roots)
        lastScan = Date.now()
      }
      const live = buildLive(ps, terms, inbox)
      live.todos = {}
      live.queues = await readQueues(live.agents, live.prompts, Date.now(), live.todos).catch(() => ({}))
      // Writes land only on SLOT_MS boundaries of the wall clock; the editor commits its own edits mid-slot
      // (ft_flush), so Orca never sees a disk write while the user's edit is unsaved ("changed on disk" loop).
      await new Promise((r) => setTimeout(r, SLOT_MS - (Date.now() % SLOT_MS)))
      for (const file of offices) {
        const untitled = /^untitled(-\d+)?\.office$/.test(path.basename(file))
        const next = mergeLive(await fs.readFile(file, 'utf8').catch(() => ''), live, Date.now(), untitled)
        if (next === null) continue
        const tmp = `${file}.${process.pid}.tmp`
        await fs.writeFile(tmp, next)
        await fs.rename(tmp, file)
      }
    } catch (e) {
      ctx.log(`agentic-office: ${e.message}`)
    }
    busy = false
    if (stopped) return
    if (again) { again = false; return void tick() }
    timer = setTimeout(tick, POLL_MS - SLOT_MS / 2) // polls mid-slot, writes at the next boundary
  }

  // Orca starts this worker only on a command or a subscribed event, and reaps it after
  // 5 idle minutes; agent status events keep it alive while agents work.
  ctx.events.on('agent.status.changed', () => void tick())
  ctx.commands.register('refresh', async () => {
    lastScan = 0
    await tick()
  })
  ctx.log('agentic-office worker started')
  tick()
  stop = () => {
    stopped = true
    clearTimeout(timer)
  }
}

// Orca reads `deactivate` before calling activate, so it must be a stable function.
let stop = () => {}
export function deactivate() {
  stop()
}
