// Show props (scripts/avatar/props.mjs + props-config.mjs): the hat comes off and goes back on however it was turned,
// flies when thrown, lands and settles on the counter, can be picked back up; settings and the wire are checked.
import assert from 'node:assert/strict';
import * as THREE from '../assets/vendor/three-0.160.0.module.min.js';
import { PropSim, measureRig, handCurl, Grip, defaultBox } from '../scripts/avatar/props.mjs';
import { cleanPropsConfig, cleanPropsWire, addGear, boxBooks, loadBox, toggleBox, PROPS_DEFAULTS, cleanBook, BOOKS_OUT, cleanLook } from '../scripts/avatar/props-config.mjs';
import { liveLook, outfitParts } from '../scripts/avatar/outfits.mjs';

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
const cover = n => 'https://images.penguinrandomhouse.com/cover/d/' + n;
const list = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => ({ img: cover(n), label: 'Book ' + n, ratio: n === 2 ? 25 : 0 }));
const propsCfg = cleanPropsConfig({ books: loadBox([], list, 0) }, PROPS_DEFAULTS, []);
const myBox = boxBooks(propsCfg, 0);
assert.equal(myBox.length, 10, 'every loaded book is in the box'); assert.equal(boxBooks(propsCfg, 1).length, 0, 'not the other host\'s');
sim.configure(seat, myBox, m);
const ids = () => Object.fromEntries(sim.wire().p.map(e => [e[0], e[1]]));
assert.deepEqual(ids(), { hat: 'H', glove: 'R', mic: 'F' }, 'hat on, glove on the right hand, mic on the counter, books in the box');
assert.equal(sim.wire().n, 0, 'the first book is next out');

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

// The book box: reach in, close the hand, the next book comes out in it.
tick({ right: OPEN }, 2); // let go of the hat
const boxTop = sim.boxTop();
const gripAt = p => moveHand(p.x + 0.0567, p.y, p.z); // the grip point sits 0.7 of the way to the knuckle
gripAt(boxTop); tick({ right: OPEN }, 2); tick({ right: FIST }, 2);
assert.equal(ids().b0, 'R', 'book 1 pulled out of the box, in the hand');
assert.equal(sim.wire().n, 1, 'book 2 is next');
// Show it, then set it down on the counter.
gripAt(new THREE.Vector3(0.05, 1.3, 0.3)); tick({ right: FIST }, 3); tick({ right: OPEN }, 240);
assert.equal(ids().b0, 'F', 'set down'); assert.ok(sim.items.get('b0').sleep, 'lying on the counter');
// Pick the next one; tap a cover in the studio to choose which.
sim.setNext(7);
gripAt(boxTop); tick({ right: OPEN }, 2); tick({ right: FIST }, 2);
assert.equal(ids().b7, 'R', 'the chosen book came out'); assert.equal(sim.wire().n, 8, 'and the one after it is next');
// Let go of it over the box: back in.
gripAt(boxTop.clone().add(new THREE.Vector3(0, 0.05, 0))); tick({ right: FIST }, 2); tick({ right: OPEN }, 2);
assert.equal(ids().b7, undefined, 'put back in the box');
// No more than six out at once: the one set down longest ago goes back.
for (let n = 0; n < BOOKS_OUT + 1; n++) {
  gripAt(boxTop); tick({ right: OPEN }, 2); tick({ right: FIST }, 2);
  gripAt(new THREE.Vector3(-0.05 + n * 0.02, 1.2, 0.35)); tick({ right: FIST }, 2); tick({ right: OPEN }, 4);
}
const out = Object.keys(ids()).filter(k => k[0] === 'b');
assert.equal(out.length, BOOKS_OUT, 'six out'); assert.ok(!out.includes('b0'), 'the first one set down went back in');
// Taken out of the box in the studio: it goes away.
sim.configure(seat, myBox.filter(b => b.i !== 8), m);
assert.ok(!('b8' in ids()), 'a book taken out of the box is gone');

// Put everything back.
sim.reset(seat);
assert.deepEqual(ids(), { hat: 'H', glove: 'R', mic: 'F' });
assert.equal(sim.wire().n, 0);

// The wire.
const w = sim.wire(123);
assert.deepEqual(cleanPropsWire(w).p.length, 3);
assert.equal(cleanPropsWire({ ...w, p: [['b199', 'F', 0, 1, 0, 0, 0, 0, 1]] }).p.length, 1, 'any book in the list');
assert.equal(cleanPropsWire({ ...w, p: [['b200', 'F', 0, 1, 0, 0, 0, 0, 1]] }), null, 'past the list');
assert.equal(cleanPropsWire({ ...w, p: [['b01', 'F', 0, 1, 0, 0, 0, 0, 1]] }), null);
assert.equal(cleanPropsWire({ ...w, n: 'x' }).n, -1);
assert.equal(cleanPropsWire({ ...w, p: [['hat', 'X', 0, 0, 0, 0, 0, 0, 1]] }), null, 'unknown mode');
assert.equal(cleanPropsWire({ ...w, p: [['sword', 'F', 0, 0, 0, 0, 0, 0, 1]] }), null, 'unknown prop');
assert.equal(cleanPropsWire({ ...w, p: [['hat', 'F', 99, 0, 0, 0, 0, 0, 1]] }), null, 'way off');

// Settings.
const cfg = cleanPropsConfig({ seats: [{ hat: 'cap', glove: 'gauntlet', hand: 'l', mic: '' }, {}], books: [
  { img: cover(1), box: 1 }, { img: cover(2), box: 3, ratio: 25 }, { img: cover(3), seat: 1 }, { img: cover(4), box: 0 }, { img: cover(1), box: 2 },
  { img: 'https://evil.example.com/x.jpg', box: 1 }, { img: 'http://images.penguinrandomhouse.com/cover/d/5', box: 1 }] }, PROPS_DEFAULTS, []);
assert.equal(cfg.seats[0].hand, 'l');
assert.deepEqual(cfg.books.map(b => b.box), [1, 3, 2], 'other hosts, plain http, duplicates and books in nobody\'s box are dropped');
assert.deepEqual(boxBooks(cfg, 1).map(b => b.i), [1, 2], 'host 2\'s box');
assert.equal(cfg.books[1].ratio, 25);
// Loading my box keeps the other host's; toggling adds and removes one.
const both = loadBox(cfg.books, [{ img: cover(9) }, { img: cover(2) }], 0);
assert.deepEqual(both.map(b => [b.img.slice(-1), b.box]), [['2', 3], ['3', 2], ['9', 1]]);
assert.deepEqual(toggleBox(both, cover(3), 0, true).map(b => b.box), [3, 3, 1]);
assert.deepEqual(toggleBox(both, cover(9), 0, false).map(b => b.img.slice(-1)), ['2', '3']);
assert.equal(toggleBox(both, cover(7), 1, true, { label: 'new' }).at(-1).box, 2);
const many = loadBox([], Array.from({ length: 260 }, (_, n) => ({ img: cover(1000 + n) })), 0);
assert.equal(cleanPropsConfig({ books: many }, PROPS_DEFAULTS, []).books.length, 200, 'up to 200 books');
assert.throws(() => cleanPropsConfig({ seats: [{ hat: 'gr-0000000000000000' }, {}] }, PROPS_DEFAULTS, []), /Prop not found/);
assert.doesNotThrow(() => cleanPropsConfig({ seats: [{ hat: 'gr-0000000000000000' }, {}] }, PROPS_DEFAULTS, [{ id: 'gr-0000000000000000', kind: 'hat', name: 'Cap' }]));
assert.throws(() => cleanPropsConfig({ seats: [{ glove: 'cap' }, {}] }, PROPS_DEFAULTS, []), /Prop not found/, 'a hat is not a glove');
assert.equal(cleanBook({ img: 'javascript:alert(1)' }), null);
const keep = cleanPropsConfig({ on: false }, cfg, []);
assert.equal(keep.on, false); assert.equal(keep.books.length, 3, 'a partial change keeps the rest');

// Uploaded models: past 16, the oldest one nobody has on goes.
let gear = [];
for (let i = 0; i < 16; i++) gear = addGear(gear, { id: 'gr-' + String(i).padStart(16, '0'), name: 'm' + i, kind: 'hat' }).gear;
const worn = { seats: [{ hat: 'gr-' + '0'.repeat(16) }, {}] };
const r = addGear(gear, { id: 'gr-' + 'f'.repeat(16), name: 'new', kind: 'glove' }, worn);
assert.equal(r.gear.length, 16); assert.deepEqual(r.dropped, ['gr-' + '1'.padStart(16, '0')], 'skips the one being worn');
// Outfits: only known looks are kept; the Mana jerseys sit alongside the official ones; a look survives other changes.
assert.deepEqual(cleanLook({ top: 'Mana-Kraken', hat: 'CapSonics', left: 'Gauntlet', right: 'Mic' }), { hat: 'CapSonics', top: 'Mana-Kraken', left: 'Gauntlet', right: 'Mic' });
assert.deepEqual(cleanLook({ top: 'Lynch24', hat: '<script>', left: 'x' }), { hat: '', top: 'Lynch24', left: '', right: '' });
let lk = cleanPropsConfig({ seats: [{ look: { top: 'Mana-Mariners' } }, {}] }, PROPS_DEFAULTS, []);
assert.equal(lk.seats[0].look.top, 'Mana-Mariners'); assert.equal(lk.seats[1].look.top, '');
lk = cleanPropsConfig({ seats: [{ look: { hat: 'NoHat' } }, {}] }, lk, []);
assert.deepEqual([lk.seats[0].look.top, lk.seats[0].look.hat], ['Mana-Mariners', 'NoHat'], 'a change keeps the rest of the look');
lk = cleanPropsConfig({ counter: false }, lk, []);
assert.equal(lk.seats[0].look.top, 'Mana-Mariners');
// "Made for my avatar" models keep that mark; anything else isn't marked.
const made = addGear([], { id: 'gr-' + 'a'.repeat(16), name: 'Cap', kind: 'hat', fit: 'rig' }).gear;
assert.equal(made[0].fit, 'rig');
assert.equal(addGear([], { id: 'gr-' + 'a'.repeat(16), name: 'Cap', kind: 'hat', fit: 'huge' }).gear[0].fit, undefined);
// Real props change the outfit: any real hat takes the built-in cap off; a made-for-me mic in the right hand drops the
// built-in mic, a made-for-me gauntlet on the left hand drops the plain hand.
const g2 = [...made, { id: 'gr-' + 'b'.repeat(16), name: 'Mic', kind: 'mic', fit: 'rig' }, { id: 'gr-' + 'c'.repeat(16), name: 'G', kind: 'glove', fit: 'rig' }];
const seatX = { hat: made[0].id, mic: g2[1].id, glove: g2[2].id, hand: 'l' };
assert.deepEqual(liveLook(seatX, g2, [['mic', 'R'], ['glove', 'L']]), { hatProp: true, gloveLeft: true, micInRight: true });
assert.deepEqual(liveLook(seatX, g2, [['mic', 'F'], ['glove', 'F']]), { hatProp: true, gloveLeft: false, micInRight: false });
assert.deepEqual(liveLook({ mic: 'mic' }, g2, [['mic', 'R']]), { hatProp: false, gloveLeft: false, micInRight: false }, 'the stand-in mic has no grip to swap');
assert.deepEqual(liveLook(null, g2, []), { hatProp: false, gloveLeft: false, micInRight: false });
assert.deepEqual(outfitParts(fakeRig()), [], 'a character without the wardrobe offers none');
// A rig with the wardrobe: a made-for-me hat goes on at the spot it was modelled (not the auto-fitted one).
const wr = fakeRig(); wr.vrm = { expressionManager: { expressionMap: { CapMariners: {}, Griffey24: {}, Mic: {} } } };
assert.deepEqual(outfitParts(wr), ['CapMariners', 'Griffey24', 'Mic']);
const wm = measureRig(wr); assert.equal(wm.rigFit, true);
const ws = new PropSim(); ws.configure({ hat: made[0].id, glove: '', hand: 'r', mic: '' }, [], wm, made);
const spot = new THREE.Matrix4().makeTranslation(0, 0.18, 0.04);
ws.step(wr, {}, 0.05, 0, undefined, id => (id === 'hat' ? spot : null));
const hw = ws.wire(0).p.find(e => e[0] === 'hat');
assert.deepEqual([hw[1], +hw[2].toFixed(3), +hw[3].toFixed(3), +hw[4].toFixed(3)], ['H', 0, 0.18, 0.04]);
console.log('Avatar props: hat off, backwards back on, thrown, landed, picked up; book box pull, set down, put back, next pick; settings and wire checked; outfits and made-for-me gear checked');
