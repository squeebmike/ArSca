// Avatar Studio motion solver (store, 2026-12-25: "Completely replace our physical camera appearances with 3D avatars ...
// Avatars mirror our actual movements as close to 1:1 as possible in real time"). Pure math, no DOM: MediaPipe face /
// pose / hand results in, humanoid bone rotations and face expressions out.
//
// Spaces. "Avatar space": +X is the avatar's own left, +Y up, +Z toward the camera (the viewer). The avatar copies you
// anatomically -- raise your right hand and it raises its right hand, which appears on the viewer's left, the same as a
// real camera shows you. MediaPipe world landmarks (x to image right, y down, z away from the camera) map to avatar space
// as (x, -y, -z); its face transformation matrix (x right, y up, z toward the camera) maps as it is.
//
// Rig. VRM humanoid bone names. Every bone's rest rotation is the identity (a "normalized" rig in a T-pose), so a bone's
// rest direction is just the offset to its child. A pose is each bone's LOCAL rotation.
import * as THREE from '../../assets/vendor/three-0.160.0.module.min.js';
import { keepArmsOut } from './collide.mjs';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const I = new THREE.Quaternion();

// MediaPipe pose landmark indices.
export const POSE = { nose: 0, lShoulder: 11, rShoulder: 12, lElbow: 13, rElbow: 14, lWrist: 15, rWrist: 16, lHip: 23, rHip: 24 };
// Hand landmark chains: [first joint ... tip] for each finger, and the VRM bones each segment drives.
export const FINGERS = {
  Thumb: { joints: [1, 2, 3, 4], bones: ['ThumbMetacarpal', 'ThumbProximal', 'ThumbDistal'] },
  Index: { joints: [5, 6, 7, 8], bones: ['IndexProximal', 'IndexIntermediate', 'IndexDistal'] },
  Middle: { joints: [9, 10, 11, 12], bones: ['MiddleProximal', 'MiddleIntermediate', 'MiddleDistal'] },
  Ring: { joints: [13, 14, 15, 16], bones: ['RingProximal', 'RingIntermediate', 'RingDistal'] },
  Little: { joints: [17, 18, 19, 20], bones: ['LittleProximal', 'LittleIntermediate', 'LittleDistal'] },
};
export const SIDES = ['left', 'right'];

export const toAvatar = p => V(p.x, -p.y, -p.z);

// Rotation that turns `from` into `to` (both unit), the shortest way.
export function aim(from, to) { return Q().setFromUnitVectors(from.clone().normalize(), to.clone().normalize()); }

// One bone of an aim chain: its world rotation is the parent's, turned so the bone's rest direction points at `target`.
// Returns { world, local }.
export function aimBone(parentWorld, restDir, target) {
  if (!(target.lengthSq() > 1e-12)) return { world: parentWorld.clone(), local: Q() };
  const current = restDir.clone().applyQuaternion(parentWorld);
  const world = aim(current, target).multiply(parentWorld);
  return { world, local: parentWorld.clone().invert().multiply(world) };
}

// A rotation from two axes: `x` (exact) and `y` (made perpendicular to x).
export function basis(x, y) {
  const X = x.clone().normalize(), Y = y.clone().sub(X.clone().multiplyScalar(X.dot(y))).normalize(), Z = V().crossVectors(X, Y);
  return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
}

// The chest's world rotation from the shoulders (and the hips when they are in view): x runs right shoulder -> left
// shoulder, y up the spine.
export function chestRotation(pose) {
  const L = pose[POSE.lShoulder], R = pose[POSE.rShoulder];
  if (!L || !R) return null;
  const x = toAvatar(L).sub(toAvatar(R));
  let up = V(0, 1, 0);
  const lh = pose[POSE.lHip], rh = pose[POSE.rHip];
  if (lh && rh && (lh.visibility ?? 1) > 0.6 && (rh.visibility ?? 1) > 0.6) {
    const mid = toAvatar(L).add(toAvatar(R)).multiplyScalar(0.5), hip = toAvatar(lh).add(toAvatar(rh)).multiplyScalar(0.5);
    up = mid.sub(hip);
  }
  return basis(x, up);
}

// Hand world rotation from hand world landmarks: fingers forward (wrist -> middle knuckle), across the knuckles
// (pinky -> index). At rest (T-pose, palms down) the left hand's fingers point +X, the right's -X, and both hands'
// index sides point +Z.
const HAND_REST = { left: basisMatrix(V(1, 0, 0), V(0, 0, 1)), right: basisMatrix(V(-1, 0, 0), V(0, 0, 1)) };
function basisMatrix(f, s) { const F = f.clone().normalize(), S = s.clone().sub(F.clone().multiplyScalar(F.dot(s))).normalize(); return new THREE.Matrix4().makeBasis(F, S, V().crossVectors(F, S)); }
export function handRotation(side, hand) {
  const w = toAvatar(hand[0]), f = toAvatar(hand[9]).sub(w), s = toAvatar(hand[5]).sub(toAvatar(hand[17]));
  if (!(f.lengthSq() > 1e-12 && s.lengthSq() > 1e-12)) return null;
  const m = basisMatrix(f, s).multiply(HAND_REST[side].clone().invert());
  return Q().setFromRotationMatrix(m);
}

// Splits a hand's local rotation (relative to the forearm) into twist about the forearm axis and the rest (swing).
// `forearm` takes WRIST.forearmShare of the twist (up to WRIST.forearmTwist); the hand keeps the rest, with its swing
// held to WRIST.swing and its own twist to WRIST.twist. Returns { forearm, hand } local quaternions.
export const WRIST = { swing: 1.3, twist: 0.5, forearmShare: 0.75, forearmTwist: 1.9 };
const angleOf = q => 2 * Math.acos(Math.min(1, Math.abs(q.w)));
const scaleRot = (q, k) => Q().slerpQuaternions(I, q.w < 0 ? new THREE.Quaternion(-q.x, -q.y, -q.z, -q.w) : q, k);
const capRot = (q, max) => { const a = angleOf(q); return a > max ? scaleRot(q, max / a) : q.clone(); };
export function limitWrist(local, axis) {
  if (!axis) return { forearm: Q(), hand: capRot(local, WRIST.swing) };
  const a = axis.clone().normalize(), p = V(local.x, local.y, local.z).projectOnVector(a);
  let twist = new THREE.Quaternion(p.x, p.y, p.z, local.w);
  if (twist.lengthSq() < 1e-12) twist = Q(); else twist.normalize();
  if (twist.w < 0) twist.set(-twist.x, -twist.y, -twist.z, -twist.w);
  const swing = local.clone().multiply(twist.clone().invert());
  const forearm = capRot(scaleRot(twist, WRIST.forearmShare), WRIST.forearmTwist);
  const handTwist = capRot(forearm.clone().invert().multiply(twist), WRIST.twist);
  // local = swing * twist = forearm * (forearm^-1 swing forearm) * (forearm^-1 twist).
  return { forearm, hand: forearm.clone().invert().multiply(capRot(swing, WRIST.swing)).multiply(forearm).multiply(handTwist) };
}

// Head world rotation from the face landmarker's 4x4 facial transformation matrix (column-major).
export function headRotation(matrixData) {
  if (!matrixData || matrixData.length < 16) return null;
  const m = new THREE.Matrix4().fromArray(Array.from(matrixData));
  const r = new THREE.Matrix4().extractRotation(m);
  return Q().setFromRotationMatrix(r);
}

// Which detected hand is which: the one nearest each pose wrist in the image. (The hand landmarker's own "Left/Right"
// label assumes a mirrored picture, so it is not trusted.) hands: [{ image:[21 {x,y}], world:[21 {x,y,z}] }].
export function assignHands(hands = [], poseImage = null) {
  const out = { left: null, right: null };
  if (!hands.length) return out;
  if (!poseImage) { if (hands.length === 1) out[hands[0].label === 'Left' ? 'right' : 'left'] = hands[0]; else { out.left = hands[0]; out.right = hands[1]; } return out; }
  const dist = (h, i) => { const a = h.image[0], b = poseImage[i]; return b ? Math.hypot(a.x - b.x, a.y - b.y) : Infinity; };
  if (hands.length === 1) { const h = hands[0]; out[dist(h, POSE.lWrist) <= dist(h, POSE.rWrist) ? 'left' : 'right'] = h; return out; }
  const [a, b] = hands;
  if (dist(a, POSE.lWrist) + dist(b, POSE.rWrist) <= dist(a, POSE.rWrist) + dist(b, POSE.lWrist)) { out.left = a; out.right = b; }
  else { out.left = b; out.right = a; }
  return out;
}

// Face expressions (VRM 1.0 presets) from MediaPipe's ARKit-style blendshapes. `cal` holds the resting values from
// calibration so a resting face reads as neutral.
const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
const remap = (x, lo, hi) => clamp01((x - lo) / Math.max(1e-6, hi - lo));
export function expressions(bs = {}, cal = {}, { swapEyes = false } = {}) {
  const g = k => Number(bs[k] || 0);
  const blinkOpen = cal.blink ?? 0.1, jawRest = cal.jaw ?? 0.03;
  let bl = remap(g('eyeBlinkLeft'), blinkOpen + 0.15, 0.75), br = remap(g('eyeBlinkRight'), blinkOpen + 0.15, 0.75);
  if (swapEyes) [bl, br] = [br, bl];
  const jaw = remap(g('jawOpen'), jawRest + 0.02, 0.55), funnel = g('mouthFunnel'), pucker = g('mouthPucker');
  const smile = (g('mouthSmileLeft') + g('mouthSmileRight')) / 2, stretch = (g('mouthStretchLeft') + g('mouthStretchRight')) / 2;
  const ou = clamp01(pucker * 1.4), oh = clamp01(funnel * 1.5) * Math.max(jaw, 0.3);
  const lookYaw = (g('eyeLookOutLeft') - g('eyeLookInLeft') + g('eyeLookInRight') - g('eyeLookOutRight')) / 2;
  const lookPitch = ((g('eyeLookUpLeft') + g('eyeLookUpRight')) - (g('eyeLookDownLeft') + g('eyeLookDownRight'))) / 2;
  return {
    blinkLeft: bl, blinkRight: br,
    aa: clamp01(jaw * (1 - ou) * (1 - Math.min(1, oh))), oh: clamp01(oh), ou, ee: clamp01(stretch * 1.6), ih: clamp01((smile * 0.5 + g('mouthUpperUpLeft') * 0.5) * jaw),
    happy: clamp01(remap(smile, 0.15, 0.7)), angry: clamp01(remap((g('browDownLeft') + g('browDownRight')) / 2, 0.15, 0.6)),
    sad: clamp01(remap((g('mouthFrownLeft') + g('mouthFrownRight')) / 2, 0.1, 0.5)),
    surprised: clamp01(remap(g('browInnerUp'), 0.3, 0.8) * remap((g('eyeWideLeft') + g('eyeWideRight')) / 2, 0.1, 0.5) * 1.5),
    lookYaw: lookYaw * 30, lookPitch: lookPitch * 20,
  };
}

// The whole solve. `rest` = { dirs: { boneName: Vector3 } } in avatar space (from the avatar). `cal.head` is the head's
// resting world rotation (calibration), so looking straight at the camera reads as straight ahead.
// Returns { bones: { name: local Quaternion }, expr, present: { face, pose, left, right }, root: {x,y,z}|null }.
export function solve({ face = null, pose = null, hands = [] } = {}, rest, cal = {}, opts = {}) {
  const bones = {}, present = { face: false, pose: false, left: false, right: false };
  const dir = n => rest.dirs[n];
  // Whole body (store, 2026-12-29: "if I get closer, my head gets closer ... Are we going to track this thing in 3D?"):
  // how far the head has moved from where it was at calibration. Toward the camera bends the body forward (a lean);
  // side to side and up/down move the whole avatar.
  const hipsSeen = [POSE.lHip, POSE.rHip].every(i => (pose?.world?.[i]?.visibility ?? 0) > 0.6);
  const body = bodyFromFace(face?.matrix, cal.pos, cal.body ?? opts.body ?? true, { poseLean: hipsSeen });
  // Torso: half the twist in the spine, the rest in the chest.
  let chestW = Q();
  const c0 = pose?.world ? chestRotation(pose.world) : null;
  const c = c0 && body.lean ? Q().setFromAxisAngle(V(1, 0, 0), body.lean).multiply(c0) : c0;
  if (c) {
    present.pose = true;
    const spineW = Q().slerpQuaternions(I, c, 0.5);
    bones.spine = spineW.clone(); bones.chest = spineW.clone().invert().multiply(c); chestW = c;
  } else if (body.lean) {
    bones.spine = Q().setFromAxisAngle(V(1, 0, 0), body.lean); chestW = bones.spine.clone();
  }
  const shoulderW = chestW; // shoulder bones stay at rest; arms hang off the chest.
  // Arms.
  const sideKeys = { left: ['lShoulder', 'lElbow', 'lWrist'], right: ['rShoulder', 'rElbow', 'rWrist'] };
  const lowerW = {}, seenArm = {}, pts = {};
  for (const side of SIDES) {
    const [s, e, w] = sideKeys[side].map(k => pose?.world?.[POSE[k]]);
    seenArm[side] = !!(s && e && w && Math.min(s.visibility ?? 1, e.visibility ?? 1, w.visibility ?? 1) > (opts.minVisibility ?? 0.5));
    sideKeys[side].forEach((k, i) => { const p = [s, e, w][i]; if (p) pts[k] = toAvatar(p); });
  }
  // Arms can't go through the body or each other (collide.mjs). Only arms that are tracked take part.
  if (c0 && (cal.collide ?? opts.collide ?? true) && seenArm.left && seenArm.right) keepArmsOut(pts, V(0, 1, 0).applyQuaternion(c0));
  else if (c0 && (cal.collide ?? opts.collide ?? true) && (seenArm.left || seenArm.right)) {
    const one = { lShoulder: pts.lShoulder, rShoulder: pts.rShoulder };
    if (seenArm.left) { one.lElbow = pts.lElbow; one.lWrist = pts.lWrist; } else { one.rElbow = pts.rElbow; one.rWrist = pts.rWrist; }
    keepArmsOut(one, V(0, 1, 0).applyQuaternion(c0));
  }
  for (const side of SIDES) {
    const [s, e, w] = sideKeys[side].map(k => pts[k]);
    if (!seenArm[side] || !dir(side + 'UpperArm') || !dir(side + 'LowerArm')) { lowerW[side] = null; continue; }
    const up = aimBone(shoulderW, dir(side + 'UpperArm'), e.clone().sub(s));
    const lo = aimBone(up.world, dir(side + 'LowerArm'), w.clone().sub(e));
    bones[side + 'UpperArm'] = up.local; bones[side + 'LowerArm'] = lo.local; lowerW[side] = lo.world;
  }
  // Hands and fingers.
  // A list straight from the tracker is sorted here; { left, right } (from the stage's wire format) is sorted already.
  const assigned = Array.isArray(hands) ? assignHands(hands, pose?.image || null) : { left: hands?.left || null, right: hands?.right || null };
  for (const side of SIDES) {
    const h = assigned[side];
    if (!h?.world || !lowerW[side]) continue;
    const rawHandW = handRotation(side, h.world);
    if (!rawHandW) continue;
    present[side] = true;
    // A real wrist only bends so far, and turning the palm over happens in the forearm: most of the hand's twist goes
    // to the forearm bone, and what's left is kept inside a wrist's range (store, 2026-12-30: "the hands are all
    // twisted up").
    const limited = limitWrist(lowerW[side].clone().invert().multiply(rawHandW), dir(side + 'LowerArm'));
    bones[side + 'LowerArm'] = bones[side + 'LowerArm'].clone().multiply(limited.forearm);
    lowerW[side] = lowerW[side].clone().multiply(limited.forearm);
    bones[side + 'Hand'] = limited.hand;
    const handW = lowerW[side].clone().multiply(limited.hand);
    for (const f of Object.values(FINGERS)) {
      let parent = handW;
      for (let k = 0; k < f.bones.length; k++) {
        const name = side + f.bones[k], d = dir(name);
        if (!d) break;
        const a = toAvatar(h.world[f.joints[k]]), b = toAvatar(h.world[f.joints[k + 1]]);
        const r = aimBone(parent, d, b.sub(a));
        bones[name] = r.local; parent = r.world;
      }
    }
  }
  // Head and neck: about a third of the turn in the neck.
  let expr = null;
  const hw = face?.matrix ? headRotation(face.matrix) : null;
  if (hw) {
    present.face = true;
    const head = cal.head ? hw.clone().multiply(cal.head.clone().invert()) : hw;
    const neckW = Q().slerpQuaternions(chestW, head, 0.35);
    bones.neck = chestW.clone().invert().multiply(neckW); bones.head = neckW.clone().invert().multiply(head);
  }
  if (face?.blendshapes) expr = expressions(face.blendshapes, cal, opts);
  return { bones, expr, present, root: body.root };
}

// The face tracker's transformation matrix carries the head's position in centimetres (x right, y up, z toward the
// camera, so z is minus the distance). Against the calibrated rest position: lean = forward bend of the spine
// (radians, + toward the camera), root = how far to move the whole avatar (metres). Off, or not calibrated: nothing.
// Store, 2026-12-30 ("It doesn't really work as far as the leaning"): a few centimetres of head wobble are ignored;
// coming closer is split between a bend and moving the whole avatar toward the camera (a bend alone barely shows to a
// camera straight in front); and when the body tracker already sees the lean (hips in view), only the move is added.
export const BODY = { torso: 0.55, maxLean: 0.45, maxBack: 0.25, maxSide: 0.45, maxUp: 0.3, upShare: 0.7, dead: 0.03, bendShare: 0.5, maxNear: 0.3, maxFar: 0.15 };
export function bodyFromFace(matrix, restPos, on = true, { poseLean = false } = {}) {
  if (!on || !matrix || matrix.length < 16 || !Array.isArray(restPos) || restPos.length !== 3) return { lean: 0, root: null };
  const raw = [0, 1, 2].map(i => (Number(matrix[12 + i]) - restPos[i]) / 100);
  if (!raw.every(Number.isFinite)) return { lean: 0, root: null };
  const clampN = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const d = raw.map(x => Math.sign(x) * Math.max(0, Math.abs(x) - BODY.dead));
  const bend = poseLean ? 0 : d[2] * BODY.bendShare, move = d[2] - bend;
  const lean = clampN(Math.atan2(bend, BODY.torso), -BODY.maxBack, BODY.maxLean);
  // Leaning in also drops the head a little; don't count that drop as sinking down.
  const leanDrop = BODY.torso * (1 - Math.cos(lean));
  return { lean, root: { x: clampN(d[0], -BODY.maxSide, BODY.maxSide), y: clampN((d[1] + leanDrop) * BODY.upShare, -BODY.maxUp, BODY.maxUp), z: clampN(move, -BODY.maxFar, BODY.maxNear) } };
}
