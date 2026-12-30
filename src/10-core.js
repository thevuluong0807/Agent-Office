// Chủ sở hữu: Feature-Agent. Document channel, commit, normalizeConfig, members(), camera,
// STATE_VI, toolIcon, bubbleFor, MSG_ICON/MSG_VI/FLY_MS/MEET_MS, TW/TH.
'use strict'
const $ = (id) => document.getElementById(id)
const canvas = $('c'), ft_mainG = canvas.getContext('2d')
let g = ft_mainG // drawing context; 30-scene swaps it to an offscreen one while baking the static layer
const TW = 64, TH = 32 // isometric tile size

let version = null, readOnly = false, office = null, lastText = null
let selected = null
const hits = [] // {id, x, y, r} in world px, refilled by draw() every frame

// ---------- document channel ----------
let ft_docMax = 0 // slowest document handling (parse + merge + panels), ms — HUD
function onDocument(doc) {
  const t0 = performance.now()
  try { ft_onDocument(doc) } finally {
    const ms = performance.now() - t0
    ft_docMax = Math.max(ft_docMax, ms)
    if (typeof ft_mark === 'function') ft_mark(`doc tới (${ms.toFixed(1)} ms)`)
  }
}
function ft_onDocument(doc) {
  if (!doc || doc.content?.kind !== 'text') return
  if (version !== null && doc.version < version) return
  version = doc.version
  readOnly = doc.readOnly === true
  if (doc.content.text === lastText) return
  ft_fromDisk = doc.content.text !== ft_lastSent
  lastText = doc.content.text
  const mine = office?.config
  try { office = JSON.parse(lastText) } catch { office = null }
  if (!office || office.agenticOffice !== 1) office = null
  const cfgChanged = office ? ft_mergeConfig(mine) : true
  // A worker tick only changes `live`: keep layout/bake/A* caches unless config or present members changed (PLAN 9.12).
  const present = members().flatMap((a) => [a.id, ...ft_subsOf(a.id).map((x) => x.id)]).join(',') // subagents have desks (PLAN 10.8)
  if (cfgChanged || present !== ft_present) { ft_present = present; ft_cfgGen++; invalidateLayout() }
  if (office) { ft_notify(); ft_markStates() }
  syncBar()
  renderLog()
  if ($('members').style.display === 'block' && ft_membersKey() !== ft_lastMembersKey) renderMembers()
  if (selected && ft_detailKey() !== ft_lastDetailKey) renderDetail()
}
let ft_present = null, ft_cfgGen = 0 // bumps whenever config/members change (detail card key)

/** Fills in-memory defaults for a config from any file version. Never written back by itself. */
function normalizeConfig(c) {
  c ??= {}
  c.members ??= []
  c.theme ??= {}
  // PLAN 10.17: built-in bubble pictures when the file has none — non-enumerable, so never serialised/committed
  if (c.bubbles === undefined && c.bubblesDefault !== false && window.DEFAULT_BUBBLES) {
    const v = {}
    for (const [k, list] of Object.entries(window.DEFAULT_BUBBLES)) v[k] = list.map((_, i) => `def:${k}:${i}`)
    Object.defineProperty(c, 'bubbles', { value: v, enumerable: false, writable: true, configurable: true })
  }
  return c
}

// ---------- sticky config ----------
// The worker rewrites `live` into the file ON DISK, keeping the disk's config. While the user's edits are
// unsaved, Orca may push that disk text back into the frame: its config is one of ours from before → keep
// ours, take the new `live`, re-apply. A config we've never had is a real outside change → accept it.
let ft_docCfg = null // canonical config of the last document we accepted
let ft_mineCfg = null // canonical config the user set (null = no edits yet)
const ft_stale = new Set() // configs we've moved past (base + older mines)
let ft_saved = true // false from the first user edit until the disk shows our config
// Images are compared by id + length (a new picture always gets a new id), so big data: URLs aren't re-serialised per tick.
const ft_canon = (c) => JSON.stringify(c, (k, v) => k === 'images' && v ? Object.keys(v).map((id) => id + ':' + v[id].length) : v)
function ft_mergeConfig(mine) {
  const incoming = normalizeConfig(office.config)
  if (mine && ft_busy()) { office.config = mine; return false } // mid-edit: keep ours, take `live`
  const key = ft_canon(incoming)
  if (ft_mineCfg !== null && ft_stale.has(key)) { // stale echo of an unsaved state
    office.config = mine ?? JSON.parse(ft_mineCfg)
    ft_dirty = true; clearTimeout(ft_timer); ft_timer = setTimeout(ft_flush, 400)
    return false
  }
  const changed = key !== ft_docCfg && !(mine && key === ft_mineCfg)
  if (ft_mineCfg !== null && key === ft_mineCfg) { ft_saved ||= ft_fromDisk; ft_docCfg = key; return changed }
  ft_mineCfg = null; ft_stale.clear(); ft_saved = true // first load or a real outside change
  ft_docCfg = key
  return changed
}
let ft_fromDisk = false // set per document: text is not the echo of our own last applyEdit

async function commit() {
  // Orca's untitled-N.office can't be saved (Save as forces .md): an edit would leave its buffer dirty forever, so
  // every worker write raises "changed on disk", live updates stop and closing asks to save in a loop. Keep it in memory.
  if (readOnly || !office || office.live?.saved === false) return
  const mine = office.config
  // A conflict means the worker rewrote `live` meanwhile: take its text, keep our config on top.
  for (let attempt = 0; attempt < 3; attempt++) {
    office.config = mine
    const text = JSON.stringify(office, null, 2) + '\n'
    try {
      ft_lastSent = text
      await ft_rateLimit()
      await window.orca.document.applyEdit({ baseVersion: version, content: { kind: 'text', text } })
      lastText = text
      ft_save()
      return
    } catch (e) {
      if (e?.code !== 'conflict') return setStatus('Không lưu được: ' + (e?.message ?? e))
      onDocument(await window.orca.document.get())
      if (!office) return
    }
  }
}

// Orca keeps the buffer and only saves on its shortcut; an unsaved buffer plus the worker's disk writes
// shows the "changed on disk" banner. Orca's frame shell forwards Ctrl/Cmd chords to the host save
// shortcut, so a synthetic chord saves right after each edit.
/** A named file on disk (worker stamped it, and it isn't Orca's untitled-N.office): only then can we save it. */
const ft_onDisk = () => !!office?.live?.updatedAt && office.live.saved !== false
// Only for files on disk: saving an untitled file opens Orca's rename dialog, which forces `.md`.
// The worker stamps `live.updatedAt` only into saved files, so it marks one; an untitled file has
// no worker writes, hence no banner to avoid.
function ft_save() {
  if (!ft_onDisk()) return
  const mac = /Mac/.test(navigator.platform)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', code: 'KeyS', ctrlKey: !mac, metaKey: mac }))
}

// ---------- safe commit: debounce 400 ms, at most one applyEdit in flight ----------
const ft_SLOT = 2000 // must match SLOT_MS in worker.mjs
let ft_dirty = false, ft_inflight = false, ft_dragging = false, ft_timer = 0
const ft_busy = () => ft_dirty || ft_inflight || ft_dragging
/** Call after any config change: relayout now, save once things settle. */
function ft_markDirty() {
  invalidateLayout(); ft_cfgGen++
  if (readOnly || !office) return
  if (ft_mineCfg === null && ft_docCfg !== null) ft_stale.add(ft_docCfg) // the config before the first edit
  ft_saved = false
  ft_dirty = true
  clearTimeout(ft_timer)
  ft_timer = setTimeout(ft_flush, 400)
}
/** Design REQ: bar collapse state → optional config.ui (only when it changed; read-only files keep it in memory). */
function ft_saveUi(ui) {
  if (readOnly || !office?.config) return
  const cur = office.config.ui ?? {}, next = { ...cur, topCollapsed: !!ui.topCollapsed, bottomCollapsed: !!ui.bottomCollapsed }
  if (next.topCollapsed === !!cur.topCollapsed && next.bottomCollapsed === !!cur.bottomCollapsed && office.config.ui) return
  office.config.ui = next
  ft_markDirty()
}
function ft_flushOnInput() {
  for (const ev of ['pointerdown', 'keydown']) window.removeEventListener(ev, ft_flushOnInput, { capture: true })
  if (ft_dirty) { clearTimeout(ft_timer); ft_flush() }
}
async function ft_flush() {
  if (ft_inflight || ft_dragging) { ft_timer = setTimeout(ft_flush, 400); return }
  // Orca honours the save chord only during a user activation. An edit without one (an echo re-apply,
  // a boot-time state write) would leave the buffer dirty and the worker's next write would raise the
  // "changed on disk" banner, so a file on disk commits on the next click or key instead.
  if (ft_onDisk() && navigator.userActivation && !navigator.userActivation.isActive) {
    ft_dirty = true
    for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, ft_flushOnInput, { capture: true, once: true })
    return
  }
  // The worker writes on ft_SLOT boundaries: commit + save mid-slot so its write never lands on our unsaved buffer.
  const ph = Date.now() % ft_SLOT
  if (ft_onDisk() && (ph < 600 || ph > 1600)) { ft_dirty = true; ft_timer = setTimeout(ft_flush, (ft_SLOT + 650 - ph) % ft_SLOT); return }
  ft_dirty = false; ft_inflight = true
  try {
    pruneImages()
    const key = ft_canon(office.config)
    if (ft_mineCfg !== null && ft_mineCfg !== key) ft_stale.add(ft_mineCfg)
    if (ft_stale.size > 32) ft_stale.delete(ft_stale.values().next().value)
    ft_stale.delete(key)
    ft_mineCfg = key
    await commit()
  } finally { ft_inflight = false; syncBar() }
}
let ft_lastSent = null
const ft_sent = [] // applyEdit timestamps, Orca allows 60 per 10 s
async function ft_rateLimit() {
  const now = Date.now()
  while (ft_sent.length && now - ft_sent[0] > 10000) ft_sent.shift()
  if (ft_sent.length >= 50) await new Promise((r) => setTimeout(r, 10000 - (now - ft_sent[0]) + 50))
  ft_sent.push(Date.now())
}
// ---------- notifications (PLAN 9.5): member turns blocked/waiting → host notification ----------
// ponytail: host API unverified; tries window.orca.host.call / window.orca.call with {title, body}, goes quiet on first error.
const ft_lastState = new Map()
let ft_notifyOn = true, ft_notifyReady = false
function ft_notify() {
  const host = window.orca?.host ?? window.orca, call = host?.call
  for (const a of members()) {
    const prev = ft_lastState.get(a.id)
    ft_lastState.set(a.id, a.state)
    if (!ft_notifyReady || prev === undefined || prev === a.state || (a.state !== 'blocked' && a.state !== 'waiting')) continue
    if (!ft_notifyOn || typeof call !== 'function') continue
    const title = `${a.title}: ${STATE_VI[a.state]}`, body = `${office.config.name ?? 'Văn phòng'} · ${a.workspace ?? ''}`
    Promise.resolve().then(() => call.call(host, 'notifications.show', { title, body }))
      .catch((e) => { ft_notifyOn = false; console.warn('notifications.show tắt:', e?.message ?? e) })
  }
  ft_notifyReady = true // states seen when the file opens never notify
}
const ft_prevStates = new Map()
/** Jank diagnosis: note when a member's state changed in this document. */
function ft_markStates() {
  let changed = 0
  for (const a of members()) { if (ft_prevStates.has(a.id) && ft_prevStates.get(a.id) !== a.state) changed++; ft_prevStates.set(a.id, a.state) }
  if (changed && typeof ft_mark === 'function') setTimeout(() => ft_mark(`đổi trạng thái ${changed} agent`), 0)
}
const ft_uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)

function members() {
  const agents = office?.live?.agents ?? []
  const ids = office?.config?.members ?? []
  if (!ids.length && window.AO_DESKTOP) return agents // desktop app: no picking needed, everyone is in until members are chosen
  return ids.map((id) => agents.find((a) => a.id === id)).filter(Boolean)
}

// ---------- camera ----------
let ox = 0, oy = 0 // world px of tile (0,0)
const view = { s: 1, tx: 0, ty: 0 } // canvas css px = world px * s + t
// 3D mode (PLAN 10): overlay coordinates are css px straight from the Three.js camera; z stays "2D px" (≈ /32 units).
let ft_3d = false
const iso = (x, y, z = 0) => ft_3d ? O3D.project(x, y, z / 32) : [ox + (x - y) * TW / 2, oy + (x + y) * TH / 2 - z]
function screenToWorld(px, py) { return ft_3d ? [px, py] : [(px - view.tx) / view.s, (py - view.ty) / view.s] }
function worldToTile(px, py) {
  if (ft_3d) return O3D.screenToTile(px, py)
  const a = (px - ox) / (TW / 2), b = (py - oy) / (TH / 2)
  return { x: (a + b) / 2, y: (b - a) / 2 }
}

// ---------- labels & icons ----------
const STATE_VI = { working: 'Đang làm', blocked: 'Cần duyệt', waiting: 'Chờ bạn', done: 'Xong' }
const MSG_ICON = { dispatch: '📋', handoff: '🤝', worker_done: '📦', merge_ready: '🔀', escalation: '🚨', decision_gate: '⚖️', question: '❓', status: '💬' }
const MSG_VI = { dispatch: 'giao việc', handoff: 'bàn giao', worker_done: 'báo xong', merge_ready: 'sẵn sàng merge', escalation: 'báo vướng', decision_gate: 'chờ quyết định', question: 'hỏi', status: 'cập nhật' }
const FLY_MS = 6000, MEET_MS = 120000

function toolIcon(tool) {
  const t = String(tool ?? '')
  if (/^(Read|Grep|Glob|LS|NotebookRead)/.test(t)) return '📖'
  if (/^(Edit|Write|MultiEdit|NotebookEdit)/.test(t)) return '⌨️'
  if (/^(Bash|BashOutput|KillShell)/.test(t)) return '⚙️'
  if (/^Web/.test(t)) return '🌐'
  if (/^(Task|Agent)/.test(t)) return '🧩'
  if (/^mcp__/.test(t)) return '🔌'
  return '💭'
}
function bubbleFor(a) {
  if (a.state === 'working') return toolIcon(a.tool)
  if (a.state === 'meeting') return '💬'
  if (a.state === 'blocked') return '✋'
  if (a.state === 'waiting') return '❓'
  if (a.outcome === 'failure') return '❌'
  if (a.outcome === 'cancellation' || a.outcome === 'interruption') return '⏹️'
  return '✅'
}
