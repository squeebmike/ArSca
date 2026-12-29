import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../assets/vendor/three-0.160.0.module.min.js';
import { solve, bodyFromFace, BODY, POSE } from '../scripts/avatar/solve.mjs';
import { createMannequin } from '../scripts/avatar/rig.mjs';
import { encodeFrame, decodeFrame } from '../scripts/avatar/wire.mjs';
import { pickHeld, handsBox, holdGeometry, HeldTracker, cleanHeld, sidesCode, HeldItem, NOT_HELD } from '../scripts/avatar/held.mjs';
import { mirrorFrame } from '../scripts/avatar/mirror-depth.mjs';

// Store, 2026-12-29: "Can the avatar actually hold the book? ... put what I'm holding in my hands" and "if I get closer,
// my head gets closer ... Are we going to track this thing in 3D?"
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) < eps, `${msg}: ${a} vs ${b}`);
const rest = createMannequin().rest;
const faceAt = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];

// ── whole body ──
{
  assert.deepEqual(bodyFromFace(faceAt(0, 0, -50), null), { lean: 0, root: null }, 'not calibrated: nothing moves');
  assert.deepEqual(bodyFromFace(faceAt(0, 0, -30), [0, 0, -50], false), { lean: 0, root: null }, 'switched off: nothing moves');
  const still = bodyFromFace(faceAt(0, 0, -50), [0, 0, -50]);
  near(still.lean, 0, 1e-9, 'at rest no lean'); near(still.root.x, 0, 1e-9, 'at rest no slide');
  const closer = bodyFromFace(faceAt(0, 0, -35), [0, 0, -50]);
  assert.ok(closer.lean > 0.2 && closer.lean <= BODY.maxLean, 'leaning 15 cm in bends forward: ' + closer.lean);
  assert.ok(bodyFromFace(faceAt(0, 0, -70), [0, 0, -50]).lean < 0, 'leaning back bends back');
  near(bodyFromFace(faceAt(0, 0, 50), [0, 0, -50]).lean, BODY.maxLean, 1e-9, 'lean is capped');
  near(bodyFromFace(faceAt(10, 0, -50), [0, 0, -50]).root.x, 0.1, 1e-9, 'sliding 10 cm moves 10 cm');
  near(bodyFromFace(faceAt(200, 0, -50), [0, 0, -50]).root.x, BODY.maxSide, 1e-9, 'sliding is capped');
  assert.ok(bodyFromFace(faceAt(0, 20, -50), [0, 0, -50]).root.y > 0.1, 'standing up raises the avatar');
  // In the solve: the spine bends toward the camera (+Z) and the root offset comes out.
  const up = new THREE.Vector3(0, 1, 0);
  const lean = solve({ face: { matrix: faceAt(0, 0, -35), blendshapes: {} } }, rest, { pos: [0, 0, -50] });
  assert.ok(up.clone().applyQuaternion(lean.bones.spine).z > 0.15, 'spine leans toward the camera');
  assert.ok(lean.root && lean.root.x === 0, 'root offset returned');
  const off = solve({ face: { matrix: faceAt(0, 0, -35), blendshapes: {} } }, rest, { pos: [0, 0, -50], body: false });
  assert.equal(off.bones.spine, undefined); assert.equal(off.root, null);
  // Mirror me flips the slide: moving to your right moves the avatar to the same screen side.
  near(bodyFromFace(mirrorFrame({ face: { matrix: faceAt(10, 0, -50) } }).face.matrix, [0, 0, -50]).root.x, -0.1, 1e-9, 'mirrored slide');
  // The rest position and the switch travel to the stage.
  const d = encodeFrame({ face: { matrix: faceAt(1, 2, -40), blendshapes: {} } }, { pos: [1.234, -2, -48.5], body: false }, 1);
  const back = decodeFrame(JSON.parse(JSON.stringify(d)));
  assert.deepEqual(back.cal.pos, [1.23, -2, -48.5]); assert.equal(back.cal.body, false);
  assert.equal(decodeFrame(encodeFrame({}, {}, 1)).cal.pos, null);
  assert.equal(decodeFrame({ ...d, c: { ...d.c, p: [1, 'x', 3] } }).cal.pos, null, 'bad rest position dropped');
}

// ── what I'm holding ──
// A hand: 21 points around (x, y) in picture coordinates, fingers up.
const hand = (x, y) => ({ image: Array.from({ length: 21 }, (_, i) => ({ x: x + ((i % 5) - 2) * 0.006, y: y - Math.floor(i / 4) * 0.012 })) });
{
  const book = { box: { x: 0.4, y: 0.2, w: 0.2, h: 0.45 }, label: 'kite', score: 0.26 };
  const tv = { box: { x: 0.38, y: 0.2, w: 0.24, h: 0.45 }, label: 'tv', score: 0.9 };
  const far = { box: { x: 0.0, y: 0.0, w: 0.1, h: 0.1 }, label: 'book', score: 0.9 };
  const hands = [hand(0.42, 0.55)];
  assert.equal(pickHeld([book], hands).label, 'kite', 'a comic the detector calls a kite still counts when your hand is on it');
  assert.equal(pickHeld([tv, far], hands), null, 'a TV, or a book on the shelf with no hand on it, does not count');
  assert.ok(NOT_HELD.has('person'));
  assert.equal(pickHeld([{ ...book, score: 0.1 }], hands), null, 'too unsure');
  assert.equal(pickHeld([{ ...book, box: { x: 0, y: 0, w: 0.9, h: 0.9 } }], hands), null, 'half the picture is background');
  // Backup grip: both hands up, a book's width apart, level.
  const pose = []; pose[11] = { x: 0.6, y: 0.6 }; pose[12] = { x: 0.4, y: 0.6 };
  const box = handsBox([hand(0.42, 0.55), hand(0.58, 0.55)], pose, 16 / 9);
  assert.ok(box && box.box.w > 0.1 && box.box.h > box.box.w, 'a comic-shaped box between the hands');
  assert.equal(handsBox([hand(0.42, 0.55), hand(0.58, 0.3)], pose, 16 / 9), null, 'hands not level');
  assert.equal(handsBox([hand(0.2, 0.55), hand(0.95, 0.55)], pose, 16 / 9), null, 'hands too far apart');
  assert.equal(handsBox([hand(0.42, 0.55)], pose, 16 / 9), null, 'one hand');
  // Seen twice before showing, then held through a short miss, let go after a while.
  const tr = new HeldTracker();
  assert.equal(tr.update(book, 0), null); assert.ok(tr.update(book, 200)); assert.ok(tr.update(null, 800)); assert.equal(tr.update(null, 2000), null);
  // Where it sits relative to the hand, in shoulder-widths, in the mirrored frame.
  const imgPose = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5 })); imgPose[11] = { x: 0.6, y: 0.6 }; imgPose[12] = { x: 0.4, y: 0.6 };
  imgPose[15] = { x: 0.43, y: 0.55 }; imgPose[16] = { x: 0.7, y: 0.8 };
  const raw = { hands: [{ ...hand(0.42, 0.55), world: [] }], pose: { image: imgPose, world: null } };
  const geo = holdGeometry(book.box, mirrorFrame(raw), { mirror: true, aspect: 16 / 9 });
  assert.ok(geo, 'geometry found'); assert.deepEqual(geo.sides, ['right'], 'in the mirror your left hand is the avatar\'s right');
  assert.ok(geo.rel.cy < 0, 'the book is above the grip'); assert.ok(geo.rel.h > geo.rel.w, 'portrait');
  assert.equal(sidesCode(['left', 'right']), 'lr'); assert.equal(sidesCode(['right']), 'r');
  // The wire check: only a small JPEG and sane numbers.
  const ok = { img: 'data:image/jpeg;base64,AAAA', r: { cx: 0, cy: -0.5, w: 0.9, h: 1.4 }, s: 'lr' };
  assert.deepEqual(cleanHeld(ok), ok);
  assert.equal(cleanHeld({ ...ok, img: 'javascript:alert(1)' }).img, null, 'not a JPEG data URL: no picture');
  assert.equal(cleanHeld({ ...ok, r: { cx: 99, cy: 0, w: 1, h: 1 } }), null);
  assert.equal(cleanHeld({ ...ok, s: 'x' }), null); assert.equal(cleanHeld(null), null);
}
// The card lands in the avatar's hands, sized to the avatar.
{
  const scene = new THREE.Scene(), man = createMannequin(); scene.add(man.root);
  const item = new HeldItem(scene);
  item.set({ r: { cx: 0, cy: -0.5, w: 0.9, h: 1.4 }, s: 'lr', img: null }, 0);
  item.front.map = new THREE.Texture(); // as if the picture loaded
  item.update(man, 100, true);
  assert.equal(item.mesh.visible, true);
  const shoulders = man.bonePosition('leftUpperArm').distanceTo(man.bonePosition('rightUpperArm'));
  near(item.mesh.scale.y, 1.4 * shoulders, 1e-6, 'height in shoulder-widths');
  const grip = man.bonePosition('leftMiddleProximal').add(man.bonePosition('rightMiddleProximal')).multiplyScalar(0.5);
  near(item.mesh.position.x, grip.x, 1e-6, 'centred between the hands');
  near(item.mesh.position.y, grip.y + 0.5 * shoulders, 1e-6, 'above the grip');
  item.update(man, 5000, true); for (let i = 0; i < 30; i++) item.update(man, 5000, true);
  assert.equal(item.mesh.visible, false, 'put down: it goes away');
}
// Wiring.
const studio = fs.readFileSync(new URL('../scripts/avatar/studio.mjs', import.meta.url), 'utf8');
assert.match(studio, /pickHeld\(held\.detector\.detect\(video, t\), r\.hands\) \|\| handsBox\(/);
assert.match(studio, /link\.ws\.send\(JSON\.stringify\(\{ type: 'held', d \}\)\)/);
assert.match(studio, /pos: lastM \? \[12, 13, 14\]\.map\(i => lastM\[i\]\) : null/);
const stage = fs.readFileSync(new URL('../scripts/avatar/stage.mjs', import.meta.url), 'utf8');
assert.match(stage, /else if \(m\.type === 'held'\) onHeld\(m\.seat, m\.d\);/);
assert.match(stage, /s\.held\.update\(s\.rig, now, !liveSelect\(\)\)/);
const room = fs.readFileSync(new URL('../scripts/live-studio-room.mjs', import.meta.url), 'utf8');
assert.match(room, /message\.length > \(message\.startsWith\('\{"type":"held"'\) \? 120000 : 8000\)/);
assert.match(room, /const d = cleanHeld\(m\.d\), out = JSON\.stringify\(\{ type: 'held', seat: a\.seat, d \}\);/);
assert.ok(fs.existsSync(new URL('../assets/vendor/mediapipe/models/efficientdet_lite0.tflite', import.meta.url)), 'the detector model is bundled');
const html = fs.readFileSync(new URL('../avatar-studio.html', import.meta.url), 'utf8');
assert.match(html, /id="body" type="checkbox" checked/); assert.match(html, /id="held" type="checkbox" checked/);
console.log('Avatar whole-body motion and held-item checks passed');
