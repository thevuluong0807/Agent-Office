// Agentic Office worker: polls the `orca` CLI for live agents and writes them into every
// saved .office file, because Orca gives plugin frames no channel from the worker other
// than the document itself.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

const run = promisify(execFile)
const SHIM = path.join(os.homedir(), '.config/orca/linux-orca-cli-shim/orca')
const POLL_MS = 2000
const RESCAN_MS = 15000
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', '__pycache__'])

const clip = (s, n) => (typeof s === 'string' && s ? (s.length > n ? s.slice(0, n - 1) + '…' : s) : null)

// Shim first: on Linux `/usr/bin/orca` is usually the GNOME screen reader, not Orca's CLI.
async function orca(args) {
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
  const agents = []
  for (const w of ps?.worktrees ?? []) {
    for (const a of w.agents ?? []) {
      if (a.hasLivePty === false) continue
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
  return { agents, messages: messages.slice(-MAX_MESSAGES) }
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

/** New file text with `live` replaced, or null when the file is not an office or nothing changed. */
export function mergeLive(text, live, now = Date.now(), untitled = false) {
  let doc
  try {
    doc = JSON.parse(text)
  } catch {
    return null // half-written or hand-edited: never clobber it
  }
  if (!doc || doc.agenticOffice !== 1) return null
  live = keepIdleSubagents(doc.live?.agents, live)
  const same = (k) => JSON.stringify(doc.live?.[k] ?? []) === JSON.stringify(live[k] ?? [])
  // A file without `updatedAt` gets stamped once: it tells the editor the file lives on disk (see ft_save).
  // Orca's unsaved files live on disk as untitled(-N).office: `saved: false` stops the editor's auto-save there
  // (saving an untitled file opens Orca's "Save as" dialog, which forces .md).
  if (same('agents') && same('messages') && doc.live?.updatedAt && (doc.live.saved === false) === untitled) return null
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
    timer = setTimeout(tick, POLL_MS)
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
