// Outfits for a character that carries its own wardrobe (store, 2026-12-30: Codex's "Seattle Collection" pack for
// Shawn's avatar). That VRM has every cap, top and hand piece built in, switched with custom expressions:
//   hat   CapMariners, CapSeahawks, CapKraken, CapSonics, NoHat   (none of them = the Mana cap)
//   top   Griffey24, Lynch24, Kraken                               (none = the hoodie)
//   left  Gauntlet (none = the plain left hand); right Mic (with the closed grip hand; none = the plain right hand)
// On top of the official jerseys, "Mana" versions of each (store: "re skin the jerseys to be mana pocket with logo and
// WARNER on the back. Number 24 still. Swap logo for mana pocket logo. Keep team colors. Also keep the official ones"):
// the same jersey with its logo patches swapped for the Mana Pocket patch and WARNER over the 24, drawn here at load.
// The team-logo pictures stay inside the host's own uploaded file; nothing team-made is in this repo.
//
// It also hides a built-in part while a real prop takes its place (props.mjs): every built-in cap while the real hat is
// in use, and the built-in mic (keeping the closed grip hand) while the real mic is in the right hand.
import * as THREE from '../../assets/vendor/three-0.160.0.module.min.js';
import { cleanLook, allGear } from './props-config.mjs';

const CAPS = ['CapMariners', 'CapSeahawks', 'CapKraken', 'CapSonics'];
const ALL_CAPS = ['CapMana', ...CAPS];
const TOPS = ['Griffey24', 'Lynch24', 'Kraken'];
const SWITCHES = [...CAPS, 'NoHat', ...TOPS, 'Gauntlet', 'Mic'];
// The Mana versions: which jersey, which patches change, and the lettering's colours (each team's own).
export const MANA_TOPS = {
  'Mana-Mariners': { base: 'Griffey24', logo: ['Mariners', 'Ms'], name: 'Jr', fill: '#0c2c56', line: '#005c5c', arch: true },
  'Mana-Seahawks': { base: 'Lynch24', logo: ['Seattle'], word: 'Club', name: 'Beast', fill: '#f4f6fa', line: '#a5acaf', arch: false },
  'Mana-Kraken': { base: 'Kraken', logo: ['Sea', 'Anchor'], name: null, fill: '#99d9d9', line: '#001628', arch: false, back: 'Griffey24', lift: 0.03 },
};

// Which of these parts a character has (an empty list for any other character).
export function outfitParts(rig) {
  const names = new Set(Object.keys(rig?.vrm?.expressionManager?.expressionMap || {}));
  return SWITCHES.filter(n => names.has(n));
}
export const hasWardrobe = rig => outfitParts(rig).length > 0;
// What the real props are doing that changes the outfit. seat: that host's props settings (null when props are off);
// state: the props wire list ([id, mode, ...]).
export function liveLook(seat, gear, state) {
  const made = id => !!id && allGear(gear).find(g => g.id === id.split(':')[0])?.fit === 'rig';
  return {
    hatProp: !!seat?.hat,
    gloveLeft: made(seat?.glove) && (state || []).some(e => e[0] === 'glove' && e[1] === 'L'),
    micInRight: made(seat?.mic) && (state || []).some(e => e[0] === 'mic' && e[1] === 'R'),
  };
}

// ── the Mana Pocket art, drawn onto canvases the size of the patches it replaces ──
const LOGO_URL = new URL('../../assets/mana-pocket-label-logo.png', import.meta.url).href;
let logoImg = null;
function logo() {
  if (!logoImg) {
    logoImg = new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = rej; im.src = LOGO_URL; });
  }
  return logoImg;
}
function canvasLike(img, fallbackW = 512, fallbackH = 512) {
  const c = document.createElement('canvas'); c.width = img?.width || fallbackW; c.height = img?.height || fallbackH; return c;
}
function patchTexture(old, draw) {
  const c = canvasLike(old?.image); draw(c.getContext('2d'), c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = old ? old.flipY : false;
  if (old) { t.wrapS = old.wrapS; t.wrapT = old.wrapT; t.anisotropy = old.anisotropy; }
  return t;
}
const FONT = (px) => '900 ' + px + 'px "Oswald", "Bebas Neue", "Arial Narrow", Impact, "Roboto Condensed", sans-serif';
export function drawLogo(g, w, h, im, fill = 0.9) {
  g.clearRect(0, 0, w, h);
  const s = Math.min((w * fill) / im.width, (h * fill) / im.height), dw = im.width * s, dh = im.height * s;
  g.drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh);
}
// Lettering like a jersey name bar: spaced capitals with an outline, arched for the Mariners-style one.
export function drawName(g, w, h, text, { fill, line, arch }) {
  g.clearRect(0, 0, w, h);
  let px = Math.floor(h * (arch ? 0.62 : 0.8));
  g.font = FONT(px); g.textBaseline = 'middle'; g.textAlign = 'center';
  const gap = px * 0.18, widths = [...text].map(ch => g.measureText(ch).width), total = widths.reduce((a, b) => a + b, 0) + gap * (text.length - 1);
  const k = Math.min(1, (w * 0.92) / total); px = Math.floor(px * k); g.font = FONT(px);
  const ws = [...text].map(ch => g.measureText(ch).width), tw = ws.reduce((a, b) => a + b, 0) + gap * k * (text.length - 1);
  let x = (w - tw) / 2;
  [...text].forEach((ch, i) => {
    const cx = x + ws[i] / 2, t = (cx - w / 2) / (w / 2), y = h / 2 + (arch ? t * t * h * 0.22 : 0), rot = arch ? t * 0.12 : 0;
    g.save(); g.translate(cx, y); g.rotate(rot);
    g.lineJoin = 'round'; g.lineWidth = Math.max(2, px * 0.09); g.strokeStyle = line; g.strokeText(ch, 0, 0);
    g.fillStyle = fill; g.fillText(ch, 0, 0); g.restore();
    x += ws[i] + gap * k;
  });
}
export function drawNumber(g, w, h, text, { fill, line }) {
  g.clearRect(0, 0, w, h);
  const px = Math.floor(h * 0.9); g.font = FONT(px); g.textBaseline = 'middle'; g.textAlign = 'center';
  g.lineJoin = 'round'; g.lineWidth = Math.max(3, px * 0.06); g.strokeStyle = line; g.strokeText(text, w / 2, h / 2);
  g.fillStyle = fill; g.fillText(text, w / 2, h / 2);
}

// The materials of one part (VRM material names read "<Part> • <Patch>").
function partMaterials(root, part) {
  const out = new Map();
  root.traverse(o => { if (!o.isMesh) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { const [p, patch] = String(m?.name || '').split(' • '); if (p === part && patch) out.set(patch, m); } });
  return out;
}
function partMeshes(root, part, patch = null) {
  const out = [];
  root.traverse(o => { if (o.isMesh && (Array.isArray(o.material) ? o.material : [o.material]).some(m => { const [p, q] = String(m?.name || '').split(' • '); return p === part && (!patch || q === patch); })) out.push(o); });
  return out;
}

export class Outfit {
  constructor(rig) {
    this.rig = rig; this.parts = new Set(outfitParts(rig)); this.key = ''; this.orig = new Map(); this.made = new Map(); this.extra = [];
  }
  get usable() { return this.parts.size > 0; }
  // look: { hat, top, left, right } from the room (props-config.mjs LOOK_OPTIONS; '' = the character's own);
  // live: { hatProp: the real hat is in use, gloveLeft: a real glove made for this avatar is on the left hand,
  //         micInRight: the real mic is in the right hand }.
  apply(look = {}, live = {}) {
    if (!this.usable) return;
    const l = cleanLook(look), key = JSON.stringify([l, !!live.hatProp, !!live.gloveLeft, !!live.micInRight]);
    if (key === this.key) return; this.key = key;
    const em = this.rig.vrm.expressionManager, on = new Set();
    if (CAPS.includes(l.hat)) on.add(l.hat); else if (l.hat === 'NoHat') on.add('NoHat');
    const mana = MANA_TOPS[l.top], top = mana ? mana.base : l.top;
    if (TOPS.includes(top)) on.add(top);
    if (l.left === 'Gauntlet') on.add('Gauntlet');
    if (l.right === 'Mic' || live.micInRight) on.add('Mic');
    for (const n of this.parts) em.setValue(n, on.has(n) ? 1 : 0);
    const root = this.rig.root;
    // A real hat in use: no built-in cap at all. The real mic in hand: the closed grip stays, the built-in mic goes.
    for (const c of ALL_CAPS) for (const o of partMeshes(root, c)) o.visible = !live.hatProp;
    for (const o of partMeshes(root, 'Mic')) o.visible = !live.micInRight;
    // The real gauntlet covers the hand: the plain left hand and the built-in gauntlet both go.
    for (const o of [...partMeshes(root, 'HandL'), ...partMeshes(root, 'Gauntlet')]) o.visible = !live.gloveLeft;
    this.dress(mana || null);
  }
  // Swap the jersey's patches for the Mana Pocket art (or put the originals back).
  dress(mana) {
    const root = this.rig.root;
    for (const [m, map] of this.orig) { m.map = map; m.needsUpdate = true; }
    this.orig.clear();
    for (const o of this.extra) o.visible = false;
    this.want = mana;
    if (!mana) return;
    const mats = partMaterials(root, mana.base);
    const swap = (patch, make) => {
      const m = mats.get(patch); if (!m) return;
      const id = mana.base + '/' + patch;
      if (!this.made.has(id)) this.made.set(id, make(m.map));
      this.orig.set(m, m.map); m.map = this.made.get(id); m.needsUpdate = true;
    };
    logo().then(im => {
      if (this.want !== mana) return;
      for (const p of mana.logo) swap(p, old => patchTexture(old, (g, w, h) => drawLogo(g, w, h, im)));
    }).catch(() => { /* the logo didn't load: the lettering still changes */ });
    // A wordmark strip too thin for the logo picture: the shop name in the same lettering.
    if (mana.word) swap(mana.word, old => patchTexture(old, (g, w, h) => drawName(g, w, h, 'THE MANA POCKET', { ...mana, line: mana.fill })));
    if (mana.name) swap(mana.name, old => patchTexture(old, (g, w, h) => drawName(g, w, h, 'WARNER', mana)));
    if (mana.back) this.addBack(mana);
  }
  // A jersey with nothing on the back (the Kraken one): borrow the name bar and number placement from another
  // jersey on the same body, with its own lettering in this jersey's colours.
  addBack(mana) {
    const id = 'back/' + mana.base;
    if (!this.made.has(id)) {
      const made = [];
      for (const [patch, text, draw] of [['Jr', 'WARNER', drawName], ['Bs', '24', drawNumber]]) {
        for (const src of partMeshes(this.rig.root, mana.back, patch)) {
          const old = src.material.map, mat = src.material.clone();
          mat.name = mana.base + ' extra • ' + patch; mat.color.setRGB(1, 1, 1); mat.opacity = 1; mat.transparent = false;
          mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -2;
          mat.map = patchTexture(old, (g, w, h) => draw(g, w, h, text, { ...mana, arch: false }));
          // That jersey sits closer to the body: the lettering moves out along the surface to sit on this one.
          const geo = src.geometry.clone(), pos = geo.attributes.position, nor = geo.attributes.normal;
          if (nor) for (let v = 0; v < pos.count; v++) pos.setXYZ(v, pos.getX(v) + nor.getX(v) * (mana.lift || 0), pos.getY(v) + nor.getY(v) * (mana.lift || 0), pos.getZ(v) + nor.getZ(v) * (mana.lift || 0));
          const copy = src.isSkinnedMesh ? new THREE.SkinnedMesh(geo, mat) : new THREE.Mesh(geo, mat);
          if (src.isSkinnedMesh) copy.bind(src.skeleton, src.bindMatrix);
          copy.position.copy(src.position); copy.quaternion.copy(src.quaternion); copy.scale.copy(src.scale);
          copy.frustumCulled = false; copy.renderOrder = 2; src.parent.add(copy); made.push(copy);
        }
      }
      this.made.set(id, made); this.extra.push(...made);
    }
    for (const o of this.made.get(id)) o.visible = true;
  }
}
