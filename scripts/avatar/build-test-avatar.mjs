// Builds assets/avatars/mana-blank.vrm: a blank cartoon test avatar that is ours outright (no outside licence).
// A real VRM 1.0 file -- skinned mesh, full humanoid skeleton (spine, neck, head, eyes, shoulders, arms, every finger
// joint, legs) and face shapes (blinks, the five mouth vowels, happy, angry, sad, surprised) -- so the webcam tracking
// can be tested on a properly rigged character before Shawn's and Champ's own avatars exist.
// Run: node scripts/avatar/build-test-avatar.mjs
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from '../../assets/vendor/three-0.160.0.module.min.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// Test characters: the same body in different colours (P1 and P2 on the stage and the character select).
export const LOOKS = {
  blank: { file: 'mana-blank.vrm', name: 'Mana Pocket Blank', skin: 0xffd2b0, shirt: 0x7c3aed, trim: 0x18ffb4, pants: 0x2a2140, shoe: 0x18c9a0, hair: 0x3b2a20 },
  teal: { file: 'mana-blank-teal.vrm', name: 'Mana Pocket Blank 2', skin: 0xc68a5e, shirt: 0x0fb5a0, trim: 0xffcc00, pants: 0x23314a, shoe: 0xff4fd8, hair: 0xe8b04a },
};

function build(look) {

  // ── skeleton (T-pose, metres; +X = the avatar's left, +Z = facing the viewer, as VRM 1.0 expects) ──
  const FINGERS = { Index: [V(0.095, 0, 0.028), 0.048, 0.03, 0.026], Middle: [V(0.1, 0, 0.005), 0.052, 0.032, 0.027], Ring: [V(0.095, 0, -0.017), 0.048, 0.03, 0.025], Little: [V(0.085, -0.003, -0.037), 0.038, 0.023, 0.022] };
  const SEG = { Thumb: ['Metacarpal', 'Proximal', 'Distal'], Index: ['Proximal', 'Intermediate', 'Distal'], Middle: ['Proximal', 'Intermediate', 'Distal'], Ring: ['Proximal', 'Intermediate', 'Distal'], Little: ['Proximal', 'Intermediate', 'Distal'] };
  const HEAD_C = V(0, 0.15, 0.01), HEAD_R = 0.175; // head ball, relative to the head bone
  const layout = [['hips', null, V(0, 0.84, 0)], ['spine', 'hips', V(0, 0.09, 0)], ['chest', 'spine', V(0, 0.11, 0)], ['upperChest', 'chest', V(0, 0.1, 0)],
    ['neck', 'upperChest', V(0, 0.11, 0)], ['head', 'neck', V(0, 0.07, 0)]];
  const eyeAt = s => HEAD_C.clone().add(V((s === 'left' ? 1 : -1) * 0.36, 0.06, 0.93).normalize().multiplyScalar(HEAD_R - 0.004));
  for (const s of ['left', 'right']) {
    const x = s === 'left' ? 1 : -1;
    layout.push([s + 'Eye', 'head', eyeAt(s)]);
    layout.push([s + 'Shoulder', 'upperChest', V(0.03 * x, 0.07, 0)], [s + 'UpperArm', s + 'Shoulder', V(0.12 * x, 0, 0)], [s + 'LowerArm', s + 'UpperArm', V(0.24 * x, 0, 0)], [s + 'Hand', s + 'LowerArm', V(0.22 * x, 0, 0)]);
    for (const [f, [base, a, b, tip]] of Object.entries(FINGERS)) {
      const n = SEG[f].map(k => s + f + k);
      layout.push([n[0], s + 'Hand', V(base.x * x, base.y, base.z)], [n[1], n[0], V(a * x, 0, 0)], [n[2], n[1], V(b * x, 0, 0)], [s + f + 'Tip', n[2], V(tip * x, 0, 0)]);
    }
    const t = SEG.Thumb.map(k => s + 'Thumb' + k);
    layout.push([t[0], s + 'Hand', V(0.025 * x, -0.014, 0.028)], [t[1], t[0], V(0.034 * x, 0, 0.03)], [t[2], t[1], V(0.027 * x, 0, 0.02)], [s + 'ThumbTip', t[2], V(0.022 * x, 0, 0.014)]);
    layout.push([s + 'UpperLeg', 'hips', V(0.09 * x, -0.05, 0)], [s + 'LowerLeg', s + 'UpperLeg', V(0, -0.37, 0)], [s + 'Foot', s + 'LowerLeg', V(0, -0.35, 0)], [s + 'Toes', s + 'Foot', V(0, -0.04, 0.1)]);
  }
  const boneIndex = {}, world = {};
  layout.forEach(([name, parent, off], i) => { boneIndex[name] = i; world[name] = parent ? world[parent].clone().add(off) : off.clone(); });
  const W = n => world[n].clone();

  // ── colours (sRGB hex -> the linear values glTF vertex colours use) ──
  const col = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
  const SKIN = col(look.skin), SHIRT = col(look.shirt), TRIM = col(look.trim), PANTS = col(look.pants), SHOE = col(look.shoe), HAIR = col(look.hair), DARK = col(0x1a0f14), WHITE = col(0xffffff), MOUTH = col(0x5a1424), BLUSH = col(0xff9aa8);

  // ── parts: local geometry + a matrix into place + skin weights (+ face shapes on head parts) ──
  const parts = { body: [], head: [] };
  function part(mesh, geo, matrix, color, weights, morphs = {}) { parts[mesh].push({ geo, matrix, color, weights, morphs }); }
  const rigid = bone => () => [[bone, 1]];
  // A capsule from a to b. Near each end it blends half-and-half into the neighbouring bone, so joints bend smoothly.
  function capsule(mesh, a, b, r, color, bone, prev = null, next = null, squash = 1) {
    const d = b.clone().sub(a), len = d.length(), dir = d.clone().normalize();
    const geo = new THREE.CapsuleGeometry(r, Math.max(0.001, len), 6, 16);
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir), V(1, 1, squash));
    part(mesh, geo, m, color, p => {
      const t = p.clone().sub(a).dot(dir) / len, w = [[bone, 1]];
      if (next && t > 0.75) w.push([next, Math.min(0.5, (t - 0.75) / 0.25 * 0.5)]);
      if (prev && t < 0.25) w.push([prev, Math.min(0.5, (0.25 - t) / 0.25 * 0.5)]);
      return w;
    });
  }
  const sphereAt = (mesh, c, r, color, weights, scale = V(1, 1, 1), seg = [24, 16]) =>
    part(mesh, new THREE.SphereGeometry(1, ...seg), new THREE.Matrix4().compose(c, new THREE.Quaternion(), scale.clone().multiplyScalar(r)), color, weights);

  // Torso: one chunky body, weighted bone by bone up the spine (blended at each boundary).
  {
    const top = W('neck').y, bottom = W('hips').y - 0.1, ys = [['hips', -9], ['spine', W('spine').y], ['chest', W('chest').y], ['upperChest', W('upperChest').y]];
    const geo = new THREE.CapsuleGeometry(0.155, top - bottom - 0.2, 8, 24);
    const m = new THREE.Matrix4().compose(V(0, (top + bottom) / 2, 0), new THREE.Quaternion(), V(1.05, 1, 0.72));
    part('body', geo, m, p => (p.y < W('hips').y - 0.035 ? PANTS : p.y < W('hips').y - 0.015 ? TRIM : SHIRT), p => {
      const h = 0.04;
      let w = [[ys[0][0], 1]];
      for (let i = 1; i < ys.length; i++) {
        const b = ys[i][1];
        if (p.y >= b + h) w = [[ys[i][0], 1]];
        else if (p.y > b - h) { const k = (p.y - b + h) / (2 * h); w = [[ys[i - 1][0], 1 - k], [ys[i][0], k]]; }
      }
      return w;
    });
    // Belt line / waist in pants colour, a collar in the trim colour.
    part('body', new THREE.TorusGeometry(0.075, 0.018, 10, 28), new THREE.Matrix4().compose(V(0, top + 0.005, 0), new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2), V(1, 0.85, 1)), TRIM,
      p => [['upperChest', 0.5], ['neck', 0.5]]);
  }
  capsule('body', W('upperChest'), W('head'), 0.05, SKIN, 'neck', 'upperChest', 'head');
  for (const s of ['left', 'right']) {
    const B = n => s + n, x = s === 'left' ? 1 : -1;
    sphereAt('body', W(B('UpperArm')), 0.072, SHIRT, rigid(B('UpperArm')));
    capsule('body', W(B('UpperArm')), W(B('LowerArm')), 0.058, SHIRT, B('UpperArm'), null, B('LowerArm'));
    capsule('body', W(B('LowerArm')), W(B('Hand')), 0.047, SKIN, B('LowerArm'), B('UpperArm'), B('Hand'));
    part('body', new THREE.TorusGeometry(0.052, 0.012, 8, 20), new THREE.Matrix4().compose(W(B('LowerArm')).add(V(-0.035 * x, 0, 0)), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2), V(1, 1, 1)), TRIM, rigid(B('UpperArm')));
    // Palm: a rounded box on the hand bone.
    const palm = new THREE.SphereGeometry(1, 16, 10);
    part('body', palm, new THREE.Matrix4().compose(W(B('Hand')).add(V(0.05 * x, 0, -0.002)), new THREE.Quaternion(), V(0.058, 0.022, 0.055)), SKIN, p => {
      const t = Math.abs(p.x - W(B('Hand')).x);
      return t < 0.015 ? [[B('Hand'), 0.7], [B('LowerArm'), 0.3]] : [[B('Hand'), 1]];
    });
    for (const f of ['Thumb', ...Object.keys(FINGERS)]) {
      const n = SEG[f].map(k => B(f + k)), r = f === 'Thumb' ? 0.0135 : f === 'Little' ? 0.0105 : 0.012;
      capsule('body', W(n[0]), W(n[1]), r, SKIN, n[0], f === 'Thumb' ? null : B('Hand'), n[1]);
      capsule('body', W(n[1]), W(n[2]), r * 0.95, SKIN, n[1], n[0], n[2]);
      capsule('body', W(n[2]), W(B(f + 'Tip')), r * 0.9, SKIN, n[2], n[1], null);
    }
    capsule('body', W(B('UpperLeg')).add(V(0, 0.03, 0)), W(B('LowerLeg')), 0.08, PANTS, B('UpperLeg'), 'hips', B('LowerLeg'));
    capsule('body', W(B('LowerLeg')), W(B('Foot')), 0.065, PANTS, B('LowerLeg'), B('UpperLeg'), B('Foot'));
    sphereAt('body', W(B('Foot')).add(V(0, -0.02, 0.05)), 1, SHOE, p => (p.z > W(B('Foot')).z + 0.08 ? [[B('Toes'), 1]] : [[B('Foot'), 1]]), V(0.065, 0.05, 0.12));
  }

  // ── head (its own mesh, carrying the face shapes) ──
  const HC = W('head').add(HEAD_C);
  sphereAt('head', HC, HEAD_R, SKIN, rigid('head'), V(1, 0.97, 0.95), [40, 28]);
  // Hair: a cap over the top and back.
  part('head', new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.42),
    new THREE.Matrix4().compose(HC.clone().add(V(0, 0.006, -0.012)), new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -0.32), V(HEAD_R + 0.012, HEAD_R + 0.016, HEAD_R + 0.012)), HAIR, rigid('head'));
  for (const s of ['left', 'right']) {
    const x = s === 'left' ? 1 : -1;
    sphereAt('head', HC.clone().add(V(x * (HEAD_R - 0.005), -0.01, 0)), 1, SKIN, rigid('head'), V(0.028, 0.045, 0.03), [12, 10]);
    sphereAt('head', HC.clone().add(V(x * 0.09, -0.06, 0.135)), 1, BLUSH, rigid('head'), V(0.028, 0.014, 0.01), [12, 8]);
  }
  sphereAt('head', HC.clone().add(V(0, -0.025, HEAD_R * 0.95)), 0.022, SKIN, rigid('head'), V(1, 0.85, 0.9), [14, 10]);

  // Face shapes are written as "where this vertex goes" for each expression; the file stores the difference.
  const ellipsoid = (centre, size) => p => centre.clone().add(p.clone().multiply(size)); // p: a point on the unit sphere
  for (const s of ['left', 'right']) {
    const E = W(s + 'Eye'), x = s === 'left' ? 1 : -1, blink = s === 'left' ? 'blinkLeft' : 'blinkRight';
    // Closing: the whole eye squashes to a line just below its middle (a cartoon blink). Smiling leaves the eyes to the
    // blink values (the tracker reads a squint as a part-blink), so a smile never stops a blink.
    const squash = (k, drop) => (place) => p => { const v = place(p); return V(v.x, E.y - drop + (v.y - E.y) * k, v.z); };
    const eyeShapes = place => ({ [blink]: squash(0.06, 0.012)(place), surprised: p => { const v = place(p); return E.clone().add(v.sub(E).multiplyScalar(1.15)); } });
    const eyeParts = [[V(0, 0, 0.004), V(0.031, 0.04, 0.022), WHITE], [V(0, -0.004, 0.02), V(0.017, 0.024, 0.009), DARK], [V(0.006 * x, 0.009, 0.028), V(0.005, 0.006, 0.003), WHITE]];
    for (const [off, size, c] of eyeParts) {
      const place = ellipsoid(E.clone().add(off), size);
      parts.head.push({ geo: new THREE.SphereGeometry(1, 20, 14), place, color: c, weights: rigid(s + 'Eye'), morphs: eyeShapes(place) });
    }
    // Brow: a short bar above the eye. Angry: inner end down; sad: inner end up; surprised: raised.
    const B = E.clone().add(V(0.002 * x, 0.06, 0.004)), hw = 0.026;
    const browPlace = p => B.clone().add(V(p.x * hw, p.y * 0.0065, p.z * 0.006));
    const inner = p => Math.max(0, Math.min(1, (hw - p.x * hw * x) / (2 * hw))); // 1 at the inner (nose-side) end
    parts.head.push({ geo: new THREE.SphereGeometry(1, 14, 8), place: browPlace, color: HAIR, weights: rigid('head'), morphs: {
      angry: p => browPlace(p).add(V(0, -0.016 * inner(p) - 0.002, 0)),
      sad: p => browPlace(p).add(V(0, 0.012 * inner(p), 0)),
      surprised: p => browPlace(p).add(V(0, 0.02, 0)),
    } });
  }
  {
    const M = HC.clone().add(V(0, -0.072, 0.15)), S0 = V(0.03, 0.006, 0.014);
    const mouth = (size, curve = 0, lift = 0) => p => { const v = M.clone().add(p.clone().multiply(size)); v.y += curve * (v.x - M.x) ** 2 + lift; return v; };
    parts.head.push({ geo: new THREE.SphereGeometry(1, 24, 14), place: mouth(S0), color: MOUTH, weights: rigid('head'), morphs: {
      aa: mouth(V(0.03, 0.028, 0.016), 0, -0.012), ih: mouth(V(0.034, 0.015, 0.015), 0, -0.004), ou: mouth(V(0.014, 0.016, 0.016), 0, -0.004),
      ee: mouth(V(0.04, 0.01, 0.015), 0, -0.001), oh: mouth(V(0.021, 0.024, 0.016), 0, -0.009),
      happy: mouth(V(0.04, 0.011, 0.015), 10, -0.006), angry: mouth(V(0.026, 0.006, 0.014), -8), sad: mouth(V(0.026, 0.006, 0.014), -14, 0.004),
      surprised: mouth(V(0.017, 0.02, 0.016), 0, -0.008),
    } });
  }
  const EXPRESSIONS = ['blinkLeft', 'blinkRight', 'aa', 'ih', 'ou', 'ee', 'oh', 'happy', 'angry', 'sad', 'surprised'];

  // ── flatten each mesh into vertex arrays ──
  function flatten(list, morphNames = []) {
    const pos = [], nor = [], colr = [], joints = [], weights = [], idx = [], targets = morphNames.map(() => []);
    for (const pt of list) {
      const g = pt.geo.index ? pt.geo : pt.geo, P = g.attributes.position, base = pos.length / 3;
      const placed = new THREE.BufferGeometry(), arr = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) {
        const p = V(P.getX(i), P.getY(i), P.getZ(i)), v = pt.matrix ? p.clone().applyMatrix4(pt.matrix) : pt.place(p);
        arr.set([v.x, v.y, v.z], i * 3);
        morphNames.forEach((name, k) => { const f = pt.morphs?.[name], d = f ? f(p).sub(v) : V(); targets[k].push(d.x, d.y, d.z); });
        let w = pt.weights(v).filter(([, x]) => x > 1e-4);
        const sum = w.reduce((n, [, x]) => n + x, 0); w = w.map(([b, x]) => [b, x / sum]).sort((a, b) => b[1] - a[1]).slice(0, 4);
        while (w.length < 4) w.push([w[0][0], 0]);
        for (const [b, x] of w) { if (!(b in boneIndex)) throw new Error('no bone ' + b); joints.push(boneIndex[b]); weights.push(x); }
        colr.push(...(typeof pt.color === 'function' ? pt.color(v) : pt.color));
      }
      placed.setAttribute('position', new THREE.BufferAttribute(arr, 3)); if (g.index) placed.setIndex(g.index.clone());
      placed.computeVertexNormals();
      pos.push(...arr); nor.push(...placed.attributes.normal.array);
      const I = g.index ? g.index.array : [...Array(P.count).keys()];
      for (const i of I) idx.push(base + i);
    }
    return { pos, nor, colr, joints, weights, idx, targets };
  }

  // ── glTF / GLB writer ──
  const chunks = [], bufferViews = [], accessors = [];
  let byteLength = 0;
  function accessor(typed, type, componentType, { minmax = false, target } = {}) {
    const pad = (4 - (byteLength % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); byteLength += pad; }
    const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: bytes.byteLength, ...(target ? { target } : {}) });
    chunks.push(bytes); byteLength += bytes.byteLength;
    const n = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[type], acc = { bufferView: bufferViews.length - 1, componentType, count: typed.length / n, type };
    if (minmax) { acc.min = []; acc.max = []; for (let c = 0; c < n; c++) { let lo = Infinity, hi = -Infinity; for (let i = c; i < typed.length; i += n) { lo = Math.min(lo, typed[i]); hi = Math.max(hi, typed[i]); } acc.min.push(lo); acc.max.push(hi); } }
    accessors.push(acc); return accessors.length - 1;
  }
  function primitive(f, morphNames = []) {
    const attributes = {
      POSITION: accessor(new Float32Array(f.pos), 'VEC3', 5126, { minmax: true, target: 34962 }),
      NORMAL: accessor(new Float32Array(f.nor), 'VEC3', 5126, { target: 34962 }),
      COLOR_0: accessor(new Float32Array(f.colr), 'VEC3', 5126, { target: 34962 }),
      JOINTS_0: accessor(new Uint8Array(f.joints), 'VEC4', 5121, { target: 34962 }),
      WEIGHTS_0: accessor(new Float32Array(f.weights), 'VEC4', 5126, { target: 34962 }),
    };
    const p = { attributes, indices: accessor(new Uint32Array(f.idx), 'SCALAR', 5125, { target: 34963 }), material: 0 };
    if (morphNames.length) p.targets = f.targets.map(t => ({ POSITION: accessor(new Float32Array(t), 'VEC3', 5126, { minmax: true, target: 34962 }) }));
    return p;
  }
  if (layout.length > 255) throw new Error('too many bones for 8-bit joints');
  const body = flatten(parts.body), head = flatten(parts.head, EXPRESSIONS);
  const nodes = layout.map(([name, , off]) => ({ name, translation: [off.x, off.y, off.z] }));
  layout.forEach(([, parent], i) => { if (parent) (nodes[boneIndex[parent]].children ||= []).push(i); });
  const ibm = new Float32Array(layout.length * 16);
  layout.forEach(([name], i) => ibm.set(new THREE.Matrix4().makeTranslation(-world[name].x, -world[name].y, -world[name].z).toArray(), i * 16));
  const skin = { joints: layout.map((_, i) => i), inverseBindMatrices: accessor(ibm, 'MAT4', 5126), skeleton: boneIndex.hips };
  const meshes = [{ name: 'Body', primitives: [primitive(body)] }, { name: 'Face', primitives: [primitive(head, EXPRESSIONS)], weights: EXPRESSIONS.map(() => 0), extras: { targetNames: EXPRESSIONS } }];
  const bodyNode = nodes.push({ name: 'Body', mesh: 0, skin: 0 }) - 1, faceNode = nodes.push({ name: 'Face', mesh: 1, skin: 0 }) - 1;

  const humanBones = {};
  for (const [name] of layout) if (!/Tip$/.test(name)) humanBones[name] = { node: boneIndex[name] };
  const bind = names => ({ morphTargetBinds: names.map(n => ({ node: faceNode, index: EXPRESSIONS.indexOf(n), weight: 1 })), isBinary: false, overrideBlink: 'none', overrideLookAt: 'none', overrideMouth: 'none' });
  const preset = Object.fromEntries(EXPRESSIONS.map(n => [n, bind([n])]));
  preset.blink = bind(['blinkLeft', 'blinkRight']);
  const range = { inputMaxValue: 90, outputScale: 25 };
  const gltf = {
    asset: { version: '2.0', generator: 'Mana Pocket Avatar Studio (build-test-avatar.mjs)' },
    extensionsUsed: ['VRMC_vrm'],
    extensions: { VRMC_vrm: {
      specVersion: '1.0',
      meta: { name: look.name, version: '1', authors: ['Mana Pocket'], licenseUrl: 'https://vrm.dev/licenses/1.0/', avatarPermission: 'everyone',
        allowExcessivelyViolentUsage: false, allowExcessivelySexualUsage: false, commercialUsage: 'corporation', allowPoliticalOrReligiousUsage: false,
        allowAntisocialOrHateUsage: false, creditNotation: 'unnecessary', allowRedistribution: true, modification: 'allowModificationRedistribution' },
      humanoid: { humanBones },
      expressions: { preset },
      lookAt: { offsetFromHeadBone: [0, HEAD_C.y, 0.1], type: 'bone', rangeMapHorizontalInner: range, rangeMapHorizontalOuter: range, rangeMapVerticalDown: range, rangeMapVerticalUp: range },
    } },
    scene: 0, scenes: [{ name: look.name, nodes: [boneIndex.hips, bodyNode, faceNode] }],
    nodes, meshes, skins: [skin],
    materials: [{ name: 'Toon', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.7 } }],
    accessors, bufferViews, buffers: [{ byteLength }],
  };
  const json = Buffer.from(JSON.stringify(gltf)), jsonPad = Buffer.alloc((4 - (json.length % 4)) % 4, 0x20);
  const bin = Buffer.concat(chunks.map(c => Buffer.from(c.buffer, c.byteOffset, c.byteLength))), binPad = Buffer.alloc((4 - (bin.length % 4)) % 4);
  const total = 12 + 8 + json.length + jsonPad.length + 8 + bin.length + binPad.length;
  const header = Buffer.alloc(12); header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(total, 8);
  const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
  const OUT = new URL('../../assets/avatars/' + look.file, import.meta.url);
  fs.mkdirSync(path.dirname(OUT.pathname), { recursive: true });
  fs.writeFileSync(OUT, Buffer.concat([header, ch(json.length + jsonPad.length, 0x4e4f534a), json, jsonPad, ch(bin.length + binPad.length, 0x004e4942), bin, binPad]));
  console.log(`wrote ${OUT.pathname} -- ${(total / 1024).toFixed(0)} KB, ${layout.length} bones, ${EXPRESSIONS.length} face shapes, ${(body.pos.length + head.pos.length) / 3} vertices`);

}
for (const look of Object.values(LOOKS)) build(look);
