// Chủ sở hữu: Feature-Agent. meetingSet, draw() (pipeline mục 4.7 của PLAN), sự kiện chuột trên canvas.

/** Members that really talked in one thread within MEET_MS: 2+ messages, or a question/escalation/gate. */
function meetingSet(now) {
  const ids = new Set(office?.config?.members ?? []), threads = new Map()
  for (const m of office?.live?.messages ?? []) {
    if (now - m.at > MEET_MS) continue
    const th = threads.get(m.thread) ?? { n: 0, who: new Set(), urgent: false }
    th.n++
    th.urgent ||= m.type === 'question' || m.type === 'escalation' || m.type === 'decision_gate'
    for (const p of [m.from, m.to]) if (p && ids.has(p)) th.who.add(p)
    threads.set(m.thread, th)
  }
  const out = new Set()
  for (const th of threads.values()) if (th.who.size >= 2 && (th.n >= 2 || th.urgent)) th.who.forEach((id) => out.add(id))
  return out
}

const ft_WALL = 70 // wall height (world px)
// Camera = fit-to-frame (ft_fit) × ft_zoom, then ft_pan (css px). In memory only.
let ft_zoom = 1
const ft_pan = { x: 0, y: 0 }, ft_fit = { s: 1, tx: 0, ty: 0, W: 0, H: 0 }
function ft_applyView() {
  const f = ft_fit
  view.s = f.s * ft_zoom
  view.tx = f.W / 2 + (f.tx - f.W / 2) * ft_zoom + ft_pan.x
  view.ty = f.H / 2 + (f.ty - f.H / 2) * ft_zoom + ft_pan.y
}
/** Zoom by k keeping the point under (cx, cy) css px fixed; default = frame centre. */
function ft_zoomBy(k, cx = ft_fit.W / 2, cy = ft_fit.H / 2) {
  if (ft_3d) { // 3D camera: screen = centre + u·S·zoom + pan → keep the point under the cursor fixed
    const z0 = ft_zoom, [cx0, cy0] = O3D.zoomCenter()
    ft_zoom = ft_clamp(ft_zoom * k, 0.25, 6)
    const r = ft_zoom / z0
    ft_pan.x = (cx - cx0) - (cx - cx0 - ft_pan.x) * r; ft_pan.y = (cy - cy0) - (cy - cy0 - ft_pan.y) * r
    return
  }
  const [wx, wy] = screenToWorld(cx, cy), f = ft_fit
  ft_zoom = ft_clamp(ft_zoom * k, 0.25, 6)
  ft_pan.x = 0; ft_pan.y = 0; ft_applyView()
  ft_pan.x = cx - (wx * view.s + view.tx); ft_pan.y = cy - (wy * view.s + view.ty)
  ft_applyView()
}
// "Vừa khung": 1st press = default close framing (desks + people, walls may be cut); pressed again = whole office.
let ft_fitAll = false
function ft_fitView() {
  if (ft_zoom === 1 && !ft_pan.x && !ft_pan.y) ft_fitAll = !ft_fitAll
  else ft_fitAll = false
  ft_zoom = 1; ft_pan.x = ft_pan.y = 0; ft_applyView()
}
// While arranging, the framing is frozen at what it was when the mode opened: placing / stashing an item must not
// make the camera jump (user report: "giật nhẹ" when dragging in and out of the inventory).
let ft_editBounds = null
function ft_frameBounds(L) {
  const b = ft_fitAll ? L.bounds : ft_workBounds(L)
  if (!ft_editing) { ft_editBounds = null; return b }
  return (ft_editBounds ??= b)
}
/** 3D default framing (PLAN 10.9): desks, chairs and people only — padded a little, clipped to the floor. */
let ft_wbVer = -1, ft_wb = null
function ft_workBounds(L) {
  if (ft_wbVer === L.ver) return ft_wb
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  const add = (x0, y0, x1, y1) => { b.minX = Math.min(b.minX, x0); b.minY = Math.min(b.minY, y0); b.maxX = Math.max(b.maxX, x1); b.maxY = Math.max(b.maxY, y1) }
  for (const it of L.items) if (it.type === 'desk' || it.type === 'meeting') add(it.wx, it.wy, it.wx + it.w, it.wy + it.d)
  for (const r of L.rooms) for (const id of r.members) for (const k of [id, ...ft_subsOf(id).map((x) => x.id)]) { const p = L.seat(k); if (p) add(p.x - 0.5, p.y - 0.5, p.x + 0.5, p.y + 0.5) }
  ft_wb = b.minX === Infinity ? ft_contentBounds(L) : { minX: b.minX - 0.6, minY: b.minY - 0.6, maxX: b.maxX + 0.6, maxY: b.maxY + 0.6 }
  ft_wbVer = L.ver
  return ft_wb
}
const ft_matches = (a) => ft_filter === 'all' || a.state === ft_filter
const ft_list = [], ft_bubbles = [] // reused every frame (no agent↔agent lines: PLAN 9.10 A)
let ft_lastT = 0, ft_drawErr = false

// Space covered by the floating top bar / bottom view bar (css px), kept fresh by a ResizeObserver.
const ft_insets = { top: 0, bottom: 0 }
function ft_measureInsets() {
  const c = canvas.getBoundingClientRect(), bar = $('bar').getBoundingClientRect(), inv = $('ft-inv'), v = $('ft-view').getBoundingClientRect()
  inv.style.top = `${Math.round(bar.bottom - c.top + 8)}px` // PLAN 10.10: inventory hangs under the top bar
  const ir = inv.getBoundingClientRect(), topEdge = ir.height ? Math.max(bar.bottom, ir.bottom) : bar.bottom
  $('ft-hint').style.bottom = `${Math.round(v.height ? c.bottom - v.top + 8 : 10)}px` // hint strip right above the bottom bar
  $('log').style.bottom = `${Math.round(v.height ? c.bottom - v.top + 8 : 10)}px` // the log sits above the bottom bar, never on it
  const hr = $('ft-hint').getBoundingClientRect(), bottomTop = Math.min(v.height ? v.top : Infinity, hr.height ? hr.top : Infinity)
  const t = Math.max(0, topEdge - c.top), bt = bottomTop < Infinity ? Math.max(0, c.bottom - bottomTop) : 0
  ft_insets.top = t ? t + 6 : 0
  ft_insets.bottom = bt ? bt + 6 : 0
}

/** Tile bounds of what's in the rooms (furniture + seats), padded, clipped to the rooms; cached per layout. */
let ft_cbVer = -1, ft_cb = null
function ft_contentBounds(L) {
  if (ft_cbVer === L.ver) return ft_cb
  const b = L.bounds, cb = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  const add = (x0, y0, x1, y1) => { cb.minX = Math.min(cb.minX, x0); cb.minY = Math.min(cb.minY, y0); cb.maxX = Math.max(cb.maxX, x1); cb.maxY = Math.max(cb.maxY, y1) }
  for (const it of L.items) add(it.wx, it.wy, it.wx + it.w, it.wy + it.d)
  for (const r of L.rooms) for (const id of r.members) for (const k of [id, ...ft_subsOf(id).map((x) => x.id)]) { const p = L.seat(k); if (p) add(p.x - 0.5, p.y - 0.5, p.x + 0.5, p.y + 0.5) }
  if (cb.minX === Infinity) Object.assign(cb, b)
  const P = 0.8
  ft_cb = { minX: Math.max(b.minX, cb.minX - P), minY: Math.max(b.minY, cb.minY - P), maxX: Math.min(b.maxX, cb.maxX + P), maxY: Math.min(b.maxY, cb.maxY + P) }
  ft_cbVer = L.ver
  return ft_cb
}

/** Project zone signs (PLAN 10.7 B): name label over each 'sign' item (Design may also draw the sign itself). */
function ft_drawSigns(L) {
  const doorSignDrawn = typeof FURNITURE === 'object' && FURNITURE.doorSign // Design draws doorSign in 3D
  for (const it of L.items) if (it.text && (it.type === 'sign' || (it.type === 'doorSign' && !(ft_3d && doorSignDrawn)))) label(it.wx + it.w / 2, it.wy + it.d / 2, it.text, it.tint ?? '#ffffff')
}

// ---------- name labels (PLAN 9.7): full label on hover / selected / blocked / waiting, else a dot ----------
let ft_hover = null
const ft_labels = [] // reused
function ft_drawLabels(list) {
  ft_labels.length = 0
  g.font = '600 12px system-ui'
  for (const a of list) {
    const p = animPos(a.id)
    if (!p) continue
    const full = a.id === ft_hover || a.id === selected || a.state === 'blocked' || a.state === 'waiting'
    if (!full) {
      if (typeof labelDot === 'function') labelDot(p.x, p.y + 0.6, colorOf(a.id))
      else { const [sx, sy] = iso(p.x, p.y + 0.6); g.fillStyle = colorOf(a.id); g.beginPath(); g.arc(sx, sy + 6, 3.5, 0, Math.PI * 2); g.fill() }
      continue
    }
    const [sx, sy] = iso(p.x, p.y + 0.6)
    ft_labels.push({ a, p, sx, sy, y: sy, w: Math.min(160, g.measureText(a.title).width + 12) })
  }
  // push overlapping labels down, simple greedy pass in screen order
  ft_labels.sort((u, v) => u.sy - v.sy)
  for (let i = 0; i < ft_labels.length; i++) {
    const u = ft_labels[i]
    for (let guard = 0; guard < 12; guard++) {
      const hit = ft_labels.slice(0, i).some((v) => Math.abs(v.sx - u.sx) < (u.w + v.w) / 2 + 4 && Math.abs(v.y - u.y) < 20)
      if (!hit) break
      u.y += 20
    }
    const k = (u.y - u.sy) / TH // shift along x+y = straight down on screen
    label(u.p.x + k, u.p.y + 0.6 + k, u.a.title, colorOf(u.a.id))
  }
}

// ---------- static layer bake (PLAN 9.3) ----------
const ft_LIVE = new Set(['clock', 'window', 'cityWindow', 'pendant']) // wall/flat types animated by Animation
const ft_isLive = (it) => it.def.live ?? ft_LIVE.has(it.type)
let ft_bakeCv = null, ft_bakeKey = '', ft_bakes = 0
function ft_bake(L, t, now, dpr) {
  ft_bakes++
  const cv = (ft_bakeCv ??= document.createElement('canvas'))
  if (cv.width !== canvas.width || cv.height !== canvas.height) { cv.width = canvas.width; cv.height = canvas.height }
  const bg = cv.getContext('2d')
  bg.setTransform(1, 0, 0, 1, 0, 0); bg.clearRect(0, 0, cv.width, cv.height)
  bg.setTransform(dpr * view.s, 0, 0, dpr * view.s, dpr * view.tx, dpr * view.ty)
  g = bg // Design's drawing helpers use the global context
  try {
    for (const room of [...L.rooms].sort((p, q) => p.x + p.y - (q.x + q.y))) {
      drawRoomShell(room, t, roomFx(room, now))
      for (const it of L.items) if (it.room === room.id && it.def.layer !== 'floor' && !ft_isLive(it)) drawFurniture(it, t, furnitureFx(it, now), it.img ? imageOf(it.img) : null)
    }
  } finally { g = ft_mainG }
}

// ---------- perf HUD (Ctrl+Shift+D) ----------
let ft_hud = false
const ft_perf = { ms: 0, fps: 0, t: 0 }
const ft_ring = new Float32Array(240) // last frame times (ms of our own work), for max / p95
let ft_ringN = 0
function ft_perfStats() {
  const n = Math.min(ft_ringN, ft_ring.length), a = Array.from(ft_ring.subarray(0, n)).sort((x, y) => x - y)
  return { avg: ft_perf.ms, max: n ? a[n - 1] : 0, p95: n ? a[Math.min(n - 1, Math.floor(n * 0.95))] : 0, fps: ft_perf.fps }
}
function ft_drawHud() {
  const dpr = window.devicePixelRatio || 1
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  const st = ft_perfStats()
  const s3 = ft_3d ? O3D.stats() : null
  const q3 = s3 ? ` · 3D q${s3.quality} ${ft_3dMs.toFixed(1)} ms (p95 ${s3.p95.toFixed(1)}) · ${s3.calls} calls ${(s3.tris / 1000).toFixed(0)}k tri ${s3.textures} tex ${s3.programs} prog ${s3.instanced} inst` : ' · 2D'
  const txt = `draw TB ${st.avg.toFixed(2)} · p95 ${st.p95.toFixed(2)} · max ${st.max.toFixed(1)} ms · ${st.fps.toFixed(0)} fps · bake ${ft_bakes} · layout v${ft_layoutVer} · ${members().length} agent · ${getLayout().items.length} đồ${q3}`
  g.font = '12px ui-monospace, monospace'; g.textAlign = 'left'; g.textBaseline = 'top'
  const y = (ft_insets.top || 0) + 8
  g.fillStyle = '#000b'; g.fillRect(8, y, g.measureText(txt).width + 20, 20)
  g.fillStyle = st.p95 > 6 || st.max > 16 ? '#ff7070' : '#9dffb0'; g.fillText(txt, 14, y + 4)
  const w = ft_jank.worst, lines = [w ? `khựng lớn nhất: ${w.ms.toFixed(0)} ms ở pha ${w.phase} lúc ${w.at.toFixed(1)} s (sau: ${w.evt}, ${w.evtAgo.toFixed(1)} s trước)` : 'khựng lớn nhất: — (sau 5 s đầu)',
    `khởi động (5 s đầu): ${ft_jank.boot.toFixed(0)} ms · doc lớn nhất ${ft_docMax.toFixed(1)} ms` + (ft_3d ? ` · ${ft_compileLine()}` : '')]
  lines.forEach((l, i) => { const yy = y + 22 * (i + 1); g.fillStyle = '#000b'; g.fillRect(8, yy, g.measureText(l).width + 20, 20); g.fillStyle = '#ffd38a'; g.fillText(l, 14, yy + 4) })
}

// ---------- jank diagnosis (HUD): slowest frame after the first 5 s, its phase and the last event before it ----------
const ft_ph = {} // layout, anim, engine (sync, rigs, light, render), overlay — ms of the current frame
const ft_t0 = performance.now()
const ft_jank = { worst: null, boot: 0 }
let ft_evt = { name: 'mở file', t: 0 }
/** Remember what just happened (doc, state change, arrange mode, …) to blame the next slow frame. */
function ft_mark(name) { ft_evt = { name, t: performance.now() } }
function ft_noteFrame(ms, gap) {
  const since = performance.now() - ft_t0, worst = Math.max(ms, gap)
  if (since < 5000) { ft_jank.boot = Math.max(ft_jank.boot, worst); return }
  if (ft_jank.worst && worst <= ft_jank.worst.ms) return
  const e = ft_3d ? O3D.phases() : {}
  const parts = { 'layout': ft_ph.layout, 'animStep': ft_ph.anim, 'đồng bộ cảnh': e.sync, 'dựng/tư thế nhân vật': e.rigs, 'ánh sáng+fx': e.light,
    [e.shadow ? 'render 3D (+shadow)' : 'render 3D']: e.render, 'overlay 2D': ft_ph.overlay }
  let phase = Object.entries(parts).filter(([, v]) => v != null).sort((p, q) => q[1] - p[1])[0]?.[0] ?? '?'
  if (gap > ms + 30) phase = `ngoài khung (${(gap - ms).toFixed(0)} ms giữa 2 frame)` // main thread busy elsewhere: doc, DOM, GC
  const ev3 = ft_3d ? O3D.lastEvent() : ''
  ft_jank.worst = { ms: worst, phase, at: since / 1000, evt: ev3 && ft_evt.name === 'mở file' ? ev3 : `${ft_evt.name}${ev3 ? ' / ' + ev3 : ''}`, evtAgo: (performance.now() - ft_evt.t) / 1000 }
}

/** "compile cảnh xong · nhân vật 11 xong / 0 timeout / 0 lỗi" */
function ft_compileLine() { const c = O3D.compileStats(); return `compile cảnh ${c.scene} · nhân vật ${c.rigOk} xong / ${c.rigTimeout} timeout / ${c.rigErr} lỗi · dựng rig tối đa ${c.maxBuilds} lần/id` }

function draw(t) {
  const cap = window.AO_FPS && (document.hasFocus() ? window.AO_FPS : 8) // desktop app: frame cap saves GPU, 8 fps while another window has focus
  if (cap && ft_perf.t && t - ft_perf.t < 1000 / cap - 2) return void requestAnimationFrame(draw)
  const a = performance.now()
  try { if (typeof kb_active !== 'function' || !kb_active()) ft_draw(t) } catch (e) { // Kanban view: 3D paused
    g = ft_mainG
    if (!ft_drawErr) { ft_drawErr = true; setStatus('Lỗi: ' + (e?.message ?? e)); console.error(e) }
  }
  const ms = performance.now() - a
  ft_noteFrame(ms, ft_perf.t && t > ft_perf.t ? t - ft_perf.t : 0)
  ft_ring[ft_ringN++ % ft_ring.length] = ms
  ft_perf.ms += (ms - ft_perf.ms) * 0.05
  if (ft_perf.t && t > ft_perf.t) ft_perf.fps += (1000 / (t - ft_perf.t) - ft_perf.fps) * 0.05
  ft_perf.t = t
  if (ft_hud) ft_drawHud()
  requestAnimationFrame(draw)
}

function ft_draw(t) {
  const now = Date.now(), dt = ft_lastT ? Math.min(50, Math.max(0, t - ft_lastT)) : 0 // clamp: hidden tab / long frame never jumps
  ft_lastT = t
  // 1. canvas, hits, empty state
  const dpr = window.devicePixelRatio || 1
  const W = canvas.clientWidth, H = canvas.clientHeight
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr)
  }
  hits.length = 0
  const list = members(), empty = $('empty')
  // no hint when simply no members are chosen; only an invalid file / no worker data says something
  // cold start: until the first document arrives there is nothing to show (no 'invalid file' flash, no throwaway
  // 3D scene built with the default theme and rebuilt a moment later)
  if (lastText === null) { empty.style.display = 'none'; return }
  const msg = !office ? 'File này không phải văn phòng hợp lệ.' : !office.live ? 'Lưu file (Ctrl+S) vào thư mục workspace để worker bắt đầu cập nhật agent.' : ''
  if (empty.textContent !== msg) empty.textContent = msg
  empty.style.display = msg ? 'grid' : 'none'
  if (ft_3d) return ft_draw3d(t, now, dt, W, H, dpr, list)
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, W, H)

  // 2. layout + camera: fit the world bounds to the frame
  const L = getLayout(), cb = ft_contentBounds(L)
  const minPX = (cb.minX - cb.maxY) * TW / 2, maxPX = (cb.maxX - cb.minY) * TW / 2
  const minPY = (cb.minX + cb.minY) * TH / 2 - ft_WALL - 30, maxPY = (cb.maxX + cb.maxY) * TH / 2 + 12
  const worldW = maxPX - minPX, worldH = maxPY - minPY
  const top = ft_insets.top, availH = Math.max(40, H - top - ft_insets.bottom) // floating bars cover canvas edges
  ft_fit.s = Math.min(W * 0.96 / worldW, availH * 0.96 / worldH, 2.2) // ≤ 4% margin (PLAN 9.8)
  ft_fit.tx = (W - worldW * ft_fit.s) / 2; ft_fit.ty = top + (availH - worldH * ft_fit.s) / 2; ft_fit.W = W; ft_fit.H = H
  ft_applyView()
  const shake = typeof animCamera === 'function' ? animCamera() : null // screen shake, drawing only
  g.setTransform(dpr * view.s, 0, 0, dpr * view.s, dpr * (view.tx + (shake?.dx ?? 0)), dpr * (view.ty + (shake?.dy ?? 0)))
  ox = -minPX; oy = -minPY

  // 3. meetings + animation state
  const meeting = meetingSet(now)
  animStep(now, dt, L, meeting)

  // 4. static layer (room shells + still wall/flat furniture) baked offscreen, redrawn only when its key changes;
  //    animated wall items (clock, windows, pendant) are drawn live on top of it.
  let doors = 0
  for (const r of L.rooms) doors = doors * 9 + Math.round((roomFx(r, now)?.doorOpen ?? 0) * 8)
  const key = `${L.ver}|${view.s}|${view.tx}|${view.ty}|${canvas.width}x${canvas.height}|${doors}|${ft_imgLoads}`
  if (key !== ft_bakeKey) { ft_bake(L, t, now, dpr); ft_bakeKey = key }
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.drawImage(ft_bakeCv, dpr * (shake?.dx ?? 0), dpr * (shake?.dy ?? 0))
  g.setTransform(dpr * view.s, 0, 0, dpr * view.s, dpr * (view.tx + (shake?.dx ?? 0)), dpr * (view.ty + (shake?.dy ?? 0)))
  for (const it of L.items) if (it.def.layer !== 'floor' && ft_isLive(it)) drawFurniture(it, t, furnitureFx(it, now), it.img ? imageOf(it.img) : null)

  // 5. floor furniture + people, back to front
  ft_list.length = 0
  for (const it of L.items) if (it.def.layer === 'floor') ft_list.push({ d: it.wx + it.w / 2 + it.wy + it.d / 2, it })
  const agents = office?.live?.agents ?? []
  for (const a of list) {
    const p = animPos(a.id)
    if (!p) continue
    ft_list.push({ d: p.x + p.y, a, p })
    ft_subsOf(a.id).forEach((s) => {
      const q = animPos(s.id)
      if (q) ft_list.push({ d: q.x + q.y, a: s, p: q, small: true })
    })
  }
  ft_list.sort((p, q) => p.d - q.d)
  ft_bubbles.length = 0
  for (const e of ft_list) {
    if (e.it) { drawFurniture(e.it, t, furnitureFx(e.it, now), e.it.img ? imageOf(e.it.img) : null); continue }
    const a = e.a, c = office.config, traits = mascotTraits(a, c.mascot?.[a.id])
    const dim = !ft_matches(e.small ? agents.find((x) => x.id === a.parent) ?? a : a)
    const m = drawMascot(e.p.x, e.p.y, a, animPose(a.id), t, { small: !!e.small, avatar: imageOf(c.avatars?.[a.id]), traits, dim, skin: c.skins ? imageOf(c.skins[a.id] ?? c.skins[traits?.species ?? ft_speciesOf(a)]) : null })
    hits.push({ id: a.id, x: m.sx, y: (m.sy + m.hy) / 2, r: m.r })
    const shown = meeting.has(a.id) && a.state !== 'working' ? 'meeting' : a.state
    ft_bubbles.push({ id: a.id, x: m.hx, y: m.hy, text: bubbleFor(shown === a.state ? a : { ...a, state: shown }), kind: shown === 'blocked' ? 'alert' : 'normal' })
  }

  // 6b. front glass rail over people/floor furniture (Design, optional)
  if (typeof drawFrontRail === 'function') for (const r of L.rooms) drawFrontRail(r)

  // 7. lighting (under bubbles/labels so they stay readable)
  drawLighting(L, now)

  // 8. bubbles + labels; room names when there are several rooms
  for (const u of ft_bubbles) { const im = typeof bubbleImg === 'function' ? imageOf(bubbleImg(u.id)) : null; if (im) drawBubble(u.x, u.y, u.text, u.kind, im, u.id); else drawBubble(u.x, u.y, u.text, u.kind) }
  ft_drawSigns(L)
  ft_drawLabels(list)
  if (L.rooms.length > 1) for (const r of L.rooms) label(r.x + r.w - 0.3, r.y + r.d - 0.3, r.name || 'Phòng', r.wall)

  // 9. mail, particles, confetti — always on top
  drawFlights(now, L)

  // 10. selection, edit overlay
  if (selected) {
    const h = hits.find((h) => h.id === selected)
    if (h) { g.strokeStyle = '#ffd400'; g.lineWidth = 2; g.beginPath(); g.arc(h.x, h.y, h.r + 4, 0, Math.PI * 2); g.stroke() }
  }
  if (ft_editing) drawEditOverlay(L)
}

// ---------- 3D path (PLAN 10): Three.js draws the office, this 2D canvas is the transparent overlay ----------
const ft_people = [] // reused
let ft_ovSig = '', ft_ovUntil = 0
const ft_lastImg = new Map()
let ft_3dMs = 0
let ft_bgNow = ''
function ft_draw3d(t, now, dt, W, H, dpr, list) {
  const P = ft_ph, t0 = performance.now()
  const bg = ft_outsideColor(), cv3 = $('c3d') // canvas background = outside colour (the WebGL clear is transparent)
  if (cv3 && bg !== ft_bgNow) { ft_bgNow = bg; cv3.style.background = `radial-gradient(ellipse at 55% 45%, ${bg} 0%, ${bg} 55%, color-mix(in srgb, ${bg} 70%, #000) 100%)` }
  const L = getLayout(), c = office?.config ?? {}, agents = office?.live?.agents ?? []
  P.layout = performance.now() - t0
  view.s = 1; view.tx = view.ty = 0 // overlay works in css px
  ft_fit.W = W; ft_fit.H = H
  const tA = performance.now()
  const meeting = meetingSet(now)
  animStep(now, dt, L, meeting)
  P.anim = performance.now() - tA
  ft_people.length = 0
  const add = (a, small, boss) => {
    const traits = mascotTraits(a, c.mascot?.[a.id]), sp = traits?.species ?? ft_speciesOf(a)
    const skin = c.skins?.[a.id] ?? c.skins?.[sp] ?? null
    ft_people.push({ id: a.id, agent: a, traits, small, skin: skin ? imageOf(skin) : null, dim: !ft_matches(boss ?? a),
      key: `${sp}|${traits?.personality ?? ''}|${JSON.stringify(c.mascot?.[a.id] ?? null)}|${skin ?? ''}|${small}|${skin && !imageOf(skin) ? 'wait' : ''}` })
  }
  for (const a of list) { add(a, false); for (const s of ft_subsOf(a.id)) add(s, true, a) }
  const shake = typeof animCamera === 'function' ? animCamera() : null
  const tE = performance.now()
  ft_3dMs = O3D.frame({ L, theme: c.theme, W, H, dpr, insets: ft_insets, zoom: ft_zoom, now, dt, people: ft_people,
    pan: { x: ft_pan.x + (shake?.dx ?? 0), y: ft_pan.y + (shake?.dy ?? 0) }, busy: !!(ft_dragging || ft_invDrag), bounds: ft_frameBounds(L), fitTop: ft_fitAll ? 2.7 : 1.2, fill: ft_fitAll || ft_editing ? 0.96 : 1.1 }) // close framing may crop edges (10.9); never while arranging (nothing hides under the bars)

  P.engine = performance.now() - tE
  if (!O3D.ready()) { // first shader compile still running: background + a quiet note, nothing else
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); ft_ovSig = ''
    g.font = '500 14px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,255,255,0.45)'
    g.fillText('Đang chuẩn bị…', W / 2, ft_insets.top + (H - ft_insets.top - ft_insets.bottom) / 2)
    return
  }
  const tO = performance.now()
  // overlay: hit circles + bubbles from the 3D heads, then the usual labels / mail / selection / edit overlay
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  ft_bubbles.length = 0
  for (const p of ft_people) {
    const h = O3D.headOf(p.id)
    if (!h) continue
    hits.push({ id: p.id, x: h.feet[0], y: (h.feet[1] + h.head[1]) / 2, r: Math.max(28, (h.feet[1] - h.head[1]) * 0.6) }) // ≥ 28 px: easy to pick (10.17)
    const a = p.agent, shown = meeting.has(a.id) && a.state !== 'working' ? 'meeting' : a.state
    ft_bubbles.push({ id: p.id, x: h.head[0], y: h.head[1] - 6, text: bubbleFor(shown === a.state ? a : { ...a, state: shown }), kind: shown === 'blocked' ? 'alert' : 'normal' })
  }
  // PLAN 10.10: redraw the 2D overlay only when something on it changed (bubbles move with heads; else static)
  let sig = `${W}x${H}@${dpr}|${O3D.getYaw()}|${L.ver}|${selected}|${ft_hover}|${ft_filter}|${ft_editing}|${ft_sel}|${ft_hud}|`
  for (const u of ft_bubbles) {
    const img = typeof bubbleImg === 'function' ? bubbleImg(u.id) : ''
    if (ft_lastImg.get(u.id) !== img) { ft_lastImg.set(u.id, img); ft_ovUntil = performance.now() + 260 } // let Design's 200 ms crossfade play
    sig += `${Math.round(u.x * 2)},${Math.round(u.y * 2)},${u.text},${u.kind},${img},${img && imageOf(img) ? 1 : 0};` // redraw once the picture has decoded
  }
  if (performance.now() < ft_ovUntil) sig += performance.now()
  for (const a of list) { const p = animPos(a.id); sig += p ? `${a.state}${Math.round(p.x * 50)},${Math.round(p.y * 50)};` : ';' }
  if (ft_editing) sig += JSON.stringify([ft_drag, ft_invDrag?.place, ft_mouse.x, ft_mouse.y, ft_bad, ft_selRoom, ft_roomDrag])
  if (sig === ft_ovSig && !ft_hud) { P.overlay = performance.now() - tO; return }
  ft_ovSig = sig
  g.clearRect(0, 0, W, H)
  for (const u of ft_bubbles) { const im = typeof bubbleImg === 'function' ? imageOf(bubbleImg(u.id)) : null; if (im) drawBubble(u.x, u.y, u.text, u.kind, im, u.id); else drawBubble(u.x, u.y, u.text, u.kind) }
  ft_drawSigns(L)
  ft_drawLabels(list)
  if (L.rooms.length > 1) for (const r of L.rooms) label(r.x + r.w - 0.3, r.y + r.d - 0.3, r.name || 'Phòng', r.wall)
  drawFlights(now, L)
  if (selected) {
    const h = hits.find((h) => h.id === selected)
    if (h) { g.strokeStyle = '#ffd400'; g.lineWidth = 2; g.beginPath(); g.arc(h.x, h.y, h.r + 4, 0, Math.PI * 2); g.stroke() }
  }
  if (ft_editing) drawEditOverlay(L)
  P.overlay = performance.now() - tO
}

function ft_initScene() {
  ft_measureInsets()
  new ResizeObserver(ft_measureInsets).observe($('bar'))
  new ResizeObserver(ft_measureInsets).observe($('ft-view'))
  new ResizeObserver(ft_measureInsets).observe($('ft-inv'))
  new ResizeObserver(ft_measureInsets).observe($('ft-hint'))
  ft_initInv()
  new ResizeObserver(ft_measureInsets).observe(canvas)
  const css = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
  let pan = null // { x, y, px, py, moved } while dragging the background
  let orbit = null // { x, yaw } while turning the 3D view (right drag, or Alt + left drag)
  canvas.addEventListener('contextmenu', (e) => { if (ft_3d) e.preventDefault() })
  canvas.addEventListener('mousedown', (e) => {
    if (ft_3d && (e.button === 2 || (e.button === 0 && e.altKey))) { orbit = { x: e.clientX, yaw: O3D.getYaw() }; e.preventDefault(); return }
    if (e.button !== 0) return
    const [cx, cy] = css(e)
    if (ft_editing) return ft_editDown(...screenToWorld(cx, cy))
    pan = { x: cx, y: cy, px: ft_pan.x, py: ft_pan.y, moved: false }
  })
  window.addEventListener('mousemove', (e) => {
    if (orbit) return O3D.setYaw(orbit.yaw + (e.clientX - orbit.x) * 0.008, false)
    const [cx, cy] = css(e)
    if (ft_invDrag) return ft_invMove(e, ...screenToWorld(cx, cy))
    if (ft_editing) { ft_editHoverInv(e); return ft_editMove(...screenToWorld(cx, cy)) }
    if (!pan && e.target === canvas) {
      const [x, y] = screenToWorld(cx, cy)
      ft_hover = hits.filter((h) => Math.hypot(h.x - x, h.y - y) < h.r).pop()?.id ?? null
      canvas.style.cursor = ft_hover ? 'pointer' : ''
    }
    if (!pan) return
    if (Math.hypot(cx - pan.x, cy - pan.y) > 4) { pan.moved = true; canvas.classList.add('ft-grab') }
    if (pan.moved) { ft_pan.x = pan.px + cx - pan.x; ft_pan.y = pan.py + cy - pan.y; ft_applyView() }
  })
  window.addEventListener('mouseup', (e) => {
    if (orbit) { orbit = null; return }
    if (ft_invDrag) return ft_invUp()
    if (ft_editing) return ft_editUp(e)
    if (!pan) return
    const moved = pan.moved
    pan = null; canvas.classList.remove('ft-grab')
    if (moved || e.target !== canvas) return
    const [x, y] = screenToWorld(...css(e))
    const h = hits.filter((h) => Math.hypot(h.x - x, h.y - y) < h.r).pop()
    selected = h ? h.id : null
    $('members').style.display = 'none'
    if (selected) renderDetail(); else if ($('detail').style.display === 'block') ft_showRight(null)
  })
  // PLAN 10.16: drop many status-bubble pictures anywhere on the office (the image picker card handles its own drops)
  for (const el of [canvas, $('ft-rooms')]) {
    el.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.items ?? [])].some((i) => i.kind === 'file')) e.preventDefault() })
    el.addEventListener('drop', (e) => {
      const files = [...(e.dataTransfer?.files ?? [])].filter((f) => /^image\//.test(f.type))
      if (!files.length || $('ft-img').style.display === 'block') return
      e.preventDefault(); ft_importBubbles(files)
    })
  }
  canvas.addEventListener('mouseleave', () => { ft_mouse.in = false; ft_hover = null })
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); ft_zoomBy(Math.exp(-e.deltaY * 0.0015), ...css(e)) }, { passive: false })
  document.addEventListener('keydown', ft_editKey)
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && (e.key === 'D' || e.key === 'd')) { ft_hud = !ft_hud; e.preventDefault() }
    else if (ft_3d && !e.ctrlKey && !e.altKey && !e.metaKey && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && /^[qQeE]$/.test(e.key)) { ft_turn(/[qQ]/.test(e.key) ? -1 : 1); e.preventDefault() }
  })
}
