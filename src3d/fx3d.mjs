// Chủ sở hữu: Animation-Agent. Hợp đồng: updateFx(scene, now, L, dt).
// Vẽ 3D (instanced) cho hạt mà tầng logic 35-anim.js đã mô phỏng trong animStep: bụi, tia, giấy vụn, pháo giấy, hơi nước,
// cục giấy, vòng va chạm, phong bì bay. Contact (xung + hiệu ứng + sfx) vẫn bắn trong animStep → cùng frame với hình.
// Đồ vật: mỗi frame gọi item.userData.fx(furnitureFx(item)) nếu Design cung cấp; nếu không, tự nảy (position.y) + bẹp.
// Ở 3D, drawFlights (2D) bỏ qua phần hạt/phong bì (xem 35-anim.js) để không vẽ 2 lần.
import * as THREE from 'three'
import { z3 } from './rig.mjs'

const B3 = 1 / 70
const ISO = new THREE.Vector3(1, 1, 1).normalize() // hướng nhìn camera iso (engine: DIR) để vòng "màn hình" quay về camera
let S = null
const D = new THREE.Object3D(), C = new THREE.Color()

function inst(geo, mat, n, colors) {
  const m = new THREE.InstancedMesh(geo, mat, n)
  m.count = 0; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.userData.noShadow = true
  if (colors) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)
  return m
}
function init(scene) {
  const add = THREE.AdditiveBlending
  S = {
    paper: inst(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, side: THREE.DoubleSide }), 300, true),
    dust: inst(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: '#e8dcc4', transparent: true, opacity: 0.35, depthWrite: false }), 300),
    glow: inst(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: add, depthWrite: false, toneMapped: false }), 300, true),
    ball: inst(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#f4f4f0', roughness: 0.9, flatShading: true }), 16),
    ring: inst(new THREE.RingGeometry(0.82, 1, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: add, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), 24, true),
    mail: inst(new THREE.BoxGeometry(0.42, 0.03, 0.29), new THREE.MeshStandardMaterial({ color: '#fbf7ee', roughness: 0.7 }), 24),
    stack: inst(new THREE.BoxGeometry(0.24, 0.14, 0.3), new THREE.MeshStandardMaterial({ color: '#f6f0dc', roughness: 0.85 }), 16), // 0.9: chồng giấy đặt trên bàn (an_stacks)
    world: null, ver: -1, roomDoors: [], doorVer: -1,
  }
  S.ball.castShadow = S.mail.castShadow = S.paper.castShadow = S.stack.castShadow = true
  const g = new THREE.Group(); g.name = 'fx3d'
  g.add(S.paper, S.dust, S.glow, S.ball, S.ring, S.mail, S.stack)

  scene.add(g)
}
const P = (o, x, y, zpx) => o.position.set(x, z3(zpx), y)

export function updateFx(scene, now, L, dt) {
  if (typeof an_N === 'undefined') return // logic chưa nạp
  if (!S) { init(scene); window.an_scene3d = scene; window.an_fx3d = S } // an_scene3d: chỉ để script chụp kiểm tra gắn rig thử
  if (S.ver !== L.ver || !S.world?.parent) { S.ver = L.ver; S.world = scene.children.find((c) => c.children?.some((o) => o.userData?.item)) ?? null }

  // ---- hạt từ pool logic
  let np = 0, nd = 0, ng = 0, nb = 0
  for (let i = 0; i < an_N; i++) {
    if (an_life[i] <= 0) continue
    const k = an_kind[i], lf = an_life[i] / an_max[i]
    D.rotation.set(0, 0, 0); D.scale.set(1, 1, 1)
    P(D, an_px[i], an_py[i], an_pz[i])
    if (k === 3 || k === 4) { // giấy vụn / pháo giấy: xoay lả tả khi rơi, nằm phẳng khi chạm sàn
      const sz = k === 3 ? an_size[i] * 0.022 : 0.05, a = k === 3 ? Math.min(1, an_life[i] / 3) : Math.min(1, lf * 3)
      if (an_pz[i] <= 0) { D.position.y = 0.006; D.rotation.set(-Math.PI / 2, 0, an_rot[i]) } else D.rotation.set(an_rot[i] * 0.7, an_rot[i], an_ph[i] + an_rot[i] * 0.4)
      D.scale.set(sz * a + 1e-4, sz * (k === 3 ? 0.7 : 1.6) * a + 1e-4, 1)
      D.updateMatrix(); S.paper.setMatrixAt(np, D.matrix)
      S.paper.setColorAt(np, k === 3 ? C.set('#f6f5f0') : C.set(an_CONF[an_col[i]])); np++
    } else if (k === 1 || k === 5) { // bụi / hơi nước: phồng ra và mờ (mờ = thu nhỏ vì opacity chung)
      const r = an_size[i] * (1 + (1 - lf) * 2) * (k === 5 ? 0.012 : 0.01) * Math.min(1, lf * 2.5)
      D.scale.setScalar(r + 1e-4); D.updateMatrix(); S.dust.setMatrixAt(nd++, D.matrix)
    } else if (k === 2) { // tia: cầu sáng kéo dài theo vận tốc
      const r = 0.018 * lf + 1e-4
      D.scale.set(r, r, r); D.updateMatrix(); S.glow.setMatrixAt(ng, D.matrix)
      S.glow.setColorAt(ng++, C.set(an_col[i] ? '#ffe27a' : '#fff6c0').multiplyScalar(2 * lf))
    } else if (k === 6) { // cục giấy: bẹp lúc chạm tường
      const r = 0.085, fl = an_size[i] < 5 ? an_size[i] / 5 : 1
      D.scale.set(r * (2 - fl), r * fl, r * (2 - fl)); D.position.y += r * fl
      D.updateMatrix(); S.ball.setMatrixAt(nb++, D.matrix)
    }
    if (np >= 300 || nd >= 300 || ng >= 300 || nb >= 16) break
  }
  S.paper.count = np; S.dust.count = nd; S.glow.count = ng; S.ball.count = nb
  for (const m of [S.paper, S.dust, S.glow, S.ball]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true }

  // ---- vòng va chạm: 0 sàn/mặt bàn, 1 tường sau (Z const), 2 tường trái (X const), 3 quay về camera
  let nr = 0
  for (const r of an_rings) {
    if (!r.on) continue
    const k = Math.min(1, Math.max(0, (an_clock - r.t0) / r.dur)), e = 1 - Math.pow(1 - k, 3)
    const rad = r.plane === 0 ? (r.r0 + (r.r1 - r.r0) * e) * 0.9 : (r.r0 + (r.r1 - r.r0) * e) / 32
    P(D, r.x, r.y, r.z); D.scale.setScalar(rad + 1e-4)
    if (r.plane === 0) { D.rotation.set(-Math.PI / 2, 0, 0); D.position.y += 0.01 }
    else if (r.plane === 1) { D.rotation.set(0, 0, 0); D.position.z += 0.02 }
    else if (r.plane === 2) { D.rotation.set(0, Math.PI / 2, 0); D.position.x += 0.02 }
    else { D.rotation.set(0, 0, 0); D.lookAt(T.copy(D.position).add(ISO)) }
    D.updateMatrix(); S.ring.setMatrixAt(nr, D.matrix)
    S.ring.setColorAt(nr++, C.set(r.col).multiplyScalar((1 - k) * 1.6))
  }
  S.ring.count = nr; S.ring.instanceMatrix.needsUpdate = true; if (S.ring.instanceColor) S.ring.instanceColor.needsUpdate = true

  // ---- phong bì bay (tin mới) + phong bì của tin có sẵn lúc mở file
  let nm = 0
  const put = (ax, ay, bx, by, k, h0, h1) => {
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
    P(D, ax + (bx - ax) * e, ay + (by - ay) * e, h0 + Math.sin(Math.PI * e) * h1)
    D.rotation.set(Math.sin(k * 9) * 0.25, Math.atan2(-(by - ay), bx - ax), Math.sin(k * 7) * 0.2); D.scale.setScalar(1)
    D.updateMatrix(); S.mail.setMatrixAt(nm++, D.matrix)
  }
  for (const ml of an_mail) if (ml.on && !ml.ping && nm < 24) put(ml.ax, ml.ay, ml.bx, ml.by, Math.min(1, (an_clock - ml.t0) / ml.dur), 46, 60)
  for (const m of office?.live?.messages ?? []) {
    if (nm >= 24 || !an_old.has(m.id)) continue
    const age = now - m.at
    if (age < 0 || age > FLY_MS) continue
    const A = an_rec.get(m.from) ?? L.door, B = an_rec.get(m.to) ?? L.door
    if (A !== B) put(A.x, A.y, B.x, B.y, age / FLY_MS, 50, 50)
  }
  S.mail.count = nm; S.mail.instanceMatrix.needsUpdate = true
  // ---- 0.9: chồng giấy giao việc nằm trên bàn người nhận (logic an_stacks, hết hạn thì biến mất; lún nhẹ khi vừa đặt)
  let ns = 0, young = false
  if (typeof an_stacks !== 'undefined') for (const k of an_stacks) {
    if (!(k.until > an_clock) || ns >= 16) continue
    const age = an_clock - k.at; if (age < 300) young = true
    const sq = age < 250 ? Math.sin(age / 250 * Math.PI) * 0.15 : 0
    P(D, k.x, k.y, k.z); D.position.y += 0.07 * (1 - sq); D.rotation.set(0, k.yaw, 0); D.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5)
    D.updateMatrix(); S.stack.setMatrixAt(ns++, D.matrix)
  }
  if (ns !== S.stack.count || young) { S.stack.count = ns; S.stack.instanceMatrix.needsUpdate = true; window.O3D?.markShadows?.() } // bóng tĩnh: chỉ vẽ lại khi đổi

  // ---- đồ vật: fx theo Design, hoặc tự nảy/bẹp
  if (S.doorVer !== L.ver || S.roomDoors.some((o) => !o.parent)) { // cửa phòng (Design, room.userData.setOpen): tìm lại khi layout đổi
    S.doorVer = L.ver; S.roomDoors.length = 0
    scene.traverse((o) => { if (o.userData?.setOpen && !o.userData.item) S.roomDoors.push(o) })
  }
  for (const o of S.roomDoors) {
    o.updateMatrixWorld(); const p = o.getWorldPosition(T)
    const rm = L.rooms.find((q) => Math.abs(q.x - p.x) < 0.05 && Math.abs(q.y - p.z) < 0.05) ?? (L.rooms.length === 1 ? L.rooms[0] : null)
    if (rm) o.userData.setOpen(Math.min(1, roomFx(rm, now).doorOpen))
  }
  if (S.world) for (const o of S.world.children) {
    if (o.userData?.setOpen && !o.userData.item) continue
    const it = o.userData?.item
    if (!it) continue
    const fx = furnitureFx(it, now)
    if (typeof o.userData.fx === 'function') { o.userData.fx(fx); joints18(o, it, fx); if (fx.bounce > 0.01 || Math.abs(fx.squash) > 0.005 || Math.abs(fx.tilt) > 0.005) window.O3D?.markShadows?.(); continue }
    joints18(o, it, fx)
    if (fx.bounce || o.userData.anB) {
      o.userData.anB = fx.bounce > 0.01 || Math.abs(fx.squash) > 0.005
      window.O3D?.markShadows?.() // đồ đổ bóng vừa di chuyển
      o.position.y = fx.bounce * B3
      o.scale.set(1 + fx.squash * 0.3, 1 - fx.squash * 0.6, 1 + fx.squash * 0.3)
    }
  }
}
const T = new THREE.Vector3()


// ---- 10.18: khớp động của đồ Design (cửa tủ lạnh, đèn lò, ghế vòng, bộ bi của bàn bida, ghế bàn ăn) ----
const M4 = new THREE.Matrix4(), V = new THREE.Vector3(), Qd = new THREE.Quaternion(), Sd = new THREE.Vector3()
/** Khung bàn (x dọc L, z ngang D) ↔ ô thế giới; bàn không 'along' được Design xoay +90° và dời z = L. */
const tToW = (B, it, x, z) => (B.along ? [it.wx + x, it.wy + z] : [it.wx + z, it.wy + B.L - x])
const wToT = (B, it, X, Y) => (B.along ? [X - it.wx, Y - it.wy] : [B.L - (Y - it.wy), X - it.wx])
function joints18(o, it, fx) {
  const u = o.userData
  if (u.doors && fx.open != null) { const a = 1.7 * fx.open; u.doors[0].rotation.y = -a; u.doors[1].rotation.y = a }
  if (u.ovenLight) u.ovenLight.emissiveIntensity = (fx.on ?? 0) * 1.2
  if (u.swing && it.type === 'hoopChair') { const busy = typeof an_rec !== 'undefined' && [...an_rec.values()].some((r) => r.sc?.item === it && r.sc.ph === 'stay'); u.swing.rotation.z = Math.sin(an_clock / 1400 + it.wx) * (busy ? 0.07 : 0.02) }
  if (u.seats && !it.anSeats) it.anSeats = u.seats.map((sd) => { const [x, y] = [it.wx + sd.x, it.wy + sd.z]; return { x, y, yaw: sd.yaw } }) // logic đọc chỗ ngồi bàn ăn
  const B = u.billiards
  if (B && typeof an_pool !== 'undefined') {
    const G = an_pool.get(it.id)
    if (!G) return
    if (!G.seeded) { // ván mới: dùng chính bộ bi xếp tam giác của bàn (cùng bán kính, cùng vùng chơi)
      G.seeded = true; G.R = B.r
      G.balls = []
      for (let i = 0; i < B.balls.count; i++) { B.balls.getMatrixAt(i, M4); M4.decompose(V, Qd, Sd); const [x, y] = tToW(B, it, V.x, V.z); G.balls.push({ x, y, vx: 0, vy: 0 }) }
      const p = B.play, a = tToW(B, it, p[0], p[1]), b = tToW(B, it, p[2], p[3])
      G.x0 = Math.min(a[0], b[0]); G.x1 = Math.max(a[0], b[0]); G.y0 = Math.min(a[1], b[1]); G.y1 = Math.max(a[1], b[1])
    }
    G.balls.forEach((b, i) => { if (i >= B.balls.count) return; const [x, z] = wToT(B, it, b.x, b.y); M4.makeScale(B.r, B.r, B.r).setPosition(x, B.y, z); B.balls.setMatrixAt(i, M4) })
    B.balls.instanceMatrix.needsUpdate = true
  }
}
