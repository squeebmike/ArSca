import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three-0.160.0.module.min.js';
import { solve, aimBone, chestRotation, handRotation, headRotation, assignHands, expressions, toAvatar, POSE } from '../scripts/avatar/solve.mjs';
import { OneEuro, PoseSmoother, ExpressionSmoother } from '../scripts/avatar/filter.mjs';
import { createMannequin, driveList, childOf } from '../scripts/avatar/rig.mjs';

// Avatar Studio (store, 2026-12-25): webcam tracking -> 3D avatar. The math, without a camera.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) < eps, `${msg}: ${a} vs ${b}`);
const angle = q => new THREE.Quaternion().angleTo(q);
// MediaPipe world landmarks are (x right in the image, y down, z away from the camera); avatar space is (x, -y, -z).
const mp = (x, y, z, visibility = 1) => ({ x, y: -y, z: -z, visibility });

const man = createMannequin(), rest = man.rest;
for (const b of driveList()) assert.ok(rest.dirs[b], 'the mannequin has a rest direction for ' + b);
assert.equal(childOf('leftUpperArm'), 'leftLowerArm');
assert.equal(childOf('rightIndexIntermediate'), 'rightIndexDistal');
assert.equal(childOf('leftThumbDistal'), null);
near(rest.dirs.leftUpperArm.x, 1, 1e-6, 'left arm points +X at rest');
near(rest.dirs.rightLowerArm.x, -1, 1e-6, 'right arm points -X at rest');

// A body in a T-pose, facing the camera: the person's left shoulder is on the image right (+x).
function tpose({ leftArm = 'out', rightArm = 'out' } = {}) {
  const w = [];
  for (let i = 0; i < 33; i++) w[i] = mp(0, 0, 0, 0);
  w[POSE.lShoulder] = mp(0.18, 0.45, 0); w[POSE.rShoulder] = mp(-0.18, 0.45, 0);
  w[POSE.lHip] = mp(0.1, 0, 0); w[POSE.rHip] = mp(-0.1, 0, 0);
  w[POSE.lElbow] = leftArm === 'down' ? mp(0.18, 0.18, 0) : leftArm === 'up' ? mp(0.18, 0.73, 0) : mp(0.46, 0.45, 0);
  w[POSE.lWrist] = leftArm === 'down' ? mp(0.18, -0.07, 0) : leftArm === 'up' ? mp(0.18, 0.98, 0) : mp(0.71, 0.45, 0);
  w[POSE.rElbow] = rightArm === 'forward' ? mp(-0.18, 0.45, 0.28) : mp(-0.46, 0.45, 0);
  w[POSE.rWrist] = rightArm === 'forward' ? mp(-0.18, 0.45, 0.53) : mp(-0.71, 0.45, 0);
  return { world: w, image: null };
}

// T-pose -> every arm bone at rest.
{
  const r = solve({ pose: tpose() }, rest);
  assert.equal(r.present.pose, true);
  for (const b of ['spine', 'chest', 'leftUpperArm', 'leftLowerArm', 'rightUpperArm', 'rightLowerArm']) near(angle(r.bones[b]), 0, 1e-3, b + ' rests in a T-pose');
}
// Arm down at the side: the left upper arm turns 90 degrees, pointing down; the elbow stays straight.
{
  const r = solve({ pose: tpose({ leftArm: 'down' }) }, rest);
  const d = rest.dirs.leftUpperArm.clone().applyQuaternion(r.bones.leftUpperArm);
  near(d.y, -1, 0.02, 'left upper arm points down'); near(angle(r.bones.leftLowerArm), 0, 0.05, 'straight elbow');
  const up = solve({ pose: tpose({ leftArm: 'up' }) }, rest), u = rest.dirs.leftUpperArm.clone().applyQuaternion(up.bones.leftUpperArm);
  near(u.y, 1, 0.02, 'arm raised points up');
}
// Right arm reaching toward the camera: the avatar's right arm points +Z (toward the viewer).
{
  const r = solve({ pose: tpose({ rightArm: 'forward' }) }, rest);
  const d = rest.dirs.rightUpperArm.clone().applyQuaternion(r.bones.rightUpperArm);
  near(d.z, 1, 0.02, 'reaching toward the camera');
}
// Body turned (the person turns to their left): the chest yaws about +Y.
{
  const p = tpose(), turn = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 6);
  for (const i of [POSE.lShoulder, POSE.rShoulder, POSE.lHip, POSE.rHip]) { const v = toAvatar(p.world[i]).applyQuaternion(turn); p.world[i] = mp(v.x, v.y, v.z); }
  const c = chestRotation(p.world), e = new THREE.Euler().setFromQuaternion(c, 'YXZ');
  near(e.y, Math.PI / 6, 0.01, 'chest yaw follows the shoulders');
  const r = solve({ pose: p }, rest);
  near(new THREE.Euler().setFromQuaternion(r.bones.spine.clone().multiply(r.bones.chest), 'YXZ').y, Math.PI / 6, 0.01, 'spine + chest add up to the turn');
}
// Hidden hips (desk camera): the torso still solves from the shoulders.
{
  const p = tpose(); p.world[POSE.lHip].visibility = 0.1; p.world[POSE.rHip].visibility = 0.1;
  assert.ok(chestRotation(p.world));
}
// Low-visibility arm (out of frame): not posed at all, so it eases back to rest instead of flailing.
{
  const p = tpose({ leftArm: 'down' }); p.world[POSE.lWrist].visibility = 0.1;
  const r = solve({ pose: p }, rest);
  assert.ok(!r.bones.leftUpperArm, 'arm out of frame is left to the smoother');
}

// Hands: a flat left hand, palm down, fingers along +X (avatar space) matches the rest pose.
function flatHand(side, curl = 0) {
  const sx = side === 'left' ? 1 : -1, pts = [];
  const put = (i, x, y, z) => { pts[i] = mp(x * sx, y, z); };
  put(0, 0, 0, 0);
  put(1, 0.02, -0.01, 0.025); put(2, 0.045, -0.01, 0.045); put(3, 0.065, -0.01, 0.06); put(4, 0.085, -0.01, 0.07);
  const rows = { 5: 0.024, 9: 0, 13: -0.015, 17: -0.032 };
  for (const [base, z] of Object.entries(rows)) {
    const b = Number(base); put(b, 0.085, 0, z);
    // Curled fingers bend downward (toward the palm side, -Y) from the first knuckle.
    const seg = [0.042, 0.026, 0.022]; let x = 0.085, y = 0, a = 0;
    for (let k = 1; k <= 3; k++) { a += curl; x += seg[k - 1] * Math.cos(a); y -= seg[k - 1] * Math.sin(a); put(b + k, x, y, z); }
  }
  return pts;
}
{
  near(angle(handRotation('left', flatHand('left'))), 0, 0.02, 'flat left hand = rest');
  near(angle(handRotation('right', flatHand('right'))), 0, 0.02, 'flat right hand = rest');
  const image = [{ x: 0.3, y: 0.5 }];
  const hands = [{ world: flatHand('left', 0.6), image, label: 'Right' }];
  const pose = tpose(); pose.image = []; pose.image[POSE.lWrist] = { x: 0.3, y: 0.5 }; pose.image[POSE.rWrist] = { x: 0.8, y: 0.5 };
  const r = solve({ pose, hands }, rest);
  assert.equal(r.present.left, true); assert.equal(r.present.right, false);
  near(angle(r.bones.leftHand), 0, 0.03, 'flat hand on a straight arm: wrist at rest');
  near(angle(r.bones.leftIndexIntermediate), 0.6, 0.05, 'a curled finger bends each joint');
  const tip = rest.dirs.leftIndexProximal.clone().applyQuaternion(r.bones.leftIndexProximal);
  assert.ok(tip.y < -0.4, 'the finger curls toward the palm');
}
// Which hand is which comes from the pose wrists, not the hand model's own label.
{
  const poseImage = []; poseImage[POSE.lWrist] = { x: 0.7, y: 0.5 }; poseImage[POSE.rWrist] = { x: 0.3, y: 0.5 };
  const a = { image: [{ x: 0.31, y: 0.5 }], label: 'Left' }, b = { image: [{ x: 0.69, y: 0.52 }], label: 'Right' };
  const out = assignHands([a, b], poseImage);
  assert.equal(out.right, a); assert.equal(out.left, b);
  assert.equal(assignHands([b], poseImage).left, b);
}

// Head: identity matrix = looking straight at the camera; a 30 degree turn splits between neck and head.
{
  const m = new THREE.Matrix4().makeRotationY(Math.PI / 6).toArray();
  near(angle(headRotation(new THREE.Matrix4().toArray())), 0, 1e-6, 'straight ahead');
  const r = solve({ face: { matrix: m, blendshapes: {} } }, rest);
  const total = r.bones.neck.clone().multiply(r.bones.head);
  near(new THREE.Euler().setFromQuaternion(total, 'YXZ').y, Math.PI / 6, 0.01, 'neck + head = the head turn');
  assert.ok(angle(r.bones.neck) > 0.05 && angle(r.bones.head) > 0.1, 'both the neck and the head turn');
  // Calibration: if you sit with your head turned 30 degrees, that pose becomes straight ahead.
  const cal = { head: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 6) };
  const c = solve({ face: { matrix: m, blendshapes: {} } }, rest, cal);
  near(angle(c.bones.neck.clone().multiply(c.bones.head)), 0, 1e-3, 'calibrated rest pose reads as neutral');
}
// Face expressions from blendshapes.
{
  const open = expressions({ jawOpen: 0.6 });
  assert.ok(open.aa > 0.9, 'open jaw -> aa');
  const rest0 = expressions({ eyeBlinkLeft: 0.12, eyeBlinkRight: 0.1, jawOpen: 0.03 });
  assert.equal(rest0.blinkLeft, 0); assert.equal(rest0.aa, 0, 'a resting face is neutral');
  const wink = expressions({ eyeBlinkLeft: 0.85, eyeBlinkRight: 0.05 });
  assert.equal(wink.blinkLeft, 1); assert.equal(wink.blinkRight, 0);
  assert.equal(expressions({ eyeBlinkLeft: 0.85 }, {}, { swapEyes: true }).blinkRight, 1, 'swap eyes option');
  assert.ok(expressions({ mouthSmileLeft: 0.8, mouthSmileRight: 0.8 }).happy > 0.9);
  assert.ok(expressions({ mouthPucker: 0.7 }).ou > 0.9);
}

// Smoothing: holding still removes jitter; a real move is followed quickly.
{
  const f = new OneEuro({ minCutoff: 1, beta: 0.5 });
  let t = 0, out = [];
  for (let i = 0; i < 60; i++) { t += 33; out.push(f.filter(1 + (i % 2 ? 0.01 : -0.01), t)); }
  const spread = Math.max(...out.slice(30)) - Math.min(...out.slice(30));
  assert.ok(spread < 0.01, 'jitter reduced: ' + spread);
  for (let i = 0; i < 6; i++) { t += 33; out.push(f.filter(2, t)); }
  assert.ok(out.at(-1) > 1.8, 'a real move is followed within ~200 ms: ' + out.at(-1));
}
// Tracking loss: a bone not seen for a while eases back to rest.
{
  const s = new PoseSmoother({ holdMs: 200, fadeMs: 400 }), q = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 1.2);
  let t = 0;
  for (let i = 0; i < 30; i++) s.update({ leftUpperArm: q }, (t += 16));
  near(angle(s.q.leftUpperArm), 1.2, 0.05, 'follows the arm');
  for (let i = 0; i < 6; i++) s.update({}, (t += 16));
  assert.ok(angle(s.q.leftUpperArm) > 1.1, 'a brief dropout is held');
  for (let i = 0; i < 90; i++) s.update({}, (t += 16));
  assert.ok(angle(s.q.leftUpperArm) < 0.05, 'a lost arm returns to rest: ' + angle(s.q.leftUpperArm));
  const e = new ExpressionSmoother();
  e.update({ aa: 1 }, 0); e.update({ aa: 1 }, 30);
  for (let i = 0; i < 60; i++) e.update(null, 300 + i * 16);
  assert.ok(e.v.aa < 0.05, 'a lost face relaxes');
}
// The mannequin takes a pose and expressions.
{
  const r = solve({ pose: tpose({ leftArm: 'down' }) }, rest);
  man.setPose(r.bones); man.setExpressions({ blinkLeft: 1, aa: 1 });
  man.root.updateMatrixWorld(true);
  const hand = man.nodes.leftHand.getWorldPosition(V(0, 0, 0)), shoulder = man.nodes.leftUpperArm.getWorldPosition(V(0, 0, 0));
  assert.ok(hand.y < shoulder.y - 0.4, 'the mannequin\'s hand hangs below its shoulder');
}
console.log('avatar solve ok');
// The page is wired to its local pieces (nothing loaded from a CDN).
{
  const fs = await import('node:fs');
  const html = fs.readFileSync('avatar-studio.html', 'utf8');
  assert.match(html, /<script type="module" src="scripts\/avatar\/studio\.mjs"><\/script>/);
  assert.doesNotMatch(html + fs.readFileSync('scripts/avatar/studio.mjs', 'utf8') + fs.readFileSync('scripts/avatar/tracker.mjs', 'utf8'), /https?:\/\/(?!localhost)[a-z]/i, 'no CDN or remote calls');
  for (const f of ['assets/vendor/mediapipe/vision_bundle.mjs', 'assets/vendor/mediapipe/wasm/vision_wasm_internal.wasm', 'assets/vendor/mediapipe/models/face_landmarker.task', 'assets/vendor/mediapipe/models/pose_landmarker_lite.task', 'assets/vendor/mediapipe/models/hand_landmarker.task', 'assets/vendor/three-vrm-3.7.0.module.min.js', 'assets/vendor/three-addons/GLTFLoader.js'])
    assert.ok(fs.existsSync(f), f);
  assert.doesNotMatch(fs.readFileSync('assets/vendor/three-vrm-3.7.0.module.min.js', 'utf8'), /from\s*["']three["']/, 'three-vrm uses the bundled three.js');
  console.log('avatar studio files ok');
}
// The blank cartoon test avatar is a real VRM 1.0: every bone the tracker drives, eye bones, and the face shapes.
{
  const fs = await import('node:fs');
  const { GLTFLoader } = await import('../assets/vendor/three-addons/GLTFLoader.js');
  const VRM = await import('../assets/vendor/three-vrm-3.7.0.module.min.js');
  const buf = fs.readFileSync('assets/avatars/mana-blank.vrm');
  const loader = new GLTFLoader(); loader.register(p => new VRM.VRMLoaderPlugin(p));
  const gltf = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '');
  const vrm = gltf.userData.vrm;
  assert.equal(vrm.meta.metaVersion, '1'); assert.equal(vrm.meta.name, 'Mana Pocket Blank');
  for (const b of [...driveList(), 'hips', 'upperChest', 'leftEye', 'rightEye', 'leftUpperLeg', 'rightFoot']) assert.ok(vrm.humanoid.getNormalizedBoneNode(b), 'bone ' + b);
  for (const e of ['blinkLeft', 'blinkRight', 'blink', 'aa', 'ih', 'ou', 'ee', 'oh', 'happy', 'angry', 'sad', 'surprised']) assert.ok(vrm.expressionManager.getExpression(e), 'face shape ' + e);
  assert.equal(vrm.expressionManager.getExpression('happy').overrideBlink, 'none', 'smiling never stops a blink');
  let skinned = 0; gltf.scene.traverse(o => { if (o.isSkinnedMesh) skinned++; });
  assert.equal(skinned, 2, 'body and face are skinned meshes');
  // Arms out along +X / -X in the rest pose, like the solver expects.
  const n = b => vrm.humanoid.getNormalizedBoneNode(b).position;
  assert.ok(n('leftLowerArm').x > 0.2 && Math.abs(n('leftLowerArm').y) < 1e-6, 'T-pose');
  assert.ok(n('rightLowerArm').x < -0.2);
  console.log('blank avatar ok');
}
