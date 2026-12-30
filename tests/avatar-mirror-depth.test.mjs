import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../assets/vendor/three-0.160.0.module.min.js';
import { solve, toAvatar, POSE } from '../scripts/avatar/solve.mjs';
import { createMannequin } from '../scripts/avatar/rig.mjs';
import { mirrorFrame, addArmDepth, prepareFrame, measureArms } from '../scripts/avatar/mirror-depth.mjs';

// Store, 2026-12-29: "we're kind of missing is depth ... It doesn't go away from the camera" and "if I raise my
// right hand, it's raising his right hand, but I need to be mirrored".
const rest = createMannequin().rest;
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) < eps, `${msg}: ${a} vs ${b}`);
const mp = (x, y, z, visibility = 1) => ({ x, y: -y, z: -z, visibility }); // (x right, y up, z toward camera) -> MediaPipe
function body({ rightUp = false, leftForwardFlat = false } = {}) {
  const w = []; for (let i = 0; i < 33; i++) w[i] = mp(0, 0, 0, 0);
  w[POSE.lShoulder] = mp(0.18, 0.45, 0); w[POSE.rShoulder] = mp(-0.18, 0.45, 0);
  w[POSE.lHip] = mp(0.1, 0, 0); w[POSE.rHip] = mp(-0.1, 0, 0);
  w[POSE.lElbow] = mp(0.18, 0.18, 0); w[POSE.lWrist] = mp(0.18, -0.07, 0);
  w[POSE.rElbow] = mp(-0.18, 0.18, 0); w[POSE.rWrist] = mp(-0.18, -0.07, 0);
  if (rightUp) { w[POSE.rElbow] = mp(-0.18, 0.73, 0); w[POSE.rWrist] = mp(-0.18, 0.98, 0); }
  // Upper arm hanging down, forearm pointing straight at the camera -- but MediaPipe reports almost no depth.
  if (leftForwardFlat) { w[POSE.lWrist] = mp(0.18, 0.24, 0.02); }
  const image = w.map(p => ({ x: 0.5 + p.x, y: 0.5 + p.y }));
  return { world: w, image };
}
const armUp = (r, side) => new THREE.Vector3(0, 1, 0).dot(rest.dirs[side + 'LowerArm'].clone().applyQuaternion(
  r.bones[side + 'UpperArm'].clone().multiply(r.bones[side + 'LowerArm'])));

// Without the mirror: your right hand up -> the avatar's right hand. With it: the avatar's LEFT (same screen side).
{
  const plain = solve({ pose: body({ rightUp: true }) }, rest);
  assert.ok(armUp(plain, 'right') > 0.9 && armUp(plain, 'left') < 0);
  const mirrored = solve(mirrorFrame({ pose: body({ rightUp: true }) }), rest);
  assert.ok(armUp(mirrored, 'left') > 0.9, 'mirrored: the avatar raises its left hand');
  assert.ok(armUp(mirrored, 'right') < 0, 'mirrored: its right hand stays down');
}
// The mirror swaps hands, face blendshapes and the face turn, and leaves the input alone.
{
  const hand = { label: 'Left', world: [{ x: 0.1, y: 0, z: 0 }], image: [{ x: 0.2, y: 0.5 }] };
  const m = Array.from({ length: 16 }, (_, i) => i + 1);
  const f = { face: { matrix: m, blendshapes: { eyeBlinkLeft: 0.9, eyeBlinkRight: 0.1, jawOpen: 0.4 } }, hands: [hand] };
  const out = mirrorFrame(f);
  assert.equal(out.hands[0].label, 'Right'); near(out.hands[0].world[0].x, -0.1, 1e-9, 'hand x flips'); near(out.hands[0].image[0].x, 0.8, 1e-9, 'image x flips');
  assert.deepEqual(out.face.blendshapes, { eyeBlinkRight: 0.9, eyeBlinkLeft: 0.1, jawOpen: 0.4 });
  assert.equal(out.face.matrix[0], 1); assert.equal(out.face.matrix[1], -2); assert.equal(out.face.matrix[4], -5); assert.equal(out.face.matrix[5], 6);
  assert.equal(f.hands[0].label, 'Left', 'input untouched');
  const twice = mirrorFrame(mirrorFrame({ pose: body({ rightUp: true }) }));
  assert.deepEqual(twice.pose.world, body({ rightUp: true }).world, 'mirroring twice gives the original');
}
// Depth: a forearm pointing at the camera looks short; arm depth brings it forward toward the viewer (+Z).
{
  const flat = solve({ pose: body({ leftForwardFlat: true }) }, rest);
  const forward = r => new THREE.Vector3(0, 0, 1).dot(rest.dirs.leftLowerArm.clone().applyQuaternion(r.bones.leftUpperArm.clone().multiply(r.bones.leftLowerArm)));
  assert.ok(forward(flat) < 0.5, 'without depth the forearm barely comes forward: ' + forward(flat));
  const state = {};
  const deep = solve(addArmDepth({ pose: body({ leftForwardFlat: true }) }, state), rest);
  assert.ok(forward(deep) > 0.9, 'with depth the forearm points at the camera: ' + forward(deep));
  // Store, 2026-12-30: arms pushed forward that weren't reaching. A forearm only a little shorter than its length
  // (bent a bit, tracking wobble) gets no depth at all, and depth eases in instead of jumping.
  const slight = body(); slight.world[POSE.lElbow] = mp(0.34, 0.45, 0); slight.world[POSE.lWrist] = mp(0.575, 0.45, 0);
  const st = {}; addArmDepth({ pose: slight }, st);
  near(st.dz.leftlower, 0, 1e-9, 'inside the dead zone: no depth');
  const ease = {}; addArmDepth({ pose: body() }, ease); const first = addArmDepth({ pose: body({ leftForwardFlat: true }) }, ease);
  assert.ok(Math.abs(ease.dz.leftlower) < 0.9 * Math.abs(state.dz.leftlower), 'depth eases in: ' + ease.dz.leftlower + ' vs ' + state.dz.leftlower);
  assert.ok(first.pose.world[POSE.lWrist].z < 0, 'already moving toward the camera');
  // Arm lengths measured at CALIBRATE with arms out; junk is clamped to believable limits.
  const outArms = body(); outArms.world[POSE.lElbow] = mp(0.48, 0.45, 0); outArms.world[POSE.lWrist] = mp(0.76, 0.45, 0);
  outArms.world[POSE.rElbow] = mp(-0.48, 0.45, 0); outArms.world[POSE.rWrist] = mp(-0.76, 0.45, 0);
  const arms = measureArms([outArms.world, outArms.world, outArms.world]);
  near(arms.upper, 0.3 / 0.36, 1e-6, 'upper arm share'); near(arms.lower, 0.28 / 0.36, 1e-6, 'forearm share');
  assert.equal(measureArms([body().world]), null, 'too few samples');
  const huge = body(); huge.world[POSE.lWrist] = mp(2, 0.45, 0); huge.world[POSE.rWrist] = mp(-2, 0.45, 0);
  assert.ok(measureArms([huge.world, huge.world, huge.world]).lower <= 0.8 * 1.15 + 1e-9, 'clamped');
  // A hanging arm keeps its shape.
  const hang = solve(addArmDepth({ pose: body() }, {}), rest);
  near(forward(hang), 0, 0.05, 'a hanging arm stays in plane');
  // MediaPipe sure it's going away from the camera: that sign wins.
  const back = body({ leftForwardFlat: true }); back.world[POSE.lWrist] = mp(0.18, 0.24, -0.2);
  assert.ok(forward(solve(addArmDepth({ pose: back }, {}), rest)) < -0.5, 'reaching back stays back');
}
// prepareFrame does both by default and neither when both are off.
{
  const f = { pose: body({ rightUp: true, leftForwardFlat: true }) };
  assert.equal(prepareFrame(f, { mirror: false, depth: false }), f);
  assert.ok(armUp(solve(prepareFrame(f, { state: {} }), rest), 'left') > 0.9);
}
// Wiring: the tracking page uses it before solving and before sending to the stage, with switches.
const studio = fs.readFileSync(new URL('../scripts/avatar/studio.mjs', import.meta.url), 'utf8');
assert.match(studio, /const m = prepareFrame\(r, \{ mirror: \$\('mirror'\)\?\.checked !== false, depth: \$\('depth'\)\?\.checked !== false, state: depthState \}\);/);
assert.match(studio, /solve\(m, avatar\.rest/); assert.match(studio, /share\(m, t\);/);
const html = fs.readFileSync(new URL('../avatar-studio.html', import.meta.url), 'utf8');
assert.match(html, /id="mirror" type="checkbox" checked/); assert.match(html, /id="depth" type="checkbox" checked/);
console.log('Avatar mirror and arm-depth checks passed');
