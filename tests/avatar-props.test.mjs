// Show props (scripts/avatar/props.mjs + props-config.mjs): the hat comes off and goes back on however it was turned,
// flies when thrown, lands and settles on the counter, can be picked back up; settings and the wire are checked.
import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three-0.160.0.module.min.js';
import { PropSim, measureRig, handCurl, Grip, defaultBox } from '../scripts/avatar/props.mjs';
import { cleanPropsConfig, cleanPropsWire, addGear, counterBooks, PROPS_DEFAULTS, cleanBook } from '../scripts/avatar/props-config.mjs';

// A stand-in skeleton: bones hang straight off the root, so the test can put a hand exactly where it wants.
function fakeRig() {
  const root = new THREE.Group(), nodes = {};
  const at = { hips: [0, 0.95, 0], neck: [0, 1.4, 0], head: [0, 1.5, 0], leftUpperArm: [0.15, 1.35, 0], rightUpperArm: [-0.15, 1.35, 0],
    leftHand: [0.6, 1.35, 0], rightHand: [-0.6, 1.35, 0], leftMiddleProximal: [0.69, 1.35, 0], rightMiddleProximal: [-0.69, 1.35, 0] };
  for (const [n, p] of Object.entries(at)) { const o = new THREE.Object3D(); o.position.set(...p); root.add(o); nodes[n] = o; }
  return { root, nodes, boneNode: n => nodes[n] || null, setPose() {}, update() {}, setExpressions() {} };
}
const hand = closed => Array.from({ length: 21 }, (_, i) => {
  if (i === 0) return { x: 0, y: 0, z: 0 };
  if (i === 9) return { x: 0, y: 1, z: 0 };
  return [8, 12, 16, 20].includes(i) ? { x: 0, y: closed ? 0.9 : 2, z: 0 } : { x: 0, y: 0.5, z: 0 };
});
const OPEN = hand(false), FIST = hand(true);

assert.ok(handCurl(OPEN) > 1.9 && handCurl(FIST) < 1, 'a fist is tighter than an open hand');
{ const g = new Grip(); assert.equal(g.update(FIST, 0), true); assert.equal(g.update(hand(false).map((p, i) => [8, 12, 16, 20].includes(i) ? { ...p, y: 1.45 } : p), 10), true, 'between close and open stays closed'); assert.equal(g.update(OPEN, 20), false); }

const scene = new THREE.Scene(), rig = fakeRig(); scene.add(rig.root);
const m = measureRig(rig);
assert.ok(m.counterY < 0.95 && m.counterY > 0.7, 'the counter is a little under the hips');
const sim = new PropSim();
const seat = { hat: 'cap', glove: 'gauntlet', hand: 'r', mic: 'mic' };
const books = [{ img: 'https://images.penguinrandomhouse.com/cover/d/1', label: 'A', ratio: 25, seat: 0 }];
sim.configure(seat, books, m);
const ids = () => Object.fromEntries(sim.wire().p.map(e => [e[0], e[1]]));
assert.deepEqual(ids(), { hat: 'H', glove: 'R', mic: 'F', b0: 'F' }, 'hat on, glove on the right hand, the rest loose on the counter');

let t = 0;
const tick = (hands, n = 1) => { for (let i = 0; i < n; i++) { t += 16; sim.step(rig, hands, 0.016, t); } };
const moveHand = (x, y, z, rotY = 0) => { const h = rig.nodes.rightHand, f = rig.nodes.rightMiddleProximal; h.position.set(x, y, z); h.rotation.set(0, rotY, 0); f.position.set(x - 0.09 * Math.cos(rotY), y, z + 0.09 * Math.sin(rotY)); };
const hatWorld = () => { const e = sim.wire().p.find(x => x[0] === 'hat'); return e; };

// Reach up to the hat and close the hand: it's in the hand now.
const hatCentre = defaultBox('hat', m.k).getCenter(new THREE.Vector3()).applyMatrix4(rig.nodes.head.matrixWorld.clone().multiply(m.hatRel));
moveHand(hatCentre.x + 0.06, hatCentre.y, hatCentre.z);
tick({ right: OPEN }, 2); tick({ right: FIST }, 2);
assert.equal(hatWorld()[1], 'R', 'grabbed off the head');

// Turn it around and set it back on the head: it stays on, backwards. (The hand goes where the turned hat's
// opening lands on top of the head.)
const top0 = new THREE.Vector3().setFromMatrixPosition(rig.nodes.head.matrixWorld.clone().multiply(m.hatRel));
const off = top0.clone().sub(new THREE.Vector3(hatCentre.x + 0.06, hatCentre.y, hatCentre.z)).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const hp = top0.clone().sub(off).add(new THREE.Vector3(0.02, 0.03, 0)); // a little off: it still goes on
moveHand(hp.x, hp.y, hp.z, Math.PI);
tick({ right: FIST }, 2); tick({ right: OPEN }, 2);
const back = hatWorld();
assert.equal(back[1], 'H', 'let go on the head: back on');
const q = new THREE.Quaternion(back[5], back[6], back[7], back[8]);
const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
assert.ok(fwd.z < -0.9, 'and facing backwards, the way it was put on');
const top = new THREE.Vector3().setFromMatrixPosition(m.hatRel);
assert.ok(Math.hypot(back[2] - top.x, back[3] - top.y, back[4] - top.z) < 1e-3, 'sitting on top of the head, not floating');

// Grab it again and fling it forward: it flies, then lands on the counter and settles.
moveHand(hatCentre.x + 0.06, hatCentre.y, hatCentre.z);
tick({ right: OPEN }, 2); tick({ right: FIST }, 2);
assert.equal(hatWorld()[1], 'R');
for (let i = 0; i < 5; i++) { moveHand(hatCentre.x + 0.06, hatCentre.y - 0.1 * i, hatCentre.z + 0.04 * i); tick({ right: FIST }); }
tick({ right: OPEN });
const thrown = sim.items.get('hat');
assert.equal(thrown.mode, 'F', 'thrown: loose');
assert.ok(thrown.vel.length() > 1, 'with the hand\'s speed');
moveHand(-0.6, 1.35, 0);
tick({ right: OPEN }, 240);
assert.ok(thrown.sleep, 'came to rest');
const box = defaultBox('hat', m.k), p = new THREE.Vector3(), rq = new THREE.Quaternion(), sc = new THREE.Vector3(); thrown.rel.decompose(p, rq, sc);
const low = Math.min(...[0, 1, 2, 3, 4, 5, 6, 7].map(i => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyQuaternion(rq).add(p).y));
assert.ok(Math.abs(low - m.counterY) < 0.01, 'lying on the counter');

// Pick it up off the counter.
const c = box.getCenter(new THREE.Vector3()).applyMatrix4(thrown.rel);
moveHand(c.x + 0.06, c.y, c.z);
tick({ right: OPEN }, 2); tick({ right: FIST }, 2);
assert.equal(hatWorld()[1], 'R', 'picked back up');

// Put everything back.
sim.reset(seat);
assert.deepEqual(ids(), { hat: 'H', glove: 'R', mic: 'F', b0: 'F' });

// The wire.
const w = sim.wire(123);
assert.deepEqual(cleanPropsWire(w).p.length, 4);
assert.equal(cleanPropsWire({ ...w, p: [['hat', 'X', 0, 0, 0, 0, 0, 0, 1]] }), null, 'unknown mode');
assert.equal(cleanPropsWire({ ...w, p: [['sword', 'F', 0, 0, 0, 0, 0, 0, 1]] }), null, 'unknown prop');
assert.equal(cleanPropsWire({ ...w, p: [['hat', 'F', 99, 0, 0, 0, 0, 0, 1]] }), null, 'way off');

// Settings.
const cfg = cleanPropsConfig({ seats: [{ hat: 'cap', glove: 'gauntlet', hand: 'l', mic: '' }, {}], books: [
  { img: 'https://images.penguinrandomhouse.com/cover/d/1', seat: 0 }, { img: 'https://images.penguinrandomhouse.com/cover/d/2', seat: 0, ratio: 25 },
  { img: 'https://images.penguinrandomhouse.com/cover/d/3', seat: 0 }, { img: 'https://images.penguinrandomhouse.com/cover/d/4', seat: 0 },
  { img: 'https://evil.example.com/x.jpg', seat: 1 }, { img: 'http://images.penguinrandomhouse.com/cover/d/5', seat: 1 }] }, PROPS_DEFAULTS, []);
assert.equal(cfg.seats[0].hand, 'l');
assert.equal(cfg.books.length, 4, 'other hosts and plain http are dropped');
assert.equal(counterBooks(cfg, 0).length, 3, 'three on each counter');
assert.equal(cfg.books[3].seat, null, 'the fourth stays on the list, off the counter');
assert.equal(cfg.books[1].ratio, 25);
assert.throws(() => cleanPropsConfig({ seats: [{ hat: 'gr-0000000000000000' }, {}] }, PROPS_DEFAULTS, []), /Prop not found/);
assert.doesNotThrow(() => cleanPropsConfig({ seats: [{ hat: 'gr-0000000000000000' }, {}] }, PROPS_DEFAULTS, [{ id: 'gr-0000000000000000', kind: 'hat', name: 'Cap' }]));
assert.throws(() => cleanPropsConfig({ seats: [{ glove: 'cap' }, {}] }, PROPS_DEFAULTS, []), /Prop not found/, 'a hat is not a glove');
assert.equal(cleanBook({ img: 'javascript:alert(1)' }), null);
const keep = cleanPropsConfig({ on: false }, cfg, []);
assert.equal(keep.on, false); assert.equal(keep.books.length, 4, 'a partial change keeps the rest');

// Uploaded models: past 16, the oldest one nobody has on goes.
let gear = [];
for (let i = 0; i < 16; i++) gear = addGear(gear, { id: 'gr-' + String(i).padStart(16, '0'), name: 'm' + i, kind: 'hat' }).gear;
const worn = { seats: [{ hat: 'gr-' + '0'.repeat(16) }, {}] };
const r = addGear(gear, { id: 'gr-' + 'f'.repeat(16), name: 'new', kind: 'glove' }, worn);
assert.equal(r.gear.length, 16); assert.deepEqual(r.dropped, ['gr-' + '1'.padStart(16, '0')], 'skips the one being worn');
console.log('Avatar props: hat off, backwards back on, thrown, landed, picked up; settings and wire checked');
