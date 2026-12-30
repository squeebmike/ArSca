// "What I'm holding" (store, 2026-12-29: "if I'm actually holding a book? Can the avatar actually hold the book? ...
// let's see if you can actually put what I'm holding in my hands. Try that"). The tracking page runs a small object
// detector (MediaPipe EfficientDet-Lite0, bundled, local) a few times a second; a handheld thing with your hand on it
// is cut out of the camera picture and sent to the stage with where it sits relative to your hands, in
// shoulder-widths. The stage puts that picture on a thin card in the avatar's hands, sized to the avatar, following
// the hands every frame. The picture stays readable (never mirrored). Only the cut-out (a small JPEG, ~2 a second)
// leaves the computer -- never the camera video.
import * as THREE from '../../assets/vendor/three-0.160.0.module.min.js';
import { assignHands, POSE } from './solve.mjs';

// The detector's labels are COCO's, and it is weak on a comic held face-on (a test cover came back as "kite"), so the
// label doesn't have to be right: anything with your hand on it counts, except people and things nobody holds up.
export const NOT_HELD = new Set(['person', 'chair', 'couch', 'bed', 'dining table', 'toilet', 'tv', 'refrigerator', 'oven', 'microwave', 'sink',
  'potted plant', 'car', 'bus', 'truck', 'train', 'airplane', 'boat', 'motorcycle', 'bicycle', 'bench', 'traffic light', 'fire hydrant',
  'stop sign', 'parking meter', 'horse', 'cow', 'elephant', 'bear', 'zebra', 'giraffe', 'sheep']);
export const HELD_TIMING = { appearHits: 2, releaseMs: 1200, detectEveryMs: 220, imageEveryMs: 450 };

const inside = (p, b, pad) => p.x >= b.x - pad * b.w && p.x <= b.x + b.w * (1 + pad) && p.y >= b.y - pad * b.h && p.y <= b.y + b.h * (1 + pad);
const handInBox = (h, b) => (h?.image || []).filter(p => inside(p, b, 0.12)).length;

// detections: [{ box:{x,y,w,h} (0-1 of the picture), label, score }]; hands: tracker hands (picture coordinates).
// The best handheld thing with at least a few hand points on or around it, or null.
export function pickHeld(detections = [], hands = [], { minScore = 0.2 } = {}) {
  let best = null;
  for (const d of detections) {
    if (!d?.box || !(d.score >= minScore) || NOT_HELD.has(d.label)) continue;
    const touch = hands.reduce((n, h) => n + handInBox(h, d.box), 0);
    if (touch < 3) continue;
    // A thing as big as half the picture is the background, not something in your hands.
    if (d.box.w * d.box.h > 0.5) continue;
    const rank = d.score * (1 + touch / 21) * (d.label === 'book' ? 1.3 : 1);
    if (!best || rank > best.rank) best = { ...d, rank };
  }
  return best;
}

// Backup when the detector sees nothing: both hands up, fingers up, level with each other and about a book's width
// apart -- the "showing a comic to the camera" grip. The box spans the hands and is comic-shaped (1 : 1.52), a little
// more above the grip than below. hands/poseImage are picture coordinates; aspect = width / height.
export function handsBox(hands = [], poseImage = null, aspect = 16 / 9) {
  const hs = hands.filter(h => h?.image?.length === 21);
  if (hs.length !== 2) return null;
  const up = h => h.image[12].y < h.image[0].y - 0.02;
  if (!hs.every(up)) return null;
  const k = hs.map(h => h.image[9]).sort((a, b) => a.x - b.x);
  const L = poseImage?.[11], R = poseImage?.[12];
  const sw = L && R ? Math.hypot((L.x - R.x) * aspect, L.y - R.y) : 0.25 * aspect;
  const gap = (k[1].x - k[0].x) * aspect;
  if (!(gap > 0.5 * sw && gap < 2.2 * sw) || Math.abs(k[0].y - k[1].y) > 0.35 * sw) return null;
  const w = k[1].x - k[0].x, h = Math.min(1, w * aspect * 1.52), cy = (k[0].y + k[1].y) / 2 - 0.15 * h;
  const y = Math.max(0, Math.min(1 - h, cy - h / 2));
  return { box: { x: k[0].x, y, w, h }, label: 'held up', score: 0.5 };
}

// Shows up after a couple of sightings in a row, follows smoothly, lets go a moment after it stops being seen.
export class HeldTracker {
  constructor(t = HELD_TIMING) { this.t = t; this.hits = 0; this.box = null; this.label = ''; this.lastSeen = -Infinity; }
  update(pick, now) {
    if (pick) {
      this.hits++; this.lastSeen = now; this.label = pick.label;
      const b = pick.box;
      this.box = this.box ? { x: this.box.x * 0.4 + b.x * 0.6, y: this.box.y * 0.4 + b.y * 0.6, w: this.box.w * 0.4 + b.w * 0.6, h: this.box.h * 0.4 + b.h * 0.6 } : { ...b };
    } else if (now - this.lastSeen > this.t.releaseMs) { this.hits = 0; this.box = null; }
    return this.hits >= this.t.appearHits && this.box ? { box: this.box, label: this.label } : null;
  }
}

// Where the thing sits relative to the hands holding it, in shoulder-widths, in the frame the avatar sees (mirrored
// when Mirror me is on). frame = the prepared frame (mirrored hands + pose picture); aspect = video width / height.
// Returns { rel:{cx,cy,w,h}, sides:['left'|'right'] } or null.
export function holdGeometry(box, frame, { mirror = true, aspect = 16 / 9 } = {}) {
  if (!box || !frame) return null;
  const b = mirror ? { x: 1 - box.x - box.w, y: box.y, w: box.w, h: box.h } : box;
  const assigned = assignHands(frame.hands || [], frame.pose?.image || null);
  const sides = ['left', 'right'].filter(s => handInBox(assigned[s], b) >= 3);
  if (!sides.length) return null;
  const knuckle = s => assigned[s].image[9] || assigned[s].image[0];
  const anchor = sides.map(knuckle).reduce((a, p) => ({ x: a.x + p.x / sides.length, y: a.y + p.y / sides.length }), { x: 0, y: 0 });
  const im = frame.pose?.image, L = im?.[POSE.lShoulder], R = im?.[POSE.rShoulder];
  const sw = L && R ? Math.hypot((L.x - R.x) * aspect, L.y - R.y) : 0.25 * aspect;
  if (!(sw > 0.02)) return null;
  return { sides, rel: { cx: ((b.x + b.w / 2) - anchor.x) * aspect / sw, cy: ((b.y + b.h / 2) - anchor.y) / sw, w: b.w * aspect / sw, h: b.h / sw } };
}

// Cut the box out of the (unmirrored) video into a small JPEG data URL, longest side `size` px.
export function cropToJpeg(video, box, canvas = document.createElement('canvas'), size = 256, quality = 0.72) {
  const W = video.videoWidth, H = video.videoHeight;
  if (!W || !H || !box) return '';
  const sx = Math.max(0, box.x * W), sy = Math.max(0, box.y * H), sw = Math.min(W - sx, box.w * W), sh = Math.min(H - sy, box.h * H);
  if (!(sw > 8 && sh > 8)) return '';
  const k = size / Math.max(sw, sh);
  canvas.width = Math.max(8, Math.round(sw * k)); canvas.height = Math.max(8, Math.round(sh * k));
  canvas.getContext('2d').drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

// What goes on the wire, checked (shared with the Live Studio room, which has no 3D code).
import { cleanHeld } from './avatar-room.mjs';
export { cleanHeld };
// Which of the show's books is in your hands: each cover boiled down to a tiny colour picture (6 x 9), compared with
// the camera's cut-out. Close enough and the stage draws that cover's clean art on the book instead of the camera's.
export function describeImage(source, canvas = document.createElement('canvas')) {
  canvas.width = 6; canvas.height = 9;
  const g = canvas.getContext('2d', { willReadFrequently: true }); g.drawImage(source, 0, 0, 6, 9);
  return normalize(Array.from(g.getImageData(0, 0, 6, 9).data).filter((_, i) => i % 4 !== 3));
}
export function normalize(v) {
  const mean = v.reduce((a, b) => a + b, 0) / v.length, c = v.map(x => x - mean), n = Math.hypot(...c) || 1;
  return c.map(x => x / n);
}
// list: [{ i, d }] -> the best i at or above `min` similarity, else null.
export function bestCover(desc, list = [], min = 0.82) {
  let best = null, bs = min;
  for (const e of list) { if (!e?.d || e.d.length !== desc.length) continue; const s = e.d.reduce((a, x, k) => a + x * desc[k], 0); if (s >= bs) { bs = s; best = e.i; } }
  return best;
}
export const sidesCode = sides => (sides.includes('left') && sides.includes('right') ? 'lr' : sides.includes('left') ? 'l' : 'r');

// The card in the avatar's hands. parent = what the avatar stands in (the stage slot's group, or the scene).
export class HeldItem {
  constructor(parent) {
    this.parent = parent;
    const edge = new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.8 });
    this.front = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [edge, edge, edge, edge, this.front, edge]);
    this.mesh.visible = false; this.mesh.renderOrder = 2;
    parent.add(this.mesh);
    this.state = null; this.at = -Infinity; this.tex = null; this.img = ''; this.show = 0; this.coverOf = () => null;
    this.pos = new THREE.Vector3(); this.size = new THREE.Vector2(0.2, 0.3);
  }
  set(d, now) {
    this.state = d; this.at = now;
    // A recognised book: its clean cover. Otherwise the camera's cut-out.
    const src = (d?.c != null && this.coverOf(d.c)) || d?.img;
    if (src && src !== this.img) {
      this.img = src;
      const loader = new THREE.TextureLoader(); loader.setCrossOrigin('anonymous');
      const tex = loader.load(src, () => { this.front.map = tex; this.front.needsUpdate = true; if (this.tex && this.tex !== tex) this.tex.dispose(); this.tex = tex; });
      tex.colorSpace = THREE.SRGBColorSpace;
    }
  }
  // rig: a rig from rig.mjs with bonePosition(); call after the rig's pose is set and updated, before render.
  update(rig, now, enabled = true) {
    const d = this.state, live = enabled && d && rig?.bonePosition && now - this.at < 900 && this.front.map;
    const first = live && this.show < 0.05; // just picked up: jump straight to the hands, at full size
    this.show += ((live ? 1 : 0) - this.show) * 0.25;
    this.mesh.visible = this.show > 0.02;
    if (!live) { if (this.mesh.visible) this.mesh.scale.multiplyScalar(0.92); return; }
    rig.root.updateMatrixWorld(true);
    const local = n => { const p = rig.bonePosition(n); return p ? this.parent.worldToLocal(p) : null; };
    const ls = local('leftUpperArm'), rs = local('rightUpperArm');
    const S = ls && rs ? ls.distanceTo(rs) : 0.3;
    const sides = d.s === 'lr' ? ['left', 'right'] : d.s === 'l' ? ['left'] : ['right'];
    const grips = sides.map(s => local(s + 'MiddleProximal') || local(s + 'Hand')).filter(Boolean);
    if (!grips.length) return;
    const anchor = grips.reduce((a, p) => a.add(p.clone().multiplyScalar(1 / grips.length)), new THREE.Vector3());
    // Picture x runs to the avatar's +X (its left, on screen right); picture y runs down.
    const target = anchor.clone().add(new THREE.Vector3(d.r.cx * S, -d.r.cy * S, 0.035));
    this.pos.lerp(target, first ? 1 : 0.45);
    // A known cover keeps a comic's shape (1 : 1.54) whatever the camera's box was.
    const w = d.r.w * S, h = d.c != null && this.coverOf(d.c) ? w * 1.54 : d.r.h * S;
    this.size.lerp(new THREE.Vector2(w, h), first ? 1 : 0.3);
    this.mesh.position.copy(this.pos);
    this.mesh.scale.set(this.size.x, this.size.y, Math.max(0.004, 0.02 * S));
    const roll = grips.length === 2 ? Math.atan2(grips[0].y - grips[1].y, grips[0].x - grips[1].x) : 0;
    this.mesh.rotation.set(0, 0, Math.max(-0.5, Math.min(0.5, roll)));
  }
}
