// One tracked frame, packed small for the trip from a seat (a person's tracking page) to the stage: the smoothed
// body, the hands (already sorted left/right), the face's turn and blendshapes, and the seat's calibration. About 2 KB.
// The stage runs the solver itself, against its own avatar, so any character can wear anyone's motion.
import * as THREE from '../../assets/vendor/three-0.160.0.module.min.js';
import { assignHands } from './solve.mjs';

const r = (x, k) => Math.round(x * k) / k;
const flat = (pts, k) => { const out = []; for (const p of pts) out.push(r(p.x, k), r(p.y, k), r(p.z, k)); return out; };
const pts = (a, n) => { if (!Array.isArray(a) || a.length !== n * 3 || !a.every(Number.isFinite)) return null; const out = []; for (let i = 0; i < n; i++) out.push({ x: a[i * 3], y: a[i * 3 + 1], z: a[i * 3 + 2] }); return out; };

// frame: tracker output with pose.world filtered ({ face, pose, hands }); cal: { head: Quaternion|null, blink, jaw }.
export function encodeFrame(frame, cal = {}, t = 0) {
  const d = { v: 1, t: Math.round(t) };
  if (frame.face?.matrix) {
    const s = {};
    for (const [k, x] of Object.entries(frame.face.blendshapes || {})) if (x > 0.005) s[k] = r(x, 1000);
    d.f = { m: Array.from(frame.face.matrix, x => r(x, 1e4)), s };
  }
  if (frame.pose?.world?.length === 33) d.p = { w: flat(frame.pose.world, 1e4), v: frame.pose.world.map(p => r(p.visibility ?? 1, 100)) };
  const hands = assignHands(frame.hands || [], frame.pose?.image || null);
  d.h = { l: hands.left?.world ? flat(hands.left.world, 1e4) : null, r: hands.right?.world ? flat(hands.right.world, 1e4) : null };
  d.c = { h: cal.head ? cal.head.toArray().map(x => r(x, 1e4)) : null, b: r(cal.blink ?? 0.1, 1000), j: r(cal.jaw ?? 0.03, 1000) };
  // Whole-body motion: the calibrated head position (cm) and whether the seat has it switched on.
  if (Array.isArray(cal.pos) && cal.pos.length === 3 && cal.pos.every(Number.isFinite)) d.c.p = cal.pos.map(x => r(x, 100));
  d.c.m = cal.body === false ? 0 : 1;
  d.c.k = cal.collide === false ? 0 : 1;
  // Measured arm lengths are only used on the seat (arm depth is applied there), so they aren't sent.
  return d;
}

// Back to what solve() takes. Anything malformed is dropped (that part counts as not tracked), never thrown.
export function decodeFrame(d) {
  if (!d || typeof d !== 'object' || d.v !== 1) return null;
  const frame = { face: null, pose: null, hands: { left: null, right: null } };
  if (d.f && Array.isArray(d.f.m) && d.f.m.length === 16 && d.f.m.every(Number.isFinite)) {
    const bs = {};
    if (d.f.s && typeof d.f.s === 'object') for (const [k, x] of Object.entries(d.f.s)) if (/^[A-Za-z_]{1,40}$/.test(k) && Number.isFinite(x)) bs[k] = Math.max(0, Math.min(1, x));
    frame.face = { matrix: d.f.m, blendshapes: bs };
  }
  const w = pts(d.p?.w, 33);
  if (w && Array.isArray(d.p.v) && d.p.v.length === 33) frame.pose = { world: w.map((p, i) => ({ ...p, visibility: Number.isFinite(d.p.v[i]) ? d.p.v[i] : 0 })), image: null };
  for (const [k, side] of [['l', 'left'], ['r', 'right']]) { const h = pts(d.h?.[k], 21); if (h) frame.hands[side] = { world: h }; }
  const c = d.c || {}, head = Array.isArray(c.h) && c.h.length === 4 && c.h.every(Number.isFinite) ? new THREE.Quaternion().fromArray(c.h).normalize() : null;
  const pos = Array.isArray(c.p) && c.p.length === 3 && c.p.every(Number.isFinite) ? c.p.map(x => Math.max(-500, Math.min(500, x))) : null;
  const cal = { head, blink: Number.isFinite(c.b) ? c.b : 0.1, jaw: Number.isFinite(c.j) ? c.j : 0.03, pos, body: c.m !== 0, collide: c.k !== 0 };
  return { frame, cal, t: Number(d.t) || 0 };
}
