// Chủ sở hữu: Design-Agent. buildRoom(room, mats) → Object3D (gốc = góc phòng); buildItem(item, mats) → Object3D (gốc = góc (wx, wy)).
// Toạ độ PLAN 10.4: ô (x, y) → (X = x, Z = y), Y lên; 1 ô = 1 đơn vị; bàn 0,75; ghế 0,45; tường 2,6.
// item.userData.fx(fx): bounce (px 2D → /32), tilt, squash, screen/screenMode, keys, sway, clock — Animation gọi mỗi frame.
// Đồ có hướng (kệ, sofa, bảng): rot 0 lưng sát −Z (mặt nhìn +Z); rot 1 lưng sát −X (mặt nhìn +X).
import * as THREE from 'three'
import { tickScreens, tickGlass, screenMaterial, screenFrameOffset, SCREEN_FR, roundedBox } from './materials.mjs'

const WALL_H = 2.6, WALL_T = 0.16, LOW_H = 0.8, PX = 2.6 / 70 // 2D px (wall 70 px) → units
const geoCache = new Map(), SIGN_TEX = new Map()
/** Rounded box mesh centred at (x, y, z). Geometries are cached by size. */
function rbox(w, h, d, r, mat, x = 0, y = 0, z = 0) {
  const k = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}|${r}`
  let geo = geoCache.get(k)
  if (!geo) { geo = roundedBox(w, h, d, Math.min(w, h, d) < 0.08 ? 1 : 2, Math.min(r, w / 2, h / 2, d / 2) || 0.001); geo.userData.shared = true; geoCache.set(k, geo) }
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m
}
function shared(k, make) { let geo = geoCache.get(k); if (!geo) { geo = make(); geo.userData.shared = true; geoCache.set(k, geo) } return geo }
function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 12) { const m = new THREE.Mesh(shared(`c${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), mat); m.position.set(x, y, z); return m }
function sph(r, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) { const m = new THREE.Mesh(shared(`s${r}`, () => new THREE.SphereGeometry(r, 16, 12)), mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m }
/** Tags static meshes for engine instancing (same shared geometry + shared material ⇒ same key). */
function tagStatic(o, mats) {
  const shared = new Set(Object.values(mats))
  o.traverse((m) => { if (m.isMesh && !m.isInstancedMesh && m.geometry.userData.shared && shared.has(m.material)) m.userData.instanceKey = m.geometry.uuid + '|' + m.material.uuid })
}
/** Box with UVs in world units / 2 (so repeat-wrapped textures tile at a constant size). */
function worldBox(w, h, d, mat, x, y, z) {
  const geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv, n = geo.attributes.normal
  for (let i = 0; i < uv.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i))
    const [su, sv] = ay > 0.5 ? [w, d] : ax > 0.5 ? [d, h] : [w, h]
    uv.setXY(i, uv.getX(i) * su / 2, uv.getY(i) * sv / 2)
  }
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m
}
const hash = (s) => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0 } return h >>> 0 }
const agentColor = (id) => (typeof colorOf === 'function' ? colorOf(id) : '#9b6bff')

// ---------- static merge (PLAN 10.10 perf): one draw call per material class per rigid group ----------
const _inv = new THREE.Matrix4(), _rel = new THREE.Matrix4()
/** Plain colour, opaque standard/physical material → can be baked into vertex colours. */
const plain = (m) => (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) && !m.map && !m.transparent && !m.emissiveMap && !m.vertexColors && (m.emissiveIntensity === 0 || m.emissive?.getHex() === 0)
/**
 * Merges the meshes of `group` (not crossing objects with userData.joint / userData.keep, never InstancedMesh, Sprite, Light)
 * into one mesh per material; plain colour materials collapse into one vertex-coloured mesh using `vcMat`.
 * Shadow flags are kept from the first mesh of each bucket. Returns the number of draw calls saved.
 */
export function mergeStatic(group, vcMat) {
  group.updateMatrixWorld(true); _inv.copy(group.matrixWorld).invert()
  const buckets = new Map(), victims = []
  const walk = (o) => {
    for (const c of o.children) {
      if (c.userData.joint || c.userData.keep || c.isSprite || c.isLight || c.visible === false) continue
      if (c.isInstancedMesh && !(vcMat && plain(c.material))) continue
      if (c.isMesh && !c.isSkinnedMesh) {
        const m = c.material, vc = !!vcMat && !Array.isArray(m) && (plain(m) || m === vcMat), key = vc ? 'vc' : Array.isArray(m) ? null : m.uuid
        if (key) { if (!buckets.has(key)) buckets.set(key, { mat: vc ? vcMat : m, vc, list: [] }); buckets.get(key).list.push(c) }
      }
      walk(c)
    }
  }
  walk(group)
  let saved = 0
  for (const b of buckets.values()) {
    if (b.list.length < 2 && !b.vc) continue
    const geos = []
    const one = (mesh, g, color) => {
      if (!g.index) { const n = g.attributes.position.count, idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1)) }
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
      const keepCol = b.vc && mesh.material === vcMat && g.attributes.color
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k) && !(keepCol && k === 'color')) g.deleteAttribute(k)
      if (b.vc && !keepCol) { const c = color ?? mesh.material.color, n = g.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b } g.setAttribute('color', new THREE.BufferAttribute(col, 3)) }
      geos.push(g)
    }
    for (const mesh of b.list) {
      _rel.multiplyMatrices(_inv, mesh.matrixWorld)
      if (mesh.isInstancedMesh) { // expand instances (leaves, books) into coloured geometry
        const im = new THREE.Matrix4(), cc = new THREE.Color()
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, im); im.premultiply(_rel)
          if (mesh.instanceColor) mesh.getColorAt(i, cc); else cc.setRGB(1, 1, 1)
          one(mesh, mesh.geometry.clone().applyMatrix4(im), cc.clone().multiply(mesh.material.color))
        }
        victims.push(mesh); continue
      }
      let g = mesh.geometry.clone().applyMatrix4(_rel)
      one(mesh, g); victims.push(mesh); continue
    }
    // concatenate (position/normal/uv[/color] + offset indices)
    let nv = 0, ni = 0
    for (const g of geos) { nv += g.attributes.position.count; ni += g.index.count }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = b.vc ? new Float32Array(nv * 3) : null, idx = new Uint32Array(ni)
    let ov = 0, oi = 0
    for (const g of geos) {
      const n = g.attributes.position.count
      pos.set(g.attributes.position.array, ov * 3); nor.set(g.attributes.normal.array, ov * 3); uv.set(g.attributes.uv.array, ov * 2); if (col) col.set(g.attributes.color.array, ov * 3)
      const ia = g.index.array; for (let i = 0; i < ia.length; i++) idx[oi + i] = ia[i] + ov
      ov += n; oi += ia.length; g.dispose()
    }
    const mg = new THREE.BufferGeometry()
    mg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); mg.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); mg.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    if (col) mg.setAttribute('color', new THREE.BufferAttribute(col, 3))
    mg.setIndex(new THREE.BufferAttribute(idx, 1)); mg.computeBoundingSphere()
    const merged = new THREE.Mesh(mg, b.mat); merged.name = 'merged'
    merged.userData.noShadow = b.list.every((m) => m.userData.noShadow)
    group.add(merged); saved += b.list.length - 1
  }
  for (const v of victims) v.removeFromParent()
  return saved
}

// ---------- room ----------
/** Door leaves (bug: walking through doors). u.doorLeaf = pivot at the hinge edge (or the sliding pane), u.doorSwing = { sign, slide?, axis?, base? }.
 *  open 0..1: hinged → rotation.y = sign × open × 95°; sliding → position[axis] = base + sign × open × slide. */
export const DOOR_MAX = 95 * Math.PI / 180
export function doorApply(u, open) {
  const s = u?.doorSwing; if (!s) return
  const v = Math.max(0, Math.min(1, open ?? 0))
  if (s.slide) u.doorLeaf.position[s.axis] = s.base + s.sign * v * s.slide; else u.doorLeaf.rotation.y = s.sign * v * DOOR_MAX
}
export function buildRoom(room, mats) {
  const g = new THREE.Group(), { w, d } = room
  let low = { back: false, left: false, desks: null }
  try { if (typeof ds_lowWalls === 'function') low = ds_lowWalls(room) } catch {}
  const hB = low.back ? LOW_H : WALL_H, hL = low.left ? LOW_H : WALL_H
  // thick slab: concrete top, dark sides
  const slab = worldBox(w, 0.3, d, [mats.slab, mats.slab, mats.floor, mats.slab, mats.slab, mats.slab], w / 2, -0.15, d / 2)
  slab.receiveShadow = true; g.add(slab)
  const lip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.012, 0.02), mats.frame); lip.position.set(w / 2, 0.001, d + 0.005); g.add(lip)
  const lip2 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, d + 0.02), mats.frame); lip2.position.set(w + 0.005, 0.001, d / 2); g.add(lip2)
  // dark carpet under the desk cluster
  if (false && low.desks) { // PLAN 10.11: one floor everywhere (project zones are glass rooms now)
    const k = low.desks, x0 = Math.max(0.2, k.x0 - room.x), z0 = Math.max(0.2, k.y0 - room.y), x1 = Math.min(w - 0.2, k.x1 - room.x), z1 = Math.min(d - 0.2, k.y1 - room.y)
    if (x1 > x0 && z1 > z0) { const c = worldBox(x1 - x0, 0.012, z1 - z0, mats.carpet, (x0 + x1) / 2, 0.006, (z0 + z1) / 2); c.userData.noShadow = true; g.add(c) }
  }
  // walls (back along X at z<0, left along Z at x<0), caps and baseboards
  // PLAN 10.13: the "3 o'clock" outer wall becomes a full-height glass curtain with the city behind
  const cs = curtainOf(room), curtB = cs === 'back', curtL = cs === 'left'
  if (curtB) curtainWall(g, 'x', w, mats); else {
    g.add(worldBox(w + WALL_T, hB, WALL_T, mats.wall, w / 2 - WALL_T / 2, hB / 2, -WALL_T / 2))
    g.add(rbox(w + WALL_T, 0.03, WALL_T + 0.02, 0.01, mats.wallCap, w / 2 - WALL_T / 2, hB + 0.015, -WALL_T / 2))
    g.add(rbox(w, 0.08, 0.02, 0.005, mats.baseboard, w / 2, 0.04, 0.01))
  }
  if (curtL) curtainWall(g, 'z', d, mats); else {
    g.add(worldBox(WALL_T, hL, d, mats.wall, -WALL_T / 2, hL / 2, d / 2))
    g.add(rbox(WALL_T + 0.02, 0.03, d, 0.01, mats.wallCap, -WALL_T / 2, hL + 0.015, d / 2))
    g.add(rbox(0.02, 0.08, d, 0.005, mats.baseboard, 0.01, 0.04, d / 2))
  }
  // door on the left wall (pivot at the hinge → userData.door.rotation.y = open angle)
  const dz = (room.door?.y ?? room.y + 1.6) - room.y
  if (dz - 0.6 >= 0 && dz + 0.6 <= d && hL > 2.2 && !curtL) {
    const frame = new THREE.Group()
    frame.add(rbox(0.06, 2.12, 0.06, 0.01, mats.frame, 0.03, 1.06, dz - 0.62), rbox(0.06, 2.12, 0.06, 0.01, mats.frame, 0.03, 1.06, dz + 0.62), rbox(0.06, 0.06, 1.3, 0.01, mats.frame, 0.03, 2.12, dz))
    const pivot = new THREE.Group(); pivot.position.set(0.03, 0, dz - 0.58)
    const leaf = rbox(0.045, 2.05, 1.14, 0.012, mats.walnut, 0, 1.03, 0.57) // plain walnut → leaf + handle merge: 2 meshes (wood/handle + glass)
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.36), mats.glass); pane.position.set(0, 1.45, 0.57)
    const handle = rbox(0.05, 0.03, 0.16, 0.012, mats.chrome, 0.05, 1.0, 1.0)
    pivot.add(leaf, pane, handle); frame.add(pivot); g.add(frame)
    g.userData.door = pivot; pivot.userData.joint = true
    g.userData.doorLeaf = pivot; g.userData.doorSwing = { sign: 1 } // hinge at the low-z jamb, swings into the room (+x)
    g.userData.setOpen = (v) => doorApply(g.userData, v) // call each frame with the room door's open 0..1
  }
  // back/left wall: vertical panels + warm sconces with a light pool (PLAN 10.9), kept clear of wall items
  if (hB > 2 || hL > 2) {
    const panelM = mats.wallCap
    for (let x = 1.2; x < w - 0.2 && hB > 2 && !curtB; x += 1.2) g.add(rbox(0.04, hB - 0.3, 0.02, 0.006, panelM, x, (hB - 0.3) / 2 + 0.1, 0.01))
    for (let z = 1.2; z < d - 0.2 && hL > 2 && !curtL; z += 1.2) g.add(rbox(0.02, hL - 0.3, 0.04, 0.006, panelM, 0.01, (hL - 0.3) / 2 + 0.1, z))
    let wallItems = []
    try { wallItems = getLayout().items.filter((i) => i.room === room.id && i.def?.layer === 'wall' && i.type !== 'pendant') } catch {}
    const busy = (along, t) => wallItems.some((i) => (i.rot % 2 ? along === 'z' && Math.abs(i.wy - room.y + i.d / 2 - t) < i.d / 2 + 0.5 : along === 'x' && Math.abs(i.wx - room.x + i.w / 2 - t) < i.w / 2 + 0.5))
    const pool = poolTexture()
    const sconce = (along, t) => {
      const s2 = new THREE.Group(), lampM = mats.shade
      s2.add(rbox(0.16, 0.22, 0.09, 0.03, mats.frame, 0, 1.9, 0.045), rbox(0.12, 0.08, 0.1, 0.03, lampM, 0, 1.98, 0.08))
      const washM = new THREE.MeshBasicMaterial({ map: pool, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }); WASH.add(washM)
      const wash = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.6), washM)
      wash.position.set(0, 1.75, 0.012); wash.userData.noShadow = true; s2.add(wash)
      if (along === 'x') s2.position.set(t, 0, 0); else { s2.rotation.y = Math.PI / 2; s2.position.set(0, 0, t) }
      g.add(s2)
    }
    for (let x = 2.4; x < w - 1 && hB > 2 && !curtB; x += 4.8) if (!busy('x', x)) sconce('x', x)
    for (let z = 2.4; z < d - 1 && hL > 2 && !curtL; z += 4.8) if (!busy('z', z) && Math.abs(z - dz) > 1.2) sconce('z', z)
  }
  if (office?.config?.theme?.glass !== false) frontRail(g, w, d, mats)
  mergeStatic(g, mats.vc)
  if (g.userData.doorLeaf) mergeStatic(g.userData.doorLeaf, mats.vc)
  return g
}

let POOL = null
/** Which outer wall of `room` is the glass curtain: Feature's room.curtainSide, else (until it lands) the back wall of rooms
 *  on the building's back edge — the wall on the right of the screen in the default camera ("3 o'clock"). */
function curtainOf(room) {
  const v = room.curtainSide
  if (v === 'back' || v === 'z' || v === 'n') return 'back'
  if (v === 'left' || v === 'x' || v === 'w') return 'left'
  if (v === null || v === false || v === 'none') return null
  if (v !== undefined) return null
  try { return Math.abs(room.y - getLayout().bounds.minY) < 0.01 ? 'back' : null } catch { return null }
}
const CITY = new Map() // `${layer}|${bucket}` → CanvasTexture
const BEACONS = [] // per layer: [[u, v], ...] in texture space (night layout)
/** City layer texture for a light bucket: 0 day, 1 dusk, 2 night. Layer 0 = far (sky + low towers) … 2 = near (big, detailed). */
function cityTex(layer, bucket) {
  const key = layer + '|' + bucket
  let t = CITY.get(key)
  if (t) return t
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')
  let sd = 1234 + layer * 977
  const r = () => ((sd = (sd * 1103515245 + 12345) >>> 0) % 10000) / 10000
  if (layer === 0) { // sky
    const sky = x.createLinearGradient(0, 0, 0, H)
    const stops = [['#bcd9f2', '#e8f2fb'], ['#3b2b5e', '#f08a5d'], ['#070b22', '#1c2350']][bucket]
    sky.addColorStop(0, stops[0]); sky.addColorStop(1, stops[1]); x.fillStyle = sky; x.fillRect(0, 0, W, H)
    if (bucket === 2) for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(255,255,255,${r() * 0.7})`; x.fillRect(r() * W, r() * H * 0.5, 1.5, 1.5) }
  }
  // towers: layer 0 far/low/hazy, layer 2 near/tall/detailed
  const body = [['#9fb3c4', '#8aa0b4', '#6f8597'], ['#4a3e5c', '#3a3150', '#2c2640'], ['#11142a', '#0c0f22', '#080a18']][bucket][layer]
  const winOn = [0, 0.18, 0.32][bucket], minH = [0.25, 0.4, 0.55][layer], maxH = [0.55, 0.8, 0.98][layer]
  let bx = -10
  while (bx < W) {
    const bw = (layer === 2 ? 70 : layer === 1 ? 50 : 34) + r() * 60, bh = H * (minH + r() * (maxH - minH)), top = H - bh
    x.fillStyle = body; x.fillRect(bx, top, bw, bh)
    if (bucket === 0) { const g = x.createLinearGradient(bx, 0, bx + bw, 0); g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,0.12)'); x.fillStyle = g; x.fillRect(bx, top, bw, bh) } // glass sheen
    const cw = layer === 2 ? 9 : 6, ch = layer === 2 ? 12 : 8
    for (let wy = top + 8; wy < H - 6; wy += ch) for (let wx = bx + 5; wx < bx + bw - 6; wx += cw) {
      if (bucket === 0) { if (r() < 0.5) { x.fillStyle = 'rgba(210,230,245,0.35)'; x.fillRect(wx, wy, cw - 3, ch - 4) } continue }
      if (r() < winOn) { x.fillStyle = r() < 0.75 ? '#ffd28a' : '#dfeaff'; x.globalAlpha = 0.65 + r() * 0.35; x.fillRect(wx, wy, cw - 3, ch - 4); x.globalAlpha = 1 }
    }
    if (bucket === 2 && layer >= 1 && r() < 0.6) (BEACONS[layer] ??= []).push([(bx + bw / 2) / W, (top - 3) / H]) // roof light: drawn live as Points (blinks)
    bx += bw + (layer === 0 ? 4 : 14 + r() * 30)
  }
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.shared = true
  CITY.set(key, t)
  return t
}
/** Full-height curtain wall along `along` ('x' = back wall at z = 0, 'z' = left wall at x = 0), city layers behind (cheap planes). */
function curtainWall(g, along, len, mats) {
  const H = WALL_H, cw = new THREE.Group()
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(len, H), mats.glass); pane.position.set(len / 2, H / 2, 0); pane.userData.noShadow = true; cw.add(pane)
  cw.add(rbox(len, 0.06, 0.08, 0.01, mats.matteBlack, len / 2, 0.03, 0), rbox(len, 0.06, 0.08, 0.01, mats.matteBlack, len / 2, H - 0.03, 0), rbox(len, 0.035, 0.06, 0.01, mats.matteBlack, len / 2, 0.9, 0))
  for (let u = 0; u <= len + 0.01; u += 1) cw.add(rbox(0.035, H, 0.07, 0.01, mats.matteBlack, Math.min(u, len - 0.02), H / 2, 0))
  // city: 3 planes stepping back (parallax), wider and taller the farther they are
  // PLAN 10.17: the city lives only inside the glass — 3 planes the exact size of the curtain, a few cm behind it
  const layers = [], rx = len / (H * 2) // keep the 2:1 city texture undistorted along the wall
  const maps = {}
  const mapFor = (L, b) => { // per-wall repeat, one clone per layer × bucket
    const k = L + '|' + b
    if (!maps[k]) { const t = cityTex(L, b).clone(); t.wrapS = THREE.RepeatWrapping; t.repeat.set(rx, 1); t.needsUpdate = true; maps[k] = t }
    return maps[k]
  }
  for (const [L, dist] of [[0, 0.09], [1, 0.06], [2, 0.03]]) {
    const m = new THREE.MeshBasicMaterial({ map: mapFor(L, 2), transparent: L > 0, depthWrite: L === 0, toneMapped: false, fog: false })
    const wdt = len, hgt = H
    const p = new THREE.Mesh(new THREE.PlaneGeometry(wdt, hgt), m); p.position.set(len / 2, hgt / 2, -dist); p.userData.noShadow = true; p.userData.keep = true
    cw.add(p); layers.push(p)
    if (L > 0) { // blinking roof beacons: 3 phase groups, opacity from Animation's an_beacon(seed) (cheap: one uniform each)
      cityTex(L, 2) // make sure the night layout (and its beacon list) exists
      for (let gi = 0; gi < 3; gi++) {
        const pts = []
        for (const [i, [u, v]] of (BEACONS[L] ?? []).entries()) if (i % 3 === gi) for (let k = 0; k < Math.ceil(rx); k++) { const f = (u + k) / rx; if (f < 1) pts.push([f, v]) } // every texture repeat
        const pos = new Float32Array(pts.length * 3)
        pts.forEach(([u, v], i) => { pos[i * 3] = (u - 0.5) * wdt; pos[i * 3 + 1] = (0.5 - v) * hgt; pos[i * 3 + 2] = 0.02 })
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
        const pm = new THREE.PointsMaterial({ color: '#ff3b3b', size: L === 2 ? 6 : 4, sizeAttenuation: false, transparent: true, depthWrite: false, toneMapped: false })
        const beacon = new THREE.Points(geo, pm), seed = L * 3 + gi
        beacon.onBeforeRender = () => { pm.opacity = typeof an_beacon === 'function' ? an_beacon(seed) : 0.5 + 0.5 * Math.sin(performance.now() / 1400 + seed * 2.1) }
        beacon.userData.night = true; p.add(beacon)
      }
    }
  }
  let bucket = 2
  layers[2].onBeforeRender = () => { // swap the cached day / dusk / night textures when the light level crosses a bucket
    const lv = lightLevel(), b = lv < 0.3 ? 0 : lv < 0.7 ? 1 : 2
    if (b === bucket) return
    bucket = b; layers.forEach((p, i) => { p.material.map = mapFor(i, b); p.material.needsUpdate = true; for (const c of p.children) if (c.userData.night) c.visible = b === 2 })
  }
  if (along === 'z') { cw.rotation.y = Math.PI / 2; cw.position.set(0, 0, len) }
  g.add(cw)
}
/** Soft warm radial light pool for wall washes (additive). */
function poolTexture() {
  if (POOL) return POOL
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')
  const gr = x.createRadialGradient(64, 40, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(255,200,130,0.55)'); gr.addColorStop(0.45, 'rgba(255,170,90,0.18)'); gr.addColorStop(1, 'rgba(255,150,80,0)')
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128)
  POOL = new THREE.CanvasTexture(c); POOL.colorSpace = THREE.SRGBColorSpace; POOL.userData.shared = true
  return POOL
}
/** Glass railing along the two open front edges (PLAN 9.1), black aluminium posts. Built with the room. */
function frontRail(g, w, d, mats) {
  const H = 1.05
  for (const [len, along] of [[w, 'x'], [d, 'z']]) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(along === 'x' ? len : 0.02, H, along === 'x' ? 0.02 : len), mats.glass)
    pane.position.set(along === 'x' ? len / 2 : w, H / 2 + 0.02, along === 'x' ? d : len / 2); pane.userData.noShadow = true; g.add(pane)
    g.add(rbox(along === 'x' ? len : 0.05, 0.05, along === 'x' ? 0.05 : len, 0.012, mats.frame, along === 'x' ? len / 2 : w, H + 0.03, along === 'x' ? d : len / 2))
    const n = Math.max(1, Math.round(len / 1.5))
    for (let i = 0; i <= n; i++) { const t = i / n * len; g.add(rbox(0.05, H + 0.05, 0.05, 0.01, mats.frame, along === 'x' ? t : w, (H + 0.05) / 2, along === 'x' ? d : t)) }
  }
}

// ---------- items ----------
/** Ergonomic chair: 5-star base on casters, gas lift, fabric seat, mesh back, armrests. Faces −Z (back toward +Z) before `rotY`. */
function chair(mats, rotY = 0) {
  const c = new THREE.Group()
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2, leg = rbox(0.3, 0.035, 0.05, 0.012, mats.frame, Math.cos(a) * 0.14, 0.075, Math.sin(a) * 0.14)
    leg.rotation.y = -a; c.add(leg)
    c.add(sph(0.035, mats.plasticBlack, Math.cos(a) * 0.28, 0.035, Math.sin(a) * 0.28))
  }
  c.add(cyl(0.045, 0.045, 0.06, mats.frame, 0, 0.09, 0), cyl(0.022, 0.022, 0.26, mats.chrome, 0, 0.24, 0))
  c.add(rbox(0.5, 0.08, 0.48, 0.035, mats.chairFabric, 0, 0.42, 0))
  c.add(rbox(0.06, 0.05, 0.3, 0.02, mats.plasticBlack, -0.26, 0.6, -0.02), rbox(0.06, 0.05, 0.3, 0.02, mats.plasticBlack, 0.26, 0.6, -0.02))
  c.add(rbox(0.03, 0.17, 0.03, 0.01, mats.frame, -0.26, 0.5, 0.02), rbox(0.03, 0.17, 0.03, 0.01, mats.frame, 0.26, 0.5, 0.02))
  const back = rbox(0.46, 0.58, 0.05, 0.03, mats.chairMesh, 0, 0.8, 0.25); back.rotation.x = -0.12; c.add(back)
  c.add(rbox(0.04, 0.3, 0.04, 0.01, mats.frame, 0, 0.5, 0.23))
  c.add(rbox(0.3, 0.1, 0.05, 0.02, mats.plasticBlack, 0, 1.12, 0.29))
  c.rotation.y = rotY
  c.userData.static = true
  return c
}

function monitor(mats, mode, facing, mat, shift = 0) {
  const m = new THREE.Group()
  m.add(rbox(0.24, 0.015, 0.16, 0.006, mats.frame, 0, 0.008, 0), rbox(0.04, 0.24, 0.025, 0.008, mats.frame, 0, 0.13, -0.03 * facing))
  const body = rbox(0.7, 0.43, 0.035, 0.016, mats.plasticBlack, 0, 0.46, 0)
  const pg = new THREE.PlaneGeometry(0.665, 0.395)
  if (shift) { const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) + shift) } // 2nd screen: other frame of the loop
  const scr = new THREE.Mesh(pg, mat ?? mats['screen_' + mode] ?? mats.screen_off)
  scr.position.set(0, 0.46, (0.035 / 2 + 0.002) * facing) // just in front of the 0.035-deep body (was buried at 0.0165 since 10.10); if (facing < 0) scr.rotation.y = Math.PI; scr.userData.noShadow = true
  m.add(body, scr); m.userData.screen = scr
  return m
}

function keyboard(mats) {
  const k = new THREE.Group()
  k.add(rbox(0.46, 0.018, 0.16, 0.006, mats.plasticBlack, 0, 0.009, 0))
  for (let r = 0; r < 4; r++) k.add(rbox(r === 3 ? 0.2 : 0.42, 0.008, 0.026, 0.003, mats.keycap, 0, 0.022, -0.05 + r * 0.033)) // key rows (merge into the desk)
  const strip = new THREE.Mesh(shared('kbStrip', () => new THREE.BoxGeometry(0.09, 0.004, 0.03)), mats.keycapHit); strip.visible = false; strip.userData.keep = true; k.add(strip)
  k.userData.strip = strip
  return k
}
let KEYMAT = null
/** Key rows painted once (keyboard = 1 slab + 1 textured plane, PLAN 10.10). */
function keyMaterial() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 80; const x = c.getContext('2d')
  x.fillStyle = '#16171c'; x.fillRect(0, 0, 256, 80)
  for (let r = 0; r < 4; r++) for (let i = 0; i < 13; i++) { if (r === 3 && i > 3 && i < 9) continue; x.fillStyle = '#34363f'; x.fillRect(3 + i * 19.4, 3 + r * 19, 16, 15); x.fillStyle = '#ffffff14'; x.fillRect(3 + i * 19.4, 3 + r * 19, 16, 2) }
  x.fillStyle = '#34363f'; x.fillRect(3 + 4 * 19.4, 60, 19.4 * 5 - 3, 15)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.shared = true
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55 })
}
/** fx.keys: one short strip of keys sinks and glows where the finger lands. */
function pressKey(kb, amount, t) {
  const st = kb.userData.strip
  st.visible = amount > 0.05
  if (st.visible) { const i = Math.floor(t / 110) * 7 + 3; st.position.set(-0.17 + (i % 5) * 0.085, 0.0185 - 0.003 * amount, -0.05 + ((i >> 2) % 4) * 0.033) }
}

function leafGeo() {
  const geo = new THREE.PlaneGeometry(0.09, 0.42, 1, 6), p = geo.attributes.position
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 0.21, w = Math.sin(Math.min(1, y / 0.42) * Math.PI) ; p.setX(i, p.getX(i) * (0.25 + w)); p.setZ(i, -y * y * 0.9); p.setY(i, y) }
  geo.computeVertexNormals(); geo.userData.shared = true
  return geo
}
let LEAF = null
/** Leafy crown (instanced) rooted at (0,0,0); size ≈ scale. */
function leaves(mats, scale, seedS, n = 16) {
  LEAF ??= leafGeo()
  const g = new THREE.Group(), im = new THREE.InstancedMesh(LEAF, mats.leaf, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler()
  let s = seedS
  const r = () => ((s = (s * 1103515245 + 12345) >>> 0) % 1000) / 1000
  for (let i = 0; i < n; i++) {
    const yaw = i / n * Math.PI * 2 + r() * 0.5, tilt = 0.15 + r() * 0.75, k = scale * (0.7 + r() * 0.5)
    e.set(-tilt, yaw, 0, 'YXZ'); q.setFromEuler(e); m.compose(new THREE.Vector3(0, r() * 0.06 * scale, 0), q, new THREE.Vector3(k, k, k)); im.setMatrixAt(i, m)
    im.setColorAt(i, new THREE.Color().setHSL(0.33 + r() * 0.05, 0.42, 0.22 + r() * 0.14))
  }
  g.add(im)
  return g
}

/** Canonical build in (length L along X, depth D along Z, front +Z) → placed for rot 0/1. */
function orient(inner, item, L) { if (item.rot % 2) { inner.rotation.y = Math.PI / 2; inner.position.z = L } return inner }

const BUILD = {
  desk(item, mats, g0) {
    // PLAN 10.12: build canonically (length on X, chair on +Z), then turn about the centre by deskDir 0..3
    const dir = typeof deskDir === 'function' ? deskDir(item) : (item.rot % 2 ? ((item.facing ?? 1) < 0 ? 3 : 1) : ((item.facing ?? 1) < 0 ? 2 : 0))
    const w = item.rot % 2 ? item.d : item.w, d = item.rot % 2 ? item.w : item.d, f = 1, top = 0.75
    const g = new THREE.Group(), pivot = new THREE.Group()
    pivot.position.set(item.w / 2, 0, item.d / 2); pivot.rotation.y = [0, -Math.PI / 2, Math.PI, Math.PI / 2][dir & 3]
    g.position.set(-w / 2, 0, -d / 2); pivot.add(g); g0.add(pivot)
    const body = new THREE.Group(), stuff = new THREE.Group()
    body.add(rbox(w, 0.045, d, 0.02, mats.deskTop, w / 2, top - 0.022, d / 2))
    for (const x of [0.05, w - 0.05]) { body.add(rbox(0.05, top - 0.04, 0.05, 0.01, mats.frame, x, (top - 0.04) / 2, 0.1), rbox(0.05, top - 0.04, 0.05, 0.01, mats.frame, x, (top - 0.04) / 2, d - 0.1), rbox(0.05, 0.05, d - 0.2, 0.01, mats.frame, x, 0.06, d / 2)) }
    body.add(rbox(w - 0.1, 0.05, 0.04, 0.01, mats.frame, w / 2, top - 0.08, f > 0 ? 0.08 : d - 0.08))
    body.add(rbox(0.42, 0.56, d - 0.18, 0.02, mats.pedestal, 0.3, 0.3, d / 2))
    for (let i = 0; i < 3; i++) body.add(rbox(0.12, 0.015, 0.012, 0.004, mats.chrome, 0.3, 0.14 + i * 0.18, f > 0 ? d - 0.08 : 0.08))
    // two monitors on stands, screens toward the chair side
    const n = item.monitors ?? item.def?.monitors ?? 2, mz = f > 0 ? 0.2 : d - 0.2, scr = []
    const scrMats = { code: screenMaterial('code') }
    for (let i = 0; i < Math.min(2, n); i++) { const mo = monitor(mats, 'code', f, scrMats.code, i * 3); mo.position.set(w / 2 + (n >= 2 ? (i ? 0.37 : -0.37) : 0), top, mz); if (n >= 2) mo.rotation.y = (i ? -0.12 : 0.12) * f; stuff.add(mo); scr.push(mo.userData.screen) }
    const DA = typeof DESK_ANCHOR === 'object' ? DESK_ANCHOR : { keyDepth: 0.18, mouseSide: 0.36 } // Feature's shared anchors (40-layout.js)
    const kbz = f > 0 ? d - DA.keyDepth : DA.keyDepth, kb = keyboard(mats); kb.position.set(w / 2, top, kbz); if (f < 0) kb.rotation.y = Math.PI; stuff.add(kb)
    stuff.add(sph(0.035, mats.plasticWhite, w / 2 + DA.mouseSide, top + 0.018, kbz, 1, 0.55, 1.4))
    stuff.add(rbox(0.22, 0.004, 0.28, 0.002, mats.paper, 0.22 + 0.04, top + 0.003, kbz - 0.05 * f))
    const mug = new THREE.Group(), mm = new THREE.MeshStandardMaterial({ color: agentColor(item.agent ?? item.id), roughness: 0.35 })
    mug.add(cyl(0.04, 0.036, 0.1, mm, 0, 0.05, 0), cyl(0.034, 0.034, 0.005, mats.coffeeLiquid, 0, 0.096, 0))
    const hdl = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.007, 8, 16, Math.PI), mm); hdl.position.set(0.04, 0.05, 0); hdl.rotation.z = -Math.PI / 2; mug.add(hdl)
    mug.position.set(w - 0.2, top, kbz - 0.05 * f); mug.userData.joint = true; mug.traverse((m) => { m.userData.noShadow = true }); stuff.add(mug) // own mesh: hidden while the robot holds its cup (fx.cupHeld)
    const pot = cyl(0.05, 0.04, 0.08, mats.ceramic, 0.12, top + 0.04, mz); const pl = leaves(mats, 0.28, hash(item.id), 9); pl.position.set(0.12, top + 0.08, mz)
    stuff.add(pot, pl)
    // seeded clutter (PLAN 10.9): paper stack, notebook + pen, pen cup, second mini plant, sticky notes on the monitor
    const hs = hash(item.id + 'c'), pick = (k) => (hs >>> k) & 1
    if (pick(1)) for (let i = 0; i < 3; i++) { const p = rbox(0.2, 0.006, 0.27, 0.002, mats.paper, w - 0.5 + i * 0.006, top + 0.004 + i * 0.006, kbz + 0.02 * f + i * 0.004); p.rotation.y = (i - 1) * 0.08; stuff.add(p) }
    if (pick(2)) { const nb = rbox(0.16, 0.012, 0.22, 0.004, new THREE.MeshStandardMaterial({ color: ['#c0504d', '#3e6fb0', '#3f8f6a'][hs % 3], roughness: 0.6 }), 0.62, top + 0.007, kbz); nb.rotation.y = 0.2; stuff.add(nb, rbox(0.12, 0.008, 0.008, 0.003, mats.chrome, 0.62, top + 0.017, kbz)) }
    if (pick(3)) { stuff.add(cyl(0.032, 0.028, 0.09, mats.pedestal, w - 0.12, top + 0.045, mz + 0.1 * f)); for (let i = 0; i < 3; i++) { const pn = cyl(0.004, 0.004, 0.12, [mats.frame, mats.keycapHit, mats.chrome][i], w - 0.12 + (i - 1) * 0.01, top + 0.12, mz + 0.1 * f, 6); pn.rotation.z = (i - 1) * 0.15; stuff.add(pn) } }
    if (pick(4)) { const p2 = cyl(0.04, 0.032, 0.07, mats.potGray, w - 0.35, top + 0.035, mz); const l2 = leaves(mats, 0.22, hs, 7); l2.position.set(w - 0.35, top + 0.07, mz); stuff.add(p2, l2) }
    if (pick(5)) { const sn = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.06), new THREE.MeshStandardMaterial({ color: '#f6c453', roughness: 0.8 })); sn.position.set(w / 2 - 0.66, top + 0.6, mz + 0.018 * f); if (f < 0) sn.rotation.y = Math.PI; stuff.add(sn) }
    g.add(body, stuff)
    // chair exactly at L.seat (desk edge + 0.35), facing the desk; rotates with the sitter's chairRot (fx hook)
    const seatOff = 0.35, ch = chair(mats, f > 0 ? 0 : Math.PI); ch.userData.static = false; ch.position.set(w / 2, 0, f > 0 ? d + seatOff : -seatOff); g.add(ch)
    // both screens in one mesh (they always switch mode together); keyboard is static clutter except its key strip
    const scrG = new THREE.Group(); scrG.userData.joint = true; stuff.add(scrG)
    for (const s2 of scr) scrG.attach(s2)
    mergeStatic(scrG, null)
    scr.length = 0; scr.push(...scrG.children.filter((m) => m.isMesh))
    ch.userData.joint = true
    g0.userData.parts = { body, stuff, scr, kb, chair: ch, chairYaw: ch.rotation.y, mug, scrMats, seed: hash(item.id) % SCREEN_FR, mode: 'code' }
  },
  meeting(item, mats, g) {
    const { w, d } = item, cx = w / 2, cz = d / 2
    g.add(rbox(w, 0.05, d, 0.02, mats.wood, cx, 0.745, cz))
    for (const [x, z] of [[0.25, 0.2], [w - 0.25, 0.2], [0.25, d - 0.2], [w - 0.25, d - 0.2]]) g.add(rbox(0.05, 0.72, 0.05, 0.01, mats.frame, x, 0.36, z))
    g.add(rbox(0.42, 0.012, 0.3, 0.004, mats.paper, cx - 0.4, 0.776, cz), rbox(0.34, 0.015, 0.24, 0.005, mats.plasticBlack, cx + 0.3, 0.778, cz - 0.1))
    let seats = []
    try { seats = getLayout().meetingSeats(item.room).filter((s) => Math.abs(s.x - (item.wx + cx)) < w / 2 + 1.3 && Math.abs(s.y - (item.wy + cz)) < d / 2 + 1.3) } catch {}
    for (const s of seats) { const lx = s.x - item.wx, lz = s.y - item.wy, ch = chair(mats, Math.atan2(lx - cx, lz - cz)); ch.position.set(lx, 0, lz); g.add(ch) }
  },
  plant(item, mats, g) {
    const k = Math.min(item.w, item.d), cx = item.w / 2, cz = item.d / 2
    g.add(cyl(0.2 * k, 0.15 * k, 0.4 * k, mats.ceramic, cx, 0.2 * k, cz), cyl(0.185 * k, 0.185 * k, 0.01, mats.soil, cx, 0.395 * k, cz))
    const crown = leaves(mats, 1.25 * k, hash(item.id), 18); crown.position.set(cx, 0.38 * k, cz); g.add(crown)
    g.userData.sway = crown; crown.userData.joint = true
  },
  planter(item, mats, g) {
    const along = item.w >= item.d, L = along ? item.w : item.d
    g.add(rbox(item.w, 0.36, item.d, 0.02, mats.wood, item.w / 2, 0.18, item.d / 2))
    const n = Math.max(2, Math.round(L / 0.7))
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * L, c = leaves(mats, 0.7, hash(item.id) + i * 31, 12); c.position.set(along ? t : item.w / 2, 0.36, along ? item.d / 2 : t); g.add(c) }
  },
  coffee(item, mats, g) {
    const { w, d } = item
    g.add(rbox(w, 0.86, d, 0.02, mats.door, w / 2, 0.43, d / 2), rbox(w + 0.04, 0.04, d + 0.04, 0.01, mats.deskTop, w / 2, 0.88, d / 2))
    g.add(rbox(0.42, 0.48, 0.36, 0.04, mats.pedestal, w / 2, 1.14, 0.32), rbox(0.36, 0.04, 0.3, 0.02, mats.metal, w / 2, 1.39, 0.32))
    g.add(rbox(0.16, 0.06, 0.012, 0.004, mats.screen_term, w / 2 + 0.06, 1.26, 0.505))
    g.add(cyl(0.035, 0.03, 0.08, mats.ceramic, w / 2, 0.94, 0.55), cyl(0.04, 0.036, 0.1, mats.ceramic, w / 2 + 0.3, 0.95, 0.7))
  },
  bookshelf(item, mats, g, H = 2.0, rows = 5) {
    const along = item.rot % 2 === 0, L = along ? item.w : item.d, D = along ? item.d : item.w, inner = new THREE.Group(), T = 0.035
    inner.add(rbox(T, H, D, 0.008, mats.wood, T / 2, H / 2, D / 2), rbox(T, H, D, 0.008, mats.wood, L - T / 2, H / 2, D / 2), rbox(L, 0.02, D, 0.004, mats.woodLight, L / 2, H / 2, 0.01))
    const cols = Math.max(1, Math.round(L / 0.7)), cw = L / cols
    for (let c = 1; c < cols; c++) inner.add(rbox(T * 0.8, H - 0.05, D - 0.03, 0.006, mats.wood, c * cw, H / 2, D / 2))
    const sh = (H - 0.05) / rows
    for (let r = 0; r <= rows; r++) inner.add(rbox(L, T, D, 0.008, mats.wood, L / 2, 0.02 + r * sh, D / 2))
    // books (instanced, per-instance colour), a few plants / boxes
    let s = hash(item.id)
    const rr = () => ((s = (s * 1103515245 + 12345) >>> 0) % 1000) / 1000
    const pal = ['#b94a48', '#3e6fb0', '#d39b35', '#3f8f6a', '#7b5aa6', '#c8693f', '#e7e0cc', '#2f7d86', '#5d4636']
    const bookGeo = new THREE.BoxGeometry(1, 1, 1), M = new THREE.Matrix4(), max = Math.ceil(L / 0.04) * rows
    const books = new THREE.InstancedMesh(bookGeo, mats.book, max); let n = 0
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const kind = rr()
      const x0 = c * cw + T, x1 = (c + 1) * cw - T, y0 = 0.02 + r * sh + T / 2
      if (kind < 0.15) { const pot = cyl(0.06, 0.05, 0.1, mats.ceramic, (x0 + x1) / 2, y0 + 0.05, D / 2); const lv = leaves(mats, 0.3, s, 8); lv.position.set((x0 + x1) / 2, y0 + 0.1, D / 2); inner.add(pot, lv); continue }
      if (kind < 0.25) { inner.add(rbox((x1 - x0) * 0.7, sh * 0.35, D * 0.7, 0.01, mats.woodLight, (x0 + x1) / 2, y0 + sh * 0.175, D / 2)); continue }
      let x = x0 + 0.01
      while (x < x1 - 0.05 && n < max) {
        const bw = 0.025 + rr() * 0.03, bh = sh * (0.55 + rr() * 0.32), lean = x > x1 - 0.12 && rr() < 0.3 ? 0.25 : 0
        M.makeRotationZ(-lean).premultiply(new THREE.Matrix4().makeTranslation(x + bw / 2 + lean * bh / 2, y0 + bh / 2, D * 0.55)).multiply(new THREE.Matrix4().makeScale(bw, bh, D * 0.7))
        books.setMatrixAt(n, M); books.setColorAt(n, new THREE.Color(pal[Math.floor(rr() * pal.length)])); n++
        x += bw + 0.003
        if (lean) break
      }
    }
    books.count = n; inner.add(books)
    g.add(orient(inner, item, L))
  },
  shelf(item, mats, g) { BUILD.bookshelf(item, mats, g, 0.9, 2) },
  sofa(item, mats, g) {
    const along = item.rot % 2 === 0, L = along ? item.w : item.d, D = along ? item.d : item.w, s = new THREE.Group()
    s.add(rbox(L, 0.16, D, 0.05, mats.sofaDark, L / 2, 0.12, D / 2))
    for (const x of [0.12, L - 0.12]) s.add(rbox(0.24, 0.56, D, 0.09, mats.sofa, x, 0.3, D / 2))
    s.add(rbox(L - 0.4, 0.5, 0.24, 0.09, mats.sofa, L / 2, 0.5, 0.14))
    const sw = (L - 0.48) / 2
    for (const i of [0, 1]) { s.add(rbox(sw - 0.02, 0.16, D - 0.3, 0.07, mats.sofa, 0.24 + sw * (i + 0.5), 0.3, D / 2 + 0.1)); s.add(rbox(sw - 0.06, 0.4, 0.16, 0.08, mats.sofa, 0.24 + sw * (i + 0.5), 0.62, 0.3)) }
    const p1 = rbox(0.3, 0.3, 0.1, 0.06, mats.pillowA, 0.42, 0.58, 0.42); p1.rotation.z = 0.2
    const p2 = rbox(0.3, 0.3, 0.1, 0.06, mats.pillowB, L - 0.42, 0.58, 0.42); p2.rotation.z = -0.15
    s.add(p1, p2)
    for (const x of [0.1, L - 0.1]) for (const z of [0.1, D - 0.1]) s.add(cyl(0.02, 0.015, 0.06, mats.frame, x, 0.03, z, 10))
    g.add(orient(s, item, L))
  },
  coffeeTable(item, mats, g) {
    const cx = item.w / 2, cz = item.d / 2, r = Math.min(item.w, item.d) * 0.45
    g.add(cyl(r, r, 0.04, mats.wood, cx, 0.42, cz, 20), cyl(0.04, 0.05, 0.4, mats.frame, cx, 0.2, cz), cyl(0.2, 0.22, 0.02, mats.frame, cx, 0.01, cz, 16))
    g.add(cyl(0.035, 0.03, 0.08, mats.ceramic, cx + 0.12, 0.48, cz - 0.08), rbox(0.2, 0.03, 0.15, 0.005, mats.screen_doc, cx - 0.14, 0.455, cz + 0.06))
  },
  floorLamp(item, mats, g) {
    const cx = item.w / 2, cz = item.d / 2
    g.add(cyl(0.14, 0.16, 0.03, mats.frame, cx, 0.015, cz, 16), cyl(0.012, 0.012, 1.45, mats.frame, cx, 0.75, cz, 10))
    const shadeM = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.26, 28, 1, true), mats.shade); shadeM.position.set(cx, 1.55, cz); shadeM.userData.noShadow = true
    g.add(shadeM, sph(0.05, mats.bulb, cx, 1.5, cz))
    const light = new THREE.PointLight('#ffc98a', 2.4, 4.5, 1.6); light.position.set(cx, 1.45, cz) // no shadow: a point light shadow re-renders the scene 6× (PLAN 10.10)
    g.add(light); g.userData.light = light
  },
  lamp(item, mats, g) { BUILD.floorLamp(item, mats, g) },
  pendant(item, mats, g) {
    const cx = item.w / 2, cz = item.d / 2, top = (item.def?.z ?? 84) * PX, drop = 0.85
    g.add(cyl(0.07, 0.07, 0.03, mats.frame, cx, top, cz, 20))
    const swing = new THREE.Group(); swing.position.set(cx, top, cz)
    swing.add(cyl(0.004, 0.004, drop, mats.frame, 0, -drop / 2, 0, 6))
    const sh = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.2, 32, 1, true), mats.plasticBlack); sh.position.y = -drop - 0.06; sh.userData.noShadow = true
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.19, 32, 1, true), mats.shade); inner.position.y = -drop - 0.065; inner.material = mats.shade
    swing.add(sh, sph(0.045, mats.bulb, 0, -drop - 0.12, 0))
    const light = new THREE.PointLight('#ffc98a', 3, 5, 1.5); light.position.set(0, -drop - 0.18, 0) // swings: no shadow (static shadow map)
    swing.add(light); g.add(swing); swing.userData.joint = true; g.userData.swing = swing; g.userData.light = light
  },
  whiteboard(item, mats, g) {
    const along = item.rot % 2 === 0, L = along ? item.w : item.d, s = new THREE.Group()
    for (const x of [0.12, L - 0.12]) s.add(rbox(0.04, 1.0, 0.04, 0.01, mats.frame, x, 0.5, 0.15), rbox(0.04, 0.03, 0.4, 0.01, mats.frame, x, 0.02, 0.15))
    s.add(rbox(L, 0.9, 0.04, 0.012, mats.metal, L / 2, 1.35, 0.15))
    const face = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.08, 0.82), mats.whiteboard); face.position.set(L / 2, 1.35, 0.172); s.add(face)
    s.add(rbox(L * 0.8, 0.03, 0.06, 0.01, mats.metal, L / 2, 0.9, 0.19))
    g.add(orient(s, item, L))
  },
  partition(item, mats, g) {
    const along = item.w >= item.d, L = along ? item.w : item.d
    const p = rbox(along ? L : 0.05, 1.2, along ? 0.05 : L, 0.02, mats.partition, item.w / 2, 0.6, item.d / 2); g.add(p)
    g.add(rbox(along ? L : 0.06, 0.03, along ? 0.06 : L, 0.01, mats.frame, item.w / 2, 1.215, item.d / 2))
  },
  glass(item, mats, g) {
    const along = item.w >= item.d, L = along ? item.w : item.d, H = (item.def?.h ?? 62) * PX
    if (item.door) { // leaf on its own pivot (hinged, or sliding when item.kind === 'slide'); frame stays static
      const slide = item.kind === 'slide', leaf = new THREE.Group(); leaf.userData.joint = true
      const lw = L - 0.06, ph = H - 0.1, off = slide ? 0.035 : 0
      leaf.position.set(along ? 0.03 : item.w / 2 + off, 0, along ? item.d / 2 + off : 0.03)
      const p = new THREE.Mesh(new THREE.BoxGeometry(along ? lw : 0.02, ph, along ? 0.02 : lw), mats.glass); p.position.set(along ? lw / 2 : 0, 0.05 + ph / 2, along ? 0 : lw / 2); p.userData.noShadow = true
      leaf.add(p, rbox(along ? 0.03 : 0.08, 0.5, along ? 0.08 : 0.03, 0.012, mats.chrome, along ? lw - 0.08 : 0, 1.05, along ? 0 : lw - 0.08))
      g.add(leaf); g.userData.doorLeaf = leaf
      g.userData.doorSwing = slide ? { slide: lw * 0.92, axis: along ? 'x' : 'z', base: 0.03, sign: 1 } : { sign: along ? -1 : 1 } // hinged: opens towards +z / +x
    } else {
      const pane = new THREE.Mesh(new THREE.BoxGeometry(along ? L : 0.02, H, along ? 0.02 : L), mats.glass); pane.position.set(item.w / 2, H / 2, item.d / 2); pane.userData.noShadow = true
      g.add(pane)
    }
    const post = (t) => rbox(0.05, H, 0.05, 0.01, mats.frame, along ? t : item.w / 2, H / 2, along ? item.d / 2 : t)
    g.add(post(0), post(L), rbox(along ? L : 0.05, 0.05, along ? 0.05 : L, 0.01, mats.frame, item.w / 2, H, item.d / 2), rbox(along ? L : 0.05, 0.04, along ? 0.05 : L, 0.01, mats.frame, item.w / 2, 0.02, item.d / 2))
  },
  sign(item, mats, g) { // free-standing name sign (item.text, item.tint)
    const along = item.w >= item.d, L = Math.max(0.6, along ? item.w : item.d), tint = item.tint ?? '#3d7bff'
    const sk = (item.text ?? '') + '|' + tint
    let tex = SIGN_TEX.get(sk)
    if (!tex) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 160; const x = c.getContext('2d')
    x.fillStyle = '#1c1d24'; x.fillRect(0, 0, 512, 160); x.fillStyle = tint; x.fillRect(0, 0, 18, 160)
    x.fillStyle = '#f4f1ea'; x.font = '600 64px system-ui'; x.textBaseline = 'middle'
    let t = String(item.text ?? ''); while (t.length > 1 && x.measureText(t).width > 460) t = t.slice(0, -1)
    x.fillText(t, 40, 84)
    tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.userData.shared = true; SIGN_TEX.set(sk, tex)
    }
    const s2 = new THREE.Group()
    s2.add(rbox(L, 0.36, 0.05, 0.02, mats.frame, L / 2, 1.0, 0.1))
    const face = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.04, 0.32), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.25 })); face.position.set(L / 2, 1.0, 0.126); s2.add(face)
    s2.add(rbox(0.04, 0.85, 0.04, 0.01, mats.frame, L * 0.2, 0.42, 0.1), rbox(0.04, 0.85, 0.04, 0.01, mats.frame, L * 0.8, 0.42, 0.1), rbox(L * 0.8, 0.02, 0.3, 0.01, mats.frame, L / 2, 0.01, 0.1))
    g.add(orient(s2, item, L))
  },
  rug(item, mats, g) { // PLAN 10.17: item.pattern ∈ FURNITURE.rug.patterns, item.tint colours it
    const pat = item.pattern ?? 'felt', m = rugMaterial(pat, item.tint ?? (pat === 'parquet' ? '#ffffff' : pat === 'stone' ? '#ffffff' : '#7a6a74'))
    let r
    if (pat === 'round') { r = new THREE.Mesh(shared('rugRound', () => new THREE.CylinderGeometry(0.5, 0.5, 0.016, 40)), m); r.scale.set(item.w, 1, item.d); r.position.set(item.w / 2, 0.008, item.d / 2) }
    else { r = new THREE.Mesh(shared('rugBox', () => new THREE.BoxGeometry(1, 0.016, 1)), m); r.scale.set(item.w, 1, item.d); r.position.set(item.w / 2, 0.008, item.d / 2) } // plain box: clean top-face UVs
    r.userData.noShadow = true; g.add(r)
  },
  wallSeg(item, mats, g) { // PLAN 10.17: straight wall piece — item.kind solid | glass | low; ends overlap by half the thickness so corners close
    const along = item.w >= item.d, L = along ? item.w : item.d, T = 0.15, kind = item.kind ?? 'solid', s2 = new THREE.Group(), Le = L + T
    if (kind === 'glass') {
      const H = 2.4, pane = new THREE.Mesh(new THREE.BoxGeometry(Le, H, 0.02), mats.glass); pane.position.set(L / 2, H / 2, T / 2); pane.userData.noShadow = true; s2.add(pane)
      s2.add(rbox(Le, 0.05, 0.06, 0.01, mats.frame, L / 2, H, T / 2), rbox(Le, 0.04, 0.06, 0.01, mats.frame, L / 2, 0.02, T / 2))
      for (let u = 0; u <= L + 0.01; u += Math.max(1, L / Math.round(L))) s2.add(rbox(0.04, H, 0.06, 0.01, mats.frame, Math.min(u, L), H / 2, T / 2))
    } else {
      const H = kind === 'low' ? 1.0 : WALL_H
      s2.add(worldBox(Le, H, T, mats.wall, L / 2, H / 2, T / 2), rbox(Le + 0.02, 0.03, T + 0.02, 0.01, kind === 'low' ? mats.oak : mats.wallCap, L / 2, H + 0.015, T / 2))
      for (const z of [0.01, T - 0.01]) s2.add(rbox(Le, 0.08, 0.02, 0.005, mats.baseboard, L / 2, 0.04, z))
    }
    s2.position.z = (along ? item.d : item.w) / 2 - T / 2
    g.add(along ? s2 : orient(s2, { rot: 1 }, L))
  },
}

// ---------- wall items: plane on the back wall (rot 0, faces +Z) or left wall (rot 1, faces +X) ----------
function onWall(item, g, w, z0, h, build) {
  const s = new THREE.Group(); build(s, w, h)
  if (item.rot % 2) { s.rotation.y = Math.PI / 2; s.position.set(0.02, z0, w) } else s.position.set(0, z0, 0.02)
  g.add(s)
}
function frameBars(L, H, b, d, mat, depth) { // 4 bars around an L×H picture, overlapping at the corners
  return [rbox(L + b * 2, b, d, 0.004, mat, L / 2, H + b / 2, depth / 2), rbox(L + b * 2, b, d, 0.004, mat, L / 2, -b / 2, depth / 2), rbox(b, H, d, 0.004, mat, -b / 2, H / 2, depth / 2), rbox(b, H, d, 0.004, mat, L + b / 2, H / 2, depth / 2)]
}
function imageTexture(item) {
  const img = item.img && typeof imageOf === 'function' ? imageOf(item.img) : null
  if (!img) return null
  const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace
  if (img.complete && img.naturalWidth) t.needsUpdate = true; else img.addEventListener('load', () => { t.needsUpdate = true }, { once: true })
  return t
}
const rugMats = new Map()
/** Rug material for (pattern, tint), cached (light texture × tint colour). */
function rugMaterial(pat, tint) {
  const key = pat + '|' + tint
  let m = rugMats.get(key)
  if (m) return m
  m = new THREE.MeshStandardMaterial({ map: rugTex(pat), color: tint, roughness: pat === 'stone' ? 0.4 : pat === 'parquet' ? 0.55 : 1 })
  if (rugMats.size > 80) rugMats.clear()
  m.userData.shared = true; rugMats.set(key, m); return m
}
const rugTexs = {}
function rugTex(pat) {
  if (rugTexs[pat]) return rugTexs[pat]
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')
  let sd = 77; const r = () => ((sd = (sd * 1103515245 + 12345) >>> 0) % 1000) / 1000
  x.fillStyle = '#e8e4e0'; x.fillRect(0, 0, 256, 256)
  const weave = (a) => { for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(0,0,0,${r() * a})`; x.fillRect(r() * 256, r() * 256, 1.5, 1.5) } }
  switch (pat) {
    case 'stripe': for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#c9c2bc' : '#f4f1ee'; x.fillRect(0, i * 32, 256, 32) } x.fillStyle = '#9a918a'; for (let i = 0; i < 8; i++) x.fillRect(0, i * 32 + 14, 256, 3); weave(0.08); break
    case 'check': for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? '#bfb7b0' : '#f2efeb'; x.fillRect(i * 32, j * 32, 32, 32) } weave(0.08); break
    case 'geo': x.strokeStyle = '#9a918a'; x.lineWidth = 6; for (let i = -1; i < 5; i++) for (let j = -1; j < 5; j++) { const cx = i * 64 + 32, cy = j * 64 + 32; x.beginPath(); x.moveTo(cx, cy - 26); x.lineTo(cx + 26, cy); x.lineTo(cx, cy + 26); x.lineTo(cx - 26, cy); x.closePath(); x.stroke() } weave(0.06); break
    case 'round': x.strokeStyle = '#a8a099'; x.lineWidth = 8; for (let k = 1; k < 8; k++) { x.beginPath(); x.arc(128, 128, k * 17, 0, 7); x.stroke() } weave(0.07); break
    case 'shag': for (let i = 0; i < 9000; i++) { const v = 200 + r() * 55; x.strokeStyle = `rgb(${v},${v - 6},${v - 10})`; x.lineWidth = 1.2; const px = r() * 256, py = r() * 256; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 6, py + (r() - 0.5) * 6); x.stroke() } break
    case 'parquet': for (let i = 0; i < 8; i++) for (let j = 0; j < 16; j++) { const v = 150 + r() * 50; x.fillStyle = `rgb(${v + 40},${v + 10},${v - 30})`; const odd = (i + j) % 2; x.fillRect(i * 32 + (odd ? 0 : 0), j * 16, 31, 15); x.fillStyle = 'rgba(80,50,25,0.25)'; x.fillRect(i * 32, j * 16 + 7, 31, 1) } break
    case 'stone': { x.fillStyle = '#d2ccc4'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '70,65,60' : '255,255,250'},${r() * 0.3})`; x.fillRect(r() * 256, r() * 256, 1.5, 1.5) } x.strokeStyle = 'rgba(80,75,70,0.35)'; x.lineWidth = 2; for (let k = 0; k <= 256; k += 128) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, 256); x.moveTo(0, k); x.lineTo(256, k); x.stroke() } break }
    default: weave(0.12) // felt
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.userData.shared = true
  return (rugTexs[pat] = t)
}

const WALL = {
  poster(item, mats, g) { // PLAN 10.17: framed picture on a wall — item.frame wood | metal | acrylic | canvas; height follows the image aspect
    const L = item.rot % 2 ? item.d : item.w, tx = imageTexture(item), fr = item.frame ?? 'wood', z0 = 1.15
    const img = item.img && typeof imageOf === 'function' ? imageOf(item.img) : null
    const pic = new THREE.Group()
    onWall(item, g, L, z0, 0, (s2) => {
      const H0 = img?.naturalWidth ? L * img.naturalHeight / img.naturalWidth : L * 1.25 // 4:5 until the image loads
      const face = new THREE.Mesh(new THREE.PlaneGeometry(L, H0), tx ? new THREE.MeshStandardMaterial({ map: tx, roughness: fr === 'canvas' ? 0.9 : 0.5 }) : new THREE.MeshStandardMaterial({ color: '#3b4a5a', roughness: 0.8 }))
      const depth = fr === 'canvas' ? 0.05 : fr === 'acrylic' ? 0.03 : 0.025
      face.position.set(L / 2, H0 / 2, depth + 0.002); pic.add(face)
      if (fr === 'wood') pic.add(...frameBars(L, H0, 0.045, 0.035, mats.oak, depth))
      else if (fr === 'metal') pic.add(...frameBars(L, H0, 0.015, 0.03, mats.matteBlack, depth))
      else if (fr === 'canvas') { const side = rbox(L, H0, depth, 0.004, mats.paper, L / 2, H0 / 2, depth / 2); pic.add(side) }
      else { const cover = new THREE.Mesh(new THREE.PlaneGeometry(L, H0), mats.acrylic); cover.position.set(L / 2, H0 / 2, depth + 0.012); pic.add(cover); for (const [a, b] of [[0.04, 0.04], [L - 0.04, 0.04], [0.04, H0 - 0.04], [L - 0.04, H0 - 0.04]]) pic.add(cyl(0.012, 0.012, 0.03, mats.chrome, a, b, depth, 8).rotateX(Math.PI / 2)) }
      s2.add(pic); if (!img?.naturalWidth) pic.userData.joint = true // late image → stays a separate mesh so its height can follow the aspect
      const fit = () => { if (img?.naturalWidth) { const h = L * img.naturalHeight / img.naturalWidth; pic.scale.y = h / H0 } }
      if (img?.complete) fit(); else img?.addEventListener('load', fit, { once: true })
    })
  },

  cityWindow(item, mats, g) {
    try { const rm = getLayout().rooms.find((r) => r.id === item.room); if (rm && curtainOf(rm) === (item.rot % 2 ? 'left' : 'back')) return } catch {}
    const L = item.rot % 2 ? item.d : item.w, z0 = (item.def?.z0 ?? 18) * PX, H = (item.def?.h ?? 44) * PX
    onWall(item, g, L, z0, H, (s) => {
      const city = new THREE.Mesh(new THREE.PlaneGeometry(L, H), mats.city); city.position.set(L / 2, H / 2, 0.01); city.userData.noShadow = true; s.add(city)
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(L, H), mats.glass); pane.position.set(L / 2, H / 2, 0.03); s.add(pane)
      s.add(rbox(L + 0.1, 0.07, 0.08, 0.01, mats.frame, L / 2, H, 0.04), rbox(L + 0.1, 0.07, 0.1, 0.01, mats.frame, L / 2, 0, 0.05))
      for (let u = 0; u <= L + 0.01; u += L / Math.max(1, Math.round(L / 1))) s.add(rbox(0.06, H, 0.08, 0.01, mats.frame, u, H / 2, 0.04))
    })
  },
  window(item, mats, g) { WALL.cityWindow({ ...item, def: { z0: 26, h: 32 } }, mats, g) },
  clock(item, mats, g) {
    const L = item.rot % 2 ? item.d : item.w
    onWall(item, g, L, 1.95, 0, (s) => {
      const face = cyl(0.24, 0.24, 0.04, mats.plasticWhite, L / 2, 0, 0.02, 40); face.rotation.x = Math.PI / 2; s.add(face)
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.02, 10, 40), mats.frame); rim.position.set(L / 2, 0, 0.04); s.add(rim)
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; s.add(rbox(0.012, 0.035, 0.005, 0.002, mats.frame, L / 2 + Math.sin(a) * 0.2, Math.cos(a) * 0.2, 0.045)) }
      const hand = (len, wdt, mat) => { const p = new THREE.Group(); p.userData.joint = true; p.position.set(L / 2, 0, 0.05); const m = rbox(wdt, len, 0.006, 0.002, mat, 0, len / 2 - 0.02, 0); p.add(m); s.add(p); return p }
      g.userData.hands = [hand(0.12, 0.016, mats.frame), hand(0.18, 0.011, mats.frame), hand(0.2, 0.004, mats.keycapHit)]
    })
  },
  art(item, mats, g) {
    const L = item.rot % 2 ? item.d : item.w, H = 0.75, tx = imageTexture(item)
    onWall(item, g, L, 1.2, H, (s) => {
      s.add(rbox(L + 0.06, H + 0.06, 0.04, 0.01, mats.frame, L / 2, H / 2, 0.02))
      const m = new THREE.Mesh(new THREE.PlaneGeometry(L, H), tx ? new THREE.MeshStandardMaterial({ map: tx, roughness: 0.6 }) : mats.cork); m.position.set(L / 2, H / 2, 0.045)
      if (!tx) { m.material = new THREE.MeshStandardMaterial({ color: '#2f6b4f', roughness: 0.8 }); const sun = sph(0.08, new THREE.MeshStandardMaterial({ color: '#e07a5f', roughness: 0.6 }), L * 0.7, H * 0.68, 0.05, 1, 1, 0.1); s.add(sun) }
      s.add(m)
    })
  },
  logo(item, mats, g) {
    const L = item.rot % 2 ? item.d : item.w, H = 0.7, tx = imageTexture(item)
    onWall(item, g, L, 1.5, H, (s) => {
      s.add(rbox(L, H, 0.04, 0.05, mats.plasticWhite, L / 2, H / 2, 0.02))
      if (tx) { const m = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.86, H * 0.8), new THREE.MeshStandardMaterial({ map: tx, transparent: true })); m.position.set(L / 2, H / 2, 0.045); s.add(m) }
    })
  },
  pinboard(item, mats, g) {
    const L = item.rot % 2 ? item.d : item.w, H = 0.85
    onWall(item, g, L, 1.15, H, (s) => {
      s.add(rbox(L + 0.06, H + 0.06, 0.04, 0.01, mats.frame, L / 2, H / 2, 0.02))
      const m = new THREE.Mesh(new THREE.PlaneGeometry(L, H), mats.cork); m.position.set(L / 2, H / 2, 0.045); s.add(m)
    })
  },
}

// ---------- PLAN 10.10: ceiling lights, hanging sign, GenZ-premium function zones ----------
const CEIL = 2.6
let POOLF = null
/** Warm light pool on the floor (additive decal) — cheap stand-in for a spot's footprint. */
function floorPool(r) {
  if (!POOLF) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')
    const gr = x.createRadialGradient(64, 64, 2, 64, 64, 64); gr.addColorStop(0, 'rgba(255,214,160,0.42)'); gr.addColorStop(0.5, 'rgba(255,190,120,0.14)'); gr.addColorStop(1, 'rgba(255,180,110,0)')
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128)
    POOLF = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
    POOLF.map.colorSpace = THREE.SRGBColorSpace; POOLF.map.userData.shared = true
  }
  const m = new THREE.Mesh(shared('poolPlane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), POOLF); m.scale.set(r * 2, 1, r * 2); m.position.y = 0.012; m.userData.noShadow = true
  return m
}
const anchor = (x, y, z) => { const a = new THREE.Object3D(); a.position.set(x, y, z); return a }
const TEXT_TEX = new Map()
function textTex(text, tint, w = 512, h = 128) { // cached per text/tint/size (cold start: no per-item redraw)
  const key = text + '|' + tint + '|' + w + '|' + h
  if (TEXT_TEX.has(key)) return TEXT_TEX.get(key)
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')
  x.clearRect(0, 0, w, h); x.fillStyle = tint; x.font = `600 ${Math.round(h * 0.5)}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'
  let t = String(text ?? ''); while (t.length > 1 && x.measureText(t).width > w - 40) t = t.slice(0, -1)
  x.shadowColor = tint; x.shadowBlur = 12; x.fillText(t, w / 2, h / 2 + 4)
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.userData.shared = true; TEXT_TEX.set(key, tx); return tx
}
/** WCAG contrast of two '#rrggbb' colours. */
function contrast(a, b) {
  const L = (h) => { const c = new THREE.Color(h); const f = (v) => v; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b) } // THREE.Color is linear
  const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
/** Project colour adjusted until it reaches ≥ 4.5:1 against `bg` (darker by day, lighter by night). */
function readable(tint, bg, night) {
  const c = new THREE.Color(tint), white = new THREE.Color('#ffffff'), black = new THREE.Color('#000000')
  if (!night) c.lerp(black, 0.25)
  for (let i = 0; i < 20 && contrast('#' + c.getHexString(), bg) < 4.5; i++) c.lerp(night ? white : black, 0.12)
  return '#' + c.getHexString()
}
const signCache = new Map()
/** Door sign texture for (text, tint, day|night). */
function signTex(text, tint, night) {
  const key = text + '|' + tint + '|' + night
  let t = signCache.get(key)
  if (t) return t
  const c = document.createElement('canvas'); c.width = 384; c.height = 128; const x = c.getContext('2d')
  const bg = night ? '#14161c' : '#f2f3f5', fg = readable(tint, bg, night)
  x.fillStyle = bg; x.globalAlpha = night ? 0.88 : 0.92; x.beginPath(); x.roundRect(4, 4, 376, 120, 16); x.fill(); x.globalAlpha = 1
  x.strokeStyle = fg; x.lineWidth = 6; x.stroke()
  x.fillStyle = fg; x.font = '700 52px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'
  if (night) { x.shadowColor = fg; x.shadowBlur = 10 }
  let s2 = String(text ?? ''); while (s2.length > 1 && x.measureText(s2).width > 330) s2 = s2.slice(0, -1)
  x.fillText(s2, 192, 68)
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.shared = true
  signCache.set(key, t)
  return t
}
/** 0 = day … 1 = night: Animation's O3D.lightLevel() if present, else theme.light, else the clock. */
let litLevel = -1
/** Lamps off by day (PLAN 10.11 d): shades, bulbs, floor pools, wall washes, neon follow the light level. Cheap; call per frame. */
export function tickLights(mats) {
  const lv = Math.round(lightLevel() * 20) / 20
  if (lv === litLevel) return
  litLevel = lv
  mats.shade.emissiveIntensity = 0.9 * lv
  mats.bulb.color.set('#4a463f').lerp(new THREE.Color('#fff3d6'), lv)
  if (mats.neon) mats.neon.color.set('#8fb4ff').multiplyScalar(0.25 + 0.75 * lv)
  if (POOLF) POOLF.opacity = lv
  if (mats.ringGlow) mats.ringGlow.emissiveIntensity = 2.2 * lv // PLAN 10.18: chandelier rings off by day
  if (POOL) WASH.forEach((m) => { m.opacity = lv })
}
const WASH = new Set()
export function lightLevel() {
  const v = window.O3D?.lightLevel?.()
  if (Number.isFinite(v)) return v
  const m = office?.config?.theme?.light
  if (m === 'day') return 0
  if (m === 'night' || m === undefined) return 1 // missing = night (team default)
  return hourLevel()
}
function hourLevel() { const h = new Date().getHours() + new Date().getMinutes() / 60; return h >= 7 && h < 17 ? 0 : h >= 17 && h < 19 ? (h - 17) / 2 : h >= 5 && h < 7 ? (7 - h) / 2 : 1 }

Object.assign(BUILD, {
  doorSign(item, mats, g) { // small double-sided plate on the glass next to the door, facing the aisle; colours adapt to light level
    const along = item.w >= item.d, L = 0.6, H = 0.2, s2 = new THREE.Group(), tint = item.tint ?? '#8fb4ff', text = item.text ?? ''
    s2.add(rbox(L + 0.03, H + 0.03, 0.02, 0.01, mats.matteBlack, L / 2, 1.5, 0))
    const mat = new THREE.MeshStandardMaterial({ map: signTex(text, tint, true), emissive: '#ffffff', emissiveMap: signTex(text, tint, true), emissiveIntensity: 0.5, roughness: 0.4, transparent: true })
    for (const z of [0.012, -0.012]) { const f = new THREE.Mesh(shared('signPlane', () => new THREE.PlaneGeometry(L, H)), mat); f.position.set(L / 2, 1.5, z); if (z < 0) f.rotation.y = Math.PI; f.userData.keep = true; s2.add(f) }
    let night = true
    s2.children[1].onBeforeRender = () => { // swap day/night look when the light level crosses ½; glow scales with darkness
      const lv = lightLevel(), n = lv >= 0.5
      if (n !== night) { night = n; mat.map = mat.emissiveMap = signTex(text, tint, n); mat.needsUpdate = true }
      mat.emissiveIntensity = n ? 0.35 + 0.35 * lv : 0.05
    }
    const o = new THREE.Group(); o.add(s2); s2.position.x = -L / 2
    o.position.set(item.w / 2, 0, item.d / 2); if (!along) o.rotation.y = Math.PI / 2
    g.add(o)
  },
  downlight(item, mats, g) { // recessed in the (virtual) ceiling: only the light is seen
    const cx = item.w / 2, cz = item.d / 2
    g.add(floorPool(0.9).translateX(cx).translateZ(cz))
    g.add(anchor(cx, CEIL, cz)); g.userData.lights = [g.children[g.children.length - 1]] // Animation: SpotLight down from here
  },
  trackLight(item, mats, g) { // slim black rail on two thin wires, 3 spot heads angled down
    const along = item.w >= item.d, L = along ? item.w : item.d, y = 2.25, lights = []
    const rail = rbox(along ? L : 0.04, 0.04, along ? 0.04 : L, 0.015, mats.matteBlack, item.w / 2, y, item.d / 2); g.add(rail)
    for (const k of [0.1, 0.9]) g.add(cyl(0.003, 0.003, CEIL - y, mats.matteBlack, along ? L * k : item.w / 2, (CEIL + y) / 2, along ? item.d / 2 : L * k, 4))
    for (let i = 0; i < 3; i++) {
      const t = (i + 0.5) / 3 * L, px = along ? t : item.w / 2, pz = along ? item.d / 2 : t
      const head = cyl(0.045, 0.035, 0.12, mats.matteBlack, px, y - 0.09, pz, 12); head.rotation.x = 0.25; g.add(head)
      g.add(cyl(0.032, 0.032, 0.005, mats.bulb, px, y - 0.152, pz + 0.03, 12))
      g.add(floorPool(0.7).translateX(px).translateZ(pz + 0.25)); const a = anchor(px, y - 0.15, pz); g.add(a); lights.push(a)
    }
    g.userData.lights = lights
  },
  hangingSign(item, mats, g) { // frosted acrylic on 2 thin wires, project name glowing softly in its colour
    const along = item.w >= item.d, L = Math.max(0.8, along ? item.w : item.d), tint = item.tint ?? '#8fb4ff', y = 2.0, s2 = new THREE.Group()
    s2.add(rbox(L, 0.34, 0.03, 0.02, mats.acrylic, L / 2, y, 0.05), rbox(L, 0.025, 0.035, 0.008, mats.matteBlack, L / 2, y + 0.18, 0.05))
    for (const k of [0.15, 0.85]) s2.add(cyl(0.003, 0.003, CEIL - y - 0.18, mats.matteBlack, L * k, (CEIL + y + 0.18) / 2, 0.05, 4))
    const tx = textTex(item.text, tint)
    for (const z of [0.068, 0.032]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.06, 0.3), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, toneMapped: false })); f.position.set(L / 2, y, z); if (z < 0.05) f.rotation.y = Math.PI; f.userData.noShadow = true; s2.add(f) }
    g.add(orient(s2, item, L))
  },
  neonStrip(item, mats, g) { // single slim tube, very restrained
    const L = item.rot % 2 ? item.d : item.w, m = item.tint ? new THREE.MeshBasicMaterial({ color: item.tint, toneMapped: false }) : mats.neon
    onWall(item, g, L, 2.25, 0, (s2) => { const t = cyl(0.012, 0.012, L - 0.1, m, L / 2, 0, 0.05, 8); t.rotation.z = Math.PI / 2; s2.add(t, rbox(L, 0.03, 0.03, 0.01, mats.matteBlack, L / 2, -0.03, 0.02)) })
  },
  beanbag(item, mats, g) {
    const cx = item.w / 2, cz = item.d / 2, m = item.tint ? new THREE.MeshStandardMaterial({ map: mats.felt.map, color: item.tint, roughness: 1 }) : mats.felt
    g.add(sph(1, m, cx, 0.22, cz, item.w * 0.48, 0.24, item.d * 0.48), sph(1, m, cx - 0.12, 0.42, cz, item.w * 0.32, 0.16, item.d * 0.36))
  },
  standingDesk(item, mats, g) {
    const { w, d } = item
    g.add(rbox(w, 0.04, d, 0.02, mats.oak, w / 2, 1.04, d / 2))
    for (const x of [0.2, w - 0.2]) g.add(rbox(0.07, 1.0, 0.07, 0.02, mats.matteBlack, x, 0.5, d / 2), rbox(0.08, 0.03, d * 0.85, 0.012, mats.matteBlack, x, 0.015, d / 2))
    g.add(rbox(0.36, 0.015, 0.25, 0.006, mats.metal, w / 2, 1.07, d / 2 + 0.05))
    const scr = rbox(0.36, 0.24, 0.012, 0.006, mats.metal, w / 2, 1.19, d / 2 - 0.08); scr.rotation.x = -0.25; g.add(scr)
  },
  glassBoard(item, mats, g) {
    const along = item.rot % 2 === 0, L = along ? item.w : item.d, s2 = new THREE.Group()
    const pane = rbox(L - 0.1, 1.0, 0.02, 0.02, mats.glass, L / 2, 1.25, 0.1); pane.userData.noShadow = true; s2.add(pane)
    const dd = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.3, 0.8), mats.glassDoodle); dd.position.set(L / 2, 1.25, 0.112); s2.add(dd)
    for (const x of [0.05, L - 0.05]) s2.add(rbox(0.04, 1.8, 0.04, 0.012, mats.matteBlack, x, 0.9, 0.1), rbox(0.05, 0.03, 0.19, 0.012, mats.matteBlack, x, 0.015, 0.1)) // feet inside d
    s2.add(rbox(L * 0.6, 0.025, 0.06, 0.01, mats.matteBlack, L / 2, 0.73, 0.13))
    g.add(orient(s2, item, L))
  },
  mossWall(item, mats, g) {
    const along = item.rot % 2 === 0, L = along ? item.w : item.d, s2 = new THREE.Group()
    s2.add(rbox(L, 1.9, 0.14, 0.02, mats.oak, L / 2, 0.95, 0.1), rbox(L - 0.12, 1.78, 0.06, 0.02, mats.moss, L / 2, 0.97, 0.18))
    s2.add(rbox(L, 0.05, 0.25, 0.015, mats.matteBlack, L / 2, 0.025, 0.12))
    g.add(orient(s2, item, L))
  },
  bench(item, mats, g) {
    const along = item.w >= item.d, L = along ? item.w : item.d, D = along ? item.d : item.w, s2 = new THREE.Group()
    s2.add(rbox(L, 0.06, D, 0.02, mats.oak, L / 2, 0.44, D / 2))
    for (const x of [0.15, L - 0.15]) s2.add(rbox(0.04, 0.41, D * 0.8, 0.012, mats.matteBlack, x, 0.205, D / 2))
    g.add(along ? s2 : orient(s2, { rot: 1 }, L))
  },
  foosball(item, mats, g) {
    const along = item.w >= item.d, L = along ? item.w : item.d, D = along ? item.d : item.w, s2 = new THREE.Group()
    s2.add(rbox(L, 0.22, D, 0.03, mats.oak, L / 2, 0.82, D / 2), rbox(L - 0.1, 0.01, D - 0.1, 0.005, mats.tableGreen, L / 2, 0.93, D / 2))
    for (const [x, z] of [[0.1, 0.1], [L - 0.1, 0.1], [0.1, D - 0.1], [L - 0.1, D - 0.1]]) s2.add(rbox(0.06, 0.71, 0.06, 0.015, mats.matteBlack, x, 0.355, z))
    for (let i = 0; i < 6; i++) {
      const x = 0.15 + i * (L - 0.3) / 5, rod = cyl(0.008, 0.008, D, mats.chrome, x, 0.97, D / 2, 8); rod.rotation.x = Math.PI / 2; s2.add(rod)
      s2.add(cyl(0.022, 0.022, 0.07, i % 2 ? mats.felt : mats.matteBlack, x, 0.97, i % 2 ? 0.03 : D - 0.03, 10).rotateX(Math.PI / 2)) // handles kept inside the footprint
      for (let k = 0; k < 3; k++) s2.add(rbox(0.025, 0.07, 0.03, 0.008, i < 3 ? mats.plasticWhite : mats.leather, x, 0.955, 0.15 + k * (D - 0.3) / 2))
    }
    g.add(along ? s2 : orient(s2, { rot: 1 }, L))
  },
  pingpong(item, mats, g) {
    const along = item.w >= item.d, L = along ? item.w : item.d, D = along ? item.d : item.w, s2 = new THREE.Group()
    const top = rbox(L, 0.04, D, 0.012, mats.tableBlue, L / 2, 0.76, D / 2); s2.add(top)
    s2.add(rbox(0.012, 0.15, D + 0.1, 0.004, mats.paper, L / 2, 0.85, D / 2))
    for (const x of [0.3, L - 0.3]) s2.add(rbox(0.06, 0.72, D * 0.6, 0.015, mats.matteBlack, x, 0.36, D / 2))
    s2.add(cyl(0.08, 0.08, 0.01, mats.leather, L * 0.25, 0.785, D * 0.3, 12), cyl(0.08, 0.08, 0.01, mats.leather, L * 0.72, 0.785, D * 0.7, 12), sph(0.02, mats.plasticWhite, L * 0.55, 0.8, D * 0.4))
    g.add(along ? s2 : orient(s2, { rot: 1 }, L))
  },
  arcade(item, mats, g) { // minimal matte-black cabinet, one slim neon edge
    const { w, d } = item, s2 = new THREE.Group()
    s2.add(rbox(w * 0.85, 1.7, d * 0.75, 0.03, mats.matteBlack, w / 2, 0.85, d * 0.45))
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.6, 0.42), mats.screen_web); scr.position.set(w / 2, 1.35, d * 0.83 + 0.005); scr.rotation.x = -0.18; s2.add(scr)
    s2.add(rbox(w * 0.8, 0.06, 0.32, 0.02, mats.matteBlack, w / 2, 0.98, d * 0.88))
    s2.add(cyl(0.012, 0.012, 0.06, mats.chrome, w / 2 - 0.15, 1.04, d * 0.9, 8), sph(0.025, mats.leather, w / 2 - 0.15, 1.08, d * 0.9))
    for (let i = 0; i < 3; i++) s2.add(cyl(0.02, 0.02, 0.02, [mats.keycapHit, mats.plasticWhite, mats.leather][i], w / 2 + 0.02 + i * 0.07, 1.02, d * 0.92, 10))
    s2.add(rbox(0.012, 1.6, 0.012, 0.004, mats.neon, w * 0.08, 0.85, d * 0.83))
    g.add(s2)
  },
  barCounter(item, mats, g) {
    const along = item.w >= item.d, L = along ? item.w : item.d, D = along ? item.d : item.w, s2 = new THREE.Group()
    s2.add(rbox(L, 1.0, D * 0.85, 0.02, mats.oak, L / 2, 0.5, D * 0.45), rbox(L + 0.06, 0.05, D, 0.015, mats.stone, L / 2, 1.025, D / 2))
    const foot = cyl(0.015, 0.015, L - 0.2, mats.matteBlack, L / 2, 0.22, D * 0.95, 8); foot.rotation.z = Math.PI / 2; s2.add(foot)
    s2.add(cyl(0.035, 0.03, 0.08, mats.ceramic, L * 0.3, 1.09, D * 0.6), cyl(0.03, 0.025, 0.1, mats.glass, L * 0.65, 1.1, D * 0.55))
    g.add(along ? s2 : orient(s2, { rot: 1 }, L))
  },
  barStool(item, mats, g) {
    const cx = item.w / 2, cz = item.d / 2
    g.add(cyl(0.19, 0.19, 0.06, mats.leather, cx, 0.76, cz, 12), cyl(0.02, 0.02, 0.7, mats.matteBlack, cx, 0.38, cz, 8), cyl(0.18, 0.2, 0.02, mats.matteBlack, cx, 0.01, cz, 12))
    const ring = new THREE.Mesh(shared('stoolRing', () => new THREE.TorusGeometry(0.15, 0.01, 6, 16)), mats.matteBlack); ring.rotation.x = Math.PI / 2; ring.position.set(cx, 0.3, cz); g.add(ring)
  },
  espresso(item, mats, g) {
    const { w, d } = item
    g.add(rbox(w, 0.9, d, 0.02, mats.oak, w / 2, 0.45, d / 2), rbox(w + 0.02, 0.04, d + 0.02, 0.01, mats.stone, w / 2, 0.92, d / 2))
    g.add(rbox(w * 0.75, 0.36, d * 0.7, 0.03, mats.chrome, w / 2, 1.12, d * 0.45), rbox(w * 0.75, 0.05, d * 0.7, 0.015, mats.matteBlack, w / 2, 1.32, d * 0.45))
    for (const k of [-1, 1]) g.add(cyl(0.02, 0.02, 0.06, mats.matteBlack, w / 2 + k * 0.1, 1.0, d * 0.78, 8), cyl(0.03, 0.025, 0.05, mats.ceramic, w / 2 + k * 0.1, 0.965, d * 0.8, 10))
  },
  phoneBooth(item, mats, g) { // 1-person acoustic booth: oak frame, black edges, glass front with handle, felt back, small shelf + stool
    const { w, d } = item, H = 2.2, s2 = new THREE.Group()
    s2.add(rbox(w, 0.08, d, 0.02, mats.oak, w / 2, 0.04, d / 2), rbox(w, 0.08, d, 0.02, mats.oak, w / 2, H - 0.04, d / 2))
    s2.add(rbox(w, H, 0.06, 0.02, mats.feltDark, w / 2, H / 2, 0.03))
    for (const [x, z] of [[0.03, 0.03], [w - 0.03, 0.03], [0.03, d - 0.03], [w - 0.03, d - 0.03]]) s2.add(rbox(0.05, H, 0.05, 0.012, mats.matteBlack, x, H / 2, z))
    const side = (x) => { const p = rbox(0.02, H - 0.16, d - 0.1, 0.01, mats.glass, x, H / 2, d / 2); p.userData.noShadow = true; return p }
    const leaf = new THREE.Group(); leaf.position.set(0.055, 0, d - 0.03); leaf.userData.joint = true // front door, hinge on the left post, opens outwards (+z)
    const front = rbox(w - 0.11, H - 0.16, 0.02, 0.01, mats.glass, (w - 0.11) / 2, H / 2, 0); front.userData.noShadow = true
    leaf.add(front, rbox(0.025, 0.5, 0.04, 0.01, mats.chrome, w - 0.24, 1.05, 0.02))
    s2.add(side(0.03), side(w - 0.03), leaf)
    g.userData.doorLeaf = leaf; g.userData.doorSwing = { sign: -1 }
    s2.add(rbox(w - 0.2, 0.03, 0.3, 0.01, mats.oak, w / 2, 1.0, 0.2), cyl(0.15, 0.15, 0.05, mats.felt, w / 2, 0.5, d / 2, 12), cyl(0.02, 0.02, 0.45, mats.matteBlack, w / 2, 0.25, d / 2, 8))
    s2.add(cyl(0.06, 0.06, 0.01, mats.bulb, w / 2, H - 0.085, d / 2, 12))
    g.add(s2)
  },
})

// ---------- PLAN 10.18: TV, billiards, pantry, tables, new plants, ring chandelier, hoop chair, bar table ----------
// Budget: ≤ 3 meshes per item after mergeStatic — all plain colours collapse into one vertex-coloured mesh; the extra 1–2 are
// a screen/glow, the ball set, glowing rings, transparent parts or a moving joint (doors, sway).
/** Thin rod between two points (stems, cords, cues). */
function stick(ax, ay, az, bx, by, bz, r, mat) {
  const d = new THREE.Vector3(bx - ax, by - ay, bz - az), L = d.length()
  const m = new THREE.Mesh(shared(`stk${r}`, () => new THREE.CylinderGeometry(r, r, 1, 6)), mat)
  m.scale.set(1, L, 1); m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
  return m
}
/** Leaf outline (base at 0, tip at +Y = 1), `w` = half width, optional monstera slits; bent back a little. */
function leafShapeGeo(key, w, slits, droop) {
  return shared('leaf18' + key, () => {
    const s = new THREE.Shape(); s.moveTo(0, 0)
    s.bezierCurveTo(-w * 1.1, w * 0.1, -w * 1.2, 0.75, 0, 1); s.bezierCurveTo(w * 1.2, 0.75, w * 1.1, w * 0.1, 0, 0)
    if (slits) for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) { const h = new THREE.Path(); h.absellipse(sd * w * 0.62, 0.28 + k * 0.2, w * 0.22, 0.03, 0, Math.PI * 2, false, sd * (0.35 - k * 0.1)); s.holes.push(h) }
    const g = new THREE.ShapeGeometry(s, 8), p = g.attributes.position
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, -y * y * droop) }
    g.computeVertexNormals(); return g
  })
}
/** Leaf placed at (x,y,z): tip leans out towards yaw by pitch (0 = upright). */
function leafAt(geo, mat, x, y, z, yaw, pitch, k) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(pitch, yaw, 0, 'YXZ'); m.scale.setScalar(k); return m }
const seeded = (id) => { let s = hash(id); return () => ((s = (s * 1103515245 + 12345) >>> 0) % 1000) / 1000 }
const TAP = { hot: new THREE.MeshStandardMaterial({ color: '#c8453b', roughness: 0.4 }), cold: new THREE.MeshStandardMaterial({ color: '#3b6fc8', roughness: 0.4 }) }
const BALL_C = ['#f3efe6', '#f2c230', '#2456c4', '#d23a2e', '#6a3fa0', '#ef7a25', '#2a8a4a', '#7a1f24', '#111214', '#f6d86a', '#5f86de', '#e66a5e', '#9b78c6', '#f5a26a', '#5bb07a', '#a84a4e']
const TV_GLOW = { slides: '#d6e4ff', meeting: '#c3d5ff', movie: '#ffd2a0', game: '#cfa8ff' }

Object.assign(BUILD, {
  tv(item, mats, g) { // 75–85" slim black panel; mount 'stand' (slim pole + plate) | 'wall'. Screen uses the 10.15 atlas modes (+ slides/meeting/movie/game/off)
    const along = item.rot % 2 === 0, L = along ? item.w : item.d, D = along ? item.d : item.w, s2 = new THREE.Group()
    const W = Math.min(L - 0.05, 1.9), H = W * 9 / 16, wall = item.mount === 'wall', cy = wall ? 1.45 : 1.22, zc = wall ? 0.05 : D / 2
    s2.add(rbox(W, H, 0.03, 0.008, mats.gloss, L / 2, cy, zc))
    if (!wall) s2.add(rbox(0.07, cy - 0.02, 0.04, 0.012, mats.matteBlack, L / 2, (cy - 0.02) / 2, zc - 0.03), rbox(0.7, 0.02, Math.min(D, 0.4), 0.008, mats.matteBlack, L / 2, 0.01, zc))
    const mode0 = item.screen ?? (item.room === 'thumb' ? 'slides' : 'off'), scrMats = {}
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.025, H - 0.025), (scrMats[mode0] = screenMaterial(mode0))); scr.position.set(L / 2, cy, zc + 0.0165); scr.userData.keep = true; s2.add(scr)
    floorPool(1) // ensures the shared pool texture exists
    const glow = new THREE.Mesh(shared('poolPlane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), POOLF.clone()); glow.scale.set(W * 1.3, 1, 1.6); glow.position.set(L / 2, 0.013, zc + 0.9); glow.userData.noShadow = true; glow.userData.keep = true; s2.add(glow)
    g.userData.tv = { scr, glow, scrMats, seed: hash(item.id) % 6 }
    g.add(orient(s2, item, L))
  },
  billiards(item, mats, g) { // walnut frame, green or wine cloth, black legs; balls = one InstancedMesh (Animation rolls them: userData.billiards)
    const along = item.w >= item.d, L = along ? item.w : item.d, D = along ? item.d : item.w, s2 = new THREE.Group(), cloth = item.kind === 'wine' ? mats.clothWine : mats.clothGreen, top = 0.8, rw = 0.1
    s2.add(rbox(L - 0.08, 0.16, D - 0.08, 0.02, mats.walnut, L / 2, top - 0.1, D / 2), rbox(L - 2 * rw, 0.03, D - 2 * rw, 0.004, cloth, L / 2, top - 0.015, D / 2))
    for (const [x, z, w, d] of [[L / 2, rw / 2, L, rw], [L / 2, D - rw / 2, L, rw], [rw / 2, D / 2, rw, D - 2 * rw], [L - rw / 2, D / 2, rw, D - 2 * rw]]) s2.add(rbox(w, 0.06, d, 0.015, mats.walnut, x, top + 0.02, z))
    for (const [x, z, w, d] of [[L / 2, rw + 0.012, L - 2 * rw - 0.12, 0.024], [L / 2, D - rw - 0.012, L - 2 * rw - 0.12, 0.024], [rw + 0.012, D / 2, 0.024, D - 2 * rw - 0.12], [L - rw - 0.012, D / 2, 0.024, D - 2 * rw - 0.12]]) s2.add(rbox(w, 0.035, d, 0.008, cloth, x, top + 0.012, z))
    for (const [x, z] of [[rw, rw], [L / 2, rw - 0.01], [L - rw, rw], [rw, D - rw], [L / 2, D - rw + 0.01], [L - rw, D - rw]]) s2.add(cyl(0.05, 0.05, 0.014, mats.gloss, x, top + 0.003, z, 16))
    for (let k = 1; k < 8; k++) if (k !== 4) for (const z of [0.05, D - 0.05]) s2.add(cyl(0.008, 0.008, 0.004, mats.brass, k * L / 8, top + 0.052, z, 8))
    for (const [x, z] of [[0.3, 0.25], [L - 0.3, 0.25], [0.3, D - 0.25], [L - 0.3, D - 0.25]]) s2.add(rbox(0.09, top - 0.18, 0.09, 0.02, mats.matteBlack, x, (top - 0.18) / 2, z))
    const r = 0.028, balls = new THREE.InstancedMesh(shared('ball18', () => new THREE.SphereGeometry(1, 14, 10)), mats.ball, 16), M = new THREE.Matrix4()
    const pos = [[L * 0.27, D / 2]]; for (let row = 0; row < 5; row++) for (let k = 0; k <= row; k++) pos.push([L * 0.7 + row * r * 1.75, D / 2 + (k - row / 2) * r * 2.02])
    pos.forEach(([x, z], i) => { M.makeScale(r, r, r).setPosition(x, top + r, z); balls.setMatrixAt(i, M); balls.setColorAt(i, new THREE.Color(BALL_C[i])) })
    balls.userData.keep = true; s2.add(balls)
    g.userData.billiards = { balls, r, y: top + r, L, D, along, pockets: [[rw, rw], [L / 2, rw], [L - rw, rw], [rw, D - rw], [L / 2, D - rw], [L - rw, D - rw]], play: [rw + 0.024, rw + 0.024, L - rw - 0.024, D - rw - 0.024] } // coords in the table frame (x along L)
    g.add(along ? s2 : orient(s2, { rot: 1 }, L))
  },
  pantryCounter(item, mats, g) { // walnut base units, brass pulls, stone top, inox sink + chrome tap; back on z = 0
    const along = item.rot % 2 === 0, L = along ? item.w : item.d, D = along ? item.d : item.w, s2 = new THREE.Group()
    s2.add(rbox(L - 0.04, 0.08, D - 0.12, 0.01, mats.matteBlack, L / 2, 0.04, (D - 0.12) / 2), rbox(L, 0.8, D - 0.05, 0.01, mats.walnut, L / 2, 0.48, (D - 0.05) / 2))
    const n = Math.max(2, Math.round(L / 0.6))
    for (let i = 0; i < n; i++) { const x = (i + 0.5) * L / n; s2.add(rbox(0.22, 0.012, 0.015, 0.005, mats.brass, x, 0.8, D - 0.04)); if (i) s2.add(rbox(0.006, 0.76, 0.004, 0.002, mats.gloss, i * L / n, 0.48, D - 0.048)) }
    s2.add(rbox(L + 0.02, 0.04, D, 0.008, mats.stone, L / 2, 0.9, D / 2))
    const sx = L * 0.32
    s2.add(rbox(0.56, 0.008, 0.4, 0.004, mats.inox, sx, 0.922, D / 2), rbox(0.5, 0.004, 0.34, 0.002, mats.gloss, sx, 0.925, D / 2))
    s2.add(cyl(0.016, 0.02, 0.3, mats.chrome, sx, 1.07, 0.09, 10), stick(sx, 1.21, 0.09, sx, 1.19, 0.26, 0.012, mats.chrome), cyl(0.012, 0.012, 0.05, mats.chrome, sx, 1.165, 0.26, 8))
    s2.add(cyl(0.07, 0.08, 0.2, mats.matteBlack, L * 0.78, 1.02, D * 0.45, 14), cyl(0.05, 0.05, 0.03, mats.matteBlack, L * 0.78, 1.135, D * 0.45, 12)) // kettle
    g.add(orient(s2, item, L))
  },
  fridge(item, mats, g) { // 2-door inox; userData.doors = [left, right]: open with doors[0].rotation.y = −a, doors[1].rotation.y = +a
    const { w, d } = item, H = 1.85, fz = d - 0.06
    g.add(rbox(w, H, fz, 0.02, mats.inox, w / 2, H / 2 + 0.02, fz / 2), rbox(w - 0.04, 0.04, fz - 0.05, 0.01, mats.matteBlack, w / 2, 0.02, fz / 2))
    g.add(rbox(w - 0.06, H - 0.1, 0.004, 0.002, mats.satinWhite, w / 2, H / 2 + 0.02, fz + 0.002)) // interior face, seen when a door opens
    for (const y of [0.55, 0.95, 1.35]) g.add(rbox(w - 0.1, 0.012, 0.012, 0.004, mats.chrome, w / 2, y, fz + 0.008))
    const doors = []
    for (const sd of [-1, 1]) {
      const piv = new THREE.Group(); piv.position.set(sd < 0 ? 0 : w, 0, fz); piv.userData.joint = true
      const dw = w / 2 - 0.004, dx = -sd * dw / 2
      piv.add(rbox(dw, H - 0.04, 0.05, 0.015, mats.inox, dx, H / 2 + 0.02, 0.025), rbox(0.022, 0.8, 0.03, 0.008, mats.chrome, -sd * (dw - 0.05), 1.15, 0.065))
      g.add(piv); doors.push(piv)
    }
    g.userData.doors = doors
  },
  microwave(item, mats, g) { // sits on a counter (def.elev); userData.ovenLight = door material (emissiveIntensity 0 → ~1.2 while heating)
    const { w, d } = item, y0 = item.def?.elev ?? 0.92, h = 0.3
    g.add(rbox(w - 0.04, h, d - 0.04, 0.02, mats.inox, w / 2, y0 + h / 2, d / 2), rbox(w * 0.22, h - 0.05, 0.008, 0.004, mats.matteBlack, w * 0.82, y0 + h / 2, d - 0.016))
    g.add(rbox(0.05, 0.012, 0.004, 0.002, mats.neon, w * 0.82, y0 + h - 0.06, d - 0.01))
    const lm = new THREE.MeshStandardMaterial({ color: '#0b0c0f', roughness: 0.12, metalness: 0.3, emissive: '#ffb347', emissiveIntensity: 0 })
    const door = rbox(w * 0.62, h - 0.06, 0.01, 0.006, lm, w * 0.37, y0 + h / 2, d - 0.018); door.userData.keep = true; g.add(door)
    g.userData.ovenLight = lm
  },
  waterDispenser(item, mats, g) {
    const cx = item.w / 2, cz = item.d / 2
    g.add(rbox(0.34, 1.0, 0.34, 0.03, mats.satinWhite, cx, 0.5, cz), rbox(0.22, 0.2, 0.012, 0.006, mats.gloss, cx, 0.82, cz + 0.17), rbox(0.2, 0.02, 0.1, 0.005, mats.matteBlack, cx, 0.73, cz + 0.19))
    g.add(cyl(0.012, 0.012, 0.04, TAP.hot, cx - 0.05, 0.88, cz + 0.19, 8), cyl(0.012, 0.012, 0.04, TAP.cold, cx + 0.05, 0.88, cz + 0.19, 8))
    g.add(cyl(0.13, 0.13, 0.3, mats.bottle, cx, 1.17, cz, 20), cyl(0.06, 0.13, 0.06, mats.bottle, cx, 1.03, cz, 20))
  },
  cabinet(item, mats, g) { // kind tall | tallFrosted | wall | wallFrosted — walnut body; doors walnut or frosted acrylic, slim black pulls
    const along = item.rot % 2 === 0, L = along ? item.w : item.d, D0 = along ? item.d : item.w, s2 = new THREE.Group(), kind = item.kind ?? 'tall'
    const hung = kind.startsWith('wall'), D = hung ? Math.min(D0, 0.38) : D0, y0 = hung ? 1.45 : 0.06, H = hung ? 0.7 : 1.94, frosted = kind.endsWith('Frosted')
    if (!hung) s2.add(rbox(L - 0.06, 0.06, D - 0.08, 0.01, mats.matteBlack, L / 2, 0.03, D / 2))
    s2.add(rbox(L, H, D - 0.03, 0.012, mats.walnut, L / 2, y0 + H / 2, (D - 0.03) / 2))
    const n = Math.max(1, Math.round(L / 0.5))
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * L / n, dw = L / n - 0.008
      s2.add(rbox(dw, H - 0.02, 0.02, 0.006, frosted ? mats.acrylic : mats.walnutLight, x, y0 + H / 2, D - 0.02))
      s2.add(rbox(0.012, hung ? 0.18 : 0.4, 0.02, 0.005, mats.matteBlack, x + (i % 2 ? -1 : 1) * (dw / 2 - 0.05), y0 + (hung ? 0.14 : H * 0.52), D + 0.002))
    }
    if (frosted) for (let k = 1; k < (hung ? 2 : 5); k++) s2.add(rbox(L - 0.04, 0.015, D - 0.08, 0.004, mats.walnutLight, L / 2, y0 + k * H / (hung ? 2 : 5), (D - 0.03) / 2 + 0.02))
    g.add(orient(s2, item, L))
  },
  diningTable(item, mats, g) { // long walnut table on two black trestles + 6 shell chairs; userData.seats = [{x, z, yaw}] (item frame, yaw: facing, 0 = +z)
    const along = item.w >= item.d, L = along ? item.w : item.d, D = along ? item.d : item.w, s2 = new THREE.Group(), tz = D / 2, td = Math.min(0.95, D - 0.7)
    s2.add(rbox(L - 0.2, 0.045, td, 0.012, mats.walnut, L / 2, 0.74, tz))
    for (const x of [0.4, L - 0.4]) s2.add(rbox(0.06, 0.7, td * 0.8, 0.01, mats.matteBlack, x, 0.36, tz), rbox(0.08, 0.02, td * 0.85, 0.008, mats.matteBlack, x, 0.01, tz))
    const seats = [], n = Math.max(2, Math.floor((L - 0.3) / 0.75))
    for (let i = 0; i < n; i++) for (const sd of [-1, 1]) {
      const x = (i + 0.5) * (L - 0.2) / n + 0.1, z = tz + sd * (td / 2 + 0.22)
      s2.add(rbox(0.44, 0.05, 0.42, 0.02, mats.cushion, x, 0.46, z), rbox(0.44, 0.34, 0.04, 0.02, mats.walnut, x, 0.68, z + sd * 0.2))
      for (const [a, b] of [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]]) s2.add(cyl(0.012, 0.012, 0.44, mats.matteBlack, x + a, 0.22, z + b, 6))
      seats.push({ x, z, yaw: sd < 0 ? 0 : Math.PI })
    }
    g.userData.seats = along ? seats : seats.map((s) => ({ x: s.z, z: L - s.x, yaw: s.yaw + Math.PI / 2 }))
    g.add(along ? s2 : orient(s2, { rot: 1 }, L))
  },
  table(item, mats, g) { // side / coffee table — kind roundWood | roundStone | rectWood | rectStone
    const { w, d } = item, kind = item.kind ?? 'roundWood', topM = kind.endsWith('Stone') ? mats.stone : mats.walnut, y = 0.45
    if (kind.startsWith('round')) {
      const r = Math.min(w, d) / 2 - 0.03
      g.add(cyl(r, r, 0.04, topM, w / 2, y, d / 2, 32), cyl(0.035, 0.035, y - 0.03, mats.matteBlack, w / 2, (y - 0.03) / 2, d / 2, 10), cyl(r * 0.5, r * 0.55, 0.02, mats.matteBlack, w / 2, 0.01, d / 2, 24))
    } else {
      g.add(rbox(w - 0.04, 0.04, d - 0.04, 0.01, topM, w / 2, y, d / 2))
      for (const [x, z] of [[0.08, 0.08], [w - 0.08, 0.08], [0.08, d - 0.08], [w - 0.08, d - 0.08]]) g.add(cyl(0.015, 0.015, y - 0.02, mats.matteBlack, x, (y - 0.02) / 2, z, 8))
    }
  },
  monstera(item, mats, g) {
    const cx = item.w / 2, cz = item.d / 2, k = Math.min(item.w, item.d), rnd = seeded(item.id), geo = leafShapeGeo('mon', 0.5, true, 0.25)
    g.add(cyl(0.22 * k, 0.17 * k, 0.38 * k, mats.ceramic, cx, 0.19 * k, cz, 20), cyl(0.2 * k, 0.2 * k, 0.01, mats.soil, cx, 0.375 * k, cz, 16))
    const crown = new THREE.Group(); crown.position.set(cx, 0.38 * k, cz)
    for (let i = 0; i < 9; i++) {
      const yaw = i / 9 * Math.PI * 2 + rnd() * 0.5, out = (0.15 + rnd() * 0.25) * k, hy = (0.3 + rnd() * 0.55) * k
      const bx = Math.sin(yaw) * out, bz = Math.cos(yaw) * out
      crown.add(stick(0, 0, 0, bx, hy, bz, 0.008, mats.leafMon), leafAt(geo, mats.leafMon, bx, hy, bz, yaw, 1.0 + rnd() * 0.4, (0.36 + rnd() * 0.14) * k))
    }
    g.add(crown); g.userData.sway = crown; crown.userData.joint = true
  },
  fiddleLeaf(item, mats, g) { // bàng Singapore: slim trunk, big violin leaves clustered high
    const cx = item.w / 2, cz = item.d / 2, rnd = seeded(item.id), geo = leafShapeGeo('fig', 0.34, false, 0.12)
    g.add(cyl(0.17, 0.14, 0.42, mats.matteBlack, cx, 0.21, cz, 20), cyl(0.155, 0.155, 0.01, mats.soil, cx, 0.415, cz, 16))
    const crown = new THREE.Group(); crown.position.set(cx, 0.42, cz)
    crown.add(stick(0, 0, 0, 0.03, 1.35, 0.02, 0.018, mats.walnut))
    for (let i = 0; i < 24; i++) {
      const t = 0.45 + i / 24 * 0.95, yaw = i * 2.4 + rnd() * 0.4, out = 0.03 + rnd() * 0.05
      crown.add(leafAt(geo, mats.leafFig, Math.sin(yaw) * out, t, Math.cos(yaw) * out, yaw, 0.7 + rnd() * 0.6, 0.26 + rnd() * 0.08))
    }
    g.add(crown); g.userData.sway = crown; crown.userData.joint = true
  },
  snakePlant(item, mats, g) { // upright swords with a pale edge (edge = slightly larger leaf just behind)
    const cx = item.w / 2, cz = item.d / 2, rnd = seeded(item.id), geo = leafShapeGeo('snake', 0.07, false, 0.02)
    g.add(cyl(0.16, 0.13, 0.32, mats.satinWhite, cx, 0.16, cz, 20), cyl(0.15, 0.15, 0.01, mats.soil, cx, 0.315, cz, 16))
    for (let i = 0; i < 11; i++) {
      const yaw = i * 2.2 + rnd() * 0.5, out = rnd() * 0.08, x = cx + Math.sin(yaw) * out, z = cz + Math.cos(yaw) * out, p = 0.05 + rnd() * 0.22, k = 0.55 + rnd() * 0.4
      g.add(leafAt(geo, mats.leafSnake, x, 0.3, z, yaw, p, k))
      const e = leafAt(geo, mats.leafEdge, x, 0.3, z, yaw, p, k); e.scale.x *= 1.18; e.scale.y *= 1.01; e.translateZ(-0.004); g.add(e)
    }
  },
  hangingPlant(item, mats, g) { // pot on 3 cords from the ceiling, trailing vines; the whole hanging part sways (userData.sway)
    const cx = item.w / 2, cz = item.d / 2, rnd = seeded(item.id), py = 1.9, hang = new THREE.Group(); hang.position.set(cx, CEIL, cz)
    g.add(cyl(0.05, 0.05, 0.02, mats.brass, cx, CEIL - 0.01, cz, 12))
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; hang.add(stick(0, 0, 0, Math.sin(a) * 0.15, py + 0.14 - CEIL, Math.cos(a) * 0.15, 0.003, mats.matteBlack)) }
    hang.add(cyl(0.16, 0.11, 0.16, mats.satinWhite, 0, py + 0.06 - CEIL, 0, 20))
    LEAF ??= leafGeo()
    const top = leaves(mats, 0.6, hash(item.id), 12); top.position.y = py + 0.13 - CEIL; hang.add(top)
    for (let v = 0; v < 8; v++) {
      const a = v / 8 * Math.PI * 2 + rnd() * 0.3, len = 4 + Math.floor(rnd() * 5)
      for (let s = 0; s < len; s++) {
        const r = 0.15 + s * 0.012, y = py + 0.1 - CEIL - s * 0.09
        const lf = new THREE.Mesh(LEAF, s % 2 ? mats.leaf : mats.leafDark); lf.position.set(Math.sin(a) * r, y, Math.cos(a) * r); lf.rotation.set(Math.PI * 0.85, a + (s % 2 ? 0.6 : -0.6), 0, 'YXZ'); lf.scale.setScalar(0.4); hang.add(lf)
      }
    }
    g.add(hang); g.userData.sway = hang; hang.userData.joint = true
  },
  planterBox(item, mats, g) { // long concrete box with walnut slats, mixed greenery
    const along = item.w >= item.d, L = along ? item.w : item.d, D = along ? item.d : item.w, s2 = new THREE.Group(), rnd = seeded(item.id)
    s2.add(rbox(L, 0.5, D, 0.02, mats.potGray, L / 2, 0.25, D / 2), rbox(L - 0.06, 0.01, D - 0.06, 0.004, mats.soil, L / 2, 0.5, D / 2))
    for (let x = 0.04; x < L - 0.02; x += 0.07) for (const z of [-0.006, D + 0.006]) s2.add(rbox(0.035, 0.46, 0.012, 0.004, mats.walnut, x, 0.25, z))
    const sword = leafShapeGeo('snake', 0.07, false, 0.02), plants = new THREE.Group(); plants.userData.joint = true
    const n = Math.max(2, Math.round(L / 0.45))
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * L / n
      if (i % 2) { const c = leaves(mats, 0.6, hash(item.id) + i * 13, 12); c.position.set(x, 0.5, D / 2); plants.add(c) }
      else for (let k = 0; k < 6; k++) { const yaw = k * 2.3 + rnd(); plants.add(leafAt(sword, k % 2 ? mats.leafSnake : mats.leafFig, x + Math.sin(yaw) * 0.04, 0.5, D / 2 + Math.cos(yaw) * 0.04, yaw, 0.1 + rnd() * 0.3, 0.45 + rnd() * 0.25)) }
    }
    s2.add(plants)
    g.add(along ? s2 : orient(s2, { rot: 1 }, L))
  },
  ringChandelier(item, mats, g) { // 1–3 nested glowing rings (kind single | double | triple), black cables, brass canopy; userData.lights = ring centres
    const cx = item.w / 2, cz = item.d / 2, kind = item.kind ?? 'double', y = 2.05
    const rings = kind === 'single' ? [[0.5, 0, 0]] : kind === 'triple' ? [[0.6, 0, 0], [0.44, 0.14, -0.08], [0.28, -0.12, -0.15]] : [[0.55, 0, 0], [0.38, 0.16, -0.1]]
    g.add(cyl(0.09, 0.09, 0.025, mats.brass, cx, CEIL - 0.012, cz, 20))
    const lights = []
    rings.forEach(([r, tilt, dy], i) => {
      const m = new THREE.Mesh(shared(`ring18${r}`, () => new THREE.TorusGeometry(r, 0.018, 10, 72)), mats.ringGlow); m.rotation.set(Math.PI / 2 + tilt, 0, tilt * 0.6); m.position.set(cx, y + dy, cz); m.userData.noShadow = true; g.add(m)
      if (i === 0) for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; g.add(stick(cx, CEIL, cz, cx + Math.sin(a) * r, y + dy, cz + Math.cos(a) * r, 0.003, mats.matteBlack)) }
      else g.add(stick(cx, CEIL, cz, cx, y + dy + r * Math.sin(tilt), cz + r * Math.cos(tilt) * 0, 0.003, mats.matteBlack))
      const a = anchor(cx, y + dy, cz); g.add(a); lights.push(a)
    })
    g.add(floorPool(1.3).translateX(cx).translateZ(cz))
    g.userData.lights = lights
  },
  hoopChair(item, mats, g) { // rattan hoop with round cushions — kind hang (ceiling chain) | stand (black C-stand); hoop part = userData.swing; userData.seat
    const cx = item.w / 2, cz = item.d / 2, stand = item.kind === 'stand', topY = stand ? 1.95 : CEIL
    if (stand) g.add(cyl(0.36, 0.38, 0.03, mats.matteBlack, cx, 0.015, cz, 28), stick(cx, 0.02, cz - 0.42, cx, topY, cz - 0.42, 0.022, mats.matteBlack), stick(cx, topY, cz - 0.43, cx, topY, cz + 0.01, 0.02, mats.matteBlack), cyl(0.05, 0.05, 0.04, mats.matteBlack, cx, 0.03, cz - 0.42, 12))
    else g.add(cyl(0.05, 0.05, 0.02, mats.brass, cx, CEIL - 0.01, cz, 12))
    const sw = new THREE.Group(); sw.position.set(cx, topY, cz); sw.userData.joint = true
    const hy = 0.95 - topY
    sw.add(stick(0, 0, 0, 0, hy + 0.48, 0, 0.006, mats.brass))
    const hoop = new THREE.Mesh(shared('hoop18', () => new THREE.TorusGeometry(0.48, 0.026, 8, 56)), mats.rattan); hoop.position.set(0, hy, 0); hoop.rotation.x = -0.12; sw.add(hoop)
    const base = new THREE.Mesh(shared('hoopB18', () => new THREE.TorusGeometry(0.4, 0.02, 8, 48)), mats.rattan); base.position.set(0, hy - 0.38, 0.04); base.rotation.x = Math.PI / 2; sw.add(base)
    sw.add(sph(1, mats.cushion, 0, hy - 0.33, 0.05, 0.38, 0.09, 0.34), sph(1, mats.cushion, 0, hy - 0.02, -0.1, 0.33, 0.27, 0.09), sph(1, mats.cushion, 0.18, hy - 0.2, -0.02, 0.1, 0.1, 0.08))
    g.add(sw); g.userData.swing = sw; g.userData.seat = { x: cx, y: 0.62, z: cz + 0.05, yaw: 0 }
  },
  barTable(item, mats, g) { // 1.05 m high round bar table (kind stone | wood) for barStool
    const cx = item.w / 2, cz = item.d / 2, r = Math.min(item.w, item.d) / 2 - 0.04, topM = item.kind === 'wood' ? mats.walnut : mats.stone
    g.add(cyl(r, r, 0.035, topM, cx, 1.05, cz, 32), cyl(0.035, 0.035, 1.02, mats.matteBlack, cx, 0.52, cz, 10), cyl(r * 0.6, r * 0.65, 0.02, mats.matteBlack, cx, 0.01, cz, 24))
    const ring = new THREE.Mesh(shared('barRing18', () => new THREE.TorusGeometry(0.2, 0.008, 6, 24)), mats.brass); ring.rotation.x = Math.PI / 2; ring.position.set(cx, 0.3, cz); g.add(ring)
  },
})
Object.assign(WALL, {
  cueRack(item, mats, g) { // walnut wall rack: 4 cues + hanging triangle
    const L = item.rot % 2 ? item.d : item.w
    onWall(item, g, L, 0.45, 0, (s) => {
      s.add(rbox(L, 1.3, 0.02, 0.006, mats.walnut, L / 2, 0.65, 0.01), rbox(L - 0.08, 0.04, 0.08, 0.01, mats.walnutLight, L / 2, 1.12, 0.05), rbox(L - 0.08, 0.04, 0.08, 0.01, mats.walnutLight, L / 2, 0.08, 0.05))
      for (let i = 0; i < 4; i++) { const x = 0.12 + i * (L * 0.55) / 3; s.add(cyl(0.006, 0.013, 1.4, mats.walnutLight, x, 0.78, 0.06, 8), cyl(0.0135, 0.0135, 0.42, mats.walnut, x, 0.29, 0.06, 8)) }
      const tx = L - 0.2, ty = 0.75
      for (const [a, b, c, d] of [[-0.12, 0, 0.12, 0], [-0.12, 0, 0, 0.2], [0.12, 0, 0, 0.2]]) s.add(stick(tx + a, ty + b, 0.04, tx + c, ty + d, 0.04, 0.008, mats.walnutLight))
    })
  },
})

export function buildItem(item, mats) {
  const g = new THREE.Group(), root = new THREE.Group()
  g.add(root)
  const b = BUILD[item.type], w = WALL[item.type]
  if (b) b(item, mats, root)
  else if (w) w(item, mats, root)
  else root.add(rbox(Math.max(0.05, item.w), 0.6, Math.max(0.05, item.d), 0.03, mats.gray, item.w / 2, 0.3, item.d / 2))
  if (item.room === 'thumb' && item.def?.thumbYaw) g.rotation.y = item.def.thumbYaw // inventory thumbnail: show the face front-on
  for (const k of ['swing', 'light', 'lights', 'doors', 'seats', 'seat', 'billiards', 'ovenLight', 'tv', 'doorLeaf', 'doorSwing']) if (root.userData[k] !== undefined) g.userData[k] = root.userData[k] // handles for Animation/Feature on the returned group
  if (g.userData.doorSwing) g.userData.setOpen = (v) => doorApply(g.userData, v)
  const STATIC = new Set(['bookshelf', 'shelf', 'glass', 'planter', 'partition', 'coffee', 'sofa', 'whiteboard', 'coffeeTable', 'bench', 'barStool', 'barCounter', 'espresso', 'standingDesk', 'glassBoard', 'mossWall', 'foosball', 'pingpong', 'arcade', 'trackLight', 'hangingSign', 'pantryCounter', 'waterDispenser', 'cabinet', 'diningTable', 'table', 'snakePlant', 'barTable', 'cueRack'])
  if (STATIC.has(item.type)) tagStatic(root, mats)
  root.traverse((o) => { if (o.userData.static) tagStatic(o, mats) }) // meeting chairs; desk chairs rotate with the sitter, so not instanced
  const parts = root.userData.parts, cx = item.w / 2, cz = item.d / 2
  root.position.set(cx, 0, cz); root.children.forEach((c) => c.position.sub(new THREE.Vector3(cx, 0, cz)))
  // facing −1 = turned 180° (directions 2/3). Desks turn themselves; wall pieces have one side; billiards is symmetric
  // and its balls live in the table frame. Seat handles flip with it (item frame, yaw 0 = +z).
  if ((item.facing ?? 1) < 0 && item.type !== 'desk' && item.type !== 'billiards' && !(item.def && item.def.layer === 'wall' && !item.def.hang && item.type !== 'pendant')) {
    root.rotation.y = Math.PI
    const flip = (s) => ({ ...s, x: item.w - s.x, z: item.d - s.z, yaw: (s.yaw ?? 0) + Math.PI })
    if (g.userData.seats) g.userData.seats = g.userData.seats.map(flip)
    if (g.userData.seat) g.userData.seat = flip(g.userData.seat)
  }
  // merge every rigid group: one draw per material class (moving parts stay separate as joints)
  if (parts) { mergeStatic(root, mats.vc); mergeStatic(parts.chair, mats.vc); if (parts.mug) mergeStatic(parts.mug, mats.vc) } // desk = body+clutter (1) + screens (1) + chair (1)
  else { mergeStatic(root, mats.vc); root.traverse((o) => { if (o !== root && o.userData.joint) mergeStatic(o, mats.vc) }) }
  g.userData.fx = (fx) => {
    if (!fx) return
    const b2 = (fx.bounce ?? 0) / 32, tl = fx.tilt ?? 0, sq = fx.squash ?? 0
    root.position.y = b2; root.rotation.z = tl; root.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5)
    if (parts) {
      parts.stuff.position.y = b2 * 0.35 // desktop items lag/bounce a little more than the top
      const on = fx.screen ?? 0, mode = fx.screenColor ? 'alert' : on > 0 || fx.screenMode === 'idle' ? (fx.screenMode === 'web' ? 'search' : fx.screenMode ?? 'code') : 'off'
      const sm = (parts.scrMats[mode] ??= screenMaterial(mode))
      for (const s of parts.scr) if (s.material !== sm) s.material = sm
      sm.map.offset.y = screenFrameOffset(Math.floor(performance.now() / 250) + parts.seed) // ~4 frames/s, per-desk phase
      pressKey(parts.kb, fx.keys ?? 0, performance.now())
      if (parts.mug) parts.mug.visible = !fx.cupHeld
      const p = item.agent && typeof animPose === 'function' ? animPose(item.agent) : null, sat = (p?.sit ?? (p?.act === 'sit' ? 1 : 0)) > 0.5
      parts.chair.rotation.y = parts.chairYaw + (sat ? p.chairRot ?? 0 : 0)
      tickScreens(performance.now()); tickGlass(mats); tickLights(mats)
    }
    if (root.userData.doorSwing) doorApply(root.userData, fx.open) // door leaves follow fx.open 0..1
    const tv = root.userData.tv
    if (tv) { // PLAN 10.18: Animation drives fx.screenMode (slides | meeting | movie | game | off); item.screen = default
      const mode = fx.screenMode ?? item.screen ?? (item.room === 'thumb' ? 'slides' : 'off'), sm = (tv.scrMats[mode] ??= screenMaterial(mode))
      if (tv.scr.material !== sm) tv.scr.material = sm
      sm.map.offset.y = screenFrameOffset(Math.floor(performance.now() / (mode === 'movie' ? 700 : 300)) + tv.seed)
      tv.glow.visible = mode !== 'off'; tv.glow.material.opacity = 0.35 + 0.45 * lightLevel(); tv.glow.material.color.set(TV_GLOW[mode] ?? '#ffffff'); tickScreens(performance.now())
    }
    if (root.userData.sway) root.userData.sway.rotation.z = (fx.sway ?? 0) * 0.08
    const lamp = root.userData.light ?? g.userData.light
    if (lamp) { lamp.userData.base ??= lamp.intensity; lamp.intensity = lamp.userData.base * (fx.on ?? lightLevel()); tickLights(mats) }
    if (root.userData.hands) {
      let c = fx.clock
      if (!c) { const n = new Date(); c = { h: n.getHours(), m: n.getMinutes(), s: n.getSeconds() } }
      const [h, m, s] = root.userData.hands
      h.rotation.z = -((c.h % 12) + c.m / 60) * Math.PI / 6; m.rotation.z = -(c.m + (c.s ?? 0) / 60) * Math.PI / 30; s.rotation.z = -(c.s ?? 0) * Math.PI / 30
    }
  }
  return g
}
if (typeof window !== 'undefined') window.__dsBuildItem = buildItem // dev: dev/out/desk-screens.js
