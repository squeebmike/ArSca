// Canned moves (wave, celebrate, point, ...) and the idle pose. Written as where each arm segment POINTS (avatar
// space: +X out to that arm's side, +Y up, +Z toward the viewer) plus finger curl, then aimed with the avatar's own rest
// directions -- so every character, whatever its proportions, does the same move. A move blends in over the live
// tracking and back out; nothing about it is random, so it plays the same every time.
import * as THREE from '../../assets/vendor/three-0.160.0.module.min.js';
import { aimBone } from './solve.mjs';

const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), I = new THREE.Quaternion();
const SEG = { Thumb: ['Metacarpal', 'Proximal', 'Distal'], Index: ['Proximal', 'Intermediate', 'Distal'], Middle: ['Proximal', 'Intermediate', 'Distal'], Ring: ['Proximal', 'Intermediate', 'Distal'], Little: ['Proximal', 'Intermediate', 'Distal'] };
const FIST = { Thumb: 0.9, Index: 1.4, Middle: 1.4, Ring: 1.4, Little: 1.4 };

// One pose: { l, r: { up:[x,y,z], lo:[x,y,z], curl, fingers }, spine, chest, head:[x,y,z] } -> local bone rotations.
export function buildPose(desc, rest) {
  const bones = {};
  if (desc.spine) bones.spine = Q().setFromAxisAngle(V(1, 0, 0), desc.spine);
  if (desc.chest) bones.chest = Q().setFromAxisAngle(V(1, 0, 0), desc.chest);
  if (desc.head) bones.head = Q().setFromEuler(new THREE.Euler(desc.head[0], desc.head[1], desc.head[2], 'YXZ'));
  for (const side of ['left', 'right']) {
    const a = desc[side === 'left' ? 'l' : 'r'], s = side === 'left' ? 1 : -1;
    const ud = rest.dirs[side + 'UpperArm'], ld = rest.dirs[side + 'LowerArm'];
    if (!a || !ud || !ld) continue;
    const out = v => V(v[0] * s, v[1], v[2]);
    const up = aimBone(Q(), ud, out(a.up)), lo = aimBone(up.world, ld, out(a.lo));
    bones[side + 'UpperArm'] = up.local; bones[side + 'LowerArm'] = lo.local;
    for (const [f, segs] of Object.entries(SEG)) {
      const c = a.fingers?.[f] ?? a.curl ?? 0.25;
      for (const k of segs) if (rest.dirs[side + f + k]) bones[side + f + k] = Q().setFromAxisAngle(V(0, 0, 1), -s * (f === 'Thumb' ? c * 0.45 : c));
    }
  }
  return bones;
}

const IDLE_ARM = { up: [0.22, -1, 0.08], lo: [0.12, -1, 0.35], curl: 0.3 };
export const IDLE = { l: IDLE_ARM, r: IDLE_ARM };
const WAVE_A = { l: IDLE_ARM, r: { up: [0.75, 0.6, 0.25], lo: [0.5, 0.85, 0.15], curl: 0.05 } };
const WAVE_B = { l: IDLE_ARM, r: { up: [0.75, 0.6, 0.25], lo: [-0.15, 1, 0.15], curl: 0.05 } };
const V_UP = { up: [0.5, 0.85, 0.1], lo: [0.45, 0.9, 0.05], curl: 1.3 }, V_PUMP = { up: [0.5, 0.85, 0.1], lo: [-0.2, 0.9, 0.25], curl: 1.3 };
const POINT = { l: IDLE_ARM, r: { up: [0.15, 0.05, 1], lo: [0.05, 0.05, 1], fingers: { Thumb: 0.8, Index: 0, Middle: 1.4, Ring: 1.4, Little: 1.4 } } };
const BOW = { l: IDLE_ARM, r: IDLE_ARM, spine: 0.3, chest: 0.25, head: [0.2, 0, 0] };
const SLAM_UP = { l: { up: [0.1, 1, 0.15], lo: [0.05, 1, 0.1], curl: 1.3 }, r: { up: [0.1, 1, 0.15], lo: [0.05, 1, 0.1], curl: 1.3 }, chest: -0.08 };
const SLAM_DOWN = { l: { up: [0.15, -0.35, 1], lo: [0.1, -0.6, 0.8], curl: 1.3 }, r: { up: [0.15, -0.35, 1], lo: [0.1, -0.6, 0.8], curl: 1.3 }, chest: 0.18 };
const SHRUG = { l: { up: [0.45, -0.88, 0.15], lo: [0.55, 0.05, 0.85], curl: 0.1 }, r: { up: [0.45, -0.88, 0.15], lo: [0.55, 0.05, 0.85], curl: 0.1 }, head: [0, 0, 0.15] };
const THUMB = { l: IDLE_ARM, r: { up: [0.3, -0.65, 0.6], lo: [0.1, 0.55, 0.85], fingers: { ...FIST, Thumb: 0 } } };

// [ms, pose] keyframes; each move starts and ends at idle so it blends cleanly.
export const MOVES = {
  wave: [[0, IDLE], [300, WAVE_A], [600, WAVE_B], [900, WAVE_A], [1200, WAVE_B], [1500, WAVE_A], [1900, IDLE]],
  celebrate: [[0, IDLE], [300, { l: V_UP, r: V_UP }], [550, { l: V_PUMP, r: V_PUMP }], [800, { l: V_UP, r: V_UP }], [1050, { l: V_PUMP, r: V_PUMP }], [1300, { l: V_UP, r: V_UP }], [1800, { l: V_UP, r: V_UP }], [2200, IDLE]],
  point: [[0, IDLE], [350, POINT], [1700, POINT], [2100, IDLE]],
  bow: [[0, IDLE], [500, BOW], [1200, BOW], [1800, IDLE]],
  slam: [[0, IDLE], [450, SLAM_UP], [650, SLAM_DOWN], [1150, SLAM_DOWN], [1600, IDLE]],
  shrug: [[0, IDLE], [350, SHRUG], [1200, SHRUG], [1600, IDLE]],
  thumbsUp: [[0, IDLE], [350, THUMB], [1650, THUMB], [2000, IDLE]],
};
export const MOVE_NAMES = Object.keys(MOVES);
export const MOVE_LABELS = { wave: 'WAVE', celebrate: 'CELEBRATE', point: 'POINT', bow: 'BOW', slam: 'SLAM', shrug: 'SHRUG', thumbsUp: '👍 THUMBS UP' };

const cache = new WeakMap();
const built = (desc, rest) => { let m = cache.get(rest); if (!m) cache.set(rest, (m = new Map())); if (!m.has(desc)) m.set(desc, buildPose(desc, rest)); return m.get(desc); };
export const idlePose = rest => built(IDLE, rest);
export const moveLength = name => (MOVES[name] ? MOVES[name][MOVES[name].length - 1][0] : 0);

// t ms into a move -> { bones, weight } (weight eases in and out over the tracking), or null once it's over.
export function evalMove(name, t, rest) {
  const keys = MOVES[name]; if (!keys || !(t >= 0)) return null;
  const dur = moveLength(name); if (t >= dur) return null;
  let k = 0; while (k < keys.length - 2 && t >= keys[k + 1][0]) k++;
  const [t0, a] = keys[k], [t1, b] = keys[k + 1], x = Math.min(1, Math.max(0, (t - t0) / Math.max(1, t1 - t0))), e = x * x * (3 - 2 * x);
  const A = built(a, rest), B = built(b, rest), bones = {};
  for (const n of new Set([...Object.keys(A), ...Object.keys(B)])) bones[n] = Q().slerpQuaternions(A[n] || I, B[n] || I, e);
  return { bones, weight: Math.max(0, Math.min(1, t / 180, (dur - t) / 220)) };
}
// The live pose with a move laid over it.
export function applyMove(base, move) {
  if (!move) return base;
  const out = { ...base };
  for (const [n, q] of Object.entries(move.bones)) out[n] = Q().slerpQuaternions(base[n] || I, q, move.weight);
  return out;
}
