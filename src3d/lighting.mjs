// Chủ sở hữu: Animation-Agent. Hợp đồng: setupLighting(scene) → state; updateLighting(state, L, now, theme, quality).
// Ngày/đêm theo giờ thật (theme.light 'auto'|'day'|'night', thiếu = đêm). Đêm: trăng xanh lạnh có bóng + bán cầu tối,
// đèn ấm (point light, pool ≤ 6, gán đèn gần tâm trước) dưới đèn thả/đèn cây — đèn thả lắc theo furnitureFx(pendant).sway;
// màn hình hắt xanh (quầng cộng sáng trên mặt bàn + mặt người, không tốn đèn), đèn thành phố nhấp nháy rất nhẹ.
// 10.10: không còn vệt glint chạy trên kính (phản chiếu kính chỉ từ env map → đổi theo camera). Đèn trần downlight/trackLight =
// SpotLight chiếu xuống, chỉ 2–4 đèn TĨNH gần tâm đổ bóng (đèn lắc không bóng), mọi đèn có decal vũng sáng. Look ngày/đêm qua O3D.setLook.
import * as THREE from 'three'

const POOL = 6
// đêm: nền sâu, nội thất ấm, highlight không cháy; ngày: sáng trung tính
// 10.11 giảm chói: exposure thấp hơn, bloom ngưỡng cao + yếu (Feature áp bloomThreshold/bloomStrength trong setLook)
const LOOK = {
  night: { exposure: 0.9, contrast: 1.06, saturation: 1.04, vignette: 0.12, bloomThreshold: 0.92, bloomStrength: 0.22 },
  dusk: { exposure: 0.92, contrast: 1.04, saturation: 1.06, vignette: 0.08, bloomThreshold: 0.94, bloomStrength: 0.16 },
  day: { exposure: 0.95, contrast: 1.02, saturation: 1.0, vignette: 0.04, bloomThreshold: 0.97, bloomStrength: 0.08 },
}
const T = new THREE.Vector3(), Bx = new THREE.Box3(), D = new THREE.Object3D(), C = new THREE.Color()

function radialTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g; x.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

export function setupLighting(scene) {
  const hemi = new THREE.HemisphereLight('#9fb4ff', '#2a2230', 0.9)
  const moon = new THREE.DirectionalLight('#cfd8ff', 1.4)
  moon.position.set(-8, 14, 6); moon.castShadow = true
  moon.shadow.mapSize.set(2048, 2048); moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.02
  const warm = new THREE.PointLight('#ffcf8a', 0, 12, 1.6) // engine cũ đọc state.warm: giữ để tương thích, không dùng
  scene.add(hemi, moon, moon.target, warm)
  const lamps = []
  // đèn ấm = SpotLight chiếu xuống từ dưới chao (point light nằm trong chao làm chao cháy trắng — 10.9)
  for (let i = 0; i < POOL; i++) {
    const l = new THREE.SpotLight('#ffb35c', 0, 7, 1.05, 0.85, 1.6); l.castShadow = false; l.shadow.mapSize.set(512, 512); l.shadow.bias = -0.002
    scene.add(l, l.target); lamps.push(l)
  }
  const add = THREE.AdditiveBlending, rt = radialTex()
  // quầng cộng sáng đi qua tone mapping (toneMapped true) → không vượt ngưỡng bloom; bloom chỉ còn ở chao đèn + màn hình (emissive)
  const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: rt, transparent: true, blending: add, depthWrite: false, toneMapped: true }), 128)
  glow.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(128 * 3), 3)
  const dots = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, side: THREE.DoubleSide }), 256)
  dots.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(256 * 3), 3)
  for (const m of [glow, dots]) { m.count = 0; m.frustumCulled = false; m.userData.noShadow = true; m.castShadow = false; m.receiveShadow = false }
  const fx = new THREE.Group(); fx.name = 'lighting-fx'; fx.add(glow, dots); scene.add(fx)
  return { scene, hemi, moon, warm, lamps, glow, dots, fx, ver: -1, world: null, list: null, lookKey: '', shKey: '' }
}

function darkness(theme, now) {
  const mode = theme?.light ?? 'night'
  if (mode === 'night') return [1, 0]
  if (mode !== 'auto') return [0, 0]
  const d = new Date(now), hr = d.getHours() + d.getMinutes() / 60
  return [hr < 5 || hr >= 20 ? 1 : hr < 7 ? (7 - hr) / 2 : hr >= 18 ? (hr - 18) / 2 : 0,
    hr >= 5 && hr < 8 ? Math.sin((hr - 5) / 3 * Math.PI) : hr >= 16.5 && hr < 19.5 ? Math.sin((hr - 16.5) / 3 * Math.PI) : 0]
}
// loại đèn: y = cao độ nguồn sáng (đv), I = cường độ, R = bán kính vũng decal, sway = lắc (không bóng)
const LIGHT = { downlight: { y: 2.5, I: 4, R: 2.2 }, trackLight: { y: 2.3, I: 3.5, R: 2.0 }, pendant: { y: 1.95, I: 4, R: 2.6, sway: 1 }, lamp: { y: 1.0, I: 2.2, R: 1.8 }, floorLamp: { y: 1.3, I: 2.5, R: 2.2 }, ringChandelier: { y: 2.25, I: 4, R: 2.8 } }
const ih = (a, b) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ b; h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0 }
/** curtainSide → pháp tuyến ra ngoài (x, z). Nhận 'x+'|'x-'|'y+'|'y-', 'xMax'|'xMin'|'yMax'|'yMin', 'east'|'west'|'south'|'north', hoặc {x, y}. */
function curtainN(cs) {
  if (!cs) return null
  if (typeof cs === 'object') { const l = Math.hypot(cs.x ?? 0, cs.y ?? 0) || 1; return [(cs.x ?? 0) / l, (cs.y ?? 0) / l] }
  const t = String(cs).toLowerCase(), pos = /\+|max|east|south|right|front/.test(t)
  if (/east|west/.test(t) || t.startsWith('x')) return [pos ? 1 : -1, 0]
  if (/south|north/.test(t) || t.startsWith('y')) return [0, pos ? 1 : -1]
  return null
}
const hash = (s) => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0 }

/** Theo L.ver: danh sách đèn, bàn, kính, cửa sổ thành phố (+ hộp bao thế giới của object do Design dựng). */
function index(st, L) {
  st.ver = L.ver
  st.world = st.scene.children.find((c) => c.children?.some((o) => o.userData?.item)) ?? null
  const obj = new Map()
  for (const o of st.world?.children ?? []) if (o.userData?.item) obj.set(o.userData.item.id, o)
  const b = L.bounds, cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2
  const all = L.items.filter((i) => LIGHT[i.type]).sort((p, q) => Math.hypot(p.wx - cx, p.wy - cy) - Math.hypot(q.wx - cx, q.wy - cy))
  const lamps = all.slice(0, POOL) // ponytail: pool 6 SpotLight cho đèn gần tâm; đèn còn lại chỉ có decal vũng sáng
  const box = (it) => { const o = obj.get(it.id); if (!o) return null; o.updateMatrixWorld(true); return Bx.setFromObject(o).clone() }
  st.list = {
    lamps, all, desks: L.items.filter((i) => i.type === 'desk' && i.agent),
    city: L.items.filter((i) => i.type === 'cityWindow').map((it) => ({ it, box: box(it) })).filter((c) => c.box),
    glass: L.items.filter((i) => i.type === 'glass').map((it) => ({ it, box: box(it) })).filter((c) => c.box),
  }
  // đèn thành phố: vị trí + nhịp tính sẵn (không cấp phát mỗi frame)
  st.cityDots = []
  for (const { it, box: bb } of st.list.city) for (let k = 0; k < 24; k++) { const hh = hash(it.id + ':' + k); st.cityDots.push({ bb, hh, per: 2500 + (hh % 4000) }) }
}

export function updateLighting(st, L, now, theme, quality) {
  if (st.ver !== L.ver || !st.world?.parent) index(st, L)
  const [dark, warm] = darkness(theme, now), day = 1 - dark
  // lightLevel 0 = ngày … 1 = đêm (Design đọc qua O3D.lightLevel() cho biển/chữ); đèn bật theo mức này: ngày tắt, hoàng hôn một phần
  st.level = Math.min(1, dark + warm * 0.5); const on = Math.min(1, dark * 1.2 + warm * 0.6)
  const b = L.bounds, cx = (b.minX + b.maxX) / 2, cz = (b.minY + b.maxY) / 2, r = Math.max(b.maxX - b.minX, b.maxY - b.minY)
  // trăng / mặt trời + bán cầu
  st.moon.target.position.set(cx, 0, cz)
  // 10.13: ban ngày nắng chiếu XIÊN qua vách kính toàn phần (cạnh curtainSide của phòng): đèn đặt ngoài cạnh đó, cao ~40°, lệch ngang
  const cs = L.rooms.find((rm) => rm.curtainSide)?.curtainSide, n = curtainN(cs)
  if (n && day > 0.05) st.moon.position.set(cx + n[0] * r * 0.9 + n[1] * r * 0.35, r * 0.85, cz + n[1] * r * 0.9 - n[0] * r * 0.35)
  else st.moon.position.set(cx - r * 0.6, r * 1.2, cz + r * 0.3)
  const c = st.moon.shadow.camera
  c.left = c.bottom = -r * 0.8; c.right = c.top = r * 0.8; c.near = 0.1; c.far = r * 4; c.updateProjectionMatrix()
  st.moon.color.set('#bcc8ff').lerp(C.set(warm > 0 ? '#ffd2a0' : '#fff4e6'), day)
  st.moon.intensity = 0.6 * dark + 1.7 * day // ngày: nắng qua cửa sổ (ấm nhẹ, có bóng)
  st.hemi.color.set('#6f80c8').lerp(C.set('#dfe8ff'), day); st.hemi.groundColor.set('#2a2230').lerp(C.set('#8a7a6a'), day)
  st.hemi.intensity = 0.7 * dark + 1.1 * day // 10.9: nội thất sáng hơn như ảnh, đèn không chói
  st.warm.intensity = 0
  const t = typeof an_clock === 'number' ? an_clock : now
  // đèn ấm: SpotLight chiếu xuống; bóng chỉ cho đèn TĨNH gần tâm (q3: 4, q2: 2), đèn lắc không bóng; markShadows chỉ khi tập đèn bóng đổi
  let nSh = quality >= 3 ? 4 : quality >= 2 ? 2 : 0, shKey = (n && day > 0.05 ? 'sun' : 'moon') + '|'
  st.lamps.forEach((l, i) => {
    const it = st.list.lamps[i], d = it && LIGHT[it.type]
    if (!it) { l.intensity = 0; if (l.castShadow) { l.castShadow = false; shKey += 'x' } return }
    const sway = d.sway && typeof furnitureFx === 'function' ? furnitureFx(it, now).sway : 0
    l.position.set(it.wx + it.w / 2 + sway * 0.08, it.def?.z3 ?? d.y, it.wy + it.d / 2 - sway * 0.08)
    l.target.position.set(l.position.x + sway * 0.2, 0, l.position.z - sway * 0.2)
    l.intensity = d.I * 0.8 * on // ngày tắt hẳn
    const sh = !d.sway && nSh > 0 && on > 0.3
    if (sh) nSh--
    if (l.castShadow !== sh) l.castShadow = sh
    if (sh) shKey += it.id + ','
  })
  if (shKey !== st.shKey) { st.shKey = shKey; window.O3D?.markShadows?.() }
  // look ngày/đêm (exposure/contrast/saturation/vignette) — chỉ gọi khi mức sáng đổi
  const lk = dark > 0.5 ? 'night' : warm > 0.3 ? 'dusk' : 'day'
  const lv = Math.round(st.level * 20) / 20, key = lk + '|' + lv // ghim lightLevel cho engine/Design (O3D.lightLevel()) khi đổi ≥ 0,05
  if (key !== st.lookKey && typeof window.O3D?.setLook === 'function') { st.lookKey = key; window.O3D.setLook({ ...LOOK[lk], lightLevel: lv }) }
  // quầng: màn hình hắt xanh/đỏ xuống mặt bàn + lên mặt người ngồi; đèn tạo vũng ấm trên sàn
  let ng = 0
  const quad = (x, y, z, sx, sz, flat, col, a) => {
    if (ng >= 128 || a <= 0.01) return
    D.position.set(x, y, z); D.rotation.set(flat ? -Math.PI / 2 : 0, flat ? 0 : Math.PI / 4, 0); D.scale.set(sx, sz, 1); D.updateMatrix()
    st.glow.setMatrixAt(ng, D.matrix); st.glow.setColorAt(ng++, C.set(col).multiplyScalar(a))
  }
  for (const it of st.list.desks) {
    const a = typeof an_amap !== 'undefined' ? an_amap.get(it.agent)?.state : null
    if (a !== 'working' && a !== 'blocked') continue
    const col = a === 'blocked' ? '#ff4a4a' : '#4c9bff', k = (0.2 + 0.8 * dark) * (a === 'blocked' ? 0.6 + 0.4 * Math.sin(t / 180) : 0.95 + 0.05 * Math.sin(t / 90 + it.wx))
    const f = (it.facing ?? 1) < 0 ? -1 : 1
    quad(it.wx + it.w / 2, 0.765, it.wy + it.d / 2 + f * 0.15, 2.0, 1.4, true, col, 0.32 * k)
    const rec = typeof an_rec !== 'undefined' ? an_rec.get(it.agent) : null
    if (rec && rec.home && Math.hypot(rec.x - rec.home.x, rec.y - rec.home.y) < 0.1) quad(rec.x, 1.0, rec.y, 0.8, 0.8, false, col, 0.22 * k)
  }
  for (const it of st.list.all) { // decal vũng sáng cho MỌI đèn (rẻ, thay cho đèn thật ngoài pool)
    const d = LIGHT[it.type], sway = d.sway && typeof furnitureFx === 'function' ? furnitureFx(it, now).sway : 0
    quad(it.wx + it.w / 2 + sway * 0.3, 0.012, it.wy + it.d / 2 - sway * 0.3, d.R * 1.15, d.R * 1.15, true, '#ff9a3c', 0.11 * on) // vũng ấm vàng cam, mềm, alpha thấp; ngày tắt
  }
  st.glow.count = ng; st.glow.instanceMatrix.needsUpdate = true; st.glow.instanceColor.needsUpdate = true
  // đèn thành phố: đa số luôn sáng, vài ô đổi rất chậm (không làm vệt sáng chạy)
  let nd = 0
  for (const c of st.cityDots) {
    if (nd >= 256) break
    const hh = c.hh, bb = c.bb
    if (ih(hh, Math.floor((t + (hh & 4095)) / c.per)) % 9 === 0) continue
    const alongX = bb.max.x - bb.min.x >= bb.max.z - bb.min.z, len = alongX ? bb.max.x - bb.min.x : bb.max.z - bb.min.z, h = bb.max.y - bb.min.y
    const u = 0.06 + ((hh >>> 8) % 88) / 100 * 0.9, w = 0.08 + ((hh >>> 16) % 60) / 100 * 0.9
    D.position.set(alongX ? bb.min.x + u * len : bb.max.x + 0.006, bb.min.y + w * h * 0.75, alongX ? bb.max.z + 0.006 : bb.min.z + u * len)
    D.rotation.set(0, alongX ? 0 : Math.PI / 2, 0); D.scale.set(0.035, 0.035, 1); D.updateMatrix()
    st.dots.setMatrixAt(nd, D.matrix); st.dots.setColorAt(nd++, C.set((hh & 3) === 0 ? '#9fd0ff' : '#ffcf6a').multiplyScalar(0.5 + 0.2 * dark)) // dưới ngưỡng bloom
  }
  st.dots.count = nd; st.dots.instanceMatrix.needsUpdate = true; st.dots.instanceColor.needsUpdate = true
}
