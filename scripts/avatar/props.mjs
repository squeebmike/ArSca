// Show props as real objects (store, 2026-12-30): a hat you can take off, put back on at any tilt or backwards, toss,
// catch, drop on the counter and pick back up; a gauntlet worn on a hand; a mic; and every one of the show's books,
// waiting in a box on each host's counter: reach in and close your hand to pull out the next one, show it, set it
// down, and let go of it over the box to put it back.
//
// Who decides where things are: each host's Avatar Studio page runs that host's props (PropSim) against their own
// avatar, from their own tracking, and sends the result about 20 times a second. The stage (OBS) and the dashboard
// draw it (PropView) against their copy of the same character, so a hat on the head or in a hand sits exactly on that
// bone there too. Before a seat has sent anything, the stage shows the same starting spots (hat on, gloves on, the
// rest on the counter).
//
// Spaces: "slot space" is what the avatar stands in -- the stage's per-host group, or the studio's scene. A worn or
// held prop is kept relative to the head or hand bone; a loose one is kept in slot space.
// Model conventions (also in docs/avatar-gear-for-codex.md), all in metres:
//   hat   -- origin at the bottom centre of the opening, front toward +Z, up +Y
//   glove -- a LEFT hand: origin at the wrist, fingers toward +X, palm down (-Y), thumb toward +Z (the right hand mirrors it)
//   mic   -- origin at the middle of the handle, head toward +Y
//   book  -- origin at the centre, front cover toward +Z, top toward +Y
import * as THREE from '../../assets/vendor/three-0.160.0.module.min.js';
import { allGear, boxBooks, BOOKS_OUT } from './props-config.mjs';
import { hasWardrobe } from './outfits.mjs';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const M = () => new THREE.Matrix4();
const ONE = V(1, 1, 1);

// ── is the hand closed? (tracker hand points, 21 of them) ──
// Fingertips close to the wrist compared with the palm's length; a little gap between "closed" and "open" so it
// doesn't flicker. A hand that drops out of view stays as it was for a moment, then counts as open.
export function handCurl(pts) {
  if (!Array.isArray(pts) || pts.length !== 21) return null;
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), palm = d(pts[9], pts[0]);
  if (!(palm > 1e-4)) return null;
  return [8, 12, 16, 20].reduce((s, i) => s + d(pts[i], pts[0]), 0) / 4 / palm;
}
export const GRIP = { close: 1.3, open: 1.6, lostMs: 400 };
export class Grip {
  constructor() { this.closed = false; this.seen = -Infinity; }
  update(pts, now) {
    const c = handCurl(pts);
    if (c == null) { if (now - this.seen > GRIP.lostMs) this.closed = false; return this.closed; }
    this.seen = now;
    if (this.closed ? c > GRIP.open : c < GRIP.close) this.closed = !this.closed;
    return this.closed;
  }
}

// ── the character's measurements, at rest ──
// Where the hat sits, the gloves' fit, the counter's height and where things wait on it -- all from this character's
// own skeleton, so the studio and the stage work them out the same way.
function slotMatrix(rig, name, inv) { const b = rig.boneNode?.(name); return b ? inv.clone().multiply(b.matrixWorld) : null; }
export function measureRig(rig) {
  const root = rig.root, parent = root.parent;
  const keep = root.position.clone(); root.position.set(0, 0, 0);
  rig.setPose({}); rig.update(0);
  if (parent) parent.updateWorldMatrix(true, false);
  root.updateMatrixWorld(true);
  const inv = parent ? parent.matrixWorld.clone().invert() : M();
  const pos = n => { const m = slotMatrix(rig, n, inv); return m ? V().setFromMatrixPosition(m) : null; };
  const box = new THREE.Box3().setFromObject(root).applyMatrix4(inv);
  const head = pos('head') || V(0, 1.5, 0), neck = pos('neck') || head.clone().add(V(0, -0.08, 0)), hips = pos('hips') || V(0, 0.95, 0);
  const L = pos('leftUpperArm'), R = pos('rightUpperArm');
  const k = Math.max(0.5, Math.min(2.5, (L && R ? L.distanceTo(R) : 0.3) / 0.3));
  const top = Math.max(head.y + 0.08 * k, Math.min(box.max.y, head.y + 0.4 * k));
  const headW = Math.max(0.14 * k, Math.min(0.36 * k, (top - neck.y) * 0.8));
  const rel = (bone, world) => { const b = slotMatrix(rig, bone, inv); return b ? b.invert().multiply(world) : world.clone(); };
  const at = (p, q = Q()) => M().compose(p, q, ONE);
  const hatRel = rel('head', at(V(head.x, top - headW * 0.3, head.z)));
  const handLen = (s) => { const a = pos(s + 'Hand'), b = pos(s + 'MiddleProximal'); return a && b ? a.distanceTo(b) * 2.1 : 0.18 * k; };
  const gloveRel = { l: rel('leftHand', at(pos('leftHand') || V(0.6, 1.35, 0))), r: rel('rightHand', at(pos('rightHand') || V(-0.6, 1.35, 0))) };
  const counterY = hips.y - 0.12 * k;
  const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)); // cover up
  const home = {
    hat: at(V(0.02 * k, counterY, 0.3 * k)),
    mic: at(V(0.27 * k, counterY + 0.12 * k, 0.24 * k)),
  };
  // The book box: on the counter to the host's right (screen left), opening up, books standing in it facing the camera.
  const bookBox = { c: V(-0.22 * k, counterY, 0.27 * k), w: 0.2 * k, h: 0.15 * k, d: 0.12 * k };
  root.position.copy(keep);
  // rigFit: this character is the one a "made for my avatar" model was built on, so such models go on as modelled.
  return { k, top, headW, handLen: (handLen('left') + handLen('right')) / 2, counterY, counter: { x: 0.36 * k, z0: 0.02 * k, z1: 0.46 * k }, hatRel, gloveRel, home, box: bookBox, rigFit: hasWardrobe(rig) };
}

// Rough boxes (local, metres at k=1) until the real model has loaded and been measured.
const DEFAULT_BOX = {
  hat: [[-0.11, 0, -0.11], [0.11, 0.09, 0.17]], glove: [[-0.06, -0.03, -0.05], [0.17, 0.04, 0.06]],
  mic: [[-0.033, -0.08, -0.033], [0.033, 0.145, 0.033]], book: [[-0.084, -0.13, -0.005], [0.084, 0.13, 0.005]],
};
const kindOf = id => (id[0] === 'b' ? 'book' : id);
export function defaultBox(id, k = 1) { const [a, b] = DEFAULT_BOX[kindOf(id)]; return new THREE.Box3(V(...a).multiplyScalar(k), V(...b).multiplyScalar(k)); }
const corners = b => [0, 1, 2, 3, 4, 5, 6, 7].map(i => V(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z));

// ── one host's props, run on their Avatar Studio page ──
export class PropSim {
  constructor() { this.items = new Map(); this.grip = { l: new Grip(), r: new Grip() }; this.hold = { l: null, r: null }; this.hist = { l: [], r: [] }; this.m = null; this.key = ''; this.box = []; this.next = -1; this.outSeq = 0; }
  // seatCfg: { hat, glove, hand, mic } from the room; box: this host's box, boxBooks() order; m: measureRig();
  // gear: the uploaded models list (for which ones were made for this avatar).
  configure(seatCfg, box, m, gear = this.gear || []) {
    this.lastBox = box; this.box = box || []; this.gear = gear; this.seatCfg = seatCfg;
    const want = new Map();
    if (seatCfg?.hat) want.set('hat', 'hat:' + seatCfg.hat);
    if (seatCfg?.glove) want.set('glove', 'glove:' + seatCfg.glove + ':' + seatCfg.hand);
    if (seatCfg?.mic) want.set('mic', 'mic:' + seatCfg.mic);
    const inBox = new Map(this.box.map(b => ['b' + b.i, 'book:' + b.img]));
    const mChanged = m !== this.m; this.m = m;
    for (const [id, it] of [...this.items]) {
      const key = id[0] === 'b' ? inBox.get(id) : want.get(id);
      if (!key || key !== it.key || mChanged) this.drop(id);
    }
    for (const [id, key] of want) if (!this.items.has(id)) this.items.set(id, this.start(id, key, seatCfg));
    if (!this.box.some(b => b.i === this.next)) this.next = this.box.find(b => !this.items.has('b' + b.i))?.i ?? -1;
  }
  // A model made for this avatar (Codex's pack, uploaded as "made for my avatar"), on the avatar it was made for.
  rigFit(id) { const want = this.seatCfg?.[id]; return !!(this.m?.rigFit && want && allGear(this.gear).find(g => g.id === want)?.fit === 'rig'); }
  // mountOf(id) -> its modelled spot relative to the bone (PropView.mountOf), once loaded.
  applyMounts(mountOf) {
    this.mountOf = mountOf;
    for (const it of this.items.values()) if (it.auto && this.rigFit(it.id)) { const mt = mountOf?.(it.id); if (mt) { it.rel = mt.clone(); it.auto = false; } }
  }
  drop(id) { this.items.delete(id); for (const s of ['l', 'r']) if (this.hold[s] === id) this.hold[s] = null; }
  // The book that comes out of the box next (tap a cover in Avatar Studio).
  setNext(i) { if (this.box.some(b => b.i === i)) this.next = i; }
  advance() {
    const n = this.box.length; if (!n) { this.next = -1; return; }
    const at = Math.max(0, this.box.findIndex(b => b.i === this.next));
    for (let k = 1; k <= n; k++) { const b = this.box[(at + k) % n]; if (!this.items.has('b' + b.i)) { this.next = b.i; return; } }
    this.next = -1;
  }
  boxTop() { const b = this.m.box; return b.c.clone().add(V(0, b.h + 0.05 * this.m.k, 0)); } // where the books stick up
  overBox(p) { const b = this.m.box, s = 0.05 * this.m.k; return Math.abs(p.x - b.c.x) < b.w / 2 + s && Math.abs(p.z - b.c.z) < b.d / 2 + s && p.y > b.c.y - s && p.y < b.c.y + b.h + 0.2 * this.m.k; }
  start(id, key, seatCfg) {
    const m = this.m;
    // auto: still where it started, so it moves to the model's own spot once that model has loaded (applyMounts).
    if (id === 'hat') return { id, key, mode: 'H', rel: m.hatRel.clone(), auto: true };
    if (id === 'glove') { const s = this.rigFit('glove') ? 'l' : seatCfg?.hand === 'l' ? 'l' : 'r'; return { id, key, mode: s === 'l' ? 'L' : 'R', rel: m.gloveRel[s].clone(), auto: true }; }
    return this.loose({ id, key }, m.home[id]);
  }
  loose(it, mat) { Object.assign(it, { mode: 'F', rel: mat.clone(), vel: V(), ang: V(), still: 0, sleep: false, outAt: 0 }); return it; }
  // Put everything back where it started.
  reset(seatCfg) { this.items.clear(); this.hold = { l: null, r: null }; const m = this.m; this.m = null; this.next = -1; if (m) this.configure(seatCfg, this.lastBox, m); }

  // One frame, after the avatar has been posed and updated. hands: { left, right } tracker hand points (the same
  // sides the solver uses); boxOf(id) -> local Box3 of that prop as drawn.
  step(rig, hands, dt, now, boxOf = id => defaultBox(id, this.m?.k || 1), mountOf = null) {
    const m = this.m; if (!m || !rig) return;
    if (mountOf) this.applyMounts(mountOf);
    const parent = rig.root.parent; if (parent) parent.updateWorldMatrix(true, false); rig.root.updateMatrixWorld(true);
    const inv = parent ? parent.matrixWorld.clone().invert() : M();
    const bone = n => slotMatrix(rig, n, inv) || M();
    const B = { H: bone('head'), L: bone('leftHand'), R: bone('rightHand') };
    const slotOf = it => (it.mode === 'F' ? it.rel.clone() : B[it.mode].clone().multiply(it.rel));
    const centre = it => boxOf(it.id).getCenter(V()).applyMatrix4(slotOf(it));
    const grip = s => { const a = V().setFromMatrixPosition(B[s === 'l' ? 'L' : 'R']), b = slotMatrix(rig, (s === 'l' ? 'left' : 'right') + 'MiddleProximal', inv); return b ? a.lerp(V().setFromMatrixPosition(b), 0.7) : a; };
    const reach = 0.14 * m.k;
    for (const s of ['l', 'r']) {
      const was = this.grip[s].closed, closed = this.grip[s].update(hands?.[s === 'l' ? 'left' : 'right'], now);
      const gp = grip(s), hq = Q().setFromRotationMatrix(B[s === 'l' ? 'L' : 'R']);
      const h = this.hist[s]; h.push({ t: now, p: gp, q: hq }); while (h.length > 2 && now - h[0].t > 140) h.shift();
      if (!was && closed) this.grab(s, gp, reach, false, slotOf, centre, B);
      else if (was && !closed) this.release(s, slotOf, B);
      else if (closed && !this.hold[s]) this.grab(s, gp, reach * 0.9, true, slotOf, centre, B);
    }
    for (const it of [...this.items.values()]) if (it.mode === 'F' && this.items.has(it.id)) this.fly(it, dt, now, boxOf);
  }
  grab(s, gp, reach, catching, slotOf, centre, B) {
    let best = null, bd = reach;
    for (const it of this.items.values()) {
      if (it.id === 'glove' || this.hold[s] === it.id) continue;
      if (catching && !(it.mode === 'F' && !it.sleep && it.vel.length() > 0.6 * this.m.k)) continue;
      const d = centre(it).distanceTo(gp);
      if (d < bd) { bd = d; best = it; }
    }
    if (!best && !catching) best = this.pull(s, gp, B);
    if (!best) return;
    for (const o of ['l', 'r']) if (this.hold[o] === best.id) this.hold[o] = null;
    const now = slotOf(best), hand = B[s === 'l' ? 'L' : 'R'];
    best.mode = s === 'l' ? 'L' : 'R'; best.rel = hand.clone().invert().multiply(now); best.vel = V(); best.ang = V(); best.auto = false;
    // A mic made for this avatar's right hand snaps into the grip it was modelled in.
    const grip = best.id === 'mic' && s === 'r' && this.rigFit('mic') && this.mountOf?.('mic');
    if (grip) best.rel = grip.clone();
    this.hold[s] = best.id;
  }
  // A closed hand at the box's opening with nothing else nearby: the next book comes out, cover toward the camera.
  pull(s, gp, B) {
    if (this.next < 0 || !this.m.box) return null;
    if (gp.distanceTo(this.boxTop()) > 0.16 * this.m.k) return null;
    const b = this.box.find(x => x.i === this.next); if (!b) return null;
    const out = [...this.items.values()].filter(it => it.id[0] === 'b');
    if (out.length >= BOOKS_OUT) {
      // Too many out: the one set down longest ago goes back in.
      const free = out.filter(it => it.mode === 'F').sort((a, c) => a.seq - c.seq)[0];
      if (!free) return null;
      this.drop(free.id);
    }
    const it = { id: 'b' + b.i, key: 'book:' + b.img, seq: ++this.outSeq };
    this.loose(it, M().compose(gp.clone(), Q(), ONE));
    this.items.set(it.id, it); this.advance();
    return it;
  }
  release(s, slotOf, B) {
    const id = this.hold[s]; this.hold[s] = null;
    const it = id && this.items.get(id); if (!it) return;
    const now = slotOf(it), m = this.m;
    if (id === 'hat') {
      // Let go of it on your head and it stays on, tilted or turned however you set it down.
      const seat = (this.rigFit('hat') && this.mountOf?.('hat')) || m.hatRel;
      const top = V().setFromMatrixPosition(B.H.clone().multiply(seat)), at = V().setFromMatrixPosition(now);
      if (at.distanceTo(top) < 0.13 * m.k) { now.setPosition(top); it.mode = 'H'; it.rel = B.H.clone().invert().multiply(now); return; }
    }
    // A book let go over the box goes back in.
    if (id[0] === 'b' && this.overBox(V().setFromMatrixPosition(now))) { this.drop(id); if (this.next < 0) this.advance(); return; }
    this.loose(it, now); it.seq = ++this.outSeq;
    const h = this.hist[s];
    if (h.length >= 2) {
      const a = h[0], b = h[h.length - 1], dt = Math.max(0.016, (b.t - a.t) / 1000);
      it.vel = b.p.clone().sub(a.p).divideScalar(dt).clampLength(0, 7 * m.k);
      const dq = b.q.clone().multiply(a.q.clone().invert()); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
      const ang = 2 * Math.acos(Math.min(1, dq.w)), sn = Math.sqrt(Math.max(0, 1 - dq.w * dq.w));
      it.ang = sn > 1e-4 ? V(dq.x / sn, dq.y / sn, dq.z / sn).multiplyScalar(Math.min(30, ang / dt)) : V();
    }
  }
  // A loose prop: falls, bounces on the counter, slides to a stop and settles the right way up (or upside down).
  fly(it, dt, now, boxOf) {
    const m = this.m, p = V(), q = Q(), sc = V(); it.rel.decompose(p, q, sc);
    if (!it.sleep) {
      it.vel.y -= 9.8 * dt;
      p.addScaledVector(it.vel, dt);
      const a = it.ang.length();
      if (a > 1e-4) q.premultiply(Q().setFromAxisAngle(it.ang.clone().divideScalar(a), a * dt)).normalize();
      it.ang.multiplyScalar(0.995);
      const c = m.counter, over = Math.abs(p.x) <= c.x && p.z >= c.z0 && p.z <= c.z1;
      // A book dropped into the box goes back in.
      if (it.id[0] === 'b' && it.vel.y < 0 && this.overBox(p) && p.y < m.box.c.y + m.box.h) { this.drop(it.id); if (this.next < 0) this.advance(); return; }
      const low = Math.min(...corners(boxOf(it.id)).map(v => v.applyQuaternion(q).add(p).y));
      if (over && low < m.counterY && low > m.counterY - 0.25 * m.k) {
        p.y += m.counterY - low;
        if (it.vel.y < 0) it.vel.y *= -0.3;
        it.vel.x *= 0.82; it.vel.z *= 0.82; it.ang.multiplyScalar(0.75);
        if (it.vel.length() < 0.25 * m.k && it.ang.length() < 2) {
          it.vel.set(0, 0, 0); it.ang.multiplyScalar(0.5);
          const axis = (it.id[0] === 'b' ? V(0, 0, 1) : V(0, 1, 0)).applyQuaternion(q);
          q.premultiply(Q().slerp(Q().setFromUnitVectors(axis, V(0, axis.y >= 0 ? 1 : -1, 0)), 0.25)).normalize();
          if (++it.still > 25) it.sleep = true;
        } else it.still = 0;
      }
      // Off the counter and gone: back to its spot after a moment.
      if (p.y < m.counterY - 0.8 * m.k || Math.abs(p.x) > 1.4 * m.k || Math.abs(p.z) > 1.2 * m.k) {
        if (!it.outAt) it.outAt = now;
        else if (now - it.outAt > 900) { if (it.id[0] === 'b') { this.drop(it.id); if (this.next < 0) this.advance(); } else this.loose(it, m.home[it.id] || m.home.hat); return; }
      }
    }
    it.rel.compose(p, q, ONE);
  }
  // What goes on the wire (props-config.mjs cleanPropsWire).
  wire(t = 0) {
    const r = x => Math.round(x * 1e4) / 1e4, p = V(), q = Q(), s = V(), out = [];
    for (const it of this.items.values()) { it.rel.decompose(p, q, s); out.push([it.id, it.mode, r(p.x), r(p.y), r(p.z), r(q.x), r(q.y), r(q.z), r(q.w)]); }
    return { v: 1, t: Math.round(t), n: this.next, p: out };
  }
}

// ── the stand-in models ──
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1, ...o });
const PURPLE = 0x6b2bd9, GREEN = 0x9dff3a, DARK = 0x1a0b2e;
function capModel() {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), std(PURPLE)); dome.scale.set(1, 0.85, 1.08); g.add(dome);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.008, 28, 1, false, -Math.PI / 2, Math.PI), std(GREEN)); brim.scale.set(1, 1, 0.75); brim.position.set(0, 0.004, 0.07); g.add(brim);
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), std(GREEN)); button.position.y = 0.085; g.add(button);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.006, 6, 32), std(GREEN)); band.rotation.x = Math.PI / 2; band.scale.set(1, 1.08, 1); band.position.y = 0.012; g.add(band);
  return g;
}
function gauntletModel() {
  const g = new THREE.Group(), metal = std(PURPLE, { metalness: 0.7, roughness: 0.3 }), trim = std(0xd8b04a, { metalness: 0.8, roughness: 0.25 });
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.09, 16), metal); cuff.rotation.z = Math.PI / 2; cuff.position.x = -0.045; g.add(cuff);
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.034, 0.085), metal); palm.position.x = 0.045; g.add(palm);
  [0.03, 0.01, -0.01, -0.03].forEach((z, i) => { const f = new THREE.Mesh(new THREE.BoxGeometry(0.075 - i * 0.008, 0.022, 0.017), trim); f.position.set(0.13 - i * 0.004, 0, z); g.add(f); });
  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.022, 0.02), trim); thumb.position.set(0.04, -0.004, 0.055); thumb.rotation.y = -0.6; g.add(thumb);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.016), std(GREEN, { emissive: GREEN, emissiveIntensity: 0.6 })); gem.position.set(0.04, 0.022, 0); g.add(gem);
  return g;
}
function micModel() {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.17, 16), std(0x111111, { metalness: 0.4 })); handle.position.y = -0.005; g.add(handle);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.012, 16), std(GREEN, { emissive: GREEN, emissiveIntensity: 0.3 })); ring.position.y = 0.084; g.add(ring);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.032, 18, 14), std(0x9a9a9a, { metalness: 0.8, roughness: 0.35 })); head.position.y = 0.112; g.add(head);
  return g;
}
const covers = new Map();
function coverTexture(url) {
  if (!covers.has(url)) {
    const loader = new THREE.TextureLoader(); loader.setCrossOrigin('anonymous');
    const t = loader.load(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; covers.set(url, t);
  }
  return covers.get(url);
}
export function bookModel(url) {
  const pages = std(0xf3eee2, { roughness: 0.9 }), back = std(DARK), front = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, map: url ? coverTexture(url) : null });
  return new THREE.Mesh(new THREE.BoxGeometry(0.168, 0.26, 0.008), [pages, pages, pages, pages, front, back]);
}
const BUILT = { cap: capModel, gauntlet: gauntletModel, mic: micModel };
export const builtinModel = id => (BUILT[id] ? BUILT[id]() : null);

// The book box: an open-top box with a row of books standing in it; the front one shows the cover that comes out next.
function boxModel(m) {
  const g = new THREE.Group(), b = m.box, t = 0.008 * m.k, wall = std(DARK, { roughness: 0.8 }), rim = std(GREEN, { emissive: GREEN, emissiveIntensity: 0.4 });
  const part = (w, h, d, x, y, z, mat = wall) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); o.position.set(b.c.x + x, b.c.y + y, b.c.z + z); g.add(o); return o; };
  part(b.w, t, b.d, 0, t / 2, 0);
  part(b.w, b.h * 0.55, t, 0, b.h * 0.275, b.d / 2); part(b.w, b.h, t, 0, b.h / 2, -b.d / 2);
  part(t, b.h, b.d, -b.w / 2, b.h / 2, 0); part(t, b.h, b.d, b.w / 2, b.h / 2, 0);
  part(b.w + t, t, t, 0, b.h * 0.55, b.d / 2 + t / 2, rim);
  // Books behind the front one: page edges and dark backs, a little uneven.
  const pages = std(0xf3eee2, { roughness: 0.9 }), backs = [std(0x2b1650), std(0x16302a), std(0x3a1a2a)];
  for (let i = 0; i < 6; i++) {
    const o = part(0.168 * m.k, 0.26 * m.k * (0.94 + (i % 3) * 0.02), 0.006 * m.k, ((i % 2) - 0.5) * 0.004 * m.k, 0, -b.d / 2 + 0.014 * m.k + i * 0.014 * m.k, [pages, pages, pages, pages, backs[i % 3], backs[i % 3]]);
    o.position.y = b.c.y + o.geometry.parameters.height / 2 + t;
  }
  const front = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
  const f = part(0.168 * m.k, 0.26 * m.k, 0.006 * m.k, 0, 0, -b.d / 2 + 0.014 * m.k + 6 * 0.014 * m.k, [pages, pages, pages, pages, front, std(DARK)]);
  f.position.y = b.c.y + 0.13 * m.k + t; f.rotation.x = -0.12;
  g.userData.front = front;
  return g;
}

function counterModel(m) {
  const g = new THREE.Group(), c = m.counter, depth = c.z1 - c.z0;
  const top = new THREE.Mesh(new THREE.BoxGeometry(c.x * 2 + 0.06 * m.k, 0.035 * m.k, depth), std(0x3a1a66, { roughness: 0.7 }));
  top.position.set(0, m.counterY - 0.0175 * m.k, (c.z0 + c.z1) / 2); g.add(top);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(c.x * 2 + 0.07 * m.k, 0.012 * m.k, 0.012 * m.k), std(GREEN, { emissive: GREEN, emissiveIntensity: 0.5 }));
  edge.position.set(0, m.counterY - 0.006 * m.k, c.z1 + 0.004 * m.k); g.add(edge);
  const front = new THREE.Mesh(new THREE.BoxGeometry(c.x * 2 + 0.06 * m.k, 0.5 * m.k, 0.02 * m.k), std(DARK, { roughness: 0.8 }));
  front.position.set(0, m.counterY - 0.035 * m.k - 0.25 * m.k, c.z1); g.add(front);
  return g;
}

// ── drawing one host's props (stage, dashboard, and the studio's own preview) ──
export class PropView {
  // space: what the avatar stands in (slot group or scene); gearUrl(id) -> Promise<blob URL> for uploaded models.
  constructor(space, { gearUrl = null } = {}) {
    this.space = space; this.gearUrl = gearUrl; this.objs = new Map(); this.key = ''; this.counter = null; this.m = null;
    this.shown = new Map(); this.boxes = new Map(); this.mounts = new Map(); this.books = []; this.box = null; this.next = -2;
  }
  // props: the room's props settings; slot: 0 or 1; gear: uploaded models list; m: measureRig() for this character.
  setup(props, slot, gear, m) {
    const seat = props?.on ? props.seats?.[slot] : null, box = props?.on ? boxBooks(props, slot) : [];
    this.books = props?.on ? props.books || [] : [];
    const want = new Map();
    if (seat?.hat) want.set('hat', seat.hat);
    if (seat?.glove) want.set('glove', seat.glove + ':' + seat.hand);
    if (seat?.mic) want.set('mic', seat.mic);
    // Books out of the box are made when they show up (draw); they're kept while that cover is still in the box.
    for (const b of box) if (this.objs.get('b' + b.i)?.key === b.img) want.set('b' + b.i, b.img);
    const key = JSON.stringify([...want]) + '|' + box.map(b => b.i + b.img).join(',') + '|' + (props?.on && props.counter !== false) + '|' + (m ? m.k.toFixed(3) + m.counterY.toFixed(3) : '');
    if (key === this.key) return; this.key = key; this.m = m; this.gear = gear; this.inBox = new Set(box.map(b => b.i));
    for (const [id, o] of [...this.objs]) if (o.key !== want.get(id) || !m) this.unmake(id);
    if (this.counter) { this.counter.removeFromParent(); this.counter = null; }
    if (this.box) { this.box.removeFromParent(); this.box = null; this.next = -2; }
    if (!m) return;
    if (props?.on && props.counter !== false && (want.size || box.length)) { this.counter = counterModel(m); this.space.add(this.counter); }
    if (box.length) { this.box = boxModel(m); this.space.add(this.box); }
    for (const [id, v] of want) if (!this.objs.has(id)) this.make(id, v, gear, m);
  }
  unmake(id) { const o = this.objs.get(id); if (o) o.outer.removeFromParent(); this.objs.delete(id); this.boxes.delete(id); this.shown.delete(id); this.mounts.delete(id); }
  mountOf(id) { return this.mounts.get(id) || null; }
  // The front book in the box shows the next cover.
  showNext(n) {
    if (!this.box || n === this.next) return; this.next = n;
    const mat = this.box.userData.front, url = this.books[n]?.img;
    mat.map = url ? coverTexture(url) : null; mat.color.set(url ? 0xffffff : DARK); mat.needsUpdate = true;
  }
  make(id, v, gear, m) {
    const outer = new THREE.Group(); outer.matrixAutoUpdate = false; outer.visible = false;
    const fit = new THREE.Group(); outer.add(fit);
    const o = { key: v, outer, fit }; this.objs.set(id, o);
    (this.space.parent || this.space).add(outer);
    const kind = kindOf(id), gid = kind === 'glove' ? v.split(':')[0] : v;
    const asModelled = !!(m.rigFit && allGear(gear).find(x => x.id === gid)?.fit === 'rig');
    const place = (model, real = false) => {
      if (this.objs.get(id) !== o) return;
      fit.clear();
      if (real && asModelled) {
        // Made for this avatar: modelled in the bone's own space. Keep its size; its origin moves to the bottom middle
        // (a hat) or the middle (anything else), and that spot relative to the bone is where it goes on.
        fit.scale.set(1, 1, 1);
        const b0 = new THREE.Box3().setFromObject(model), c = b0.getCenter(V()); if (kind === 'hat') c.y = b0.min.y;
        model.position.sub(c); const wrap = new THREE.Group(); wrap.add(model);
        this.mounts.set(id, M().makeTranslation(c.x, c.y, c.z));
        const b = new THREE.Box3().setFromObject(wrap); fit.add(wrap);
        if (!b.isEmpty()) this.boxes.set(id, b);
        return;
      }
      const size = new THREE.Box3().setFromObject(model).getSize(V());
      const s = kind === 'hat' ? (m.headW * 1.12) / Math.max(1e-3, size.x)
        : kind === 'glove' ? (m.handLen * 1.45) / Math.max(1e-3, size.x)
          : kind === 'mic' ? (0.21 * m.k) / Math.max(1e-3, size.y) : m.k;
      fit.scale.set(s * (kind === 'glove' && v.endsWith(':r') ? -1 : 1), s, s);
      // Its box in the prop's own space (what the counter and grabbing go by): measured on a stand-in parent.
      const tmp = new THREE.Group(); tmp.scale.copy(fit.scale); tmp.add(model); tmp.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(tmp); fit.add(model);
      if (!b.isEmpty()) this.boxes.set(id, b);
    };
    if (kind === 'book') place(bookModel(v));
    else if (BUILT[gid]) place(builtinModel(gid));
    else {
      place(builtinModel({ hat: 'cap', glove: 'gauntlet', mic: 'mic' }[kind])); // stand-in while the real one loads
      const g = allGear(gear).find(x => x.id === gid);
      if (g && this.gearUrl) Promise.all([this.gearUrl(gid), import('../../assets/vendor/three-addons/GLTFLoader.js')])
        .then(([url, { GLTFLoader }]) => new GLTFLoader().loadAsync(url)).then(gltf => place(gltf.scene, true)).catch(() => { /* keep the stand-in */ });
    }
  }
  boxOf(id) { return this.boxes.get(id) || defaultBox(id, this.m?.k || 1); }
  // state: wire entries [[id, mode, x,y,z, qx,qy,qz,qw]]; rig: the posed, updated character.
  draw(rig, state, smooth = true, next = -1) {
    const live = new Set();
    this.showNext(Number.isInteger(next) ? next : -1);
    // Books just pulled out of the box: make them now.
    if (this.m) for (const e of state || []) if (e[0][0] === 'b' && !this.objs.has(e[0])) {
      const i = Number(e[0].slice(1)), b = this.books[i];
      if (b && this.inBox?.has(i)) this.make(e[0], b.img, this.gear, this.m);
    }
    if (rig && this.m) {
      this.space.updateWorldMatrix(true, false); rig.root.updateMatrixWorld(true);
      const host = (this.space.parent || this.space); host.updateWorldMatrix(true, false);
      const hostInv = host.matrixWorld.clone().invert();
      const boneW = { H: rig.boneNode?.('head'), L: rig.boneNode?.('leftHand'), R: rig.boneNode?.('rightHand') };
      for (const e of state || []) {
        const o = this.objs.get(e[0]); if (!o) continue;
        const rel = M().compose(V(e[2], e[3], e[4]), new THREE.Quaternion(e[5], e[6], e[7], e[8]).normalize(), ONE);
        let world;
        if (e[1] === 'F') {
          // Loose props arrive ~20 times a second: ease toward each new spot so the flight looks smooth.
          const p = V(), q = Q(), s = V(); rel.decompose(p, q, s);
          const was = this.shown.get(e[0]);
          if (smooth && was && was.p.distanceTo(p) < 0.5 * this.m.k) { was.p.lerp(p, 0.45); was.q.slerp(q, 0.45); } else this.shown.set(e[0], { p, q });
          const sh = this.shown.get(e[0]);
          world = this.space.matrixWorld.clone().multiply(M().compose(sh.p, sh.q, ONE));
        } else {
          const b = boneW[e[1]]; if (!b) continue;
          this.shown.delete(e[0]);
          world = b.matrixWorld.clone().multiply(rel);
        }
        o.outer.matrix.copy(hostInv.clone().multiply(world)); o.outer.matrixWorldNeedsUpdate = true; o.outer.visible = true; live.add(e[0]);
      }
    }
    for (const [id, o] of this.objs) if (!live.has(id)) o.outer.visible = false;
    if (this.counter) this.counter.visible = !!rig;
    if (this.box) this.box.visible = !!rig;
  }
  dispose() { for (const o of this.objs.values()) o.outer.removeFromParent(); this.objs.clear(); if (this.counter) this.counter.removeFromParent(); this.counter = null; if (this.box) this.box.removeFromParent(); this.box = null; this.key = ''; }
}
