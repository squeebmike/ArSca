// Avatar Studio avatars. Two kinds share one interface so tracking never cares which is on screen:
//   createMannequin() -- a built-in jointed test figure (shoulders, arms, wrists, every finger joint, eyelids, mouth),
//                        made here from simple shapes; for testing tracking before the real characters exist.
//   loadVrm(url)      -- a real rigged character (VRM 0.x or 1.0, e.g. exported from VRoid Studio or Blender).
// Interface: { root, kind, rest: { dirs }, setPose(bones), setExpressions(expr), update(dt), headWorldPosition(), bonePosition(), boneNode() }.
// `rest.dirs` and setPose's rotations are in avatar space (see solve.mjs).
import * as THREE from '../../assets/vendor/three-0.160.0.module.min.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const FINGER_NAMES = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'];
const FINGER_BONES = { Thumb: ['Metacarpal', 'Proximal', 'Distal'], Index: ['Proximal', 'Intermediate', 'Distal'], Middle: ['Proximal', 'Intermediate', 'Distal'], Ring: ['Proximal', 'Intermediate', 'Distal'], Little: ['Proximal', 'Intermediate', 'Distal'] };
// Every bone the solver drives, and the bone (or tip) its rest direction points at.
export function driveList() {
  const list = ['spine', 'chest', 'neck', 'head'];
  for (const s of ['left', 'right']) {
    list.push(s + 'UpperArm', s + 'LowerArm', s + 'Hand');
    for (const f of FINGER_NAMES) for (const b of FINGER_BONES[f]) list.push(s + f + b);
  }
  return list;
}
export function childOf(name) {
  const m = /^(left|right)(.*)$/.exec(name);
  if (!m) return { spine: 'chest', chest: 'neck', neck: 'head' }[name] || null;
  const [, s, rest] = m;
  if (rest === 'UpperArm') return s + 'LowerArm';
  if (rest === 'LowerArm') return s + 'Hand';
  if (rest === 'Hand') return s + 'MiddleProximal';
  for (const f of FINGER_NAMES) { const b = FINGER_BONES[f], i = b.findIndex(x => f + x === rest); if (i >= 0) return i < b.length - 1 ? s + f + b[i + 1] : null; }
  return null;
}

// ── the built-in mannequin ──────────────────────────────────────────────────
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...o });
// Bone layout in metres, T-pose, avatar space (+X = its left, +Z = toward the viewer). [name, parent, offset]
function mannequinLayout() {
  const L = [['hips', null, V(0, 0.95, 0)], ['spine', 'hips', V(0, 0.1, 0)], ['chest', 'spine', V(0, 0.13, 0)], ['upperChest', 'chest', V(0, 0.12, 0)],
    ['neck', 'upperChest', V(0, 0.13, 0)], ['head', 'neck', V(0, 0.09, 0)]];
  const fingers = { Index: [V(0.085, 0, 0.024), 0.042, 0.026, 0.022], Middle: [V(0.088, 0, 0.004), 0.046, 0.028, 0.023], Ring: [V(0.083, 0, -0.015), 0.042, 0.026, 0.022], Little: [V(0.075, -0.003, -0.032), 0.033, 0.02, 0.019] };
  for (const s of ['left', 'right']) {
    const x = s === 'left' ? 1 : -1;
    L.push([s + 'Shoulder', 'upperChest', V(0.025 * x, 0.08, 0)], [s + 'UpperArm', s + 'Shoulder', V(0.14 * x, 0, 0)], [s + 'LowerArm', s + 'UpperArm', V(0.27 * x, 0, 0)], [s + 'Hand', s + 'LowerArm', V(0.25 * x, 0, 0)]);
    for (const [f, [base, a, b, tip]] of Object.entries(fingers)) {
      const names = FINGER_BONES[f].map(n => s + f + n);
      L.push([names[0], s + 'Hand', V(base.x * x, base.y, base.z)], [names[1], names[0], V(a * x, 0, 0)], [names[2], names[1], V(b * x, 0, 0)], [s + f + 'Tip', names[2], V(tip * x, 0, 0)]);
    }
    const t = FINGER_BONES.Thumb.map(n => s + 'Thumb' + n);
    L.push([t[0], s + 'Hand', V(0.022 * x, -0.012, 0.024)], [t[1], t[0], V(0.03 * x, 0, 0.026)], [t[2], t[1], V(0.024 * x, 0, 0.018)], [s + 'ThumbTip', t[2], V(0.02 * x, 0, 0.012)]);
    L.push([s + 'UpperLeg', 'hips', V(0.09 * x, -0.05, 0)], [s + 'LowerLeg', s + 'UpperLeg', V(0, -0.42, 0)], [s + 'Foot', s + 'LowerLeg', V(0, -0.42, 0)]);
  }
  return L;
}

export function createMannequin({ skin = 0x9ad7ff, suit = 0x6b2bd9, accent = 0x18ffb4 } = {}) {
  const root = new THREE.Group(), nodes = {}, layout = mannequinLayout();
  const skinM = mat(skin), suitM = mat(suit), accentM = mat(accent, { emissive: accent, emissiveIntensity: 0.25 }), dark = mat(0x0b0612);
  for (const [name, parent, off] of layout) { const n = new THREE.Object3D(); n.name = name; n.position.copy(off); (parent ? nodes[parent] : root).add(n); nodes[name] = n; }
  // A limb piece from a bone to its child: a capsule along the offset.
  const limb = (from, to, r, m) => {
    const off = nodes[to].position, len = off.length();
    const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len - r * 2 * 0.6), 4, 10), mesh = new THREE.Mesh(g, m);
    mesh.position.copy(off).multiplyScalar(0.5); mesh.quaternion.setFromUnitVectors(V(0, 1, 0), off.clone().normalize()); nodes[from].add(mesh);
  };
  limb('hips', 'spine', 0.11, suitM); limb('spine', 'chest', 0.12, suitM); limb('chest', 'upperChest', 0.13, suitM); limb('upperChest', 'neck', 0.12, suitM); limb('neck', 'head', 0.045, skinM);
  for (const s of ['left', 'right']) {
    limb('upperChest', s + 'Shoulder', 0.07, suitM); limb(s + 'Shoulder', s + 'UpperArm', 0.065, suitM);
    limb(s + 'UpperArm', s + 'LowerArm', 0.05, suitM); limb(s + 'LowerArm', s + 'Hand', 0.042, skinM);
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.025, 0.075), skinM); palm.position.set((s === 'left' ? 1 : -1) * 0.045, 0, 0); nodes[s + 'Hand'].add(palm);
    for (const f of FINGER_NAMES) { const b = FINGER_BONES[f].map(n => s + f + n); limb(b[0], b[1], 0.011, skinM); limb(b[1], b[2], 0.01, skinM); limb(b[2], s + f + 'Tip', 0.0095, f === 'Index' ? accentM : skinM); }
    limb(s + 'UpperLeg', s + 'LowerLeg', 0.075, suitM); limb(s + 'LowerLeg', s + 'Foot', 0.06, suitM);
  }
  // Head, eyes with lids, brows and a mouth.
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 28, 20), skinM); head.position.set(0, 0.1, 0.005); nodes.head.add(head);
  const face = {};
  for (const s of ['left', 'right']) {
    const x = (s === 'left' ? 1 : -1) * 0.04;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 12), mat(0xffffff)); eye.position.set(x, 0.115, 0.09); nodes.head.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), dark); pupil.position.set(0, 0, 0.016); eye.add(pupil);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.0215, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), skinM); lid.position.copy(eye.position); lid.rotation.x = Math.PI / 2 * 0.0; nodes.head.add(lid);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.007, 0.01), dark); brow.position.set(x, 0.145, 0.1); nodes.head.add(brow);
    face[s] = { eye, pupil, lid, brow, browY: 0.145 };
  }
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.025, 18, 10), mat(0x3a0a1a)); mouth.position.set(0, 0.055, 0.098); mouth.scale.set(1, 0.15, 0.4); nodes.head.add(mouth);
  face.mouth = mouth;
  root.add(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.02, 40), accentM));
  const dirs = {};
  for (const name of driveList()) {
    const c = childOf(name);
    const target = c && nodes[c] ? nodes[c].position : nodes[name.replace(/(Distal)$/, '') + 'Tip']?.position || nodes[name.replace(/(Thumb|Index|Middle|Ring|Little)Distal$/, '$1Tip')]?.position;
    if (target) dirs[name] = target.clone().normalize();
  }
  return {
    kind: 'mannequin', root, nodes, rest: { dirs },
    setPose(bones) { for (const name of driveList()) { const n = nodes[name]; if (n) n.quaternion.copy(bones[name] || new THREE.Quaternion()); } },
    setExpressions(e = {}) {
      for (const s of ['left', 'right']) {
        const b = s === 'left' ? e.blinkLeft : e.blinkRight, f = face[s];
        // The lid is a hemisphere over the top of the eye; closing rotates it down over the front.
        f.lid.rotation.x = (b || 0) * Math.PI * 0.5;
        f.brow.position.y = f.browY + (e.surprised || 0) * 0.012 - (e.angry || 0) * 0.008;
        f.pupil.position.x = Math.max(-0.008, Math.min(0.008, (e.lookYaw || 0) / 30 * 0.008));
        f.pupil.position.y = Math.max(-0.006, Math.min(0.006, (e.lookPitch || 0) / 20 * 0.006));
      }
      const open = Math.max(e.aa || 0, e.oh || 0, (e.ou || 0) * 0.6, (e.ih || 0) * 0.5);
      face.mouth.scale.set(1 + (e.ee || 0) * 0.5 + (e.happy || 0) * 0.4 - (e.ou || 0) * 0.45, 0.15 + open * 1.1, 0.4);
    },
    update() {},
    headWorldPosition(v = V()) { return nodes.head.getWorldPosition(v); },
    bonePosition(name, v = V()) { return nodes[name] ? nodes[name].getWorldPosition(v) : null; },
    boneNode(name) { return nodes[name] || null; },
  };
}

// ── a real VRM character ────────────────────────────────────────────────────
// VRM 0.x models face the other way; VRMUtils.rotateVRM0 turns them around, which in the normalized rig flips the
// signs of x and z -- applied to rest directions on the way in and rotations on the way out.
export async function loadVrm(url, { onProgress } = {}) {
  const [{ GLTFLoader }, VRM] = await Promise.all([import('../../assets/vendor/three-addons/GLTFLoader.js'), import('../../assets/vendor/three-vrm-3.7.0.module.min.js')]);
  const loader = new GLTFLoader();
  loader.register(parser => new VRM.VRMLoaderPlugin(parser));
  const gltf = await loader.loadAsync(url, onProgress);
  const vrm = gltf.userData.vrm;
  if (!vrm?.humanoid) throw new Error('That file has no VRM humanoid rig');
  VRM.VRMUtils.removeUnnecessaryVertices(gltf.scene);
  if (VRM.VRMUtils.combineSkeletons) VRM.VRMUtils.combineSkeletons(gltf.scene);
  const v0 = vrm.meta?.metaVersion === '0';
  if (v0) VRM.VRMUtils.rotateVRM0(vrm);
  vrm.scene.traverse(o => { o.frustumCulled = false; });
  const flip = v => (v0 ? V(-v.x, v.y, -v.z) : v.clone());
  const node = n => vrm.humanoid.getNormalizedBoneNode(n);
  const dirs = {};
  for (const name of driveList()) {
    if (!node(name)) continue;
    let c = childOf(name), off = c && node(c) ? node(c).position : null;
    // A last finger joint (or a model without that child) keeps its parent segment's direction.
    if (!off || off.lengthSq() < 1e-10) off = node(name).position;
    if (off && off.lengthSq() > 1e-10) dirs[name] = flip(off).normalize();
  }
  const names = driveList().filter(n => node(n));
  const presets = new Set(Object.keys(vrm.expressionManager?.expressionMap || {}));
  if (vrm.lookAt) vrm.lookAt.autoUpdate = false;
  return {
    kind: 'vrm', root: vrm.scene, vrm, rest: { dirs },
    setPose(bones) { for (const n of names) { const q = bones[n]; const t = node(n).quaternion; if (!q) t.identity(); else if (v0) t.set(-q.x, q.y, -q.z, q.w); else t.copy(q); } },
    setExpressions(e = {}) {
      const em = vrm.expressionManager; if (!em) return;
      for (const k of ['blinkLeft', 'blinkRight', 'aa', 'ih', 'ou', 'ee', 'oh', 'happy', 'angry', 'sad', 'surprised']) if (presets.has(k)) em.setValue(k, e[k] || 0);
      if (vrm.lookAt) { vrm.lookAt.yaw = (e.lookYaw || 0) * (v0 ? -1 : 1); vrm.lookAt.pitch = e.lookPitch || 0; }
    },
    update(dt) { vrm.update(dt); },
    headWorldPosition(v = V()) { return (vrm.humanoid.getRawBoneNode('head') || vrm.scene).getWorldPosition(v); },
    bonePosition(name, v = V()) { const n = vrm.humanoid.getRawBoneNode(name); return n ? n.getWorldPosition(v) : null; },
    boneNode(name) { return vrm.humanoid.getRawBoneNode(name) || null; },
  };
}
