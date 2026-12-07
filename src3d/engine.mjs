// Chủ sở hữu: Feature-Agent. Renderer Three.js (PLAN 10): camera phối cảnh góc 3/4 như ảnh thiết kế, hậu kỳ (GTAO + bloom + output),
// bậc chất lượng tự động, chiếu toạ độ cho overlay 2D, pick, đồng bộ scene graph theo L (tạo/cập nhật/huỷ theo id).
// Toạ độ: ô (x, y) → THREE (X = x, Z = y), Y lên, 1 ô = 1 đơn vị.
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { FXAAPass } from 'three/examples/jsm/postprocessing/FXAAPass.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { makeMaterials } from './materials.mjs'
import { buildRoom, buildItem } from './furniture.mjs'
import { buildMascot } from './mascot.mjs'
import { applyPose } from './rig.mjs'
import { updateFx } from './fx3d.mjs'
import { setupLighting, updateLighting } from './lighting.mjs'

let R = null // { renderer, scene, camera, composer, passes, ... }
// Camera like the reference render: from the front corner (+X,+Z), azimuth 45°, tilt ~32°, narrow-ish perspective
// (far walls flatter, near glass edges steeper). Calibration knobs: ELEV, FOV.
const ELEV = THREE.MathUtils.degToRad(32), FOV = 19 // PLAN 10.17: narrower lens, less perspective distortion (camera backs off)
// DIR = from the look-at point toward the camera. Yaw (around Y) is a view setting: 45° = the default front corner.
const YAW0 = Math.PI / 4
const dirFor = (yaw, out = new THREE.Vector3()) => out.set(Math.cos(ELEV) * Math.cos(yaw), Math.sin(ELEV), Math.cos(ELEV) * Math.sin(yaw))
const DIR = dirFor(YAW0) // default view (thumbnails, curtainSide) — never rotated
const camDir = DIR.clone()
let yawNow = YAW0, yawFrom = YAW0, yawTo = YAW0, yawT0 = 0, yawDur = 0
/** View yaw in radians (default π/4). animate: ease over ~350 ms. Not saved to the file. */
export function setYaw(rad, animate = true) {
  yawFrom = yawNow; yawTo = rad; yawT0 = performance.now(); yawDur = animate ? 350 : 0
  if (!animate) yawNow = rad
}
export const getYaw = () => yawTo
function stepYaw() {
  if (yawNow === yawTo) return
  const k = yawDur ? Math.min(1, (performance.now() - yawT0) / yawDur) : 1, e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2
  yawNow = k >= 1 ? yawTo : yawFrom + (yawTo - yawFrom) * e
}

export const tileTo3 = (x, y, z = 0) => new THREE.Vector3(x, z, y)
/** Screen-right direction in tile coords (x, y) for the default camera — 10.13 curtainSide. */
export const screenRight = () => ({ x: DIR.z, y: -DIR.x }) // right = forward × up, forward = −DIR → (DIR.z, −DIR.x) in tile (x, y)

/** Creates the WebGL2 canvas under `overlay` (the 2D canvas). Returns false when WebGL2 is unavailable. */
export function init(overlay) {
  if (window.O3D_DISABLE) return false
  const canvas = document.createElement('canvas')
  canvas.id = 'c3d'
  canvas.setAttribute('aria-hidden', 'true')
  overlay.parentNode.insertBefore(canvas, overlay)
  let renderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' }) // the composer renders into its own MSAA targets: a multisampled default framebuffer is only wasted memory + a slower context
    if (!renderer.capabilities.isWebGL2) throw new Error('no WebGL2')
  } catch (e) {
    console.warn('3D tắt, dùng 2D:', e?.message ?? e)
    renderer?.dispose(); canvas.remove()
    return false
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.1
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false // re-rendered only when layout or a shadow-casting light changes (markShadows)
  renderer.info.autoReset = false // count draw calls over all composer passes
  // getProgramInfoLog after every link blocks until the driver finished compiling (the multi-second stalls seen in
  // profiles); only check when debugging with ?O3D_DEBUG
  renderer.debug.checkShaderErrors = !!window.O3D_DEBUG
  renderer.setClearColor(0x000000, 0) // transparent: the canvas' CSS night gradient shows through

  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0, 0.1, 100, { size: +(window.O3D_ENV ?? 64) }).texture
  scene.environmentIntensity = 0.35
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 600)

  const composer = new EffectComposer(renderer)
  const render = new RenderPass(scene, camera)
  // GTAO re-renders the scene for depth/normals: it uses its own camera that sees layer 0 only, and people live on
  // layer 1 (they get contact blobs instead) — saves one draw per mascot part
  camera.layers.enable(1)
  const aoCam = new THREE.PerspectiveCamera()
  const ao = new GTAOPass(scene, aoCam, 16, 16)
  const bloom = new UnrealBloomPass(new THREE.Vector2(16, 16), 0.35, 0.4, 0.85)
  const out = new OutputPass()
  // PLAN 10.10: AO and bloom work at reduced resolution (upsampled when blended) — the big GPU savers
  const aoSize = ao.setSize.bind(ao), bloomSize = bloom.setSize.bind(bloom)
  ao.setSize = (w, h) => aoSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)))
  bloom.setSize = (w, h) => bloomSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)))
  // light grading after tone mapping (sRGB): contrast, saturation, faint vignette — O3D.setLook
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, contrast: { value: 1.06 }, saturation: { value: 1.04 }, vignette: { value: 0.18 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float contrast, saturation, vignette; varying vec2 vUv;
      void main(){ vec4 c = texture2D(tDiffuse, vUv); vec3 col = (c.rgb - 0.5) * contrast + 0.5;
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = mix(vec3(l), col, saturation);
        vec2 d = vUv - 0.5; col *= 1.0 - vignette * smoothstep(0.35, 0.85, length(d) * 1.4);
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), c.a); }`,
  })
  // SMAA dropped: its lookup textures add ~75 KB and push editor/index.html past the 1,2 MB cap → bậc 2 dùng MSAA 2×
  const fxaa = new FXAAPass()
  composer.addPass(render); composer.addPass(ao); composer.addPass(bloom); composer.addPass(out); composer.addPass(grade)
  composer.addPass(fxaa)

  const world = new THREE.Group(), people = new THREE.Group(), inst = new THREE.Group()
  scene.add(world, people, inst)
  // people don't render into the (static) shadow map; each gets a soft contact blob instead
  const blobTex = new THREE.CanvasTexture((() => {
    const c = document.createElement('canvas'); c.width = c.height = 64
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 31)
    gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64)
    return c
  })())
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false })
  const blobGeo = new THREE.PlaneGeometry(0.8, 0.8).rotateX(-Math.PI / 2)
  R = {
    renderer, scene, camera, composer, ao, bloom, grade, fxaa, canvas, world, people, inst, merged: new THREE.Group(), pr: 0, blobMat, blobGeo, shadowKey: '', fitKey: '', fitD: 30,
    lights: setupLighting(scene),
    rooms: new Map(), items: new Map(), rigs: new Map(), rigFail: new Map(), rigErr: new Set(), ph: {}, cst: { scene: 'đang', rigOk: 0, rigTimeout: 0, rigErr: 0 }, rigBuilds: new Map(), srcOf: new Map(), instOf: new Map(), lastEvent: '', texQ: [], texSeen: new Set(), warmQ: null, ver: -1, themeKey: '', mats: null,
    W: 0, H: 0, dpr: 1, S: 1, cx: 0, cy: 0, panX: 0, panY: 0,
    quality: Number.isFinite(window.O3D_QUALITY) ? window.O3D_QUALITY : 3, forced: Number.isFinite(window.O3D_QUALITY),
    msEma: 0, slow: 0, fast: 0, ray: (() => { const r = new THREE.Raycaster(); r.layers.enableAll(); return r })(), aoCam, v: new THREE.Vector3(), plane: new THREE.Plane(),
  }
  scene.add(R.merged)
  R.boot = { init: performance.now(), first: null, full: null }
  if (Number.isFinite(window.O3D_YAW)) setYaw(THREE.MathUtils.degToRad(window.O3D_YAW), false) // dev/shot.mjs YAW=deg
  // compileAsync only helps with KHR_parallel_shader_compile; without it three polls a blocking link check every
  // 10 ms (starves frames, e.g. SwiftShader) — then just compile synchronously when first drawn
  R.parallel = !!renderer.extensions.get('KHR_parallel_shader_compile')
  applyQuality()
  return true
}

/** Look (PLAN 10.10): { exposure, contrast, saturation, vignette } — Animation sets day/night values. */
export function setLook(look = {}) {
  if (!R) return
  if (look.exposure != null) R.renderer.toneMappingExposure = look.exposure
  for (const k of ['contrast', 'saturation', 'vignette']) if (look[k] != null) R.grade.uniforms[k].value = look[k]
  if (look.bloomThreshold != null) R.bloom.threshold = look.bloomThreshold
  if (look.bloomStrength != null) R.bloom.strength = look.bloomStrength
  if (look.bloomRadius != null) R.bloom.radius = look.bloomRadius
  if (look.lightLevel != null) R.lightOverride = look.lightLevel
}
/** 0 = full day … 1 = night (PLAN 10.11). Animation may pin it via setLook({ lightLevel }); otherwise theme.light
 *  ('day' | 'night'), or for 'auto' the local hour: day 7–17 h, ramps 6–7 h and 17–19 h. */
export function lightLevel() {
  if (R?.lightOverride != null) return R.lightOverride
  const mode = R?.theme?.light ?? 'night'
  if (mode === 'day') return 0
  if (mode === 'night') return 1
  const h = new Date().getHours() + new Date().getMinutes() / 60
  return h >= 7 && h < 17 ? 0 : h >= 17 && h < 19 ? (h - 17) / 2 : h >= 6 && h < 7 ? 7 - h : 1
}
/** Pixel ratio cap per tier (PLAN 10.10): 1,5 / 1,25 / 1. */
const prCap = (q) => (q >= 3 ? 1.5 : q === 2 ? 1.25 : 1)
function applySize() {
  const pr = Math.min(R.dpr, prCap(R.quality)) * (R.boot?.done ? 1 : 0.5) // cold start: quarter of the pixels until the scene is complete
  R.pr = pr
  R.renderer.setPixelRatio(pr); R.renderer.setSize(R.W, R.H, false)
  R.composer.setPixelRatio(pr); R.composer.setSize(R.W, R.H)
}

/** 3 = AO + bloom + MSAA 4× + shadow 2048; 2 = no AO, MSAA 2×, shadow 1024; 1 = FXAA, shadow 1024; 0 = no bloom, no shadows. */
function applyQuality() {
  const q = R.quality
  const booting = R.boot?.started && !R.boot.done
  R.ao.enabled = q >= 3 && !booting
  R.bloom.enabled = q >= 1 && !booting
  if (booting) R.boot.fx = [q >= 1 && R.bloom, q >= 3 && R.ao].filter(Boolean)
  R.fxaa.enabled = q <= 1
  const samples = q >= 3 ? 4 : q === 2 ? 2 : 0
  for (const rt of [R.composer.renderTarget1, R.composer.renderTarget2]) if (rt.samples !== samples) { rt.samples = samples; rt.dispose() }
  if (R.W) applySize()
  R.renderer.shadowMap.enabled = q >= 1
  const size = q >= 3 ? 2048 : 1024
  const sh = R.lights?.moon?.shadow
  if (sh && sh.mapSize.x !== size) { sh.mapSize.set(size, size); sh.map?.dispose(); sh.map = null }
  R.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true }) // shadow on/off recompiles
  markShadows()
}
/** Ask for one shadow-map refresh (Animation: call after moving a shadow-casting object, e.g. a bouncing desk). */
export function markShadows() { if (R) R.renderer.shadowMap.needsUpdate = true }
/** Refresh shadows when any shadow-casting light moved/re-aimed (cheap per-frame key). */
function checkLights() {
  let k = ''
  R.scene.traverse((o) => { if (o.isLight && o.castShadow) { const e = o.matrixWorld.elements, t = o.target?.matrixWorld.elements; k += `${e[12].toFixed(1)},${e[13].toFixed(1)},${e[14].toFixed(1)},${t ? t[12].toFixed(1) + ',' + t[14].toFixed(1) : ''};` } }) // position/aim only: flicker must not re-render the shadow map
  if (k !== R.shadowKey) { R.shadowKey = k; markShadows() }
}

/** Instancing: static meshes Design tags with userData.instanceKey (same geometry + material per key) are drawn
 *  by one InstancedMesh per key; the originals stay (invisible) for picking. Rebuilt on every layout sync. */
function rebuildInstances() {
  for (const m of [...R.inst.children]) { m.removeFromParent(); m.dispose() }
  R.instOf.clear()
  const groups = new Map()
  R.world.updateMatrixWorld(true)
  R.world.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || !m.userData.instanceKey || m.userData.mergedAway) return
    m.visible = true
    const k = m.userData.instanceKey
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(m)
  })
  for (const list of groups.values()) {
    if (list.length < 2) continue
    R.inst.add(makeInstanced(list))
  }
}
function makeInstanced(list) {
  const im = new THREE.InstancedMesh(list[0].geometry, list[0].material, list.length)
  list.forEach((m, i) => { im.setMatrixAt(i, m.matrixWorld); m.visible = false; R.instOf.set(m, im) })
  im.castShadow = list[0].castShadow; im.receiveShadow = list[0].receiveShadow
  im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere()
  im.userData.idx = new Map(list.map((m, i) => [m, i]))
  return im
}
function makeMerged(list) {
  const geos = list.map((m) => { const g = m.geometry.clone().applyMatrix4(m.matrixWorld); for (const k of Object.keys(g.morphAttributes)) delete g.morphAttributes[k]; return g })
  const ranges = new Map(); let at = 0
  geos.forEach((g, i) => { ranges.set(list[i], [at, g.attributes.position.count]); at += g.attributes.position.count })
  let merged = null
  try { merged = mergeGeometries(geos, false) } catch {}
  geos.forEach((x) => x.dispose())
  if (!merged) return null
  const mm = new THREE.Mesh(merged, list[0].material)
  mm.castShadow = list[0].castShadow; mm.receiveShadow = list[0].receiveShadow; mm.renderOrder = list[0].renderOrder; mm.matrixAutoUpdate = false
  mm.userData.ranges = ranges
  for (const m of list) { m.visible = false; m.userData.mergedAway = true; R.srcOf.set(m, mm) }
  return mm
}
/** Small layout edits (place / move / stash a few items): no re-merge. The affected meshes' vertices are collapsed in
 *  their merged group (one sub-range upload) and their instances scaled to zero; the item itself is then drawn as its
 *  own object. ponytail: the collapsed vertices stay in the buffer until the next full rebuild (theme / room change,
 *  > 6 items at once) — harmless, a few KB. */
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0)
function patchGroups(affected) {
  for (const m of affected) {
    const mm = R.srcOf.get(m), im = R.instOf.get(m)
    R.srcOf.delete(m); R.instOf.delete(m)
    if (mm) {
      const [a, n] = mm.userData.ranges.get(m), pos = mm.geometry.attributes.position
      const x = pos.getX(a), y = pos.getY(a), z = pos.getZ(a)
      for (let i = a; i < a + n; i++) pos.setXYZ(i, x, y, z)
      pos.addUpdateRange(a * 3, n * 3); pos.needsUpdate = true
      delete m.userData.mergedAway; m.visible = true
    }
    if (im) { im.setMatrixAt(im.userData.idx.get(m), ZERO); im.instanceMatrix.needsUpdate = true; m.visible = true }
  }
}
/** Static batching (PLAN 10.10): everything that never moves is merged per material after each layout sync; types an
 *  animation touches (screens, swinging lamps, clock hands, doors…) stay separate objects. */
const DYNAMIC = new Set(['desk', 'meeting', 'pendant', 'clock', 'cityWindow', 'window', 'coffee', 'espresso', 'arcade', 'foosball', 'pingpong', 'phoneBooth', 'fridge'])
// only large furniture renders into the static shadow map; small props get none (cheap bake, cleaner floor)
const CASTERS = new Set(['desk', 'meeting', 'bookshelf', 'shelf', 'sofa', 'partition', 'barCounter', 'phoneBooth', 'foosball', 'pingpong', 'arcade', 'mossWall', 'standingDesk', 'coffee', 'whiteboard', 'glassBoard'])
/** budget (ms): cold start merges a few groups per frame; returns true when finished. */
function mergeStatic(budget = Infinity) {
  if (budget === Infinity) R.mergeQ = null
  if (!R.mergeQ) {
  for (const m of [...R.merged.children]) { m.removeFromParent(); m.geometry.dispose() }
  R.srcOf.clear(); R.instOf.clear()
  R.world.traverse((m) => { if (m.userData.mergedAway) { m.visible = true; delete m.userData.mergedAway } })
  const groups = new Map()
  const add = (m) => {
    if (!m.isMesh || m.isInstancedMesh || !m.visible || Array.isArray(m.material)) return
    const g = m.geometry, sig = Object.keys(g.attributes).sort().join(',') + (g.index ? '|i' : '|n')
    const k = `${m.material.uuid}|${m.castShadow}|${m.receiveShadow}|${m.renderOrder}|${sig}`
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(m)
  }
  for (const room of R.rooms.values()) { const door = room.userData.door; room.traverse((m) => { for (let o = m; o && o !== room; o = o.parent) if (o === door) return; add(m) }) }
  for (const o of R.items.values()) { const it = o.userData.item; if (it && !DYNAMIC.has(it.type) && !it.door) o.traverse(add) }
  R.mergeQ = [...groups.values()].filter((l) => l.length >= 2)
  }
  const end = performance.now() + budget
  do { const list = R.mergeQ.shift(); const mm = list && makeMerged(list); if (mm) R.merged.add(mm) } while (R.mergeQ.length && performance.now() < end)
  if (R.mergeQ.length) return false
  R.mergeQ = null
  return true
}

/** Auto tiers with hysteresis (PLAN 10.9): p95 of our frame time over the last 3 s, checked twice a second.
 *  Drop one tier when p95 > 12 ms for 3 s straight; climb back when p95 < 6 ms for 10 s straight. */
const qRing = new Float32Array(512), qT = new Float64Array(512)
let qN = 0, qCheck = 0, qSlow = 0, qFast = 0
function adaptQuality(ms) {
  R.msEma += (ms - R.msEma) * 0.05
  const now = performance.now()
  qRing[qN % 512] = ms; qT[qN % 512] = now; qN++
  if (R.forced || now - qCheck < 500) return
  qCheck = now
  const win = []
  for (let i = 0; i < Math.min(qN, 512); i++) if (now - qT[i] <= 3000) win.push(qRing[i])
  if (win.length < 10) return
  win.sort((a, b) => a - b)
  const p95 = R.p95 = win[Math.floor(win.length * 0.95)]
  qSlow = p95 > 12 ? qSlow || now : 0
  qFast = p95 < 6 ? qFast || now : 0
  if (qSlow && now - qSlow >= 3000 && R.quality > 0) { R.quality--; applyQuality(); qSlow = qFast = 0; qN = 0; R.lastEvent = 'hạ bậc chất lượng' }
  else if (qFast && now - qFast >= 10000 && R.quality < 3) { R.quality++; applyQuality(); qSlow = qFast = 0; qN = 0; R.lastEvent = 'nâng bậc chất lượng' }
}

function sync(L, theme) {
  const themeKey = JSON.stringify(theme ?? {})
  if (L.ver === R.ver && themeKey === R.themeKey) return
  const t0 = performance.now()
  R.lastEvent = 'dựng lại bố cục'
  R.ver = L.ver
  let full = R.ver === -1 || !R.mats
  if (themeKey !== R.themeKey) { full = true; R.themeKey = themeKey; R.mats = makeMaterials(theme ?? {}); for (const o of [...R.rooms.values(), ...R.items.values()]) dispose(o); R.rooms.clear(); R.items.clear() }
  const affected = new Set() // meshes of items removed / moved this sync (PLAN: no full rebuild for a small edit)
  let changes = 0
  const fresh = []
  // cold start / theme change: build furniture ~10 ms per frame (rooms at once) instead of ~1 s in one task;
  // merging and the shadow bake wait for the last piece
  const until = (full || R.building) && !R.boot.done ? t0 + 20 : Infinity
  let pending = false, built0 = false // ≥ 1 new object per frame
  const keep = (map, list, key, build, place, isRoom) => {
    const seen = new Set()
    for (const it of list) {
      const k = key(it)
      seen.add(k)
      let o = map.get(k), built = false
      if (!o && built0 && performance.now() > until) { pending = true; continue }
      if (!o) { built = true; built0 = true; fresh.push(o = build(it)); if (until !== Infinity && !isRoom) hold(o); o.userData.pickKind ??= null; shadowAll(o, o.userData.caster ?? true); R.world.add(o); map.set(k, o); changes++; if (isRoom) full = true }
      const px = o.position.x, pz = o.position.z
      place(o, it)
      if ((Math.abs(px - o.position.x) > 0.02 || Math.abs(pz - o.position.z) > 0.02) && !built && !full) { changes++; if (isRoom) full = true; o.traverse((m) => { if (m.isMesh) affected.add(m) }) }
    }
    for (const [k, o] of map) if (!seen.has(k)) { o.traverse((m) => { if (m.isMesh) affected.add(m) }); dispose(o); map.delete(k); changes++; if (isRoom) full = true }
  }
  // rebuild an object only when its own description changed (id + geometry-relevant fields)
  keep(R.rooms, L.rooms, (r) => `${r.id}|${r.w}|${r.d}|${r.door.y}|${r.floor}|${r.wall}|${JSON.stringify(r.openings)}|${r.curtainSide}`, (r) => buildRoom(r, R.mats), (o, r) => o.position.set(r.x, 0, r.y), true)
  keep(R.items, L.items, (i) => `${i.id}|${i.type}|${i.w}|${i.d}|${i.rot}|${i.facing ?? 1}|${i.img ?? ''}|${i.agent ?? ''}|${i.tint ?? ''}|${i.text ?? ''}|${i.pattern ?? ''}|${i.kind ?? ''}|${i.frame ?? ''}|${i.ar ?? ''}|${i.mount ?? ''}`,
    (i) => {
      const o = buildItem(i, R.mats); o.userData.pick = { kind: 'item', id: i.id }
      const cast = CASTERS.has(i.type)
      o.userData.caster = cast
      return o
    },
    (o, i) => { o.position.set(i.wx, 0, i.wy); o.userData.item = i })
  // PLAN 10.13: corridors between rooms that share no wall — a plain slab in the floor material
  for (const m of R.corr ?? []) { m.removeFromParent(); m.geometry.dispose() }
  R.corr = (L.corridors ?? []).map((c) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(c.w, 0.15, c.d), R.mats.floor)
    m.position.set(c.x + c.w / 2, -0.075, c.y + c.d / 2); m.receiveShadow = true; m.userData.pick = { kind: 'floor' }
    R.world.add(m); return m
  })
  const t1 = performance.now(); R.world.updateMatrixWorld(true)
  if (pending) { R.building = true; R.ver = -2; queueTextures(fresh); return } // continue next frame
  if (R.building) { R.building = false; if (R.held) { R.merging = true; R.mergeQ = null; mergeStep(); queueTextures(fresh); return } full = true }
  if (full || changes > 6) { R.merging = false; mergeStatic(); rebuildInstances(); markShadows(); for (const o of R.held ?? []) unhold(o); R.held = null }
  else if (changes) { // a few items: patch only their groups, refold + re-shadow once things are quiet
    patchGroups(affected)
    R.shadowAt = performance.now() + 400 // static shadow map re-rendered once, after the edit settles
  }
  const t2 = performance.now(); queueTextures(full ? null : fresh)
  R.syncParts = { build: Math.round(t1 - t0), group: Math.round(t2 - t1), tex: Math.round(performance.now() - t2), full: +full, changes }
}
/** Furniture built during cold start stays hidden until merged. ponytail: hiding the group also hides its lamps' lights,
 *  so the light count changes once when it appears (lit programs recompile then, one frame); keeping the lights counted
 *  from the start instead made every boot frame recompile as lamps were built. */
function hold(o) { o.visible = false; (R.held ??= []).push(o) }
function unhold(o) { o.visible = true }
/** Cold start: merge ~10 ms per frame while the furniture is still held hidden, then show it all at once. */
function mergeStep() {
  if (!mergeStatic(10)) return
  R.merging = false
  rebuildInstances(); markShadows()
  for (const o of R.held ?? []) unhold(o)
  R.held = null
}
/** Deferred after a small edit: one static-shadow refresh once the drag is over. */
function idleWork(busy) {
  if (R.shadowAt && performance.now() > R.shadowAt && !busy) { R.shadowAt = 0; markShadows() }
}
/** Upload textures before they are first drawn, a few per frame (PLAN jank). */
function queueTextures(only) { // only: just these new objects (small edit) instead of the whole scene
  const add = (m) => { for (const v of Object.values(m ?? {})) if (v?.isTexture && !R.texSeen.has(v)) { R.texSeen.add(v); R.texQ.push(v) } }
  if (only) { for (const o of only) o.traverse((x) => { if (x.material) for (const m of [].concat(x.material)) add(m) }); return }
  for (const m of Object.values(R.mats ?? {})) add(m)
  R.scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) add(m) })
}
/** Cold start (Orca remounts the frame on every tab switch): draw from the first frame and reveal the scene material by
 *  material instead of waiting for every shader. Meshes whose material isn't ready sit on an unused layer (still
 *  pickable). With KHR_parallel_shader_compile all links are issued at once and a material shows when its program
 *  reports ready; without it each new program blocks its first draw, so only 1–3 new materials per frame. Bloom and
 *  AO come on afterwards, their full-screen programs warmed one per frame first. */
const HIDE = 1 << 5
const fxMaterials = (B) => { const q = []; for (const p of B.fx) for (const v of Object.values(p)) for (const m of [].concat(v)) if (m?.isShaderMaterial && !q.includes(m)) q.push(m); return q }
/** First frame, KHR_parallel only: issue (not wait for) every program the later stages need, so they compile while the
 *  scene streams in — bloom/AO full-screen passes, GTAO's normal override and the shadow depth material, each for
 *  plain and instanced meshes and every side. Same program keys as the real passes (render target bound → no tone
 *  mapping), so three reuses them; a miss only costs the old synchronous compile. */
function prewarm(B, now) {
  B.rt = new THREE.WebGLRenderTarget(1, 1); B.cam = new THREE.OrthographicCamera(); B.quad = new THREE.PlaneGeometry(2, 2)
  B.fxQ = fxMaterials(B); B.fxAt = now
  const tmp = new THREE.Object3D(), list = B.fxQ.map((m) => new THREE.Mesh(B.quad, m))
  const over = [R.ao.normalMaterial, ...[THREE.FrontSide, THREE.BackSide, THREE.DoubleSide].map((side) => new THREE.MeshDepthMaterial({ side }))]
  for (const m of over) if (m) list.push(new THREE.Mesh(B.quad, m), new THREE.InstancedMesh(B.quad, m, 1))
  tmp.children = list
  R.renderer.setRenderTarget(B.rt); try { R.renderer.compile(tmp, B.cam, R.scene) } catch {} R.renderer.setRenderTarget(null)
  B.depthMats = over.slice(1)
}
// ponytail: approximation of three's program cache key (type, maps, defines, flags, mesh kind) — only paces the reveal;
// a miss costs one extra stall, never a wrong picture
const TEX = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'bumpMap', 'lightMap', 'clearcoatMap', 'transmissionMap']
const progSig = (m, o) => `${m.type}|${TEX.filter((k) => m[k]).join(',')}|${JSON.stringify(m.defines ?? null)}|${m.transparent}|${m.vertexColors}|${m.side}|${m.flatShading}|${m.alphaTest > 0}|${m.transmission > 0}|${m.customProgramCacheKey?.()}|${m.vertexShader?.length ?? ''}|${o.isInstancedMesh ? 'i' : ''}${o.isSkinnedMesh ? 's' : ''}${o.morphTargetInfluences ? 'm' : ''}${o.geometry?.attributes.color ? 'c' : ''}`
function bootStep() {
  const B = R.boot
  if (B.done) return
  const now = performance.now()
  B.ready ??= new Set(); B.wait ??= new Map(); B.seen ??= new WeakSet(); B.since ??= new Map()
  if (!B.started) {
    B.started = now; B.fx = [R.bloom, R.ao].filter((p) => p.enabled); for (const p of B.fx) p.enabled = false
    if (R.parallel) prewarm(B, now)
  }
  // collect new meshes (rigs arrive over several frames); hide those whose materials aren't revealed yet
  const fresh = []
  R.scene.traverse((m) => {
    if (!m.isMesh || B.seen.has(m)) return
    const mats = [].concat(m.material ?? [])
    if (mats.every((x) => B.ready.has(x))) { B.seen.add(m); return }
    B.seen.add(m); m.userData.bootMask = m.layers.mask; m.layers.mask = HIDE; fresh.push(m)
    for (const x of mats) { if (!B.ready.has(x)) { if (!B.wait.has(x)) { B.wait.set(x, []); B.since.set(x, now) } B.wait.get(x).push(m) } }
  })
  // parallel compile: issue the links of everything new now (no blocking query), reveal once each reports ready.
  // ponytail: a bare Object3D whose children array borrows the meshes (parents untouched) — one compile() call
  if (R.parallel && fresh.length) { const tmp = new THREE.Object3D(); tmp.children = fresh; try { R.renderer.compile(tmp, R.camera, R.scene) } catch {} }
  // reveal: biggest groups first (floors, walls, desks) so the room reads at once. A material whose (approximate)
  // program signature was already revealed is free — e.g. every rig's own copy of the same fur material
  const order = [...B.wait.entries()].sort((a, b) => b[1].length - a[1].length)
  let n = R.parallel ? Infinity : B.first0 ? 4 : 2 // first frame: just the big groups, so it comes fast
  B.first0 = true
  B.sigs ??= new Set()
  let vb = 0
  for (const [mat, meshes] of order) {
    const sig = progSig(mat, meshes[0]), free = B.sigs.has(sig)
    if (n <= 0 && !free) continue
    if (R.parallel) { const pr = R.renderer.properties.get(mat).currentProgram; if (pr?.isReady() === false && now - B.since.get(mat) < compileLimit(1500)) continue }
    // vertex budget: the first draw uploads the buffers (merged groups are large) — ≤ ~150k vertices per frame
    const verts = meshes.reduce((a, m) => a + (m.geometry?.attributes.position?.count ?? 0) * (m.count ?? 1), 0)
    if (vb > 0 && vb + verts > 150000) continue
    vb += verts
    if (!free) n--
    B.sigs.add(sig); B.ready.add(mat); B.wait.delete(mat)
    for (const m of meshes) if ([].concat(m.material).every((x) => B.ready.has(x)) && m.userData.bootMask != null) { m.layers.mask = m.userData.bootMask; delete m.userData.bootMask }
    B.dirty = true
  }
  if (B.wait.size || R.building || R.merging) return
  if (B.dirty) { B.dirty = false; markShadows(); return } // one shadow bake for the whole revealed scene, in its own frame
  // post effects: warm one full-screen program per frame, then switch the passes on
  B.fxQ ??= fxMaterials(B)
  B.rt ??= new THREE.WebGLRenderTarget(1, 1); B.cam ??= new THREE.OrthographicCamera(); B.quad ??= new THREE.PlaneGeometry(2, 2)
  if (B.fxQ.length && !R.parallel) { // links block: 4 per frame, into a scratch target (same program variant as the passes)
    const q = new THREE.Mesh(B.quad)
    R.renderer.setRenderTarget(B.rt)
    for (const m of B.fxQ.splice(0, 4)) { q.material = m; try { R.renderer.render(q, B.cam) } catch {} }
    R.renderer.setRenderTarget(null)
    return
  }
  if (B.fxQ.length) { // parallel: issued in the first frame (prewarm), normally long ready by now
    if (B.fxQ.some((m) => R.renderer.properties.get(m).currentProgram?.isReady() === false) && now - B.fxAt < compileLimit(1500)) return
    B.fxQ.length = 0
  }
  // one switch per frame: bloom, then AO, then full resolution
  const next = B.fx.find((p) => !p.enabled)
  if (next) { next.enabled = true; return }
  B.rt.dispose(); B.quad.dispose(); for (const m of B.depthMats ?? []) m.dispose()
  B.done = now; R.ready = true; R.cst.scene = 'xong'
  const sh = R.renderer.shadowMap.needsUpdate; applyQuality(); R.renderer.shadowMap.needsUpdate = sh // full resolution; the bake already happened
}
/** Idle warm-up, a little per frame: pending texture uploads (≤ 3), then one hidden rig per species compiled
 *  asynchronously so the first agent of a species doesn't stall a frame. */
function warmStep() {
  if (window.O3D_NOWARM || !R.parallel) return // without parallel compile, warming = a stall now instead of later
  for (let i = 0; i < 3 && R.texQ.length; i++) { const t = R.texQ.shift(); try { R.renderer.initTexture(t) } catch {} }
  if (R.texQ.length) return
  // every shared material (all screen modes, alert, glass…) and, once the scene is done, one hidden rig per species
  // per frame: links are only issued here (no waiting in line); warmBusy until all report ready (≤ 3 s)
  const issue = (obj) => { try { R.renderer.compile(obj, R.camera, R.scene) } catch {} obj.traverse((m) => { if (m.material) R.warmMats.push(...[].concat(m.material)) }) }
  R.warmMats ??= []
  if (!R.matsWarm && R.mats) {
    R.matsWarm = true; R.warmAt = performance.now()
    const grp = new THREE.Group(), geo = new THREE.PlaneGeometry(0.01, 0.01)
    for (const m of Object.values(R.mats)) if (m?.isMaterial) grp.add(new THREE.Mesh(geo, m))
    issue(grp)
  }
  if (R.boot?.done) {
    if (!R.warmQ) R.warmQ = typeof SPECIES === 'object' && SPECIES ? Object.keys(SPECIES) : []
    const sp = R.warmQ.shift()
    if (sp && typeof mascotTraits === 'function') try {
      const agent = { id: 'warm:' + sp, title: '', state: 'working' }, rig = buildMascot(agent, mascotTraits(agent, { species: sp }), R.mats, {})
      issue(rig.root); (R.warmRigs ??= []).push(rig.root); R.warmAt = performance.now()
    } catch {}
  }
  const pending = R.warmMats.some((m) => R.renderer.properties.get(m).currentProgram?.isReady() === false) && performance.now() - R.warmAt < 3000
  R.warmBusy = pending || !R.boot?.done || !!R.warmQ?.length
  if (!pending && !R.warmQ?.length && R.warmRigs) { for (const r of R.warmRigs) dispose(r); R.warmRigs = null; R.warmMats = [] }
}
export const phases = () => R?.ph ?? {}
export const bootTimes = () => R?.boot ?? null
/** Shader warm-up outcome for the HUD: scene 'xong' | 'timeout' | 'lỗi' | 'đang', rigs ok / timeout / error. */
export const compileStats = () => ({ ...(R?.cst ?? {}), maxBuilds: Math.max(0, ...(R?.rigBuilds.values() ?? [])) })
/** Timeout for a compile wait; window.O3D_COMPILE_MS overrides (dev/shot.mjs COMPILE_MS=0 → show at once). */
const compileLimit = (ms) => (Number.isFinite(window.O3D_COMPILE_MS) ? window.O3D_COMPILE_MS : ms)
/** true once the first full-scene shader compile finished (PLAN jank). */
export const ready = () => !!R?.ready
export const lastEvent = () => (R?.lastEvent ?? '') + (window.O3D_DBG && R?.syncParts ? ' ' + JSON.stringify(R.syncParts) : '')
function shadowAll(o, cast = true) { o.traverse((m) => { if (m.isMesh) { m.castShadow = cast && m.userData.noShadow !== true; m.receiveShadow = true } }) }
/** Frees GPU memory of a removed object: geometry unless userData.shared; materials not in R.mats and their textures
 *  (map, emissiveMap, … — skin pictures, faces) unless texture.userData.shared. */
function dispose(o) {
  o.removeFromParent()
  const keep = new Set(Object.values(R.mats ?? {}))
  o.traverse((m) => {
    if (m.geometry && !m.geometry.userData?.shared) m.geometry.dispose()
    if (!m.material) return
    for (const x of [].concat(m.material)) {
      if (keep.has(x)) continue
      for (const v of Object.values(x)) if (v?.isTexture && !v.userData?.shared) v.dispose()
      x.dispose()
    }
  })
}

/** Camera: perspective from DIR; distance chosen so the content box (floor .. wall top) fills the frame between the
 *  bars with ≤ 4% margin (bisection, cached per bounds/size); zoom = camera.zoom, pan/insets = view offset (css px). */
function fitCamera(cb, W, H, insets, zoom, pan, yTop = 2.7, fill = 0.96, sb = cb) {
  stepYaw(); dirFor(yawNow, camDir)
  const cam = R.camera, top = insets.top, availH = Math.max(40, H - top - insets.bottom)
  const c = new THREE.Vector3((cb.minX + cb.maxX) / 2, 1.0, (cb.minY + cb.maxY) / 2)
  const key = `${yawNow.toFixed(4)}|${cb.minX},${cb.minY},${cb.maxX},${cb.maxY}|${W}x${H}|${top},${insets.bottom}|${yTop}|${fill}`
  cam.aspect = W / H; cam.fov = FOV; cam.up.set(0, 1, 0)
  const place = (d) => { cam.position.copy(c).addScaledVector(camDir, d); cam.lookAt(c); cam.updateMatrixWorld(); cam.clearViewOffset(); cam.zoom = 1; cam.updateProjectionMatrix() }
  if (key !== R.fitKey) {
    R.fitKey = key
    const v = R.v, fits = (d) => {
      place(d)
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
      for (const x of [cb.minX, cb.maxX]) for (const z of [cb.minY, cb.maxY]) for (const y of [-0.15, yTop]) {
        v.set(x, y, z).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y)
      }
      R.fitNdcY = (y0 + y1) / 2; R.fitNdcX = (x0 + x1) / 2
      return (x1 - x0) / 2 * W <= W * fill && (y1 - y0) / 2 * H <= availH * fill
    }
    let lo = 2, hi = 900
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m }
    fits(hi); R.fitD = hi
  }
  place(R.fitD)
  // centre the content in the free area, then user pan; offsets are in css px, independent of zoom
  const offX = -R.fitNdcX * W / 2, offY = (top + availH / 2) - (1 - R.fitNdcY) / 2 * H
  R.zc = [W / 2 + offX, H / 2 + offY] // fixed point of camera.zoom (before pan)
  cam.zoom = zoom
  cam.setViewOffset(W, H, -(pan.x + offX), -(pan.y + offY), W, H)
  // zoom = FOV only (the camera stays at fitD): clip planes hug the content box, never depend on zoom
  // (was far = fitD/zoom + 120: big floors → fitD ≫ 120 → zooming in clipped the whole scene away).
  // Span = farthest corner of the WHOLE floor (sb) from the look-at point: cb is only the desk framing, so walls and
  // rooms at the floor's far edge lay outside it and got far-clipped when zoomed into them.
  const span = Math.hypot(Math.max(c.x - Math.min(sb.minX, cb.minX), Math.max(sb.maxX, cb.maxX) - c.x),
    Math.max(c.z - Math.min(sb.minY, cb.minY), Math.max(sb.maxY, cb.maxY) - c.z), yTop + 4) + 4
  cam.near = Math.max(0.5, R.fitD - span); cam.far = R.fitD + span
  cam.updateProjectionMatrix()
}

/** One frame. ctx = { L, theme, W, H, dpr, insets, zoom, pan, bounds, list, agents, subsOf, dimOf, traitsOf, now, dt } */
export function frame(ctx) {
  const t0 = performance.now()
  const { L, W, H, dpr } = ctx
  if (W !== R.W || H !== R.H || dpr !== R.dpr) {
    R.W = W; R.H = H; R.dpr = dpr
    applySize()
  }
  const ph = R.ph, tS = performance.now()
  sync(L, ctx.theme)
  R.theme = ctx.theme
  ph.sync = performance.now() - tS
  const tR = performance.now()
  let built = 0
  // people: one rig per visible agent/subagent, placed at animPos, posed by Animation
  const seen = new Set()
  for (const a of ctx.people) {
    const p = typeof animPos === 'function' ? animPos(a.id) : null
    if (!p) continue
    seen.add(a.id)
    if (R.rigFail.get(a.id) === a.key) continue // this look failed to build: don't retry every frame
    try {
    let rig = R.rigs.get(a.id)
    if (!rig || rig.key !== a.key) {
      if (built >= (R.boot.done ? 2 : R.boot.first ? 1 : 0) && !window.O3D_NOWARM) continue // PLAN jank: at most 2 new rigs per frame (O3D_NOWARM: old behaviour, for A/B)
      built++; R.lastEvent = 'dựng nhân vật'
      if (rig) dispose(rig.root)
      const blob = rig?.blob
      rig = buildMascot(a.agent, a.traits, R.mats, { small: a.small, skin: a.skin })
      rig.key = a.key; rig.blob = blob
      rig.root.userData.pick = { kind: 'agent', id: a.id }
      rig.root.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = true } }) // blob instead (static shadow map)
      rig.root.traverse((m) => m.layers.set(1))
      R.people.add(rig.root); R.rigs.set(a.id, rig)
      // compile its shaders off the critical path (KHR_parallel_shader_compile); hidden until ready
      R.rigBuilds.set(a.id, (R.rigBuilds.get(a.id) ?? 0) + 1)
      rig.ready = !!window.O3D_NOWARM || !R.parallel
      rig.compileAt = performance.now()
      const rr = rig
      if (!rig.ready) R.renderer.compileAsync(rig.root, R.camera, R.scene).then(() => { if (!rr.ready) { rr.ready = true; R.cst.rigOk++ } }, () => { if (!rr.ready) { rr.ready = true; R.cst.rigErr++ } })
    }
    if (!rig.blob) { rig.blob = new THREE.Mesh(R.blobGeo, R.blobMat); rig.blob.scale.setScalar(a.small ? 0.7 : 1); rig.blob.renderOrder = 1; R.people.add(rig.blob) }
    // seated: settle the root exactly on L.seat (chair) as pose.sit → 1, so nobody hovers in front of the chair
    const pose = typeof animPose === 'function' ? animPose(a.id) : null, sit = pose?.sit ?? (pose?.act === 'sit' ? 1 : 0)
    const seat = sit > 0 ? L.seat(a.id) : null // subagents have their own desks too (PLAN 10.8)
    let x = p.x, z = p.y
    if (seat && Math.hypot(seat.x - x, seat.y - z) < 0.9) { x += (seat.x - x) * sit; z += (seat.y - z) * sit }
    if (!rig.ready && performance.now() - rig.compileAt > compileLimit(1500)) { rig.ready = true; R.cst.rigTimeout++ } // never hide a rig for long
    rig.root.position.set(x, 0, z); rig.blob.position.set(x, 0.012, z)
    applyPose(rig, pose, ctx.dt)
    // filter dim × Animation's fade (pose.alpha: subagent leaving through the door); blob shadow fades with it
    const op = (a.dim ? 0.35 : 1) * (pose?.alpha ?? 1)
    for (const m of rig.mats ?? []) { const tr = op < 0.999; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true } m.opacity = op }
    rig.root.visible = op > 0.01 && rig.ready !== false
    rig.blob.visible = op > 0.05 && rig.ready !== false; rig.blob.material = op < 0.999 ? (rig.blobFade ??= R.blobMat.clone()) : R.blobMat
    if (rig.blobFade) rig.blobFade.opacity = op
    } catch (e) { // one broken rig (e.g. a bad skin) must not take the office down: hide it, log once per id
      const rig = R.rigs.get(a.id)
      if (rig) { rig.root.visible = false; if (rig.blob) rig.blob.visible = false }
      if (!rig || rig.key !== a.key) R.rigFail.set(a.id, a.key)
      if (!R.rigErr.has(a.id)) { R.rigErr.add(a.id); console.warn('O3D: nhân vật lỗi, ẩn', a.id, e) }
    }
  }
  for (const [id, rig] of R.rigs) if (!seen.has(id)) { dispose(rig.root); rig.blob?.removeFromParent(); rig.blobFade?.dispose(); R.rigs.delete(id) }

  ph.rigs = performance.now() - tR
  const tL = performance.now()
  updateLighting(R.lights, L, ctx.now, ctx.theme ?? {}, R.quality)
  updateFx(R.scene, ctx.now, L, ctx.dt)
  checkLights()
  ph.light = performance.now() - tL
  warmStep()
  idleWork(ctx.busy)
  fitCamera(ctx.bounds, W, H, ctx.insets, ctx.zoom, ctx.pan, ctx.fitTop, ctx.fill, L.bounds ?? ctx.bounds)
  if (R.merging) mergeStep()
  const tB = performance.now(); bootStep(); ph.boot = performance.now() - tB
  R.renderer.info.reset()
  if (R.ao.enabled) { R.aoCam.copy(R.camera); R.aoCam.layers.set(0) }
  const tC = performance.now(), sh = R.renderer.shadowMap.needsUpdate
  R.composer.render(ctx.dt / 1000)
  ph.render = performance.now() - tC; ph.shadow = sh
  // boot timeline (ms since navigation): first drawn frame, then full quality = every rig shown, textures and warm-up done
  const B = R.boot
  if (!B.first) { B.first = performance.now(); B.ph0 = JSON.stringify(ph, (k, v) => typeof v === "number" ? Math.round(v) : v) }
  if (!B.full && B.done && !R.texQ.length && !R.warmBusy && [...seen].every((id) => R.rigs.get(id)?.root.visible === true)) B.full = performance.now()
  const ms = performance.now() - t0
  R.lastMs = ms
  if (R.boot.first && ms > 40 && (R.boot.slow ??= []).length < 25) R.boot.slow.push(`${Math.round(performance.now())}:${Math.round(ms)} ${JSON.stringify(ph, (k, v) => typeof v === 'number' ? Math.round(v) : v)} ${R.boot.done ? 'done' : 'boot'} fx=${R.bloom.enabled}${R.ao.enabled}`)
  if (R.boot.done) adaptQuality(ms) // compile-bound boot frames must not drop the tier
  return ms
}

/** Tile (x, y) at height z (units) → css px on the canvas. */
export function project(x, y, z = 0) {
  const v = R.v.set(x, z, y).project(R.camera)
  return [(v.x + 1) / 2 * R.W, (1 - v.y) / 2 * R.H]
}
/** Head-top anchor for bubbles/hit circles (css px) of a person, or null. */
export function headOf(id) {
  const rig = R.rigs.get(id)
  if (!rig) return null
  const p = rig.root.position
  return { feet: project(p.x, p.z, 0), head: project(p.x, p.z, rig.headY ?? 1.05) }
}
function rayAt(px, py) {
  R.ray.setFromCamera(new THREE.Vector2(px / R.W * 2 - 1, 1 - py / R.H * 2), R.camera)
  return R.ray
}
/** Css px → tile on the floor (Y = 0), or on a wall plane: { axis: 'x'|'z', value } (x: X = value, z: Z = value). */
export function screenToTile(px, py, wall) {
  const ray = rayAt(px, py), pl = R.plane
  if (!wall) pl.set(new THREE.Vector3(0, 1, 0), 0)
  else if (wall.axis === 'z') pl.set(new THREE.Vector3(0, 0, 1), -wall.value)
  else pl.set(new THREE.Vector3(1, 0, 0), -wall.value)
  const hit = ray.ray.intersectPlane(pl, R.v)
  return hit ? { x: hit.x, y: hit.z, z: hit.y } : { x: 0, y: 0, z: 0 }
}
/** What is under css px: { kind: 'agent'|'item'|'floor', id, tile }. */
export function pick(px, py, itemsOnly = false) {
  const ray = rayAt(px, py)
  // PLAN 10.17: people first — signs, glass and decoration never steal a click meant for an agent
  if (!itemsOnly) for (const h of ray.intersectObjects([R.people], true)) {
    let o = h.object
    while (o && !o.userData.pick) o = o.parent
    if (o) return { ...o.userData.pick, tile: { x: h.point.x, y: h.point.z } }
  }
  let glass = null // glass panes are see-through: an item behind one wins, the pane only if nothing else is hit
  for (const h of ray.intersectObjects([R.world], true)) {
    let o = h.object
    while (o && !o.userData.pick) o = o.parent
    if (!o) continue
    const it = o.userData.item, def = it?.def
    if (def?.walk || def?.pickThrough) continue // rugs, signs, ceiling lights: click through them
    const hit = { ...o.userData.pick, tile: { x: h.point.x, y: h.point.z } }
    if (it?.type === 'glass') { glass ??= hit; continue }
    return hit
  }
  if (glass) return glass
  return { kind: 'floor', id: null, tile: screenToTile(px, py) }
}
export const stats = () => {
  const i = R?.renderer.info
  return { merged: R?.merged.children.length ?? 0, pr: R?.pr ?? 0, quality: R?.quality ?? -1, ms: R?.msEma ?? 0, p95: R?.p95 ?? 0, calls: i?.render.calls ?? 0, tris: i?.render.triangles ?? 0,
    textures: i?.memory.textures ?? 0, geometries: i?.memory.geometries ?? 0, programs: i?.programs?.length ?? 0, instanced: R?.inst.children.length ?? 0 }
}
/** Screen point (css px, before pan) that camera zoom scales around — for zoom-at-cursor in the scene. */
export const zoomCenter = () => R?.zc ?? [R?.W / 2, R?.H / 2]
export function setQuality(q) { R.quality = q; R.forced = true; applyQuality() }

// ---------- inventory thumbnails + drag ghost (PLAN 10.7 A) ----------
const thumbs = new Map() // type → dataURL
/** Same as thumb() but compiles the item's shaders asynchronously first, so building the inventory never stalls a
 *  frame. Resolves to the data URL ('' on failure, null while the 3D materials don't exist yet). */
export async function thumbAsync(type, def, size = 96, extra = {}) {
  const tk = type + JSON.stringify(extra)
  if (thumbs.has(tk)) return thumbs.get(tk)
  if (!R?.mats) return null
  try {
    const obj = buildItem({ id: 'thumb:' + type, type, w: def.w, d: def.d, rot: 0, def, wx: 0, wy: 0, facing: 1, agent: null, img: null, room: 'thumb', ...extra }, R.mats)
    await R.renderer.compileAsync(obj, R.camera, R.scene)
    dispose(obj)
  } catch {}
  return thumb(type, def, size, extra)
}
/** Real 3D thumbnail of a catalog item (rendered once with Design's buildItem, cached). null until materials exist. */
export function thumb(type, def, size = 96, extra = {}) {
  const tk = type + JSON.stringify(extra) // variants (rug pattern, wall kind, poster frame) get their own picture
  if (thumbs.has(tk)) return thumbs.get(tk)
  if (!R?.mats) return null
  const scene = new THREE.Scene()
  scene.environment = R.scene.environment; scene.environmentIntensity = 0.8
  scene.add(new THREE.HemisphereLight('#dfe8ff', '#3a3440', 1.6))
  const sun = new THREE.DirectionalLight('#fff4e0', 2.2); sun.position.set(3, 6, 4); scene.add(sun)
  const item = { id: 'thumb:' + type, type, w: def.w, d: def.d, rot: 0, def, wx: 0, wy: 0, facing: 1, agent: null, img: null, room: 'thumb', ...extra }
  let obj
  try { obj = buildItem(item, R.mats) } catch (e) { thumbs.set(tk, ''); return '' }
  scene.add(obj)
  const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3()), r = Math.max(0.3, box.getSize(new THREE.Vector3()).length() / 2)
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 100)
  cam.position.copy(c).addScaledVector(DIR, r / Math.sin(THREE.MathUtils.degToRad(15)) * 1.05); cam.lookAt(c)
  const rt = new THREE.WebGLRenderTarget(size, size, { samples: 4 })
  rt.texture.colorSpace = THREE.SRGBColorSpace
  const prevTone = R.renderer.toneMapping, prevShadow = R.renderer.shadowMap.enabled
  R.renderer.shadowMap.enabled = false
  R.renderer.setRenderTarget(rt); R.renderer.setClearColor(0x000000, 0); R.renderer.clear(); R.renderer.render(scene, cam)
  const px = new Uint8Array(size * size * 4)
  R.renderer.readRenderTargetPixels(rt, 0, 0, size, size, px)
  R.renderer.setRenderTarget(null); R.renderer.toneMapping = prevTone; R.renderer.shadowMap.enabled = prevShadow
  rt.dispose(); dispose(obj)
  const cv = document.createElement('canvas'); cv.width = cv.height = size
  const ctx = cv.getContext('2d'), img = ctx.createImageData(size, size)
  for (let y = 0; y < size; y++) img.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4) // flip Y
  ctx.putImageData(img, 0, 0)
  const url = cv.toDataURL('image/png')
  thumbs.set(tk, url)
  return url
}

/** Translucent 3D ghost while dragging from the inventory: g = { type, def, wx, wy, w, d, rot, bad } or null. */
export function ghost(g) {
  if (!R) return
  const key = g ? `${g.type}|${g.rot}|${g.facing ?? 1}|${g.w}|${g.d}` : ''
  if (R.ghostKey !== key) {
    if (R.ghost) { dispose(R.ghost); R.ghost = null }
    R.ghostKey = key
    if (g && R.mats) {
      try {
        R.ghost = buildItem({ id: 'ghost', type: g.type, w: g.w, d: g.d, rot: g.rot, def: g.def, wx: 0, wy: 0, facing: g.facing ?? 1, agent: null, img: null, room: 'ghost' }, R.mats)
      } catch { R.ghost = null }
      if (R.ghost) {
        R.ghost.traverse((m) => { if (m.isMesh) { m.material = [].concat(m.material).map((x) => { const c = x.clone(); c.transparent = true; c.opacity = 0.5; c.depthWrite = false; return c }); if (m.material.length === 1) m.material = m.material[0]; m.castShadow = false } })
        R.scene.add(R.ghost)
      }
    }
  }
  if (R.ghost && g) {
    R.ghost.position.set(g.wx, g.onWall ? 0 : 0.01, g.wy)
    R.ghost.traverse((m) => { if (m.isMesh) for (const x of [].concat(m.material)) x.emissive?.set(g.bad ? '#ff2020' : '#1a6b2c') })
  }
}
export const _R = () => R // debug (dev scripts only)
