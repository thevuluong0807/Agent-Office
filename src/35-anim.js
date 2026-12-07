// Chủ sở hữu: Animation-Agent.
// Hợp đồng cung cấp: animStep(now, dt, L, meeting), animPos(id), animPose(id), furnitureFx(item, now),
// roomFx(room, now), drawFlights(now, L), drawLighting(L, now), animCamera().
// Mọi chuyển động theo dt (ms thật, kẹp 100 ms). Hoạt cảnh chỉ phát khi THẤY đổi trạng thái / tin mới
// sau frame đầu. Mỗi hoạt cảnh có marker contact → an_contact(): xung lực đồ vật + hiệu ứng tại điểm chạm
// + sfx trong CÙNG một lần gọi. Quy ước: pose.bob < 0 là nhô lên; toạ độ reach = ô thế giới, z = px.
// Trường tuỳ chọn thêm (ngoài PLAN 7.5/7.7): pose.prevArms + pose.blend (0..1) để Design blend tay khi
// đổi biến thể; pose.talk (bool, đang nói); fx.screenMode/fx.screenColor như PLAN.

// ---------- tính cách ----------
const an_PERS = ['cheerful', 'grumpy', 'stoic', 'witty', 'cheeky', 'sad', 'lethargic', 'scheming', 'anxious', 'smug', 'chaotic', 'diligent', 'dramatic', 'sleepy', 'zen', 'nerdy', 'hyper']
// i: cường độ 0..1 (≥ .6 mới đập bàn/ném giấy), sp: tốc độ tay, cel: kiểu ăn mừng, idle: thói quen rảnh,
// expr: mặt mặc định, hot: nóng tính (đập bàn), w: trọng số biến thể
const an_PB = {
  cheerful: { i: .6, sp: 1.1, cel: 'jump', idle: 'coffee', expr: 'happy', w: { browser: 2 } },
  grumpy: { i: .8, sp: 1, cel: 'pump', idle: 'coffee', expr: 'angry', hot: 1, w: { tapPen: 2, fold: 2, tapFinger: 2 } },
  stoic: { i: .2, sp: 1, cel: 'nod', idle: 'coffee', expr: 'neutral', w: { type: 2, scroll: 2, fold: 2 } },
  witty: { i: .55, sp: 1, cel: 'sip', idle: 'phone', expr: 'smug', w: { penEar: 3, phone: 2 } },
  cheeky: { i: .65, sp: 1.1, cel: 'jump', idle: 'phone', expr: 'smug', w: { feetUp: 3, spin: 2, tapPen: 2 } },
  sad: { i: .35, sp: .8, cel: 'nod', idle: 'coffee', expr: 'sad', sad: 1, w: { chin: 3 } },
  lethargic: { i: .25, sp: .6, cel: 'nod', idle: 'sleep', expr: 'tired', sad: 1, w: { leanBack: 3, chin: 2 } },
  scheming: { i: .5, sp: .9, cel: 'sip', idle: 'phone', expr: 'scheme', w: { finger: 3, chin: 2 } },
  anxious: { i: .55, sp: 1.3, cel: 'pump', idle: 'coffee', expr: 'neutral', w: { scratch: 3, penMouth: 2 } },
  smug: { i: .5, sp: .9, cel: 'sip', idle: 'phone', expr: 'smug', w: { feetUp: 2, leanBack: 2 } },
  chaotic: { i: .95, sp: 1.6, cel: 'confetti', idle: 'stretch', expr: 'laugh', hot: 1, w: { spin: 3, feetUp: 2 } },
  diligent: { i: .45, sp: 1.3, cel: 'pump', idle: 'coffee', expr: 'focus', w: { notes: 3, flip: 2, type: 2 } },
  dramatic: { i: .9, sp: 1.1, cel: 'spin', idle: 'stretch', expr: 'neutral', hot: 1, w: { lookUp: 3, scratch: 2 } },
  sleepy: { i: .2, sp: .6, cel: 'nod', idle: 'sleep', expr: 'tired', sad: 1, w: { chin: 3, leanBack: 2 } },
  zen: { i: .15, sp: .8, cel: 'nod', idle: 'coffee', expr: 'neutral', w: { type: 2, browser: 2 } },
  nerdy: { i: .5, sp: 1.4, cel: 'pump', idle: 'phone', expr: 'focus', w: { flip: 3, notes: 3, squint: 2 } },
  hyper: { i: .9, sp: 1.8, cel: 'jump', idle: 'stretch', expr: 'happy', hot: 1, w: { spin: 3, type: 2 } },
}
// biến thể theo activity [id, trọng số]; an_WILD = cường độ tối thiểu (lầm lì/bình thản không làm)
const an_VAR = {
  read: [['flip', 3], ['scroll', 2], ['shelf', 1], ['finger', 1.5]],
  web: [['browser', 3], ['phone', 1.5], ['squint', 1]],
  write: [['type', 4], ['notes', 1.5], ['typeGlance', 1.5]],
  run: [['fold', 2.5], ['leanBack', 1.5], ['tapFinger', 1.5]],
  delegate: [['call', 2], ['waveSub', 1.5], ['pointSub', 1.5]],
  think: [['penMouth', 1.5], ['penEar', 1.5], ['chin', 1.5], ['feetUp', 1], ['spin', 1], ['lookUp', 1], ['scratch', 1], ['tapPen', 1]],
}
const an_WILD = { feetUp: .45, spin: .6, scratch: .3, squint: .3 }
const an_SUBACT = ['read', 'write', 'think', 'run']
const an_GIVE = new Set(['dispatch', 'handoff', 'worker_done', 'merge_ready'])
const an_CONF = ['#ff5d73', '#ffc145', '#3ddc97', '#4aa3ff', '#b07cff']
const an_QUIET = new Set(['typing', 'tick', 'page', 'pen', 'chair', 'knock', 'chat'])

// ---------- trạng thái ----------
const an_rec = new Map() // id -> rec (thành viên + subagent)
const an_amap = new Map() // id -> agent của frame này
const an_desk = new Map(), an_meet = new Map(), an_coffee = new Map() // theo L
/** Bàn họp gần điểm (x, y) nhất trong phòng (1 phòng họp / 3 project). */
const an_meetNear = (room, x, y) => { let b = an_meet.get(room), bd = Infinity; for (const it of an_L?.items ?? []) if (it.type === 'meeting' && it.room === room) { const d = Math.hypot(it.wx + it.w / 2 - x, it.wy + it.d / 2 - y); if (d < bd) { bd = d; b = it } } return b }
const an_items = new Map() // item id -> lò xo {b,bv,sq,sqv,tl,tlv,steam}
const an_doors = new Map() // room id -> {o, v, until}
const an_seen = new Set(), an_old = new Set() // id tin đã thấy; tin có sẵn lúc mở file
const an_dbg = { contacts: [], last: null } // để script chụp ghi log contact/sfx
const an_cam = { dx: 0, dy: 0 }
const an_clk = { h: 0, m: 0, s: 0 }
let an_level = 1, an_lampOn = 1 // 0 = ngày … 1 = đêm; đèn bật (ngày tắt, hoàng hôn một phần)
let an_clock = 0, an_frame = 0, an_ready = false, an_L = null, an_shake = 0, an_wind = 0, an_meetSet = null, an_lastSec = -1

const an_clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const an_eio = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)
const an_eout = (k) => 1 - Math.pow(1 - k, 3)
const an_ein = (k) => k * k * k
const an_back = (k) => 1 + 2.70158 * Math.pow(k - 1, 3) + 1.70158 * Math.pow(k - 1, 2)
function an_hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0 }
function an_rand(r) { // mulberry32, seed theo id → mỗi agent một nhịp riêng nhưng ổn định
  let t = (r.seed = (r.seed + 0x6d2b79f5) >>> 0)
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
function an_sp(o, k, v, target, K, C, s) { o[v] += ((target - o[k]) * K - o[v] * C) * s; o[k] += o[v] * s }
function an_persOf(a) {
  let id = null
  try { if (typeof personalityOf === 'function') id = personalityOf(a) } catch { id = null }
  if (!an_PB[id]) id = office?.config?.mascot?.[a.id]?.personality
  if (!an_PB[id]) id = an_PERS[an_hash(String(a.id)) % an_PERS.length]
  return id
}
function an_exprOf(pers) {
  try { if (typeof PERSONALITIES !== 'undefined') { const p = PERSONALITIES.find((x) => x.id === pers); if (p?.idleExpr) return p.idleExpr } } catch {}
  return an_PB[pers].expr
}

function an_newRec(id, a, x, y) {
  return {
    id, x, y, tx: x, ty: y, v: 0, step: 0, face: 1, moving: false, small: !!a.parent, boss: a.parent ?? null,
    state: a.state, outcome: a.outcome ?? null, toolKey: '', toolAt: an_clock, act: '', vi: '', vPrev: '', vT: 0, vDur: 0,
    seed: an_hash(String(id)), pers: 'cheerful', pb: an_PB.cheerful, persAt: -1e9, expr: 'neutral',
    sc: null, q: [], lock: null, holding: null, holdUntil: 0, idleT: 0, micro: null, microT: 15000,
    kp: 0, pg0: -1e9, pgT: 0, penT: 0, spinDir: 1, sq: 0, sqv: 0, lean: 0, leanv: 0, leanT: 0, lag: 0, lagv: 0, jump: 0, jv: 0,
    lastArms: 'idle', prevArms: 'idle', blendT: 1e9, screen: 'off', room: null, home: null, R: { x: 0, y: 0, z: 0, hand: 'R' }, P: { dx: 0, dy: 0 },
    seen: 0, lx: 0, ly: 1, sit: 1, leaving: false, dirS: null, dirT: 1e9, bS: 0, bV: 0, crS: 0, crV: 0, lastAct: 'sit', lastVi: '', ph1: 0, typT: 0, typRest: false,
    R2: { x: 0, y: 0, z: 0, hand: 'L' }, h1: { x: 0, y: 0, z: 0, hand: 'R', on: false, has: false, t: 1e9, fx: 0, fy: 0, fz: 0, lx: 0, ly: 0, lz: 0 }, h2: { x: 0, y: 0, z: 0, hand: 'L', on: false, has: false, t: 1e9, fx: 0, fy: 0, fz: 0, lx: 0, ly: 0, lz: 0 },
    ear: 0, earv: 0, tailPh: 0, blinkT: 1500, blink0: -1e9, parts: null, path: null, pi: 0,
    pose: { act: 'sit', step: 0, face: 1, bob: 0, arms: 'idle', armT: 0, point: null, mood: 'none', alpha: 1, expr: 'neutral', squash: 0, lean: 0, lag: 0, reach: null, holding: null, fx: null, look: null, speed: 1, page: 0, chairRot: 0, activity: '', prevArms: 'idle', blend: 1, talk: false, tail: 0, ear: 0, blink: 0, dir: 'SW', reach2: null, sit: 1, prevAct: 'sit' },
  }
}
const an_neutral = an_newRec('_', { state: 'done' }, 0, 0).pose

// ---------- hạt (pool cố định) ----------
const an_N = 200 // 10.10: pool nhỏ hơn
const an_px = new Float32Array(an_N), an_py = new Float32Array(an_N), an_pz = new Float32Array(an_N)
const an_vx = new Float32Array(an_N), an_vy = new Float32Array(an_N), an_vz = new Float32Array(an_N)
const an_life = new Float32Array(an_N), an_max = new Float32Array(an_N), an_rot = new Float32Array(an_N), an_vr = new Float32Array(an_N)
const an_size = new Float32Array(an_N), an_ph = new Float32Array(an_N), an_wv = new Float32Array(an_N)
const an_kind = new Uint8Array(an_N), an_col = new Uint8Array(an_N), an_wall = new Uint8Array(an_N)
let an_pi = 0
// kind: 1 bụi, 2 tia, 3 giấy vụn, 4 pháo giấy, 5 hơi nước, 6 cục giấy
function an_spawn(kind, x, y, z, vx, vy, vz, life, size, col) {
  const i = an_pi; an_pi = (an_pi + 1) % an_N
  an_kind[i] = kind; an_px[i] = x; an_py[i] = y; an_pz[i] = z; an_vx[i] = vx; an_vy[i] = vy; an_vz[i] = vz
  an_life[i] = an_max[i] = life; an_size[i] = size; an_col[i] = col; an_rot[i] = Math.random() * 6.28; an_vr[i] = (Math.random() - 0.5) * 12
  an_ph[i] = Math.random() * 6.28; an_wall[i] = 0
  return i
}
// vòng va chạm: plane 0 sàn/mặt bàn, 1 tường sau (dọc x), 2 tường trái (dọc y), 3 màn hình
const an_RN = 24, an_rings = Array.from({ length: an_RN }, () => ({ on: false, x: 0, y: 0, z: 0, t0: 0, dur: 0, plane: 0, r0: 0, r1: 0, col: '#fff', star: false }))
let an_ri = 0
function an_ring(x, y, z, plane, r0, r1, dur, col, star) {
  const r = an_rings[an_ri]; an_ri = (an_ri + 1) % an_RN
  r.on = true; r.x = x; r.y = y; r.z = z; r.plane = plane; r.r0 = r0; r.r1 = r1; r.dur = dur; r.col = col; r.star = star; r.t0 = an_clock
}
// thư bay (tin khác phòng / người ngoài)
const an_mail = Array.from({ length: 8 }, () => ({ on: false, ax: 0, ay: 0, bx: 0, by: 0, t0: 0, dur: 0, icon: '', to: null, door: null }))

function an_pan(x, y, z) {
  const sx = (ox + (x - y) * TW / 2) * view.s + view.tx, W = canvas.clientWidth || 1
  return an_clamp((sx / W) * 2 - 1, -1, 1) * 0.8
}
function an_log(s) { an_dbg.contacts.push(s + '@f' + an_frame); if (an_dbg.contacts.length > 12) an_dbg.contacts.shift() }
function an_sfx(name, x, y, z, gain) { if (typeof sfx === 'function') sfx(name, { pan: an_pan(x, y, z), gain }) }
function an_item(id) { let s = an_items.get(id); if (!s) an_items.set(id, s = { b: 0, bv: 0, sq: 0, sqv: 0, tl: 0, tlv: 0, steam: 0, keys: 0, door: 0, op: 0, opv: 0 }); return s }

/** Marker contact: xung lực đồ vật + hiệu ứng tại đúng điểm chạm P + âm thanh, cùng một lần gọi. */
function an_contact(kind, P, item, power, snd, gain) {
  const R = Math.random
  if (item) {
    const s = an_item(item.id)
    if (kind === 'slam') { s.bv = 160 + 240 * power; s.sqv -= 9 * power; s.tlv += (R() < 0.5 ? -1 : 1) * 2.2 * power }
    else if (kind === 'pour') { s.bv = 40; s.steam = 1 }
    else { s.tlv += 1.5 * power; s.bv = 50 * power }
  }
  if (kind === 'slam') {
    an_ring(P.x, P.y, P.z, 0, 0.1, 0.9 + 0.5 * power, 380, '#fff', true)
    an_ring(P.x, P.y, P.z, 0, 0.05, 0.5, 240, '#ffd36b', false)
    for (let k = 0; k < 12; k++) { const a = R() * 6.28, v = 0.8 + R() * 1.4; an_spawn(1, P.x, P.y, P.z, Math.cos(a) * v, Math.sin(a) * v, 20 + R() * 40, 0.5 + R() * 0.3, 3 + R() * 3, 0) }
    for (let k = 0; k < 9; k++) { const a = R() * 6.28, v = 2.5 + R() * 2; an_spawn(2, P.x, P.y, P.z + 2, Math.cos(a) * v, Math.sin(a) * v, 60 + R() * 120, 0.22, 2, 0) }
    an_shake = Math.max(an_shake, 3 + 4 * power)
  } else if (kind === 'splat') {
    const pl = P.w ?? 1
    an_ring(P.x, P.y, P.z, pl, 2, 30, 420, '#fff', true)
    for (let k = 0; k < 20; k++) {
      const off = pl === 1 ? [0, 0.05] : [0.05, 0], v = 0.4 + R() * 1.1, a = R() * 6.28
      const i = an_spawn(3, P.x + off[0], P.y + off[1], P.z + (R() - 0.5) * 10, pl === 2 ? 0.3 + R() * 0.8 : Math.cos(a) * v, pl === 1 ? 0.3 + R() * 0.8 : Math.sin(a) * v, 30 + R() * 50, 20, 3 + R() * 2, 0)
      an_ph[i] = R() * 6.28
    }
    an_shake = Math.max(an_shake, 2.5)
  } else if (kind === 'give' || kind === 'catch') {
    an_ring(P.x, P.y, P.z, 3, 2, 20, 360, '#ffe27a', true)
    for (let k = 0; k < 6; k++) { const a = R() * 6.28; an_spawn(2, P.x, P.y, P.z, Math.cos(a) * 1.5, Math.sin(a) * 1.5, 40 + R() * 60, 0.25, 2, 1) }
  } else if (kind === 'tap') an_ring(P.x, P.y, P.z, 3, 2, 16, 300, '#fff', true)
  else if (kind === 'land') {
    an_ring(P.x, P.y, 0, 0, 0.1, 0.45 * power + 0.2, 300, '#fff', false)
    for (let k = 0; k < 6; k++) { const a = R() * 6.28; an_spawn(1, P.x, P.y, 2, Math.cos(a) * 0.9, Math.sin(a) * 0.9, 10, 0.4, 3, 0) }
  } else if (kind === 'pop') {
    for (let k = 0; k < 34; k++) { const a = R() * 6.28, v = 0.6 + R() * 1.6; an_spawn(4, P.x, P.y, P.z, Math.cos(a) * v, Math.sin(a) * v, 110 + R() * 160, 2.6, 3, (R() * 5) | 0) }
    an_ring(P.x, P.y, P.z, 3, 4, 26, 300, '#ffc145', true)
  } else if (kind === 'pour') {
    for (let k = 0; k < 6; k++) an_spawn(5, P.x + (R() - 0.5) * 0.2, P.y, P.z + 8, 0, 0, 18 + R() * 10, 1.4, 4, 0)
  } else if (kind === 'door') {
    an_ring(P.x, P.y, 30, 2, 6, 34, 400, '#fff', false)
  } else if (kind === 'shelf') {
    for (let k = 0; k < 5; k++) an_spawn(1, P.x, P.y, P.z, (R() - 0.5), (R() - 0.5), 10, 0.6, 3, 0)
  }
  if (snd) an_sfx(snd, P.x, P.y, P.z, gain ?? 1)
  an_dbg.last = { kind, x: P.x, y: P.y, z: P.z, frame: an_frame }
  an_log(kind)
}

function an_door(roomId, quiet) {
  const room = an_L?.rooms.find((r) => r.id === roomId) ?? an_L?.rooms[0]
  if (!room) return
  let d = an_doors.get(room.id)
  if (!d) an_doors.set(room.id, d = { o: 0, v: 0, until: 0 })
  const wasShut = d.until < an_clock
  d.until = an_clock + 1600
  if (wasShut && !quiet) an_contact('door', room.door, null, 0.5, 'door', 0.7)
}

// ---------- tay / reach ----------
function an_reach(r, A, B, k, z0, z1) { // nội suy reach từ A→B (z riêng), chọn tay theo phía màn hình
  const R = r.R
  R.x = A.x + (B.x - A.x) * k; R.y = A.y + (B.y - A.y) * k; R.z = z0 + (z1 - z0) * k
  R.hand = (R.x - R.y) >= (r.x - r.y) ? 'R' : 'L'
  r.pose.reach = R; r.pose.reach2 = null
}
function an_faceTo(r, x, y) { an_look(r, x - r.x, y - r.y) }
/** Hướng nhìn theo vector ô (vx, vy) → r.face (±1) + vector cho pose.dir. Vector rỗng → giữ hướng cũ. */
function an_look(r, vx, vy) {
  if (Math.abs(vx) + Math.abs(vy) < 1e-4) return
  r.lx = vx; r.ly = vy
  if (Math.abs(vx - vy) > 0.02) r.face = vx - vy > 0 ? 1 : -1
  r.pose.face = r.face
}
const an_DIRS = ['SE', 'SW', 'NW', 'NE']
// hướng mắt robot theo pose.look: [x phải+, y lên+]
const an_EYE = { screen: [0, -0.15], keys: [0, -0.7], book: [0, -0.55], phone: [0.15, -0.65], down: [0, -0.8], up: [0, 0.75], side: [0.8, 0], none: [0, 0] } // xoay +90° mỗi nấc trên mặt sàn
const an_SITS = new Set(['sit', 'lean', 'feetUp', 'spin'])
/** Làm mượt 1 bàn tay: khi nguồn đổi (bật/tắt reach, đổi tay/tư thế, nhảy xa) nội suy 260 ms từ vị trí cũ;
 *  còn lại bám đúng đích (để contact trong hoạt cảnh chạm chính xác). Tắt reach → tay về cạnh thân rồi mới null. */
function an_smoothHand(r, H, T, ms, side) {
  const jump = T && H.has && Math.hypot(T.x - H.lx, T.y - H.ly) + Math.abs(T.z - H.lz) / 80 > 0.6
  if (!!T !== H.has || jump || H.from) {
    if (H.on) { H.fx = H.x; H.fy = H.y; H.fz = H.z } else { const n = Math.hypot(r.lx, r.ly) || 1; H.fx = r.x - r.ly / n * 0.15 * side; H.fy = r.y + r.lx / n * 0.15 * side; H.fz = 26 }
    if (!!T !== H.has || jump) H.t = 0
    H.has = !!T; H.from = false
  }
  H.t += ms
  const k = an_eio(an_clamp(H.t / 260, 0, 1))
  let tx, ty, tz
  if (T) { H.lx = tx = T.x; H.ly = ty = T.y; H.lz = tz = T.z; H.hand = T.hand }
  else if (H.on && k < 1) { const n = Math.hypot(r.lx, r.ly) || 1; tx = r.x - r.ly / n * 0.15 * side; ty = r.y + r.lx / n * 0.15 * side; tz = 26 }
  else { H.on = false; return null }
  H.x = H.fx + (tx - H.fx) * k; H.y = H.fy + (ty - H.fy) * k; H.z = H.fz + (tz - H.fz) * k; H.on = true
  return H
}
/** Trục ô → hướng màn hình isometric: +x = SE, +y = SW, −x = NW, −y = NE. */
function an_dirOf(vx, vy) { return Math.abs(vx) >= Math.abs(vy) ? (vx >= 0 ? 'SE' : 'NW') : (vy >= 0 ? 'SW' : 'NE') }
const an_chest = { x: 0, y: 0 }

// ---------- né đồ đạc: A* trên lưới 0,5 ô, dựng lại + xoá cache khi layout đổi (L mới) ----------
let an_grid = null
const an_doorList = [] // cửa: {it, cx, cy, nx, ny (pháp tuyến vách), half}
const an_pcache = new Map()
const an_NOBLOCK = new Set(['rug', 'pendant', 'downlight', 'trackLight', 'hangingSign', 'doorSign', 'neonStrip', 'cityWindow', 'window', 'clock', 'art', 'logo', 'pinboard'])
const an_PAD = 0.2 // nới footprint để không cọ mép bàn; đủ để vách kính mỏng chặn 1 hàng ô
function an_buildGrid(L) {
  const B = L.bounds, x0 = B.minX, y0 = B.minY, nx = Math.max(1, Math.ceil((B.maxX - x0) / 0.5)), ny = Math.max(1, Math.ceil((B.maxY - y0) / 0.5))
  const b = new Uint8Array(nx * ny).fill(1)
  const mark = (ax, ay, bx, by, v) => {
    for (let j = Math.max(0, Math.floor((ay - y0) / 0.5)); j < Math.min(ny, Math.ceil((by - y0) / 0.5)); j++)
      for (let i = Math.max(0, Math.floor((ax - x0) / 0.5)); i < Math.min(nx, Math.ceil((bx - x0) / 0.5)); i++) {
        const cx = x0 + (i + 0.5) * 0.5, cy = y0 + (j + 0.5) * 0.5
        if (cx > ax && cx < bx && cy > ay && cy < by) b[j * nx + i] = v
      }
  }
  const doors = new Set((office?.config?.furniture ?? []).filter((f) => f.door).map((f) => f.id)) // cờ cửa kính nếu L chưa mang theo
  for (const r of L.rooms) mark(r.x + 0.2, r.y + 0.2, r.x + r.w - 0.2, r.y + r.d - 0.2, 0)
  // 10.13/10.17: tường chung giữa các phòng (room.walls[side] kind 'shared', Feature) chặn dải ±0,3 ô, trừ ô thông (room.openings);
  // tường ngoài = mép phòng (ngoài phòng đã chặn). Không có walls → các phòng sát nhau thông nhau như trước.
  const ops = []
  for (const r of L.rooms) for (const o of r.openings ?? []) ops.push(o.side === 'back' || o.side === 'front' ? { ax: 'y', fixed: o.side === 'back' ? r.y : r.y + r.d, from: o.from, to: o.to } : { ax: 'x', fixed: o.side === 'left' ? r.x : r.x + r.w, from: o.from, to: o.to })
  const open = (ax, fixed, t) => ops.some((o) => o.ax === ax && Math.abs(o.fixed - fixed) < 0.05 && t > o.from - 0.05 && t < o.to + 0.05)
  let walls = false
  for (const r of L.rooms) for (const [side, segs] of Object.entries(r.walls ?? {})) for (const sg of segs) {
    if (sg.kind !== 'shared') continue
    walls = true
    const ax = side === 'back' || side === 'front' ? 'y' : 'x', fixed = ax === 'y' ? (side === 'back' ? r.y : r.y + r.d) : (side === 'left' ? r.x : r.x + r.w)
    for (let t = sg.from + 0.1; t < sg.to; t += 0.2) if (!open(ax, fixed, t)) ax === 'y' ? mark(t - 0.26, fixed - 0.3, t + 0.26, fixed + 0.3, 1) : mark(fixed - 0.3, t - 0.26, fixed + 0.3, t + 0.26, 1)
  }
  if (!walls) for (const a of L.rooms) for (const b of L.rooms) if (a !== b) { // phòng sát nhau, chưa có walls: nối dải dọc mép chung (bù inset 0,2)
    if (Math.abs(a.x + a.w - b.x) < 0.05) mark(b.x - 0.3, Math.max(a.y, b.y) + 0.2, b.x + 0.3, Math.min(a.y + a.d, b.y + b.d) - 0.2, 0)
    if (Math.abs(a.y + a.d - b.y) < 0.05) mark(Math.max(a.x, b.x) + 0.2, b.y - 0.3, Math.min(a.x + a.w, b.x + b.w) - 0.2, b.y + 0.3, 0)
  }
  // 10.17: L.blockers (Feature) — dải 0,15 mọi tường, lan can, vách kính, wallSeg người dùng dựng; đã trừ cửa/ô thông → chặn ô có tâm sát dải (nới 0,05).
  // Không nới rộng hơn: nới 0,2 bít hành lang hẹp ~1 ô giữa hai khu kính → cả khu cô lập, A* thất bại, đi thẳng xuyên kính.
  // Bước đi giữa hai ô cắt qua dải thì bị chặn bằng mặt nạ cạnh (an_grid.e) bên dưới.
  for (const k of L.blockers ?? []) mark(k.x - 0.05, k.y - 0.05, k.x + k.w + 0.05, k.y + k.d + 0.05, 1)
  // ô thông luôn mở (kể cả khi bị inset phòng che)
  for (const o of ops) o.ax === 'y' ? mark(o.from, o.fixed - 0.3, o.to, o.fixed + 0.3, 0) : mark(o.fixed - 0.3, o.from, o.fixed + 0.3, o.to, 0)
  // khe cửa kính luôn mở: vách hai bên nới 0,2 làm khe 1 ô còn ~0,6, lưới 0,5 có thể không còn ô trống nào → cả khu bị bít, A* thất bại
  for (const it of L.items) if (it.door || it.def?.door || doors.has(it.id)) {
    const cx = it.wx + it.w / 2, cy = it.wy + it.d / 2
    it.w >= it.d ? mark(it.wx, cy - 0.6, it.wx + it.w, cy + 0.6, 0) : mark(cx - 0.6, it.wy, cx + 0.6, it.wy + it.d, 0)
  }
  const bw = b.slice() // chỉ tường/vách: lưới dự phòng khi đồ đạc bít kín đường (lách qua đồ còn hơn xuyên kính)
  an_walls = L.blockers ?? []
  for (const it of L.items) {
    // 10.11: MỌI item chặn theo footprint thật, trừ đồ đi qua được (def.walk), thảm/đồ phẳng, đồ treo tường/trần, cửa (door)
    const ly = it.def?.layer
    if (it.def?.walk === true || ly === 'flat' || ly === 'wall' || an_NOBLOCK.has(it.type) || it.door || it.def?.door || doors.has(it.id)) continue
    mark(it.wx - an_PAD, it.wy - an_PAD, it.wx + it.w + an_PAD, it.wy + it.d + an_PAD, 1)
  }
  // mặt nạ cạnh: e[c*9 + (dy+1)*3 + dx+1] = 1 khi bước từ tâm ô c sang ô kề cắt một dải tường/vách (đo chính xác, không qua lưới)
  const near = Array.from({ length: nx * ny }, () => [])
  for (const w of an_walls) {
    for (let j = Math.max(0, Math.floor((w.y - 0.85 - y0) / 0.5)); j <= Math.min(ny - 1, Math.floor((w.y + w.d + 0.85 - y0) / 0.5)); j++)
      for (let i = Math.max(0, Math.floor((w.x - 0.85 - x0) / 0.5)); i <= Math.min(nx - 1, Math.floor((w.x + w.w + 0.85 - x0) / 0.5)); i++) near[j * nx + i].push(w)
  }
  const e = new Uint8Array(nx * ny * 9)
  for (let c = 0; c < nx * ny; c++) {
    if (!near[c].length) continue
    const ci = c % nx, cj = (c / nx) | 0, ax = x0 + (ci + 0.5) * 0.5, ay = y0 + (cj + 0.5) * 0.5
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && near[c].some((w) => an_segRect(ax, ay, ax + dx * 0.5, ay + dy * 0.5, w))) e[c * 9 + (dy + 1) * 3 + dx + 1] = 1
    }
  }
  an_grid = { x0, y0, nx, ny, b, bw, e }; an_pcache.clear()
  an_doorList.length = 0
  for (const it of L.items) if (it.door) { const alongX = it.w >= it.d; an_doorList.push({ it, cx: it.wx + it.w / 2, cy: it.wy + it.d / 2, nx: alongX ? 0 : 1, ny: alongX ? 1 : 0, half: (alongX ? it.w : it.d) / 2 }) }
  for (const rm of L.rooms) if (rm.door) an_doorList.push({ room: rm.id, cx: rm.door.x - 0.5, cy: rm.door.y, nx: 1, ny: 0, half: 0.6 }) // cửa phòng (tường trái)
}
function an_cell(x, y) {
  const G = an_grid, i = Math.floor((x - G.x0) / 0.5), j = Math.floor((y - G.y0) / 0.5)
  return i < 0 || j < 0 || i >= G.nx || j >= G.ny ? -1 : j * G.nx + i
}
let an_walls = [] // L.blockers: dải tường/vách kính thật (chưa nới)
/** Đoạn (ax,ay)→(bx,by) có chạm dải w (nới m, mặc định 0,05 = nửa thân robot mỏng) không — Liang–Barsky. */
function an_segRect(ax, ay, bx, by, w, m = 0.05) {
  const dx = bx - ax, dy = by - ay
  let t0 = 0, t1 = 1
  for (const [p, q] of [[-dx, ax - (w.x - m)], [dx, w.x + w.w + m - ax], [-dy, ay - (w.y - m)], [dy, w.y + w.d + m - ay]]) {
    if (p === 0) { if (q < 0) return false; continue }
    const r = q / p
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r } else { if (r < t0) return false; if (r < t1) t1 = r }
  }
  return true
}
/** Đoạn thẳng có cắt tường/vách kính không (đo trên dải thật, không qua lưới). */
// Bỏ qua dải đang chứa điểm xuất phát (vd. cửa phòng nằm đè vách kính): đứng sẵn trong vách thì phải được bước ra.
function an_crossesWall(x0, y0, x1, y1) { return an_walls.some((w) => !an_segRect(x0, y0, x0, y0, w) && an_segRect(x0, y0, x1, y1, w)) }
function an_blocked(x, y) { const c = an_cell(x, y); return c < 0 || an_grid.b[c] === 1 }
function an_los(x0, y0, x1, y1) { // nhìn thẳng được không (bỏ qua ô đầu/cuối: người có thể đang đứng sát đồ)
  if (an_crossesWall(x0, y0, x1, y1)) return false
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 0.2), c0 = an_cell(x0, y0), c1 = an_cell(x1, y1)
  for (let k = 1; k < n; k++) { const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n, c = an_cell(x, y); if (c !== c0 && c !== c1 && an_blocked(x, y)) return false }
  return true
}
// ponytail: open-list quét tuyến tính, đủ cho phòng ≤ ~40×40 ô lưới; đổi sang heap nếu văn phòng rất lớn
function an_astar(s, t, b = an_grid.b) {
  const { nx, ny, e } = an_grid, N = nx * ny
  const gs = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N), open = [s]
  const tx = t % nx, ty = (t / nx) | 0
  const h = (c) => { const dx = Math.abs((c % nx) - tx), dy = Math.abs(((c / nx) | 0) - ty); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy) }
  gs[s] = 0
  for (let guard = 0; open.length && guard < 8 * N + 100; guard++) {
    let bi = 0, bf = 1e9
    for (let k = 0; k < open.length; k++) { const f = gs[open[k]] + h(open[k]); if (f < bf) { bf = f; bi = k } }
    const c = open[bi]; open[bi] = open[open.length - 1]; open.pop()
    if (c === t) { const out = []; for (let k = t; k !== -1; k = from[k]) out.push(k); return out.reverse() }
    if (closed[c]) continue
    closed[c] = 1
    const cx = c % nx, cy = (c / nx) | 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue
      const x = cx + dx, y = cy + dy
      if (x < 0 || y < 0 || x >= nx || y >= ny) continue
      const n = y * nx + x
      if ((b[n] && n !== t) || closed[n]) continue
      if (dx && dy && (b[cy * nx + x] || b[y * nx + cx])) continue // không cắt góc đồ đạc
      if (e[c * 9 + (dy + 1) * 3 + dx + 1]) continue // bước này cắt tường/vách kính
      const ng = gs[c] + (dx && dy ? 1.414 : 1)
      if (ng < gs[n]) { gs[n] = ng; from[n] = c; open.push(n) }
    }
  }
  return null
}
/** Đường đi [{x,y,rest}] tới (x1,y1); rest = quãng còn lại sau điểm đó. Không tìm được → đi thẳng. */
/** Ô trống gần nhất (BFS theo vòng) — cho người đang kẹt trong ô bị chặn sau khi layout đổi. */
function an_nearFree(x, y, tx = x, ty = y) { // vòng gần nhất có ô trống; trong vòng đó chọn điểm gần (tx,ty) nhất
  for (let rad = 0.5; rad <= 3; rad += 0.5) {
    let best = null, bd = Infinity
    for (let a = 0; a < 16; a++) {
      const px = x + Math.cos(a * Math.PI / 8) * rad, py = y + Math.sin(a * Math.PI / 8) * rad
      if (an_blocked(px, py) || an_crossesWall(x, y, px, py)) continue // không chọn ô bên kia vách kính
      const d = Math.hypot(px - tx, py - ty)
      if (d < bd) { bd = d; best = { x: px, y: py } }
    }
    if (best) return best
  }
  return null
}
function an_path(x0, y0, x1, y1) {
  let pts = null, pre = null
  if (an_grid && an_blocked(x0, y0)) { // đang kẹt: bước ra ô trống gần nhất trước
    const f = an_nearFree(x0, y0)
    if (f && Math.hypot(f.x - x1, f.y - y1) > 0.3) { pre = f; x0 = f.x; y0 = f.y }
  }
  // đích nằm trong đồ (sofa, phone booth, ghế sát bàn): đi tới ô trống ngay trước nó rồi bước vào ở đoạn cuối
  let gx = x1, gy = y1, inside = false
  if (an_grid && an_blocked(x1, y1)) { const f = an_nearFree(x1, y1, x0, y0); if (f) { gx = f.x; gy = f.y; inside = true } }
  if (an_grid && !an_los(x0, y0, gx, gy)) {
    const s = an_cell(x0, y0), t = an_cell(gx, gy), key = s + '>' + t
    if (s >= 0 && t >= 0) {
      if (!an_pcache.has(key)) {
        if (an_pcache.size > 300) an_pcache.clear()
        const G = an_grid, cells = an_astar(s, t) ?? an_astar(s, t, G.bw)
        an_pcache.set(key, cells && cells.map((c) => ({ x: G.x0 + ((c % G.nx) + 0.5) * 0.5, y: G.y0 + (((c / G.nx) | 0) + 0.5) * 0.5 })))
      }
      const raw = an_pcache.get(key)
      if (raw) { // kéo dây: giữ điểm xa nhất còn nhìn thẳng được
        const way = raw.slice(); way[way.length - 1] = { x: gx, y: gy }
        pts = []
        let cx = x0, cy = y0, i = 1
        while (i < way.length) {
          let j = way.length - 1
          while (j > i && !an_los(cx, cy, way[j].x, way[j].y)) j--
          pts.push({ x: way[j].x, y: way[j].y, rest: 0 }); cx = way[j].x; cy = way[j].y; i = j + 1
        }
      }
    }
  }
  if (!pts || !pts.length) pts = inside ? [{ x: gx, y: gy, rest: 0 }] : [{ x: x1, y: y1, rest: 0 }]
  if (inside && Math.hypot(gx - x1, gy - y1) > 0.02) pts.push({ x: x1, y: y1, rest: 0 })
  if (pre) pts.unshift({ x: pre.x, y: pre.y, rest: 0 })
  // qua cửa: chèn 2 điểm trước/sau cửa trên pháp tuyến vách (đi vuông góc, qua tâm ô cửa, không cắt chéo mép)
  for (const D of an_doorList) {
    let px = x0, py = y0
    for (let k = 0; k < pts.length; k++) {
      const q = pts[k], sa = (px - D.cx) * D.nx + (py - D.cy) * D.ny, sb = (q.x - D.cx) * D.nx + (q.y - D.cy) * D.ny
      if (sa * sb < 0) { // đoạn cắt mặt phẳng vách
        const t = sa / (sa - sb), ix = px + (q.x - px) * t, iy = py + (q.y - py) * t
        if (Math.hypot(ix - D.cx, iy - D.cy) < D.half + 0.5) {
          const sg = Math.sign(sb)
          pts.splice(k, 0, { x: D.cx - D.nx * 0.55 * sg, y: D.cy - D.ny * 0.55 * sg, rest: 0, door: D }, { x: D.cx + D.nx * 0.55 * sg, y: D.cy + D.ny * 0.55 * sg, rest: 0 })
          k += 2
        }
      }
      px = pts[k].x; py = pts[k].y
    }
  }
  for (let k = pts.length - 2; k >= 0; k--) pts[k].rest = pts[k + 1].rest + Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].y - pts[k].y)
  return pts
}

// ---------- activity ----------
function an_activityOf(r, a) {
  if (a.state !== 'working') return a.state ?? 'done'
  const t = String(a.tool ?? '')
  if (!t && r.small) return r.subAct ?? 'think'
  if (!t) return 'think'
  let act = 'think'
  if (/^(Read|Grep|Glob|LS|NotebookRead)/.test(t)) act = 'read'
  else if (/^(WebSearch|WebFetch|mcp__)/.test(t) || /^Web/.test(t)) act = 'web'
  else if (/^(Edit|Write|MultiEdit|NotebookEdit)/.test(t)) act = 'write'
  else if (/^(Bash|BashOutput|KillShell)/.test(t)) act = 'run'
  else if (/^(Task|Agent)/.test(t)) act = 'delegate'
  // heuristic: cùng một tool > 12 s → đang nghĩ (chưa kiểm chứng ps cập nhật toolName giữa các lượt)
  if (act !== 'run' && act !== 'delegate' && an_clock - r.toolAt > 12000) act = 'think'
  return act
}
function an_pickVar(r) {
  const list = an_VAR[r.act]
  if (!list) { r.vi = ''; return }
  let tot = 0
  const ok = (v, w) => (v === r.vi || (an_WILD[v] ?? 0) > r.pb.i || (v === 'shelf' && !an_shelf(r)) ? 0 : w * (r.pb.w[v] ?? 1))
  for (const [v, w] of list) tot += ok(v, w)
  let x = an_rand(r) * tot, pick = list[0][0]
  for (const [v, w] of list) { x -= ok(v, w); if (x <= 0 && ok(v, w) > 0) { pick = v; break } }
  r.vPrev = r.vi; r.vi = pick; r.vT = 0
  r.vDur = (8000 + an_rand(r) * 12000) / Math.sqrt(r.pb.sp)
  if (pick === 'shelf') r.q.push({ k: 'shelf' })
}
function an_shelf(r) { const it = an_L?.items.find((i) => i.type === 'shelf' && i.room === r.room); return it ? an_front(it, r.room) : null }
/** Chỗ đứng trước đồ vật, về phía tâm phòng (L.spots có thể rơi ra ngoài sàn khi đồ sát góc).
 *  Trả {x, y, mx, my, item}: (mx,my) = điểm tay chạm trên đồ. */
function an_front(it, roomId) {
  const room = an_L.rooms.find((r) => r.id === roomId) ?? an_L.rooms[0]
  const cx = it.wx + it.w / 2, cy = it.wy + it.d / 2
  // phía +x/+y đứng trước đồ trên màn hình (độ sâu lớn hơn) → không bị đồ che; chỉ lấy phía nằm trong sàn và trống
  const [nx, ny] = an_frontN(it)
  let dx = nx, dy = ny
  for (const [ax, ay] of [[nx, ny], [0, 1], [1, 0], [-1, 0], [0, -1]]) { // mặt trước thật của đồ trước, rồi các phía còn lại
    const half = ax ? it.w / 2 : it.d / 2, px = cx + ax * (half + 0.55), py = cy + ay * (half + 0.55)
    const inRoom = px > room.x + 0.3 && px < room.x + room.w - 0.3 && py > room.y + 0.3 && py < room.y + room.d - 0.3
    if (inRoom && !(an_grid && an_blocked(px, py))) { dx = ax; dy = ay; break }
  }
  const half = dx ? it.w / 2 : it.d / 2
  return { x: cx + dx * (half + 0.55), y: cy + dy * (half + 0.55), mx: cx + dx * half * 0.8, my: cy + dy * half * 0.8, dx, dy, item: it }
}

const an_KB_Z = 21.5 // mặt phím: mặt bàn (Design top = 20) + 1,5
const an_KB = { x: 0, y: 0, mx: 0, my: 0, cx: 0, cy: 0, f: 1, nx: 0, ny: 1, rx: 1, ry: 0 }
/** Hướng bàn 0..3 (PLAN 10.12): ghế ở +y | −x | −y | +x. Dùng deskDir của Feature nếu có, không thì suy từ rot/facing. */
function an_deskDir(dk) {
  if (typeof deskDir === 'function') { const v = deskDir(dk); if (v >= 0 && v <= 3) return v }
  const f = (dk.facing ?? 1) < 0 ? -1 : 1
  return dk.rot % 2 ? (f > 0 ? 1 : 3) : (f > 0 ? 0 : 2)
}
const an_DN = [[0, 1], [-1, 0], [0, -1], [1, 0]] // pháp tuyến từ tâm bàn về phía ghế theo deskDir
/** Bàn phím / chuột / cốc theo deskDir (khớp bàn 3D: phím cách mép phía ghế 0,3; chuột +0,36 về tay phải; cốc ở đầu bên phải).
 *  K = { x, y (phím), nx, ny (→ ghế), rx, ry (bên phải người ngồi), mx, my, cx, cy, f } */
const an_anch = new Map() // id bàn → deskAnchors (Feature), xoá khi L đổi
function an_kbOf(dk) {
  if (typeof deskAnchors === 'function') { // 10.12: dùng đúng điểm neo của Feature (khớp 4 hướng, khớp bàn 3D)
    let A = an_anch.get(dk.id)
    if (!A) an_anch.set(dk.id, A = deskAnchors(dk))
    const K = an_KB, f = A.facing, rt = A.right
    K.nx = -f.x; K.ny = -f.y; K.rx = rt.x; K.ry = rt.y; K.f = K.ny || K.nx
    K.x = A.keyboard.x; K.y = A.keyboard.y; K.mx = A.mouse.x; K.my = A.mouse.y; K.cx = A.cup.x; K.cy = A.cup.y
    return K
  }
  const K = an_KB, [nx, ny] = an_DN[an_deskDir(dk)], rx = ny, ry = -nx // phải = (−f.y, f.x) với f = −n
  const cx = dk.wx + dk.w / 2, cy = dk.wy + dk.d / 2, hd = nx ? dk.w / 2 : dk.d / 2, hl = nx ? dk.d / 2 : dk.w / 2
  K.f = ny || nx; K.nx = nx; K.ny = ny; K.rx = rx; K.ry = ry
  K.x = cx + nx * (hd - 0.3); K.y = cy + ny * (hd - 0.3)
  K.mx = K.x + rx * 0.36; K.my = K.y + ry * 0.36
  K.cx = K.x + rx * (hl - 0.2) - nx * 0.05; K.cy = K.y + ry * (hl - 0.2) - ny * 0.05
  return K
}
/** Hai tay: reach = tay phía phải màn hình, reach2 = tay còn lại (toạ độ ô, z px). */
function an_hands(r, p, ax, ay, az, bx, by, bz) {
  const right = ax - ay >= bx - by, R = r.R, Q = r.R2
  R.x = right ? ax : bx; R.y = right ? ay : by; R.z = right ? az : bz; R.hand = 'R'
  Q.x = right ? bx : ax; Q.y = right ? by : ay; Q.z = right ? bz : az; Q.hand = 'L'
  p.reach = R; p.reach2 = Q
}
function an_hand1(r, p, x, y, z) { const R = r.R; R.x = x; R.y = y; R.z = z; R.hand = x - y >= r.x - r.y ? 'R' : 'L'; p.reach = R; p.reach2 = null }
/** Gõ 2 tay trên bàn phím: mỗi tay nhấp 3 px ở 6–10 Hz, lệch pha, có quãng nghỉ; ngón chạm phím = contact nhỏ. */
function an_typeHands(r, p, dk, K, s, rate) {
  r.typT -= s * 1000
  if (r.typT <= 0) { r.typRest = !r.typRest; r.typT = r.typRest ? 300 + an_rand(r) * 500 : 1500 + an_rand(r) * 2500 }
  const a0 = r.ph1
  if (!r.typRest) r.ph1 += rate * s * 6.283
  const l1 = r.typRest ? 0 : Math.max(0, Math.sin(r.ph1)) * 3, l2 = r.typRest ? 0 : Math.max(0, Math.sin(r.ph1 + 2.4)) * 3
  if (!r.typRest) for (let o = 0; o < 2; o++) {
    const off = o * 2.4
    if (Math.sin(a0 + off) > 0 && Math.sin(r.ph1 + off) <= 0) { an_item(dk.id).keys = 1; an_sfx('typing', K.x, K.y, an_KB_Z, 0.1 + 0.08 * r.pb.i) }
  }
  an_hands(r, p, K.x + K.rx * 0.17, K.y + K.ry * 0.17, an_KB_Z + 0.5 + l1, K.x - K.rx * 0.17, K.y - K.ry * 0.17, an_KB_Z + 0.5 + l2)
  p.arms = 'type'; p.armT = (r.ph1 / 6.283) % 1
}

/** Tư thế theo biến thể khi đang ngồi làm việc; tay chạm đúng vật qua reach/reach2. */
function an_varPose(r, p, ms) {
  const sp = r.pb.sp, c = an_clock, s = ms / 1000
  const dk = an_desk.get(r.id), K = dk ? an_kbOf(dk) : null
  const n = Math.hypot(r.lx, r.ly) || 1, fx = r.lx / n, fy = r.ly / n, lx = -fy, ly = fx // trước mặt / bên phải nhân vật
  const bx = (f, l) => r.x + fx * f + lx * l, by = (f, l) => r.y + fy * f + ly * l
  p.speed = sp
  switch (r.vi) {
    case 'flip': case 'shelf': {
      p.arms = 'book'; p.holding = 'book'; p.look = 'book'; r.screen = 'doc'
      r.pgT -= ms
      if (r.pgT <= 0) { r.pg0 = c; r.pgT = (1500 + an_rand(r) * 2000) / sp; an_sfx('page', r.x, r.y, 30, 0.35) } // ngón chạm trang = lúc bắt đầu lật
      p.page = an_eio(an_clamp((c - r.pg0) / 350, 0, 1)); p.armT = p.page
      const sw = Math.sin(p.page * Math.PI) // tay phải nhấc trang vắt qua gáy sách
      an_hands(r, p, bx(0.34, 0.16 - 0.3 * p.page), by(0.34, 0.16 - 0.3 * p.page), 31 + 5 * sw, bx(0.34, -0.16), by(0.34, -0.16), 31)
      if (r.pers === 'scheming') p.expr = 'scheme'
      break
    }
    case 'scroll': case 'browser': case 'squint': {
      const per = r.vi === 'scroll' ? 900 : 1200
      p.arms = 'mouse'; p.armT = (c / per) % 1; p.look = 'screen'; r.screen = r.vi === 'scroll' ? 'doc' : 'web'
      if (r.vi === 'squint') { p.expr = 'focus'; r.leanT = 0.3 }
      if (K) {
        if (Math.floor(c / per) !== Math.floor((c - ms) / per)) an_sfx('knock', K.mx, K.my, an_KB_Z, 0.05) // click chuột
        an_hands(r, p, K.mx + Math.sin(c / 380) * 0.03, K.my + Math.cos(c / 510) * 0.02, an_KB_Z + 0.5 + (p.armT < 0.1 ? 1.5 : 0), K.x - K.rx * 0.15, K.y - K.ry * 0.15, an_KB_Z + 0.5)
      }
      break
    }
    case 'finger': {
      const t = Math.sin(c / 700 * sp) * 0.08
      p.arms = 'point'; p.holding = 'doc'; p.look = 'book'; r.P.dx = t * 4; r.P.dy = 0.4; p.point = r.P; r.screen = 'doc'
      an_hands(r, p, bx(0.38, 0.04 + t), by(0.38, 0.04 + t), 31, bx(0.32, -0.16), by(0.32, -0.16), 30)
      if (r.pers === 'scheming') p.expr = 'scheme'
      break
    }
    case 'phone': case 'call':
      p.arms = 'phone'; p.holding = 'phone'; p.armT = (c / 800) % 1
      if (r.vi === 'call') { p.look = 'side'; p.talk = true; r.screen = 'code'; an_hand1(r, p, bx(0.04, 0.15), by(0.04, 0.15), 47) }
      else { p.look = 'phone'; r.screen = 'web'; an_hands(r, p, bx(0.24, 0.06), by(0.24, 0.06), 34, bx(0.24, -0.06), by(0.24, -0.06), 33) }
      break
    case 'type': case 'typeGlance': case 'fold': {
      const typing = r.vi === 'type' || (r.vi === 'typeGlance' && (r.vT % 3200) < 2300) || (r.vi === 'fold' && r.vT < 1800)
      r.screen = r.vi === 'fold' ? 'term' : 'code'
      if (typing) {
        const rate = (6 + 4 * an_clamp((sp - 0.6) / 1.2, 0, 1)) * (r.vi === 'typeGlance' ? 0.85 : 1)
        if (K) an_typeHands(r, p, dk, K, s, rate)
        else { p.arms = 'type'; p.armT = (c / 140) % 1 }
        p.look = (c + (r.seed & 4095)) % 6500 < 600 ? 'keys' : 'screen'; r.leanT = 0.14 // ~8° về trước, thỉnh thoảng liếc phím
      } else if (r.vi === 'typeGlance') { p.arms = 'idle'; p.holding = 'doc'; p.look = 'book'; an_hands(r, p, bx(0.3, 0.14), by(0.3, 0.14), 31, bx(0.3, -0.14), by(0.3, -0.14), 31) }
      else { p.arms = 'fold'; p.look = 'screen'; r.leanT = -0.05 }
      break
    }
    case 'leanBack': p.act = 'lean'; p.arms = 'fold'; p.look = 'screen'; r.leanT = -0.28; r.screen = 'term'; break
    case 'tapFinger': case 'tapPen': {
      const k0 = r.kp
      r.kp += 3 * sp * ms / 1000
      p.arms = 'tapPen'; p.armT = r.kp % 1; p.look = r.vi === 'tapPen' ? 'up' : 'screen'
      if ((r.kp | 0) !== (k0 | 0)) an_sfx(r.vi === 'tapPen' ? 'pen' : 'knock', r.x, r.y, 22, 0.08)
      r.screen = r.vi === 'tapFinger' ? 'term' : 'code'
      if (K) an_hand1(r, p, K.x + 0.3 * lx, K.y + (r.y - K.y) * 0.35, an_KB_Z + 0.5 + Math.max(0, Math.sin(r.kp * 6.283)) * 3)
      break
    }
    case 'notes': {
      const k0 = r.kp
      r.kp += 1.6 * sp * ms / 1000
      p.arms = 'write'; p.armT = r.kp % 1; p.look = 'book'; r.leanT = 0.15; r.screen = 'doc'
      if ((r.kp | 0) !== (k0 | 0)) an_sfx('pen', r.x, r.y, 24, 0.25)
      const px = K ? K.x + K.nx * 0.25 + K.rx * 0.1 : bx(0.4, 0), py = K ? K.y + K.ny * 0.25 + K.ry * 0.1 : by(0.4, 0), w = Math.sin(r.kp * 6.283 * 3) * 0.03
      an_hands(r, p, px + w + (r.kp % 1) * 0.08 * lx, py + (r.kp % 1) * 0.08 * ly, an_KB_Z + 0.5, px - 0.22 * lx, py - 0.22 * ly, an_KB_Z + 0.5)
      break
    }
    case 'waveSub': case 'pointSub': {
      const sb = an_L?.subSpot(r.id, 0)
      p.arms = r.vi === 'waveSub' ? 'wave' : 'point'; p.armT = (c / 500) % 1; r.screen = 'code'
      if (sb) { r.P.dx = sb.x - r.x; r.P.dy = sb.y - r.y; p.point = r.P; an_faceTo(r, sb.x, sb.y) }
      break
    }
    case 'penMouth': case 'penEar': case 'chin': case 'scratch': {
      const ph = (c / (r.vi === 'scratch' ? 250 : 1400) * sp) % 1, w = Math.sin(ph * 6.283)
      p.arms = r.vi; p.armT = ph; p.look = r.vi === 'chin' ? 'screen' : 'up'; r.screen = 'code'
      if (r.vi === 'chin') { r.leanT = 0.18; an_hand1(r, p, bx(0.15, 0.02), by(0.15, 0.02), 40) }
      else if (r.vi === 'penMouth') an_hand1(r, p, bx(0.11, 0.03), by(0.11, 0.03), 43 + w)
      else if (r.vi === 'penEar') an_hand1(r, p, bx(0.0, 0.17), by(0.0, 0.17), 50)
      else an_hand1(r, p, bx(0.0, 0.07 + w * 0.03), by(0.0, 0.07 + w * 0.03), 57 + w * 1.5)
      break
    }
    case 'feetUp': p.act = 'feetUp'; p.arms = r.pb.i > 0.7 ? 'fold' : 'penMouth'; p.look = 'up'; r.leanT = -0.32; r.screen = 'code'; if (p.arms === 'penMouth') an_hand1(r, p, bx(0.11, 0.03), by(0.11, 0.03), 43); break
    case 'spin': {
      const ph = c / 1300 * sp, prev = Math.cos((c - ms) / 1300 * sp)
      p.act = 'spin'; p.chairRot = Math.sin(ph) * (0.8 + 0.8 * r.pb.i); p.arms = 'penMouth'; p.look = 'up'; r.screen = 'code'
      if (Math.sign(prev) !== Math.sign(Math.cos(ph))) an_sfx('chair', r.x, r.y, 10, 0.3) // đổi chiều xoay = ghế kẽo kẹt
      an_hand1(r, p, bx(0.11, 0.03), by(0.11, 0.03), 43)
      break
    }
    case 'lookUp': p.arms = 'idle'; p.look = 'up'; r.leanT = -0.15; r.screen = 'code'; break
    default: p.arms = 'type'; p.armT = (c / 200) % 1
  }
}

// ---------- hoạt cảnh (timeline có marker) ----------
const an_hit = (sc, ms) => sc.pu < ms && sc.u >= ms
const an_hitP = (sc, ms) => sc.ppt < ms && sc.pt >= ms
function an_phase(sc, ph) { sc.ph = ph; sc.pt = 0; sc.ppt = -1 }
/** Đổi đích ngay trong frame này (null = về chỗ ngồi), để an_arrived không dùng đích cũ. */
function an_goto(r, sc, x, y) { sc.tx = x; sc.ty = y; r.tx = x ?? r.home.x; r.ty = x == null ? r.home.y : y }
/** Xếp hàng: nhiều người cùng một đích (máy café, tủ lạnh, TV…) → người tới sau đứng sau lưng người trước, cách 0,65 ô,
 *  theo hướng mình đi tới; người trước rời đi thì nhích lên. Đứng trong hàng thì chưa bắt đầu hoạt cảnh (r.queued). */
function an_queue(r) {
  const key = `${r.tx.toFixed(1)},${r.ty.toFixed(1)}`, bx = r.tx, by = r.ty
  if (r.qKey !== key) { const dx = r.x - r.tx, dy = r.y - r.ty, d = Math.hypot(dx, dy); r.qKey = key; r.qAt = an_clock; r.qDir = d > 0.1 ? [dx / d, dy / d] : [0, 1] }
  // thứ tự: người đang dùng đồ đứng đầu, còn lại ai gần đích hơn đứng trước (không ai phải đi xuyên người đứng trước mình)
  const group = [...an_rec.values()].filter((o) => !o.gone && o.qKey === key)
  if (group.length < 2) { r.queued = false; return }
  const dist = (o) => (o.sc?.ph === 'stay' ? -1 : Math.hypot(o.x - bx, o.y - by))
  group.sort((p, q) => dist(p) - dist(q) || (String(p.id) < String(q.id) ? -1 : 1))
  const rank = group.indexOf(r)
  r.queued = rank > 0
  if (!rank) return
  // cả hàng một hướng: hướng tới của người nhận chỗ này sớm nhất
  const first = group.reduce((p, q) => (q.qAt < p.qAt ? q : p))
  r.qDir = first.qDir
  // sau lưng người trước theo hướng mình tới; bị chặn / trùng chỗ người khác → xoay dần hướng (±45°, ±90°…)
  const taken = (x, y) => [...an_rec.values()].some((o) => o !== r && !o.gone && Math.hypot(o.tx - x, o.ty - y) < 0.5) ||
    an_doorList.some((d) => Math.hypot(d.cx - x, d.cy - y) < 0.9) || an_L.rooms.some((rm) => rm.door && Math.hypot(rm.door.x - x, rm.door.y - y) < 0.9) // không đứng chắn cửa
  for (const da of [0, 0.79, -0.79, 1.57, -1.57, 2.36, -2.36, 3.14]) {
    const c = Math.cos(da), sn = Math.sin(da), dx = r.qDir[0] * c - r.qDir[1] * sn, dy = r.qDir[0] * sn + r.qDir[1] * c
    for (let k = rank; k <= rank + 2; k++) {
      const x = r.tx + dx * 0.65 * k, y = r.ty + dy * 0.65 * k
      if (!(an_grid && an_blocked(x, y)) && !an_crossesWall(r.tx, r.ty, x, y) && !taken(x, y)) { r.tx = x; r.ty = y; return }
    }
  }
}
/** Ràng buộc cứng: hai người đứng/đi không bao giờ chồng lên nhau (< 0,42 ô). Tách đều hai bên; người đang dùng đồ
 *  (đứng yên ở hoạt cảnh) hoặc bên bị tường/đồ chặn thì người kia lùi hết. Né trước (lách phải, nhường) ở an_update. */
function an_separate() {
  const R = [...an_rec.values()].filter((r) => !r.gone && (r.sit ?? 0) < 0.5), MIN = 0.42
  const ok = (r, x, y) => !(an_grid && an_blocked(x, y)) && !an_crossesWall(r.x, r.y, x, y)
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
    const a = R[i], b = R[j]
    if (a.room !== b.room) continue
    let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy)
    if (d >= MIN) continue
    if (d < 1e-4) { dx = Math.cos(an_hash(a.id) % 6.28); dy = Math.sin(an_hash(a.id) % 6.28); d = 1 } // trùng hẳn: tách theo hướng cố định
    const nx = dx / d, ny = dy / d, need = MIN - Math.min(d, MIN)
    const pin = (r) => !r.moving && r.sc?.ph === 'stay' // đang dùng đồ: không xê dịch
    let ka = pin(a) ? 0 : pin(b) ? 1 : 0.5, kb = 1 - ka
    const ax = a.x - nx * need * ka, ay = a.y - ny * need * ka, bx = b.x + nx * need * kb, by = b.y + ny * need * kb
    const aOk = ka === 0 || ok(a, ax, ay), bOk = kb === 0 || ok(b, bx, by)
    if (aOk && bOk) { a.x = ax; a.y = ay; b.x = bx; b.y = by }
    else if (aOk && !pin(a)) { const x = a.x - nx * need, y = a.y - ny * need; if (ok(a, x, y)) { a.x = x; a.y = y } }
    else if (bOk && !pin(b)) { const x = b.x + nx * need, y = b.y + ny * need; if (ok(b, x, y)) { b.x = x; b.y = y } }
  }
}
function an_arrived(r) { return Math.hypot(r.tx - r.x, r.ty - r.y) < 0.03 || (r.settled && Math.abs(r.setX - r.tx) + Math.abs(r.setY - r.ty) < 0.01) }
/** 0.9: đích của r đang bị người khác chiếm/giành (trong 0,42 ô quanh đích): người đứng yên ở đó, hoặc đang đi nhưng gần đích hơn
 *  (hoà → id nhỏ hơn thắng). Người ngồi không tính (an_separate bỏ qua người ngồi). */
function an_takenBy(r) {
  for (const o of an_rec.values()) {
    if (o === r || o.gone || o.room !== r.room || (o.sit ?? 0) > 0.5) continue
    const dt = Math.hypot(o.x - r.tx, o.y - r.ty)
    if (dt >= 0.42) continue
    if (!o.moving) return o
    const mine = Math.hypot(r.x - r.tx, r.y - r.ty)
    if (dt < mine - 0.02 || (Math.abs(dt - mine) <= 0.02 && String(o.id) < String(r.id))) return o
  }
  return null
}
/** 0.9: đường tới đích coi ô dưới chân người khác (≤ 2,5 ô, trừ quanh đích) là chặn — dùng khi kẹt. */
function an_pathAvoid(r) {
  const B = an_grid.b, marks = []
  for (const o of an_rec.values()) {
    if (o === r || o.gone || o.room !== r.room || Math.hypot(o.x - r.x, o.y - r.y) > 2.5) continue
    for (const ex of [-0.25, 0.25]) for (const ey of [-0.25, 0.25]) { const c = an_cell(o.x + ex, o.y + ey); if (c >= 0 && !B[c] && Math.hypot(o.x + ex - r.tx, o.y + ey - r.ty) > 0.5 && Math.hypot(o.x + ex - r.x, o.y + ey - r.y) > 0.35) { B[c] = 1; marks.push(c) } }
  }
  an_pcache.clear()
  const pth = marks.length ? an_path(r.x, r.y, r.tx, r.ty) : null
  for (const c of marks) B[c] = 0
  an_pcache.clear()
  return pth
}
function an_enqueue(r, sc) { if (r.q.length >= 3) r.q.shift(); sc.at = an_clock; r.q.push(sc) }

function an_onState(r, a, prev) {
  const pb = r.pb, st = a.state
  // 10.16: lượt vừa kết thúc → khoá bong bóng 'huy' / 'xong' giữ 20 s
  if (st === 'done' && prev !== 'done') { r.endKind = /^(cancellation|interruption|failure)$/.test(a.outcome ?? '') ? 'huy' : 'xong'; r.endAt = an_clock }
  if (st === 'blocked') {
    if (pb.hot && pb.i >= 0.6) an_enqueue(r, { k: 'slam', reps: pb.i > 0.85 ? 2 : 1, power: pb.i })
    else if (pb.i < 0.3) an_enqueue(r, { k: 'sigh' })
  } else if (st === 'done' && prev !== 'done') {
    if (a.outcome === 'failure') an_enqueue(r, pb.i >= 0.6 && !pb.sad ? { k: 'throw' } : pb.sad ? { k: 'slump' } : { k: 'sigh', shake: 1 })
    else if (a.outcome === 'cancellation' || a.outcome === 'interruption') an_enqueue(r, { k: 'sigh' })
    else an_enqueue(r, { k: 'cel', style: pb.cel })
  }
}

function an_onMsg(m) {
  const A = an_rec.get(m.from), B = an_rec.get(m.to)
  const same = A && B && A.room === B.room && A !== B
  if (A && B && A !== B && an_GIVE.has(m.type)) { // 0.9: giao việc nhiều kiểu
    const k = an_assignKind(m, same, B)
    if (k !== 'mail') { an_enqueue(A, { k, b: B }); return }
  }
  if (same && m.type === 'question') { an_enqueue(A, { k: 'tap', b: B }); return }
  if (m.type === 'escalation' && A && an_meetSet?.has(A.id) && A.pb.hot && A.pb.i >= 0.6) an_enqueue(A, { k: 'slam', reps: 1, power: A.pb.i, meet: true })
  an_sendMail(m, A, B)
}
function an_sendMail(m, A, B) {
  const ml = an_mail.find((x) => !x.on)
  if (!ml || (!A && !B) || !an_L) return
  const doorA = (an_L.rooms.find((r) => r.id === (B ?? A).room) ?? an_L.rooms[0]).door
  const src = A ?? doorA, dst = B ?? (an_L.rooms.find((r) => r.id === A.room) ?? an_L.rooms[0]).door
  ml.on = true; ml.ping = false; ml.ax = src.x; ml.ay = src.y; ml.bx = dst.x; ml.by = dst.y; ml.to = B; ml.door = B ? null : A.room
  ml.dur = 1100 + Math.hypot(dst.x - src.x, dst.y - src.y) * 90; ml.t0 = an_clock; ml.icon = MSG_ICON[m.type] ?? '✉️'
  if (!A) an_door(B.room)
  if (B && !B.sc && !B.lock) an_enqueue(B, { k: 'catch', ml })
}

function an_start(r, sc) {
  sc.u = 0; sc.pu = -1; sc.pt = 0; sc.ppt = -1; sc.ph = 'go'; sc.tx = null
  r.sc = sc
  an_start2(r, sc)
  if (r.sc && sc.tx != null) an_goto(r, sc, sc.tx, sc.ty)
}
function an_start2(r, sc) {
  if (sc.k === 'give' || sc.k === 'tap') {
    const b = sc.b, dx = r.x - b.x, dy = r.y - b.y, d = Math.hypot(dx, dy) || 1
    const off = sc.k === 'give' ? 0.75 : 0.7 // 2 người đứng đủ gần để tay (0,31) gặp nhau giữa
    sc.tx = b.x + dx / d * off; sc.ty = b.y + dy / d * off
    if (an_grid) { // 0.9: chỗ đứng không được nằm bên kia vách kính so với người nhận (trước đây trao tay xuyên kính); ưu tiên ô trống
      const a0 = Math.atan2(dy, dx), ok = (x, y, free) => !an_crossesWall(b.x, b.y, x, y) && (!free || !an_blocked(x, y))
      out: for (const free of [true, false]) for (const da of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.5, -2.5, 3.14]) {
        const x = b.x + Math.cos(a0 + da) * off, y = b.y + Math.sin(a0 + da) * off
        if (ok(x, y, free)) { sc.tx = x; sc.ty = y; break out }
      }
    }
    b.lock = sc
    if (sc.k === 'give') r.holding = 'doc'
  } else if (sc.k === 'coffee') {
    const s = sc.spot, k = sc.slot ? 0.5 : -0.5
    sc.tx = s.x + s.dy * k; sc.ty = s.y + s.dx * k // 2 người đứng 2 bên, cùng quay vào máy
  } else if (sc.k === 'group') { const q = sc.G.spots[sc.i]; sc.tx = q.x; sc.ty = q.y
  } else if (sc.k === 'stack') { // bê chồng giấy tới bàn người nhận: đặt bên trái bàn phím, đứng cạnh ghế họ
    const b = sc.b, dk = an_desk.get(b.id)
    if (!dk) { sc.k = 'give'; an_start2(r, sc); return }
    const K = an_kbOf(dk)
    sc.P = { x: K.x - K.rx * 0.5, y: K.y - K.ry * 0.5, z: 20 }; sc.rx = K.rx; sc.ry = K.ry
    let x = sc.P.x + K.nx * 0.62 - K.rx * 0.25, y = sc.P.y + K.ny * 0.62 - K.ry * 0.25
    if (an_grid && an_blocked(x, y)) { const f = an_nearFree(x, y, sc.P.x, sc.P.y); if (f) { x = f.x; y = f.y } }
    sc.tx = x; sc.ty = y; b.lock = sc; r.holding = 'stack'
  } else if (sc.k === 'call') { sc.dur = 3400 + (an_hash(String(sc.b.id)) % 3) * 1700
  } else if (sc.k === 'walk') { sc.tx = sc.x; sc.ty = sc.y // 0.9: đi tới điểm, đứng sc.dur ms, về chỗ (probe kẹt + dùng chung)
  } else if (sc.k === 'visit') { an_visitStart(r, sc)
  } else if (sc.k === 'shelf') {
    const s = an_shelf(r)
    if (!s) { r.sc = null; return }
    sc.spot = s; sc.tx = s.x; sc.ty = s.y
  } else if (sc.k === 'slam') {
    const it = sc.meet ? an_meetNear(r.room, r.x, r.y) : an_desk.get(r.id)
    if (!it) { r.sc = null; return }
    const h = it.def?.h ?? (it.type === 'meeting' ? 18 : 22)
    sc.item = it
    sc.P = { x: an_clamp(r.x, it.wx + 0.25, it.wx + it.w - 0.25), y: an_clamp(r.y, it.wy + 0.2, it.wy + it.d - 0.2), z: h }
    sc.dur = sc.reps * 900 + 600
    const dx = r.x - sc.P.x, dy = r.y - sc.P.y, d = Math.hypot(dx, dy)
    if (d > 0.35) { sc.tx = sc.P.x + dx / d * 0.28; sc.ty = sc.P.y + dy / d * 0.28 } // đứng phắt dậy, bước sát mép bàn rồi mới đập
  } else if (sc.k === 'throw') {
    const room = an_L.rooms.find((x) => x.id === r.room) ?? an_L.rooms[0]
    const toBack = r.y - room.y <= r.x - room.x
    sc.W = toBack ? { x: an_clamp(r.x + 0.4, room.x + 0.6, room.x + room.w - 0.6), y: room.y, z: 46, w: 1 } : { x: room.x, y: an_clamp(r.y - 0.4, room.y + 0.6, room.y + room.d - 0.6), z: 46, w: 2 }
  }
}

/** Một bước hoạt cảnh; trả true khi xong. Ghi cả tư thế đối tác (b) — chạy SAU khi mọi tư thế nền đã tính. */
function an_scene(r, sc, ms) {
  sc.pu = sc.u; sc.u += ms; sc.ppt = sc.pt; sc.pt += ms
  const p = r.pose, u = sc.u, pb = r.pb
  an_chest.x = r.x; an_chest.y = r.y
  switch (sc.k) {
    case 'slam': {
      if (sc.tx != null && !(an_arrived(r) && r.v < 0.05)) { sc.u = 0; sc.pu = -1; return false } // timeline bắt đầu khi đã tới mép bàn
      const P = sc.P, rep = Math.min(sc.reps - 1, Math.floor(u / 900)), l = u - rep * 900
      p.act = 'stand'; p.expr = l > 300 ? 'rage' : 'angry'; p.fx = 'vein'; p.mood = 'none'
      an_faceTo(r, P.x, P.y)
      const hiZ = P.z + 58, hi = { x: P.x + (r.x - P.x) * 0.25, y: P.y + (r.y - P.y) * 0.25 }
      if (u >= sc.reps * 900) { p.arms = 'idle'; r.leanT = 0; p.expr = 'angry'; break }
      if (l < 380) { an_reach(r, an_chest, hi, an_back(l / 380), 30, hiZ); p.arms = 'up'; r.leanT = -0.2; r.sq += (0.12 - r.sq) * 0.2 } // anticipation: vươn cao, ngả sau
      else if (l < 470) { an_reach(r, hi, P, an_ein((l - 380) / 90), hiZ, P.z); p.arms = 'point'; r.leanT = 0.3 }
      else if (l < 650) { an_reach(r, P, P, 1, P.z, P.z); p.arms = 'point' }
      else { an_reach(r, P, an_chest, an_eio((l - 650) / 250), P.z, 30); p.arms = 'idle' }
      for (let k = 0; k < sc.reps; k++) if (an_hit(sc, k * 900 + 470)) {
        an_contact('slam', P, sc.item, sc.power * (k ? 0.8 : 1), 'thump', 0.6 + 0.4 * sc.power)
        r.sqv -= 6; r.leanv += 2; r.earv += 6
      }
      return u >= sc.dur
    }
    case 'throw': {
      const W = sc.W
      p.act = 'stand'
      if (u < 900) { // vò giấy
        p.arms = 'carry'; p.holding = r.holding = 'ball'; p.armT = (u / 90) % 1; p.expr = 'angry'; p.look = 'book'
        if (an_hit(sc, 40)) { an_sfx('paper-crumple', r.x, r.y, 30, 0.8); an_log('crumple') }
        if (an_hit(sc, 480)) an_sfx('paper-crumple', r.x, r.y, 30, 0.6)
      } else if (u < 1250) { // lấy đà
        an_faceTo(r, W.x, W.y)
        const back = { x: r.x + (r.x - W.x) * 0.06, y: r.y + (r.y - W.y) * 0.06 }
        an_reach(r, an_chest, back, an_eout((u - 900) / 350), 30, 62); p.arms = 'up'; r.leanT = -0.3; p.expr = 'rage'
      } else if (u < 1450) {
        const fw = { x: r.x + (W.x - r.x) * 0.12, y: r.y + (W.y - r.y) * 0.12 }
        const back = { x: r.x + (r.x - W.x) * 0.06, y: r.y + (W.y - r.y) * -0.06 }
        an_reach(r, back, fw, an_eout(an_clamp((u - 1250) / 110, 0, 1)), 62, 48); p.arms = 'point'; r.leanT = 0.3; p.expr = 'rage'
        if (an_hit(sc, 1310)) { // thả tay: cục giấy bay theo parabol, chạm tường đúng sau T giây
          r.holding = null
          const R0 = r.R, T = 0.42, G = 900
          const i = an_spawn(6, R0.x, R0.y, R0.z, (W.x - R0.x) / T, (W.y - R0.y) / T, (W.z - R0.z) / T + 0.5 * G * T, 25, 5, 0)
          an_wall[i] = W.w; an_wv[i] = W.w === 1 ? W.y : W.x
          an_sfx('whoosh', r.x, r.y, 40, 0.7); an_log('release')
          r.sqv += 3
        }
      } else { p.arms = 'idle'; r.leanT = 0; p.expr = pb.sad ? 'sad' : 'angry'; an_faceTo(r, W.x, W.y) }
      return u >= 2600
    }
    case 'slump':
      p.act = 'sit'; p.arms = 'idle'; p.expr = r.pers === 'sad' ? 'cry' : 'sad'; p.mood = 'sad'; p.fx = 'rain'; r.leanT = 0.55; p.look = 'down'
      if (an_hit(sc, 200)) an_sfx('sigh', r.x, r.y, 30, 0.6)
      return u >= 3200
    case 'sigh':
      p.expr = 'tired'; r.leanT = -0.12; p.mood = 'sad'
      if (sc.shake) { p.look = Math.sin(u / 130) > 0 ? 'side' : 'screen'; an_faceTo(r, r.x + Math.sin(u / 130), r.y) }
      if (an_hit(sc, 100)) an_sfx('sigh', r.x, r.y, 30, 0.5)
      return u >= 1600
    case 'cel': return an_cel(r, sc, p, u)
    case 'stretch':
      p.arms = 'up'; p.armT = an_clamp(u / 600, 0, 1); p.expr = 'tired'; r.leanT = -0.2
      if (an_hit(sc, 200)) r.sqv += 2.5
      return u >= 1400
    case 'give': case 'tap': return an_give(r, sc, p)
    case 'catch': {
      const ml = sc.ml
      if (!ml.on || ml.to !== r) return true
      const k = (an_clock - ml.t0) / ml.dur
      if (k > 0.6) { const H = { x: r.x + 0.15, y: r.y - 0.15 }; an_reach(r, an_chest, H, an_eout(an_clamp((k - 0.6) / 0.4, 0, 1)), 30, 46); p.arms = 'raise'; an_faceTo(r, ml.ax, ml.ay); p.look = 'up' }
      return false
    }
    case 'group': return an_groupScene(r, sc, p)
    case 'stack': return an_stackScene(r, sc, p)
    case 'text': return an_textScene(r, sc, p)
    case 'call': return an_callScene(r, sc, p)
    case 'walk':
      if (sc.ph === 'go') { if (an_arrived(r) && r.v < 0.05) an_phase(sc, 'stay'); return false }
      if (sc.ph === 'stay') { p.act = 'stand'; if (sc.pt > (sc.dur ?? 1000)) { an_phase(sc, 'back'); an_goto(r, sc, null) } return false }
      return an_arrived(r)
    case 'coffee': return an_coffeeScene(r, sc, p)
    case 'visit': return an_visit(r, sc, p)
    case 'shelf': {
      if (sc.ph === 'go') { if (!sc.tx) return true; if (an_arrived(r) && r.v < 0.05) an_phase(sc, 'grab'); return false }
      if (sc.ph === 'grab') {
        const S = { x: sc.spot.mx, y: sc.spot.my }
        p.act = 'stand'; an_faceTo(r, S.x, S.y); p.arms = 'raise'
        an_reach(r, an_chest, S, an_eout(an_clamp(sc.pt / 380, 0, 1)), 30, 44)
        if (an_hitP(sc, 380)) { r.holding = 'book'; an_contact('shelf', { x: S.x, y: S.y, z: 44 }, sc.spot.item, 0.4, 'page', 0.5) }
        if (sc.pt > 700) { an_phase(sc, 'back'); an_goto(r, sc, null) }
        return false
      }
      if (sc.ph === 'back' && an_arrived(r)) { r.holding = null; return true }
      return false
    }
  }
  return true
}

function an_cel(r, sc, p, u) {
  const st = sc.style, amp = 0.6 + 0.6 * r.pb.i
  p.mood = 'happy'; p.expr = 'laugh'
  if (st === 'jump' || st === 'confetti') {
    p.act = 'stand'; p.arms = 'up'; p.armT = (u / 220) % 1
    if (u < 160) { r.sq += (-0.18 - r.sq) * 0.3 } // ngồi xổm lấy đà
    if (an_hit(sc, 160) || an_hit(sc, 900)) { r.jv = 300 * amp; r.sqv += 4 }
    if (an_hit(sc, 400)) an_contact('pop', { x: r.x, y: r.y, z: 70 + r.jump }, null, 1, 'pop', 0.7)
    if (st === 'confetti' && an_hit(sc, 1150)) an_contact('pop', { x: r.x, y: r.y, z: 70 + r.jump }, null, 1, 'pop', 0.6)
    return u >= 2000
  }
  if (st === 'pump') {
    p.act = 'stand'; p.arms = 'up'; p.expr = 'proud'
    p.armT = Math.abs(Math.sin(u / 160)); if (an_hit(sc, 120)) an_sfx('pop', r.x, r.y, 50, 0.4)
    if (an_hit(sc, 250) || an_hit(sc, 750) || an_hit(sc, 1250)) r.sqv += 2.5
    return u >= 1800
  }
  if (st === 'sip') {
    p.arms = 'cup'; p.holding = 'cup'; p.expr = 'smug'; p.fx = 'sparkle'; r.leanT = -0.2; p.armT = an_eio(an_clamp((u - 300) / 600, 0, 1))
    if (an_hit(sc, 700)) an_sfx('pour', r.x, r.y, 40, 0.25)
    return u >= 2200
  }
  if (st === 'spin') {
    p.act = 'spin'; p.chairRot = an_eio(an_clamp(u / 1600, 0, 1)) * Math.PI * 4; p.arms = 'up'; p.fx = 'sparkle'
    if (an_hit(sc, 50)) an_sfx('chair', r.x, r.y, 10, 0.5)
    if (an_hit(sc, 1600)) an_contact('pop', { x: r.x, y: r.y, z: 60 }, null, 0.7, 'pop', 0.5)
    return u >= 2000
  }
  p.expr = 'happy'; p.fx = 'sparkle'; r.leanT = Math.sin(u / 180) * 0.12 // nod
  return u >= 1500
}

const an_GIVE_Z = 18 // độ cao trao tài liệu (px logic → 3D ≈ 0,64: ngang ngực mascot đứng)
function an_give(r, sc, p) {
  const b = sc.b
  if (an_rec.get(b.id) !== b) { r.holding = null; return true }
  const bp = b.pose
  if (sc.ph === 'go') {
    if (Math.hypot(r.x - b.x, r.y - b.y) < 1.8) { bp.act = 'stand'; an_faceTo(b, r.x, r.y); bp.look = 'side' }
    if (an_arrived(r) && r.v < 0.05) an_phase(sc, 'reach')
    return false
  }
  if (sc.ph === 'back') return an_arrived(r) // đi về: để tư thế nền (đi bộ → ngồi xuống) tự lo
  bp.act = 'stand'; an_faceTo(b, r.x, r.y); an_faceTo(r, b.x, b.y); p.act = 'stand'
  if (sc.k === 'give') {
    const H = { x: (r.x + b.x) / 2, y: (r.y + b.y) / 2 }
    if (sc.ph === 'reach') {
      const k = an_clamp(sc.pt / 450, 0, 1)
      an_chest.x = r.x; an_chest.y = r.y; an_reach(r, an_chest, H, an_eout(k), 20, an_GIVE_Z); p.arms = 'carry'; p.holding = 'doc'
      an_chest.x = b.x; an_chest.y = b.y; an_reach(b, an_chest, H, an_eio(an_clamp((sc.pt - 80) / 370, 0, 1)), 20, an_GIVE_Z); bp.arms = 'raise'; bp.expr = 'neutral'
      if (an_hitP(sc, 450)) { // hai tay chạm: tài liệu đổi chủ đúng frame này
        r.holding = null; p.holding = null; b.holding = bp.holding = 'doc'; b.holdUntil = an_clock + 3500
        an_contact('give', { x: H.x, y: H.y, z: an_GIVE_Z }, null, 0.4, 'swish', 0.8)
        b.sqv += 2
        an_phase(sc, 'after')
      }
      return false
    }
    if (sc.ph === 'after') {
      const k = an_eio(an_clamp(sc.pt / 380, 0, 1))
      an_chest.x = r.x; an_chest.y = r.y; an_reach(r, H, an_chest, k, an_GIVE_Z, 20)
      an_chest.x = b.x; an_chest.y = b.y; an_reach(b, H, an_chest, k, an_GIVE_Z, 20); bp.arms = 'carry'; bp.holding = 'doc'; bp.expr = 'happy'
      if (sc.pt > 420) { b.lock = null; an_phase(sc, 'back'); an_goto(r, sc, null) }
      return false
    }
  } else { // tap: vỗ vai
    const S = { x: b.x + (r.x - b.x) * 0.15, y: b.y + (r.y - b.y) * 0.15 }
    if (sc.ph === 'reach') {
      an_reach(r, an_chest, S, an_eout(an_clamp(sc.pt / 300, 0, 1)), 30, 36); p.arms = 'raise'
      if (an_hitP(sc, 300)) { an_contact('tap', { x: S.x, y: S.y, z: 36 }, null, 0.3, 'tap', 0.8); b.sqv += 3; an_phase(sc, 'talk') }
      bp.act = 'sit'
      return false
    }
    if (sc.ph === 'talk') {
      p.arms = 'talk'; p.talk = true; p.armT = (sc.pt / 300) % 1; bp.expr = sc.pt < 400 ? 'shock' : 'neutral'; bp.look = 'side'
      if (sc.pt > 1400) { b.lock = null; an_phase(sc, 'back'); an_goto(r, sc, null) }
      return false
    }
  }
  return an_arrived(r)
}

// khu chức năng open space (10.9/10.10): loại hoạt cảnh → các type đồ đạc dùng được
const an_VISIT = {
  seat: ['sofa', 'beanbag', 'bench', 'hoopChair', 'barStool'], book: ['bookshelf', 'shelf'], window: ['cityWindow', 'window'],
  bar: ['barCounter', 'espresso'], booth: ['phoneBooth'], game: ['foosball', 'pingpong'], board: ['glassBoard', 'whiteboard'],
  tv: ['tv'], pool: ['billiards'], pantry: ['microwave', 'fridge', 'waterDispenser'], dine: ['diningTable'], // 10.18
}
const an_VKIND = {}
for (const [k, ts] of Object.entries(an_VISIT)) for (const t of ts) an_VKIND[t] = k
const an_ITH = { foosball: 29, pingpong: 26, barCounter: 30, glassBoard: 64, whiteboard: 60 } // mặt chạm (px logic: z3 → 3D)
/** Rảnh lâu: chọn 1 khu (≤ 2 người/món). Bi lắc/bóng bàn đang có 1 người chờ → ưu tiên vào chơi cùng. */
function an_visitPick(r, room) {
  const opts = []
  for (const it of an_L.items) {
    const kind = an_VKIND[it.type]
    if (!kind || it.room !== room.id) continue
    let used = 0
    for (const o of an_rec.values()) for (const q of [o.sc, ...o.q]) if (q?.k === 'visit' && q.item === it) used++
    if (used >= (kind === 'booth' ? 1 : 2)) continue
    opts.push([kind, it, (kind === 'game' || kind === 'pool') && used === 1 ? 6 : 1])
  }
  if (!opts.length) return false
  let x = an_rand(r) * opts.reduce((a, o) => a + o[2], 0), pick = opts[0]
  for (const o of opts) { x -= o[2]; if (x <= 0) { pick = o; break } }
  const [kind, item] = pick, used = []
  for (const o of an_rec.values()) for (const q of [o.sc, ...o.q]) if (q?.k === 'visit' && q.item === item) used.push(q.slot)
  an_enqueue(r, { k: 'visit', kind, item, slot: used.includes(0) ? 1 : 0, phone: an_rand(r) < 0.5 })
  return true
}
function an_visitStart(r, sc) {
  const it = sc.item, cx = it.wx + it.w / 2, cy = it.wy + it.d / 2, lat = sc.slot ? 0.45 : -0.45
  if (sc.kind === 'window') { // cửa sổ trên tường: đứng cách tường 0,9 ô, nhìn ra
    const along = it.rot ? [0, 1] : [1, 0], nrm = it.rot ? [1, 0] : [0, 1]
    sc.tx = cx + along[0] * lat * 1.4 + nrm[0] * 0.9; sc.ty = cy + along[1] * lat * 1.4 + nrm[1] * 0.9; sc.lx = -nrm[0]; sc.ly = -nrm[1]
  } else if (sc.kind === 'tv') { // xem TV: ngồi sofa/ghế vòng/ghế lười gần TV (≤ 6 ô) nhìn về TV, không có thì đứng trước TV 2 ô
    const tvN = an_frontN(it), seats = an_L.items.filter((i) => ['sofa', 'hoopChair', 'beanbag', 'bench'].includes(i.type) && Math.hypot(i.wx + i.w / 2 - cx, i.wy + i.d / 2 - cy) < 6)
    const seat = seats.sort((p, q) => Math.hypot(p.wx - cx, p.wy - cy) - Math.hypot(q.wx - cx, q.wy - cy))[sc.slot % Math.max(1, seats.length)]
    if (seat) { sc.tx = seat.wx + seat.w / 2 + (seat.type === 'sofa' ? lat * 0.8 * (seat.w >= seat.d ? 1 : 0) : 0); sc.ty = seat.wy + seat.d / 2 + (seat.type === 'sofa' ? lat * 0.8 * (seat.w >= seat.d ? 0 : 1) : 0); sc.seatH = seat.type === 'beanbag' ? 0.2 : seat.type === 'hoopChair' ? 0.5 : 0.42; sc.sitOn = seat }
    else { sc.tx = cx + tvN[0] * 2 + lat * tvN[1]; sc.ty = cy + tvN[1] * 2 + lat * tvN[0] }
    sc.lx = cx - sc.tx; sc.ly = cy - sc.ty; an_tvUse(it, sc.game = an_rand(r) < 0.45 ? 'game' : 'movie')
  } else if (sc.kind === 'pool') { // bida: 2 người, đứng 2 đầu bàn
    const alongX = it.w >= it.d, s0 = sc.slot ? 1 : -1
    sc.tx = alongX ? cx + s0 * (it.w / 2 + 0.45) : cx; sc.ty = alongX ? cy : cy + s0 * (it.d / 2 + 0.45); sc.lx = cx - sc.tx; sc.ly = cy - sc.ty
    an_poolGame(it).players[sc.slot ? 1 : 0] = r
  } else if (sc.kind === 'pantry' || sc.kind === 'dine') {
    if (sc.kind === 'dine' && it.anSeats?.length) { const st = it.anSeats[(sc.slot + (r.seed & 3) * 2) % it.anSeats.length]; sc.tx = st.x; sc.ty = st.y; sc.lx = Math.sin(st.yaw); sc.ly = Math.cos(st.yaw); sc.seatH = 0.5 } // ghế bàn ăn của Design (yaw 0 = +z)
    else if (sc.kind === 'dine') { const alongX = it.w >= it.d, s0 = sc.slot ? 1 : -1; sc.tx = cx + (alongX ? lat * 0.6 : s0 * (it.w / 2 + 0.35)); sc.ty = cy + (alongX ? s0 * (it.d / 2 + 0.35) : lat * 0.6); sc.lx = cx - sc.tx; sc.ly = cy - sc.ty; sc.seatH = 0.46 }
    else { const f = an_front(it, r.room); sc.tx = f.x; sc.ty = f.y; sc.S = { x: f.mx, y: f.my }; sc.lx = -f.dx; sc.ly = -f.dy }
  } else if (sc.kind === 'booth') { sc.tx = cx; sc.ty = cy; const f = an_front(it, r.room); sc.lx = -f.dx; sc.ly = -f.dy; sc.door = it } // vào trong buồng
  else if (sc.kind === 'game') { // 2 người đứng 2 cạnh dài đối diện nhau
    const alongX = it.w >= it.d, s0 = sc.slot ? 1 : -1
    sc.tx = alongX ? cx : cx + s0 * (it.w / 2 + 0.42); sc.ty = alongX ? cy + s0 * (it.d / 2 + 0.42) : cy
    sc.lx = cx - sc.tx; sc.ly = cy - sc.ty; sc.alongX = alongX
  } else {
    const f = an_front(it, r.room), side = f.dx ? [0, 1] : [1, 0]
    if (sc.kind === 'seat') { // 10.17: quay đúng hướng mở của món đồ (sofa theo rot: 0 → +y, 1 → +x; ghế lười lưng ở −x → mở +x; ghế băng theo chỗ trống)
      const n = it.type === 'sofa' ? an_frontN(it) : it.type === 'beanbag' ? [1, 0] : [f.dx, f.dy], ln = [n[1], n[0]], k = it.type === 'sofa' ? lat : it.type === 'bench' ? lat * 0.8 : 0
      sc.tx = cx + ln[0] * k + n[0] * (it.type === 'beanbag' ? 0.05 : 0.1); sc.ty = cy + ln[1] * k + n[1] * (it.type === 'beanbag' ? 0.05 : 0.1)
      sc.lx = n[0]; sc.ly = n[1]; sc.seatH = { beanbag: 0.2, bench: 0.45, hoopChair: 0.66, barStool: 0.78 }[it.type] ?? 0.42 // hông (đv thế giới): ghế lười lún thấp, ghế cao 0,78
      if (it.type === 'hoopChair' || it.type === 'barStool') { sc.tx = cx; sc.ty = cy }
    }
    else { sc.tx = f.x + side[0] * lat * (sc.kind === 'bar' ? 1 : 0.8); sc.ty = f.y + side[1] * lat * (sc.kind === 'bar' ? 1 : 0.8); sc.S = { x: f.mx + side[0] * lat * 0.8, y: f.my + side[1] * lat * 0.8 } }
    if (sc.kind !== 'seat') { sc.lx = -f.dx; sc.ly = -f.dy }
  }
  // chỗ đứng (không phải ngồi/vào trong đồ) mà rơi vào ô chặn (vd. trước TV là bàn bida) → ô trống gần nhất
  if (an_grid && !sc.seatH && sc.kind !== 'booth' && an_blocked(sc.tx, sc.ty)) { const f = an_nearFree(sc.tx, sc.ty, r.x, r.y); if (f) { sc.tx = f.x; sc.ty = f.y } }
  sc.dur = ({ game: 12000, pool: 30000, tv: 15000, dine: 9000 }[sc.kind] ?? 7000) + an_rand(r) * 8000
}
/** Pháp tuyến mặt trước của đồ treo/đứng theo rot (0 → +y, 1 → +x). */
function an_frontN(it) { const f = (it.facing ?? 1) < 0 ? -1 : 1; return it.rot % 2 ? [f, 0] : [0, f] }
// ---- 10.18 TV: chế độ theo việc thật (họp → slides/meeting, xem → movie/game, không ai dùng 30 s → off) ----
const an_tvState = new Map()
function an_tvUse(it, mode) { const s = an_tvState.get(it.id) ?? {}; s.mode = mode; s.at = an_clock; an_tvState.set(it.id, s) }
function an_tvMode(it) {
  if (an_meetSet?.size && [...an_meetSet].some((id) => an_rec.get(id)?.room === it.room) && an_L.items.some((m) => m.type === 'meeting' && m.room === it.room && Math.hypot(m.wx - it.wx, m.wy - it.wy) < 6))
    return Math.floor(an_clock / 20000) % 2 ? 'meeting' : 'slides'
  const s = an_tvState.get(it.id)
  for (const r of an_rec.values()) if (r.sc?.k === 'visit' && r.sc.kind === 'tv' && r.sc.item === it) { if (s) s.at = an_clock; return s?.mode ?? 'movie' }
  return s && an_clock - s.at < 30000 ? s.mode : 'off'
}
// ---- 10.18 bida: 1 ván/bàn, 2 người luân phiên; bi: ma sát + nảy thành + va chạm đàn hồi đơn giản (toạ độ ô trên mặt bàn) ----
const an_pool = new Map()
function an_poolGame(it) {
  let G = an_pool.get(it.id)
  if (!G) {
    const cx = it.wx + it.w / 2, cy = it.wy + it.d / 2, alongX = it.w >= it.d, L = (alongX ? it.w : it.d) * 0.28, balls = []
    const P = (u, v) => ({ x: cx + (alongX ? u : v), y: cy + (alongX ? v : u), vx: 0, vy: 0 })
    balls.push(P(-L, 0)) // bi cái
    for (let row = 0, k = 0; row < 4; row++) for (let j = 0; j <= row; j++, k++) balls.push(P(L * 0.5 + row * 0.075, (j - row / 2) * 0.085))
    an_pool.set(it.id, G = { balls, players: [null, null], turn: 0, phase: 'aim', t: 0, x0: it.wx + 0.12, x1: it.wx + it.w - 0.12, y0: it.wy + 0.12, y1: it.wy + it.d - 0.12, item: it })
  }
  return G
}
function an_poolStep(G, s) {
  const B = G.balls, R = G.R ?? 0.04
  let moving = false
  for (const b of B) {
    b.x += b.vx * s; b.y += b.vy * s
    const f = Math.exp(-1.1 * s); b.vx *= f; b.vy *= f
    if (b.x < G.x0 + R) { b.x = G.x0 + R; b.vx = Math.abs(b.vx) * 0.8 } else if (b.x > G.x1 - R) { b.x = G.x1 - R; b.vx = -Math.abs(b.vx) * 0.8 }
    if (b.y < G.y0 + R) { b.y = G.y0 + R; b.vy = Math.abs(b.vy) * 0.8 } else if (b.y > G.y1 - R) { b.y = G.y1 - R; b.vy = -Math.abs(b.vy) * 0.8 }
    if (Math.hypot(b.vx, b.vy) < 0.02) b.vx = b.vy = 0; else moving = true
  }
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    const a = B[i], b = B[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy)
    if (d > 0 && d < 2 * R) {
      const nx = dx / d, ny = dy / d, rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny, o = (2 * R - d) / 2
      a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o
      if (rel > 0) { a.vx -= rel * nx; a.vy -= rel * ny; b.vx += rel * nx; b.vy += rel * ny; if (rel > 0.3) an_sfx('clack', a.x, a.y, 24, Math.min(0.6, rel * 0.3)) }
    }
  }
  return moving
}
/** Cửa đồ đạc (cửa kính, phone booth): mở ≥ 0,7 s; tiếng cửa khi bắt đầu mở. */
function an_openDoor(it) {
  const st = an_item(it.id)
  if (!(st.door > an_clock)) an_sfx('door', it.wx + it.w / 2, it.wy + it.d / 2, 30, 0.35)
  st.door = an_clock + 700
}
function an_visit(r, sc, p) {
  const a = an_amap.get(r.id)
  if (sc.ph !== 'back' && (a?.state === 'working' || a?.state === 'blocked' || an_meetSet?.has(r.id))) { an_phase(sc, 'back'); an_goto(r, sc, null) }
  if (sc.door && (sc.ph === 'go' || sc.ph === 'back') && Math.hypot(r.x - sc.tx, r.y - sc.ty) < 1.1) an_openDoor(sc.door)
  if (sc.ph === 'go') { if (an_arrived(r) && r.v < 0.05 && !r.queued) an_phase(sc, 'stay'); if (r.queued && an_arrived(r)) { p.act = 'stand'; p.arms = 'fold'; an_look(r, sc.tx - r.x, sc.ty - r.y) } return false }
  if (sc.ph === 'stay') {
    an_look(r, sc.lx, sc.ly)
    const K = sc.kind, it = sc.item
    if (K === 'seat') {
      p.act = 'sit'; p.seatH = sc.seatH; if (it.type === 'hoopChair') p.chairRot = Math.sin(an_clock / 1400 + r.seed) * 0.12 // ghế vòng đung đưa
      r.leanT = it.type === 'beanbag' ? -0.35 : it.type === 'barStool' ? 0.05 : -0.22; p.expr = r.pb.i < 0.3 ? 'tired' : 'happy'
      if (sc.phone) { p.arms = 'phone'; p.holding = 'phone'; p.look = 'phone'; p.armT = (an_clock / 800) % 1 } else { p.arms = 'idle'; p.look = 'side' }
    } else if (K === 'window') { p.act = 'stand'; p.arms = r.pb.i > 0.5 ? 'fold' : 'idle'; p.look = 'up'; p.expr = 'neutral' }
    else if (K === 'booth') { p.act = 'stand'; p.arms = 'phone'; p.holding = 'phone'; p.talk = Math.sin(sc.pt / 900) > -0.3; p.look = 'side'; p.armT = (an_clock / 800) % 1 }
    else if (K === 'bar') { // quầy café: rót (contact: máy rung + hơi + tiếng rót) rồi nhâm nhi đứng
      p.act = 'stand'
      if (an_hitP(sc, 300)) { r.holding = 'cup'; an_contact('pour', { x: sc.S.x, y: sc.S.y, z: an_ITH[it.type] ?? 30 }, it, 0.3, 'pour', 0.6) }
      if (sc.pt < 300) { p.arms = 'raise'; an_chest.x = r.x; an_chest.y = r.y; an_reach(r, an_chest, sc.S, an_eout(sc.pt / 300), 20, an_ITH[it.type] ?? 30) }
      else { p.arms = 'cup'; p.holding = 'cup'; p.armT = Math.max(0, Math.sin(sc.pt / 900)); p.expr = 'happy' }
    } else if (K === 'game') { // bi lắc/bóng bàn: 2 tay trên tay cầm, xoay nhanh, bóng đập (contact nhỏ: bàn rung + tiếng)
      p.act = 'stand'; p.expr = r.pb.i > 0.6 ? 'laugh' : 'focus'
      const cx = it.wx + it.w / 2, cy = it.wy + it.d / 2, e = an_clamp((sc.pt) / 250, 0, 1), w = Math.sin(an_clock / 70 + r.seed) * 0.06
      const ex = sc.alongX ? 0 : (r.x > cx ? 1 : -1) * it.w / 2 * 0.85, ey = sc.alongX ? (r.y > cy ? 1 : -1) * it.d / 2 * 0.85 : 0, z = an_ITH[it.type] ?? 28
      const ax = sc.alongX ? 0.28 : 0, ay = sc.alongX ? 0 : 0.28
      an_hands(r, p, cx + ex + ax + w * ax, cy + ey + ay + w * ay, z + 2 * e, cx + ex - ax - w * ax, cy + ey - ay - w * ay, z + 2 * e)
      p.arms = 'type'; p.armT = (an_clock / 70) % 1; r.leanT = 0.15
      sc.ballT = (sc.ballT ?? 600) - (an_clock - (sc.lastT ?? an_clock)); sc.lastT = an_clock
      if (sc.slot === 0 && sc.ballT <= 0) { sc.ballT = 350 + an_rand(r) * 900; an_contact('table', { x: cx, y: cy, z }, it, 0.15, 'tap', 0.4) }
    } else if (K === 'tv') { // xem TV: ngồi (nếu có ghế) nhìn TV; game → cầm tay cầm, nhún theo
      p.act = sc.sitOn ? 'sit' : 'stand'; p.seatH = sc.seatH ?? null; p.look = 'side'; r.leanT = sc.sitOn ? -0.2 : 0
      if (sc.game === 'game') { p.arms = 'phone'; p.holding = 'pad'; p.armT = (an_clock / 160) % 1; p.expr = r.pb.i > 0.5 ? 'laugh' : 'focus' } else { p.arms = 'idle'; p.expr = 'happy' }
    } else if (K === 'pool') { // bida: người tới lượt đi tới bi cái, cúi ngắm, kéo cơ (anticipation) → đánh (contact: bi lăn + "cạch")
      const G = an_poolGame(it), me = sc.slot ? 1 : 0, cue = G.balls[0]
      if (G.turn !== me || G.phase === 'roll') {
        // chờ lượt: đứng phía bên kia bàn so với chỗ người đánh (không chắn đường, không đứng trùng chỗ)
        if (G.spot && G.turn !== me && sc.waitFor !== G.spot) {
          sc.waitFor = G.spot
          const tb = G.item, cx = tb.wx + tb.w / 2, cy = tb.wy + tb.d / 2, vx = cx - G.spot.x, vy = cy - G.spot.y, vd = Math.hypot(vx, vy) || 1
          const ex = Math.abs(vx / vd) * tb.w / 2 > Math.abs(vy / vd) * tb.d / 2 ? tb.w / 2 / Math.abs(vx / vd) : tb.d / 2 / Math.abs(vy / vd) // tâm → mép bàn theo hướng đó
          let wx = cx + vx / vd * (ex + 0.6), wy = cy + vy / vd * (ex + 0.6)
          if (an_grid && an_blocked(wx, wy)) { const f = an_nearFree(wx, wy, r.x, r.y); if (f) { wx = f.x; wy = f.y } }
          if (Math.hypot(wx - r.x, wy - r.y) > 0.3) an_goto(r, sc, wx, wy)
        }
        if (r.moving) return false
        p.act = 'stand'; p.arms = 'fold'; p.look = 'side'; an_look(r, cue.x - r.x, cue.y - r.y)
      }
      else {
        const tgt = G.balls.find((b, i) => i > 0 && b.x > G.x0 && b.x < G.x1) ?? G.balls[1], dx = tgt.x - cue.x, dy = tgt.y - cue.y, d = Math.hypot(dx, dy) || 1
        // chỗ đứng: lùi từ bi cái ngược hướng đánh tới khi RA NGOÀI mép bàn 0,35 (không đứng trên mặt nỉ)
        const tb = G.item, inT = (x, y) => x > tb.wx - 0.35 && x < tb.wx + tb.w + 0.35 && y > tb.wy - 0.35 && y < tb.wy + tb.d + 0.35
        let tt = 0.55; while (tt < 3 && inT(cue.x - dx / d * tt, cue.y - dy / d * tt)) tt += 0.05
        const sx = cue.x - dx / d * tt, sy = cue.y - dy / d * tt
        if (G.phase === 'aim' && !(G.spot && Math.hypot(G.spot.x - sx, G.spot.y - sy) < 0.05)) G.spot = { x: sx, y: sy } // người chờ né chỗ này
        if (Math.hypot(sc.tx - sx, sc.ty - sy) > 0.05 && G.phase === 'aim' && !sc.walked) { an_goto(r, sc, sx, sy); sc.walked = true; G.t = 0 }
        if (r.moving) return false
        an_look(r, dx, dy); p.act = 'stand'; r.leanT = 0.55; p.look = 'down'; p.expr = 'focus'
        G.t += Math.max(0, sc.pt - sc.ppt)
        const pull = G.t < 900 ? 0 : G.t < 1300 ? an_eout((G.t - 900) / 400) : Math.max(0, 1 - (G.t - 1300) / 70) // ngắm → kéo cơ → thúc
        // tay theo THÂN (không theo bi cái: bi xa → tay sau rơi vào giữa người): tay đỡ trên mép bàn trước mặt ≤ 0,5 ô,
        // tay cầm cơ cạnh hông phải, kéo lùi khi lấy đà
        const fx = dx / d, fy = dy / d, rb = an_clamp(Math.hypot(cue.x - r.x, cue.y - r.y) - 0.1, 0.3, 0.5), g = 0.16 - 0.12 * pull
        an_hands(r, p, r.x + fx * rb, r.y + fy * rb, 27, r.x + fx * g - fy * 0.3, r.y + fy * g + fx * 0.3, 18); p.arms = 'point'; p.holding = 'cue'
        if (G.t >= 1370 && G.phase === 'aim') { // contact: đầu cơ chạm bi cái — cùng frame: bi lăn + vòng + tiếng "cạch"
          const pw = 1.4 + an_rand(r) * 1.4; cue.vx = dx / d * pw; cue.vy = dy / d * pw; G.phase = 'roll'
          an_contact('tap', { x: cue.x, y: cue.y, z: 24 }, null, 0.3, 'clack', 0.8); an_log('cue')
        }
      }
    } else if (K === 'pantry') { // tủ lạnh: mở cửa lấy đồ; lò vi sóng: cho vào, chờ 4 s, "ting"; máy nước: rót
      p.act = 'stand'; const T = it.type, S = sc.S
      if (T === 'fridge') { an_item(it.id).door = an_clock + 600; p.arms = 'raise'; an_hand1(r, p, S.x, S.y, 34); if (an_hitP(sc, 500)) { r.holding = 'cup'; an_contact('shelf', { x: S.x, y: S.y, z: 34 }, it, 0.2, 'fridge', 0.5) } if (sc.pt > 1600) { p.arms = 'cup'; p.holding = 'cup' } }
      else if (T === 'microwave') {
        const st = an_item(it.id)
        if (sc.pt < 500) { p.arms = 'raise'; an_hand1(r, p, S.x, S.y, 30); if (an_hitP(sc, 450)) an_contact('shelf', { x: S.x, y: S.y, z: 30 }, it, 0.15, 'tap', 0.4) }
        else if (sc.pt < 4500) { st.cook = an_clock + 200; p.arms = 'fold'; p.look = 'side' } // đèn trong lò sáng (fx.on), chờ
        else { if (an_hitP(sc, 4500)) { an_contact('pop', { x: S.x, y: S.y, z: 34 }, it, 0.1, 'ding', 0.7); r.holding = 'food' } p.arms = 'carry'; p.holding = 'food' }
        if (sc.pt > 5500 && !sc.dineNext) { sc.dineNext = true; const t = an_L.items.find((i) => i.type === 'diningTable' && i.room === it.room); if (t) { an_phase(sc, 'back'); an_goto(r, sc, null); an_enqueue(r, { k: 'visit', kind: 'dine', item: t, slot: an_rand(r) < 0.5 ? 0 : 1 }) } }
      } else { p.arms = 'raise'; an_hand1(r, p, S.x, S.y, 26); if (an_hitP(sc, 400)) { r.holding = 'cup'; an_contact('pour', { x: S.x, y: S.y, z: 26 }, it, 0.2, 'pour', 0.6) } if (sc.pt > 1500) { p.arms = 'cup'; p.holding = 'cup'; p.armT = Math.max(0, Math.sin(sc.pt / 900)) } }
    } else if (K === 'dine') { p.act = 'sit'; p.seatH = sc.seatH; p.arms = 'cup'; p.holding = r.holding ?? 'food'; p.armT = Math.max(0, Math.sin(sc.pt / 700)); p.expr = 'happy'; p.look = 'down'
    } else if (K === 'board') { // bảng kính: viết (bút chạm bảng: tiếng sột)
      p.act = 'stand'; p.arms = 'write'; p.look = 'book'
      const k0 = r.kp; r.kp += 1.4 * r.pb.sp * (an_clock - (sc.lastT ?? an_clock)) / 1000; sc.lastT = an_clock
      if ((r.kp | 0) !== (k0 | 0)) an_sfx('pen', sc.S.x, sc.S.y, 50, 0.3)
      an_hand1(r, p, sc.S.x + Math.sin(r.kp * 6.283) * 0.12, sc.S.y, (an_ITH[it.type] ?? 60) + Math.cos(r.kp * 12.6) * 4)
    } else { // lấy sách: với lên kệ (contact: kệ rung + tiếng giở) rồi đứng đọc
      p.act = 'stand'
      if (!r.holding) {
        p.arms = 'raise'; an_chest.x = r.x; an_chest.y = r.y; an_reach(r, an_chest, sc.S, an_eout(an_clamp(sc.pt / 400, 0, 1)), 20, 40)
        if (an_hitP(sc, 400)) { r.holding = 'book'; an_contact('shelf', { x: sc.S.x, y: sc.S.y, z: 40 }, it, 0.4, 'page', 0.5) }
      } else {
        p.arms = 'book'; p.look = 'book'; const ph = (sc.pt / 1800) % 1; p.page = an_eio(an_clamp(ph * 5, 0, 1)); p.armT = p.page
        if (Math.floor(sc.pt / 1800) !== Math.floor(sc.ppt / 1800)) an_sfx('page', r.x, r.y, 30, 0.3)
      }
    }
    if (sc.pt > sc.dur) { an_phase(sc, 'back'); an_goto(r, sc, null) }
    return false
  }
  if (an_arrived(r)) { if (r.holding === 'book' || r.holding === 'cup') r.holding = null; return true }
  return false
}
function an_coffeeScene(r, sc, p) {
  const a = an_amap.get(r.id)
  if (sc.ph !== 'back' && (a?.state === 'working' || a?.state === 'blocked' || an_meetSet?.has(r.id))) { an_phase(sc, 'back'); an_goto(r, sc, null) }
  if (sc.ph === 'go') { if (an_arrived(r) && r.v < 0.05) an_phase(sc, 'pour'); return false }
  if (sc.ph === 'pour') {
    const M = { x: sc.spot.mx, y: sc.spot.my }
    p.act = 'stand'; an_faceTo(r, M.x, M.y); p.arms = 'raise'
    an_reach(r, an_chest, M, an_eout(an_clamp(sc.pt / 350, 0, 1)), 30, 30)
    if (an_hitP(sc, 350)) { r.holding = 'cup'; an_contact('pour', { x: M.x, y: M.y, z: 30 }, sc.item, 0.3, 'pour', 0.7) }
    if (sc.pt > 1000) an_phase(sc, 'sip')
    return false
  }
  if (sc.ph === 'sip') {
    p.act = 'stand'; p.arms = 'cup'; p.holding = 'cup'; p.armT = Math.max(0, Math.sin(sc.pt / 900)); p.expr = r.pb.i < 0.3 ? 'tired' : 'happy'
    const other = [...an_rec.values()].find((o) => o !== r && o.sc?.k === 'coffee' && o.sc.ph === 'sip')
    if (other) { an_faceTo(r, other.x, other.y); if (Math.floor(sc.pt / 1600) % 2 === (sc.slot ? 1 : 0)) { p.arms = 'talk'; p.talk = true; p.armT = (sc.pt / 300) % 1 } }
    if (sc.pt > 8000) { an_phase(sc, 'back'); an_goto(r, sc, null) }
    return false
  }
  if (an_arrived(r)) { r.holding = null; return true }
  return false
}

// ---------- 0.9 hoạt cảnh xã hội: trò chuyện (chỗ làm / pantry / lounge / gặp nhau trên đường), họp đứng, họp bàn; giao việc ----------
// Mọi loài dùng chung: chỉ đặt pose (act/arms/talk/look/holding/reach), rig.mjs lo hình theo khớp của từng rig.
const an_stacks = Array.from({ length: 16 }, () => ({ x: 0, y: 0, z: 0, yaw: 0, at: 0, until: 0 })) // chồng giấy trên bàn (fx3d vẽ)
const an_HANG = ['coffee', 'espresso', 'barCounter', 'waterDispenser', 'fridge', 'sofa', 'coffeeTable', 'diningTable', 'barTable', 'beanbag', 'arcade', 'rug', 'monstera', 'fiddleLeaf', 'snakePlant', 'planter', 'bookshelf', 'tv', 'billiards']
const an_ROUND = new Set(['coffeeTable', 'barTable', 'rug']) // đứng vòng quanh món này; món khác: đứng trước mặt món
function an_isFree(o, r) {
  return o !== r && !o.gone && !o.sc && !o.lock && !o.q.length && !o.moving && o.state !== 'working' && o.state !== 'blocked' && !an_meetSet?.has(o.id) && o.idleT > 6000
}
/** Chỗ đứng hợp lệ: ô trống, không cắt vách từ tâm nhóm, không chắn cửa (≤ 1,2 ô), không trùng đích người khác (trừ `skip`). */
function an_spotOk(x, y, cx, cy, skip) {
  if (!an_grid || an_blocked(x, y) || an_crossesWall(cx, cy, x, y)) return false
  for (const D of an_doorList) if (Math.hypot(D.cx - x, D.cy - y) < 1.2) return false
  for (const rm of an_L.rooms) if (rm.door && Math.hypot(rm.door.x - x, rm.door.y - y) < 1.2) return false
  for (const o of an_rec.values()) if (!o.gone && (!skip || !skip.includes(o)) && (Math.hypot(o.tx - x, o.ty - y) < 0.55 || Math.hypot(o.x - x, o.y - y) < 0.45)) return false
  return true
}
/** n chỗ trên vòng bán kính R quanh (cx, cy); thử 8 góc xoay, null nếu không đủ chỗ. */
function an_ring2(cx, cy, n, R, a0, mem, arc) {
  for (let t = 0; t < 8; t++) {
    const out = []
    for (let k = 0; k < n; k++) {
      const a = arc ? a0 + (k - (n - 1) / 2) * arc : a0 + t * 0.785 + k * 6.283 / n, x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R
      if (!an_spotOk(x, y, cx, cy, mem)) break
      out.push({ x, y })
    }
    if (out.length === n) return out
    if (arc) a0 += t % 2 ? -0.35 * t : 0.35 * t
  }
  return null
}
function an_newGroup(kind, mem, spots, cx, cy, r, dur) {
  return { kind, members: mem, spots, cx, cy, t: 0, last: an_clock, dur, spk: 0, swT: 1200, fr: -1, laughT: 0, over: false, started: false, nod: 0, board: null }
}
/** Đặt nhóm: chat (2–3 người: quanh bàn mình / pantry / lounge), stand (họp đứng open space, có bảng thì 1 người đứng bảng), table (bàn họp). */
function an_groupPlace(kind, mem, r, room) {
  const n = mem.length, its = an_L.items
  if (kind === 'table') {
    const all = an_L.meetingSeats(room.id), tabs = its.filter((i) => i.type === 'meeting' && i.room === room.id)
    for (const t of tabs.sort(() => an_rand(r) - 0.5)) {
      const cx = t.wx + t.w / 2, cy = t.wy + t.d / 2
      const seats = all.filter((s) => Math.abs(s.x - cx) < t.w / 2 + 1.2 && Math.abs(s.y - cy) < t.d / 2 + 1.2 && ![...an_rec.values()].some((o) => !mem.includes(o) && Math.hypot(o.tx - s.x, o.ty - s.y) < 0.3))
      if (seats.length < n) continue
      const step = seats.length / n, sp = mem.map((_, k) => seats[Math.floor(k * step)])
      const G = an_newGroup('table', mem, sp, cx, cy, r, 14000 + an_rand(r) * 12000); G.item = t; return G
    }
    return null
  }
  if (kind === 'stand') {
    const bds = its.filter((i) => (i.type === 'glassBoard' || i.type === 'whiteboard') && i.room === room.id)
    for (const b of bds) {
      const f = an_front(b, room.id)
      if (!f || !an_spotOk(f.x, f.y, f.x, f.y, mem)) continue
      const R = 1.25, ax = f.dx, ay = f.dy, cx = f.x + ax * R * 0.2, cy = f.y + ay * R * 0.2 // khán giả: cung trước bảng, quay vào người trình bày
      const rest = an_ring2(f.x, f.y, n - 1, R, Math.atan2(ay, ax), mem, 0.75)
      if (!rest) continue
      const G = an_newGroup('stand', mem, [{ x: f.x, y: f.y }, ...rest], cx, cy, r, 15000 + an_rand(r) * 10000); G.board = { x: f.mx, y: f.my, it: b }; return G
    }
    // không có bảng: vòng tròn ở chỗ trống open space (quanh thảm / bàn đứng / trước pantry)
  }
  const R = n === 2 ? 0.7 : 0.8, cands = [] // tâm cách nhau ≥ 1,4 ô: đầu to (thú) không chồng nhau
  const dk = an_desk.get(r.id)
  if (kind === 'chat' && dk && an_rand(r) < 0.4) { const K = an_kbOf(dk); cands.push([r.home.x + K.nx * 1.1, r.home.y + K.ny * 1.1]) } // ngay sau ghế mình (khu dự án)
  const hang = its.filter((i) => i.room === room.id && an_HANG.includes(i.type))
  for (let k = 0; k < 5 && hang.length; k++) {
    const it = hang[(an_rand(r) * hang.length) | 0], cx = it.wx + it.w / 2, cy = it.wy + it.d / 2
    if (an_ROUND.has(it.type)) cands.push([cx, cy, Math.min(1.2, Math.max(it.w, it.d) / 2 + 0.45)])
    else { const fn = an_frontN(it), dep = it.rot % 2 ? it.w / 2 : it.d / 2; cands.push([cx + fn[0] * (dep + 1.1), cy + fn[1] * (dep + 1.1)]) }
  }
  if (dk) { const K = an_kbOf(dk); cands.push([r.home.x + K.nx * 1.1, r.home.y + K.ny * 1.1]) }
  for (const [cx, cy, R2] of cands) {
    const sp = an_ring2(cx, cy, n, R2 ?? R, an_rand(r) * 6.283, mem)
    if (sp) return an_newGroup(kind === 'stand' ? 'stand' : 'chat', mem, sp, cx, cy, r, (kind === 'stand' ? 15000 : 8000) + an_rand(r) * 9000)
  }
  return null
}
/** Rảnh lâu: rủ 1–2 người rảnh gần đó trò chuyện, hoặc (≥ 3 người) họp đứng / họp bàn. */
function an_groupStart(r, room) {
  const free = []
  for (const o of an_rec.values()) if (o.room === r.room && an_isFree(o, r) && Math.hypot(o.x - r.x, o.y - r.y) < 14) free.push(o)
  if (!free.length) return false
  free.sort((a, b) => Math.hypot(a.x - r.x, a.y - r.y) - Math.hypot(b.x - r.x, b.y - r.y))
  const meet = free.length >= 2 && an_rand(r) < 0.35, kind = meet ? (an_rand(r) < 0.5 ? 'table' : 'stand') : 'chat'
  const n = meet ? Math.min(free.length, 2 + ((an_rand(r) * 3) | 0)) : free.length >= 2 && an_rand(r) < 0.4 ? 2 : 1
  const mem = [r, ...free.slice(0, n)]
  const G = an_groupPlace(kind, mem, r, room) ?? (meet ? an_groupPlace('stand', mem, r, room) ?? an_groupPlace('chat', mem.slice(0, 3), r, room) : null)
  if (!G) return false
  G.members.forEach((m, i) => { m.idleT = -8000 - an_rand(m) * 15000; an_enqueue(m, { k: 'group', G, i }) })
  return true
}
/** Hai người đi ngang nhau (đang đi chơi/café/về chỗ, không phải việc do tin nhắn) → dừng tán gẫu 2,5–5 s rồi đi tiếp. */
function an_hallOk(r) {
  const sc = r.sc
  return sc && (sc.k === 'visit' || sc.k === 'coffee' || sc.k === 'walk') && (sc.ph === 'go' || sc.ph === 'back') && r.moving && r.v > 0.4 &&
    !(r.hallAt > an_clock - 45000) && r.state !== 'working' && r.state !== 'blocked' && !an_meetSet?.has(r.id)
}
function an_hallCheck() {
  for (const a of an_rec.values()) {
    if (a.gone || !an_hallOk(a)) continue
    for (const b of an_rec.values()) {
      if (b === a || b.gone || b.room !== a.room || String(b.id) < String(a.id) || !an_hallOk(b)) continue
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy)
      if (d > 1.4 || d < 0.5) continue
      const la = Math.hypot(a.lx, a.ly) || 1, lb = Math.hypot(b.lx, b.ly) || 1
      if ((a.lx * dx + a.ly * dy) / (la * d) < 0.5 || -(b.lx * dx + b.ly * dy) / (lb * d) < 0.5) continue // đi về phía nhau
      a.hallAt = b.hallAt = an_clock // mỗi lần gặp chỉ xét 1 lần
      if (an_rand(a) > 0.5) continue
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, ux = dx / d, uy = dy / d
      const sp = [{ x: mx - ux * 0.7, y: my - uy * 0.7 }, { x: mx + ux * 0.7, y: my + uy * 0.7 }] // đầu thú to: cách 1,4 ô
      if (!sp.every((q) => an_spotOk(q.x, q.y, mx, my, [a, b]))) continue
      const G = an_newGroup('hall', [a, b], sp, mx, my, a, 2500 + an_rand(a) * 2500)
      an_start(a, { k: 'group', G, i: 0, resume: a.sc }); an_start(b, { k: 'group', G, i: 1, resume: b.sc })
      an_log('hall')
      break
    }
  }
}
/** Một bước nhóm (1 lần/frame): đồng hồ, lượt nói (đổi người nói 1,5–4 s), cười tập thể, kết thúc. */
function an_groupTick(G) {
  const ms = an_clock - G.last; G.last = an_clock
  let here = 0
  for (const m of G.members) if (m.sc?.G === G && m.sc.ph === 'stay') here++
  if (here >= 2) G.started = true
  if (!G.started) { if ((G.wait = (G.wait ?? 0) + ms) > 30000) G.over = true; return }
  if (here < 2) { G.over = true; return }
  G.t += ms; G.swT -= ms
  if (G.t > G.dur) { G.over = true; return }
  if (G.swT <= 0) {
    const lead = G.members[0], ks = G.members.map((m, i) => i).filter((i) => i !== G.spk && G.members[i].sc?.G === G && G.members[i].sc.ph === 'stay')
    if (G.kind === 'stand' && G.board && an_rand(lead) < 0.45 && G.spk !== 0) ks.splice(0, ks.length, 0) // người đứng bảng nói nhiều hơn
    if (ks.length) G.spk = ks[(an_rand(lead) * ks.length) | 0]
    G.swT = 1500 + an_rand(lead) * 2500
    if (an_rand(lead) < (G.kind === 'table' || G.kind === 'stand' ? 0.15 : 0.35)) { G.laughT = an_clock + 900; const s = G.members[G.spk]; an_sfx('chat', s.x, s.y, 40, 0.15) }
    G.nod = an_clock
  }
}
function an_groupScene(r, sc, p) {
  const G = sc.G, a = an_amap.get(r.id)
  const busy = a?.state === 'working' || a?.state === 'blocked' || (an_meetSet?.has(r.id) && G.kind !== 'table')
  if (sc.ph !== 'back' && (busy || G.over)) {
    if (sc.resume) { r.sc = sc.resume; r.pgx = NaN; return false } // gặp trên đường: đi tiếp việc cũ
    an_phase(sc, 'back'); an_goto(r, sc, null); return false
  }
  if (sc.ph === 'back') return an_arrived(r)
  if (sc.ph === 'go') { if ((an_arrived(r) && r.v < 0.05) || sc.pt > 25000 || (sc.resume && sc.pt > 4000)) an_phase(sc, 'stay'); else return false }
  if (G.fr !== an_frame) { G.fr = an_frame; an_groupTick(G) }
  const me = sc.i, spk = G.members[G.spk], talking = spk === r && G.started
  p.act = G.kind === 'table' ? 'sit' : 'stand'; p.reach = p.reach2 = null
  // hướng: người nói nhìn vào nhóm; người nghe quay về người nói (ngồi bàn họp: nửa về tâm bàn, nửa về người nói)
  if (talking || !spk || spk === r) { if (G.members.length === 2) { const o = G.members[1 - me]; an_faceTo(r, o.x, o.y) } else an_faceTo(r, G.cx, G.cy) }
  else if (G.kind === 'table') an_faceTo(r, G.cx * 0.4 + spk.x * 0.6, G.cy * 0.4 + spk.y * 0.6)
  else an_faceTo(r, spk.x, spk.y)
  if (G.kind === 'stand' && G.board && me === 0) { // người đứng bảng: viết khi nói, quay ra khán giả khi nghe
    if (talking && Math.floor(G.t / 2600) % 2 === 0) {
      an_faceTo(r, G.board.x, G.board.y); p.arms = 'write'; p.look = 'book'
      const k0 = r.kp; r.kp += 1.4 * r.pb.sp * (an_clock - (sc.lastT ?? an_clock)) / 1000; sc.lastT = an_clock
      if ((r.kp | 0) !== (k0 | 0)) an_sfx('pen', G.board.x, G.board.y, 50, 0.25)
      an_hand1(r, p, G.board.x + Math.sin(r.kp * 6.283) * 0.12, G.board.y, (an_ITH[G.board.it.type] ?? 60) + Math.cos(r.kp * 12.6) * 4)
      return false
    }
    sc.lastT = an_clock
    if (talking) { p.arms = 'point'; p.talk = true; p.expr = 'focus'; return false }
  }
  if (talking) { p.arms = 'talk'; p.talk = true; p.armT = (an_clock / 300 + me * 0.3) % 1; p.expr = G.laughT > an_clock ? 'laugh' : r.pb.i > 0.6 ? 'happy' : r.expr; r.leanT = 0.05 * Math.sin(an_clock / 400) }
  else {
    p.arms = G.kind === 'stand' && (r.seed & 1) ? 'fold' : 'idle'; p.look = G.kind === 'table' ? null : 'side'
    p.expr = G.laughT > an_clock ? 'laugh' : 'happy'
    const k = (an_clock - G.nod) / 1000 // gật đầu 2 nhịp sau mỗi lần đổi người nói, lệch pha theo người
    if (k > 0.2 + (r.seed & 3) * 0.1 && k < 1.2 + (r.seed & 3) * 0.1) r.leanT = 0.12 * Math.max(0, Math.sin((k - (r.seed & 3) * 0.1) * 12.6))
    if (G.laughT - an_clock > 860) r.sqv += 0.6 // cười: nảy nhẹ
  }
  return false
}
/** Giao việc 0.9: chọn kiểu theo loại tin + id tin (tất định). Cùng phòng: đưa tài liệu / bê chồng giấy đặt lên bàn / nhắn tin / gọi điện; khác phòng: thư bay / nhắn / gọi. */
function an_assignKind(m, same, B) {
  const v = an_hash(String(m.id ?? m.at ?? '')) % 4
  if (same) return v === 1 && an_desk.get(B.id) && (m.type === 'dispatch' || m.type === 'handoff') ? 'stack' : v === 2 ? 'text' : v === 3 ? 'call' : 'give'
  return v === 1 ? 'text' : v === 2 ? 'call' : 'mail'
}
function an_stackPut(P, yaw) {
  let k = an_stacks.find((s) => !(s.until > an_clock)) ?? an_stacks.reduce((a, b) => (a.until < b.until ? a : b))
  k.x = P.x; k.y = P.y; k.z = P.z; k.yaw = yaw; k.at = an_clock; k.until = an_clock + 60000
}
function an_stackScene(r, sc, p) {
  const b = sc.b
  if (an_rec.get(b.id) !== b) { r.holding = null; return true }
  const bp = b.pose
  if (sc.ph === 'go') { p.holding = r.holding = 'stack'; p.arms = 'carry'; if (an_arrived(r) && r.v < 0.05) an_phase(sc, 'put'); return false }
  if (sc.ph === 'back') return an_arrived(r)
  p.act = 'stand'
  if (sc.ph === 'put') {
    an_faceTo(r, sc.P.x, sc.P.y)
    const k = an_eio(an_clamp(sc.pt / 520, 0, 1)), z = 30 + (sc.P.z + 3 - 30) * k
    p.holding = r.holding
    if (r.holding) { an_hands(r, p, sc.P.x + sc.rx * 0.11, sc.P.y + sc.ry * 0.11, z, sc.P.x - sc.rx * 0.11, sc.P.y - sc.ry * 0.11, z); p.arms = 'carry'; r.leanT = 0.3 * k }
    if (an_hitP(sc, 520)) { r.holding = p.holding = null; an_stackPut(sc.P, -Math.atan2(sc.ry, sc.rx)); an_contact('give', { x: sc.P.x, y: sc.P.y, z: sc.P.z }, an_desk.get(b.id), 0.25, 'paper-rustle', 0.6); b.sqv += 1.5; an_log('stack') }
    bp.look = 'down'
    if (sc.pt > 800) an_phase(sc, 'talk')
    return false
  }
  // talk: chỉ vào chồng giấy rồi dặn dò; người nhận quay sang nghe
  an_faceTo(r, b.x, b.y); an_faceTo(b, r.x, r.y); bp.reach = bp.reach2 = null; bp.arms = 'idle'; bp.look = 'side'; bp.expr = sc.pt < 600 ? 'shock' : 'neutral'
  if (sc.pt < 800) { p.arms = 'point'; r.P.dx = sc.P.x - r.x; r.P.dy = sc.P.y - r.y; p.point = r.P } else { p.arms = 'talk'; p.talk = true; p.armT = (sc.pt / 300) % 1 }
  if (sc.pt > 2000) { b.lock = null; an_phase(sc, 'back'); an_goto(r, sc, null) }
  return false
}
function an_textScene(r, sc, p) {
  const b = sc.b, u = sc.u
  p.arms = 'phone'; p.holding = 'phone'; p.look = 'phone'; p.reach = p.reach2 = null; p.armT = (u / 90) % 1
  if (u < 1600 && Math.floor(u / 160) !== Math.floor(sc.pu / 160)) an_sfx('typing', r.x, r.y, 30, 0.08)
  if (an_hit(sc, 1700)) {
    const ml = an_mail.find((x) => !x.on)
    if (ml && an_rec.get(b.id) === b) { ml.on = true; ml.ping = true; ml.ax = r.x; ml.ay = r.y; ml.bx = b.x; ml.by = b.y; ml.to = b; ml.door = null; ml.dur = 600 + Math.hypot(b.x - r.x, b.y - r.y) * 40; ml.t0 = an_clock; ml.icon = '💬' }
    an_sfx('swish', r.x, r.y, 40, 0.3); an_log('text')
  }
  if (u > 1700) { p.expr = 'smug'; p.armT = 0 }
  return u >= 2500
}
function an_callScene(r, sc, p) {
  const b = sc.b, u = sc.u, ok = an_rec.get(b.id) === b
  p.holding = 'phone'; p.reach = p.reach2 = null
  if (u < 1300) { // bấm số → áp tai → chuông bên kia
    if (u < 500) { p.arms = 'phone'; p.look = 'phone' } else { p.arms = 'call'; p.look = 'side' }
    if (an_hit(sc, 500) && ok) { an_sfx('ring', b.x, b.y, 40, 0.35); an_ring(b.x, b.y, 62, 3, 4, 26, 700, '#ffd36b', false); if (!b.sc && !b.lock) b.lock = sc; an_log('call') }
    return false
  }
  const T = u - 1300, turn = Math.floor(T / 1700) % 2 // 0: người gọi nói, 1: người nghe nói
  p.arms = 'call'; p.look = 'side'; p.talk = turn === 0; if (turn === 0) r.leanT = 0.05 * Math.sin(an_clock / 350)
  if (Math.floor(T / 1700) !== Math.floor((T - (sc.u - sc.pu)) / 1700)) an_sfx('chat', turn ? b.x : r.x, turn ? b.y : r.y, 40, 0.12)
  if (ok && b.lock === sc) { const bp = b.pose; bp.arms = 'call'; bp.holding = 'phone'; bp.reach = bp.reach2 = null; bp.look = 'side'; bp.talk = turn === 1; if (T < 500) bp.expr = 'shock' }
  if (T > sc.dur) { if (b.lock === sc) b.lock = null; return true }
  return false
}

// ---------- vòng chính ----------
let an_persSync = false
function animStep(now, dt, L, meeting) {
  if (!an_persSync) { // Design PERSONALITIES[i].intensity ghi đè cường độ mặc định của Animation
    an_persSync = true
    try { if (typeof PERSONALITIES !== 'undefined') for (const q of PERSONALITIES) if (an_PB[q.id] && typeof q.intensity === 'number') an_PB[q.id].i = q.intensity } catch {}
  }
  const ms = an_clamp(dt || 0, 0, 100), s = ms / 1000
  an_clock += ms; an_frame++; an_meetSet = meeting
  if (L !== an_L) {
    an_L = L; an_anch.clear(); an_desk.clear(); an_meet.clear(); an_coffee.clear(); an_buildGrid(L)
    for (const it of L.items) {
      if (it.type === 'desk' && it.agent) an_desk.set(it.agent, it)
      else if (it.type === 'meeting' && !an_meet.has(it.room)) an_meet.set(it.room, it)
      else if (it.type === 'coffee' && !an_coffee.has(it.room)) an_coffee.set(it.room, it)
    }
  }
  { const [dk, wm] = an_darkness(now); an_level = Math.min(1, dk + wm * 0.5); an_lampOn = Math.min(1, dk * 1.2 + wm * 0.6) } // 10.11
  const d = new Date(now); an_clk.h = d.getHours(); an_clk.m = d.getMinutes(); an_clk.s = d.getSeconds() + d.getMilliseconds() / 1000
  an_amap.clear()
  const agents = office?.live?.agents ?? []
  for (const a of agents) an_amap.set(a.id, a)

  // 1. vị trí + tư thế nền
  for (const room of L.rooms) {
    const seats = L.meetingSeats(room.id)
    let k = 0, j = 0
    for (const id of room.members) {
      const a = an_amap.get(id), home = L.seat(id)
      if (!a || !home) continue
      const ms2 = meeting.has(id) && k < seats.length ? seats[k++] : null
      an_update(id, a, home, ms2, room, ms, s, L)
      j = 0
      for (const sub of agents) {
        if (sub.parent !== id) continue
        // 10.8: subagent có bàn riêng (L.seat) như agent thường; xong việc → rảnh rỗi như agent khác (worker giữ nó khi cha còn chạy). Chưa có bàn → đứng cạnh bàn sếp (cũ)
        const seat = L.seat(sub.id)
        if (seat) an_update(sub.id, sub, seat, null, room, ms, s, L)
        else if (j < 4) an_update(sub.id, sub, L.subSpot(id, j++), null, room, ms, s, L)
      }
    }
  }
  for (const [id, r] of an_rec) if (r.seen !== an_frame) { an_rec.delete(id); for (const o of an_rec.values()) if (r.sc && o.lock === r.sc) o.lock = null }

  an_separate()

  // 2. tin nhắn mới (không phát cho tin có sẵn lúc mở file)
  const msgs = office?.live?.messages ?? []
  if (office?.live) {
    if (an_seen.size > 400) { an_seen.clear(); for (const m of msgs) an_seen.add(m.id) }
    for (const m of msgs) if (!an_seen.has(m.id)) {
      an_seen.add(m.id)
      if (!an_ready) an_old.add(m.id)
      else if (now - m.at < 30000) an_onMsg(m)
    }
  }

  // 3. hoạt cảnh (sau tư thế nền để ghi đè được cả tư thế đối tác trong cùng frame)
  for (const r of an_rec.values()) {
    if (!r.sc && !r.lock && r.q.length) {
      const sc = r.q[0]
      if ((sc.k === 'give' || sc.k === 'tap' || sc.k === 'stack') && (sc.b.sc || sc.b.lock || sc.b.moving)) {
        if (an_clock - sc.at > 20000) r.q.shift() // ponytail: đối tác bận quá lâu → bỏ
      } else { r.q.shift(); an_start(r, sc) }
    }
    if (r.sc && an_scene(r, r.sc, ms)) { if (r.sc.b?.lock === r.sc) r.sc.b.lock = null; r.sc = null; r.leanT = 0 }
    if (r.phoneUntil > an_clock && !r.sc && !r.lock) { // 0.9: tin nhắn tới → rút điện thoại ra đọc (ngồi làm việc cũng vậy)
      const p = r.pose; p.arms = 'phone'; p.holding = 'phone'; p.look = 'phone'; p.reach = p.reach2 = null; p.armT = (an_clock / 700) % 1
      if (an_clock > r.phoneUntil - 1300) p.expr = r.pb.i > 0.5 ? 'happy' : 'neutral'
    }
  }
  if (an_frame % 6 === 0) an_hallCheck()

  // 4. lò xo nhân vật, hoàn thiện pose
  const n = Math.max(1, Math.ceil(s / 0.017)), h = s / n
  for (const r of an_rec.values()) {
    for (let i = 0; i < n; i++) {
      an_sp(r, 'sq', 'sqv', 0, 220, 9, h)
      an_sp(r, 'lean', 'leanv', r.leanT, 90, 19, h) // tới hạn: c = 2√k
      an_sp(r, 'bS', 'bV', r.pose.bob, 2025, 90, h) // ω 45: bỏ nhảy cóc khi đổi tư thế, vẫn theo kịp nhịp bước
      an_sp(r, 'crS', 'crV', r.pose.chairRot, 144, 24, h)
      an_sp(r, 'ear', 'earv', r.earT ?? 0, 120, 7, h)
      r.ant ??= 0; r.antv ??= 0
      an_sp(r, 'ant', 'antv', an_clamp(-r.v / 1.6 * r.face * 0.5 + r.jv * 0.002 - (r.sqv ?? 0) * 0.05, -1, 1), 70, 3.5, h) // ăng-ten: lò xo mềm, ít tắt → lắc lư
      an_sp(r, 'lag', 'lagv', an_clamp(-r.v / 1.6 * r.face * 0.6 + r.jv * 0.0015, -1, 1), 55, 5, h)
      if (r.jump > 0 || r.jv > 0) {
        r.jv -= 1500 * h; r.jump += r.jv * h
        if (r.jump <= 0) { const v = -r.jv; r.jump = 0; r.jv = 0; if (v > 120) { r.sqv -= v * 0.012; r.earv -= v * 0.02; an_contact('land', r, null, v / 400, 'thump', 0.25) } }
      }
    }
    const p = r.pose
    p.squash = an_clamp(-(r.sq + Math.sin(an_clock / 650 + r.seed) * 0.015), -0.3, 0.3) // Design: >0 = bẹp; nội bộ r.sq >0 = vươn
    p.lean = r.lean; p.lag = an_clamp(r.lag, -1, 1)
    p.bob = r.bS - r.jump; p.chairRot = r.crS
    // ngồi xuống 0,5 s / đứng dậy 0,4 s
    const wantSit = !r.moving && !r.leaving && an_SITS.has(p.act)
    r.sit = an_clamp(r.sit + (wantSit ? s / 0.5 : -s / 0.4), 0, 1)
    p.sit = an_eio(r.sit)
    if (an_SITS.has(p.act) && r.sit < 0.5) p.act = 'stand'
    // crossfade 300 ms khi đổi tay / tư thế / biến thể; tay (reach) cũng nội suy từ vị trí cũ
    if (p.arms !== r.lastArms || p.act !== r.lastAct || r.vi !== r.lastVi) {
      if (p.arms !== r.lastArms) r.prevArms = r.lastArms
      p.prevAct = r.lastAct; r.lastArms = p.arms; r.lastAct = p.act; r.lastVi = r.vi; r.blendT = 0
      if (!r.sc) { r.h1.t = r.h2.t = 0; r.h1.from = r.h2.from = true } // hoạt cảnh tự lo tay liên tục → không nội suy lại giữa chừng (contact chạm đúng)
    }
    r.blendT += ms
    p.prevArms = r.prevArms; p.blend = an_eio(an_clamp(r.blendT / 300, 0, 1))
    p.reach = an_smoothHand(r, r.h1, p.reach, ms, 1); p.reach2 = an_smoothHand(r, r.h2, p.reach2, ms, -1)
    // hướng: xoay qua hướng trung gian, mỗi nấc giữ ≥ 150 ms
    const gl = r.micro?.k === 'glance' && !r.sc, want = gl ? an_dirOf(-r.ly, r.lx) : an_dirOf(r.lx, r.ly)
    r.dirT += ms
    if (!r.dirS) r.dirS = want
    else if (want !== r.dirS && r.dirT >= 150) {
      const i = an_DIRS.indexOf(r.dirS), d = (an_DIRS.indexOf(want) - i + 4) % 4
      r.dirS = an_DIRS[(i + (d === 3 ? 3 : 1)) % 4]; r.dirT = 0
    }
    p.dir = r.dirS; p.face = r.dirS === 'SE' || r.dirS === 'NE' ? 1 : -1
    p.heading = gl ? Math.atan2(r.lx, -r.ly) : Math.atan2(r.ly, r.lx) // góc nhìn liên tục trên mặt sàn (rad, trục x ô) cho 3D
    // tai / đuôi / chớp mắt theo loài + tâm trạng (Design vẽ, mặc định 0)
    const e = p.expr, happy = p.mood === 'happy' || e === 'happy' || e === 'laugh' || e === 'proud'
    const sad = p.mood === 'sad' || e === 'sad' || e === 'cry' || e === 'tired' || e === 'sleep'
    const alert = e === 'shock' || e === 'angry' || e === 'rage' || r.sc?.k === 'slam'
    r.earT = alert ? 1 : sad ? -0.8 : happy ? 0.5 : 0.15
    if (an_rand(r) < s * 0.25) r.earv += (an_rand(r) - 0.5) * 8 // giật tai ngẫu nhiên
    p.ear = r.parts?.ears ? an_clamp(r.ear, -1, 1) : 0 // robot (10.14): không tai/đuôi mềm → 0
    // 10.14 robot: mắt sáng nhịp nhẹ khi làm việc, mắt nhìn theo look (có liếc ngẫu nhiên), ăng-ten lắc theo quán tính
    p.eyeGlow = r.state === 'working' ? 0.65 + 0.25 * Math.sin(an_clock / 650 + (r.seed & 63)) : r.state === 'blocked' ? 0.6 + 0.4 * (Math.sin(an_clock / 180) > 0 ? 1 : 0) : 0.35
    const lk = p.look, LK = an_EYE[typeof lk === 'string' ? lk : ''] ?? an_EYE.none
    let ex = typeof lk === 'object' && lk ? an_clamp(lk.dx ?? 0, -1, 1) : LK[0], ey = typeof lk === 'object' && lk ? an_clamp(-(lk.dy ?? 0), -1, 1) : LK[1]
    if (lk === 'side') ex *= Math.sin(an_clock / 1700 + r.seed) > 0 ? 1 : -1
    r.sacT = (r.sacT ?? 0) - ms
    if (r.sacT <= 0) { r.sacT = 900 + an_rand(r) * 2600; r.sacX = (an_rand(r) - 0.5) * 0.3; r.sacY = (an_rand(r) - 0.5) * 0.2 }
    r.eyeX = (r.eyeX ?? 0) + (ex + (r.sacX ?? 0) - (r.eyeX ?? 0)) * Math.min(1, s * 18); r.eyeY = (r.eyeY ?? 0) + (ey + (r.sacY ?? 0) - (r.eyeY ?? 0)) * Math.min(1, s * 18)
    p.eyeX = an_clamp(r.eyeX, -1, 1); p.eyeY = an_clamp(r.eyeY, -1, 1)
    p.antenna = an_clamp(r.ant ?? 0, -1, 1); p.eyeColor = r.state === 'blocked' ? '#ff5a5a' : r.pose.expr === 'happy' || r.pose.expr === 'laugh' ? '#7dffb0' : null // null = màu mắt mặc định của Design
    const hz = happy ? 5 : alert ? 3.5 : r.moving ? 2.2 : sad ? 0.3 : 0.7, amp = happy ? 1 : alert ? 0.6 : r.moving ? 0.5 : 0.25
    r.tailPh += s * hz * 6.283
    p.tail = r.parts?.tail ? an_clamp(Math.sin(r.tailPh) * amp + (sad ? -0.5 : 0) + r.lag * 0.3, -1, 1) : 0
    if (e === 'sleep') p.blink = 1
    else {
      r.blinkT -= ms
      if (r.blinkT <= 0) { r.blink0 = an_clock; r.blinkT = an_rand(r) < 0.15 ? 260 : 2200 + an_rand(r) * 3500 } // thỉnh thoảng chớp đôi
      const k = (an_clock - r.blink0) / 150
      p.blink = k < 1 ? Math.sin(k * Math.PI) : 0
    }
  }

  // 5. đồ vật: nảy kiểu bóng (trọng lực + nảy lại), bẹp & nghiêng theo lò xo tắt dần
  for (const st of an_items.values()) for (let i = 0; i < n; i++) {
    st.bv -= 2600 * h; st.b += st.bv * h
    if (st.b < 0) { st.b = 0; if (st.bv < -70) { st.sqv += st.bv * 0.004; st.bv *= -0.42 } else st.bv = 0 }
    an_sp(st, 'sq', 'sqv', 0, 320, 10, h); an_sp(st, 'tl', 'tlv', 0, 260, 6, h)
    st.steam = Math.max(0, st.steam - h * 0.08)
    if (st.keys) st.keys = Math.max(0, st.keys - h * 14)
    if (st.door) an_sp(st, 'op', 'opv', st.door > an_clock ? 1 : 0, 196, 28, h) // ω 14 tới hạn: mở ~0,3 s (trước khi người tới mặt cửa)
  }
  for (const G of an_pool.values()) { // bida: bi lăn; dừng hết → đổi lượt; người chơi rời đi → xoá ván
    if (!G.players.some((pl) => pl && pl.sc?.k === 'visit' && pl.sc.item === G.item)) { an_pool.delete(G.item.id); continue }
    if (G.phase === 'roll' && !an_poolStep(G, s)) { G.phase = 'aim'; G.t = 0; G.turn = G.players[1 - G.turn] ? 1 - G.turn : G.turn; for (const pl of G.players) if (pl?.sc) pl.sc.walked = false }
  }
  for (const D of an_doorList) { // cửa: mở khi người đang TIẾN tới trong 1,2 ô (hoặc ở trong 0,8 ô); giữ khi còn người; đóng sau 0,6 s
    for (const r of an_rec.values()) {
      if (r.gone) continue // đã ra khỏi văn phòng (mờ hết) → không giữ cửa
      const dx = D.cx - r.x, dy = D.cy - r.y, d = Math.hypot(dx, dy)
      const toward = r.moving && d < 1.2 + r.v * 0.4 && (dx * (r.path?.[r.pi]?.x - r.x || 0) + dy * (r.path?.[r.pi]?.y - r.y || 0)) > 0
      if (!toward && d >= 0.8) continue
      const st = D.room ? (an_doors.get(D.room) ?? (an_doors.set(D.room, { o: 0, v: 0, until: 0 }), an_doors.get(D.room))) : an_item(D.it.id)
      const key = D.room ? 'until' : 'door'
      if (!(st[key] > an_clock)) an_sfx('door', D.cx, D.cy, 30, 0.35)
      st[key] = an_clock + 600; break
    }
  }
  for (const [rid, c] of an_coffee) { // hơi nước khi có người đứng ở máy
    const st = an_item(c.id), busy = [...an_rec.values()].some((r) => r.sc?.k === 'coffee' && r.sc.ph !== 'go' && r.sc.ph !== 'back')
    if (busy) st.steam = Math.max(st.steam, 0.8)
    if (st.steam > 0.05 && Math.random() < st.steam * s * 6) an_spawn(5, c.wx + c.w / 2 + (Math.random() - 0.5) * 0.2, c.wy + c.d / 2, 44, 0, 0, 16 + Math.random() * 8, 1.6, 4, 0)
  }

  // 6. cửa, gió, camera, hạt
  for (const room of L.rooms) {
    let dd = an_doors.get(room.id)
    if (!dd) an_doors.set(room.id, dd = { o: 0, v: 0, until: 0 })
    for (let i = 0; i < n; i++) an_sp(dd, 'o', 'v', an_clock < dd.until ? 1 : 0, 196, 28, h) // tới hạn ω 14 (khớp cửa kính)
  }
  let door = 0
  for (const dd of an_doors.values()) door = Math.max(door, dd.o)
  an_wind = 0.25 + 0.15 * Math.sin(an_clock / 5300) + door * 0.8
  an_shake *= Math.exp(-s * 9)
  an_cam.dx = an_shake * Math.sin(an_clock * 0.093); an_cam.dy = an_shake * Math.cos(an_clock * 0.071) * 0.7
  an_stepParticles(s, L)
  for (const ml of an_mail) if (ml.on && an_clock - ml.t0 >= ml.dur) { // thư chạm tay người nhận / tới cửa
    ml.on = false
    if (ml.ping) { const b = ml.to; if (b && an_rec.get(b.id) === b) { b.phoneUntil = an_clock + 2600; an_sfx('ping', b.x, b.y, 50, 0.4); an_ring(b.x, b.y, 62, 3, 4, 22, 500, '#7fd4ff', false); an_log('ping') } }
    else if (ml.to && an_rec.get(ml.to.id) === ml.to) { ml.to.holding = 'doc'; ml.to.holdUntil = an_clock + 2500; an_contact('catch', { x: ml.bx, y: ml.by, z: 46 }, null, 0.3, 'swish', 0.6) }
    else if (ml.door) an_door(ml.door)
  }
  if (Math.floor(an_clk.s) !== an_lastSec) { an_lastSec = Math.floor(an_clk.s); if (L.items.some((i) => i.type === 'clock')) sfx?.('tick', { gain: 0.05 }) }
  an_ready = !!office?.live
}

function an_update(id, a, home, meetSeat, room, ms, s, L, exiting = false) {
  let r = an_rec.get(id)
  if (!r) {
    const fresh = an_ready && a.parent // subagent mới: đi vào từ cửa
    an_rec.set(id, r = an_newRec(id, a, fresh ? room.door.x : home.x, fresh ? room.door.y : home.y))
    if (fresh) an_door(room.id)
  }
  r.seen = an_frame; r.room = room.id; r.home = home
  if (!exiting) { r.fade = 0; r.gone = false }
  if (an_clock - r.persAt > 2000) {
    r.persAt = an_clock; r.pers = an_persOf(a); r.pb = an_PB[r.pers]; r.expr = an_exprOf(r.pers)
    try { // loài → bộ phận phụ (tai/đuôi) để chuyển động trễ
      const tr = typeof mascotTraits === 'function' ? mascotTraits(a, office?.config?.mascot?.[a.id]) : null
      r.parts = (typeof SPECIES !== 'undefined' && SPECIES?.[tr?.species]?.parts) || null
    } catch { r.parts = null }
  }
  // chuyển trạng thái thật
  if (an_ready && (r.state !== a.state || r.outcome !== (a.outcome ?? null))) an_onState(r, a, r.state)
  r.state = a.state; r.outcome = a.outcome ?? null
  const tk = (a.tool ?? '') + '|' + (a.toolInput ?? '')
  if (tk !== r.toolKey) { r.toolKey = tk; r.toolAt = an_clock }
  // activity + biến thể (đổi mỗi 8–20 s, không lặp liền)
  r.vT += ms
  if (r.small && !a.tool && a.state === 'working' && (!r.subAct || r.vT > r.vDur)) r.subAct = an_SUBACT[(an_rand(r) * 4) | 0]
  const act = an_activityOf(r, a)
  if (act !== r.act) { r.act = act; r.vi = ''; an_pickVar(r) } else if (r.vT > r.vDur && an_VAR[act]) an_pickVar(r)
  if (r.holding && r.holdUntil && an_clock > r.holdUntil) { r.holding = null; r.holdUntil = 0 }
  // đích đến
  const sc = r.sc
  const tgt = sc && sc.tx != null ? sc : meetSeat ?? home
  r.tx = sc && sc.tx != null ? sc.tx : tgt.x; r.ty = sc && sc.tx != null ? sc.ty : tgt.y
  an_queue(r)
  // đi bộ theo đường A* né đồ đạc; tăng/giảm tốc mượt theo quãng còn lại, tối đa 1,6 ô/s
  if (r.pgx !== r.tx || r.pgy !== r.ty || r.pL !== L) { r.pgx = r.tx; r.pgy = r.ty; r.pL = L; r.path = an_path(r.x, r.y, r.tx, r.ty); r.pi = 0; r.prog = null }
  let wp = r.path[r.pi], left = Math.hypot(wp.x - r.x, wp.y - r.y) + wp.rest
  // 0.9 (chống kẹt/xoay tại chỗ): (a) đã tới rồi bị đẩy lệch ≤ 0,12 → coi như tới, kéo nhẹ về đích nếu đích trống;
  // (b) đích bị người khác chiếm/giành (họ gần đích hơn, hoà thì id nhỏ thắng) và còn ≤ 0,7 ô → đứng lại tại chỗ, coi như tới
  r.settled = false
  if (left > 0.005 && left < 0.7 && !r.leaving) {
    const tk = an_takenBy(r)
    if (tk || (!r.moving && left < 0.12)) {
      if (!tk) { r.x += (r.tx - r.x) * Math.min(1, 6 * s); r.y += (r.ty - r.y) * Math.min(1, 6 * s) }
      r.settled = true; r.setX = r.tx; r.setY = r.ty; r.v = 0; r.moving = false; r.prog = null; left = 0
    }
  }
  r.leaving = left > 0.005 && r.sit > 0.02 // còn ngồi → đứng dậy xong mới đi
  if (r.settled) { /* đứng yên tại chỗ */ }
  else if (r.leaving) { r.v = 0; r.moving = false }
  else if (left > 0.005) {
    let vmax = Math.min(1.6 * (r.small ? 1.15 : 1), Math.sqrt(2 * 4 * left))
    if (wp.door) { const op = wp.door.room ? an_doors.get(wp.door.room)?.o ?? 0 : an_item(wp.door.it.id).op ?? 0, dd = Math.hypot(wp.x - r.x, wp.y - r.y); if (op < 0.7 && dd < 0.6) vmax = Math.min(vmax, dd > 0.1 ? 0.35 : 0) } // tới trước cửa mà cửa chưa mở → chậm lại / đứng chờ
    r.v = Math.min(vmax, r.v + 5 * s)
    if (r.waitUntil > an_clock) r.v = 0 // đang nhường đường
    let budget = r.v * s, moved = 0
    while (budget > 1e-6) {
      const dx = wp.x - r.x, dy = wp.y - r.y, d = Math.hypot(dx, dy)
      if (d > 0.08 && r.v > 0.05) an_look(r, dx, dy) // 0.9: không quay theo vector cực ngắn / khi gần như đứng (hết xoay tại chỗ)
      if (d <= budget) { r.x = wp.x; r.y = wp.y; budget -= d; moved += d; if (wp.wait) { r.waitUntil = an_clock + wp.wait; wp.wait = 0; budget = 0 } if (r.pi >= r.path.length - 1) break; wp = r.path[++r.pi] }
      else { r.x += dx / d * budget; r.y += dy / d * budget; moved += budget; budget = 0 }
    }
    r.step = (r.step + moved / 0.7) % 1
    // không đi xuyên/húc người: ai ở phía trước (≤ 0,9 ô, lệch ngang < 0,5) → lách sang PHẢI mình (hai người ngược chiều
    // cùng lách phải nên đi qua nhau); phải bị chặn → lách trái; cả hai bị chặn → người id lớn hơn đứng nhường 0,7 s
    if (left > 0.3) {
      const hx = wp.x - r.x, hy = wp.y - r.y, hd = Math.hypot(hx, hy) || 1, ux = hx / hd, uy = hy / hd
      const roomy = (x, y, a, b) => { for (const q of an_rec.values()) if (q !== a && q !== b && !q.gone && q.room === r.room && Math.hypot(q.x - x, q.y - y) < 0.45) return false; return true } // không lách vào người thứ ba
      for (const o of an_rec.values()) {
        if (o === r || o.gone || o.room !== r.room || (o.sit ?? 0) > 0.5) continue
        const dx = o.x - r.x, dy = o.y - r.y, ahead = dx * ux + dy * uy, lat = -dx * uy + dy * ux // lat > 0: họ ở bên trái
        if (ahead < -0.15 || ahead > 1.2 || Math.abs(lat) >= 0.5) continue
        const amt = Math.min(0.5 - Math.abs(lat), 1.8 * s) // lách nhanh như bước đi
        if (ahead < 0.6 && Math.abs(lat) < 0.35) r.v *= 0.6 // sắp đụng: chậm lại
        let done = false
        for (const side of lat > 0.05 ? [-1, 1] : lat < -0.05 ? [1, -1] : [-1, 1]) { // -1 = sang phải
          const nx = r.x - uy * amt * side, ny = r.y + ux * amt * side
          if (!(an_grid && an_blocked(nx, ny)) && !an_crossesWall(r.x, r.y, nx, ny) && roomy(nx, ny, r, o)) { r.x = nx; r.y = ny; done = true; break }
        }
        if (!done && !o.moving && o.sc?.ph !== 'stay' && !o.lock && !o.queued) { // không lách được: người đang đứng không (bận) dùng đồ thì bước sang nhường
          for (const side of lat >= 0 ? [1, -1] : [-1, 1]) {
            const st = 0.5 * Math.min(1, 6 * s), nx = o.x - uy * st * side, ny = o.y + ux * st * side
            if (!(an_grid && an_blocked(nx, ny)) && !an_crossesWall(o.x, o.y, nx, ny) && Math.hypot(nx - r.x, ny - r.y) > Math.hypot(dx, dy) && roomy(nx, ny, o, r)) { o.x = nx; o.y = ny; o.pgx = NaN; done = true; break }
          }
        }
        // cùng chiều (người trước cũng đang đi về phía trước): không bám đuôi, giữ 0,6 ô
        const ow = o.moving && o.path?.[o.pi], same = ow && ((ow.x - o.x) * ux + (ow.y - o.y) * uy) > 0.3 * Math.hypot(ow.x - o.x, ow.y - o.y)
        if (same && ahead > 0 && ahead < 0.6 && Math.abs(lat) < 0.45) { r.waitUntil = an_clock + 120; continue }
        if (same && Math.abs(ahead) <= 0.3 && Math.abs(lat) < 0.45 && String(r.id) > String(o.id)) { r.waitUntil = an_clock + 350; continue } // sánh vai quá sát: một người lùi lại đi sau
        if (ahead > 0 && Math.hypot(o.x - r.x, o.y - r.y) < 0.5 && !o.moving && an_grid && !(r.detourAt > an_clock - 1500)) { // người đứng chắn: tìm đường vòng quanh họ
          r.detourAt = an_clock
          const B = an_grid.b, marks = []
          for (const ex of [-0.35, 0, 0.35]) for (const ey of [-0.35, 0, 0.35]) { const c = an_cell(o.x + ex, o.y + ey); if (c >= 0 && !B[c] && Math.hypot(o.x + ex - r.tx, o.y + ey - r.ty) > 0.4 && c !== an_cell(r.x, r.y)) { B[c] = 1; marks.push(c) } }
          if (marks.length) an_pcache.clear() // 0.9: cache đường cũ (không có người chặn) làm đường vòng vô tác dụng → kẹt
          const pth = marks.length ? an_path(r.x, r.y, r.tx, r.ty) : null
          for (const c of marks) B[c] = 0
          if (marks.length) an_pcache.clear()
          if (pth?.length) { r.path = pth; r.pi = 0; done = true; break }
        }
        if (!done && ahead > 0 && Math.hypot(dx, dy) < 0.6 && (!o.moving || String(r.id) > String(o.id))) r.waitUntil = an_clock + 700
      }
    }
    // kẹt (0.9): 1,5 s không tiến 0,25 ô → tìm đường mới né người đứng quanh (ô của họ coi như chặn), người id lớn hơn
    // trong cặp gần nhất nhường 0,6 s (tất định); kẹt lần 3 liền mà còn ≤ 1 ô → đứng lại coi như tới
    if (!r.prog || left < r.prog.left - 0.25) { if (r.prog && left < r.prog.left - 0.25) r.stalls = 0; r.prog = { left, at: an_clock } }
    else if (an_clock - r.prog.at > (r.waitUntil > an_clock ? 2200 : 1200)) {
      r.prog = null; r.stalls = (r.stalls ?? 0) + 1
      if (r.stalls >= 2 && left < 1 && r.sc?.tx != null) { r.tx = r.x; r.ty = r.y; r.settled = true; r.setX = r.x; r.setY = r.y; r.sc && (r.sc.tx = r.x, r.sc.ty = r.y); r.stalls = 0 }
      else {
        let near = null, nd = 1.2
        for (const o of an_rec.values()) { if (o === r || o.gone || o.room !== r.room) continue; const d = Math.hypot(o.x - r.x, o.y - r.y); if (d < nd) { nd = d; near = o } }
        const pth = an_grid ? an_pathAvoid(r) : null
        if (pth?.length) { r.path = pth; r.pi = 0 } else r.pgx = NaN
        if (near && nd < 0.9 && String(r.id) > String(near.id)) { // nhường tất định: id lớn lùi 0,6 ô (ra khỏi khe cửa/hành lang) rồi chờ 0,7 s
          const ux = (r.x - near.x) / (nd || 1), uy = (r.y - near.y) / (nd || 1)
          for (const [ax, ay] of [[ux, uy], [ux - uy, uy + ux], [ux + uy, uy - ux]]) {
            const l = Math.hypot(ax, ay), bx = r.x + ax / l * 0.6, by = r.y + ay / l * 0.6
            if (an_grid && !an_blocked(bx, by) && !an_crossesWall(r.x, r.y, bx, by)) {
              const rest = an_path(bx, by, r.tx, r.ty); r.path = [{ x: bx, y: by, rest: 0, wait: 700 }, ...rest]; r.pi = 0
              for (let k = r.path.length - 2; k >= 0; k--) r.path[k].rest = r.path[k + 1].rest + Math.hypot(r.path[k + 1].x - r.path[k].x, r.path[k + 1].y - r.path[k].y)
              break
            }
          }
        }
      }
    }
    r.moving = Math.hypot(r.tx - r.x, r.ty - r.y) > 0.005
  } else { r.x = r.tx; r.y = r.ty; r.v = 0; r.moving = false }
  // tư thế nền
  const p = r.pose
  p.reach = null; p.reach2 = null; p.seatH = null; p.point = null; p.fx = null; p.look = null; p.chairRot = 0; p.page = 0; p.speed = r.pb.sp; p.talk = false
  p.mood = 'none'; p.alpha = 1; p.expr = r.expr; p.armT = 0; p.holding = r.holding; p.face = r.face; p.step = r.step; p.activity = act
  r.leanT = 0
  p.bob = Math.sin(an_clock / 700 + (r.seed & 255)) * 0.6
  if (r.leaving) { p.act = 'stand'; p.arms = 'idle'; return }
  if (exiting && !r.moving) { // tới cửa: đứng, mờ dần 0,6 s rồi biến mất (animPos → null)
    if (!r.fade) an_door(room.id, !an_ready) // cửa mở khi ra tới (im lặng nếu là trạng thái lúc mở file)
    r.fade = Math.min(1, (r.fade ?? 0) + ms / 600); p.alpha = 1 - an_eio(r.fade); p.act = 'stand'; p.arms = 'idle'
    if (r.fade >= 1) r.gone = true
    return
  }
  if (r.moving) {
    p.act = 'walk'; p.arms = r.holding ? 'carry' : 'idle'; p.bob = -Math.abs(Math.sin(r.step * Math.PI * 2)) * 2.2; r.leanT = 0.1 * r.v / 1.6
    r.idleT = 0
    return
  }
  const atHome = Math.hypot(r.x - home.x, r.y - home.y) < 0.05 || (r.settled && !sc && !meetSeat && Math.hypot(r.x - home.x, r.y - home.y) < 0.15)
  p.act = atHome || meetSeat ? 'sit' : 'stand'; p.arms = 'idle'
  if (meetSeat && Math.hypot(r.x - meetSeat.x, r.y - meetSeat.y) < (r.settled ? 0.15 : 0.05)) {
    const it = an_meetNear(room.id, r.x, r.y)
    if (it) an_faceTo(r, it.wx + it.w / 2, it.wy + it.d / 2)
    const last = an_lastSpeaker()
    if (last === id) {
      p.arms = 'talk'; p.talk = true; p.armT = (an_clock / 320) % 1
      const tv = an_L.items.find((i) => i.type === 'tv' && i.room === room.id) // 10.18: người nói chỉ vào TV đang trình chiếu
      if (tv && Math.floor(an_clock / 3000) % 2) { p.arms = 'point'; r.P.dx = tv.wx + tv.w / 2 - r.x; r.P.dy = tv.wy + tv.d / 2 - r.y; p.point = r.P; an_hand1(r, p, r.x + r.P.dx * 0.12, r.y + r.P.dy * 0.12, 46) }
    }
    p.look = 'side'
    const sp = last && last !== id ? an_rec.get(last) : null // 0.9: người nghe quay về người nói (nửa về tâm bàn), gật đầu theo nhịp
    if (sp && it && an_meetSet?.has(sp.id)) {
      an_faceTo(r, (it.wx + it.w / 2) * 0.4 + sp.x * 0.6, (it.wy + it.d / 2) * 0.4 + sp.y * 0.6); p.look = null
      if (Math.sin(an_clock / 2300 + r.seed) > 0.4) r.leanT = 0.1 * Math.max(0, Math.sin(an_clock / 230 + r.seed))
    }
    return
  }
  if (!atHome) return
  { // ngồi: quay về màn hình (desk.facing), subagent đứng sau ghế cũng nhìn về bàn sếp
    const dk = an_desk.get(id) ?? an_desk.get(r.boss)
    if (dk) an_look(r, dk.wx + dk.w / 2 - r.x, dk.wy + dk.d / 2 - r.y)
  }
  const st = a.state
  if (st === 'working') {
    r.idleT = 0
    an_varPose(r, p, ms)
    // micro-action xen kẽ: uống nước / vươn vai / liếc bên cạnh
    r.microT -= ms
    if (!r.micro && r.microT <= 0 && !r.sc) {
      const x = an_rand(r)
      r.micro = { k: x < 0.4 ? 'sip' : x < 0.7 && r.pb.i > 0.3 ? 'stretch' : 'glance', t: 0 }
      r.microT = 15000 + an_rand(r) * 15000
    }
    if (r.micro) {
      const m = r.micro
      m.t += ms
      if (m.k === 'sip') {
        p.arms = 'cup'; p.holding = 'cup'; p.armT = Math.sin(an_clamp(m.t / 1500, 0, 1) * Math.PI)
        const dk = an_desk.get(id), K = dk ? an_kbOf(dk) : null, nn = Math.hypot(r.lx, r.ly) || 1
        const mx = r.x + r.lx / nn * 0.1, my = r.y + r.ly / nn * 0.1, k = an_eio(p.armT) // cốc: mặt bàn → miệng
        if (K) an_hand1(r, p, K.cx + (mx - K.cx) * k, K.cy + (my - K.cy) * k, 22 + 22 * k); else an_hand1(r, p, mx, my, 30 + 14 * k)
      }
      else if (m.k === 'stretch') { p.arms = 'up'; p.armT = Math.sin(an_clamp(m.t / 1300, 0, 1) * Math.PI); r.leanT = -0.2; if (m.t - ms < 200 && m.t >= 200) r.sqv += 2 }
      else p.look = 'side' // liếc ngang: xoay dir 90° khi xuất pose
      if (m.t > (m.k === 'glance' ? 1100 : 1500)) r.micro = null
    }
  } else if (st === 'blocked') {
    r.idleT = 0
    p.act = 'stand'; p.arms = r.pb.i >= 0.4 ? 'wave' : 'raise'; p.armT = (an_clock / (r.pb.i >= 0.4 ? 260 : 700)) % 1
    p.expr = r.pb.hot ? 'angry' : r.pers === 'anxious' ? 'shock' : r.expr
    p.fx = r.pb.hot ? 'vein' : 'sweat'; r.screen = 'off'
  } else {
    // waiting / done: ngả người, rảnh → cà phê / ngủ gật / điện thoại / vươn vai
    if (st === 'waiting') { p.arms = 'raise'; p.armT = 0.5 + 0.5 * Math.sin(an_clock / 900); r.leanT = -0.15; p.expr = r.pb.i < 0.4 ? 'tired' : r.expr }
    r.idleT += ms
    if (r.idleT > 20000 && !r.sc && !r.q.length && !r.lock && an_rand(r) < 0.4 && an_groupStart(r, room)) r.idleT = -10000 - an_rand(r) * 20000 // 0.9: rủ trò chuyện / họp
    else if (r.idleT > 20000 && !r.sc && !r.q.length && an_rand(r) < 0.5 && an_visitPick(r, room)) r.idleT = -8000 - an_rand(r) * 20000
    else if (r.idleT > 20000 && !r.sc && !r.q.length) {
      const idle = r.pb.idle, cof = an_coffee.get(room.id)
      if (idle === 'sleep') { p.expr = 'sleep'; p.fx = 'zzz'; r.leanT = 0.35; p.arms = 'idle' }
      else if (idle === 'phone') { p.arms = 'phone'; p.holding = 'phone'; p.look = 'phone'; p.armT = (an_clock / 800) % 1; if (r.idleT > 45000) r.idleT = 0 }
      else if (idle === 'stretch') { an_enqueue(r, { k: 'stretch' }); r.idleT = -an_rand(r) * 15000 }
      else if (cof) {
        const busy = [] // chỗ đã có người (đang làm hoặc đang xếp hàng)
        for (const o of an_rec.values()) { if (o.sc?.k === 'coffee') busy.push(o.sc.slot); for (const q of o.q) if (q.k === 'coffee') busy.push(q.slot) }
        if (busy.length < 2) { an_enqueue(r, { k: 'coffee', spot: an_front(cof, room.id), item: cof, slot: busy.includes(0) ? 1 : 0 }); r.idleT = -an_rand(r) * 20000 }
      }
    }
    r.screen = 'off'
  }
}

function an_lastSpeaker() {
  const msgs = office?.live?.messages ?? []
  for (let i = msgs.length - 1; i >= 0; i--) if (an_meetSet?.has(msgs[i].from)) return msgs[i].from
  return null
}

function an_stepParticles(s, L) {
  const R = Math.random
  for (let i = 0; i < an_N; i++) {
    if (an_life[i] <= 0) continue
    an_life[i] -= s
    const k = an_kind[i]
    if (k === 1) { an_px[i] += an_vx[i] * s; an_py[i] += an_vy[i] * s; an_pz[i] += an_vz[i] * s; an_vx[i] *= 1 - 3 * s; an_vy[i] *= 1 - 3 * s; an_vz[i] *= 1 - 2 * s }
    else if (k === 2) { an_px[i] += an_vx[i] * s; an_py[i] += an_vy[i] * s; an_pz[i] += an_vz[i] * s; an_vz[i] -= 500 * s }
    else if (k === 3) { // giấy vụn: rơi chậm, đung đưa, xoay; nằm sàn rồi mờ dần; gió cửa đẩy
      if (an_pz[i] > 0) {
        an_vz[i] = Math.max(an_vz[i] - 90 * s, -26)
        an_px[i] += (an_vx[i] + Math.sin(an_clock / 260 + an_ph[i]) * 0.9) * s; an_py[i] += (an_vy[i] + Math.cos(an_clock / 310 + an_ph[i]) * 0.5) * s
        an_vx[i] *= 1 - 1.5 * s; an_vy[i] *= 1 - 1.5 * s
        an_pz[i] += an_vz[i] * s; an_rot[i] += an_vr[i] * s
        if (an_pz[i] <= 0) { an_pz[i] = 0; an_vr[i] = 0 }
      } else if (an_wind > 0.6) { an_px[i] += (an_wind - 0.6) * 0.5 * s; an_rot[i] += (an_wind - 0.6) * s }
    } else if (k === 4) {
      an_vz[i] = Math.max(an_vz[i] - 260 * s, -60); an_px[i] += an_vx[i] * s; an_py[i] += an_vy[i] * s; an_pz[i] += an_vz[i] * s
      an_vx[i] *= 1 - 1.2 * s; an_vy[i] *= 1 - 1.2 * s; an_rot[i] += an_vr[i] * s
      if (an_pz[i] < 0) { an_pz[i] = 0; an_vz[i] = 0; an_vx[i] = an_vy[i] = 0; an_vr[i] = 0 }
    } else if (k === 5) { an_pz[i] += an_vz[i] * s; an_px[i] += Math.sin(an_clock / 400 + an_ph[i]) * 0.15 * s + an_wind * 0.08 * s }
    else if (k === 6) { // cục giấy: bay → chạm tường (contact) → bật lại → lăn trên sàn
      const x0 = an_px[i], y0 = an_py[i], z0 = an_pz[i]
      an_vz[i] -= 900 * s
      an_px[i] += an_vx[i] * s; an_py[i] += an_vy[i] * s; an_pz[i] += an_vz[i] * s
      const w = an_wall[i]
      if (w && (w === 1 ? an_py[i] <= an_wv[i] : an_px[i] <= an_wv[i])) {
        const f = w === 1 ? (y0 - an_wv[i]) / ((y0 - an_py[i]) || 1) : (x0 - an_wv[i]) / ((x0 - an_px[i]) || 1)
        an_px[i] = x0 + (an_px[i] - x0) * f; an_py[i] = y0 + (an_py[i] - y0) * f; an_pz[i] = z0 + (an_pz[i] - z0) * f
        an_contact('splat', { x: an_px[i], y: an_py[i], z: an_pz[i], w }, null, 1, 'splat', 0.9)
        an_sfx('paper-rustle', an_px[i], an_py[i], 20, 0.45)
        if (w === 1) { an_vy[i] = 1.1; an_vx[i] *= 0.2 } else { an_vx[i] = 1.1; an_vy[i] *= 0.2 }
        an_vz[i] = 60; an_wall[i] = 0; an_size[i] = 2.5 // bẹp lúc chạm
      }
      if (an_pz[i] <= 0) { an_pz[i] = 0; if (an_vz[i] < -80) an_vz[i] *= -0.35; else { an_vz[i] = 0; an_vx[i] *= 1 - 4 * s; an_vy[i] *= 1 - 4 * s } }
      an_size[i] += (5 - an_size[i]) * Math.min(1, s * 10)
    }
  }
  for (const r of an_rings) if (r.on && an_clock - r.t0 > r.dur) r.on = false
}

// ---------- API đọc ----------
// 10.16: bong bóng ảnh theo trạng thái thật (ưu tiên từ trên xuống) — Feature/Design đọc
const an_PLAN_TOOL = /^(TodoWrite|ExitPlanMode|EnterPlanMode|Task|Agent)$/
/** 'huy' | 'can-duyet' | 'cho-ban' | 'lap-ke-hoach' | 'suy-nghi' | 'lam-viec' | 'xong' | 'ranh-roi' | null */
function bubbleKey(id) {
  const r = an_rec.get(id), a = an_amap.get(id)
  if (!r || !a) return null
  const fresh = r.endAt != null && an_clock - r.endAt < 20000
  if (fresh && r.endKind === 'huy') return 'huy'
  if (a.state === 'blocked') return 'can-duyet'
  if (a.state === 'waiting') return 'cho-ban'
  if (a.state === 'working') {
    if (an_PLAN_TOOL.test(String(a.tool ?? '')) || r.act === 'delegate') return 'lap-ke-hoach'
    if (r.act === 'think') return 'suy-nghi'
    return 'lam-viec'
  }
  if (fresh && r.endKind === 'xong') return 'xong'
  return 'ranh-roi' // done lâu, hoặc đang ở cà phê/lounge
}
/** imageId cho bong bóng của agent (config.bubbles[khoá]), luân phiên mỗi lần vào khoá và mỗi 8 s (lệch seed); không có ảnh → null (giữ emoji). */
function bubbleImg(id) {
  const key = bubbleKey(id), list = key && office?.config?.bubbles?.[key]
  if (!list?.length) return null
  const r = an_rec.get(id), n = list.length
  if (r.bKey !== key) { r.bKey = key; r.bIdx = r.bIdx == null ? r.seed % n : r.bIdx + 1; r.bAt = an_clock - (r.seed % 8000) * 0.5 } // vào khoá: ảnh khác lần trước
  else if (an_clock - r.bAt >= 8000) { r.bIdx++; r.bAt = an_clock }
  return list[r.bIdx % n]
}
/** 10.13: đèn đỉnh toà nhà (skyline của Design) — nhấp nháy rất chậm: sáng mềm 0,7 s mỗi 3,2 s, lệch pha theo `seed`. 0..1. */
function an_beacon(seed = 0) { const k = ((an_clock + seed * 977) % 3200) / 700; return k < 1 ? Math.sin(k * Math.PI) : 0 }
function animPos(id) { const r = an_rec.get(id); return r && !r.gone ? r : null }
function animPose(id) { return an_rec.get(id)?.pose ?? an_neutral }
function animCamera() { return an_cam }

// 10.15: màn hình theo việc thật — tool + đuôi file trong toolInput
const an_EXT_DOC = /\.(md|markdown|txt|rst|docx?|pdf|odt|rtf)\b/i, an_EXT_DESIGN = /\.(css|scss|sass|less|svg|png|jpe?g|gif|webp|fig|sketch|pptx?|html?|vue|xd)\b/i
const an_SCREEN2 = { code: 'term', term: 'code', doc: 'search', search: 'doc', design: 'design', review: 'code', chat: 'doc', alert: 'alert', idle: 'idle', off: 'off' } // màn phụ
/** code | doc | design | review | search | term | chat | alert | idle | off */
function an_screenOf(r, a) {
  if (!a) return 'off'
  if (a.state === 'blocked') return 'alert'
  if (a.state !== 'working') return r && (r.idleT > 60000 || (r.sc && r.sc.k !== 'cel' && r.sc.k !== 'sigh' && r.sc.k !== 'slump')) ? 'off' : 'idle' // rảnh lâu / vắng bàn → tắt
  const t = String(a.tool ?? ''), inp = String(a.toolInput ?? '')
  if (!t) return r?.small ? ({ read: 'doc', write: 'code', run: 'term', think: 'chat' })[r.subAct] ?? 'chat' : 'chat'
  if (/^(Edit|Write|MultiEdit|NotebookEdit)/.test(t)) return an_EXT_DOC.test(inp) ? 'doc' : an_EXT_DESIGN.test(inp) ? 'design' : 'code'
  if (/^(Read|Grep|Glob|LS|NotebookRead)/.test(t)) return an_EXT_DOC.test(inp) ? 'doc' : 'code'
  if (/^Web|^mcp__/.test(t)) return 'search'
  if (/^(Bash|BashOutput|KillShell)/.test(t)) return /\bgit\s+(diff|log|show)|\breview\b|\bdiff\b/.test(inp) ? 'review' : 'term'
  return 'chat' // Task/Agent/khác
}
const an_LAMPS = new Set(['downlight', 'trackLight', 'pendant', 'lamp', 'floorLamp', 'deskLamp', 'ringChandelier'])
const an_fx = { balls: null, cupHeld: false, on: 1, screenMode2: 'off', screenPhase: 0, screen: 0, screenColor: null, screenMode: 'off', sway: 0, steam: 0, open: 0, clock: null, active: false, bounce: 0, squash: 0, tilt: 0, glint: -1, twinkle: 0, keys: 0 }
/** Vị trí vệt phản chiếu lướt trên kính: 0..1 dọc tấm, -1 = không có (nghỉ giữa các lượt). */
function an_glint(it) { const k = ((an_clock / 9000 + (an_hash(it.id) & 255) / 97) % 1) * 1.8 - 0.4; return k >= 0 && k <= 1 ? k : -1 }
function furnitureFx(item, now) {
  const f = an_fx, st = an_items.get(item.id)
  f.bounce = st ? st.b : 0; f.squash = st ? an_clamp(-st.sq, -0.3, 0.3) : 0; f.tilt = st ? st.tl : 0; f.keys = st ? st.keys : 0
  f.on = 1; f.balls = null; f.cupHeld = false; f.screen = 0; f.screenColor = null; f.screenMode = 'off'; f.sway = 0; f.glint = -1; f.twinkle = 0; f.steam = 0; f.open = 0; f.clock = null; f.active = false
  const t = an_clock
  if (item.type === 'desk' && item.agent) {
    const a = an_amap.get(item.agent), r = an_rec.get(item.agent)
    f.cupHeld = !!(r && (r.pose.holding === 'cup' && r.home && Math.hypot(r.x - r.home.x, r.y - r.home.y) < 0.3)) // 10.17: Design ẩn cốc trên bàn khi đang cầm
    f.screenMode = an_screenOf(r, a); f.screenMode2 = an_SCREEN2[f.screenMode] ?? f.screenMode; f.screenPhase = r ? (r.seed % 997) / 997 : 0 // 10.15
    if (a?.state === 'working') f.screen = (0.88 + 0.12 * Math.sin(t / 90 + (r?.seed ?? 0))) * (0.6 + 0.4 * an_level) // ngày: màn hình yếu hơn
    else if (a?.state === 'blocked') { f.screen = 0.5 + 0.5 * (Math.sin(t / 180) > 0 ? 1 : 0); f.screenColor = '#ff4d4d' }
    else if (f.screenMode === 'idle') f.screen = 0.25
  } else if (item.type === 'meeting') f.active = !!an_meetSet?.size && [...an_meetSet].some((id) => an_rec.get(id)?.room === item.room)
  if (item.type === 'tv') { f.screenMode = an_tvMode(item); f.screen = f.screenMode === 'off' ? 0 : 0.9 }
  else if (item.type === 'microwave') f.on = st?.cook > an_clock ? 1 : 0
  else if (item.type === 'fridge') f.open = st?.op ? an_clamp(st.op, 0, 1) : 0
  else if (item.type === 'billiards') f.balls = an_pool.get(item.id)?.balls ?? null // toạ độ ô; Design/fx3d vẽ bi động
  if (an_LAMPS.has(item.type)) f.on = an_lampOn // Design: chao phát sáng theo fx.on (ngày tắt)
  if (item.type === 'pendant') f.sway = Math.sin(t / 1700 + (an_hash(item.id) & 63)) * (0.3 + an_wind * 0.3)
  if (item.door && item.type !== 'glass') f.open = st?.op ? an_clamp(st.op, 0, 1) : 0
  if (item.type === 'phoneBooth') f.open = st?.op ? an_clamp(st.op, 0, 1) : 0
  else if (item.type === 'glass') { f.glint = typeof ft_3d !== 'undefined' && ft_3d ? -1 : an_glint(item); // 3D: không có vệt chạy (10.10)
    f.open = st?.op ? an_clamp(st.op, 0, 1) : 0 }
  else if (item.type === 'cityWindow') f.twinkle = Math.floor(t / 700)
  else if (item.type === 'plant' || item.type === 'planter') f.sway = an_clamp(Math.sin(t / 1400 + (an_hash(item.id) & 63)) * (0.25 + an_wind * 0.5), -1, 1)
  else if (item.type === 'coffee') f.steam = st ? an_clamp(st.steam, 0, 1) : 0
  else if (item.type === 'clock') f.clock = an_clk
  else if (item.type === 'window') f.open = an_clamp(an_wind, 0, 1)
  return f
}
const an_rfx = { doorOpen: 0 }
function roomFx(room, now) { an_rfx.doorOpen = an_clamp(an_doors.get(room.id)?.o ?? 0, 0, 1.1); return an_rfx }

// ---------- vẽ: thư, hạt, vòng va chạm ----------
/** 3D: biểu tượng loại tin nổi trên phong bì (cùng quỹ đạo với fx3d.mjs), chiếu qua O3D.project lên overlay. */
function an_icons3d(now, L) {
  const z3 = (z) => (z <= 22 ? z / 28.2 : 0.78 + (z - 22) * 0.01), e = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)
  g.font = '18px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'
  const put = (ax, ay, bx, by, k, h0, h1, icon) => {
    const q = e(k), p = O3D.project(ax + (bx - ax) * q, ay + (by - ay) * q, z3(h0 + Math.sin(Math.PI * q) * h1) + 0.22)
    g.fillText(icon, p[0], p[1])
  }
  for (const ml of an_mail) if (ml.on) put(ml.ax, ml.ay, ml.bx, ml.by, an_clamp((an_clock - ml.t0) / ml.dur, 0, 1), 46, 60, ml.icon)
  for (const m of office?.live?.messages ?? []) {
    if (!an_old.has(m.id)) continue
    const age = now - m.at
    if (age < 0 || age > FLY_MS) continue
    const A = an_rec.get(m.from) ?? L.door, B = an_rec.get(m.to) ?? L.door
    if (A !== B) put(A.x, A.y, B.x, B.y, age / FLY_MS, 50, 50, MSG_ICON[m.type] ?? '✉️')
  }
}
function drawFlights(now, L) {
  if (typeof ft_3d !== 'undefined' && ft_3d) return an_icons3d(now, L) // 3D: fx3d.mjs vẽ hạt + phong bì; ở đây chỉ vẽ biểu tượng loại tin
  g.font = '22px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'
  // tin có sẵn lúc mở file: phong bì bay lặng lẽ (không âm thanh, không hoạt cảnh)
  for (const m of office?.live?.messages ?? []) {
    if (!an_old.has(m.id)) continue
    const age = now - m.at
    if (age < 0 || age > FLY_MS) continue
    const A = an_rec.get(m.from) ?? L.door, B = an_rec.get(m.to) ?? L.door
    if (A === B) continue
    const k = an_eio(age / FLY_MS), [sx, sy] = iso(A.x + (B.x - A.x) * k, A.y + (B.y - A.y) * k, 50 + Math.sin(Math.PI * k) * 50)
    g.fillText(MSG_ICON[m.type] ?? '✉️', sx, sy)
  }
  for (const ml of an_mail) if (ml.on) {
    const k = an_eio(an_clamp((an_clock - ml.t0) / ml.dur, 0, 1)), [sx, sy] = iso(ml.ax + (ml.bx - ml.ax) * k, ml.ay + (ml.by - ml.ay) * k, 40 + 6 + Math.sin(Math.PI * k) * 60)
    g.fillText(ml.icon, sx, sy)
  }
  const HW = TW / 2, HH = TH / 2
  for (let i = 0; i < an_N; i++) {
    if (an_life[i] <= 0) continue
    const k = an_kind[i], sx = ox + (an_px[i] - an_py[i]) * HW, sy = oy + (an_px[i] + an_py[i]) * HH - an_pz[i], lf = an_life[i] / an_max[i]
    if (k === 1) { g.globalAlpha = lf * 0.55; g.fillStyle = '#e8dcc4'; g.beginPath(); g.arc(sx, sy, an_size[i] * (1 + (1 - lf) * 1.8), 0, 6.283); g.fill() }
    else if (k === 2) {
      g.globalAlpha = lf; g.strokeStyle = an_col[i] ? '#ffe27a' : '#fff6c0'; g.lineWidth = 2
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx - (an_vx[i] - an_vy[i]) * HW * 0.05, sy - (an_vx[i] + an_vy[i]) * HH * 0.05 + an_vz[i] * 0.05); g.stroke()
    } else if (k === 3 || k === 4) {
      g.globalAlpha = k === 3 ? Math.min(1, an_life[i] / 3) : Math.min(1, lf * 3)
      g.save(); g.translate(sx, sy); g.rotate(an_rot[i])
      if (an_pz[i] <= 0) g.scale(1, 0.5)
      if (k === 3) { g.fillStyle = '#fafafa'; g.strokeStyle = '#0005'; g.lineWidth = 0.6; g.fillRect(-an_size[i] / 2, -an_size[i] * 0.35, an_size[i], an_size[i] * 0.7); g.strokeRect(-an_size[i] / 2, -an_size[i] * 0.35, an_size[i], an_size[i] * 0.7) }
      else { g.fillStyle = an_CONF[an_col[i]]; g.fillRect(-1.5, -2.5 * Math.abs(Math.cos(an_rot[i] * 2)) - 0.5, 3, 5 * Math.abs(Math.cos(an_rot[i] * 2)) + 1) }
      g.restore()
    } else if (k === 5) { g.globalAlpha = lf * 0.3; g.fillStyle = '#fff'; g.beginPath(); g.arc(sx, sy, an_size[i] * (1 + (1 - lf) * 2), 0, 6.283); g.fill() }
    else if (k === 6) {
      g.globalAlpha = Math.min(1, an_life[i] / 3)
      const r = an_size[i], flat = r < 5 ? r / 5 : 1
      g.fillStyle = '#0002'; g.beginPath(); g.ellipse(ox + (an_px[i] - an_py[i]) * HW, oy + (an_px[i] + an_py[i]) * HH, 5, 2.5, 0, 0, 6.283); g.fill()
      g.fillStyle = '#f4f4f0'; g.strokeStyle = '#555'; g.lineWidth = 1
      g.beginPath(); g.ellipse(sx, sy - 5, 5 * (2 - flat), 5 * flat, 0, 0, 6.283); g.fill(); g.stroke()
      g.beginPath(); g.moveTo(sx - 3, sy - 6); g.lineTo(sx, sy - 4); g.lineTo(sx + 2, sy - 7); g.stroke()
    }
  }
  g.globalAlpha = 1
  for (const r of an_rings) {
    if (!r.on) continue
    const k = an_clamp((an_clock - r.t0) / r.dur, 0, 1), sx = ox + (r.x - r.y) * HW, sy = oy + (r.x + r.y) * HH - r.z
    const rad = (r.r0 + (r.r1 - r.r0) * an_eout(k)) * (r.plane === 0 ? 45.25 : 1)
    g.save(); g.translate(sx, sy)
    if (r.plane === 0) g.scale(1, 0.5); else if (r.plane === 1) g.transform(1, 0.5, 0, 1, 0, 0); else if (r.plane === 2) g.transform(1, -0.5, 0, 1, 0, 0)
    g.globalAlpha = 1 - k; g.strokeStyle = r.col; g.lineWidth = 1 + 3 * (1 - k)
    g.beginPath(); g.arc(0, 0, rad, 0, 6.283); g.stroke()
    if (r.star && k < 0.5) {
      g.lineWidth = 2.5 * (1 - k * 2); g.beginPath()
      for (let a = 0; a < 8; a++) { const c = Math.cos(a * 0.785 + 0.3), s2 = Math.sin(a * 0.785 + 0.3); g.moveTo(c * rad * 0.7, s2 * rad * 0.7); g.lineTo(c * rad * (1.2 + 0.3 * (a & 1)), s2 * rad * (1.2 + 0.3 * (a & 1))) }
      g.stroke()
    }
    g.restore()
  }
  g.globalAlpha = 1
}

// ---------- ánh sáng ngày/đêm + cảnh môi trường (vẽ sau lớp tĩnh nên đồ bake vẫn "sống") ----------
// Mặc định ĐÊM (PLAN 9.1); theme.light 'auto' theo giờ thật, 'day' tắt phủ.
let an_grad = null
const an_P = [0, 0] // điểm màn hình tái sử dụng
function an_iso(x, y, z) { an_P[0] = ox + (x - y) * TW / 2; an_P[1] = oy + (x + y) * TH / 2 - z; return an_P }
function an_glow(x, y, z, R, grad, a, flat) {
  if (a <= 0.01) return
  an_iso(x, y, z)
  g.save(); g.translate(an_P[0], an_P[1]); g.scale(R, R * (flat ? 0.5 : 0.75))
  g.globalAlpha = Math.min(1, a); g.fillStyle = grad; g.fillRect(-1, -1, 2, 2); g.restore()
}
function an_darkness(now) {
  const mode = office?.config?.theme?.light ?? 'night'
  if (mode === 'night') return [1, 0]
  if (mode !== 'auto') return [0, 0]
  const d = new Date(now), hr = d.getHours() + d.getMinutes() / 60
  return [hr < 5 || hr >= 20 ? 1 : hr < 7 ? (7 - hr) / 2 : hr >= 18 ? (hr - 18) / 2 : 0,
    hr >= 5 && hr < 8 ? Math.sin((hr - 5) / 3 * Math.PI) : hr >= 16.5 && hr < 19.5 ? Math.sin((hr - 16.5) / 3 * Math.PI) : 0]
}
function drawLighting(L, now) {
  const [dark, warm] = an_darkness(now)
  if (!an_grad) {
    const mk = (c, a) => { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, `rgba(${c},${a})`); gr.addColorStop(0.4, `rgba(${c},${a * 0.35})`); gr.addColorStop(1, `rgba(${c},0)`); return gr }
    an_grad = { blue: mk('70,150,255', 0.75), red: mk('255,70,70', 0.6), warm: mk('255,200,130', 0.6), core: mk('255,235,190', 1), city: mk('120,110,255', 0.35), wash: mk('235,215,195', 0.26) }
  }
  // phủ: mạnh ở nền NGOÀI văn phòng, rất nhẹ bên trong (khối phòng cắt ra bằng even-odd) — 9.8
  g.save()
  g.beginPath(); g.rect(-1e5, -1e5, 2e5, 2e5)
  for (const r of L.rooms) {
    const H = 72, S = 16, P = (x, y, z) => { an_iso(x, y, z); return an_P }
    let q = P(r.x, r.y + r.d, H); g.moveTo(q[0], q[1])
    q = P(r.x, r.y, H); g.lineTo(q[0], q[1]); q = P(r.x + r.w, r.y, H); g.lineTo(q[0], q[1])
    q = P(r.x + r.w, r.y, -S); g.lineTo(q[0], q[1]); q = P(r.x + r.w, r.y + r.d, -S); g.lineTo(q[0], q[1])
    q = P(r.x, r.y + r.d, -S); g.lineTo(q[0], q[1]); g.closePath()
  }
  if (dark > 0) { g.fillStyle = `rgba(4,7,22,${0.42 * dark})`; g.fill('evenodd') }
  if (warm > 0) { g.fillStyle = `rgba(255,140,60,${0.1 * warm})`; g.fill() }
  g.restore()
  const t = an_clock
  g.save(); g.globalCompositeOperation = 'lighter'
  if (dark > 0.05) for (const r of L.rooms) an_glow(r.x + r.w / 2, r.y + r.d / 2, 0, (r.w + r.d) * 17, an_grad.wash, dark * 0.45, true) // nội thất ấm đều
  for (const it of L.items) {
    const ty = it.type, cx = it.wx + it.w / 2, cy = it.wy + it.d / 2
    if (ty === 'desk' && it.agent && dark > 0.05) {
      const st = an_amap.get(it.agent)?.state
      if (st !== 'working' && st !== 'blocked') continue
      const gr = st === 'blocked' ? an_grad.red : an_grad.blue, a = dark * (st === 'blocked' ? 0.6 + 0.4 * Math.sin(t / 180) : 0.95 + 0.05 * Math.sin(t / 90 + it.wx))
      an_glow(cx, it.wy + it.d * 0.4, 50, 34, gr, a * 0.8) // quầng quanh 2 màn hình
      an_glow(cx, it.wy + it.d * 0.8, 22, 78, gr, a, true) // hắt xuống mặt bàn + sàn trước bàn
      const r = an_rec.get(it.agent)
      if (r && Math.hypot(r.x - r.home.x, r.y - r.home.y) < 0.1) an_glow(r.x, r.y, 46, 30, gr, a * 0.8) // hắt lên mặt nhân vật
    } else if ((ty === 'lamp' || ty === 'floorLamp') && dark > 0.05) {
      an_glow(cx, cy, 58, 30, an_grad.core, dark * 0.7)
      an_glow(cx, cy, 0, 150, an_grad.warm, dark * 0.9, true)
    } else if ((ty === 'art' || ty === 'pinboard') && dark > 0.05) { // đèn tường rọi tranh: vệt ấm trên tường + vũng dưới sàn
      an_glow(cx, cy, 52, 46, an_grad.warm, dark * 0.55)
      an_glow(cx + (it.rot ? 0.8 : 0), cy + (it.rot ? 0 : 0.8), 0, 90, an_grad.warm, dark * 0.45, true)
    } else if (ty === 'cityWindow') an_city(it, dark)
    else if (ty === 'glass') an_glass(it)
    else if (ty === 'coffee' && dark > 0.05) an_glow(cx, cy, 30, 36, an_grad.warm, dark * 0.45)
  }
  g.restore()
}
/** Đèn thành phố nhấp nháy: vài ô cửa sổ bật/tắt theo nhịp riêng (vị trí cố định theo id). */
function an_city(it, dark) {
  const along = it.rot ? it.d : it.w, z0 = it.def?.z0 ?? 18, z1 = z0 + (it.def?.h ?? 44), seed = an_hash(it.id)
  an_glow(it.wx + it.w / 2, it.wy + it.d / 2, (z0 + z1) / 2, 90, an_grad.city, 0.25 + 0.35 * dark)
  for (let i = 0; i < 14; i++) {
    const h = an_hash(seed + ':' + i), period = 900 + (h % 2600), on = (an_hash(h + ':' + Math.floor((an_clock + (h & 1023)) / period)) % 3) !== 0
    if (!on) continue
    const u = 0.08 + ((h >>> 8) % 84) / 100 * along, z = z0 + 3 + ((h >>> 16) % 55) / 100 * (z1 - z0)
    if (it.rot) an_iso(it.wx + 0.02, it.wy + u, z); else an_iso(it.wx + u, it.wy + 0.02, z)
    g.globalAlpha = 0.55 + 0.45 * dark; g.fillStyle = (h & 3) === 0 ? '#9fd0ff' : '#ffcf6a'
    g.fillRect(an_P[0] - 1, an_P[1] - 1, 2, 2)
  }
  g.globalAlpha = 1
}
/** Vệt phản chiếu chéo lướt chậm trên vách kính (clip trong tấm kính). */
function an_glass(it) {
  const k = an_glint(it)
  if (k < 0) return
  const alongX = it.w >= it.d, len = alongX ? it.w : it.d, H = it.def?.h ?? 62
  const P = (u, z) => (alongX ? an_iso(it.wx + u, it.wy + it.d / 2, z) : an_iso(it.wx + it.w / 2, it.wy + u, z)).slice()
  const a = P(0, 0), b = P(len, 0), c = P(len, H), d = P(0, H)
  g.save(); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); g.clip()
  const u = k * (len + 0.6) - 0.3
  for (const [w, al] of [[0.22, 0.10], [0.06, 0.16]]) {
    const p0 = P(u, 0), p1 = P(u + w, 0), p2 = P(u + w + 0.45, H), p3 = P(u + 0.45, H)
    g.globalAlpha = al; g.fillStyle = '#e8f2ff'
    g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.lineTo(p3[0], p3[1]); g.closePath(); g.fill()
  }
  g.restore()
}
