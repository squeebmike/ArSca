// THE CAMEOS (store, 2026-11-30: "Hulk Smashley! We need her as an avatar. 3d and graphics as good if not better than
// Ice Berg. We need a jedi squirrel and fister's wife is prettyhippie ... Build the avatars as cameos and their own
// section to trigger them"). Three new friends of the shop, built from scratch here out of simple shapes and textures
// painted in code (original art -- no models, logos or costumes from anywhere else):
//   smashley     -- HULK SMASHLEY: a green powerhouse in a ripped black tank and cut-offs, a high ponytail; she raises
//                   both fists and SMASHES the floor (shockwave, flying rocks), then flexes.
//   prettyhippie -- PRETTYHIPPIE, Mr Fister's wife: long wavy auburn hair, a flower crown, rose-tinted round shades, a
//                   tie-dye maxi dress and a fringe vest; she sways, throws a peace sign and blows a kiss. Hearts,
//                   petals and butterflies.
//   squirrel     -- THE SQUIRREL KNIGHT: a hooded, robed squirrel with a huge bushy tail; his glowing green blade
//                   ignites, he twirls it and floats an acorn with his mind.
// They play on Mr Fister's pop-up stage (createBossView). Everything moves on the clock -- nothing random.
import * as THREE from '../assets/vendor/three-0.160.0.module.min.js';

const doc = typeof document !== 'undefined' ? document : null;
const mat = (color, o = {}) => new THREE.MeshPhongMaterial({ color, shininess: 60, specular: 0x444444, ...o });
const add = (parent, mesh, x = 0, y = 0, z = 0) => { mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const ball = (r, m, seg = 18) => new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)), m);
const cyl = (rt, rb, h, m, seg = 16) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
const cone = (r, h, m, seg = 12) => new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), m);
const torus = (r, t, m, a = Math.PI * 2, rs = 8, ts = 24) => new THREE.Mesh(new THREE.TorusGeometry(r, t, rs, ts, a), m);
const fixed = (k, m) => ((Math.sin(k * 12.9898 + m * 78.233) * 43758.5453) % 1 + 1) % 1; // fixed per particle, no dice
const ease = k => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const mix = (a, b, k) => a + (b - a) * ease(k);
// A pulse on a cycle: 0 before a, up over a..b, 1 to c, down over c..d.
const window4 = (p, a, b, c, d) => (p < a || p > d ? 0 : p < b ? ease((p - a) / (b - a)) : p < c ? 1 : 1 - ease((p - c) / (d - c)));

// ── textures, painted once on small canvases ────────────────────────────────
const texCache = {};
function canvasTex(key, w, h, paint, { repeat = null } = {}) {
  if (!doc) return null;
  if (texCache[key]) return texCache[key];
  const c = doc.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); paint(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return (texCache[key] = t);
}
const speckle = (x, w, h, n, a, seed = 1) => { for (let k = 0; k < n; k++) { x.fillStyle = `rgba(0,0,0,${a * (0.4 + fixed(k, seed))})`; x.fillRect(fixed(k, seed + 1) * w, fixed(k, seed + 2) * h, 1 + fixed(k, seed + 3) * 2, 1 + fixed(k, seed + 4) * 2); } };
const MAPS = {
  // Skin: a soft mottle and pores, tinted by the material colour.
  skin: () => canvasTex('skin', 128, 128, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); for (let k = 0; k < 40; k++) { const g = x.createRadialGradient(fixed(k, 1) * w, fixed(k, 2) * h, 0, fixed(k, 1) * w, fixed(k, 2) * h, 10 + 18 * fixed(k, 3)); g.addColorStop(0, 'rgba(160,60,60,.06)'); g.addColorStop(1, 'rgba(160,60,60,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); } speckle(x, w, h, 900, 0.05, 7); }, { repeat: [2, 2] }),
  // Hair: long strands with highlights.
  hair: () => canvasTex('hair', 128, 256, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); for (let k = 0; k < 220; k++) { const xx = fixed(k, 1) * w, wv = 6 * Math.sin(k); x.strokeStyle = fixed(k, 2) > 0.7 ? 'rgba(255,255,255,.5)' : `rgba(0,0,0,${0.12 + 0.2 * fixed(k, 3)})`; x.lineWidth = 1 + fixed(k, 4) * 1.5; x.beginPath(); x.moveTo(xx, 0); x.bezierCurveTo(xx + wv, h * 0.33, xx - wv, h * 0.66, xx + wv * 0.5, h); x.stroke(); } }),
  // Fur: short tufts.
  fur: () => canvasTex('fur', 128, 128, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); for (let k = 0; k < 1300; k++) { const xx = fixed(k, 1) * w, yy = fixed(k, 2) * h, a = -1.2 + fixed(k, 3) * 0.6, l = 3 + 5 * fixed(k, 4); x.strokeStyle = fixed(k, 5) > 0.75 ? 'rgba(255,240,210,.45)' : `rgba(40,20,0,${0.1 + 0.18 * fixed(k, 6)})`; x.lineWidth = 1; x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + Math.cos(a) * l, yy + Math.sin(a) * l); x.stroke(); } }, { repeat: [3, 3] }),
  // Denim: twill diagonals, slubs, fraying.
  denim: () => canvasTex('denim', 128, 128, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(0,0,40,.13)'; x.lineWidth = 1; for (let i = -h; i < w; i += 3) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h, h); x.stroke(); } for (let k = 0; k < 160; k++) { x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(fixed(k, 1) * w, fixed(k, 2) * h, 4 + 8 * fixed(k, 3), 1); } }, { repeat: [3, 3] }),
  // Cotton knit for the tank top: a fine rib.
  rib: () => canvasTex('rib', 64, 64, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 3) { x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(i, 0, 1, h); } speckle(x, w, h, 200, 0.06, 3); }, { repeat: [6, 3] }),
  // Tie-dye: a spiral of rainbow arms.
  tiedye: () => canvasTex('tiedye', 512, 512, (x, w, h) => {
    const cols = ['#ff4d6d', '#ff9f1c', '#ffd166', '#06d6a0', '#4cc9f0', '#9b5de5', '#f15bb5'];
    const img = x.createImageData(w, h), d = img.data, rgb = cols.map(c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const dx = i - w / 2, dy = j - h * 0.35, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), v = (a / (Math.PI * 2) * 3 + r / 70 + Math.sin(r / 13) * 0.08 + 10) % 1;
      const f = v * cols.length, k0 = Math.floor(f) % cols.length, k1 = (k0 + 1) % cols.length, m = f - Math.floor(f), s = m * m * (3 - 2 * m), o = (j * w + i) * 4;
      const fade = 0.85 + 0.15 * Math.sin(r / 5 + a * 7);
      for (let c = 0; c < 3; c++) d[o + c] = (rgb[k0][c] * (1 - s) + rgb[k1][c] * s) * fade + 255 * (1 - fade) * 0.4;
      d[o + 3] = 255;
    }
    x.putImageData(img, 0, 0); speckle(x, w, h, 2500, 0.06, 11);
  }),
  // Suede: soft blotches.
  suede: () => canvasTex('suede', 128, 128, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); for (let k = 0; k < 60; k++) { const g = x.createRadialGradient(fixed(k, 1) * w, fixed(k, 2) * h, 0, fixed(k, 1) * w, fixed(k, 2) * h, 6 + 14 * fixed(k, 3)); g.addColorStop(0, `rgba(${fixed(k, 4) > 0.5 ? '0,0,0' : '255,255,255'},.12)`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); } speckle(x, w, h, 700, 0.05, 5); }, { repeat: [2, 2] }),
  // Robe: a coarse homespun weave.
  weave: () => canvasTex('weave', 128, 128, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 4) { x.fillStyle = 'rgba(0,0,0,.1)'; x.fillRect(i, 0, 2, h); x.fillRect(0, i, w, 2); } for (let k = 0; k < 120; k++) { x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(fixed(k, 1) * w, fixed(k, 2) * h, 1, 5 + 6 * fixed(k, 3)); } }, { repeat: [4, 4] }),
  // Rock: grey stone chips.
  rock: () => canvasTex('rock', 64, 64, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); speckle(x, w, h, 500, 0.2, 13); }),
  // Sprites: a soft glow, a star glint, a heart, a five-petal blossom, a peace sign.
  glow: () => canvasTex('glow', 64, 64, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); }),
  glint: () => canvasTex('glint', 64, 64, (x, w) => { const c = w / 2; const g = x.createRadialGradient(c, c, 0, c, c, c); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(c, 0); x.lineTo(c + 4, c - 4); x.lineTo(w, c); x.lineTo(c + 4, c + 4); x.lineTo(c, w); x.lineTo(c - 4, c + 4); x.lineTo(0, c); x.lineTo(c - 4, c - 4); x.closePath(); x.fill(); x.fillRect(c - 8, c - 8, 16, 16); }),
  heart: () => canvasTex('heart', 64, 64, (x, w) => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(32, 56); x.bezierCurveTo(-6, 30, 10, 0, 32, 18); x.bezierCurveTo(54, 0, 70, 30, 32, 56); x.fill(); }),
  petal: () => canvasTex('petal', 64, 64, (x) => { for (let p = 0; p < 5; p++) { x.save(); x.translate(32, 32); x.rotate(p * Math.PI * 2 / 5); x.fillStyle = '#fff'; x.beginPath(); x.ellipse(0, -14, 9, 14, 0, 0, Math.PI * 2); x.fill(); x.restore(); } x.fillStyle = '#ffd166'; x.beginPath(); x.arc(32, 32, 6, 0, Math.PI * 2); x.fill(); }),
  peace: () => canvasTex('peace', 64, 64, (x) => { x.strokeStyle = '#fff'; x.lineWidth = 6; x.beginPath(); x.arc(32, 32, 26, 0, Math.PI * 2); x.moveTo(32, 6); x.lineTo(32, 58); x.moveTo(32, 32); x.lineTo(14, 50); x.moveTo(32, 32); x.lineTo(50, 50); x.stroke(); }),
  // A butterfly wing: two lobes with spots.
  wing: () => canvasTex('wing', 64, 64, (x) => { const g = x.createLinearGradient(0, 0, 64, 64); g.addColorStop(0, '#ff9f1c'); g.addColorStop(1, '#f15bb5'); x.fillStyle = g; x.beginPath(); x.ellipse(32, 22, 26, 18, -0.3, 0, Math.PI * 2); x.fill(); x.beginPath(); x.ellipse(28, 46, 18, 13, 0.4, 0, Math.PI * 2); x.fill(); x.fillStyle = '#1b1020'; for (const [a, b, r] of [[44, 14, 4], [30, 24, 3], [22, 46, 3]]) { x.beginPath(); x.arc(a, b, r, 0, Math.PI * 2); x.fill(); } x.strokeStyle = '#1b1020'; x.lineWidth = 3; x.beginPath(); x.ellipse(32, 22, 26, 18, -0.3, 0, Math.PI * 2); x.stroke(); }),
};
const spriteMat = (map, color, o = {}) => new THREE.SpriteMaterial({ map: map(), color, transparent: true, opacity: 0, depthWrite: false, ...o });
// A cloud of point sprites (positions written every frame by the tick).
function points(n, size, color, map, blending = THREE.AdditiveBlending) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color, size, map: doc ? map() : null, transparent: true, opacity: 0.9, depthWrite: false, blending, sizeAttenuation: true }));
}
// Eyes that read at stream size: white, iris, pupil, a catch-light; lids that blink; optional lashes.
function eyes(head, { x = 0.1, y = 0.05, z = 0.25, r = 0.045, iris = 0x2f8fe0, skin, lashes = false, lash = 0x111111 }) {
  const white = mat(0xfbfaf6, { shininess: 90 }), irisM = mat(iris, { shininess: 160, specular: 0xffffff }), dark = mat(0x0b0612, { shininess: 160 }), lids = [], pupils = [];
  for (const sx of [-1, 1]) {
    add(head, ball(r, white, 16), sx * x, y, z).scale.set(1.25, 1, 0.6);
    const ir = add(head, ball(r * 0.58, irisM, 14), sx * x, y - r * 0.05, z + r * 0.42); ir.scale.set(1, 1, 0.45); pupils.push(ir);
    add(head, ball(r * 0.28, dark, 10), sx * x, y - r * 0.05, z + r * 0.62).scale.set(1, 1, 0.4);
    add(head, ball(r * 0.14, new THREE.MeshBasicMaterial({ color: 0xffffff }), 6), sx * x - r * 0.2, y + r * 0.25, z + r * 0.62);
    const lid = add(head, new THREE.Mesh(new THREE.SphereGeometry(r * 1.06, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), skin), sx * x, y, z); lid.scale.set(1.3, 1, 0.66); lid.rotation.x = -1.3; lids.push(lid);
    if (lashes) for (let k = 0; k < 4; k++) { const l = add(head, box(r * 0.12, r * 0.55, r * 0.06, mat(lash)), sx * (x + r * (0.4 + k * 0.28)), y + r * 0.78, z + r * 0.25); l.rotation.z = -sx * (0.5 + k * 0.25); }
  }
  // Open (lid up) except a quick blink every 4.1 s.
  return { blink(t) { const p = (t % 4.1) / 4.1, b = p > 0.94 ? Math.sin((p - 0.94) / 0.06 * Math.PI) : 0; for (const l of lids) l.rotation.x = -1.3 + b * 1.3; }, pupils };
}

export const CAMEOS = {
  smashley(root) {
    // HULK SMASHLEY: green, huge, grinning -- black ripped crop tank, frayed denim cut-offs, pink wrist wraps and
    // scrunchie, chunky black boots.
    const green = mat(0x58b83a, { shininess: 34, specular: 0x334422, map: doc ? MAPS.skin() : null }), greenDark = mat(0x3f8f28, { shininess: 30, map: doc ? MAPS.skin() : null });
    const tank = mat(0x18181c, { shininess: 14, map: doc ? MAPS.rib() : null }), denim = mat(0x4a6fa5, { shininess: 10, map: doc ? MAPS.denim() : null }), fray = mat(0xc9d6ea, { shininess: 4 });
    const pink = mat(0xff3fa4, { shininess: 50 }), boot = mat(0x141416, { shininess: 90, specular: 0x666666 }), sole = mat(0x2a2a2e, { shininess: 20 }), metal = mat(0xd9dde2, { shininess: 220, specular: 0xffffff });
    const hair = mat(0x1d2a14, { shininess: 40, specular: 0x557744, map: doc ? MAPS.hair() : null }), lipM = mat(0x2f6d22, { shininess: 80 }), rockM = mat(0x8a8178, { shininess: 6, map: doc ? MAPS.rock() : null, flatShading: true });
    const body = new THREE.Group(); root.add(body); body.scale.setScalar(1.06);
    // Legs: big thighs in the cut-offs, green calves, boots with a thick sole and laces.
    const hips = add(body, cyl(0.47, 0.44, 0.34, denim, 24), 0, -0.6, 0); hips.scale.set(1, 1, 0.72);
    for (const sx of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(sx * 0.24, -0.72, 0); body.add(g);
      add(g, cyl(0.23, 0.21, 0.24, denim, 18), 0, -0.1, 0);
      for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2, f = add(g, box(0.035, 0.05 + 0.04 * fixed(k, sx + 3), 0.01, fray), Math.cos(a) * 0.21, -0.24, Math.sin(a) * 0.21); f.rotation.y = -a + Math.PI / 2; }
      add(g, cyl(0.2, 0.15, 0.36, green, 18), 0, -0.4, 0);
      add(g, ball(0.12, green, 14), 0, -0.6, 0.06).scale.set(1, 0.8, 0.7); // knee
      add(g, cyl(0.15, 0.12, 0.26, green, 16), 0, -0.72, 0);
      add(g, cyl(0.16, 0.17, 0.2, boot, 16), 0, -0.86, 0);
      add(g, ball(0.16, boot, 16), 0, -0.95, 0.1).scale.set(1, 0.6, 1.6);
      add(g, cyl(0.17, 0.17, 0.06, sole, 18), 0, -1.02, 0.08).scale.set(1, 1, 1.55);
      for (let k = 0; k < 3; k++) add(g, box(0.12, 0.012, 0.01, metal), 0, -0.8 - k * 0.05, 0.165);
    }
    // The torso: a powerful V -- broad shoulders, narrow waist -- the abs showing between the tank and the shorts.
    const prof = [[0.38, -0.46], [0.37, -0.36], [0.4, -0.22], [0.47, -0.05], [0.55, 0.12], [0.6, 0.26], [0.58, 0.36], [0.44, 0.44], [0.0, 0.47]].map(([r, y]) => new THREE.Vector2(r, y));
    const torso = add(body, new THREE.Mesh(new THREE.LatheGeometry(prof, 36), green), 0, 0, 0); torso.scale.z = 0.66;
    for (let r = 0; r < 3; r++) for (const sx of [-1, 1]) add(body, ball(0.075, greenDark, 12), sx * 0.075, -0.4 + r * 0.1, 0.25).scale.set(1, 0.8, 0.45); // six-pack
    // The tank: a cropped black shell over the chest, a ripped hem (jagged strips), thick straps.
    const tankProf = [[0.49, -0.05], [0.56, 0.12], [0.61, 0.26], [0.59, 0.36], [0.45, 0.44], [0.0, 0.47]].map(([r, y]) => new THREE.Vector2(r + 0.012, y));
    add(body, new THREE.Mesh(new THREE.LatheGeometry(tankProf, 36), tank), 0, 0, 0).scale.z = 0.68;
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, rip = add(body, box(0.09, 0.06 + 0.08 * fixed(k, 2), 0.02, tank), Math.sin(a) * 0.5, -0.07 - 0.03 * fixed(k, 3), Math.cos(a) * 0.34); rip.rotation.y = a; rip.rotation.z = (fixed(k, 4) - 0.5) * 0.5; }
    for (const sx of [-1, 1]) add(body, box(0.1, 0.24, 0.32, tank), sx * 0.27, 0.42, 0).rotation.z = sx * 0.2;
    // The neck (thick, with traps) and the head.
    add(body, cyl(0.17, 0.22, 0.24, green, 18), 0, 0.53, 0.01);
    for (const sx of [-1, 1]) add(body, ball(0.17, green, 14), sx * 0.2, 0.47, -0.03).scale.set(1.2, 0.6, 0.9);
    const head = new THREE.Group(); head.position.set(0, 0.86, 0.03); body.add(head);
    add(head, ball(0.28, green, 30), 0, 0, 0).scale.set(0.88, 1.06, 0.96);
    add(head, ball(0.17, green, 18), 0, -0.13, 0.1).scale.set(1.15, 0.85, 1); // jaw
    for (const sx of [-1, 1]) add(head, ball(0.06, green, 12), sx * 0.25, -0.01, -0.01).scale.set(0.45, 1, 0.8); // ears
    for (const sx of [-1, 1]) { const hoop = add(head, torus(0.04, 0.006, mat(0xffd166, { shininess: 200, specular: 0xffffff }), Math.PI * 2, 6, 18), sx * 0.27, -0.1, 0.0); hoop.rotation.y = Math.PI / 2; }
    const E = eyes(head, { x: 0.095, y: 0.04, z: 0.235, r: 0.046, iris: 0x7a2fd0, skin: green, lashes: true });
    for (const sx of [-1, 1]) { const b = add(head, box(0.12, 0.03, 0.035, hair), sx * 0.1, 0.12, 0.25); b.rotation.z = sx * 0.28; } // fierce brows
    add(head, cone(0.04, 0.1, green, 10), 0, -0.02, 0.28).rotation.x = Math.PI / 2;
    // The grin: a big toothy smile, darker green lips.
    const mouth = add(head, new THREE.Mesh(new THREE.SphereGeometry(0.085, 18, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), mat(0x2a0e12)), 0, -0.13, 0.26); mouth.scale.set(1.2, 0.6, 0.5);
    add(head, box(0.14, 0.03, 0.02, mat(0xffffff, { shininess: 140 })), 0, -0.14, 0.3);
    const lip = add(head, torus(0.09, 0.013, lipM, Math.PI, 6, 20), 0, -0.13, 0.29); lip.rotation.z = Math.PI; lip.scale.set(1.05, 0.55, 1);
    // Hair: a smooth cap swept back to a HIGH PONYTAIL with a pink scrunchie; the tail swings in a chain of segments.
    const cap = add(head, new THREE.Mesh(new THREE.SphereGeometry(0.3, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), hair), 0, 0.05, -0.03); cap.scale.set(0.93, 1.05, 1.04); cap.rotation.x = -0.42; // swept back off the forehead
    for (const sx of [-1, 1]) add(head, ball(0.12, hair, 14), sx * 0.2, 0.05, -0.08).scale.set(0.45, 0.9, 1.1);
    const tail = new THREE.Group(); tail.position.set(0, 0.33, -0.16); head.add(tail);
    add(tail, torus(0.06, 0.025, pink, Math.PI * 2, 8, 18), 0, 0, 0).rotation.x = Math.PI / 2 - 0.5;
    const segs = []; let parent = tail;
    for (let k = 0; k < 6; k++) { const s = new THREE.Group(); s.position.set(0, k ? -0.11 : 0.02, k ? -0.02 : -0.03); parent.add(s); add(s, ball(0.075 - k * 0.006, hair, 14), 0, -0.05, 0).scale.set(1, 1.6, 0.9); segs.push(s); parent = s; }
    // The arms: huge -- deltoid, biceps (a separate ball that swells in the flex), forearm, a big fist, pink wraps.
    const arm = sx => {
      const sh = new THREE.Group(); sh.position.set(sx * 0.62, 0.3, 0); body.add(sh);
      add(sh, ball(0.21, green, 20), 0, 0, 0).scale.set(1, 0.95, 0.9);
      add(sh, cyl(0.17, 0.15, 0.36, green, 16), 0, -0.2, 0);
      const bi = add(sh, ball(0.15, greenDark, 16), 0, -0.2, 0.07); bi.scale.set(1, 1.3, 0.9);
      const el = new THREE.Group(); el.position.set(0, -0.42, 0); sh.add(el);
      add(el, ball(0.13, green, 14), 0, 0, 0);
      add(el, cyl(0.15, 0.11, 0.38, green, 16), 0, -0.2, 0);
      add(el, cyl(0.12, 0.12, 0.09, pink, 16), 0, -0.36, 0); // wrist wrap
      add(el, torus(0.12, 0.012, mat(0xff8cc8), Math.PI * 2, 6, 18), 0, -0.33, 0).rotation.x = Math.PI / 2;
      const fist = new THREE.Group(); fist.position.set(0, -0.5, 0); el.add(fist);
      add(fist, box(0.2, 0.17, 0.17, green), 0, 0, 0);
      for (let k = 0; k < 4; k++) add(fist, ball(0.042, greenDark, 10), -0.07 + k * 0.047, -0.07, 0.07);
      add(fist, ball(0.05, green, 10), sx * -0.1, 0.0, 0.06).scale.set(0.8, 1.2, 0.8); // thumb
      return { sh, el, bi, fist };
    };
    const L = arm(1), R = arm(-1);
    // THE SMASH: a shockwave ring, dust, and rocks thrown up from the floor on fixed paths.
    const ringM = new THREE.MeshBasicMaterial({ color: 0xc7ff7a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const FLOOR = -1.05; // where her fists land (the pop-up shows her from the knees up)
    const ring = add(root, torus(0.7, 0.05, ringM, Math.PI * 2, 6, 40), 0, FLOOR, 0.6); ring.rotation.x = Math.PI / 2;
    const crack = add(root, new THREE.Mesh(new THREE.CircleGeometry(0.75, 9), new THREE.MeshBasicMaterial({ color: 0x1a1410, transparent: true, opacity: 0, depthWrite: false })), 0, FLOOR - 0.01, 0.6); crack.rotation.x = -Math.PI / 2;
    const rocks = Array.from({ length: 14 }, (_, k) => { const r = add(root, new THREE.Mesh(new THREE.IcosahedronGeometry(0.05 + 0.06 * fixed(k, 1), 0), rockM), 0, -9, 0); return { r, a: fixed(k, 2) * Math.PI * 2, v: 1.6 + 1.6 * fixed(k, 3), up: 3 + 2.5 * fixed(k, 4), s: fixed(k, 5) * 10 - 5 }; });
    const dust = points(70, 0.35, 0xb9b0a0, MAPS.glow, THREE.NormalBlending); root.add(dust);
    const pow = add(root, new THREE.Sprite(new THREE.SpriteMaterial({ map: doc ? MAPS.glint() : null, color: 0xd9ff9a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })), 0, FLOOR + 0.2, 0.9);
    // A green power aura that breathes round her.
    const aura = points(80, 0.2, 0x9dff5a, MAPS.glow); root.add(aura);
    return { tick(t) {
      E.blink(t);
      // Heavy breathing, shoulders rolling.
      const br = Math.sin(t * 2.2);
      torso.scale.set(1 + br * 0.012, 1, 0.66 + br * 0.012); head.rotation.y = Math.sin(t * 0.6) * 0.12;
      // The cycle, 3.75 s: fists up over her head (0.05-0.3), SMASH down (0.3-0.38), hold the crouch, then the
      // double-biceps flex (0.58-0.92).
      const P = 3.75, p = (t % P) / P;
      const up = window4(p, 0.05, 0.28, 0.3, 0.3001), down = p >= 0.3 && p < 0.58 ? 1 - ease((p - 0.48) / 0.1) : 0, flex = window4(p, 0.58, 0.66, 0.86, 0.95);
      for (const [A, sx] of [[L, 1], [R, -1]]) {
        A.sh.rotation.z = sx * (0.25 + up * 2.3 + flex * 1.2); A.sh.rotation.x = -down * 1.1 - up * 0.15;
        A.el.rotation.z = sx * (up * 0.5 + flex * 1.75); A.el.rotation.x = -down * 0.6;
        A.bi.scale.set(1 + flex * 0.35, 1.3 + flex * 0.25, 0.9 + flex * 0.35);
      }
      body.position.y = -down * 0.22 + up * 0.04; body.rotation.x = down * 0.28; head.rotation.x = -down * 0.15 - flex * 0.1;
      // The ponytail: swings with the smash and settles; sways otherwise.
      const kick = p >= 0.3 ? Math.exp(-(p - 0.3) * P * 3) * Math.sin((p - 0.3) * P * 14) : 0;
      segs.forEach((s, k) => { s.rotation.x = 0.35 + Math.sin(t * 2.4 - k * 0.6) * 0.08 + kick * 0.5 - up * 0.3; s.rotation.z = Math.sin(t * 1.7 - k * 0.5) * 0.12; });
      // The impact.
      const hit = p >= 0.3 ? (p - 0.3) * P : -1;
      ringM.opacity = hit >= 0 && hit < 0.7 ? 0.9 * (1 - hit / 0.7) : 0; ring.scale.setScalar(hit >= 0 ? 0.5 + hit * 4 : 0.5);
      crack.material.opacity = hit >= 0 && hit < 2 ? 0.65 * (1 - hit / 2) : 0;
      pow.material.opacity = hit >= 0 && hit < 0.25 ? 1 - hit / 0.25 : 0; pow.scale.setScalar(0.6 + hit * 5);
      root.position.x = hit >= 0 && hit < 0.35 ? Math.sin(hit * 90) * 0.05 * (1 - hit / 0.35) : 0;
      for (const o of rocks) { if (hit < 0 || hit > 1.2) { o.r.position.y = -9; continue; } o.r.position.set(Math.cos(o.a) * o.v * hit * 0.6, FLOOR + o.up * hit - 4.9 * hit * hit, 0.6 + Math.sin(o.a) * o.v * hit * 0.35); o.r.rotation.set(o.s * hit, o.s * hit * 0.7, 0); }
      const dp = dust.geometry.attributes.position;
      for (let k = 0; k < dp.count; k++) { if (hit < 0 || hit > 1.6) { dp.setXYZ(k, 0, -9, 0); continue; } const a = fixed(k, 1) * Math.PI * 2, r = (0.3 + 1.2 * fixed(k, 2)) * Math.min(1, hit * 2.5); dp.setXYZ(k, Math.cos(a) * r, FLOOR + hit * (0.2 + 0.5 * fixed(k, 3)), 0.6 + Math.sin(a) * r * 0.5); }
      dp.needsUpdate = true; dust.material.opacity = hit >= 0 ? Math.max(0, 0.6 * (1 - hit / 1.6)) : 0;
      const ap = aura.geometry.attributes.position;
      for (let k = 0; k < ap.count; k++) { const life = (t * (0.15 + 0.2 * fixed(k, 4)) + fixed(k, 5)) % 1, a = fixed(k, 6) * Math.PI * 2 + life * 2 + t * 0.4, r = 0.65 + 0.45 * fixed(k, 7); ap.setXYZ(k, Math.cos(a) * r, -1.45 + life * 3.1, Math.sin(a) * r * 0.55); }
      ap.needsUpdate = true; aura.material.opacity = 0.35 + 0.35 * flex + 0.3 * up;
    } };
  },

  prettyhippie(root) {
    // PRETTYHIPPIE: long wavy auburn hair under a flower crown, rose-tinted round shades, a tie-dye maxi dress, a
    // fringed suede vest, a silver peace-sign pendant, bangles; sandals.
    const skin = mat(0xf1c6a6, { shininess: 24, specular: 0x332222, map: doc ? MAPS.skin() : null });
    const hair = mat(0x9a3f1e, { shininess: 45, specular: 0x664433, map: doc ? MAPS.hair() : null });
    const dress = mat(0xffffff, { shininess: 18, map: doc ? MAPS.tiedye() : null, side: THREE.DoubleSide }), suede = mat(0xa66a3a, { shininess: 8, map: doc ? MAPS.suede() : null });
    const silver = mat(0xdfe4ea, { shininess: 230, specular: 0xffffff }), gold = mat(0xe9b949, { shininess: 200, specular: 0xffffff }), sandal = mat(0x7a4a24, { shininess: 20 });
    const body = new THREE.Group(); root.add(body);
    // The dress: a long flared lathe from the bust to the ankles, a gentle wave in the hem.
    const ys = [-1.42, -1.2, -0.95, -0.7, -0.45, -0.2, 0.0, 0.15, 0.3, 0.42], rs = [0.62, 0.56, 0.5, 0.45, 0.4, 0.35, 0.33, 0.38, 0.4, 0.3];
    const skirt = add(body, new THREE.Mesh(new THREE.LatheGeometry(ys.map((y, j) => new THREE.Vector2(rs[j], y)), 44), dress), 0, 0, 0); skirt.scale.z = 0.7;
    const hem = skirt.geometry.attributes.position, hem0 = hem.array.slice();
    add(body, torus(0.33, 0.02, suede, Math.PI * 2, 6, 30), 0, 0.0, 0).scale.set(1, 0.7, 1); // a woven belt
    add(body, torus(0.33, 0.02, suede, Math.PI * 2, 6, 30), 0, 0.0, 0).rotation.x = Math.PI / 2;
    // Feet: sandals peeking out.
    for (const sx of [-1, 1]) { add(body, ball(0.08, skin, 12), sx * 0.15, -1.45, 0.25).scale.set(0.9, 0.5, 1.5); add(body, box(0.14, 0.03, 0.26, sandal), sx * 0.15, -1.49, 0.24); add(body, torus(0.06, 0.012, sandal, Math.PI, 6, 12), sx * 0.15, -1.45, 0.3).rotation.y = Math.PI / 2; }
    // The fringe vest: two front panels and the fringe strips that swing.
    const fringe = [];
    for (const sx of [-1, 1]) {
      const pnl = add(body, box(0.22, 0.48, 0.03, suede), sx * 0.2, 0.18, 0.27); pnl.rotation.y = sx * 0.35; pnl.rotation.z = sx * 0.05;
      for (let k = 0; k < 7; k++) { const f = new THREE.Group(); f.position.set(sx * (0.11 + k * 0.03), -0.07, 0.3 - k * 0.012); body.add(f); add(f, box(0.012, 0.2, 0.008, suede), 0, -0.1, 0); fringe.push({ f, k, sx }); }
    }
    // The bust and shoulders (the dress's top), the neck.
    add(body, ball(0.3, dress, 20), 0, 0.32, 0.02).scale.set(1.15, 0.6, 0.75);
    add(body, cyl(0.075, 0.085, 0.18, skin, 14), 0, 0.5, 0.01);
    // The necklace: beads and the peace-sign pendant.
    for (let k = 0; k < 15; k++) { const a = Math.PI * (0.12 + 0.76 * k / 14); add(body, ball(0.014, k % 3 ? mat(0x06d6a0, { shininess: 120 }) : mat(0xff9f1c, { shininess: 120 }), 6), Math.cos(a) * 0.13, 0.42 - Math.sin(a) * 0.14, 0.2 + Math.sin(a) * 0.06); }
    const pendant = new THREE.Group(); pendant.position.set(0, 0.26, 0.29); body.add(pendant);
    add(pendant, torus(0.05, 0.008, silver, Math.PI * 2, 6, 24), 0, 0, 0);
    add(pendant, box(0.008, 0.1, 0.008, silver), 0, 0, 0);
    for (const sx of [-1, 1]) { const b = add(pendant, box(0.008, 0.055, 0.008, silver), sx * 0.018, -0.022, 0); b.rotation.z = sx * 0.78; }
    // The head: a softer face, rosy cheeks, lashes, a smile.
    const head = new THREE.Group(); head.position.set(0, 0.76, 0.03); body.add(head);
    add(head, ball(0.24, skin, 30), 0, 0, 0).scale.set(0.86, 1.06, 0.94);
    add(head, ball(0.14, skin, 18), 0, -0.11, 0.08).scale.set(1.1, 0.85, 1);
    const E = eyes(head, { x: 0.085, y: 0.04, z: 0.2, r: 0.04, iris: 0x3c8a4a, skin, lashes: true });
    for (const sx of [-1, 1]) { const b = add(head, box(0.09, 0.016, 0.02, hair), sx * 0.085, 0.11, 0.215); b.rotation.z = sx * -0.15; add(head, new THREE.Mesh(new THREE.CircleGeometry(0.04, 16), new THREE.MeshBasicMaterial({ color: 0xff6f91, transparent: true, opacity: 0.35, depthWrite: false })), sx * 0.13, -0.04, 0.2).rotation.y = sx * 0.5; }
    add(head, cone(0.032, 0.08, skin, 10), 0, -0.01, 0.24).rotation.x = Math.PI / 2;
    const smile = add(head, torus(0.055, 0.012, mat(0xc4485e, { shininess: 90 }), Math.PI, 6, 18), 0, -0.1, 0.215); smile.rotation.z = Math.PI; smile.scale.set(1, 0.6, 1);
    add(head, ball(0.03, mat(0xc4485e, { shininess: 90 }), 10), 0, -0.125, 0.215).scale.set(1.4, 0.5, 0.5);
    // Round rose-tinted shades, gold wire frames.
    const shades = new THREE.Group(); shades.position.set(0, 0.04, 0.235); head.add(shades);
    const lens = new THREE.MeshPhongMaterial({ color: 0xff7aa8, transparent: true, opacity: 0.55, shininess: 300, specular: 0xffffff });
    for (const sx of [-1, 1]) { add(shades, torus(0.055, 0.006, gold, Math.PI * 2, 6, 24), sx * 0.085, 0, 0); add(shades, new THREE.Mesh(new THREE.CircleGeometry(0.052, 24), lens), sx * 0.085, 0, 0.002); const arm = add(shades, box(0.006, 0.006, 0.2, gold), sx * 0.142, 0.005, -0.1); arm.rotation.y = sx * 0.12; }
    add(shades, torus(0.02, 0.005, gold, Math.PI, 6, 10), 0, 0.005, 0);
    // The hair: a crown over the scalp, then long waves down the back and over the shoulders (chains of soft
    // segments that sway on their own beat).
    const capH = add(head, new THREE.Mesh(new THREE.SphereGeometry(0.26, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), hair), 0, 0.03, -0.03); capH.scale.set(0.95, 1.05, 1.05); capH.rotation.x = -0.4; // off her face
    const locks = [];
    const lock = (x, z, ry, n, w) => { let p = new THREE.Group(); p.position.set(x, 0.02, z); p.rotation.y = ry; head.add(p); const chain = []; for (let k = 0; k < n; k++) { const s = new THREE.Group(); s.position.set(0, k ? -0.13 : 0, 0); p.add(s); add(s, ball(w * (1 - k * 0.05), hair, 14), 0, -0.07, 0).scale.set(1, 1.5, 0.75); chain.push(s); p = s; } locks.push(chain); };
    for (let k = 0; k < 9; k++) { const a = Math.PI * (1.04 + 0.92 * k / 8); lock(Math.cos(a) * 0.22, Math.sin(a) * 0.18 - 0.04, 0, 8, 0.075); } // round the back
    for (const sx of [-1, 1]) lock(sx * 0.22, 0.0, 0, 7, 0.06); // over the shoulders, framing her face
    // The flower crown: a ring of little five-petal flowers and leaves.
    const crown = new THREE.Group(); crown.position.set(0, 0.17, -0.02); crown.rotation.x = -0.18; head.add(crown);
    const petalCols = [0xff4d6d, 0xffd166, 0xf15bb5, 0xffffff, 0x9b5de5, 0xff9f1c];
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * Math.PI * 2, f = new THREE.Group(); f.position.set(Math.cos(a) * 0.235, 0, Math.sin(a) * 0.245); f.lookAt(Math.cos(a) * 2, 0.4, Math.sin(a) * 2); crown.add(f);
      const pm = mat(petalCols[k % petalCols.length], { shininess: 40 });
      for (let q = 0; q < 5; q++) { const pt = add(f, ball(0.022, pm, 8), Math.cos(q * 1.257) * 0.022, Math.sin(q * 1.257) * 0.022, 0); pt.scale.set(1, 1, 0.4); }
      add(f, ball(0.012, mat(0xffd166), 6), 0, 0, 0.008);
      if (k % 2) add(f, ball(0.02, mat(0x2d9a4a), 6), 0.03, -0.02, -0.01).scale.set(1.6, 0.6, 0.3);
    }
    // The arms: bare, with bell-sleeve caps; bangles. Her right throws a peace sign, her left blows a kiss.
    const arm = sx => {
      const sh = new THREE.Group(); sh.position.set(sx * 0.33, 0.36, 0); body.add(sh);
      add(sh, cone(0.13, 0.24, dress, 16), 0, -0.1, 0).rotation.x = Math.PI;
      add(sh, cyl(0.06, 0.055, 0.3, skin, 12), 0, -0.24, 0);
      const el = new THREE.Group(); el.position.set(0, -0.38, 0); sh.add(el);
      add(el, ball(0.055, skin, 12), 0, 0, 0);
      add(el, cyl(0.055, 0.045, 0.3, skin, 12), 0, -0.15, 0);
      for (let k = 0; k < 3; k++) add(el, torus(0.055, 0.008, [gold, silver, mat(0x06d6a0)][k], Math.PI * 2, 6, 16), 0, -0.24 - k * 0.022, 0).rotation.x = Math.PI / 2;
      const hand = new THREE.Group(); hand.position.set(0, -0.34, 0); el.add(hand);
      add(hand, box(0.08, 0.08, 0.035, skin), 0, -0.02, 0);
      return { sh, el, hand };
    };
    const L = arm(1), R = arm(-1);
    const fingers = (h, peace) => { const out = []; for (let k = 0; k < 4; k++) { const up = peace && (k === 1 || k === 2); const f = add(h, cyl(0.012, 0.011, up ? 0.09 : 0.06, skin, 6), -0.03 + k * 0.02, up ? -0.1 : -0.075, 0); f.rotation.z = up ? (k === 1 ? 0.18 : -0.18) : 0; out.push(f); } add(h, cyl(0.013, 0.012, 0.05, skin, 6), 0.045, -0.02, 0.01).rotation.z = 0.9; return out; };
    fingers(R.hand, true); fingers(L.hand, false);
    // Floating: hearts and blossoms drifting up, a peace sign that glows by her hand, two butterflies.
    const hearts = points(26, 0.16, 0xff5c8a, MAPS.heart, THREE.NormalBlending); root.add(hearts);
    const blossoms = points(30, 0.14, 0xffffff, MAPS.petal, THREE.NormalBlending); root.add(blossoms);
    const kiss = add(root, new THREE.Sprite(spriteMat(MAPS.heart, 0xff2f6d)), 0, 0, 0);
    const peaceGlow = add(R.hand, new THREE.Sprite(spriteMat(MAPS.peace, 0xb9f7ff, { blending: THREE.AdditiveBlending })), 0, -0.05, 0.08); peaceGlow.scale.setScalar(0.3);
    const flies = [0, 1].map(k => { const g = new THREE.Group(); root.add(g); const wm = new THREE.MeshBasicMaterial({ map: doc ? MAPS.wing() : null, transparent: true, side: THREE.DoubleSide, depthWrite: false, color: k ? 0xffffff : 0xbfe3ff }); const wings = [-1, 1].map(s => { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), wm); w.geometry.translate(0.08, 0, 0); w.scale.x = s; g.add(w); return w; }); add(g, cyl(0.008, 0.008, 0.1, mat(0x1b1020), 6), 0, 0, 0); return { g, wings, k }; });
    return { tick(t) {
      E.blink(t);
      // The sway: hips and shoulders in a slow figure-eight, the head tilting, the hem rippling.
      const sw = Math.sin(t * 1.6);
      body.rotation.z = sw * 0.04; body.position.x = sw * 0.04; head.rotation.z = -sw * 0.08 + 0.05; head.rotation.y = Math.sin(t * 0.8) * 0.15;
      for (let i = 0; i < hem.count; i++) { const y = hem0[i * 3 + 1]; if (y > -0.6) continue; const x0 = hem0[i * 3], z0 = hem0[i * 3 + 2], a = Math.atan2(z0, x0), k = (-0.6 - y) / 0.82; const w = 1 + k * 0.06 * Math.sin(a * 6 + t * 3); hem.array[i * 3] = x0 * w; hem.array[i * 3 + 2] = z0 * w; }
      hem.needsUpdate = true;
      for (const chain of locks) chain.forEach((s, k) => { s.rotation.x = 0.06 + Math.sin(t * 1.6 - k * 0.5) * 0.06; s.rotation.z = Math.sin(t * 1.3 - k * 0.45) * (0.05 + k * 0.01) + sw * 0.03; });
      for (const { f, k, sx } of fringe) f.rotation.z = Math.sin(t * 3.2 - k * 0.6) * 0.18 - sx * sw * 0.1;
      // Her cycle, 6 s: the peace sign up and waving (0.05-0.45), then the kiss (0.55-0.9).
      const P = 6, p = (t % P) / P;
      const pz = window4(p, 0.05, 0.13, 0.4, 0.47), wave = Math.sin(t * 9) * 0.18 * pz, ks = window4(p, 0.55, 0.62, 0.72, 0.8);
      R.sh.rotation.set(-pz * 0.3, 0, -0.12 - pz * 2.2); R.el.rotation.set(0, 0, -pz * 0.6 + wave);
      L.sh.rotation.set(-ks * 1.3, 0, 0.12 - ks * 0.55); L.el.rotation.set(-ks * 2.0, 0, 0); // fingertips to her lips
      peaceGlow.material.opacity = pz * (0.6 + 0.4 * Math.sin(t * 6));
      // The kiss: a heart flies from her lips to the camera after the hand comes away.
      const kk = p > 0.7 && p < 0.95 ? (p - 0.7) / 0.25 : -1;
      if (kk >= 0) { kiss.position.set(0.05 + kk * 0.4, 0.75 + kk * 0.3, 0.4 + kk * 2.6); kiss.scale.setScalar(0.12 + kk * 0.6); kiss.material.opacity = kk < 0.8 ? 1 : (1 - kk) / 0.2; } else kiss.material.opacity = 0;
      const hp = hearts.geometry.attributes.position;
      for (let k = 0; k < hp.count; k++) { const life = (t * (0.1 + 0.12 * fixed(k, 1)) + fixed(k, 2)) % 1, a = fixed(k, 3) * Math.PI * 2, r = 0.7 + 0.6 * fixed(k, 4); hp.setXYZ(k, Math.cos(a) * r + Math.sin(t + k) * 0.1, -1.4 + life * 3.2, Math.sin(a) * r * 0.5); }
      hp.needsUpdate = true; hearts.material.opacity = 0.85;
      const bp = blossoms.geometry.attributes.position;
      for (let k = 0; k < bp.count; k++) { const life = (t * (0.08 + 0.1 * fixed(k, 5)) + fixed(k, 6)) % 1, x = (fixed(k, 7) - 0.5) * 2.6; bp.setXYZ(k, x + Math.sin(t * 1.3 + k) * 0.15, 1.6 - life * 3.2, (fixed(k, 8) - 0.3) * 0.9); }
      bp.needsUpdate = true; blossoms.material.opacity = 0.9;
      for (const { g, wings, k } of flies) { const s = t * 0.7 + k * 3.1; g.position.set(Math.sin(s) * 0.9, 0.5 + Math.sin(s * 1.7) * 0.35, 0.3 + Math.cos(s) * 0.4); g.rotation.y = Math.cos(s) * 0.8; const flap = Math.sin(t * 22 + k) * 0.9; wings[0].rotation.y = flap; wings[1].rotation.y = -flap; }
    } };
  },

  squirrel(root) {
    // THE SQUIRREL KNIGHT: a red squirrel in a hooded brown robe over a cream tunic, a rope belt with a pouch; a
    // metal hilt with a glowing green blade; a tail bigger than he is.
    const fur = mat(0xb5612c, { shininess: 12, map: doc ? MAPS.fur() : null }), cream = mat(0xf2dcb8, { shininess: 10, map: doc ? MAPS.fur() : null });
    const robe = mat(0x5a3a22, { shininess: 8, map: doc ? MAPS.weave() : null, side: THREE.DoubleSide }), tunic = mat(0xe8dcc4, { shininess: 8, map: doc ? MAPS.weave() : null });
    const rope = mat(0xc9a86a, { shininess: 10 }), metal = mat(0xb9c1c9, { shininess: 230, specular: 0xffffff }), grip = mat(0x1d1d22, { shininess: 40 }), nose = mat(0x2a1612, { shininess: 160 });
    const body = new THREE.Group(); root.add(body); body.position.y = -0.1;
    // The robe: a long lathe to the floor, open over the tunic, the hood down behind his head.
    const ys = [-1.42, -1.1, -0.8, -0.5, -0.2, 0.05, 0.25, 0.38], rs = [0.6, 0.55, 0.5, 0.47, 0.46, 0.46, 0.38, 0.22];
    add(body, new THREE.Mesh(new THREE.LatheGeometry(ys.map((y, j) => new THREE.Vector2(rs[j], y)), 40, Math.PI * 0.18, Math.PI * 1.64), robe), 0, 0, 0).scale.z = 0.8;
    add(body, new THREE.Mesh(new THREE.LatheGeometry(ys.map((y, j) => new THREE.Vector2(rs[j] * 0.93, y)), 40), tunic), 0, 0, 0).scale.z = 0.76;
    add(body, torus(0.44, 0.03, rope, Math.PI * 2, 6, 30), 0, -0.35, 0).scale.set(1, 1, 0.78); // the rope belt (it lies flat)
    body.children.at(-1).rotation.x = Math.PI / 2;
    add(body, box(0.14, 0.12, 0.06, mat(0x4a2e1a, { shininess: 20 })), 0.22, -0.45, 0.32); // a pouch
    for (const sx of [-1, 1]) add(body, ball(0.1, fur, 12), sx * 0.15, -1.42, 0.28).scale.set(0.9, 0.45, 1.5); // feet
    // The hood, down: a soft fold round the back of the neck.
    add(body, new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.09, 10, 26, Math.PI * 1.3), robe), 0, 0.42, -0.06).rotation.set(Math.PI / 2 - 0.25, 0, Math.PI * 0.85);
    add(body, ball(0.2, robe, 14), 0, 0.3, -0.27).scale.set(1.2, 0.8, 0.6);
    // The head: round, chubby cheeks, a cream muzzle, a shiny nose, buck teeth, tall tufted ears, big eyes.
    const head = new THREE.Group(); head.position.set(0, 0.74, 0.04); body.add(head);
    add(head, ball(0.34, fur, 30), 0, 0, 0).scale.set(1, 0.95, 0.92);
    for (const sx of [-1, 1]) add(head, ball(0.15, cream, 18), sx * 0.13, -0.12, 0.19).scale.set(1, 0.85, 0.8); // cheeks
    add(head, ball(0.12, cream, 16), 0, -0.1, 0.26).scale.set(1.1, 0.8, 0.9); // muzzle
    add(head, ball(0.04, nose, 12), 0, -0.04, 0.37).scale.set(1.3, 0.9, 0.9);
    for (const sx of [-1, 1]) add(head, box(0.035, 0.06, 0.02, mat(0xfffaf0, { shininess: 140 })), sx * 0.02, -0.2, 0.33);
    const E = eyes(head, { x: 0.13, y: 0.06, z: 0.26, r: 0.07, iris: 0x2a160c, skin: fur });
    for (const sx of [-1, 1]) {
      const ear = new THREE.Group(); ear.position.set(sx * 0.2, 0.27, -0.02); ear.rotation.z = sx * -0.25; head.add(ear);
      add(ear, cone(0.09, 0.24, fur, 12), 0, 0.1, 0).scale.set(1, 1, 0.5);
      add(ear, cone(0.055, 0.16, mat(0xe7a58a, { shininess: 20 }), 10), 0, 0.08, 0.03).scale.set(1, 1, 0.3);
      for (let k = 0; k < 4; k++) { const tuft = add(ear, cone(0.02, 0.12, fur, 6), (k - 1.5) * 0.015, 0.25, 0); tuft.rotation.z = (k - 1.5) * 0.25; }
    }
    // The tail: a big S-curve of fur puffs behind him, swaying.
    const tail = new THREE.Group(); tail.position.set(0, -1.05, -0.4); body.add(tail);
    const tailSegs = []; let tp = tail;
    for (let k = 0; k < 9; k++) { const s = new THREE.Group(); s.position.set(0, k ? 0.24 : 0, k ? -0.03 : 0); tp.add(s); add(s, ball(0.2 + Math.sin(k / 8 * Math.PI) * 0.12, fur, 18), 0, 0.12, 0).scale.set(1, 1.2, 0.9); tailSegs.push(s); tp = s; }
    // The arms: robe sleeves (wide cones), furry paws. His right holds the hilt; his left floats the acorn.
    const arm = sx => {
      const sh = new THREE.Group(); sh.position.set(sx * 0.4, 0.22, 0.02); body.add(sh);
      add(sh, cone(0.15, 0.5, robe, 16), 0, -0.24, 0).rotation.x = Math.PI;
      const paw = new THREE.Group(); paw.position.set(0, -0.52, 0); sh.add(paw);
      add(paw, ball(0.075, fur, 12), 0, 0, 0).scale.set(1, 1.1, 0.9);
      for (let k = 0; k < 3; k++) add(paw, ball(0.022, fur, 8), -0.03 + k * 0.03, -0.07, 0.03);
      return { sh, paw };
    };
    const L = arm(1), R = arm(-1);
    // The blade: a ribbed metal hilt, and a glowing core with a soft halo and a light that colours him green.
    const hilt = new THREE.Group(); hilt.position.set(0, -0.08, 0.04); R.paw.add(hilt);
    add(hilt, cyl(0.03, 0.03, 0.26, metal, 14), 0, 0, 0);
    for (let k = 0; k < 5; k++) add(hilt, cyl(0.034, 0.034, 0.018, grip, 14), 0, -0.08 + k * 0.035, 0);
    add(hilt, cyl(0.038, 0.032, 0.04, metal, 14), 0, 0.14, 0);
    const blade = new THREE.Group(); blade.position.set(0, 0.16, 0); hilt.add(blade);
    const core = add(blade, cyl(0.022, 0.022, 1, new THREE.MeshBasicMaterial({ color: 0xeaffef }), 12), 0, 0.5, 0);
    const halo = add(blade, cyl(0.06, 0.06, 1.04, new THREE.MeshBasicMaterial({ color: 0x3dff6a, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }), 14), 0, 0.5, 0);
    const halo2 = add(blade, cyl(0.12, 0.12, 1.1, new THREE.MeshBasicMaterial({ color: 0x1aff4a, transparent: true, opacity: 0.15, depthWrite: false, blending: THREE.AdditiveBlending }), 14), 0, 0.5, 0);
    const glow = new THREE.PointLight(0x3dff6a, 0, 3.5); glow.position.set(0, 0.5, 0); blade.add(glow);
    const trail = points(40, 0.12, 0x7dff9a, MAPS.glow); root.add(trail);
    // THE ACORN, floating over his left paw, with a swirl of motes round it.
    const acorn = new THREE.Group(); root.add(acorn);
    add(acorn, ball(0.09, mat(0xb37a3c, { shininess: 90 }), 16), 0, 0, 0).scale.set(1, 1.25, 1);
    add(acorn, new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), mat(0x6b4524, { shininess: 10, map: doc ? MAPS.weave() : null })), 0, 0.04, 0);
    add(acorn, cyl(0.012, 0.016, 0.06, mat(0x4a2e1a), 6), 0, 0.15, 0);
    const motes = points(30, 0.09, 0xc8ffd6, MAPS.glint); root.add(motes);
    let t0 = -1;
    return { mode(name) { if (name === 'play') t0 = -1; }, tick(t) {
      if (t0 < 0) t0 = t; const lt = t - t0;
      E.blink(t);
      // The blade ignites over 0.5 s at the start, and again on every 7.5-second loop.
      const loop = lt % 7.5, on = ease(loop / 0.5);
      blade.scale.set(1, Math.max(0.001, on), 1); glow.intensity = 2.2 * on * (0.9 + 0.1 * Math.sin(t * 30));
      halo.material.opacity = 0.4 + 0.1 * Math.sin(t * 25); halo2.material.opacity = 0.12 + 0.05 * Math.sin(t * 17);
      // The tail sways in an S; the ears twitch now and then; nose wiggle.
      tailSegs.forEach((s, k) => { s.rotation.x = -0.25 + Math.sin(t * 1.8 - k * 0.5) * 0.12 + (k > 5 ? 0.35 : 0); s.rotation.z = Math.sin(t * 1.2 - k * 0.4) * 0.1; });
      head.rotation.y = Math.sin(t * 0.9) * 0.18; head.rotation.z = Math.sin(t * 0.7) * 0.05;
      // The moves: blade raised in a salute (0.08-0.3), a full twirl (0.35-0.55), a guard pose (0.6-0.95).
      const p = loop / 7.5;
      const salute = window4(p, 0.08, 0.14, 0.26, 0.32), twirl = p > 0.35 && p < 0.55 ? (p - 0.35) / 0.2 : -1, guard = window4(p, 0.58, 0.64, 0.92, 0.98);
      R.sh.rotation.set(-0.4 - salute * 1.2 - guard * 0.7, 0, -0.25 - salute * 0.3 + guard * 0.5);
      hilt.rotation.set(salute * 0.3 + guard * 0.5, 0, twirl >= 0 ? ease(twirl) * Math.PI * 4 : -guard * 0.9);
      // The acorn: over the open left paw, bobbing, turning; the paw reaches out to it.
      L.sh.rotation.set(-0.9, 0, 0.35 + Math.sin(t * 1.5) * 0.05);
      acorn.position.set(0.62 + Math.sin(t * 1.1) * 0.05, 0.1 + Math.sin(t * 2.0) * 0.09, 0.75); acorn.rotation.set(Math.sin(t) * 0.4, t * 1.6, 0);
      const mp = motes.geometry.attributes.position;
      for (let k = 0; k < mp.count; k++) { const a = t * (2 + fixed(k, 1) * 2) + k, r = 0.12 + 0.1 * fixed(k, 2); mp.setXYZ(k, acorn.position.x + Math.cos(a) * r, acorn.position.y + (fixed(k, 3) - 0.5) * 0.3 + Math.sin(t * 3 + k) * 0.03, acorn.position.z + Math.sin(a) * r * 0.6); }
      mp.needsUpdate = true; motes.material.opacity = 0.9;
      // The trail: the blade's tip over the last moments of the twirl.
      root.updateMatrixWorld(true); const tip = new THREE.Vector3(0, 1.0, 0); core.localToWorld(tip.set(0, 0.5, 0)); root.worldToLocal(tip);
      const tr = trail.geometry.attributes.position;
      for (let k = tr.count - 1; k > 0; k--) tr.setXYZ(k, tr.getX(k - 1), tr.getY(k - 1), tr.getZ(k - 1));
      tr.setXYZ(0, tip.x, tip.y, tip.z); tr.needsUpdate = true; trail.material.opacity = twirl >= 0 ? 0.9 : Math.max(0, trail.material.opacity - 0.05);
    } };
  },
};
