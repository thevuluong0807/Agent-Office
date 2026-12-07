// Chủ sở hữu: Design-Agent. buildMascot(agent, traits, mats, opt) → rig (PLAN 10.3, cây khớp ghi ở decisions.md).
// Cục bộ: mặt nhìn +X, Y lên, tay PHẢI ở +Z. Đơn vị = ô. Đứng: đỉnh đầu ≈ 1,05; đầu ≈ 47 % chiều cao.
// Nhựa vinyl mờ (clearcoat nhẹ); mặt meme = texture canvas trên mảnh cầu phía trước đầu (faces.mjs).
// opt = { small, skin }: skin (HTMLImageElement) → Sprite billboard đứng trên chân (+ các khớp rỗng cho applyPose).
import * as THREE from 'three'
import { drawFace, resolveMouth, drawRobotEyes } from './faces.mjs'
import { roundedBox } from './materials.mjs'

const U = 0.0139 * 1.25 // 2D head px → units: chunky vinyl head (rx 18 px ≈ 0.31), PLAN 9.7/10.3
const MSCALE = 1.3 // PLAN 10.15: bigger mascots so natural-length arms reach the keys (all dims below are LOCAL, ×scale in the world)
const DIMS = { upper: 0.16, fore: 0.15, hipY: 0.24, shoulderY: 0.52, headY: 0.78, seatHipY: 0.5 / MSCALE, shoulderX: 0.03, scale: MSCALE } // seat cushion top 0.46 world → hips 0.5 world
const geo = new Map()
const G = (k, make) => { let g = geo.get(k); if (!g) { g = make(); g.userData.shared = true; geo.set(k, g) } return g }
const SPH = () => G('sph', () => new THREE.SphereGeometry(1, 16, 12)) // PLAN 10.10 segment budget
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Head shape (unit-sphere space, mutates v): taper = chin narrowing (chihuahua); top = flatter crown; cheek = wider lower
 *  sides (cat cheeks); bump = [nx, ny, amount, sigma] soft mound (muzzle) along that direction. Decal + parts use the same map. */
function shapePt(v, sh) {
  const r = v.length() || 1, nx = v.x / r, ny = v.y / r, nz = v.z / r
  if (sh.taper && ny < 0) { v.x *= 1 - sh.taper * 0.3 * -ny * r; v.z *= 1 - sh.taper * -ny * r }
  if (sh.top && ny > 0) v.y *= 1 - sh.top * ny * ny
  if (sh.cheek) { const k = sh.cheek * Math.exp(-(((ny + 0.28) / 0.4) ** 2)); v.z *= 1 + k; v.x *= 1 + k * 0.25 }
  if (sh.bump) { const [bx, by, a, sg] = sh.bump, bl = Math.hypot(bx, by), d2 = (nx - bx / bl) ** 2 + (ny - by / bl) ** 2 + nz * nz; v.multiplyScalar(1 + a * Math.exp(-d2 / (sg * sg))) }
  return v
}
const _sv = new THREE.Vector3()
/** Shaped copy of a unit-sphere geometry; sh.patch = [dx, dy, dz, lo, hi] writes a soft 'mixw' weight (colour patch, skinRig). */
function shapeGeo(g0, sh) {
  const g = g0.clone(), p = g.attributes.position, w = sh.patch ? new Float32Array(p.count) : null
  for (let i = 0; i < p.count; i++) {
    _sv.fromBufferAttribute(p, i)
    if (w) { const [dx, dy, dz, lo, hi] = sh.patch, l = Math.hypot(dx, dy, dz), r = _sv.length() || 1; w[i] = smooth(lo, hi, (_sv.x * dx + _sv.y * dy + _sv.z * dz) / l / r) }
    shapePt(_sv, sh); p.setXYZ(i, _sv.x, _sv.y, _sv.z)
  }
  if (w) g.setAttribute('mixw', new THREE.BufferAttribute(w, 1))
  g.computeVertexNormals(); return g
}
const FACE = (sh, k) => G('face' + k, () => shapeGeo(new THREE.SphereGeometry(1.008, 32, 16, Math.PI - 1.0, 2.0, Math.PI * 0.22, Math.PI * 0.56), sh))
const HEAD = (sh, k) => G('head' + k, () => shapeGeo(new THREE.SphereGeometry(1, 32, 20), sh))
/** Body: egg a little wider at the shoulders, belly = soft front oval baked as 'mixw' (no second shell → no z-fighting). */
const BODY = () => G('body', () => {
  const g = new THREE.SphereGeometry(1, 28, 18), p = g.attributes.position, w = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    _sv.fromBufferAttribute(p, i); const d = _sv.x * 0.96 - _sv.y * 0.28
    w[i] = smooth(0.6, 0.76, d)
    const k = 1 + 0.07 * Math.max(0, _sv.y); p.setXYZ(i, _sv.x * k, _sv.y < 0 ? _sv.y * 0.94 : _sv.y, _sv.z * k)
  }
  g.setAttribute('mixw', new THREE.BufferAttribute(w, 1)); g.computeVertexNormals(); return g
})
/** Tapered tube along pts (r0 → r1) with optional stripe weights ('mixw', `bands` rings) — cat tails. */
function tubeGeo(pts, r0, r1, bands = 0) {
  const curve = new THREE.CatmullRomCurve3(pts), T = 18, R = 10, g = new THREE.TubeGeometry(curve, T, 1, R), p = g.attributes.position, w = new Float32Array(p.count), c = new THREE.Vector3()
  for (let i = 0; i <= T; i++) {
    const u = i / T, rad = r0 + (r1 - r0) * u; curve.getPointAt(u, c)
    for (let j = 0; j <= R; j++) { const k = i * (R + 1) + j; _sv.fromBufferAttribute(p, k).sub(c).multiplyScalar(rad).add(c); p.setXYZ(k, _sv.x, _sv.y, _sv.z); w[k] = bands ? smooth(0.15, 0.45, Math.sin(u * Math.PI * 2 * bands)) * smooth(0.12, 0.3, u) : 0 }
  }
  g.setAttribute('mixw', new THREE.BufferAttribute(w, 1)); g.computeVertexNormals(); return g
}
/** Head placement: headC sits HS·ry above the neck pivot, so the lower head sinks into the shoulders (one silhouette). */
const HS = 0.7
const CAT = { top: 0.09, cheek: 0.1, bump: [0.98, -0.2, 0.06, 0.3] }
/** Per-species 3D facial forms (PLAN 9.11 + Orches review): muzzle/nose/cheeks/ears/eyes/mouth cavity. Units in head radii. */
const FACE3D = {
  chihuahua: { taper: 0.3, eyes3d: true, muzzle: [0.78, -0.3, 0.1, 0.075, 0.1], nose: '#0d0806', batEars: true },
  dog: { muzzle: [0.8, -0.32, 0.11, 0.08, 0.12], nose: '#1e1410', jowls: true, longEars: true },
  // vòng 0.9: cats = shaped head (flat crown, cheeks, muzzle mound), decal muzzle/whiskers flush, small glossy 3D nose
  smugcat: { shape: CAT, nose: '#d98a86', noseAt: [1, -0.04], catEars: true },
  screamcat: { shape: { ...CAT, bump: [0.98, -0.1, 0.03, 0.3], patch: [-0.35, 1, -0.45, 0.57, 0.6] }, screamMouth: true, nose: '#e98f9a', noseAt: [1, 0.05], catEars: true },
  pig: { bigShades: true },
}
const shapeOf = (sp, F3) => F3.shape ?? (F3.taper ? { taper: F3.taper } : {})
const CAP = (r, l) => G(`cap${r}|${l}`, () => new THREE.CapsuleGeometry(r, l, 4, 10))
const CONE = (r, h) => G(`cone${r}|${h}`, () => new THREE.ConeGeometry(r, h, 12))

const faceTex = new Map() // key → CanvasTexture
function faceTexture(key, draw) {
  let t = faceTex.get(key)
  if (!t) {
    const c = document.createElement('canvas'); c.width = c.height = 256
    draw(c.getContext('2d'))
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.shared = true
    if (faceTex.size > 300) { for (const x of faceTex.values()) x.dispose(); faceTex.clear() }
    faceTex.set(key, t)
  }
  return t
}
function vinyl(color, list, extra) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.48, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.45, sheen: 0.25, sheenRoughness: 0.6, sheenColor: '#ffffff', ...extra })
  list.push(m); return m
}
function mesh(g, mat, x, y, z, sx, sy, sz) { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); if (sx !== undefined) m.scale.set(sx, sy ?? sx, sz ?? sx); return m }
const grp = (name, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); return g }

const FX_POS = { sweat: new THREE.Vector3(0.3, 0.75, -0.95), vein: new THREE.Vector3(0.45, 0.9, 0.75), zzz: new THREE.Vector3(0, 1.45, 0.9), sparkle: new THREE.Vector3(0.4, 1.05, -0.9), gloom: new THREE.Vector3(1.02, 0.62, 0), rain: new THREE.Vector3(0, 2.05, 0) } // gloom: lines over the forehead; rain: cloud just above the crown
const fxTex = {}
/** Small canvas textures for head effects. */
function fxTexture(k) {
  if (fxTex[k]) return fxTex[k]
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.lineCap = 'round'; g.lineJoin = 'round'
  if (k === 'sweat') { g.beginPath(); g.moveTo(64, 14); g.bezierCurveTo(100, 64, 98, 112, 64, 112); g.bezierCurveTo(30, 112, 28, 64, 64, 14); g.fillStyle = '#9fd8ff'; g.fill(); g.strokeStyle = '#3d8fd0'; g.lineWidth = 5; g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(52, 80, 7, 12, -0.3, 0, 7); g.fill() }
  if (k === 'vein') { g.strokeStyle = '#e8322b'; g.lineWidth = 12; for (let i = 0; i < 4; i++) { g.save(); g.translate(64, 64); g.rotate(i * Math.PI / 2); g.beginPath(); g.moveTo(10, -10); g.quadraticCurveTo(32, -8, 34, -34); g.stroke(); g.restore() } }
  if (k === 'zzz') { g.fillStyle = '#9fb0ff'; g.strokeStyle = '#2a2f6a'; g.lineWidth = 6; g.font = '800 54px system-ui'; for (const [x, y, s] of [[18, 110, 1], [56, 74, 0.8], [88, 42, 0.6]]) { g.save(); g.translate(x, y); g.scale(s, s); g.strokeText('Z', 0, 0); g.fillText('Z', 0, 0); g.restore() } }
  if (k === 'sparkle') { g.fillStyle = '#ffe36b'; for (const [x, y, r] of [[64, 64, 44], [24, 30, 16], [104, 100, 14]]) { g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r, y); g.quadraticCurveTo(x, y, x, y + r); g.quadraticCurveTo(x, y, x - r, y); g.quadraticCurveTo(x, y, x, y - r); g.fill() } }
  if (k === 'gloom') { g.strokeStyle = 'rgba(70,60,140,0.8)'; g.lineWidth = 8; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(20 + i * 22, 10); g.lineTo(20 + i * 22, 60 + (i % 2) * 20); g.stroke() } }
  if (k === 'rain') { g.fillStyle = '#9aa3b5'; for (const [x, y, r] of [[40, 50, 24], [66, 40, 30], [94, 52, 22]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() } g.fillRect(20, 50, 90, 24); g.strokeStyle = '#6aa0e0'; g.lineWidth = 5; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(30 + i * 22, 86); g.lineTo(26 + i * 22, 112); g.stroke() } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.shared = true; fxTex[k] = t
  return t
}

/** Ears at the head (head-local, head centre = origin). Returns [earL, earR]. */
function ears(sp, pal, rx, ry, mats, list, head, sh, rd) {
  const kind = SPECIES[sp]?.parts.ears, out = []
  if (!kind) return [grp('earL'), grp('earR')]
  const fur = mats.fur, inner = vinyl(pal.inner ?? pal.shade, list, { roughness: 0.6 })
  for (const sd of [-1, 1]) { // −1 = left (−Z), +1 = right (+Z)
    const e = grp(sd < 0 ? 'earL' : 'earR')
    if (FACE3D[sp]?.catEars) { // vòng 0.9: broad triangular cat ears on the crown corners, base sunk into the head, pink inner face
      const q = shapePt(new THREE.Vector3(-0.05, 0.8, sd * 0.6).normalize(), sh)
      e.position.set(q.x * rd, q.y * ry - 0.025, q.z * rx); e.rotation.set(sd * 0.5, 0, -0.12); e.scale.setScalar(Math.max(1, rx / 0.31))
      const c = mesh(CONE(0.105, 0.2), sp === 'screamcat' && sd < 0 ? mats.patch : fur, 0, 0.08, 0); c.scale.set(0.42, 1, 1)
      const ci = mesh(CONE(0.07, 0.13), inner, 0.03, 0.06, 0); ci.scale.set(0.12, 1, 1); ci.rotation.z = 0.217 // thin plate lying on the front slope (outer depth 0.044 over 0.2)
      e.add(c, ci)
    } else if (kind === 'up') {
      const big = sp === 'chihuahua' ? 1.55 : 1, splay = sp === 'chihuahua' ? 0.95 : 0.35
      e.position.set(-0.02, ry * 0.62, sd * rx * 0.62); e.rotation.x = sd * splay
      const c = mesh(CONE(0.075 * big, 0.17 * big), sp === 'screamcat' && sd < 0 ? mats.patch : fur, 0, 0.08 * big, 0); c.scale.set(0.5, 1, 1)
      const ci = mesh(CONE(0.05 * big, 0.12 * big), inner, 0.022, 0.06 * big, 0); ci.scale.set(0.25, 1, 1)
      e.add(c, ci)
    } else if (kind === 'round') {
      e.position.set(-0.02, ry * 0.7, sd * rx * 0.68)
      e.add(mesh(SPH(), fur, 0, 0, 0, 0.035, 0.068, 0.068), mesh(SPH(), inner, 0.022, 0, 0, 0.012, 0.042, 0.042))
    } else if (sp === 'pig') {
      e.position.set(0.02, ry * 0.75, sd * rx * 0.55); e.rotation.set(sd * 0.6, 0, -0.5)
      const c = mesh(CONE(0.06, 0.11), fur, 0, 0.05, 0); c.scale.set(0.35, 1, 1); e.add(c)
    } else { // long floppy dog ear hanging beside the head
      e.position.set(0.0, ry * 0.45, sd * rx * 0.92); e.rotation.x = sd * 0.15
      e.add(mesh(CAP(0.055, 0.17), mats.ear ?? fur, 0, -0.11, 0, 0.55, 1, 1))
    }
    head.add(e); out.push(e)
  }
  return out
}
function tail(sp, pal, mats, list) {
  const kind = SPECIES[sp]?.parts.tail, t = grp('tail', -0.17, 0.08, 0)
  if (!kind) return t
  if (kind === 'thin' && FACE3D[sp]?.catEars) { // vòng 0.9: thick tapered cat tail, rises in an S and curls at the tip; tabby rings on smugcat
    const pts = [[0.03, 0, 0], [-0.06, 0, 0.01], [-0.11, 0.07, 0.04], [-0.12, 0.2, 0.07], [-0.08, 0.3, 0.09], [-0.02, 0.32, 0.08]].map((a) => new THREE.Vector3(...a))
    const tm = mesh(G('catTail', () => tubeGeo(pts, 0.042, 0.026, 3)), sp === 'smugcat' ? mats.fur : mats.patch, 0, 0, 0); if (sp === 'smugcat') tm.userData.mix = new THREE.Color(pal.patch)
    t.add(tm, mesh(SPH(), tm.material, -0.02, 0.32, 0.08, 0.027))
  } else if (kind === 'thin') {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.12, 0.04, 0.02), new THREE.Vector3(-0.16, 0.18, 0.04), new THREE.Vector3(-0.1, 0.3, 0.03)])
    t.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.028, 10), sp === 'smugcat' || sp === 'screamcat' ? mats.patch : mats.fur))
  } else if (kind === 'curl' && sp === 'pig') {
    const pts = []; for (let i = 0; i < 16; i++) { const a = i * 0.7, r = 0.015 + i * 0.003; pts.push(new THREE.Vector3(-0.02 - i * 0.004, 0.02 + Math.sin(a) * r, Math.cos(a) * r)) }
    t.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.011, 8), mats.muzzle))
  } else if (kind === 'curl') t.add(mesh(SPH(), mats.shade, -0.06, 0.08, 0, 0.06, 0.1, 0.06))
  else if (kind === 'flat') { const p = new THREE.Mesh(RB(0.22, 0.035, 0.14, 0.017), vinyl('#6e4a33', list, { roughness: 0.7 })); p.position.set(-0.08, -0.1, 0); p.rotation.z = 0.75; t.add(p) } // paddle tail tucked against the seat (vòng 0.9)
  else if (kind === 'round') t.add(mesh(SPH(), mats.fur, -0.03, 0.02, 0, 0.055))
  return t
}

/**
 * One SkinnedMesh per rig (PLAN 10.10 perf: ≤ 8 draws per character). Every opaque plain-colour mesh under `root` is baked
 * into root space with vertex colours and weight 1 on its nearest ancestor bone (joints stay real Object3Ds, so applyPose
 * still drives them). Decals (textured/transparent), sprites and lights stay separate.
 */
function skinRig(root, bones, vcMat) {
  root.updateMatrixWorld(true)
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), rel = new THREE.Matrix4(), idxOf = new Map(bones.map((b, i) => [b, i]))
  const parts = [], victims = []
  root.traverse((m) => {
    if (!m.isMesh || m.isSkinnedMesh || Array.isArray(m.material)) return
    const mt = m.material
    if (mt.map || mt.transparent || !(mt.isMeshStandardMaterial || mt.isMeshPhysicalMaterial)) return
    let b = m; while (b && !idxOf.has(b)) b = b.parent
    if (!b) return
    rel.multiplyMatrices(inv, m.matrixWorld)
    const g = m.geometry.clone().applyMatrix4(rel)
    if (!g.index) { const n = g.attributes.position.count, ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; g.setIndex(new THREE.BufferAttribute(ix, 1)) }
    parts.push({ g, c: mt.color, mix: m.userData.mix, w: g.attributes.mixw, bi: idxOf.get(b) }); victims.push(m)
  })
  if (!parts.length) return
  let nv = 0, ni = 0
  for (const p of parts) { nv += p.g.attributes.position.count; ni += p.g.index.count }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), ix = new Uint32Array(ni)
  let ov = 0, oi = 0
  for (const p of parts) {
    const n = p.g.attributes.position.count
    pos.set(p.g.attributes.position.array, ov * 3); nor.set(p.g.attributes.normal.array, ov * 3)
    for (let i = 0; i < n; i++) { // mesh.userData.mix + geometry 'mixw' → per-vertex blend toward a second colour (belly, patch, stripes)
      const k = (ov + i), t = p.mix && p.w ? p.w.getX(i) : 0, c = p.c, x = p.mix
      col[k * 3] = t ? c.r + (x.r - c.r) * t : c.r; col[k * 3 + 1] = t ? c.g + (x.g - c.g) * t : c.g; col[k * 3 + 2] = t ? c.b + (x.b - c.b) * t : c.b; si[k * 4] = p.bi; sw[k * 4] = 1
    }
    const ia = p.g.index.array; for (let i = 0; i < ia.length; i++) ix[oi + i] = ia[i] + ov
    ov += n; oi += ia.length; p.g.dispose()
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.setIndex(new THREE.BufferAttribute(ix, 1))
  for (const v of victims) { if (idxOf.has(v)) v.visible = false; else v.removeFromParent() } // a mesh that is also a bone (frog lid) stays in the tree, unrendered
  const mesh = new THREE.SkinnedMesh(geo, vcMat); mesh.name = 'body'; mesh.frustumCulled = false
  root.add(mesh); root.updateMatrixWorld(true)
  mesh.bind(new THREE.Skeleton(bones), mesh.matrixWorld)
}

const RB = (w, h, d, r) => G(`rb${w}|${h}|${d}|${r}`, () => roundedBox(w, h, d, 3, r))
const robotEyeTex = new Map()
function robotEyes(expr, blink) {
  const key = expr + '|' + (blink ? 1 : 0)
  let t = robotEyeTex.get(key)
  if (!t) { const c = document.createElement('canvas'); c.width = 256; c.height = 128; drawRobotEyes(c.getContext('2d'), expr, blink); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.shared = true; robotEyeTex.set(key, t) }
  return t
}
/** PLAN 10.14 default mascot: original cute box robot (big rounded head, dark glass visor with glowing pixel eyes, rounded
 *  box body, short limbs, short antenna), whole body in the agent colour. Same joints; 3 meshes (skinned body, visor, eyes). */
function buildRobot(agent, tr, pal, opt, s, list, root, scaleG, hips, torso, head, J) {
  const body = vinyl(pal.fur, list, { roughness: 0.42, clearcoat: 0.5 }), dark = vinyl(shade(pal.fur, 0.62), list), joint = vinyl('#2a2c34', list, { roughness: 0.5 })
  const HW = 0.52, HH = 0.46, HD = 0.46 // head: width (Z) / height / depth (X) — ≈ 55 % of the standing height
  // torso
  torso.add(mesh(RB(0.3, 0.3, 0.34, 0.07), body, 0, 0.17, 0), mesh(RB(0.14, 0.12, 0.2, 0.03), dark, 0.15, 0.17, 0)) // chest plate
  // head
  const neck = grp('neck', 0, DIMS.headY - DIMS.hipY - 0.18, 0); head.position.set(0, 0, 0); neck.add(head); torso.add(neck); J.head = neck
  const headC = grp('headC', 0, HH / 2 - 0.02, 0); head.add(headC)
  headC.add(mesh(RB(HD, HH, HW, 0.09), body, 0, 0, 0))
  for (const sd of [-1, 1]) headC.add(mesh(G('rbEar', () => new THREE.CylinderGeometry(0.05, 0.05, 0.05, 16)).clone().rotateX(Math.PI / 2), dark, -0.02, 0, sd * (HW / 2 + 0.02))) // ear knobs
  const ant = grp('antenna', -0.04, HH / 2, 0); ant.add(mesh(G('ant2', () => new THREE.CylinderGeometry(0.012, 0.012, 0.12, 8)), joint, 0, 0.06, 0))
  const tip = opt.small && agent?.parent && typeof colorOf === 'function' ? colorOf(agent.parent) : shade(pal.fur, 1.25)
  ant.add(mesh(SPH(), vinyl(tip, list, { emissive: tip, emissiveIntensity: opt.small ? 0.5 : 0.15 }), 0, 0.135, 0, 0.035)); headC.add(ant)
  // visor (glossy dark glass, kept separate) + glowing eyes decal on it
  const visorM = new THREE.MeshPhysicalMaterial({ color: '#0d0f16', roughness: 0.12, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }); list.push(visorM)
  const visor = new THREE.Mesh(RB(0.04, HH * 0.62, HW * 0.82, 0.06), visorM); visor.position.set(HD / 2 - 0.005, -0.01, 0); visor.userData.keep = true; headC.add(visor)
  const eyeM = new THREE.MeshBasicMaterial({ map: robotEyes('neutral', false), transparent: true, depthWrite: false, toneMapped: false })
  const eyes = new THREE.Mesh(G('eyePlane', () => new THREE.PlaneGeometry(1, 0.5).rotateY(Math.PI / 2)), eyeM); eyes.scale.set(1, HH * 0.56 / 0.5, HW * 0.76); eyes.position.set(HD / 2 + 0.017, -0.01, 0); eyes.userData.keep = true; eyes.renderOrder = 3; headC.add(eyes)
  // arms, legs (short rounded), no tail/ears
  for (const [side, z] of [['L', -0.19], ['R', 0.19]]) {
    const arm = grp('arm' + side, DIMS.shoulderX, DIMS.shoulderY - DIMS.hipY, z), elbow = grp('elbow' + side, 0, -DIMS.upper, 0), hand = grp('hand' + side, 0, -DIMS.fore, 0)
    arm.add(mesh(SPH(), joint, 0, 0, 0, 0.05), mesh(CAP(0.042, DIMS.upper - 0.03), body, 0, -DIMS.upper / 2, 0))
    elbow.add(mesh(CAP(0.04, DIMS.fore - 0.03), body, 0, -DIMS.fore / 2, 0), mesh(RB(0.07, 0.06, 0.08, 0.025), dark, 0, -DIMS.fore - 0.01, 0))
    elbow.add(hand); arm.add(elbow); torso.add(arm); J['arm' + side] = arm; J['elbow' + side] = elbow; J['hand' + side] = hand
    const leg = grp('leg' + side, 0, 0, z * 0.6), foot = grp('foot' + side, 0, -0.2, 0)
    leg.add(mesh(CAP(0.055, 0.1), body, 0, -0.08, 0), mesh(RB(0.15, 0.06, 0.1, 0.03), dark, 0.025, -0.19, 0))
    leg.add(foot); hips.add(leg); J['leg' + side] = leg; J['foot' + side] = foot
  }
  J.earL = grp('earL'); J.earR = grp('earR'); headC.add(J.earL, J.earR); J.tail = grp('tail', -0.15, 0.08, 0); hips.add(J.tail)
  // head effects as sprites, placed on the box
  const fxSprites = {}
  for (const k of ['sweat', 'vein', 'zzz', 'sparkle', 'gloom', 'rain']) {
    const m = new THREE.SpriteMaterial({ map: fxTexture(k), transparent: true, depthWrite: false, opacity: 0 })
    const spr = new THREE.Sprite(m); spr.scale.setScalar(k === 'zzz' ? 0.32 : k === 'rain' ? 0.38 : 0.2); spr.visible = false
    spr.position.copy(FX_POS[k]).multiply(new THREE.Vector3(HD / 2, HH / 2, HW / 2)); headC.add(spr); fxSprites[k] = spr
  }
  const id = agent?.id
  eyes.onBeforeRender = () => {
    const p = typeof animPose === 'function' && id ? animPose(id) : null, E = typeof ds_EXPR !== 'undefined' ? ds_EXPR[p?.expr] : null
    const want = p?.fx ?? (p?.expr === 'sleep' ? 'zzz' : E?.extra === 'vein' ? 'vein' : E?.extra === 'sparkle' ? 'sparkle' : null)
    for (const k in fxSprites) { const m = fxSprites[k].material; m.opacity += ((k === want ? 1 : 0) - m.opacity) * 0.2; fxSprites[k].visible = m.opacity > 0.02 }
  }
  const bones = [...new Set([scaleG, ...Object.values(J).filter((o) => o !== root), headC, ant])]
  skinRig(root, bones, vinyl('#ffffff', list, { vertexColors: true, roughness: 0.42, clearcoat: 0.5 }))
  let last = ''
  const setExpr = (expr, pose) => {
    expr ??= 'neutral'
    const blink = (pose?.blink ?? 0) > 0.5, key = expr + blink
    if (key === last) return
    last = key; eyeM.map = robotEyes(expr, blink); eyeM.needsUpdate = true
  }
  setExpr('neutral')
  const eyeX0 = eyes.position.z, eyeY0 = eyes.position.y, tint = new THREE.Color()
  /** Animation: glow 0..1 (brightness), x/y −1..1 (glance on the visor), color (e.g. red when blocked). No repaint. */
  const setEyes = (glow = 1, x = 0, y = 0, color) => {
    eyeM.color.copy(tint.set(color ?? '#ffffff')).multiplyScalar(0.35 + 0.65 * Math.max(0, Math.min(1, glow)))
    eyes.position.z = eyeX0 + Math.max(-1, Math.min(1, x)) * HW * 0.1; eyes.position.y = eyeY0 + Math.max(-1, Math.min(1, y)) * HH * 0.08
  }
  return { root, joints: { ...J, antenna: ant }, dims: DIMS, mats: list, headY: (DIMS.headY - 0.18 + HH + 0.18) * s, setExpr, setEyes, species: 'robot' }
}

/**
 * rig = { root, joints, dims, mats, headY, setExpr(expr, pose?) }.
 * joints: root, hips, torso, body(=torso), head, earL, earR, armL, armR, elbowL, elbowR, handL, handR, legL, legR, footL, footR, tail.
 */
export function buildMascot(agent, traits, mats0, opt = {}) {
  const s = MSCALE * (opt.small ? 0.9 : 1), list = [] // PLAN 10.8: subagents sit at their own desks → ×0.9, marked by an antenna in the boss colour
  const tr = traits?.pal ? traits : (typeof mascotTraits === 'function' ? mascotTraits(agent, office?.config?.mascot?.[agent?.id]) : null)
  const sp = tr?.species ?? 'mochi', S = SPECIES?.[sp] ?? { head: [19, 16.5], parts: {}, palette: { fur: '#fcf8f0' } }, pal = tr?.pal ?? S.palette
  const root = grp('root'), scaleG = grp('scale'); scaleG.scale.setScalar(s); root.add(scaleG)
  const hips = grp('hips', 0, DIMS.hipY, 0), torso = grp('torso'), head = grp('head', 0, DIMS.headY - DIMS.hipY - 0.18, 0)
  scaleG.add(hips); hips.add(torso)
  const J = { root, hips, torso, body: torso, head }

  // ---- user image skin: billboard + empty joints ----
  if (opt.skin) {
    const tx = new THREE.Texture(opt.skin); tx.colorSpace = THREE.SRGBColorSpace
    if (opt.skin.complete && opt.skin.naturalWidth) tx.needsUpdate = true; else opt.skin.addEventListener('load', () => { tx.needsUpdate = true }, { once: true })
    const m = new THREE.SpriteMaterial({ map: tx, transparent: true, alphaTest: 0.05 }); list.push(m)
    const ar = opt.skin.naturalWidth && opt.skin.naturalHeight ? opt.skin.naturalWidth / opt.skin.naturalHeight : 1
    const spr = new THREE.Sprite(m); spr.center.set(0.5, 0); spr.scale.set(1.05 * ar, 1.05, 1); scaleG.add(spr)
    // empty joints wired exactly like a normal rig (IK walks parents: every joint must hang in the tree)
    const neck = grp('neck', 0, DIMS.headY - DIMS.hipY - 0.18, 0); neck.add(head); torso.add(neck); J.head = neck
    for (const [side, z] of [['L', -0.17], ['R', 0.17]]) {
      const arm = grp('arm' + side, DIMS.shoulderX, DIMS.shoulderY - DIMS.hipY, z), elbow = grp('elbow' + side, 0, -DIMS.upper, 0), hand = grp('hand' + side, 0, -DIMS.fore, 0)
      elbow.add(hand); arm.add(elbow); torso.add(arm); J['arm' + side] = arm; J['elbow' + side] = elbow; J['hand' + side] = hand
      const leg = grp('leg' + side, 0, 0, z * 0.55), foot = grp('foot' + side, 0, -0.2, 0); leg.add(foot); hips.add(leg); J['leg' + side] = leg; J['foot' + side] = foot
      const ear = grp('ear' + side, 0, 0.3, z); head.add(ear); J['ear' + side] = ear
    }
    J.tail = grp('tail', -0.17, 0.08, 0); hips.add(J.tail)
    return { root, joints: J, dims: DIMS, mats: list, headY: 1.12 * s, setExpr() {} }
  }

  if (S.robot) return buildRobot(agent, tr, pal, opt, s, list, root, scaleG, hips, torso, head, J)
  const mats = {
    fur: vinyl(pal.fur, list), shade: vinyl(pal.shade, list), belly: vinyl(pal.belly ?? pal.fur, list, { roughness: 0.55 }),
    paw: vinyl(pal.paw ?? pal.fur, list), muzzle: vinyl(pal.muzzle ?? pal.fur, list, { roughness: 0.4 }),
    patch: vinyl(pal.patch ?? '#222', list, { roughness: 0.6 }), ear: vinyl(pal.inner ?? pal.shade, list),
    collar: vinyl(tr?.colors?.top ?? '#9b6bff', list, { roughness: 0.35, clearcoat: 0.6 }),
  }
  const [hrx, hry] = S.head, rx = hrx * U, ry = hry * U, rd = rx * 0.92

  // ---- torso: chubby body, belly, collar by agentType ----
  // vòng 0.9: one egg body (belly baked as a soft vertex-colour oval), shoulders a bit wider; the head sinks into it and the
  // collar hugs the seam, so head + body read as one toy instead of a ball on a stick
  const bodyM = mesh(BODY(), mats.fur, 0, 0.17, 0, 0.215, 0.21, 0.225); bodyM.userData.mix = new THREE.Color(pal.belly ?? pal.fur); torso.add(bodyM)
  const CY = 0.315, CR = 0.158 // collar ring at the head/body crease
  const collar = new THREE.Mesh(G('torus2', () => new THREE.TorusGeometry(CR, 0.02, 8, 24)), mats.collar); collar.position.y = CY; collar.rotation.x = Math.PI / 2; collar.scale.set(1, 1.08, 1); torso.add(collar)
  const type = tr?.type, TX = CR + 0.012
  if (type === 'claude') { const b = mesh(CONE(0.07, 0.11), mats.collar, TX, CY - 0.06, 0); b.rotation.z = Math.PI; b.scale.set(0.35, 1, 1); torso.add(b) }
  else if (type === 'codex') for (const sd of [-1, 1]) { const b = mesh(CONE(0.045, 0.09), mats.collar, TX, CY - 0.01, sd * 0.045); b.rotation.x = sd * Math.PI / 2; b.scale.set(0.5, 1, 1); torso.add(b) }
  else if (type === 'gemini') torso.add(mesh(SPH(), vinyl('#f2c84b', list, { metalness: 0.6, roughness: 0.3 }), TX, CY - 0.045, 0, 0.012, 0.035, 0.035))
  else { const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 0.06), mats.collar); t2.position.set(TX - 0.01, CY - 0.06, 0.05); torso.add(t2) }

  // ---- head: volume + face decal + species parts ----
  const neck = grp('neck', 0, DIMS.headY - DIMS.hipY - 0.18, 0) // pivot ≈ chin
  head.position.set(0, 0, 0); neck.add(head); torso.add(neck); J.head = neck
  const headC = grp('headC', 0, ry * HS, 0); head.add(headC)
  const F3 = FACE3D[sp] ?? {}, SH = shapeOf(sp, F3), shK = F3.shape || F3.taper ? sp : 'plain'
  const surf = (x, y, z, out = 0) => { const v = shapePt(new THREE.Vector3(x, y, z).normalize(), SH); v.multiplyScalar(1 + out); return v.set(v.x * rd, v.y * ry, v.z * rx) } // head-surface point along a direction
  const headM = mesh(HEAD(SH, shK), mats.fur, 0, 0, 0, rd, ry, rx); if (SH.patch) headM.userData.mix = new THREE.Color(pal.patch); headC.add(headM)
  const faceMat = new THREE.MeshPhysicalMaterial({ transparent: true, alphaTest: 0.35, roughness: 0.48, clearcoat: 0.35, clearcoatRoughness: 0.45, sheen: 0.25, sheenRoughness: 0.6, sheenColor: '#ffffff', polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }) // same finish as the vinyl; not in rig.mats: engine toggles transparency there
  const face = mesh(FACE(SH, shK), faceMat, 0, 0, 0, rd, ry, rx); face.renderOrder = 2; face.userData.noShadow = true; headC.add(face)
  // ---- 3D facial forms ----
  const glossy = (c) => vinyl(c, list, { roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 })
  let mouthMat = null, scream = null
  if (F3.muzzle) {
    const [mx, my, sx, sy, sz] = F3.muzzle, mz = mesh(SPH(), mats.muzzle, rd * mx, ry * my, 0, sx, sy, sz); headC.add(mz)
    mouthMat = new THREE.MeshStandardMaterial({ transparent: true, alphaTest: 0.35, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false })
    const md = mesh(FACE({}, 'plain'), mouthMat, rd * mx, ry * my, 0, sx, sy, sz); md.renderOrder = 2; md.userData.noShadow = true; headC.add(md)
    headC.add(mesh(SPH(), glossy(F3.nose), rd * mx + sx * 0.92, ry * my + sy * 0.55, 0, 0.03, 0.024, 0.04))
  }
  if (F3.noseAt) { const n = surf(F3.noseAt[0], F3.noseAt[1], 0); headC.add(mesh(SPH(), glossy(F3.nose), n.x - 0.006, n.y, 0, 0.016, 0.013, 0.024)) } // small glossy nose sitting on the muzzle mound
  if (F3.jowls) for (const sd of [-1, 1]) headC.add(mesh(SPH(), mats.fur, rd * 0.6, -ry * 0.46, sd * rx * 0.42, 0.085, 0.075, 0.095))
  if (F3.cheeks3d) for (const sd of [-1, 1]) headC.add(mesh(SPH(), vinyl(new THREE.Color(pal.fur).lerp(new THREE.Color('#fff1dc'), 0.25), list), rd * 0.6, -ry * 0.36, sd * rx * 0.46, 0.1, 0.085, 0.115))
  if (F3.eyes3d) for (const sd of [-1, 1]) { // huge wet bulging eyes, set far apart, pupils diverging
    const e = grp('eye3d', rd * 0.6, ry * 0.12, sd * rx * 0.6)
    e.add(mesh(SPH(), glossy('#efe2d2'), 0, 0, 0, 0.095, 0.112, 0.112), mesh(SPH(), glossy('#1c110b'), 0.045, 0.0, sd * 0.02, 0.064, 0.094, 0.09), mesh(SPH(), glossy('#ffffff'), 0.1, 0.04, -0.012, 0.01, 0.022, 0.022))
    headC.add(e)
  }
  if (F3.screamMouth) { // tall dark mouth cavity, pink tongue, two small fangs
    // vòng 0.9: set into the face (front only ~1 cm proud), top just under the nose, bottom above the collar
    const m0 = surf(1, -0.36, 0); scream = grp('scream', m0.x - 0.045, m0.y, 0)
    scream.add(mesh(SPH(), vinyl('#f2b5bf', list, { roughness: 0.5 }), 0, 0, 0, 0.055, 0.125, 0.1)) // lips
    scream.add(mesh(SPH(), vinyl('#2e0a12', list, { roughness: 0.9, clearcoat: 0 }), 0.012, -0.004, 0, 0.05, 0.11, 0.084))
    scream.add(mesh(SPH(), vinyl('#f07a8c', list, { roughness: 0.35, clearcoat: 0.5 }), 0.03, -0.06, 0, 0.035, 0.045, 0.062))
    for (const sd of [-1, 1]) { const f = mesh(CONE(0.013, 0.04), vinyl('#ffffff', list), 0.045, 0.085, sd * 0.045); f.rotation.z = Math.PI; scream.add(f) }
    headC.add(scream)
  }
  if (S.mark === 'patch' && !SH.patch) { const cap = new THREE.Mesh(G('capTop', () => new THREE.SphereGeometry(1.02, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.27)), mats.patch); cap.scale.set(rd, ry, rx); cap.rotation.z = -0.1; headC.add(cap) }
  if (S.mark === 'tuft') { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0, ry * 0.95, 0), new THREE.Vector3(0.03, ry * 1.25, 0), new THREE.Vector3(0.08, ry * 1.3, 0), new THREE.Vector3(0.07, ry * 1.18, 0)]); headC.add(new THREE.Mesh(new THREE.TubeGeometry(c, 12, 0.014, 8), mats.shade)) }
  if (S.snout) { // pig: short upturned snout + nostrils
    const sn = new THREE.Mesh(G('snout', () => new THREE.CylinderGeometry(0.075, 0.08, 0.07, 28)), mats.muzzle); sn.rotation.z = Math.PI / 2; sn.position.set(rd * 0.93, -ry * 0.18, 0); sn.scale.set(1, 1, 0.82); headC.add(sn)
    for (const sd of [-1, 1]) headC.add(mesh(SPH(), vinyl('#7a3442', list, { roughness: 0.8 }), rd * 0.93 + 0.036, -ry * 0.18, sd * 0.026, 0.006, 0.02, 0.012))
  }
  let shades = null
  if (S.shades) { // round black lenses, thin bronze rims
    shades = grp('shades')
    const lensM = vinyl('#111014', list, { roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 }), rimM = vinyl('#b8894a', list, { metalness: 0.9, roughness: 0.25 })
    for (const sd of [-1, 1]) {
      const z = sd * 7.2 * U, LR = 0.088, l = new THREE.Mesh(G('lensB', () => new THREE.CylinderGeometry(0.088, 0.088, 0.014, 36)), lensM); l.rotation.z = Math.PI / 2; l.position.set(-rd * (1 - Math.sqrt(1 - (z / rx) ** 2)), 0, z); l.rotation.y = -sd * Math.asin(Math.min(0.9, z / rx))
      const r = new THREE.Mesh(G('rimB', () => new THREE.TorusGeometry(0.09, 0.005, 8, 40)), rimM); r.rotation.y = Math.PI / 2 - sd * Math.asin(Math.min(0.9, z / rx)); r.position.set(l.position.x + 0.004, 0, z)
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, rd * 0.95, 6), rimM); arm.rotation.z = Math.PI / 2; arm.position.set(l.position.x - rd * 0.5, 0.01, z + sd * LR * 0.95); shades.add(l, r, arm)
    }
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 6), rimM); bridge.rotation.x = Math.PI / 2; bridge.position.set(0.01, 0.01, 0); shades.add(bridge)
    shades.position.set(rd * 1.01, 5 * U, 0); headC.add(shades)
  }
  let frogEyes = null
  if (sp === 'frog') { // 3D eye domes with heavy lids
    frogEyes = []
    const white = vinyl('#fbf8f0', list, { roughness: 0.2, clearcoat: 1 }), pupil = vinyl('#16120f', list, { roughness: 0.1, clearcoat: 1 })
    for (const sd of [-1, 1]) {
      const d = grp('dome', rd * 0.35, ry * 0.78, sd * 0.11)
      d.add(mesh(SPH(), mats.fur, 0, 0, 0, 0.085), mesh(SPH(), white, 0.045, 0.005, 0, 0.055), mesh(SPH(), pupil, 0.088, 0.0, 0, 0.018, 0.03, 0.03))
      const lid = new THREE.Mesh(G('lid', () => new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)), mats.fur); lid.scale.setScalar(0.09); lid.rotation.z = -0.55; d.add(lid)
      d.userData.lid = lid; headC.add(d); frogEyes.push(d)
    }
  }
  if (opt.small) { // subagent badge: antenna + ball in the boss's colour
    const boss = agent?.parent && typeof colorOf === 'function' ? colorOf(agent.parent) : '#ffd400'
    const st = new THREE.Mesh(G('ant', () => new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6)), vinyl('#2a2b33', list)); st.position.set(-0.02, ry + 0.07, 0)
    const ball = mesh(SPH(), vinyl(boss, list, { emissive: boss, emissiveIntensity: 0.35, clearcoat: 1 }), -0.02, ry + 0.17, 0, 0.035)
    headC.add(st, ball)
  }
  let earL, earR
  if (F3.batEars || F3.longEars) {
    const out = []
    for (const sd of [-1, 1]) {
      const e = grp(sd < 0 ? 'earL' : 'earR')
      if (F3.batEars) { // very big, round-tipped, splayed sideways
        e.position.set(-0.02, ry * 0.45, sd * rx * 0.72); e.rotation.x = sd * 1.12
        e.add(mesh(SPH(), mats.fur, 0, 0.16, 0, 0.028, 0.2, 0.135), mesh(SPH(), vinyl(pal.inner, list, { roughness: 0.55 }), 0.014, 0.16, 0, 0.012, 0.16, 0.1))
      } else { // long floppy ears hanging beside the cheeks
        e.position.set(-0.02, ry * 0.62, sd * rx * 0.97); e.rotation.x = sd * 0.2
        e.add(mesh(CAP(0.09, 0.3), mats.ear, 0, -0.22, 0, 0.38, 1, 1))
      }
      headC.add(e); out.push(e)
    }
    ;[earL, earR] = out
  } else [earL, earR] = ears(sp, pal, rx, ry, mats, list, headC, SH, rd)
  J.earL = earL; J.earR = earR
  const lod = [], nAcc = headC.children.length, tAcc = torso.children.length // small details hidden when the head is tiny on screen
  // personality accessories on non-meme species (bear/mochi/beaver/frog/blob)
  const P = typeof ds_PBY !== 'undefined' ? ds_PBY.get(tr?.personality) : null
  if (!S.real && P?.accent === 'headband') { const hb = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 48), vinyl('#e0533d', list)); hb.rotation.x = Math.PI / 2; hb.scale.set(rd * 0.93, rx * 0.93, 0.6); hb.position.y = ry * 0.36; headC.add(hb) }
  if (!S.real && P?.accent === 'bigglasses') for (const sd of [-1, 1]) { const r = new THREE.Mesh(G('gl', () => new THREE.TorusGeometry(0.06, 0.008, 8, 32)), vinyl('#2a2a30', list)); r.rotation.y = Math.PI / 2; r.position.set(rd * 0.97, -0.02, sd * 0.09); headC.add(r) }
  if (!S.real && P?.accent === 'sprout') { const st = grp('sprout', 0, ry, 0); for (const sd of [-1, 1]) { const l = mesh(SPH(), vinyl('#7cc47a', list), 0, 0.05, sd * 0.03, 0.012, 0.025, 0.04); l.rotation.x = sd * 0.6; st.add(l) } headC.add(st) }
  const acc = tr?.acc
  if (acc === 'glasses' && !S.shades && sp !== 'frog') {
    const gm = vinyl('#23232a', list, { roughness: 0.3, metalness: 0.4 })
    for (const sd of [-1, 1]) { const r = new THREE.Mesh(G('gl2', () => new THREE.TorusGeometry(0.052, 0.007, 8, 32)), gm); r.rotation.y = Math.PI / 2 - sd * 0.42; r.position.set(rd * 0.9, -0.015, sd * rx * 0.34); headC.add(r) }
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, rx * 0.26, 6), gm); br.rotation.x = Math.PI / 2; br.position.set(rd * 0.98, -0.005, 0); headC.add(br)
  } else if (acc === 'scarf') {
    const sm = vinyl(new THREE.Color(tr?.colors?.top ?? '#e0533d').lerp(new THREE.Color('#ffffff'), 0.25), list, { roughness: 0.9, clearcoat: 0 })
    const ring = new THREE.Mesh(G('scarf', () => new THREE.TorusGeometry(0.15, 0.045, 12, 32)), sm); ring.rotation.x = Math.PI / 2; ring.position.y = 0.34; torso.add(ring)
    const tailS = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.07), sm); tailS.position.set(0.13, 0.25, 0.07); tailS.rotation.z = 0.15; torso.add(tailS)
  }
  if (acc === 'headphones') { const band = new THREE.Mesh(new THREE.TorusGeometry(rx * 1.05, 0.016, 8, 32, Math.PI), vinyl('#2b2d36', list)); band.rotation.y = Math.PI / 2; band.position.y = 0.02; headC.add(band); for (const sd of [-1, 1]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 24), mats.collar); cup.rotation.x = Math.PI / 2; cup.position.set(0, -0.01, sd * rx * 1.02); headC.add(cup) } }
  else if (acc === 'cap') { // big-eared species: narrower crown sitting between the ears (ears stay outside)
    const bigEars = S.parts?.ears === 'up' || F3.batEars, kz = bigEars ? 0.62 : 1, kTh = bigEars ? 0.33 : 0.42
    const c = new THREE.Mesh(G('capH' + kTh, () => new THREE.SphereGeometry(1.04, 28, 12, 0, Math.PI * 2, 0, Math.PI * kTh)), mats.collar); c.scale.set(rd * (bigEars ? 0.8 : 1), ry, rx * kz); headC.add(c)
    headC.add(mesh(SPH(), mats.collar, rd * 0.72, ry * (bigEars ? 0.62 : 0.45), 0, 0.12, 0.012, 0.14 * kz))
  }

  lod.push(...headC.children.slice(nAcc), ...torso.children.slice(tAcc)) // accessories (glasses, cap, scarf, headphones, sprout…)
  // ---- arms (shoulder → elbow → hand), legs, tail ----
  for (const [side, z] of [['L', -0.17], ['R', 0.17]]) {
    const arm = grp('arm' + side, DIMS.shoulderX, DIMS.shoulderY - DIMS.hipY, z), elbow = grp('elbow' + side, 0, -DIMS.upper, 0), hand = grp('hand' + side, 0, -DIMS.fore, 0)
    arm.add(mesh(CAP(0.05, DIMS.upper - 0.03), mats.fur, 0, -DIMS.upper / 2, 0))
    const eb = mesh(SPH(), mats.fur, 0, 0, 0, 0.05); lod.push(eb)
    elbow.add(eb, mesh(CAP(0.046, DIMS.fore - 0.03), mats.fur, 0, -DIMS.fore / 2, 0)) // round elbow
    hand.add(mesh(SPH(), mats.paw, 0, -0.01, 0, 0.055, 0.05, 0.055))
    elbow.add(hand); arm.add(elbow); torso.add(arm)
    J['arm' + side] = arm; J['elbow' + side] = elbow; J['hand' + side] = hand
    const leg = grp('leg' + side, 0, 0, z * 0.55), foot = grp('foot' + side, 0, -0.2, 0)
    leg.add(mesh(CAP(0.06, 0.1), mats.fur, 0, -0.08, 0))
    foot.add(mesh(SPH(), mats.paw, 0.03, 0.02, 0, 0.085, 0.05, 0.07))
    leg.add(foot); hips.add(leg)
    J['leg' + side] = leg; J['foot' + side] = foot
  }
  J.tail = tail(sp, pal, mats, list); hips.add(J.tail); lod.push(J.tail)

  // ---- head effects (sweat / vein / zzz / sparkle / gloom / rain) as sprites on the head, driven by animPose(id) ----
  const fxSprites = {}
  for (const k of ['sweat', 'vein', 'zzz', 'sparkle', 'gloom', 'rain']) {
    const m = new THREE.SpriteMaterial({ map: fxTexture(k), transparent: true, depthWrite: false, opacity: 0 }) // own opacity: kept out of rig.mats
    const spr = new THREE.Sprite(m); spr.scale.setScalar(k === 'zzz' ? 0.32 : k === 'rain' ? 0.38 : k === 'gloom' ? 0.3 : 0.2); spr.renderOrder = 5
    spr.position.copy(FX_POS[k]).multiply(new THREE.Vector3(rd, ry, rx)); spr.visible = false; headC.add(spr); fxSprites[k] = spr
  }
  const id = agent?.id
  // driven from the face decal (always drawn); inactive sprites stay invisible so GTAO's override pass ignores them
  const _v = new THREE.Vector3(), _sz = new THREE.Vector2()
  face.onBeforeRender = (renderer, _s, camera) => {
    // LOD: projected head radius in px; below ~14 px hide small parts (cheap, no geometry swap)
    face.getWorldPosition(_v); const dist = _v.distanceTo(camera.position) || 1
    const px = camera.isPerspectiveCamera ? rx * s / (dist * Math.tan(camera.fov * Math.PI / 360)) * renderer.getSize(_sz).y / 2 : 99
    const far = px < 14
    if (far !== face.userData.far) { face.userData.far = far; for (const o of lod) if (o.isObject3D && o.parent) o.scale.setScalar(far ? 1e-4 : 1) } // skinned bones: hide by scale
    const p = typeof animPose === 'function' && id ? animPose(id) : null, now = performance.now()
    const E = typeof ds_EXPR !== 'undefined' ? ds_EXPR[p?.expr] : null
    const want = p?.fx ?? (p?.expr === 'sleep' ? 'zzz' : E?.extra === 'vein' ? 'vein' : E?.extra === 'sparkle' ? 'sparkle' : null)
    for (const k in fxSprites) {
      const spr = fxSprites[k], on = k === want, m = spr.material
      m.opacity += ((on ? 1 : 0) - m.opacity) * 0.2
      spr.visible = m.opacity > 0.02
      const base = FX_POS[k]
      if (k === 'sweat') spr.position.y = (base.y - ((now / 900) % 1) * 0.4) * ry
      if (k === 'zzz') { const q = (now / 1600) % 1; spr.position.y = (base.y + q * 0.5) * ry; m.opacity *= on ? 1 - q * 0.6 : 1 }
      if (k === 'vein') spr.scale.setScalar(0.2 * (1 + Math.sin(now / 110) * 0.12))
      if (k === 'sparkle') m.rotation = now / 600
    }
  }

  // ---- expression: face texture (cached by species + personality + expr + blink + look) ----
  let lastKey = ''
  const setExpr = (expr, pose) => {
    expr ??= P?.idleExpr ?? 'neutral'
    const blink = (pose?.blink ?? 0) > 0.5 ? 'closed' : null
    const lk = typeof pose?.look === 'string' ? pose.look : ''
    const key = sp + pal.fur + '|' + (tr?.personality ?? '') + '|' + expr + '|' + (blink ?? '') + '|' + lk
    if (key === lastKey) return
    lastKey = key
    const fo = { personality: tr?.personality, pal, eyesOver: blink, look: lk || null, part: mouthMat ? 'upper' : undefined, no3dEyes: !!F3.eyes3d, skipScream: !!scream }
    faceMat.map = faceTexture(key + '|' + (fo.part ?? '') + (fo.no3dEyes ? 'E' : ''), (ctx) => drawFace(ctx, sp, expr, 0, fo)); faceMat.needsUpdate = true
    if (mouthMat) { mouthMat.map = faceTexture(key + '|mouth', (ctx) => drawFace(ctx, sp, expr, 0, { ...fo, part: 'mouth' })); mouthMat.needsUpdate = true }
    if (scream) { const on = resolveMouth(sp, expr, tr?.personality) === 'scream'; scream.scale.setScalar(on ? 1 : 1e-4); headC.rotation.z = on ? 0.16 : 0 } // bone: hide by scale
    const eyesNeeded = ['shock', 'cry', 'rage', 'sleep'].includes(expr)
    if (shades) { shades.position.set(eyesNeeded ? rd * 0.8 : rd * 1.01, eyesNeeded ? ry * 0.72 : 5 * U, 0); shades.rotation.z = eyesNeeded ? 0.55 : 0 }
    if (frogEyes) for (const d of frogEyes) d.userData.lid.rotation.z = blink || expr === 'sleep' ? -1.4 : expr === 'shock' ? 0.2 : expr === 'happy' || expr === 'laugh' ? -1.1 : -0.55
  }
  // ---- merge (PLAN 10.10 perf): hands fold into forearms, feet into legs, then one vertex-coloured mesh per joint ----
  for (const sd of ['L', 'R']) {
    for (const m of [...J['hand' + sd].children]) if (m.isMesh) J['elbow' + sd].attach(m)
    for (const m of [...J['foot' + sd].children]) if (m.isMesh) J['leg' + sd].attach(m)
  }
  const vcM = vinyl('#ffffff', list, { vertexColors: true })
  const bones = [...new Set([scaleG, ...Object.values(J).filter((o) => o !== root), headC, shades, scream, ...(frogEyes ?? []), ...(frogEyes ?? []).map((d) => d.userData.lid)].filter(Boolean))]
  skinRig(root, bones, vcM)
  setExpr(tr?.personality && P ? P.idleExpr : 'neutral')
  return { root, joints: J, dims: DIMS, mats: list, headY: (DIMS.headY - 0.18 + ry * (HS + 1) + (S.parts.ears === 'up' ? 0.12 : 0.04)) * s, setExpr, species: sp }
}
if (typeof window !== "undefined") window.__dsBuildMascot = buildMascot // used by dev/out/design7-species.js
