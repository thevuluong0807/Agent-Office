// Agents outside Orca: Claude Code sessions in any terminal, read from ~/.claude/projects/<dir>/<session>.jsonl.
// Pure parse (sessionState) + cheap IO (only files touched recently, only their last 256 KB, cached by mtime/size).
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

const ROOT = path.join(os.homedir(), '.claude/projects')
const ACTIVE_MS = 30 * 60000, TAIL = 256 << 10
const clip = (s, n) => (typeof s === 'string' && s.trim() ? (s = s.trim().replace(/\s+/g, ' '), s.length > n ? s.slice(0, n - 1) + '…' : s) : null)
const textOf = (c) => typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b?.type === 'text').map((b) => b.text).join('\n') : ''

/** Last prompt / reply / tool and a state guess from a transcript tail. */
export function sessionState(text, mtime, now = Date.now()) {
  let prompt = null, said = null, tool = null, toolInput = null, cwd = null, last = null, since = null, slug = null
  for (const line of text.split('\n')) {
    if (!line.startsWith('{')) continue
    let o; try { o = JSON.parse(line) } catch { continue }
    if (o.cwd) cwd = o.cwd
    if (o.slug) slug = o.slug
    if (o.isSidechain || o.isMeta || o.isCompactSummary) continue // compaction summary is not a user request
    const at = Date.parse(o.timestamp) || null
    if (o.type === 'user') {
      const c = o.message?.content
      if (Array.isArray(c) && c.some((b) => b?.type === 'tool_result')) { last = 'result'; continue }
      const t = textOf(c)
      if (!t || t.startsWith('<')) continue // slash-command echoes, caveats, notifications
      prompt = t; last = 'prompt'; since = at; tool = null; toolInput = null
    } else if (o.type === 'assistant') {
      const m = o.message ?? {}, uses = (m.content ?? []).filter((b) => b?.type === 'tool_use')
      const t = textOf(m.content)
      if (t) said = t
      if (uses.length) { tool = uses.at(-1).name; const i = uses.at(-1).input ?? {}; toolInput = i.command ?? i.file_path ?? i.description ?? i.pattern ?? null; last = 'tool' }
      else if (m.stop_reason === 'end_turn' || m.stop_reason === 'stop_sequence') last = 'end'
      else if (t) last = 'text'
    }
  }
  const age = now - mtime
  // a tool call nobody answered for 20 s = waiting for the user's approval; nothing at all for 10 min = idle
  const state = last === 'end' || last === null || age > 10 * 60000 ? 'done' : last === 'tool' && age > 20000 ? 'blocked' : 'working'
  return { prompt, said, tool, toolInput: typeof toolInput === 'string' ? toolInput : null, cwd, slug, state, since }
}

const cache = new Map() // file → { key, value }
/** Claude sessions active in the last 30 min, as live.agents entries (+ full prompts). */
export async function claudeSessions(now = Date.now()) {
  const agents = [], prompts = {}
  for (const d of await fs.readdir(ROOT).catch(() => [])) {
    for (const f of await fs.readdir(path.join(ROOT, d)).catch(() => [])) {
      if (!f.endsWith('.jsonl')) continue
      const p = path.join(ROOT, d, f), st = await fs.stat(p).catch(() => null)
      if (!st || now - st.mtimeMs > ACTIVE_MS) continue
      const key = `${st.mtimeMs}:${st.size}`
      let s = cache.get(p)?.key === key ? cache.get(p).value : null
      if (!s) {
        const fh = await fs.open(p, 'r').catch(() => null)
        if (!fh) continue
        try {
          const n = Math.min(TAIL, st.size), buf = Buffer.alloc(n)
          await fh.read(buf, 0, n, st.size - n)
          s = sessionState(buf.toString('utf8'), st.mtimeMs, now)
        } finally { await fh.close() }
        cache.set(p, { key, value: s })
      } else if (s.state !== 'done') s = { ...s, state: now - st.mtimeMs > 10 * 60000 ? 'done' : s.state } // ages out without a new read
      if (!s.prompt) continue
      const id = `cc:${f.slice(0, -6)}`, ws = s.cwd ? path.basename(s.cwd) : d
      prompts[id] = s.prompt
      agents.push({
        id, parent: null, title: clip(s.slug?.split('-').slice(0, 3).join(' ') || `claude · ${ws}`, 60), workspace: clip(ws, 60), wsId: s.cwd ?? d,
        agentType: 'claude', state: s.state, outcome: null, tool: s.state === 'done' ? null : s.tool, toolInput: s.state === 'done' ? null : clip(s.toolInput, 100),
        prompt: clip(s.prompt, 160), said: clip(s.said, 240), since: s.since
      })
    }
  }
  if (cache.size > 500) cache.clear() // old sessions drop out; ponytail: LRU if this ever thrashes
  return { agents, prompts }
}
