// THE GARAGE IN 3D (store, 2026-12-07: "5 is going to be the garage shed. Think of it as like the Rick and Morty
// garage game that they have for VR, but, you know, with our sheds, and it's comic related").
// Inspiration only: a cluttered mad-inventor garage that is all ours -- comic-grading machine with glowing tubes, a
// printing press rolling out pages, long-box shelves, a saggy couch, a fridge, a robot arm, CRT consoles, a slab tank,
// a mana coil -- and the street through the open doors (the crawl's own street art). No one else's characters or look.
//
// The crawl (shed-crawl-fp.mjs) still runs headless and hands over the floor's progress, the boss and every effect
// (setHeadless + camera()); this draws one garage room in real 3D at full size, smooth and shaded (2026-12-09: realistic, no chunky pixels).
import * as THREE from '../assets/vendor/three-0.160.0.module.min.js';

const TAU = Math.PI * 2;
const hash = (a, b, c = 0) => (((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) >>> 0) % 1000 / 1000;
// REALISTIC (store, 2026-12-09: "the garage doesnt look fully 3d and realistic"): physically based materials, soft
// shadows, smooth textures, full resolution -- no more chunky pixels on this floor.
const lam = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...o });
const glow = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });

// ── Textures, drawn here (no files) ──
// Drawn small, then blown up smooth with a fine grain on top, so surfaces read as real material up close.
const TEX_UP = 4;
function canvasTex(w, h, draw, repeat = false) {
  const s = document.createElement('canvas'); s.width = w; s.height = h; draw(s.getContext('2d'), w, h);
  const c = document.createElement('canvas'); c.width = w * TEX_UP; c.height = h * TEX_UP; const x = c.getContext('2d');
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, c.width, c.height);
  const im = x.getImageData(0, 0, c.width, c.height), d = im.data; for (let i = 0, n = 0; i < d.length; i += 4, n++) { const g = (hash(n % c.width, (n / c.width) | 0, 5) - 0.5) * 14; d[i] = Math.max(0, Math.min(255, d[i] + g)); d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + g)); d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + g)); }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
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

// ── The props: a mad comic inventor's garage ──
function box(w, h, d, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; }
function cyl(rt, rb, h, m, x = 0, y = 0, z = 0, seg = 10) { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y, z); return o; }
const M = () => ({
  wood: lam(0x8a5a32), dark: lam(0x2a2730), metal: lam(0x8c939c, { metalness: 0.6, roughness: 0.38 }), steel: lam(0x5c636c, { metalness: 0.55, roughness: 0.45 }), red: lam(0xc0392b), yellow: lam(0xf1c40f), white: lam(0xe8e6df),
  green: lam(0x2e8b57), couch: lam(0x7a4a8c), cushion: lam(0x9a63ad), black: lam(0x18161c), cardboard: lam(0xc49a5c), blue: lam(0x2f6db5),
});
function coverPlane(w, h, getTex, k) { const m = new THREE.MeshBasicMaterial({ map: getTex(k), side: THREE.DoubleSide }); const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.userData.cover = k; return o; }
function screenTex(kind) {
  const c = document.createElement('canvas'); c.width = 32; c.height = 24; const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.LinearFilter;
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
  } else if (kind === 'toolchest') {
    // A red rolling tool chest, a boombox on top.
    g.add(box(0.5, 0.5, 0.3, m.red, 0, 0.29, 0)); for (const sx of [-0.2, 0.2]) for (const sz of [-0.1, 0.1]) g.add(cyl(0.03, 0.03, 0.03, m.black, sx, 0.03, sz));
    for (let n = 0; n < 6; n++) { g.add(box(0.46, 0.005, 0.005, m.black, 0, 0.1 + n * 0.075, 0.152)); g.add(box(0.14, 0.015, 0.02, m.metal, 0, 0.135 + n * 0.075, 0.16)); }
    g.add(box(0.3, 0.14, 0.1, m.black, -0.05, 0.61, 0)); for (const sx of [-0.14, 0.04]) { const sp = cyl(0.045, 0.045, 0.01, m.steel, sx, 0.61, 0.051); sp.rotation.x = Math.PI / 2; g.add(sp); }
    const eq = []; for (let n = 0; n < 4; n++) { const b = box(0.012, 0.04, 0.005, glow(0x7cff4f), -0.075 + n * 0.017, 0.61, 0.052); g.add(b); eq.push(b); }
    g.add(box(0.12, 0.02, 0.18, m.steel, 0.17, 0.55, 0)); // a socket tray
    ticks.push(t => eq.forEach((b, n) => { b.scale.y = 0.4 + Math.abs(Math.sin(t * 5 + n * 1.3)) * 0.9; }));
  } else if (kind === 'boxes') {
    // Shipping boxes, taped, a label on each, one open with comics sticking up.
    const lbl = glow(0xf4f1e8);
    [[0, 0.11, 0, 0.42, 0.22, 0.3], [0.03, 0.31, 0.01, 0.34, 0.18, 0.26], [-0.02, 0.47, -0.01, 0.26, 0.14, 0.22]].forEach(([x, y, z, bw, bh, bd], n) => {
      const b = box(bw, bh, bd, m.cardboard, x, y, z); b.rotation.y = (hash(n, k) - 0.5) * 0.25; g.add(b); b.add(box(bw + 0.004, 0.025, 0.04, lam(0xd8c08a), 0, bh / 2, 0)); b.add(box(0.1, 0.06, 0.004, lbl, -bw / 4, 0, bd / 2 + 0.003));
    });
    const open = box(0.3, 0.16, 0.24, m.cardboard, 0.42, 0.08, 0.05); g.add(open); for (let n = 0; n < 4; n++) { const cv = coverPlane(0.12, 0.17, getTex, k + n); cv.position.set(0.34 + n * 0.05, 0.2, 0.05); cv.rotation.y = (n - 1.5) * 0.15; g.add(cv); }
  } else if (kind === 'arcade') {
    // An arcade cabinet in the corner, its screen running on the clock.
    g.add(box(0.36, 0.82, 0.34, m.dark, 0, 0.41, 0)); g.add(box(0.37, 0.12, 0.36, glow(0xff3fd2), 0, 0.84, 0));
    const scr = screenTex(1), s = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.2), new THREE.MeshBasicMaterial({ map: scr })); s.position.set(0, 0.62, 0.172); g.add(s);
    g.add(box(0.36, 0.04, 0.14, m.black, 0, 0.44, 0.22)); g.add(cyl(0.008, 0.008, 0.06, m.black, -0.08, 0.48, 0.22));
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 4), m.red); ball.position.set(-0.08, 0.51, 0.22); g.add(ball);
    for (let n = 0; n < 3; n++) g.add(cyl(0.015, 0.015, 0.01, glow([0xffd84a, 0x39f0ff, 0x7cff4f][n]), 0.03 + n * 0.05, 0.465, 0.22));
    g.add(box(0.06, 0.03, 0.005, glow(0xffd84a), 0, 0.25, 0.172)); // the coin slot
    ticks.push(t => paintScreen(scr, t * 1.3 + 2));
  } else if (kind === 'ladder') {
    const lad = new THREE.Group(); lad.rotation.x = -0.22; g.add(lad);
    for (const sx of [-0.12, 0.12]) lad.add(box(0.03, 0.92, 0.03, m.yellow, sx, 0.46, 0)); for (let n = 0; n < 6; n++) lad.add(box(0.24, 0.02, 0.02, m.metal, 0, 0.1 + n * 0.15, 0));
    g.add(cyl(0.08, 0.08, 0.1, m.white, 0.24, 0.05, 0.12)); g.add(box(0.06, 0.03, 0.2, m.wood, 0.24, 0.115, 0.12)); // a paint can, a stir stick
  } else if (kind === 'paint') {
    [[0, 0, 0x2f6db5], [0.14, 0.03, 0xc0392b], [0.07, 0.13, 0xf1c40f], [0.22, 0.14, 0x2e8b57]].forEach(([x, z, c], n) => { g.add(cyl(0.055, 0.055, 0.11, lam(0xc8ccd0), x, 0.055, z)); g.add(cyl(0.056, 0.056, 0.05, lam(c), x, 0.06, z)); if (n === 1) g.add(cyl(0.05, 0.05, 0.11, lam(0xc8ccd0), x, 0.165, z)); });
    const roller = cyl(0.025, 0.025, 0.14, lam(0xe8e6df), 0.05, 0.025, 0.28); roller.rotation.z = Math.PI / 2; g.add(roller);
  } else if (kind === 'bin') {
    g.add(cyl(0.13, 0.11, 0.34, m.steel, 0, 0.17, 0, 12)); g.add(cyl(0.14, 0.14, 0.02, m.metal, 0, 0.34, 0, 12));
    const lid = cyl(0.14, 0.14, 0.02, m.metal, 0.12, 0.36, 0.0, 12); lid.rotation.z = 0.7; g.add(lid);
    for (let n = 0; n < 3; n++) { const cv = coverPlane(0.12, 0.17, getTex, k + n); cv.position.set(-0.05 + n * 0.05, 0.4, 0); cv.rotation.set(0, n * 0.5, (n - 1) * 0.3); g.add(cv); }
  } else if (kind === 'tires') {
    for (let n = 0; n < 3; n++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.055, 6, 12), m.black); t.rotation.x = Math.PI / 2; t.position.y = 0.055 + n * 0.11; t.position.x = (n % 2) * 0.02; g.add(t); g.add(cyl(0.08, 0.08, 0.05, m.metal, (n % 2) * 0.02, 0.055 + n * 0.11, 0)); }
  } else if (kind === 'bike') {
    // A bike up on the wall hooks.
    const b = new THREE.Group(); b.position.y = 0.62; g.add(b);
    for (const sx of [-0.2, 0.2]) { const wh = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 5, 14), m.black); wh.position.set(sx, 0, 0); b.add(wh); const hub = cyl(0.015, 0.015, 0.03, m.metal, sx, 0, 0); hub.rotation.x = Math.PI / 2; b.add(hub); }
    const bar = (x0, y0, x1, y1, mat = m.blue) => { const l = Math.hypot(x1 - x0, y1 - y0), o = box(l, 0.018, 0.018, mat, (x0 + x1) / 2, (y0 + y1) / 2, 0); o.rotation.z = Math.atan2(y1 - y0, x1 - x0); b.add(o); };
    bar(-0.2, 0, -0.02, 0); bar(-0.02, 0, 0.12, 0.14); bar(-0.2, 0, -0.06, 0.14); bar(-0.06, 0.14, 0.12, 0.14); bar(0.12, 0.14, 0.2, 0); bar(0.12, 0.14, 0.1, 0.22, m.black); bar(0.04, 0.22, 0.16, 0.22, m.black);
    b.add(box(0.08, 0.02, 0.04, m.black, -0.07, 0.17, 0)); for (const sx of [-0.18, 0.18]) g.add(box(0.015, 0.05, 0.12, m.steel, sx, 0.76, -0.05));
  } else if (kind === 'handtruck') {
    // A hand truck loaded with long boxes, parked mid-floor.
    for (const sx of [-0.12, 0.12]) g.add(box(0.025, 0.7, 0.025, m.red, sx, 0.38, -0.12)); g.add(box(0.3, 0.02, 0.16, m.steel, 0, 0.02, -0.02));
    for (const sx of [-0.15, 0.15]) { const wh = cyl(0.07, 0.07, 0.04, m.black, sx, 0.07, -0.16); wh.rotation.z = Math.PI / 2; g.add(wh); }
    for (let n = 0; n < 3; n++) { const lb = box(0.26, 0.13, 0.36, m.white, 0, 0.1 + n * 0.135, 0.05); g.add(lb); g.add(box(0.12, 0.035, 0.005, m.black, 0, 0.12 + n * 0.135, 0.232)); }
  } else if (kind === 'rug') {
    // A worn rug with a spread of comics on it and a skateboard.
    g.add(box(1.1, 0.006, 0.7, lam(0x7a2a3a), 0, 0.003, 0)); g.add(box(0.98, 0.008, 0.58, lam(0xb8863a), 0, 0.004, 0)); g.add(box(0.86, 0.01, 0.46, lam(0x6a1f2e), 0, 0.005, 0));
    for (let n = 0; n < 7; n++) { const cv = coverPlane(0.17, 0.25, getTex, k + n); cv.rotation.set(-Math.PI / 2, 0, (hash(n, k) - 0.5) * 0.9); cv.position.set(-0.36 + n * 0.12, 0.012 + n * 0.001, (hash(k, n) - 0.5) * 0.3); g.add(cv); }
    g.add(box(0.5, 0.015, 0.13, lam(0x2f6db5), 0.62, 0.05, 0.3)); for (const sx of [0.46, 0.78]) for (const sz of [0.25, 0.35]) g.add(cyl(0.02, 0.02, 0.02, m.yellow, sx, 0.02, sz));
  } else if (kind === 'stack') {
    for (let n = 0; n < 5; n++) { const lb = box(0.28, 0.12, 0.36, n % 2 ? m.white : m.cardboard, (n % 2) * 0.05 - 0.02, 0.06 + n * 0.12, 0); lb.rotation.y = (hash(n, k) - 0.5) * 0.3; g.add(lb); }
  }
  return { g, tick: t => ticks.forEach(f => f(t)) };
}
// ── THE GARAGE, ONE ROOM (store, 2026-12-07: "We only move from place to place in the garage? always able to see out
// the back door of the garage behind us? I need birds.. dogs. Cats. Randomness.. paper boy delivering papers throwing
// them in at our heads"): one cluttered garage, the big door open on the street, the camera moving from spot to spot as
// the floor fills -- the door always in the picture. Outside, on the studio's clock (the same on every screen; each
// lap a different mix, picked from the lap number, never by chance): birds on the power line, dogs out for a walk, the
// cat on the fence that wanders in, and the paperboy, who throws the paper at your head.
const RW = 8, RD = 7, DOOR = [1.2, 6.8], DOOR_H = 0.94;
// Zoomed in a little, so the floor and ceiling take less of the picture and the street through the door more.
const ZOOM = 0.68;
// Where the camera stands, [x, z, look x, look z], in order as the floor fills: all of them see the door.
// Every spot looks out the big door (store, 2026-12-09: "Less floor and less ceiling in garage. I want to see outside").
const STATIONS = [[4, 2.6, 4, 9], [2.4, 3.1, 3.2, 9], [5.6, 3.1, 4.8, 9], [3.2, 3.6, 4.2, 9], [4.8, 4.0, 3.8, 9], [4.0, 4.3, 4.0, 10]];
const BOSS_CAM = [4, 0.5, 4, 6.5], BOSS_AT = [4, 5.7], CHEST_AT = [[1.3, 3.2], [6.7, 4.3], [2.6, 6.0]];
const ROOM_PROPS = [['bench', 0.3, 1.2, 1], ['grader', 0.3, 2.5, 1], ['press', 0.3, 3.9, 1], ['shelves', 0.3, 5.3, 1], ['consoles', 7.7, 1.2, -1], ['couch', 7.7, 2.6, -1], ['fridge', 7.7, 3.9, -1], ['tank', 7.7, 5.2, -1], ['robot', 2.0, 0.35, 0], ['shelves', 4.0, 0.3, 0], ['coil', 6.2, 0.35, 0], ['stack', 0.8, 6.5, 1],
  // Store, 2026-12-08: "Need more shit in the garage" -- the corners, the gaps between, the door side and up the walls.
  ['toolchest', 7.3, 0.3, 0], ['boxes', 2.9, 0.3, 0], ['ladder', 5.1, 0.2, 0], ['tires', 0.4, 0.4, 0], ['bike', 0.05, 2.0, 1], ['arcade', 7.65, 6.25, -1],
  ['paint', 0.25, 4.5, 1], ['bin', 7.72, 1.9, -1], ['boxes', 1.05, 5.75, 1], ['paint', 7.6, 4.55, -1], ['bin', 6.95, 6.6, 0], ['tires', 0.4, 3.2, 0], ['handtruck', 5.7, 5.6, 0], ['rug', 3.6, 5.4, 0], ['stack', 1.6, 4.9, 0]];
const HEADLINES = ['FOC CLOSES TONIGHT!', 'RACCOONS SEIZE LOCAL SHED', 'MAN BUYS 40 VARIANTS, REGRETS NOTHING', 'LONG BOX FOUND INSIDE WALL', 'GRAIL SPOTTED ON STREAM', 'BOSS DEFEATED -- AGAIN'];
const LAP = 150;
// The time of day out the door (store, 2026-12-07): the show computer's own clock -- morning, day, sunset, night (the
// streetlights and the porch light come on).
export const clockDay = (d = new Date()) => { const h = d.getHours() + d.getMinutes() / 60; return h >= 5.5 && h < 10 ? 'morning' : h >= 10 && h < 16.5 ? 'day' : h >= 16.5 && h < 18.5 ? 'sunset' : 'night'; };
function frontPage(k, headline = '') {
  return canvasTex(96, 72, (x, w, h) => {
    x.fillStyle = '#f1ede0'; x.fillRect(0, 0, w, h); x.fillStyle = '#111'; x.font = 'bold 9px Georgia, serif'; x.textAlign = 'center'; x.fillText('THE MANA POCKET POST', w / 2, 10); x.fillRect(4, 13, w - 8, 1);
    let fs = 10; x.font = 'bold 10px Impact, Arial Black, sans-serif'; const words = (headline || HEADLINES[k % HEADLINES.length]).split(' '); while (fs > 5 && words.some(wd => x.measureText(wd).width > w - 10)) { fs--; x.font = 'bold ' + fs + 'px Impact, Arial Black, sans-serif'; } let line = '', y = 25; for (const wd of words) { if (x.measureText(line + wd).width > w - 10) { x.fillText(line.trim(), w / 2, y); line = ''; y += 11; } line += wd + ' '; } x.fillText(line.trim(), w / 2, y);
    x.fillStyle = '#9a968c'; x.fillRect(6, y + 5, 36, 26); x.fillStyle = ['#e33', '#36c', '#fc3'][k % 3]; x.fillRect(14, y + 9, 18, 18); x.fillStyle = '#bbb'; for (let r = 0; r < 6; r++) x.fillRect(48, y + 6 + r * 4, 42, 1.5);
  });
}
// The street's people and animals, ours, in blocks.
function person({ shirt, pants, skin = 0xe8b68c, hat = null }) {
  const g = new THREE.Group(), legs = [];
  g.add(box(0.18, 0.22, 0.11, lam(shirt), 0, 0.42, 0)); const hd = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), lam(skin)); hd.position.y = 0.6; g.add(hd);
  if (hat != null) g.add(box(0.14, 0.035, 0.14, lam(hat), 0, 0.655, 0), box(0.1, 0.012, 0.07, lam(hat), 0, 0.64, 0.075));
  for (const sx of [-0.045, 0.045]) { const l = new THREE.Group(); l.position.set(sx, 0.31, 0); l.add(box(0.065, 0.27, 0.075, lam(pants), 0, -0.135, 0), box(0.075, 0.035, 0.11, lam(0x18141c), 0, -0.27, 0.02)); g.add(l); legs.push(l); }
  for (const sx of [-0.11, 0.11]) g.add(box(0.045, 0.17, 0.055, lam(shirt), sx, 0.42, 0));
  return { g, legs };
}
function dog(color) {
  const g = new THREE.Group(), m = lam(color), legs = []; g.add(box(0.3, 0.12, 0.11, m, 0, 0.2, 0));
  const head = new THREE.Group(); head.position.set(0.17, 0.27, 0); g.add(head); head.add(box(0.11, 0.1, 0.09, m), box(0.07, 0.05, 0.06, m, 0.07, -0.02, 0), box(0.025, 0.02, 0.03, lam(0x111111), 0.1, -0.005, 0)); for (const sz of [-0.035, 0.035]) head.add(box(0.03, 0.05, 0.02, lam(0x3a2412), -0.02, 0.06, sz));
  for (const [sx, sz] of [[-0.11, -0.04], [-0.11, 0.04], [0.11, -0.04], [0.11, 0.04]]) { const l = new THREE.Group(); l.position.set(sx, 0.15, sz); l.add(box(0.04, 0.15, 0.04, m, 0, -0.075, 0)); g.add(l); legs.push(l); }
  const tail = new THREE.Group(); tail.position.set(-0.15, 0.24, 0); tail.add(box(0.1, 0.03, 0.03, m, -0.05, 0.02, 0)); g.add(tail);
  return { g, legs, tail, head };
}
function cat(color) {
  const g = new THREE.Group(), m = lam(color), legs = []; g.add(box(0.2, 0.08, 0.07, m, 0, 0.13, 0));
  const head = new THREE.Group(); head.position.set(0.12, 0.19, 0); g.add(head); head.add(box(0.08, 0.07, 0.07, m)); for (const sz of [-0.022, 0.022]) { const e = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.04, 4), m); e.position.set(0, 0.05, sz); head.add(e); } for (const sz of [-0.017, 0.017]) head.add(box(0.005, 0.012, 0.012, glow(0x9cff4f), 0.041, 0.01, sz));
  for (const [sx, sz] of [[-0.07, -0.025], [-0.07, 0.025], [0.07, -0.025], [0.07, 0.025]]) { const l = new THREE.Group(); l.position.set(sx, 0.1, sz); l.add(box(0.025, 0.1, 0.025, m, 0, -0.05, 0)); g.add(l); legs.push(l); }
  const tail = new THREE.Group(); tail.position.set(-0.1, 0.15, 0); tail.add(box(0.02, 0.14, 0.02, m, -0.01, 0.07, 0)); g.add(tail);
  return { g, legs, tail, head };
}
function bird(color) {
  const g = new THREE.Group(), m = lam(color); const b = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), m); b.scale.set(1.5, 1, 1); g.add(b); g.add(box(0.02, 0.008, 0.012, lam(0xffb020), 0.05, 0, 0));
  const wings = []; for (const s of [-1, 1]) { const wg = new THREE.Group(); wg.position.z = s * 0.02; const wmesh = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.06), new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide })); wmesh.rotation.x = Math.PI / 2; wmesh.position.z = s * 0.03; wg.add(wmesh); g.add(wg); wings.push({ wg, s }); }
  return { g, wings };
}
const walk = (parts, t, speed = 9, amp = 0.5) => parts.legs.forEach((l, k) => { l.rotation.z = Math.sin(t * speed + (k % 2 ? Math.PI : 0) + (k > 1 ? Math.PI : 0)) * amp; });
const along = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
const ease = f => f < 0 ? 0 : f > 1 ? 1 : f * f * (3 - 2 * f);
// Facing a heading (x, z) in the world (the models face +x).
const head2 = (o, dx, dz) => { if (Math.abs(dx) + Math.abs(dz) > 1e-6) o.rotation.y = Math.atan2(-dz, dx); };

export function createGarage3D(canvas, { w = 360, h = 283, fpm, gl3d } = {}) {
  let r;
  // Drawn at full output size (the crawl canvas is small; this one is 3x it, up to 1080 wide), antialiased, tone-mapped.
  const K = w0 => Math.max(1, Math.min(3, 1080 / Math.max(1, w0)));
  try { r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' }); } catch { return null; }
  r.setPixelRatio(1); r.setSize(Math.round(w * K(w)), Math.round(h * K(w)), false); r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.25; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(53, w / h, 0.05, 40); scene.add(cam);
  scene.background = new THREE.Color(0x8fc4e8); scene.fog = new THREE.Fog(0x8fc4e8, 14, 30);
  const hemi = new THREE.HemisphereLight(0xfff0d8, 0x2a2238, 0.85); scene.add(hemi); const amb = new THREE.AmbientLight(0x6a6070, 0.22); scene.add(amb);
  const sun = new THREE.DirectionalLight(0xfff2d8, 0.9); sun.position.set(2, 6, 20); sun.target.position.set(4, 0, 5); scene.add(sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
  // The shop light over the middle of the room throws the clutter's shadows on the floor.
  const shop = new THREE.SpotLight(0xfff4e4, 5, 9, 1.25, 0.6, 1.3); shop.position.set(4, 0.98, 3.6); shop.target.position.set(4, 0, 3.8); scene.add(shop, shop.target);
  shop.castShadow = true; shop.shadow.mapSize.set(1024, 1024); shop.shadow.bias = -0.0006; shop.shadow.normalBias = 0.015; shop.shadow.camera.near = 0.1; shop.shadow.radius = 4;
  const doorLight = new THREE.PointLight(0xfff4e0, 1.6, 9, 1.1); doorLight.position.set(4, 0.75, 9.4); scene.add(doorLight);
  for (const [x, z] of [[2, 2], [6, 2], [2, 5], [6, 5]]) { const p = new THREE.PointLight(0xf4f6ff, 0.45, 5, 1.2); p.position.set(x, 0.9, z); scene.add(p); }
  const fxLight = new THREE.PointLight(0xffffff, 0, 6, 1.2); scene.add(fxLight);
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false, fog: false })); flash.position.z = -0.3; flash.renderOrder = 99; cam.add(flash);
  const W = wallTextures(), F = floorTextures(), mats = M();
  const rep = (t, rx, ry) => { const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(rx, ry); c.needsUpdate = true; return c; };
  const plane = (wd, ht, mat, x, y, z, ry = 0, rx = 0) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(wd, ht), mat); o.position.set(x, y, z); o.rotation.set(rx, ry, 0, 'YXZ'); scene.add(o); return o; };
  let raf = 0, last = 0, picKey = null, coverTex = [], bossId = '', boss = null, bossRoot = null, bossSeen = -1e9, bossK = 0, mapKey = null, saleAtMs = -1e9;
  const fake = Array.from({ length: 8 }, (_, k) => fakeCover(k));
  const getTex = k => coverTex.length ? coverTex[k % coverTex.length] : fake[k % fake.length];
  const props = [], chests = [];
  // The room: floor, ceiling, walls, the big door in the far wall.
  plane(RW, RD, lam(0xffffff, { map: rep(F.concrete, RW, RD) }), RW / 2, 0, RD / 2, 0, -Math.PI / 2);
  plane(RW, RD, lam(0xffffff, { map: rep(F.ply, RW / 2, RD / 2), emissive: 0x3a3028, side: THREE.DoubleSide }), RW / 2, 1, RD / 2, 0, Math.PI / 2);
  plane(RD, 1, lam(0xffffff, { map: rep(W.peg, RD, 1), side: THREE.DoubleSide }), 0, 0.5, RD / 2, Math.PI / 2);
  plane(RD, 1, lam(0xffffff, { map: rep(W.block, RD, 1), side: THREE.DoubleSide }), RW, 0.5, RD / 2, -Math.PI / 2);
  plane(RW, 1, lam(0xffffff, { map: rep(W.poster, RW, 1), side: THREE.DoubleSide }), RW / 2, 0.5, 0);
  const front = lam(0xffffff, { map: rep(W.block, 1.5, 1), side: THREE.DoubleSide });
  plane(DOOR[0], 1, front, DOOR[0] / 2, 0.5, RD); plane(RW - DOOR[1], 1, front, (RW + DOOR[1]) / 2, 0.5, RD);
  plane(DOOR[1] - DOOR[0], 1 - DOOR_H, lam(0xffffff, { map: rep(W.block, 5, 0.12), side: THREE.DoubleSide }), (DOOR[0] + DOOR[1]) / 2, (1 + DOOR_H) / 2, RD);
  scene.add(box(DOOR[1] - DOOR[0] + 0.1, 0.05, 0.5, mats.steel, (DOOR[0] + DOOR[1]) / 2, 0.975, RD - 0.3)); // the door, rolled up
  for (const x of DOOR) scene.add(box(0.06, DOOR_H, 0.06, mats.steel, x, DOOR_H / 2, RD));
  for (const [x, z] of [[2, 2], [6, 2], [2, 5], [6, 5]]) scene.add(box(0.6, 0.025, 0.07, glow(0xf4fbff), x, 0.97, z), box(0.64, 0.02, 0.1, mats.metal, x, 0.99, z));
  // Burst posters (ours) high on the side walls.
  for (const [x, z, ry, k] of [[0.01, 1.8, Math.PI / 2, 0], [0.01, 4.6, Math.PI / 2, 1], [RW - 0.01, 3.2, -Math.PI / 2, 2], [RW - 0.01, 6.0, -Math.PI / 2, 3]]) plane(0.5, 0.34, new THREE.MeshBasicMaterial({ map: canvasTex(64, 44, (c, cw, ch) => { c.fillStyle = '#0000'; c.clearRect(0, 0, cw, ch); burst(c, cw / 2, ch / 2, 20, BURSTS[k * 2 % BURSTS.length], ['#ffd84a', '#ff3fd2', '#39f0ff', '#7cff4f'][k]); }), transparent: true, side: THREE.DoubleSide }), x, 0.82, z, ry);
  // The clutter along the walls, and covers between.
  ROOM_PROPS.forEach(([kind, x, z, face], n) => { const pr = buildProp(kind, mats, getTex, n * 3); pr.g.position.set(x, 0, z); pr.g.rotation.y = face === 1 ? Math.PI / 2 : face === -1 ? -Math.PI / 2 : 0; scene.add(pr.g); props.push(pr); });
  // String lights along the rafters, chasing on the clock; covers dropped on the floor.
  const bulbs = []; for (let n = 0; n < 28; n++) { const side = n < 14, f = (n % 14) / 13, x = side ? 0.15 + f * 0.0 : RW - 0.15, z = 0.4 + f * (RD - 1.2); const bl = new THREE.Mesh(new THREE.SphereGeometry(0.018, 5, 4), glow([0xff3fd2, 0xffd84a, 0x39f0ff, 0x7cff4f][n % 4])); bl.position.set(x, 0.95 - Math.sin(f * Math.PI * 6) ** 2 * 0.03, z); scene.add(bl); bulbs.push(bl); }
  props.push({ g: null, tick: t => bulbs.forEach((b, n) => { b.visible = Math.floor(t * 3 - n) % 4 !== 0; }) });
  for (const [x, z, a, k] of [[1.6, 1.9, 0.4, 1], [6.2, 3.0, -0.7, 2], [3.4, 5.6, 1.2, 4], [6.5, 1.5, 0.2, 5], [1.7, 4.6, -0.3, 6], [5.6, 6.1, 0.9, 7]]) { const cv = coverPlane(0.14, 0.2, getTex, k); cv.rotation.set(-Math.PI / 2, 0, a); cv.position.set(x, 0.004, z); scene.add(cv); }
  let ck = 0; for (const [x, z, ry] of [[0.02, 1.85, Math.PI / 2], [0.02, 3.2, Math.PI / 2], [0.02, 4.6, Math.PI / 2], [0.02, 6.0, Math.PI / 2], [RW - 0.02, 1.9, -Math.PI / 2], [RW - 0.02, 3.25, -Math.PI / 2], [RW - 0.02, 4.55, -Math.PI / 2], [3.0, 0.02, 0], [5.0, 0.02, 0]]) { const o = coverPlane(0.24, 0.34, getTex, ck++); o.position.set(x, 0.55, z); o.rotation.y = ry; scene.add(o); }
  // The chests.
  CHEST_AT.forEach(([x, z], k) => { const grp = new THREE.Group(); grp.add(box(0.36, 0.2, 0.24, mats.wood, 0, 0.1, 0)); const lid = new THREE.Group(); lid.position.set(0, 0.2, -0.12); grp.add(lid); lid.add(box(0.37, 0.06, 0.25, lam(0xd4a020), 0, 0.03, 0.12)); grp.add(box(0.06, 0.07, 0.01, lam(0xffd84a), 0, 0.17, 0.125)); grp.position.set(x, 0, z); grp.rotation.y = Math.atan2(4 - x, 3 - z); scene.add(grp); chests.push({ k, lid, grp }); });
  // Outside: the driveway, lawns, sidewalk, the fence, the mailbox, the power line, and the street (the crawl's own street art) beyond.
  plane(DOOR[1] - DOOR[0], 5.2, lam(0xb5b0a4), (DOOR[0] + DOOR[1]) / 2, 0.002, RD + 2.6, 0, -Math.PI / 2);
  for (const [x0, x1] of [[-8, DOOR[0]], [DOOR[1], 16]]) plane(x1 - x0, 5.2, lam(0x5d9a44), (x0 + x1) / 2, 0, RD + 2.6, 0, -Math.PI / 2);
  plane(24, 0.9, lam(0xc9c5ba), 4, 0.004, RD + 5.65, 0, -Math.PI / 2);
  for (let z = RD + 0.3; z < RD + 5.1; z += 0.5) scene.add(box(0.04, 0.46, 0.04, mats.white, 1.15, 0.23, z)); for (const y of [0.18, 0.4]) scene.add(box(0.025, 0.04, 4.9, mats.white, 1.15, y, RD + 2.7));
  scene.add(box(0.04, 0.4, 0.04, mats.wood, 6.9, 0.2, RD + 4.8), box(0.12, 0.09, 0.2, lam(0x3355aa), 6.9, 0.44, RD + 4.8), box(0.01, 0.06, 0.02, mats.red, 6.97, 0.5, RD + 4.75));
  for (const x of [-0.6, 8.6]) scene.add(box(0.07, 1.1, 0.07, mats.wood, x, 0.55, RD + 3.4), box(0.4, 0.04, 0.04, mats.wood, x, 1.0, RD + 3.4));
  scene.add(box(9.2, 0.012, 0.012, mats.black, 4, 0.93, RD + 3.4));
  const SW = 288, SH = 60, sc2 = document.createElement('canvas'); sc2.width = SW; sc2.height = SH; const stex = new THREE.CanvasTexture(sc2); stex.magFilter = stex.minFilter = THREE.LinearFilter; stex.colorSpace = THREE.SRGBColorSpace;
  plane(24, 2.4, new THREE.MeshBasicMaterial({ map: stex, fog: false }), 4, 1.0, RD + 7.2, Math.PI);
  // Streetlights on the sidewalk and a porch light over the door: lit at sunset and night.
  const lamps = [], lampMat = new THREE.MeshBasicMaterial({ color: 0x333333, fog: false });
  for (const x of [-0.4, 8.4]) { scene.add(box(0.05, 1.05, 0.05, mats.steel, x, 0.52, RD + 5.15), box(0.28, 0.03, 0.03, mats.steel, x + (x < 4 ? 0.12 : -0.12), 1.04, RD + 5.15)); const bulb = box(0.1, 0.03, 0.07, lampMat, x + (x < 4 ? 0.24 : -0.24), 1.02, RD + 5.15); scene.add(bulb); const L = new THREE.PointLight(0xffd59a, 0, 4, 1.3); L.position.set(bulb.position.x, 0.95, RD + 5.1); scene.add(L); lamps.push(L); }
  const porch = new THREE.PointLight(0xffe2b0, 0, 3.5, 1.2); porch.position.set(DOOR[1] + 0.35, 0.9, RD + 0.25); scene.add(porch, box(0.06, 0.06, 0.05, lampMat, DOOR[1] + 0.35, 0.9, RD + 0.03)); lamps.push(porch);
  // The street's regulars.
  const flock = Array.from({ length: 5 }, (_, k) => { const b = bird([0x3a3a44, 0x6b4a2e, 0x2f4fa0, 0x3a3a44, 0x8a2a2a][k]); b.g.scale.setScalar(1.6); scene.add(b.g); return b; });
  const dogs = [dog(0xb07a3c), dog(0x2a2622)], owners = [person({ shirt: 0x2f8f5a, pants: 0x34405e }), person({ shirt: 0xd04a4a, pants: 0x2b2b30, hat: 0x2b2b30 })];
  for (const o of [...dogs, ...owners]) scene.add(o.g);
  const leashes = dogs.map(() => { const l = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x222222 })); scene.add(l); return l; });
  const kitty = cat(0xe08a2c); scene.add(kitty.g);
  const boy = person({ shirt: 0x2a6fd0, pants: 0x34405e, hat: 0xd23a3a }), bike = new THREE.Group();
  for (const x of [-0.17, 0.17]) { const wh = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.015, 5, 12), mats.black); wh.position.set(x, 0.1, 0); bike.add(wh); }
  bike.add(box(0.36, 0.02, 0.02, mats.red, 0, 0.2, 0), box(0.02, 0.14, 0.02, mats.red, 0.15, 0.22, 0)); bike.add(box(0.12, 0.08, 0.1, lam(0xe6e0c8), -0.06, 0.3, 0.07)); boy.g.position.set(-0.03, 0.06, 0); boy.g.scale.setScalar(0.92); bike.add(boy.g); scene.add(bike);
  const paper = new THREE.Group(); paper.add(cyl(0.025, 0.025, 0.14, lam(0xeeeadf), 0, 0, 0, 8), cyl(0.027, 0.027, 0.02, mats.red, 0, 0, 0, 8)); paper.children.forEach(c => { c.rotation.z = Math.PI / 2; }); scene.add(paper);
  const pages = HEADLINES.map((_, k) => frontPage(k)), slap = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.26), new THREE.MeshBasicMaterial({ map: pages[0], transparent: true, depthTest: false, fog: false })); slap.renderOrder = 98; slap.visible = false; cam.add(slap);
  // THE DELIVERY: the courier comes in off the street, sets the box on the pile by the door, and goes back out.
  const crr = person({ shirt: 0x6e32be, pants: 0x28244a, hat: 0x6e32be }); crr.g.add(box(0.185, 0.025, 0.115, lam(0xffd63c), 0, 0.45, 0)); const carried = new THREE.Group(); carried.position.set(0.1, 0.42, 0); crr.g.add(carried); carried.add(box(0.16, 0.14, 0.22, mats.cardboard), box(0.161, 0.141, 0.03, lam(0xe6d2a0))); scene.add(crr.g);
  let shout = null, courier = null; const parcels = [], parcelGrp = new THREE.Group(); scene.add(parcelGrp); const popCover = coverPlane(0.18, 0.25, getTex, 0); popCover.visible = false; scene.add(popCover);
  const pileSpot = n => [6.35 + (n % 3) * 0.27, 5.9 + (Math.floor(n / 3) % 2) * 0.24, Math.floor(n / 6) * 0.14];
  const addParcel = (idx, at) => { const n = parcels.length, [x, z, y] = pileSpot(n); parcels.push({ idx, at, x, z, y }); const g = new THREE.Group(); g.add(box(0.22, 0.14, 0.16, mats.cardboard), box(0.03, 0.141, 0.161, lam(0xe6d2a0)), box(0.06, 0.05, 0.005, lam(0x6e32be), -0.06, 0.02, 0.081)); g.position.set(x, 0.07 + y, z); g.rotation.y = (n * 0.37) % 0.5 - 0.25; parcelGrp.add(g); if (parcels.length > 18) { parcels.shift(); parcelGrp.remove(parcelGrp.children[0]); } };
  // Big sale and attacks.
  const flying = new THREE.Group(); scene.add(flying);
  const flyers = Array.from({ length: 18 }, (_, k) => { const o = coverPlane(0.12, 0.17, getTex, k); o.visible = false; flying.add(o); return o; });
  const dropBoxes = Array.from({ length: 3 }, () => { const o = box(0.3, 0.14, 0.4, mats.white); o.visible = false; flying.add(o); return o; });
  const sparks = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 0.05, vertexColors: true, fog: false })); scene.add(sparks);
  const setBoss = id => {
    if (!gl3d?.buildBoss3D || !id) { if (bossRoot) scene.remove(bossRoot); bossRoot = null; bossId = ''; return; }
    if (id === bossId && bossRoot) return; if (bossRoot) scene.remove(bossRoot);
    bossId = id; bossRoot = new THREE.Group(); const inner = new THREE.Group(); bossRoot.add(inner); boss = { inner, ...(gl3d.buildBoss3D(id, inner) || {}) }; inner.scale.setScalar(0.48); scene.add(bossRoot);
  };
  // The street on its clock: where everyone is at time t (seconds).
  function street(t, camPos) {
    const k = Math.floor(t / LAP), u = t - k * LAP, flip = hash(k, 3) < 0.5 ? 1 : -1, X = x => 4 + (x - 4) * flip;
    // Birds: fly in, sit on the line (a hop now and then), fly off; twice a lap, from either side.
    const bu = u < 75 ? u - 4 : u - 92, bdir = u < 75 ? flip : -flip;
    flock.forEach((b, n) => {
      const seat = [4 + (n - 2) * 0.42 * bdir + (hash(k, n) - 0.5) * 0.15, 0.975, RD + 3.4];
      let p, flap = 0;
      if (bu < 0 || bu >= 48) { b.g.visible = false; return; } b.g.visible = true;
      if (bu < 10) { const f = ease((bu - n * 0.3) / 8.5); p = [4 - 11 * bdir + (seat[0] - 4 + 11 * bdir) * f, 1.6 - 0.62 * f, RD + 4.5 - 1.1 * f]; flap = 1; }
      else if (bu < 40) { const hop = (hash(k, n, Math.floor(bu)) < 0.12) ? Math.abs(Math.sin((bu % 1) * Math.PI)) * 0.06 : 0; p = [seat[0], seat[1] + hop, seat[2]]; flap = hop > 0 ? 1 : 0; b.g.rotation.y = Math.sin(bu * 0.7 + n) * 0.6; }
      else { const f = ease((bu - 40 - n * 0.2) / 7); p = [seat[0] + 12 * bdir * f, seat[1] + 1.2 * f, seat[2] + f]; flap = 1; }
      b.g.position.set(...p); if (flap) head2(b.g, bdir, 0);
      b.wings.forEach(({ wg, s }) => { wg.rotation.x = flap ? s * Math.sin(t * 28 + n) * 0.9 : s * 0.1; });
    });
    // Dogs out for a walk: along the sidewalk; one stops to sniff the driveway (its person waits).
    [[18, 0], [100, 1]].forEach(([at, d]) => {
      const dd = dogs[d], ow = owners[d], du = u - at, dir = d ? -flip : flip; dd.g.visible = ow.g.visible = du >= 0 && du < 20; leashes[d].visible = dd.g.visible; if (!dd.g.visible) return;
      const sw = RD + 5.65, xs = 4 - 10 * dir, xe = 4 + 10 * dir, sniff = d === 0 || hash(k, 7) < 0.5;
      let dp, op, moving = true;
      if (!sniff) { const f = du / 20; dp = [xs + (xe - xs) * f, sw - 0.15]; op = [dp[0] - 0.55 * dir, sw + 0.15]; }
      else if (du < 8) { const f = du / 8; dp = [xs + (4 - 0.4 * dir - xs) * f, sw - 0.15]; op = [dp[0] - 0.55 * dir, sw + 0.15]; }
      else if (du < 13) { const f = du < 9.5 ? ease((du - 8) / 1.5) : du < 11.5 ? 1 : 1 - ease((du - 11.5) / 1.5); dp = along([4 - 0.4 * dir, sw - 0.15], [4.2, RD + 3.1], f); op = [4 - 0.95 * dir, sw + 0.15]; moving = du < 9.5 || du >= 11.5; dd.head.rotation.z = moving ? 0 : -0.35 + Math.sin(du * 9) * 0.1; }
      else { const f = (du - 13) / 7; dp = [4 - 0.4 * dir + (xe - 4 + 0.4 * dir) * f, sw - 0.15]; op = [dp[0] - 0.55 * dir, sw + 0.15]; }
      const prev = dd.g.position.clone(); dd.g.position.set(dp[0], 0, dp[1]); if (moving) head2(dd.g, dp[0] - prev.x || dir, dp[1] - prev.z); walk(dd, moving ? t : 0, 12, 0.6); dd.tail.rotation.y = Math.sin(t * 14) * 0.6;
      const oprev = ow.g.position.clone(); ow.g.position.set(op[0], 0, op[1]); head2(ow.g, (op[0] - oprev.x) || dir, op[1] - oprev.z); walk(ow, op[0] !== oprev.x ? t : 0, 8, 0.45);
      leashes[d].geometry.setFromPoints([new THREE.Vector3(op[0] + 0.12 * dir, 0.4, op[1]), new THREE.Vector3(dp[0] + 0.17 * Math.cos(dd.g.rotation.y), 0.24, dp[1] - 0.17 * Math.sin(dd.g.rotation.y))]);
    });
    // The cat: along the fence top, down, in through the door, sits a while (tail going), then back out.
    { const cu = u - 52; kitty.g.visible = cu >= 0 && cu < 28; if (kitty.g.visible) { let p, y = 0, moving = true, dir = [0, -1];
      if (cu < 6) { p = [1.15, RD + 4.9 - 4.3 * (cu / 6)]; y = 0.44; }
      else if (cu < 7) { const f = cu - 6; p = [1.15 + 0.4 * f, RD + 0.6 - 0.3 * f]; y = 0.44 * (1 - f) + Math.sin(f * Math.PI) * 0.1; dir = [1, -0.6]; }
      else if (cu < 10) { const f = ease((cu - 7) / 3); p = [1.55 - 0.1 * f, RD + 0.3 - 1.5 * f]; }
      else if (cu < 22) { p = [1.45, RD - 1.2]; moving = false; kitty.head.rotation.y = Math.sin(cu * 0.8) * 0.6; }
      else { const f = ease((cu - 22) / 6); p = [1.45 - 3.5 * f, RD - 1.2 + 3 * f]; dir = [-1, 1]; }
      kitty.g.position.set(p[0], y, p[1]); head2(kitty.g, dir[0], dir[1]); walk(kitty, moving ? t : 0, 11, 0.5); kitty.tail.rotation.x = Math.sin(t * (moving ? 3 : 1.6)) * 0.5; kitty.g.children[0].scale.y = moving ? 1 : 0.85; } }
    // The paperboy: rides past, and the paper comes flying in at your head (the second lap's throw lands on the driveway).
    // A SHOUT-OUT (store, 2026-12-07): on a big sale the paperboy comes round right away with the buyer's name on the front
    // page (only with buyer names turned on in the remote).
    if (shout && performance.now() - shout.at >= 10000) { shout.page.dispose(); shout = null; }
    const su = shout ? (performance.now() - shout.at) / 1000 : -1, shouting = su >= 0;
    let slapK = -1;
    for (const [at, hits] of shouting ? [[u - su, true]] : [[86, true], [138, false]]) {
      const pu = u - at; if (pu < 0 || pu >= 10) continue; const dir = hits ? flip : -flip, x = 4 - 7.5 * dir + 15 * dir * (pu / 9);
      bike.visible = pu < 9; bike.position.set(x, 0, RD + 6.0); head2(bike, dir, 0); walk(boy, t, 6, 0.6);
      const tt = 4.5 * 9 / 15 + 0.2, fl = (pu - tt) / 1.1; paper.visible = fl >= 0 && fl < 1;
      if (paper.visible) { const a = [4, 0.6, RD + 6.0], bb = hits ? [camPos.x, camPos.y + 0.02, camPos.z] : [4.3, 0.03, RD + 1.6], f = fl; paper.position.set(a[0] + (bb[0] - a[0]) * f, a[1] + (bb[1] - a[1]) * f + Math.sin(f * Math.PI) * 0.5, a[2] + (bb[2] - a[2]) * f); paper.rotation.set(t * 9, t * 5, 0); }
      if (!hits && fl >= 1 && pu < 10) { paper.visible = true; paper.position.set(4.3, 0.03, RD + 1.6); paper.rotation.set(0, 0.4, 0); }
      if (hits && fl >= 1 && fl < 1 + 2.2 / 1.1) slapK = (pu - tt - 1.1) / 2.2;
    }
    if (!shouting && (u < 86 || u >= 148)) { bike.visible = false; paper.visible = false; }
    slap.visible = slapK >= 0 && slapK < 1; if (slap.visible) { slap.material.map = shouting ? shout.page : pages[k % pages.length]; const s = slapK < 0.08 ? 0.6 + 5 * slapK : 1; slap.scale.setScalar(s); slap.position.set(Math.sin(k) * 0.02, slapK > 0.75 ? -(slapK - 0.75) * 1.6 : 0, -0.22); slap.rotation.z = (hash(k, 9) - 0.5) * 0.4 + (slapK > 0.75 ? (slapK - 0.75) * 2 : 0); slap.material.opacity = slapK > 0.9 ? (1 - slapK) * 10 : 1; }
    return slapK;
  }
  const lerp = (a, b, k) => a + (b - a) * k;
  const camPos = new THREE.Vector3(4, 0.5, 1), look = new THREE.Vector3(4, 0.45, 10);
  function frame(now) {
    raf = requestAnimationFrame(frame); if (now - last < 66) return; last = now;
    const c = api.crawl?.camera?.(), sc = api.crawl?.scene?.(); if (!c || !sc) return;
    const tm = (Date.now() % 3.6e6) / 1000, st = sc.state;
    if (sc.map !== mapKey) { mapKey = sc.map; parcels.length = 0; parcelGrp.clear(); courier = null; }
    if (sc.pics !== picKey) { picKey = sc.pics; coverTex.forEach(t => t.dispose()); coverTex = (sc.pics || []).filter(Boolean).map(px => { const d = new Uint8Array(fpm.PIC_W * fpm.PIC_H * 4); for (let i = 0, j = 0; j < px.length; i += 4, j += 3) { d[i] = px[j]; d[i + 1] = px[j + 1]; d[i + 2] = px[j + 2]; d[i + 3] = 255; } const t = new THREE.DataTexture(d, fpm.PIC_W, fpm.PIC_H); t.flipY = true; t.magFilter = t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }); scene.traverse(o => { if (o.userData.cover != null && o.material) { o.material.map = getTex(o.userData.cover); o.material.needsUpdate = true; } }); }
    // The camera: from spot to spot as the floor fills; for the boss, back by the bench facing the door.
    const s = Math.max(0, Math.min(1, c.prog ?? 0)) * (STATIONS.length - 1), i0 = Math.min(STATIONS.length - 2, Math.floor(s)), f = ease(s - i0), A = STATIONS[i0], B = STATIONS[i0 + 1];
    bossK += ((c.boss ? 1 : 0) - bossK) * 0.06; const sway = Math.sin(tm * 0.31) * 0.12;
    const px = lerp(lerp(A[0], B[0], f), BOSS_CAM[0], bossK), pz = lerp(lerp(A[1], B[1], f), BOSS_CAM[1], bossK), lx = lerp(lerp(A[2], B[2], f), BOSS_CAM[2], bossK) + sway, lz = lerp(lerp(A[3], B[3], f), BOSS_CAM[3], bossK);
    camPos.set(px, 0.5, pz); look.set(lx, 0.5 + 0.15 * bossK - c.shift * 1.0, lz);
    const day = api.dayOverride || clockDay(), DAY = { morning: [0xbfe0f4, 0.8], day: [0x8fc4e8, 1], sunset: [0xf0a070, 0.6], night: [0x101830, 0.12] }[day] || [0x8fc4e8, 1];
    scene.background.setHex(DAY[0]); scene.fog.color.setHex(DAY[0]); sun.intensity = 2.4 * DAY[1]; hemi.intensity = 0.22 + 0.4 * DAY[1]; doorLight.intensity = 0.4 + 1.2 * DAY[1]; { const lit = day === 'night' ? 1 : day === 'sunset' ? 0.5 : 0; lamps.forEach(L => { L.intensity = 1.6 * lit; }); lampMat.color.setHex(lit ? 0xfff0c0 : 0x333333); } amb.color.setHex(st.phase === 'boss' ? 0x8a4050 : 0x6a6070);
    props.forEach(p => p.tick(tm));
    chests.forEach(ch => { ch.lid.rotation.x = lerp(ch.lid.rotation.x, st.chests?.[ch.k] ? -1.9 : 0, 0.2); });
    // The street art beyond (the van pulls up on a sale).
    if (Math.floor(now / 200) !== frame.st) { frame.st = Math.floor(now / 200); const x = sc2.getContext('2d'), im = x.createImageData(SW, SH), stt = c.streetT ?? tm;
      for (let px2 = 0; px2 < SW; px2++) { const u = (px2 + 0.5) / SW * 24 - 12; for (let py = 0; py < SH; py++) { const col = fpm.streetPixel(-u * 0.5, (py + 0.5) / SH, stt, day), i = (py * SW + px2) * 4; im.data[i] = col[0]; im.data[i + 1] = col[1]; im.data[i + 2] = col[2]; im.data[i + 3] = 255; } }
      x.putImageData(im, 0, 0); stex.needsUpdate = true; }
    const slapK = street(tm, camPos);
    // The courier.
    let cu = null; if (courier) { const k = (now - courier.at) / 6200; if (k >= 1) courier = null; else {
      const P0 = [4, RD + 5.4], P1 = [4.6, RD + 0.4], P2 = [courier.spot[0] - 0.3, courier.spot[1]]; let p, carry = true, back = false;
      if (k < 0.3) p = along(P0, P1, k / 0.3); else if (k < 0.48) p = along(P1, P2, (k - 0.3) / 0.18); else if (k < 0.56) { p = P2; carry = false; } else { back = true; carry = false; p = k < 0.74 ? along(P2, P1, (k - 0.56) / 0.18) : along(P1, P0, (k - 0.74) / 0.26); }
      if (k >= 0.5 && !courier.dropped) { courier.dropped = true; addParcel(courier.idx, now); }
      cu = { p, carry, moving: !(k >= 0.48 && k < 0.56) }; const prev = crr.g.position.clone(); crr.g.position.set(p[0], 0, p[1]); if (cu.moving) head2(crr.g, p[0] - prev.x, p[1] - prev.z); walk(crr, cu.moving ? tm : 0, 9, 0.5); carried.visible = carry; } }
    crr.g.visible = !!courier;
    { const lp = parcels.at(-1), age = lp ? (now - lp.at) / 4500 : 9; popCover.visible = !!lp && age >= 0 && age < 1 && lp.idx >= 0; if (popCover.visible) { popCover.material.map = getTex(lp.idx); popCover.position.set(lp.x, 0.38 + lp.y + Math.min(1, age * 5) * 0.1, lp.z); popCover.rotation.y = Math.atan2(camPos.x - lp.x, camPos.z - lp.z); } }
    // The boss: walks in off the street through the door, then holds the middle of the garage.
    if (c.boss) { if (!bossRoot) bossSeen = now; setBoss(api.bossWant); } else if (!(c.koT >= 0 && c.koT < 1)) setBoss('');
    if (bossRoot) { const ent = ease((now - bossSeen) / 3200), bp = along([4, RD + 4.5], BOSS_AT, ent), lu = c.lunge || 0; bossRoot.position.set(bp[0] + (camPos.x - bp[0]) * lu * 0.6, 0.78 + (c.hop || 0) + (ent < 1 ? Math.abs(Math.sin(now / 160)) * 0.05 : Math.sin(tm * 3.2) * 0.03), bp[1] + (camPos.z - bp[1]) * lu * 0.6); bossRoot.rotation.y = Math.atan2(camPos.x - bossRoot.position.x, camPos.z - bossRoot.position.z); boss.tick?.(tm);
      const ko = c.koT >= 0 && c.koT < 1 ? c.koT : 0; bossRoot.scale.setScalar(ko ? Math.max(0.01, 1 - ko * 1.2) : 1); bossRoot.rotation.y += ko * 12; }
    // A paper to the face shakes the camera.
    const jolt = slapK >= 0 && slapK < 0.15 ? (1 - slapK / 0.15) * 0.06 : 0;
    cam.position.copy(camPos); cam.position.x += Math.sin(now / 17) * jolt; cam.fov = 2 * Math.atan(0.5 * ZOOM / Math.max(0.3, c.fov)) * 180 / Math.PI; cam.updateProjectionMatrix(); cam.lookAt(look.x, look.y + jolt * 2, look.z);
    const fwd = [look.x - camPos.x, look.z - camPos.z], fl = Math.hypot(fwd[0], fwd[1]) || 1; fwd[0] /= fl; fwd[1] /= fl;
    // Effects: the attack (from the boss at you), the big sale's boxes and comics, the flash.
    const COL = { fire: 0xff8a30, flood: 0x3aa0ff, barrage: 0xfff0a0, chomp: 0xffffff, snatch: 0x202030, curse: 0x9cff7a, trash: 0xc0a080, comics: 0xffe060, smash: 0x7cff4f, saber: 0x7cff8a };
    const on = c.atk && c.atkA >= 0 && c.atkA < 1 && bossRoot, env = on ? Math.min(1, c.atkA / 0.15, (1 - c.atkA) / 0.2) : 0, BA = bossRoot ? [bossRoot.position.x, bossRoot.position.z] : BOSS_AT;
    fxLight.intensity = on ? 3 * env : 0; if (on) { fxLight.color.setHex(COL[c.atk] || 0xffffff); fxLight.position.set(BA[0], 0.7, BA[1]); }
    const pts = [], cols = [];
    if (on && c.atk !== 'snatch' && c.atk !== 'chomp') { const col = new THREE.Color(COL[c.atk] || 0xffffff); for (let k = 0; k < 40; k++) { const ph = (c.atkA * 1.6 + k / 40) % 1, wob = Math.sin(k * 2.4) * 0.8 * ph; pts.push(BA[0] + (camPos.x - BA[0]) * ph * 0.95 - fwd[1] * wob, c.atk === 'smash' ? 0.05 + Math.sin(ph * Math.PI) * 0.3 : 0.6 - ph * 0.15 + Math.cos(k) * 0.08 * ph, BA[1] + (camPos.z - BA[1]) * ph * 0.95 + fwd[0] * wob); cols.push(col.r, col.g, col.b); } }
    sparks.material.size = 0.05 * (c.boost || 1); sparks.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); sparks.geometry.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const bt = c.bigT, ex = camPos.x, ez = camPos.z;
    dropBoxes.forEach((o, k) => { o.visible = bt >= 0 && bt < 0.32; if (!o.visible) return; const s2 = k - 1, d0 = 1.9 + Math.abs(s2) * 0.2, drop = Math.max(0, 1 - bt / 0.08); o.position.set(ex + fwd[0] * d0 - fwd[1] * s2 * 0.55, 0.07 + drop * 0.8, ez + fwd[1] * d0 + fwd[0] * s2 * 0.55); o.rotation.y = Math.atan2(fwd[0], fwd[1]) + (bt > 0.12 ? Math.sin(tm * 60) * 0.08 : 0); });
    flyers.forEach((o, n) => { const b = (bt - 0.3) / 0.7; o.visible = bt >= 0.3 && bt < 1; if (!o.visible) return; const s2 = n % 3 - 1, ox = ex + fwd[0] * (1.9 + Math.abs(s2) * 0.2) - fwd[1] * s2 * 0.55, oz = ez + fwd[1] * (1.9 + Math.abs(s2) * 0.2) + fwd[0] * s2 * 0.55, a = n * 2.399, sp = 0.5 + (n % 5) * 0.12, ph = Math.min(1, b * 1.3), tw = n % 3 ? 0.95 : 0.5;
      o.position.set(ox + (ex - ox) * ph * tw + Math.cos(a) * sp * ph, 0.2 + Math.sin(ph * Math.PI) * (0.3 + (n % 3) * 0.1) + ph * 0.2, oz + (ez - oz) * ph * tw + Math.sin(a) * sp * ph); o.rotation.set(tm * (5 + n % 3), tm * 3 + n, 0); });
    const hit = c.hitT >= 0 && c.hitT < 1 ? 0.38 * (1 - c.hitT) : 0, big = bt >= 0.3 && bt < 0.34 ? 0.5 * (1 - (bt - 0.3) / 0.04) : 0, ko = c.koT >= 0 && c.koT < 0.1 ? 0.55 * (1 - c.koT / 0.1) : 0, arr = c.arriveT >= 0 && c.arriveT < 1 ? 1 - c.arriveT * c.arriveT : 0, smack = slapK >= 0 && slapK < 0.05 ? 0.5 * (1 - slapK / 0.05) : 0;
    flash.material.color.setHex(arr > Math.max(hit, big, ko, smack) ? 0x000000 : big > hit ? 0xfff4c8 : 0xffffff); flash.material.opacity = Math.max(hit, big, ko, arr, smack);
    { const sp = c.saleT >= 0 && c.saleT < 1 ? 0.16 * (1 - c.saleT) : 0; if (sp > flash.material.opacity) { flash.material.color.setHex(0xffd65a); flash.material.opacity = sp; } }
    // Shadows on everything solid (new things -- parcels, the boss -- pick it up within a second).
    if (!(frame.sh-- > 0)) { frame.sh = 15; scene.traverse(o => { if (o.isMesh && o.material?.isMeshStandardMaterial) { o.receiveShadow = true; o.castShadow = !o.userData.noCast; } }); }
    r.render(scene, cam);
  }
  const api = {
    crawl: null, bossWant: '', dayOverride: '',
    follow(fp) { api.crawl = fp; },
    // Which boss is up (the crawl's state doesn't carry it): the page tells us.
    setBoss(id) { api.bossWant = id || ''; },
    // A sale: the courier brings the box in (idx: the sold item's picture for the pop-up, -1 for none).
    sale(idx = -1) { const now = performance.now(); saleAtMs = now; courier = { at: now, idx: Number.isInteger(idx) ? idx : -1, spot: pileSpot(parcels.length), dropped: false }; },
    // A big sale's shout-out: the paperboy rides by now and the front page reads "<NAME> SCORES BIG!".
    shout(name) { const n = String(name || '').replace(/[^\w.\-]/g, '').slice(0, 30).toUpperCase(); if (!n) return; if (shout) shout.page.dispose(); shout = { at: performance.now(), page: frontPage(7, n + ' SCORES BIG!') }; },
    start() { if (!raf) raf = requestAnimationFrame(frame); },
    stop() { cancelAnimationFrame(raf); raf = 0; },
    resize(W2, H2) { r.setSize(Math.round(W2 * K(W2)), Math.round(H2 * K(W2)), false); cam.aspect = W2 / H2; cam.updateProjectionMatrix(); },
    dispose() { api.stop(); r.dispose(); r.forceContextLoss?.(); },
  };
  return api;
}
