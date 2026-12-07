// Chủ sở hữu: Animation-Agent. Hợp đồng: applyPose(rig, pose, dt) — engine đã đặt rig.root ở animPos.
// pose đến từ animPose (35-anim.js, đã làm mượt ở tầng logic). Ở đây: hướng (yaw lò xo tới hạn), ngồi/đứng, lean, squash,
// thở, chân đi/ngồi, đầu nhìn, tai/đuôi, chớp mắt, tay IK 2 xương tới reach/reach2 (ô → 3D), tay tổng hợp theo pose.arms.
// Khớp theo decisions [10:47] Design: root → hips → torso → { head (earL/R), armL/R (vai) → elbowL/R → handL/R }, legL/R, tail;
// tên PLAN 10.3 (upperArm*/forearm*) vẫn nhận. Mặt +X, tay phải +Z. Khớp thiếu → bỏ qua phần đó.
// rig.dims { hipY, seatHipY, ... } → ngồi nâng hông lên mặt ghế; rig.setExpr(expr, pose) gọi khi biểu cảm/chớp đổi.
// Chống giật khi NGỒI: mọi khớp đi qua bộ lọc (slerp/lerp mũ theo dt, không bước nhảy); tay có reach lọc nhanh (τ 18 ms) để vẫn
// chạm đúng lúc contact; thở là sin liên tục; đổi biến thể → mục tiêu tay crossfade theo pose.blend + lọc.
import * as THREE from 'three'

// z px của tầng logic → đơn vị 3D: tới mặt bàn/phím (22 px) tuyến tính → 0,78; cao hơn là điểm theo thân mascot chibi → 0,01/px
// (miệng 44 px ≈ 1,0; đỉnh đầu 57 px ≈ 1,13). Dùng chung với fx3d.mjs.
export const z3 = (z) => (z <= 22 ? z / 28.2 : 0.78 + (z - 22) * 0.01)
const B3 = 1 / 55   // bob/nhảy px → đơn vị
const v = () => new THREE.Vector3()
const T1 = v(), T2 = v(), T3 = v(), T4 = v(), T5 = v(), F = v(), RT = v(), UP = new THREE.Vector3(0, 1, 0)
const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E1 = new THREE.Euler()
const NAMES = ['hips', 'torso', 'head', 'earL', 'earR', 'tail', 'antenna', 'shoulderL', 'shoulderR', 'armL', 'armR', 'elbowL', 'elbowR', 'upperArmL', 'upperArmR', 'forearmL', 'forearmR', 'handL', 'handR', 'legL', 'legR']
const ARMBONES = /^(arm|elbow|upperArm|forearm|hand)/
const LOOK = { screen: [0.12, 0], keys: [0.38, 0], book: [0.32, 0], phone: [0.42, 0], down: [0.5, 0], up: [-0.35, 0], side: [0.05, 0.55] }

function setup(rig) {
  const J = rig.joints ?? {}, st = { rest: {}, cur: {}, yaw: null, yv: 0, xl: 0, xlv: 0, need: 0, hy: 0, hv: 0, shift: 0, sv: 0, t: 0, arms: [null, null], blinkS: 0 }
  for (const n of NAMES) {
    const o = J[n]
    if (!o?.isObject3D) continue
    st.rest[n] = { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() }
    st.cur[n] = { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() }
  }
  const fz = rig.forward === 'z'
  st.F = fz ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0) // trước mặt (cục bộ)
  st.R = fz ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(0, 0, 1) // bên phải = trước × lên
  st.yawOff = fz ? Math.PI / 2 : 0
  // hai tay: chiều dài xương + trục xương lúc nghỉ + vị trí tay nghỉ (cục bộ root) + phía (+1 phải / −1 trái)
  rig.root.updateMatrixWorld(true)
  for (const [k, sd] of [[0, 'L'], [1, 'R']]) {
    const up = J['upperArm' + sd] ?? J['arm' + sd], fo = J['forearm' + sd] ?? J['elbow' + sd], ha = J['hand' + sd]
    if (!up || !fo || !up.parent || !fo.parent || rig.skin) continue // skin (billboard ảnh) / khớp rời: không có tay IK
    const L1 = fo.position.length(), L2 = ha ? ha.position.length() : L1 * 0.9
    const b1 = fo.position.clone().normalize(), b2 = ha ? ha.position.clone().normalize() : b1.clone()
    const sh = up.getWorldPosition(v()), hand = (ha ?? fo).getWorldPosition(v())
    rig.root.worldToLocal(sh); rig.root.worldToLocal(hand)
    const ax = ['x', 'y', 'z'].reduce((m, c) => (Math.abs(b1[c]) > Math.abs(b1[m]) ? c : m), 'y')
    st.arms[k] = { up, fo, ha, L1, L2, b1, b2, ax, sh, rest: hand, side: Math.sign(sh.dot(st.R)) || (sd === 'R' ? 1 : -1),
      cur: null, from: v(), src: '', t: 1e9 }
  }
  st.shY = st.arms[0]?.sh.y ?? st.arms[1]?.sh.y ?? 0.7
  return st
}

const kExp = (dt, tau) => 1 - Math.exp(-dt / tau)
/** Lò xo tới hạn, nghiệm đúng (ổn định với mọi dt). */
function spring(st, x, vk, target, w, s) {
  const d = st[x] - target, c = st[vk] + w * d, e = Math.exp(-w * s)
  st[x] = target + (d + c * s) * e; st[vk] = (st[vk] - w * c * s) * e
}

/** Mục tiêu tay tổng hợp (cục bộ root) theo pose.arms khi không có reach. */
function synth(st, arms, armT, side, A, pose, out) {
  const sh = A.shNow.y, f = st.F, r = st.R, w = Math.sin(armT * Math.PI * 2) // theo vai HIỆN TẠI (ngồi cao hơn đứng)
  let a = null // [trước, lên (tuyệt đối theo vai), phải]
  switch (arms) {
    case 'up': a = [0.05, sh + 0.42 + 0.05 * armT, side * 0.16]; break
    case 'wave': case 'raise': a = side > 0 ? [0.1, sh + 0.34, 0.24 + (arms === 'wave' ? w * 0.08 : 0)] : null; break
    case 'talk': a = [0.27, sh - 0.14 + 0.05 * Math.sin(armT * 6.283 + side), side * 0.12]; break
    case 'carry': case 'book': case 'type': case 'mouse': case 'write': a = [0.26, sh - 0.14, side * 0.11]; break
    case 'point': a = side > 0 ? [0.45, sh - 0.02, 0.1] : null; break
    case 'fold': a = [0.16, sh - 0.2, -side * 0.07]; break
    case 'phone': a = [0.2, sh - 0.05, side * 0.05]; break
    case 'call': a = side > 0 ? [0.05, (st.headLy ?? sh + 0.2) + 0.1, 0.2] : null; break // 0.9: điện thoại áp tai (theo cằm thật của rig, pushOut đẩy ra ngoài đầu)
    case 'cup': a = side > 0 ? [0.14, sh - 0.12 + 0.18 * armT, 0.06] : null; break
    case 'chin': a = side > 0 ? [0.16, sh + 0.12, 0.03] : null; break
    case 'penMouth': case 'tapPen': a = side > 0 ? [0.14, sh + 0.08, 0.04] : null; break
    case 'penEar': a = side > 0 ? [0.0, sh + 0.24, 0.17] : null; break
    case 'scratch': a = side > 0 ? [0.0, sh + 0.36, 0.08 + w * 0.03] : null; break
  }
  if (!a) {
    // 10.17: tay thả lỏng sát thân, khuỷu hơi gập cố định (0,86 chiều dài tay); đi bộ: con lắc nhỏ ≤ ~20° ngược pha chân
    const Lr = (A.L1 + A.L2) * 0.86
    out.copy(A.shNow).addScaledVector(f, 0.03).addScaledVector(r, side * 0.015).setY(A.shNow.y - Lr)
    if (pose.act === 'walk') { const a = Math.sin(pose.step * Math.PI * 2) * 0.33 * side; out.addScaledVector(f, Math.sin(a) * Lr).setY(A.shNow.y - Math.cos(a) * Lr) }
    return out
  }
  return out.copy(f).multiplyScalar(a[0]).addScaledVector(r, a[2]).setY(a[1])
}

/** IK 2 xương: đặt upperArm/forearm để cổ tay tới `target` (thế giới); khuỷu theo `pole` (thế giới). */
function ik(A, target, pole) {
  const up = A.up, par = up.parent
  par.updateMatrixWorld(true)
  const S = T1.copy(up.position), T = par.worldToLocal(T2.copy(target))
  const inv = Q1.copy(par.getWorldQuaternion(Q2)).invert(), pl = T3.copy(pole).applyQuaternion(inv)
  const d = T4.subVectors(T, S), len = Math.max(1e-4, d.length()), u = d.divideScalar(len)
  // ngoài tầm: dãn tối đa 1,05× (10.15); phần thiếu bù bằng nghiêng thân + dịch hông (ghế) lại gần
  const k = Math.min(1.05, Math.max(1, len / ((A.L1 + A.L2) * 0.999))), L1 = A.L1 * k, L2 = A.L2 * k // 10.15: gần như không dãn tay
  up.scale[A.ax] *= k
  const dist = Math.min(len, (L1 + L2) * 0.999)
  const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, L1 * L1 - a * a))
  pl.addScaledVector(u, -pl.dot(u)); if (pl.lengthSq() < 1e-6) pl.set(0, -1, 0).addScaledVector(u, -u.y)
  pl.normalize()
  const E = T5.copy(S).addScaledVector(u, a).addScaledVector(pl, h)
  const dir1 = T2.subVectors(E, S).normalize()
  up.quaternion.setFromUnitVectors(A.b1, dir1)
  const Tc = T3.copy(S).addScaledVector(u, dist), dir2 = Tc.sub(E).normalize().applyQuaternion(Q1.copy(up.quaternion).invert())
  dir2[A.ax] /= k; dir2.normalize() // bù phần dãn của khung cha
  A.fo.quaternion.setFromUnitVectors(A.b2, dir2)
  if (A.ha) A.ha.quaternion.identity()
}

let errOnce = false
/** Bọc an toàn: một rig lỗi (vd. skin ảnh người dùng) không bao giờ làm hỏng cả frame; lỗi chỉ log 1 lần. */
// ---- 10.17: đồ cầm tay gắn vào BÀN TAY (cốc, sách, tài liệu, điện thoại, cục giấy, bút) — geometry/material dùng chung ----
let PROPS = null
function propMesh(kind) {
  if (!PROPS) {
    const M = (c, r = 0.5, e) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...(e ? { emissive: e, emissiveIntensity: 0.6 } : {}) })
    PROPS = {
      cup: [new THREE.CylinderGeometry(0.045, 0.038, 0.1, 12), M('#f2efe8', 0.35)],
      book: [new THREE.BoxGeometry(0.2, 0.035, 0.15), M('#c0503a', 0.6)],
      doc: [new THREE.BoxGeometry(0.16, 0.006, 0.22), M('#fbfaf6', 0.8)],
      phone: [new THREE.BoxGeometry(0.06, 0.11, 0.012), M('#1c1f26', 0.3, '#3a6cff')],
      ball: [new THREE.IcosahedronGeometry(0.06, 1), M('#f4f4f0', 0.9)],
      pen: [new THREE.CylinderGeometry(0.007, 0.007, 0.14, 6), M('#2b5cff', 0.4)],
      pad: [new THREE.BoxGeometry(0.15, 0.03, 0.08), M('#22242c', 0.4, '#5a3cff')], // tay cầm game (10.18)
      food: [new THREE.CylinderGeometry(0.09, 0.07, 0.04, 14), M('#f1e3c8', 0.6)], // hộp cơm/đĩa
      cue: [new THREE.CylinderGeometry(0.008, 0.012, 1.2, 6), M('#b58a5a', 0.5)], // cơ bida
      stack: [new THREE.BoxGeometry(0.24, 0.14, 0.3), M('#f6f0dc', 0.85)], // 0.9: chồng giấy giao việc (bê 2 tay, gắn root giữa 2 bàn tay)
    }
  }
  const d = PROPS[kind]
  if (!d) return null
  const m = new THREE.Mesh(d[0], d[1]); m.castShadow = true; m.userData.noShadow = false; m.name = 'prop:' + kind
  return m
}
const PEN_ARMS = new Set(['write', 'penMouth', 'penEar', 'tapPen', 'notes'])
/** Gắn/đổi prop theo pose.holding (hoặc bút theo arms) vào tay đang với (reach) — mỗi rig 1 prop, chỉ đổi khi loại đổi. */
function syncProp(rig, st, pose) {
  const kind = pose.holding ?? (PEN_ARMS.has(pose.arms) ? 'pen' : null)
  const J = rig.joints ?? {}, hand = kind === 'stack' ? rig.root : (pose.reach?.hand === 'L' ? J.handL : J.handR) ?? J.handR ?? J.handL
  if (!hand) return
  if (kind === 'stack' && st.prop?.parent === hand && J.handL && J.handR) { // chồng giấy: giữa hai bàn tay, xoay theo thân
    J.handL.getWorldPosition(C1); J.handR.getWorldPosition(C2); hand.worldToLocal(C1.add(C2).multiplyScalar(0.5))
    st.prop.position.set(C1.x, C1.y + 0.02, C1.z); st.prop.rotation.set(0, 0, 0)
  }
  if (st.propKind === kind && st.prop?.parent === hand) return
  if (st.prop) st.prop.removeFromParent()
  st.prop = kind ? propMesh(kind) : null; st.propKind = kind
  if (!st.prop) return
  const sc = 1 / (rig.dims?.scale ?? 1) // hand cục bộ đã ×scale
  st.prop.scale.setScalar(sc); st.prop.position.set(0, -0.05 * sc, 0)
  if (kind === 'book' || kind === 'doc') st.prop.position.y = -0.04 * sc
  if (kind === 'pen') st.prop.rotation.z = Math.PI / 2
  if (kind === 'stack') { st.prop.scale.setScalar(1); hand.add(st.prop); return syncProp(rig, st, pose) }
  if (kind === 'cue') { st.prop.rotation.x = Math.PI / 2; st.prop.position.z = 0.3 * sc } // ponytail: cơ thẳng theo trục tay
  hand.add(st.prop)
}

// ---- ràng buộc tay ngoài thân: capsule thân (torso → cổ) + cầu đầu, bán kính theo dims.scale ----
const C1 = new THREE.Vector3(), C2 = new THREE.Vector3(), C3 = new THREE.Vector3()
function bodyShape(rig, st) {
  const J = rig.joints ?? {}, sc = rig.dims?.scale ?? 1
  if (!J.torso || !J.head) return null
  J.torso.getWorldPosition(C1); J.head.getWorldPosition(C2)
  return { a: C1, b: C2, rb: 0.17 * sc + 0.02, hc: C3.copy(C2).setY(C2.y + 0.16 * sc), rh: 0.2 * sc + 0.02 }
}
function insideBody(rig, st, p) {
  const B = bodyShape(rig, st)
  if (!B) return false
  const ab = T2.subVectors(B.b, B.a), t = Math.max(0, Math.min(1, T3.subVectors(p, B.a).dot(ab) / (ab.lengthSq() || 1)))
  return p.distanceTo(T4.copy(B.a).addScaledVector(ab, t)) < B.rb || p.distanceTo(B.hc) < B.rh
}
/** Đẩy đích tay ra ngoài capsule thân và cầu đầu (giữ hướng đẩy ngang/ra trước). */
function pushOut(rig, st, p) {
  const B = bodyShape(rig, st)
  if (!B) return
  const ab = T2.subVectors(B.b, B.a), t = Math.max(0, Math.min(1, T3.subVectors(p, B.a).dot(ab) / (ab.lengthSq() || 1)))
  const c = T4.copy(B.a).addScaledVector(ab, t), d = T5.subVectors(p, c), l = d.length()
  if (l < B.rb) { if (l < 1e-4) d.set(0, 0, 1); p.copy(c).addScaledVector(d.normalize(), B.rb) }
  const dh = T5.subVectors(p, B.hc), lh = dh.length()
  if (lh < B.rh) { if (lh < 1e-4) dh.set(0, 0, 1); p.copy(B.hc).addScaledVector(dh.normalize(), B.rh) }
}

export function applyPose(rig, pose, dt) {
  try { poseRig(rig, pose, dt) } catch (e) {
    if (!errOnce) { errOnce = true; console.warn('applyPose lỗi, bỏ qua rig này:', e) }
    if (rig) rig._noArms = true // lần sau bỏ phần tay/IK của rig này
  }
}
function poseRig(rig, pose, dt) {
  if (!pose || !rig?.root) return
  rig.root.userData.anRig = rig // để script chụp kiểm tra đọc trạng thái rig
  const st = rig._anim ?? (rig._anim = setup(rig)), J = rig.joints ?? {}, s = Math.min(0.05, Math.max(0, (dt || 0) / 1000)), ms = s * 1000
  st.t += s
  const rest = st.rest, sit = pose.sit ?? (pose.act === 'sit' ? 1 : 0)

  // 1. hướng: yaw liên tục theo heading (tile) hoặc dir, cộng xoay ghế; lò xo tới hạn theo cung ngắn nhất
  const hd = pose.heading ?? ({ SE: 0, SW: Math.PI / 2, NW: Math.PI, NE: -Math.PI / 2 }[pose.dir] ?? 0)
  const want = Math.atan2(-Math.sin(hd), Math.cos(hd)) + st.yawOff + (pose.chairRot ?? 0)
  if (st.yaw === null) st.yaw = want
  const dy = Math.atan2(Math.sin(want - st.yaw), Math.cos(want - st.yaw))
  const y0 = st.yaw; st.yaw = want - dy; spring(st, 'yaw', 'yv', want, 14, s); if (!Number.isFinite(st.yaw)) st.yaw = y0
  rig.root.rotation.y = st.yaw

  // với tới vật xa (ghế cách bàn phím): trượt hông ≤ 0,45 rồi cúi thân thêm ≤ 0,5 rad (dùng nhu cầu frame trước)
  // ponytail: tốt hơn là ghế sát bàn (REQ Feature/Design)
  spring(st, 'shift', 'sv', Math.min(0.18, st.need ?? 0), 18, s) // dịch hông/ghế lại gần ≤ 0,18 (không dài tay)
  spring(st, 'xl', 'xlv', Math.min(0.6, Math.max(0, (st.need ?? 0) - 0.18) * 2.2), 14, s) // rồi nghiêng thân ≤ 0,6 rad
  // 2. đặt lại tư thế nghỉ (mục tiêu) rồi cộng lệch
  for (const n in rest) { const o = J[n]; o.position.copy(rest[n].p); o.quaternion.copy(rest[n].q); o.scale.copy(rest[n].s) }
  const F = st.F, Rv = st.R, axL = Rv // trục ngang: xoay quanh trục phải = cúi/ngửa
  const breathe = Math.sin(st.t * 2.1) * (sit > 0.5 ? 0.012 : 0.008) // thở: sin liên tục, không phụ thuộc trạng thái rời rạc
  // ngồi: hông lên mặt ghế; pose.seatH (đv thế giới) cho ghế lười/sofa/ghế băng (10.17), dims cục bộ × dims.scale
  const lift = rig.dims ? ((pose.seatH != null ? pose.seatH / (rig.dims.scale ?? 1) : rig.dims.seatHipY) - rig.dims.hipY) * sit : -0.07 * sit
  spring(st, 'hy', 'hv', -(pose.bob ?? 0) * B3 + lift, 30, s)
  if (J.hips) {
    J.hips.position.y += st.hy
    J.hips.position.addScaledVector(F, st.shift)
    const sq = pose.squash ?? 0
    J.hips.scale.multiply(T1.set(1 + sq * 0.5 + breathe, 1 - sq - breathe * 0.5, 1 + sq * 0.5 + breathe))
  }
  if (J.torso) J.torso.quaternion.multiply(Q1.setFromAxisAngle(axL, (rig.forward === 'z' ? 1 : -1) * ((pose.lean ?? 0) * 0.9 + (st.xl ?? 0))))
    .multiply(Q2.setFromAxisAngle(F, (pose.lag ?? 0) * 0.08))
  if (J.head) {
    const lk = typeof pose.look === 'object' && pose.look ? [0.1, Math.atan2(pose.look.dx ?? 0, 1) * 0.5] : LOOK[pose.look] ?? [0, 0]
    J.head.quaternion.multiply(Q1.setFromAxisAngle(axL, (rig.forward === 'z' ? 1 : -1) * lk[0])).multiply(Q2.setFromAxisAngle(UP, lk[1]))
  }
  const ear = pose.ear ?? 0, tail = pose.tail ?? 0
  if (J.earL) J.earL.quaternion.multiply(Q1.setFromAxisAngle(F, ear * 0.45))
  if (J.earR) J.earR.quaternion.multiply(Q1.setFromAxisAngle(F, -ear * 0.45))
  if (J.antenna) J.antenna.quaternion.multiply(Q1.setFromAxisAngle(axL, (pose.antenna ?? 0) * 0.45)).multiply(Q2.setFromAxisAngle(F, (pose.lag ?? 0) * 0.25)) // 10.14 robot
  if (typeof rig.setEyes === 'function') rig.setEyes(pose.eyeGlow ?? 0.4, pose.eyeX ?? 0, pose.eyeY ?? 0, pose.eyeColor ?? undefined) // 10.14: mắt robot (Design vẽ)
  if (J.tail) J.tail.quaternion.multiply(Q1.setFromAxisAngle(UP, tail * 0.7)).multiply(Q2.setFromAxisAngle(axL, Math.min(0, tail) * 0.4))
  // chân: ngồi gập 90° (vắt chân lên bàn thêm), đi bộ đánh chân theo step (0 khi ngồi)
  const sw = Math.sin((pose.step ?? 0) * Math.PI * 2) * 0.55 * (pose.act === 'walk' ? 1 : 0) * (1 - sit)
  const bend = sit * (Math.PI / 2 + (pose.act === 'feetUp' ? 0.45 : 0)), sg = rig.forward === 'z' ? -1 : 1
  if (J.legL) J.legL.quaternion.multiply(Q1.setFromAxisAngle(axL, sg * (bend + sw)))
  if (J.legR) J.legR.quaternion.multiply(Q1.setFromAxisAngle(axL, sg * (bend - sw)))

  // 2b. lọc mũ khớp thân (trước IK để vai đã ở vị trí cuối; xương tay có bộ lọc riêng ở mục tiêu) → không khớp nào nhảy cóc khi đổi biến thể
  const kq = kExp(ms, 60)
  for (const n in rest) {
    if (ARMBONES.test(n) && st.arms.some((A) => A && (A.up === J[n] || A.fo === J[n] || A.ha === J[n]))) continue
    const o = J[n], c = st.cur[n]
    c.q.slerp(o.quaternion, kq); c.p.lerp(o.position, kq); c.s.lerp(o.scale, kq)
    o.quaternion.copy(c.q); o.position.copy(c.p); o.scale.copy(c.s)
  }
  // 3. tay: reach/reach2 (thế giới, gán cho tay có vai gần hơn) hoặc mục tiêu tổng hợp crossfade theo blend
  rig.root.updateMatrixWorld(true)
  st.headLy = J.head ? rig.root.worldToLocal(J.head.getWorldPosition(T1)).y : undefined // cằm (cục bộ root) cho tay 'call'
  // (không cấp phát mỗi frame: vector tạm nằm trong st)
  const W = st.W ?? (st.W = [v(), v()]), shw = st.shw ?? (st.shw = [v(), v()]), gl = st.gl ?? (st.gl = [v(), v()]), pole = st.pole ?? (st.pole = v())
  const R0 = pose.reach ?? pose.reach2, R1 = pose.reach && pose.reach2 ? pose.reach2 : null, nR = R0 ? (R1 ? 2 : 1) : 0
  const tgt = st.tgt ?? (st.tgt = [null, null]); tgt[0] = tgt[1] = null
  if (nR) {
    W[0].set(R0.x, z3(R0.z ?? 0), R0.y); if (R1) W[1].set(R1.x, z3(R1.z ?? 0), R1.y)
    for (let k = 0; k < 2; k++) { const A = st.arms[k]; if (A) rig.root.localToWorld(shw[k].copy(A.sh).setY(A.sh.y + lift)) } // vai nghỉ (+ nâng khi ngồi)
    const a0 = st.arms[0], a1 = st.arms[1]
    if (nR === 1) tgt[a1 && (!a0 || shw[1].distanceTo(W[0]) <= shw[0].distanceTo(W[0])) ? 1 : 0] = W[0]
    else { const swap = a0 && a1 && shw[0].distanceTo(W[0]) + shw[1].distanceTo(W[1]) > shw[0].distanceTo(W[1]) + shw[1].distanceTo(W[0]); tgt[swap ? 1 : 0] = W[0]; tgt[swap ? 0 : 1] = W[1] }
    let need = 0 // khoảng thiếu tính từ vai lúc chưa trượt/cúi
    for (let k = 0; k < 2; k++) { const A = st.arms[k]; if (A && tgt[k]) need = Math.max(need, shw[k].distanceTo(tgt[k]) - (A.L1 + A.L2) * 1.0) }
    st.need = need
  } else st.need = 0
  const fw = T4.copy(F).applyQuaternion(rig.root.quaternion), rt = T5.copy(Rv).applyQuaternion(rig.root.quaternion)
  const fwx = fw.x, fwz = fw.z, rtx = rt.x, rtz = rt.z
  for (let k = 0; k < 2; k++) {
    const A = st.arms[k]
    if (!A || rig._noArms || rig.skin || !A.up.parent) continue
    const side = A.side
    let goal, src
    if (tgt[k]) { goal = tgt[k]; src = 'reach' }
    else {
      A.shNow = rig.root.worldToLocal(A.up.getWorldPosition(A.shNow ?? v()))
      const a = synth(st, pose.arms, pose.armT ?? 0, side, A, pose, T4)
      const b = synth(st, pose.prevArms ?? pose.arms, pose.armT ?? 0, side, A, pose, T5)
      goal = rig.root.localToWorld(gl[k].copy(b.lerp(a, pose.blend ?? 1))); src = 'synth'
    }
    if (!A.cur) A.cur = goal.clone()
    if (src !== A.src) { A.src = src; A.from.copy(A.cur); A.t = 0 }
    A.t += ms
    // reach: nội suy 200 ms khi đổi nguồn rồi bám đúng đích; tổng hợp: lọc τ 70 ms
    if (A.t < 200) { // đổi nguồn: nội suy quanh VAI (hướng slerp + độ dài lerp) → không đi tắt sát vai làm khuỷu bật ngang
      const sw = A.up.getWorldPosition(T1), k = (t => t * t * (3 - 2 * t))(A.t / 200)
      const a0 = T2.subVectors(A.from, sw), b0 = T3.subVectors(goal, sw), la = a0.length(), lb = b0.length()
      Q1.setFromUnitVectors(a0.normalize(), b0.normalize()); Q2.identity().slerp(Q1, k)
      A.cur.copy(a0.applyQuaternion(Q2).multiplyScalar(la + (lb - la) * k)).add(sw)
    }
    else if (src === 'reach') A.cur.copy(goal) // logic đã làm mượt reach → bám đúng để chạm trùng frame contact
    else A.cur.lerp(goal, kExp(ms, 70))
    // 10.17: khuỷu chỉ ra SAU và hơi ra ngoài (không "cánh gà"); đích và khuỷu ở ngoài khối thân/đầu (đệm 0,02)
    pushOut(rig, st, A.cur)
    // không hoạt cảnh nào với ra SAU lưng: đích sau mặt phẳng vai (đích lọt vào thân, yaw còn đang xoay) → kéo ra trước vai
    { const sw = A.up.getWorldPosition(T1), b = fwx * (A.cur.x - sw.x) + fwz * (A.cur.z - sw.z)
      if (b < 0.06) { A.cur.x += fwx * (0.06 - b); A.cur.z += fwz * (0.06 - b); pushOut(rig, st, A.cur) } }
    pole.set(-0.75 * fwx + side * 0.22 * rtx, -0.35, -0.75 * fwz + side * 0.22 * rtz)
    A.q1 ??= A.up.quaternion.clone(); A.q2 ??= A.fo.quaternion.clone()
    ik(A, A.cur, pole)
    if (insideBody(rig, st, A.fo.getWorldPosition(T1))) { pole.set(-0.35 * fwx + side * 0.9 * rtx, -0.2, -0.35 * fwz + side * 0.9 * rtz); ik(A, A.cur, pole) } // khuỷu chạm thân → bẻ ra ngoài
    // trong lúc đổi nguồn: giới hạn tốc độ góc vai/khuỷu (≤ 9 rad/s); khi bám reach thì không giới hạn để chạm đúng contact
    if (A.t < 260) { const mx = 9 * s; A.up.quaternion.copy(A.q1.rotateTowards(A.up.quaternion, mx)); A.fo.quaternion.copy(A.q2.rotateTowards(A.fo.quaternion, mx)) }
    A.q1.copy(A.up.quaternion); A.q2.copy(A.fo.quaternion)
  }

  syncProp(rig, st, pose)
  // 5. mặt: chớp mắt nội suy (logic đã là sin), Design vẽ
  st.blinkS += ((pose.blink ?? 0) - st.blinkS) * kExp(ms, 25)
  const fk = `${pose.expr}|${Math.round(st.blinkS * 4)}`
  if (typeof rig.setExpr === 'function' && fk !== st.faceKey) { st.faceKey = fk; rig.setExpr(pose.expr, { ...pose, blink: Math.round(st.blinkS * 4) / 4 }) }
  else if (J.body && !J.hips) { J.body.position.y = st.hy; rig.root.rotation.y = st.yaw } // stub Bước 0: capsule
}
