// THE GARAGE IN 3D (store, 2026-12-07: "5 is going to be the garage shed. Think of it as like the Rick and Morty
// garage game that they have for VR, but, you know, with our sheds, and it's comic related").
// Inspiration only: a cluttered mad-inventor garage that is all ours -- comic-grading machine with glowing tubes, a
// printing press rolling out pages, long-box shelves, a saggy couch, a fridge, a robot arm, CRT consoles, a slab tank,
// a mana coil -- and the street through the open doors (the crawl's own street art). No one else's characters or look.
//
// The crawl (shed-crawl-fp.mjs) still walks the floor and hands over its camera every frame (setHeadless + camera()),
// so the walk, the peeks, the boss intro's whip and every shake are the same; this draws what you see, in real 3D,
// small (the crawl's own size) and blown up with sharp pixels, so OBS stays light.
import * as THREE from '../assets/vendor/three-0.160.0.module.min.js';

const TAU = Math.PI * 2;
const hash = (a, b, c = 0) => (((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) >>> 0) % 1000 / 1000;
const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...o });
const glow = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });

// ── Textures, drawn here (no files) ──
function canvasTex(w, h, draw, repeat = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const speck = (x, w, h, n, cols, seed = 1) => { for (let k = 0; k < n; k++) { x.fillStyle = cols[k % cols.length]; x.fillRect(Math.floor(hash(k, seed) * w), Math.floor(hash(seed, k, 7) * h), 1 + (k % 2), 1); } };
// Comic sound effects on the walls: our own bursts and words.
const BURSTS = ['POW!', 'ZAP!', 'KRAK!', 'BOOM!', 'WHAM!', 'SOLD!', 'MINT!', '9.8!'];
function burst(x, cx, cy, r, word, fill) {
  x.save(); x.translate(cx, cy); x.beginPath(); for (let k = 0; k < 24; k++) { const a = k / 24 * TAU, rr = k % 2 ? r * 0.62 : r; x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.8); } x.closePath();
  x.fillStyle = fill; x.fill(); x.lineWidth = 2; x.strokeStyle = '#111'; x.stroke();
  x.rotate(-0.15); x.font = `900 ${Math.round(r * 0.55)}px Impact, Arial Black, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 3; x.strokeStyle = '#111'; x.strokeText(word, 0, 0); x.fillStyle = '#fff'; x.fillText(word, 0, 0); x.restore();
}
function wallTextures() {
  const peg = canvasTex(64, 64, (x, w, h) => {
    x.fillStyle = '#8a7a5c'; x.fillRect(0, 0, w, h); x.fillStyle = '#6a5c44'; for (let y = 4; y < 40; y += 5) for (let xx = 3; xx < w; xx += 5) x.fillRect(xx, y, 1, 1);
    x.fillStyle = '#3d6b8f'; x.fillRect(0, 44, w, 20); x.fillStyle = '#2c5373'; x.fillRect(0, 44, w, 2); speck(x, w, 20, 30, ['#35607f', '#477aa0'], 3);
    x.strokeStyle = '#555'; x.lineWidth = 2; x.beginPath(); x.moveTo(10, 10); x.lineTo(10, 26); x.moveTo(6, 10); x.lineTo(14, 10); x.stroke(); // a hammer
    x.fillStyle = '#c33'; x.fillRect(28, 12, 3, 14); x.fillStyle = '#ddd'; x.fillRect(29, 6, 1, 6); // a screwdriver
    x.strokeStyle = '#999'; x.beginPath(); x.arc(48, 20, 7, 0, TAU); x.stroke(); // a coil of wire
  });
  const block = canvasTex(64, 64, (x, w, h) => {
    x.fillStyle = '#b9b4a8'; x.fillRect(0, 0, w, h); x.fillStyle = '#9a958a';
    for (let r = 0; r < 8; r++) { x.fillRect(0, r * 8, w, 1); for (let c = 0; c < 3; c++) x.fillRect((c * 24 + (r % 2) * 12) % w, r * 8, 1, 8); }
    speck(x, w, h, 60, ['#a8a397', '#c8c3b6'], 5); x.fillStyle = '#7a1f22'; x.fillRect(0, 52, w, 3);
  });
  const poster = canvasTex(64, 64, (x, w, h) => {
    x.fillStyle = '#6b4a2e'; x.fillRect(0, 0, w, h); x.fillStyle = '#5a3c24'; for (let xx = 0; xx < w; xx += 8) x.fillRect(xx, 0, 1, h); speck(x, w, h, 40, ['#5e4128', '#7a5636'], 9);
  });
  const stone = canvasTex(64, 64, (x, w, h) => {
    x.fillStyle = '#4a4752'; x.fillRect(0, 0, w, h); x.fillStyle = '#2e2b34';
    for (let r = 0; r < 4; r++) { x.fillRect(0, r * 16, w, 2); for (let c = 0; c < 3; c++) x.fillRect((c * 22 + (r % 2) * 11) % w, r * 16, 2, 16); } speck(x, w, h, 80, ['#55525e', '#3d3a44', '#3f5a3a'], 11);
  });
  return { peg, block, poster, stone };
}
function floorTextures() {
  const concrete = canvasTex(64, 64, (x, w, h) => {
    x.fillStyle = '#7d7a74'; x.fillRect(0, 0, w, h); speck(x, w, h, 120, ['#73706a', '#88857e', '#6a6761'], 2);
    x.fillStyle = '#3c3a3633'; x.beginPath(); x.ellipse(40, 22, 7, 4, 0.4, 0, TAU); x.fill(); x.fillStyle = '#5c5a56'; x.fillRect(0, 63, w, 1); x.fillRect(63, 0, 1, h);
  }, true);
  const cobble = canvasTex(64, 64, (x, w, h) => { x.fillStyle = '#3a3640'; x.fillRect(0, 0, w, h); x.fillStyle = '#4c4854'; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) x.fillRect(c * 16 + 1 + (r % 2) * 4, r * 16 + 1, 13, 13); speck(x, w, h, 60, ['#2a2730', '#56525e'], 4); }, true);
  const ply = canvasTex(64, 64, (x, w, h) => { x.fillStyle = '#9a7a52'; x.fillRect(0, 0, w, h); x.fillStyle = '#5a4026'; x.fillRect(0, 28, w, 8); x.fillStyle = '#86683f'; for (let y = 0; y < h; y += 3) x.fillRect(0, y, w, 1); }, true);
  const vault = canvasTex(64, 64, (x, w, h) => { x.fillStyle = '#25222b'; x.fillRect(0, 0, w, h); speck(x, w, h, 50, ['#1c1a21', '#302c37'], 6); }, true);
  return { concrete, cobble, ply, vault };
}
// A comic cover, ours, for when the store's pictures aren't there.
function fakeCover(k) {
  return canvasTex(24, 32, (x, w, h) => {
    const cols = ['#e33', '#36c', '#fc3', '#3b5', '#a4e', '#f80'];
    x.fillStyle = cols[k % 6]; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(1, 1, w - 2, 7); x.fillStyle = '#111'; x.fillRect(3, 3, w - 6, 3);
    x.fillStyle = cols[(k + 2) % 6]; x.beginPath(); x.arc(12, 20, 7, 0, TAU); x.fill(); x.fillStyle = '#111'; x.fillRect(9, 18, 2, 2); x.fillRect(13, 18, 2, 2);
  });
}

// ── Geometry from the crawl's map ──
function quadGeo(quads) {
  const pos = [], uv = [], idx = [];
  for (const q of quads) { const b = pos.length / 3; pos.push(...q.p.flat()); uv.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// The wall face between wall cell (x, y) and the open cell next to it at (x + dx, y + dy): corners in order of w (0..1 along +x or +z).
function face(x, y, dx, dy) {
  if (dx) { const X = dx > 0 ? x + 1 : x; return { p: [[X, 0, y], [X, 0, y + 1], [X, 1, y + 1], [X, 1, y]], along: 'z' }; }
  const Z = dy > 0 ? y + 1 : y; return { p: [[x, 0, Z], [x + 1, 0, Z], [x + 1, 1, Z], [x, 1, Z]], along: 'x' };
}

// ── The props: a mad comic inventor's garage ──
function box(w, h, d, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; }
function cyl(rt, rb, h, m, x = 0, y = 0, z = 0, seg = 10) { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y, z); return o; }
const M = () => ({
  wood: lam(0x8a5a32), dark: lam(0x2a2730), metal: lam(0x8c939c), steel: lam(0x5c636c), red: lam(0xc0392b), yellow: lam(0xf1c40f), white: lam(0xe8e6df),
  green: lam(0x2e8b57), couch: lam(0x7a4a8c), cushion: lam(0x9a63ad), black: lam(0x18161c), cardboard: lam(0xc49a5c), blue: lam(0x2f6db5),
});
function coverPlane(w, h, getTex, k) { const m = new THREE.MeshBasicMaterial({ map: getTex(k), side: THREE.DoubleSide }); const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.userData.cover = k; return o; }
function screenTex(kind) {
  const c = document.createElement('canvas'); c.width = 32; c.height = 24; const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter;
  t.userData = { c, kind }; return t;
}
function paintScreen(t, tm) {
  const { c, kind } = t.userData, x = c.getContext('2d'); x.fillStyle = '#031a08'; x.fillRect(0, 0, 32, 24); x.fillStyle = '#5cff7a';
  if (kind === 0) { for (let r = 0; r < 6; r++) { const n = Math.floor(hash(r, Math.floor(tm * 2 + r)) * 26); x.fillRect(2, 2 + r * 3.6, n, 2); } }
  else if (kind === 1) { for (let px = 0; px < 32; px++) x.fillRect(px, 12 + Math.round(Math.sin(px * 0.5 + tm * 6) * 6 * Math.sin(tm * 0.7)), 1, 1); }
  else { x.fillStyle = '#ffcf3a'; x.font = 'bold 9px monospace'; x.fillText('CGC', 2, 10); x.fillStyle = '#5cff7a'; x.fillText((9 + Math.floor(tm) % 10 / 10).toFixed(1), 4, 20); }
  t.needsUpdate = true;
}
// Each builder: a group facing +z (the hall), standing on y = 0; tick(t) animates it.
function buildProp(kind, m, getTex, k) {
  const g = new THREE.Group(), ticks = [];
  if (kind === 'bench') {
    g.add(box(0.95, 0.04, 0.38, m.wood, 0, 0.37, 0)); for (const sx of [-0.43, 0.43]) for (const sz of [-0.15, 0.15]) g.add(box(0.04, 0.37, 0.04, m.wood, sx, 0.185, sz));
    g.add(box(0.95, 0.03, 0.34, m.wood, 0, 0.1, 0)); g.add(box(0.95, 0.42, 0.02, m.cardboard, 0, 0.6, -0.18));
    for (let n = 0; n < 6; n++) g.add(box(0.03, 0.12 + (n % 3) * 0.03, 0.02, [m.red, m.steel, m.yellow][n % 3], -0.38 + n * 0.14, 0.66, -0.16));
    g.add(box(0.12, 0.08, 0.1, m.steel, 0.35, 0.43, 0.05)); // the vise
    const arm = cyl(0.012, 0.012, 0.3, m.black, -0.3, 0.52, 0); arm.rotation.z = 0.5; g.add(arm); const lamp = cyl(0.03, 0.07, 0.07, m.green, -0.37, 0.65, 0); g.add(lamp); g.add(cyl(0.025, 0.025, 0.02, glow(0xfff2b0), -0.37, 0.61, 0));
    const cv = coverPlane(0.14, 0.2, getTex, k); cv.rotation.x = -Math.PI / 2; cv.position.set(-0.1, 0.393, 0.04); g.add(cv);
    g.add(box(0.08, 0.02, 0.12, m.black, 0.12, 0.4, 0.06)); // a magnifier stand
  } else if (kind === 'grader') {
    g.add(box(0.62, 0.48, 0.38, m.steel, 0, 0.24, 0)); g.add(box(0.5, 0.06, 0.02, m.yellow, 0, 0.4, 0.2)); g.add(box(0.2, 0.14, 0.02, m.black, -0.15, 0.24, 0.2));
    const scr = screenTex(2), s = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.12), new THREE.MeshBasicMaterial({ map: scr })); s.position.set(-0.15, 0.24, 0.212); g.add(s);
    const tubes = [];
    for (let n = 0; n < 3; n++) { const c = [0x39f0ff, 0xff4fd8, 0x7cff4f][n], t = cyl(0.055, 0.055, 0.34, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.75 }), -0.18 + n * 0.18, 0.66, 0); g.add(t); tubes.push(t); g.add(cyl(0.07, 0.07, 0.03, m.metal, -0.18 + n * 0.18, 0.49, 0)); g.add(cyl(0.07, 0.07, 0.03, m.metal, -0.18 + n * 0.18, 0.84, 0)); }
    const slab = new THREE.Group(); slab.add(box(0.16, 0.22, 0.02, new THREE.MeshLambertMaterial({ color: 0xdde8f0, transparent: true, opacity: 0.6 }))); const cv = coverPlane(0.12, 0.16, getTex, k); cv.position.set(0, -0.02, 0.012); slab.add(cv); slab.add(box(0.16, 0.04, 0.025, m.red, 0, 0.09, 0)); slab.position.set(0.15, 0.3, 0.21); g.add(slab);
    const leds = []; for (let n = 0; n < 5; n++) { const l = box(0.025, 0.025, 0.01, glow(0xff3030), 0.06 + n * 0.04, 0.13, 0.2); g.add(l); leds.push(l); }
    ticks.push(t => { tubes.forEach((tb, n) => { tb.material.opacity = 0.55 + 0.35 * Math.sin(t * 3 + n * 2); }); leds.forEach((l, n) => { l.visible = Math.floor(t * 4 + n * 1.7) % 3 !== 0; }); slab.position.z = 0.21 + Math.max(0, Math.sin(t * 0.8)) * 0.08; paintScreen(scr, t); });
  } else if (kind === 'press') {
    for (const sx of [-0.36, 0.36]) g.add(box(0.05, 0.62, 0.42, m.red, sx, 0.31, 0));
    const r1 = cyl(0.09, 0.09, 0.66, m.metal, 0, 0.42, 0.02, 12), r2 = cyl(0.09, 0.09, 0.66, m.steel, 0, 0.24, 0.02, 12); r1.rotation.z = r2.rotation.z = Math.PI / 2; g.add(r1, r2);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 14), m.black); wheel.position.set(0.42, 0.42, 0.02); wheel.rotation.y = Math.PI / 2; g.add(wheel);
    for (let n = 0; n < 4; n++) { const sp = box(0.01, 0.3, 0.02, m.black, 0.42, 0.42, 0.02); sp.rotation.x = n * Math.PI / 4; wheel.add(sp); sp.position.set(0, 0, 0); sp.rotation.set(n * Math.PI / 4, 0, 0); }
    g.add(box(0.6, 0.03, 0.3, m.wood, 0, 0.12, 0.25)); const pages = []; for (let n = 0; n < 3; n++) { const p = coverPlane(0.2, 0.28, getTex, k + n); p.rotation.x = -Math.PI / 2; g.add(p); pages.push(p); }
    ticks.push(t => { r1.rotation.x = t * 3; r2.rotation.x = -t * 3; wheel.rotation.x = t * 1.5; pages.forEach((p, n) => { const ph = ((t * 0.25 + n / 3) % 1); p.position.set(-0.18 + n * 0.18 * 0, 0.14 + ph * 0.005, -0.1 + ph * 0.45); p.position.x = (n - 1) * 0.2; p.visible = ph > 0.1; }); });
  } else if (kind === 'shelves') {
    for (const sx of [-0.45, 0.45]) for (const sz of [-0.13, 0.13]) g.add(box(0.03, 0.9, 0.03, m.steel, sx, 0.45, sz));
    for (let r = 0; r < 4; r++) { g.add(box(0.93, 0.02, 0.3, m.metal, 0, 0.05 + r * 0.25, 0)); if (r < 3) for (let n = 0; n < 3; n++) { const lb = box(0.27, 0.12, 0.26, m.white, -0.3 + n * 0.3, 0.12 + r * 0.25, 0); g.add(lb); g.add(box(0.1, 0.03, 0.005, m.black, -0.3 + n * 0.3, 0.13 + r * 0.25, 0.131)); } }
  } else if (kind === 'couch') {
    g.add(box(0.9, 0.16, 0.34, m.couch, 0, 0.12, -0.02)); g.add(box(0.9, 0.3, 0.1, m.couch, 0, 0.3, -0.17)); for (const sx of [-0.47, 0.47]) g.add(box(0.08, 0.24, 0.36, m.couch, sx, 0.18, -0.02));
    for (const sx of [-0.22, 0.22]) g.add(box(0.42, 0.06, 0.3, m.cushion, sx, 0.23, 0.0));
    g.add(box(0.5, 0.03, 0.24, m.wood, 0, 0.17, 0.36)); for (const sx of [-0.22, 0.22]) g.add(box(0.03, 0.16, 0.03, m.wood, sx, 0.08, 0.36));
    for (let n = 0; n < 4; n++) { const cv = coverPlane(0.12, 0.17, getTex, k + n); cv.rotation.set(-Math.PI / 2, 0, n * 0.4); cv.position.set(-0.1 + n * 0.02, 0.188 + n * 0.003, 0.36); g.add(cv); }
    g.add(box(0.16, 0.02, 0.16, m.cardboard, 0.15, 0.19, 0.38)); // a pizza box
  } else if (kind === 'fridge') {
    g.add(box(0.36, 0.72, 0.34, m.white, 0, 0.36, 0)); g.add(box(0.36, 0.01, 0.005, m.steel, 0, 0.5, 0.171)); g.add(box(0.02, 0.14, 0.03, m.steel, 0.14, 0.6, 0.18)); g.add(box(0.02, 0.14, 0.03, m.steel, 0.14, 0.35, 0.18));
    for (let n = 0; n < 5; n++) g.add(box(0.03, 0.03, 0.01, [m.red, m.yellow, m.blue, m.green][n % 4], -0.1 + (n % 3) * 0.08, 0.6 - Math.floor(n / 3) * 0.08 + (n % 2) * 0.03, 0.175));
    const cv = coverPlane(0.1, 0.14, getTex, k); cv.position.set(0, 0.3, 0.176); g.add(cv); g.add(box(0.22, 0.1, 0.1, m.black, 0, 0.77, 0)); g.add(cyl(0.004, 0.004, 0.16, m.metal, 0.08, 0.88, 0));
  } else if (kind === 'robot') {
    g.add(cyl(0.16, 0.2, 0.08, m.yellow, 0, 0.04, 0)); const turret = new THREE.Group(); turret.position.y = 0.08; g.add(turret); turret.add(cyl(0.08, 0.08, 0.12, m.black, 0, 0.06, 0));
    const a1 = new THREE.Group(); a1.position.y = 0.12; turret.add(a1); a1.add(box(0.07, 0.4, 0.07, m.yellow, 0, 0.2, 0)); const a2 = new THREE.Group(); a2.position.y = 0.4; a1.add(a2); a2.add(cyl(0.05, 0.05, 0.09, m.black, 0, 0, 0)); a2.add(box(0.06, 0.32, 0.06, m.yellow, 0, 0.16, 0));
    const claw = new THREE.Group(); claw.position.y = 0.33; a2.add(claw); claw.add(box(0.03, 0.08, 0.1, m.steel, -0.04, 0.04, 0), box(0.03, 0.08, 0.1, m.steel, 0.04, 0.04, 0)); const cv = coverPlane(0.12, 0.17, getTex, k); cv.position.set(0, 0.14, 0); claw.add(cv);
    g.add(box(0.03, 0.03, 0.01, glow(0x7cff4f), 0.12, 0.06, 0.14));
    ticks.push(t => { turret.rotation.y = Math.sin(t * 0.6) * 1.1; a1.rotation.x = 0.35 + Math.sin(t * 0.9) * 0.3; a2.rotation.x = 0.6 + Math.sin(t * 1.3 + 1) * 0.45; claw.rotation.y = t * 1.2; });
  } else if (kind === 'consoles') {
    g.add(box(0.95, 0.04, 0.32, m.steel, 0, 0.36, 0)); g.add(box(0.95, 0.34, 0.3, m.dark, 0, 0.17, 0));
    const scr = []; for (let n = 0; n < 3; n++) { const x0 = -0.3 + n * 0.3, h = n === 1 ? 0.26 : 0.2; g.add(box(0.26, h, 0.22, m.white, x0, 0.38 + h / 2 + 0.02, -0.03)); const t = screenTex(n === 1 ? 1 : 0), s = new THREE.Mesh(new THREE.PlaneGeometry(0.2, h * 0.72), new THREE.MeshBasicMaterial({ map: t })); s.position.set(x0, 0.38 + h / 2 + 0.02, 0.081); g.add(s); scr.push(t); }
    for (let n = 0; n < 8; n++) g.add(box(0.03, 0.015, 0.03, glow(n % 3 ? 0xffd84a : 0xff3fd2), -0.4 + n * 0.11, 0.39, 0.12));
    ticks.push(t => scr.forEach((s, n) => paintScreen(s, t + n)));
  } else if (kind === 'tank') {
    g.add(cyl(0.22, 0.24, 0.08, m.steel, 0, 0.04, 0, 12)); g.add(cyl(0.22, 0.22, 0.08, m.steel, 0, 0.84, 0, 12));
    const liquid = cyl(0.2, 0.2, 0.72, new THREE.MeshBasicMaterial({ color: 0x3cff9a, transparent: true, opacity: 0.45 }), 0, 0.44, 0, 14); g.add(liquid);
    const cv = coverPlane(0.18, 0.26, getTex, k); cv.position.y = 0.45; g.add(cv);
    const bubbles = []; for (let n = 0; n < 8; n++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.015, 5, 4), glow(0xd8fff0)); g.add(b); bubbles.push(b); }
    for (const sx of [-0.25, 0.25]) { const p = cyl(0.02, 0.02, 0.6, m.black, sx, 0.5, -0.1); g.add(p); }
    ticks.push(t => { cv.rotation.y = t * 0.8; cv.position.y = 0.45 + Math.sin(t * 1.4) * 0.05; bubbles.forEach((b, n) => { const ph = (t * 0.35 + n / 8) % 1; b.position.set(Math.cos(n * 2.4) * 0.12, 0.1 + ph * 0.7, Math.sin(n * 2.4) * 0.12); }); liquid.material.opacity = 0.4 + 0.08 * Math.sin(t * 2); });
  } else if (kind === 'coil') {
    g.add(cyl(0.12, 0.16, 0.1, m.dark, 0, 0.05, 0)); g.add(cyl(0.05, 0.07, 0.6, m.cardboard, 0, 0.4, 0)); for (let n = 0; n < 6; n++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 4, 10), m.metal); r.rotation.x = Math.PI / 2; r.position.y = 0.16 + n * 0.08; g.add(r); }
    const top = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.04, 6, 12), m.metal); top.rotation.x = Math.PI / 2; top.position.y = 0.74; g.add(top);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), glow(0xb47cff)); orb.position.y = 0.78; g.add(orb);
    const arcs = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xe0c8ff })); g.add(arcs);
    ticks.push(t => { const f = Math.floor(t * 12), pts = []; for (let a = 0; a < 3; a++) { let p = [0, 0.78, 0]; const dir = (hash(a, f) - 0.5) * TAU; for (let s = 0; s < 5; s++) { const q = [p[0] + Math.cos(dir) * 0.07 + (hash(a, f, s) - 0.5) * 0.05, p[1] + (hash(s, a, f) - 0.6) * 0.07, p[2] + Math.sin(dir) * 0.07 + (hash(f, s, a) - 0.5) * 0.05]; pts.push(...p, ...q); p = q; } } arcs.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); orb.scale.setScalar(0.85 + 0.25 * Math.abs(Math.sin(t * 9))); });
  } else if (kind === 'stack') {
    for (let n = 0; n < 5; n++) { const lb = box(0.28, 0.12, 0.36, n % 2 ? m.white : m.cardboard, (n % 2) * 0.05 - 0.02, 0.06 + n * 0.12, 0); lb.rotation.y = (hash(n, k) - 0.5) * 0.3; g.add(lb); }
  }
  return { g, tick: t => ticks.forEach(f => f(t)) };
}
// The order they go down the hall (a fixed order -- the same garage every show).
const CLUTTER = ['bench', 'grader', 'shelves', 'couch', 'press', 'consoles', 'fridge', 'robot', 'tank', 'shelves', 'coil', 'bench', 'stack'];

export function createGarage3D(canvas, { w = 360, h = 283, fpm, gl3d } = {}) {
  let r;
  try { r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false }); } catch { return null; }
  r.setPixelRatio(1); r.setSize(w, h, false); r.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(53, w / h, 0.05, 30); scene.add(cam);
  scene.background = new THREE.Color(0x14111a); scene.fog = new THREE.Fog(0x14111a, 3, 11);
  scene.add(new THREE.HemisphereLight(0xfff0d8, 0x2a2238, 0.9)); const amb = new THREE.AmbientLight(0x6a6070, 0.6); scene.add(amb);
  const pl = []; for (let n = 0; n < 5; n++) { const p = new THREE.PointLight(0xfff2d0, 1.4, 4.5, 1.2); scene.add(p); pl.push(p); }
  const fxLight = new THREE.PointLight(0xffffff, 0, 6, 1.2); scene.add(fxLight);
  // A full-screen flash in front of the lens (hits, the big sale, the knockout; black when the light comes up).
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false, fog: false })); flash.position.z = -0.3; flash.renderOrder = 99; cam.add(flash);
  const W = wallTextures(), F = floorTextures(), mats = M();
  const world = new THREE.Group(); scene.add(world);
  let built = null, raf = 0, last = 0, picKey = null, coverTex = [], bossId = '', boss = null, bossRoot = null;
  const fake = Array.from({ length: 8 }, (_, k) => fakeCover(k));
  const getTex = k => coverTex.length ? coverTex[k % coverTex.length] : fake[k % fake.length];
  const props = [], doors = [], covers = [], chests = [];
  const flying = new THREE.Group(); scene.add(flying);
  const flyers = Array.from({ length: 18 }, (_, k) => { const o = coverPlane(0.12, 0.17, getTex, k); o.visible = false; flying.add(o); return o; });
  const dropBoxes = Array.from({ length: 3 }, () => { const o = box(0.3, 0.14, 0.4, mats.white); o.visible = false; flying.add(o); return o; });
  // THE DELIVERY (2026-12-07): the Mana Pocket Express courier, in 3D -- purple uniform, yellow stripe, cap, the box in his arms.
  const courier = new THREE.Group(), legs = [], purple = lam(0x6e32be), skin = lam(0xe8b68c), navy = lam(0x28244a); courier.visible = false; scene.add(courier);
  courier.add(box(0.2, 0.24, 0.12, purple, 0, 0.42, 0), box(0.21, 0.03, 0.125, lam(0xffd63c), 0, 0.46, 0));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), skin); head.position.y = 0.62; courier.add(head); courier.add(box(0.15, 0.04, 0.15, purple, 0, 0.68, 0), box(0.12, 0.015, 0.08, purple, 0, 0.665, 0.08));
  for (const sx of [-0.05, 0.05]) { const leg = new THREE.Group(); leg.position.set(sx, 0.3, 0); leg.add(box(0.07, 0.28, 0.08, navy, 0, -0.14, 0), box(0.08, 0.04, 0.12, lam(0x18141c), 0, -0.28, 0.02)); courier.add(leg); legs.push(leg); }
  const carried = new THREE.Group(); carried.position.set(0, 0.4, 0.12); courier.add(carried); carried.add(box(0.22, 0.14, 0.16, mats.cardboard), box(0.03, 0.141, 0.161, lam(0xe6d2a0)), box(0.06, 0.05, 0.005, lam(0x6e32be), -0.06, 0.02, 0.081));
  for (const sx of [-0.12, 0.12]) courier.add(box(0.05, 0.18, 0.06, purple, sx, 0.42, 0.06));
  const parcelGrp = new THREE.Group(); scene.add(parcelGrp); let parcelKey = '';
  const popCover = coverPlane(0.18, 0.25, getTex, 0); popCover.visible = false; scene.add(popCover);
  const sparks = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 0.05, vertexColors: true, fog: false })); scene.add(sparks);

  function build(map, state) {
    world.clear(); props.length = doors.length = covers.length = chests.length = 0;
    const N = fpm.GRID, g = map.grid, zone = map.zone, L = map.layout;
    const sets = { peg: [], block: [], poster: [], stone: [] }, floors = { concrete: [], cobble: [] }, ceils = { ply: [], vault: [] };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const c = g[y][x];
      if (c === 0) { const z = zone?.[y * N + x]; (z ? floors.cobble : floors.concrete).push({ p: [[x, 0, y + 1], [x + 1, 0, y + 1], [x + 1, 0, y], [x, 0, y]] }); (z ? ceils.vault : ceils.ply).push({ p: [[x, 1, y], [x + 1, 1, y], [x + 1, 1, y + 1], [x, 1, y + 1]] }); continue; }
      for (const [dx, dy] of DIRS) {
        if (g[y + dy]?.[x + dx] !== 0) continue; const f = face(x, y, dx, dy);
        if (c === 29) { doors.push({ x, y, dx, dy, f, run: map.garage?.get(y * N + x) }); continue; }
        const deep = zone?.[(y + dy) * N + x + dx]; const kind = deep ? 'stone' : ['peg', 'block', 'poster', 'peg'][Math.floor(hash(x, y) * 4)];
        sets[kind].push(f);
        if (kind === 'poster' || (!deep && hash(y, x, 3) < 0.18)) covers.push({ x, y, dx, dy, k: covers.length });
      }
    }
    for (const [k, list] of Object.entries(sets)) if (list.length) world.add(new THREE.Mesh(quadGeo(list), lam(0xffffff, { map: W[k], side: THREE.DoubleSide })));
    for (const [k, list] of Object.entries(floors)) if (list.length) world.add(new THREE.Mesh(quadGeo(list), lam(0xffffff, { map: F[k] })));
    for (const [k, list] of Object.entries(ceils)) if (list.length) world.add(new THREE.Mesh(quadGeo(list), lam(0xffffff, { map: F[k], side: THREE.DoubleSide })));
    // Rafters across the garage part; fluorescent tubes where the crawl hangs its bulbs; torches below.
    for (const l of map.lights || []) {
      if (l.win) continue;
      if (zone?.[Math.floor(l.y) * N + Math.floor(l.x)] || l.torch) { const t = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), glow(0xffa040)); t.position.set(l.x, 0.62, l.y); world.add(t); continue; }
      const tube = box(0.5, 0.025, 0.06, glow(0xf4fbff), l.x, 0.97, l.y); world.add(tube); world.add(box(0.54, 0.02, 0.09, mats.metal, l.x, 0.99, l.y));
    }
    // The open garage doors: the street (the crawl's own street art), a frame, the door rolled up at the top.
    for (const d of doors) {
      const c = document.createElement('canvas'); c.width = 40; c.height = 40; const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(quadGeo([d.f]), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, fog: false })); world.add(m); d.c = c; d.t = t;
      const cx = d.x + 0.5 + d.dx * 0.5, cz = d.y + 0.5 + d.dy * 0.5, roll = box(d.dx ? 0.18 : 1, 0.12, d.dx ? 1 : 0.18, mats.steel, cx + d.dx * 0.09, 0.93, cz + d.dy * 0.09); world.add(roll);
    }
    // Comic covers framed on the walls (the store's own items when they've loaded).
    for (const cv of covers) { const o = coverPlane(0.26, 0.36, getTex, cv.k); o.position.set(cv.x + 0.5 + cv.dx * 0.513, 0.55, cv.y + 0.5 + cv.dy * 0.513); o.rotation.y = Math.atan2(cv.dx, cv.dy); world.add(o); const fr = box(cv.dx ? 0.01 : 0.3, 0.4, cv.dx ? 0.3 : 0.01, mats.black, cv.x + 0.5 + cv.dx * 0.504, 0.55, cv.y + 0.5 + cv.dy * 0.504); world.add(fr); }
    // The clutter, along the hall against the walls, in a fixed order.
    const hw = L.hw || 0, placed = [];
    let n = 0;
    for (let t = 0.02; t < 0.97; t += 0.012) {
      const p = fpm.poseAt(L, t);
      for (const side of [1, -1]) {
        const nx = -Math.sin(p.ang) * side, ny = Math.cos(p.ang) * side, ax = Math.round(nx), ay = Math.round(ny); if (Math.abs(ax) + Math.abs(ay) !== 1) continue;
        const cx = Math.floor(p.x) + ax * hw, cy = Math.floor(p.y) + ay * hw;
        if (g[cy]?.[cx] !== 0 || !g[cy + ay]?.[cx + ax] || g[cy + ay][cx + ax] === 29 || zone?.[cy * N + cx]) continue;
        if (L.boss && cx >= L.boss[0] - 1 && cx <= L.boss[0] + L.boss[2] && cy >= L.boss[1] - 1 && cy <= L.boss[1] + L.boss[3]) continue;
        const px = cx + 0.5 + ax * 0.27, py = cy + 0.5 + ay * 0.27;
        if (placed.some(q => Math.hypot(q[0] - px, q[1] - py) < 1.15)) continue;
        if ((state.propsList || []).some(q => Math.hypot(q.x - px, q.y - py) < 0.9)) continue;
        const kind = CLUTTER[n % CLUTTER.length], pr = buildProp(kind, mats, getTex, n * 3); n++;
        pr.g.position.set(px, 0, py); pr.g.rotation.y = Math.atan2(-ax, -ay); world.add(pr.g); props.push(pr); placed.push([px, py]);
      }
    }
    // The chests and locked long boxes the crawl knows about.
    for (const p of state.propsList || []) {
      if (p.kind !== 'chest' && p.kind !== 'lockbox') continue;
      const grp = new THREE.Group(), gold = p.kind === 'chest'; grp.add(box(0.36, 0.2, 0.24, gold ? mats.wood : mats.white, 0, 0.1, 0)); const lid = new THREE.Group(); lid.position.set(0, 0.2, -0.12); grp.add(lid); lid.add(box(0.37, 0.06, 0.25, gold ? lam(0xd4a020) : mats.white, 0, 0.03, 0.12));
      if (gold) grp.add(box(0.06, 0.07, 0.01, lam(0xffd84a), 0, 0.17, 0.125));
      grp.position.set(p.x, 0, p.y); world.add(grp); chests.push({ p, lid, grp });
    }
  }
  function setBoss(id, at) {
    if (!gl3d?.buildBoss3D || !at) { if (bossRoot) scene.remove(bossRoot); bossRoot = null; bossId = ''; return; }
    if (id === bossId && bossRoot) return; if (bossRoot) scene.remove(bossRoot);
    bossId = id; bossRoot = new THREE.Group(); const inner = new THREE.Group(); bossRoot.add(inner); boss = { inner, ...(gl3d.buildBoss3D(id, inner) || {}) };
    inner.scale.setScalar(0.48); bossRoot.position.set(at[0], 0, at[1]); scene.add(bossRoot);
  }
  const lerp = (a, b, k) => a + (b - a) * k;
  function frame(now) {
    raf = requestAnimationFrame(frame); if (now - last < 66) return; last = now; // 15 fps, like the other 3D bits
    const c = fpm && api.crawl?.camera?.(), sc = api.crawl?.scene?.(); if (!c || !sc) return;
    const tm = (Date.now() % 3.6e6) / 1000, st = sc.state;
    // The floor itself changes: build it again.
    if (built !== sc.map) { built = sc.map; build(sc.map, { propsList: sc.props }); }
    if (sc.pics !== picKey) { picKey = sc.pics; coverTex.forEach(t => t.dispose()); coverTex = (sc.pics || []).filter(Boolean).map(px => { const d = new Uint8Array(fpm.PIC_W * fpm.PIC_H * 4); for (let i = 0, j = 0; j < px.length; i += 4, j += 3) { d[i] = px[j]; d[i + 1] = px[j + 1]; d[i + 2] = px[j + 2]; d[i + 3] = 255; } const t = new THREE.DataTexture(d, fpm.PIC_W, fpm.PIC_H); t.flipY = true; t.magFilter = t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }); scene.traverse(o => { if (o.userData.cover != null && o.material) { o.material.map = getTex(o.userData.cover); o.material.needsUpdate = true; } }); }
    // The camera: the crawl's, exactly (its look, its push-in, its shakes as a tilt).
    const ex = c.x, ez = c.y, fwd = [Math.cos(c.ang), Math.sin(c.ang)];
    cam.position.set(ex, 0.5, ez); cam.fov = 2 * Math.atan(0.5 / Math.max(0.3, c.fov)) * 180 / Math.PI; cam.updateProjectionMatrix();
    cam.lookAt(ex + fwd[0], 0.5 - c.shift * 1.0, ez + fwd[1]);
    // The five lights nearest you hang where the crawl's bulbs are.
    const near = (sc.map.lights || []).filter(l => !l.win).map(l => [l, (l.x - ex) ** 2 + (l.y - ez) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, 5);
    pl.forEach((p, k) => { const l = near[k]?.[0]; if (!l) { p.intensity = 0; return; } const deep = l.torch; p.position.set(l.x, deep ? 0.62 : 0.92, l.y); p.color.setHex(deep ? 0xffa050 : 0xf4f6ff); p.intensity = (deep ? 1.1 + 0.2 * Math.sin(tm * 9 + k) : 1.4) * (st.phase === 'boss' ? 0.8 : 1); });
    amb.color.setHex(st.phase === 'boss' ? 0x8a4050 : 0x6a6070);
    props.forEach(p => p.tick(tm));
    // The courier and the boxes he's left (the crawl walks him; we draw him).
    const cu = sc.courier; courier.visible = !!cu;
    if (cu) { courier.position.set(cu.x, cu.step ? 0.012 : 0, cu.y); courier.rotation.y = Math.atan2(Math.cos(cu.face), Math.sin(cu.face)) + (cu.back ? 0 : Math.PI); legs[0].rotation.x = cu.step ? 0.4 : -0.4; legs[1].rotation.x = -legs[0].rotation.x; carried.visible = cu.carry; }
    const pk = (sc.parcels || []).map(p => p.x.toFixed(2) + p.y.toFixed(2) + p.stack).join('|');
    if (pk !== parcelKey) { parcelKey = pk; parcelGrp.clear(); for (const p of sc.parcels || []) { const g = new THREE.Group(); g.add(box(0.22, 0.14, 0.16, mats.cardboard), box(0.03, 0.141, 0.161, lam(0xe6d2a0)), box(0.06, 0.05, 0.005, lam(0x6e32be), -0.06, 0.02, 0.081)); g.position.set(p.x, 0.07 + p.stack * 0.14, p.y); g.rotation.y = (p.x * 7 + p.y * 3) % 1; parcelGrp.add(g); } }
    { const last = (sc.parcels || []).at(-1), age = last ? (performance.now() - last.at) / 4500 : 9; popCover.visible = !!last && age >= 0 && age < 1 && last.idx >= 0; if (popCover.visible) { popCover.material.map = getTex(last.idx); popCover.position.set(last.x, 0.4 + last.stack * 0.14 + Math.min(1, age * 5) * 0.1, last.y); popCover.rotation.y = Math.atan2(ex - last.x, ez - last.y); } }
    // The street through each door (10 frames a second is plenty).
    if (doors.length && Math.floor(now / 100) !== frame.st) { frame.st = Math.floor(now / 100); const day = st.day || 'day';
      for (const d of doors) { const x = d.c.getContext('2d'), im = x.createImageData(40, 40), sideX = !!d.dx, nx = -d.dx, ny = -d.dy, flip = sideX ? nx < 0 : ny > 0, base = sideX ? d.y : d.x, uc = d.run?.uc || 0;
        for (let px = 0; px < 40; px++) { const U = base + (px + 0.5) / 40, u = (flip ? -U : U) - uc; for (let py = 0; py < 40; py++) { const col = fpm.streetPixel(u, (py + 0.5) / 40, c.streetT ?? tm, day), i = (py * 40 + px) * 4; im.data[i] = col[0]; im.data[i + 1] = col[1]; im.data[i + 2] = col[2]; im.data[i + 3] = 255; } }
        x.putImageData(im, 0, 0); d.t.flipY = true; d.t.needsUpdate = true; } }
    // Chests: closed, or open with a glow.
    chests.forEach(ch => { const open = ch.p.kind === 'chest' ? st.chests?.[ch.p.idx] : st.boxes?.[ch.p.idx]; ch.lid.rotation.x = lerp(ch.lid.rotation.x, open ? -1.9 : 0, 0.2); });
    // The boss, in the arena, facing you; its leap, its lunge, the knockout.
    if (c.boss && c.bossAt) setBoss(api.bossWant || '', c.bossAt); else if (!(c.koT >= 0 && c.koT < 1)) setBoss('', null);
    if (bossRoot) { const [bx, bz] = c.bossAt, lu = c.lunge || 0; bossRoot.position.set(bx + (ex - bx) * lu * 0.7, 0.78 + (c.hop || 0) + Math.sin(tm * 3.2) * 0.03, bz + (ez - bz) * lu * 0.7); bossRoot.rotation.y = Math.atan2(ex - bossRoot.position.x, ez - bossRoot.position.z); boss.tick?.(tm);
      const ko = c.koT >= 0 && c.koT < 1 ? c.koT : 0; bossRoot.scale.setScalar(ko ? Math.max(0.01, 1 - ko * 1.2) : 1); bossRoot.rotation.y += ko * 12; }
    // Effects: the attack's colour, sparks and price tags at you, the big sale's boxes and flying comics.
    const COL = { fire: 0xff8a30, flood: 0x3aa0ff, barrage: 0xfff0a0, chomp: 0xffffff, snatch: 0x202030, curse: 0x9cff7a, trash: 0xc0a080, comics: 0xffe060, smash: 0x7cff4f, saber: 0x7cff8a };
    const on = c.atk && c.atkA >= 0 && c.atkA < 1, env = on ? Math.min(1, c.atkA / 0.15, (1 - c.atkA) / 0.2) : 0;
    fxLight.intensity = on && c.bossAt ? 3 * env : 0; if (on && c.bossAt) { fxLight.color.setHex(COL[c.atk] || 0xffffff); fxLight.position.set(c.bossAt[0], 0.7, c.bossAt[1]); }
    const pts = [], cols = [];
    if (on && c.bossAt && c.atk !== 'snatch' && c.atk !== 'chomp') { const col = new THREE.Color(COL[c.atk] || 0xffffff); for (let k = 0; k < 40; k++) { const ph = (c.atkA * 1.6 + k / 40) % 1, wob = Math.sin(k * 2.4) * 0.8 * ph; pts.push(c.bossAt[0] + (ex - c.bossAt[0]) * ph * 0.95 - fwd[1] * wob, c.atk === 'smash' ? 0.05 + Math.sin(ph * Math.PI) * 0.3 : 0.6 - ph * 0.15 + Math.cos(k) * 0.08 * ph, c.bossAt[1] + (ez - c.bossAt[1]) * ph * 0.95 + fwd[0] * wob); cols.push(col.r, col.g, col.b); } }
    sparks.material.size = 0.05 * (c.boost || 1);
    sparks.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); sparks.geometry.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const bt = c.bigT; dropBoxes.forEach((o, k) => { o.visible = bt >= 0 && bt < 0.32; if (!o.visible) return; const s = k - 1, d0 = 1.9 + Math.abs(s) * 0.2, drop = Math.max(0, 1 - bt / 0.08); o.position.set(ex + fwd[0] * d0 - fwd[1] * s * 0.55, 0.07 + drop * 0.8, ez + fwd[1] * d0 + fwd[0] * s * 0.55); o.rotation.y = c.ang + (bt > 0.12 ? Math.sin(tm * 60) * 0.08 : 0); });
    flyers.forEach((o, n) => { const b = (bt - 0.3) / 0.7; o.visible = bt >= 0.3 && bt < 1; if (!o.visible) return; const s = n % 3 - 1, ox = ex + fwd[0] * (1.9 + Math.abs(s) * 0.2) - fwd[1] * s * 0.55, oz = ez + fwd[1] * (1.9 + Math.abs(s) * 0.2) + fwd[0] * s * 0.55, a = n * 2.399, sp = 0.5 + (n % 5) * 0.12, ph = Math.min(1, b * 1.3), tw = n % 3 ? 0.95 : 0.5;
      o.position.set(ox + (ex - ox) * ph * tw + Math.cos(a) * sp * ph, 0.2 + Math.sin(ph * Math.PI) * (0.3 + (n % 3) * 0.1) + ph * 0.2, oz + (ez - oz) * ph * tw + Math.sin(a) * sp * ph); o.rotation.set(tm * (5 + n % 3), tm * 3 + n, 0); });
    // The flash: white on a hit, warm on the big sale's burst, white on the knockout; black as you arrive on a floor.
    const hit = c.hitT >= 0 && c.hitT < 1 ? 0.38 * (1 - c.hitT) : 0, big = bt >= 0.3 && bt < 0.34 ? 0.5 * (1 - (bt - 0.3) / 0.04) : 0, ko = c.koT >= 0 && c.koT < 0.1 ? 0.55 * (1 - c.koT / 0.1) : 0, arr = c.arriveT >= 0 && c.arriveT < 1 ? 1 - c.arriveT * c.arriveT : 0;
    flash.material.color.setHex(arr > Math.max(hit, big, ko) ? 0x000000 : big > hit ? 0xfff4c8 : 0xffffff); flash.material.opacity = Math.max(hit, big, ko, arr);
    { const sp = c.saleT >= 0 && c.saleT < 1 ? 0.16 * (1 - c.saleT) : 0; if (sp > flash.material.opacity) { flash.material.color.setHex(0xffd65a); flash.material.opacity = sp; } }
    r.render(scene, cam);
  }
  const api = {
    crawl: null,
    // The crawl to follow (its camera and its floor).
    follow(fp) { api.crawl = fp; },
    // Which boss is up (the crawl's state doesn't carry it): the page tells us.
    bossWant: '', setBoss(id) { api.bossWant = id || ''; },
    start() { if (!raf) raf = requestAnimationFrame(frame); },
    stop() { cancelAnimationFrame(raf); raf = 0; },
    resize(W2, H2) { r.setSize(W2, H2, false); cam.aspect = W2 / H2; cam.updateProjectionMatrix(); },
    dispose() { api.stop(); r.dispose(); r.forceContextLoss?.(); },
  };
  return api;
}
