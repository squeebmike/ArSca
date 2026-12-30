// The avatar stage (avatar-stage.html): an OBS Browser Source with both hosts' avatars, side by side and turned toward
// each other, moving with each host's tracking. Motion arrives from the seats (avatar-studio.html) through the Live
// Studio room -- or straight across the browser when everything runs on one computer -- and the solver runs here,
// against each character's own skeleton. Also plays the dashboard's moves and the character select screen.
// Link: avatar-stage.html#worker=...&store=...&token=<avatar link token>   (#preview=1 inside the dashboard)
import * as THREE from '../../assets/vendor/three-0.160.0.module.min.js';
import { solve } from './solve.mjs';
import { PoseSmoother, ExpressionSmoother } from './filter.mjs';
import { createMannequin, loadVrm } from './rig.mjs';
import { decodeFrame } from './wire.mjs';
import { idlePose, evalMove, applyMove } from './moves.mjs';
import { AVATAR_DEFAULTS, VERSUS_MS, gestureMove } from './avatar-room.mjs';
import { CHARACTERS } from './characters.mjs';
import { pickCharacter, uploadedVrmUrl } from './uploads.mjs';
// Built-in or uploaded, from the room's own list.
const characterById = id => pickCharacter(id, avatar.characters);
const roster = () => (Array.isArray(avatar.characters) && avatar.characters.length ? avatar.characters : CHARACTERS);
import { HeldItem, cleanHeld } from './held.mjs';
import { PropView, PropSim, measureRig } from './props.mjs';
import { cleanPropsWire, boxBooks } from './props-config.mjs';
import { Outfit, liveLook } from './outfits.mjs';

const $ = id => document.getElementById(id);
const hash = new URLSearchParams(location.hash.slice(1));
const token = hash.get('token'), store = hash.get('store'), worker = hash.get('worker'), preview = hash.get('preview') === '1';
let avatar = { ...AVATAR_DEFAULTS, select: null, characters: CHARACTERS }, offset = 0, socket = null, retry = 0, linked = false;

// ── scene ──
const canvas = $('stage');
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
scene.add(new THREE.HemisphereLight(0xffffff, 0x302040, 1.6));
const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(0.8, 2.6, 3); scene.add(key);
const rimA = new THREE.DirectionalLight(0x18ffb4, 0.9); rimA.position.set(-3, 2, -1.5); scene.add(rimA);
const rimB = new THREE.DirectionalLight(0xff4fd8, 0.9); rimB.position.set(3, 2, -1.5); scene.add(rimB);

// ── the two slots ──
const slots = [0, 1].map(i => ({ i, group: new THREE.Group(), charId: '', rig: null, rigs: {}, loading: {}, smooth: null, expr: new ExpressionSmoother(), latest: null, lastT: -1, move: null, tag: $('tag' + i) }));
for (const s of slots) {
  scene.add(s.group); s.held = new HeldItem(scene); s.rootTarget = new THREE.Vector3();
  s.held.coverOf = i => (avatar.props?.books || [])[i]?.img || null;
  // Hats, gloves, mics and books (props.mjs): drawn where that host's Avatar Studio says they are; until it says,
  // where they start.
  s.props = new PropView(s.group, { gearUrl: id => uploadedVrmUrl({ worker, store, token }, id) });
  s.propStart = new PropSim(); s.propState = null; s.propAt = -Infinity;
}
// The outfit picked for a host (outfits.mjs), and what the real props are doing that changes it.
const lookOf = i => avatar.props?.seats?.[i]?.look || {};
function liveOf(i, state) {
  const cfg = avatar.props, seat = cfg?.on ? cfg.seats?.[i] : null;
  return liveLook(seat, avatar.gear, state);
}
function refreshProps(s) {
  const m = s.rig?.propsM || null, cfg = avatar.props;
  s.props.setup(cfg, s.i, avatar.gear, m);
  if (m) s.propStart.configure(cfg?.on ? cfg.seats?.[s.i] : null, cfg?.on ? boxBooks(cfg, s.i) : [], m, avatar.gear || []);
}
function rigFor(slot, id) {
  if (slot.rigs[id]) return Promise.resolve(slot.rigs[id]);
  if (slot.loading[id]) return slot.loading[id];
  const c = characterById(id) || CHARACTERS[0];
  const base = new URL('../../', import.meta.url).href;
  const p = (c.kind === 'mannequin' ? Promise.resolve(createMannequin({ suit: parseInt(c.color.slice(1), 16) }))
    : c.kind === 'upload' ? uploadedVrmUrl({ worker, store, token }, c.id).then(u => loadVrm(u))
      // The dashboard preview has no avatar link to fetch with (and a failed download shouldn't leave a hole): a
      // mannequin in that host's colour stands in, and isn't kept, so the next pick tries again.
      .catch(e => { note('Could not load ' + c.name + ': ' + e.message); const m = createMannequin({ suit: parseInt(c.color.slice(1), 16) }); m.standIn = true; return m; })
    : loadVrm(base + c.file))
    .then(r => { if (!r.standIn) slot.rigs[id] = r; return r; })
    .finally(() => { delete slot.loading[id]; });
  slot.loading[id] = p; return p;
}
function wear(slot, id) {
  if (slot.charId === id) return;
  slot.charId = id;
  rigFor(slot, id).then(r => {
    if (slot.charId !== id) return;
    if (slot.rig) slot.group.remove(slot.rig.root);
    slot.rig = r; slot.group.add(r.root);
    r.propsM ||= measureRig(r); r.outfit ||= new Outfit(r); r.outfit.key = ''; refreshProps(slot); slot.propAt = -Infinity;
    slot.smooth = new PoseSmoother({ rest: idlePose(r.rest) });
    frameShot();
  }).catch(e => note('Could not load ' + id + ': ' + e.message));
}

// Which characters are on, where they stand, and the shot that fits them.
function visibleSlots() {
  const sel = liveSelect();
  if (sel) return [0, 1];
  if (!avatar.on) return [];
  return avatar.layout === 'solo-a' ? [0] : avatar.layout === 'solo-b' ? [1] : [0, 1];
}
function liveSelect() { const s = avatar.select; if (!s) return null; if (s.phase === 'versus' && Date.now() + offset - s.at > VERSUS_MS) return null; return s; }
function place() {
  const vis = visibleSlots(), k = (avatar.size || 100) / 100, face = THREE.MathUtils.degToRad(avatar.face || 0);
  for (const s of slots) {
    s.group.visible = vis.includes(s.i) && !!s.rig;
    const duo = vis.length === 2;
    s.group.position.set(duo ? (s.i === 0 ? -0.42 : 0.42) * k : 0, ((avatar.lift || 0) / 100) * 0.5, 0);
    s.group.scale.setScalar(k);
    s.group.rotation.y = duo ? (s.i === 0 ? face : -face) : 0;
  }
}
function frameShot() {
  place();
  const box = new THREE.Box3();
  for (const s of slots) if (s.group.visible) { const keep = s.rig?.root.position.clone(); s.rig?.root.position.set(0, 0, 0); box.expandByObject(s.group); if (keep) s.rig.root.position.copy(keep); }
  if (box.isEmpty()) return;
  const top = box.max.y + 0.05, span = 1.05 * ((avatar.size || 100) / 100), y = top - span / 2;
  const width = box.max.x - box.min.x + 0.3, tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(span / 2 / tan, width / 2 / (tan * camera.aspect));
  camera.position.set(0, y + 0.03, dist + 0.25); camera.lookAt(0, y, 0);
}
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); frameShot(); }
addEventListener('resize', resize);

// ── state from the room (or the dashboard preview) ──
let lastSelectKey = '';
function applyAvatar(next) {
  const prevSel = avatar.select;
  avatar = { ...AVATAR_DEFAULTS, ...next };
  const sel = liveSelect();
  // During the select screen each side shows the character under its cursor.
  slots.forEach((s, i) => wear(s, sel?.phase === 'pick' ? (roster()[sel.cursor[i]] || roster()[0]).id : avatar.seats[i].character));
  for (const [i, t] of slots.map(s => s.tag).entries()) if (t) { t.textContent = avatar.seats[i].name; t.style.setProperty('--c', (characterById(avatar.seats[i].character) || CHARACTERS[0]).color); }
  paintSelect(prevSel, sel);
  for (const s of slots) refreshProps(s);
  frameShot();
}
function paintSelect(prev, sel) {
  const box = $('select'), vs = $('versus');
  box.hidden = !(sel && sel.phase === 'pick');
  if (sel && sel.phase === 'pick') {
    const key = sel.cursor.join() + sel.locked.join();
    $('grid').replaceChildren(...roster().map((c, i) => {
      const d = document.createElement('div'); d.className = 'tile'; d.style.setProperty('--c', c.color);
      d.innerHTML = '<b></b><small></small>'; d.querySelector('b').textContent = c.name; d.querySelector('small').textContent = c.tag || '';
      sel.cursor.forEach((at, p) => { if (at === i) { d.classList.add('p' + (p + 1)); const m = document.createElement('i'); m.className = 'mark p' + (p + 1); m.textContent = (sel.locked[p] ? '✔ ' : '') + 'P' + (p + 1); d.append(m); } });
      return d;
    }));
    for (const p of [0, 1]) { const el = $('ready' + p); el.textContent = sel.locked[p] ? 'READY!' : avatar.seats[p].name; el.classList.toggle('on', sel.locked[p]); }
    if (lastSelectKey && key !== lastSelectKey) sfx(sel.locked.some((l, p) => l && !(prev?.locked?.[p])) ? 'lock' : 'move');
    lastSelectKey = key;
  } else lastSelectKey = '';
  const showVs = sel && sel.phase === 'versus';
  if (showVs && !vs.classList.contains('on')) {
    for (const p of [0, 1]) { $('vs-name' + p).textContent = avatar.seats[p].name; $('vs-char' + p).textContent = (characterById(avatar.seats[p].character) || CHARACTERS[0]).name; }
    vs.hidden = false; vs.classList.add('on'); sfx('versus');
    // Each character's intro move once the splash lands.
    setTimeout(() => slots.forEach((s, i) => { s.move = { name: (characterById(avatar.seats[i].character) || {}).intro || 'wave', start: performance.now() }; }), 900);
    setTimeout(() => { vs.classList.remove('on'); vs.hidden = true; applyAvatar(avatar); }, Math.max(500, VERSUS_MS - (Date.now() + offset - sel.at)));
  }
}
function onMove(m) { const s = slots[m.slot]; if (s && typeof m.move === 'string') s.move = { name: m.move, start: performance.now() }; }
const seen = {};
function onPose(seat, d) {
  const i = avatar.seats.findIndex(x => x.seat === seat); if (i < 0) return;
  if (d && d.t === seen[seat]) return; // the same frame by both routes
  seen[seat] = d?.t;
  const f = decodeFrame(d); if (f) slots[i].latest = { ...f, at: performance.now() };
}
// What a host is holding (held.mjs): a small picture and where it sits in their hands; null when they put it down.
function onProps(seat, d) {
  const i = avatar.seats.findIndex(x => x.seat === seat); if (i < 0) return;
  const c = cleanPropsWire(d); if (!c) return;
  if (c.t && c.t === slots[i].propT) return; // the same update by both routes
  slots[i].propT = c.t; slots[i].propState = c.p; slots[i].propNext = c.n; slots[i].propAt = performance.now();
}
function onHeld(seat, d) {
  const i = avatar.seats.findIndex(x => x.seat === seat); if (i < 0) return;
  slots[i].held.set(cleanHeld(d), performance.now());
}

// ── routes in ──
function connect() {
  if (!token || !store || !worker) return;
  const url = new URL(worker); url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'; url.pathname = '/live-studio/socket'; url.search = '?store_id=' + encodeURIComponent(store);
  socket = new WebSocket(url);
  socket.onopen = () => socket.send(JSON.stringify({ token, avatar: true }));
  socket.onmessage = ev => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (Number.isFinite(m.serverNow)) offset = m.serverNow - Date.now();
    if (m.type === 'avatar') { linked = true; retry = 0; applyAvatar(m.avatar); }
    else if (m.type === 'avatar-move') onMove(m);
    else if (m.type === 'pose') onPose(m.seat, m.d);
    else if (m.type === 'held') onHeld(m.seat, m.d);
    else if (m.type === 'props') onProps(m.seat, m.d);
  };
  socket.onclose = ev => { linked = false; if (ev.code === 1008) { note('Avatar link expired or revoked -- make a new one in the dashboard'); return; } setTimeout(connect, Math.min(30000, 1000 * 2 ** Math.min(retry++, 5))); };
}
const local = 'BroadcastChannel' in window ? new BroadcastChannel('mana-avatar') : null;
const localGestureAt = {};
if (local) local.onmessage = ev => {
  const m = ev.data || {};
  if (m.type === 'pose') onPose(m.seat, m.d);
  if (m.type === 'held') onHeld(m.seat, m.d);
  if (m.type === 'props') onProps(m.seat, m.d);
  // Gestures go through the room when it's connected (it holds the arm switch); with no room, the same rule here.
  if (m.type === 'gesture' && !linked) { const i = avatar.seats.findIndex(x => x.seat === m.seat), move = gestureMove(avatar, m.name, localGestureAt[m.seat], Date.now()); if (i >= 0 && move) { localGestureAt[m.seat] = Date.now(); onMove({ slot: i, move }); } }
};
if (preview) addEventListener('message', ev => {
  if (ev.origin !== location.origin) return;
  const m = ev.data || {};
  if (m.type === 'mana-avatar-preview') { if (m.avatar) applyAvatar(m.avatar); if (m.move) onMove(m.move); }
});
function note(text) { const n = $('note'); n.textContent = text; n.hidden = false; clearTimeout(note.t); note.t = setTimeout(() => { n.hidden = true; }, 12000); }

// ── sound: short synth blips for the select screen (OBS can capture this source's audio) ──
let ac = null;
function sfx(kind) {
  if (!avatar.sfx) return;
  try {
    ac ||= new AudioContext();
    const tone = (f, at, dur, type = 'square', vol = 0.06) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, ac.currentTime + at); g.gain.setValueAtTime(vol, ac.currentTime + at); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + at + dur); o.connect(g).connect(ac.destination); o.start(ac.currentTime + at); o.stop(ac.currentTime + at + dur + 0.02); };
    if (kind === 'move') tone(660, 0, 0.06);
    else if (kind === 'lock') { tone(880, 0, 0.08); tone(1320, 0.08, 0.14); }
    else if (kind === 'versus') { tone(220, 0, 0.25, 'sawtooth', 0.08); tone(330, 0.2, 0.25, 'sawtooth', 0.08); tone(440, 0.4, 0.5, 'sawtooth', 0.09); }
  } catch { /* no audio here */ }
}

// ── each frame ──
let last = performance.now(), wasVisible = '';
function render(now) {
  requestAnimationFrame(render);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const vis = visibleSlots().join();
  if (vis !== wasVisible) { wasVisible = vis; frameShot(); }
  for (const s of slots) {
    if (!s.rig || !s.group.visible) continue;
    const fresh = s.latest && now - s.latest.at < 700;
    const r = fresh ? solve(s.latest.frame, s.rig.rest, s.latest.cal) : null;
    let bones = s.smooth.update(r?.bones || {}, now);
    const mv = s.move ? evalMove(s.move.name, Math.max(0, now - s.move.start), s.rig.rest) : null;
    if (s.move && !mv) s.move = null;
    bones = applyMove(bones, mv);
    s.rig.setPose(bones);
    s.rig.setExpressions(s.expr.update(r?.expr || null, now));
    // Where this host's props are (fresh from their studio, or where everything starts), and their outfit to match.
    const propsFresh = now - s.propAt < 3000;
    if (!propsFresh) s.propStart.applyMounts(id => s.props.mountOf(id));
    const pw = propsFresh ? { p: s.propState, n: s.propNext } : s.propStart.wire();
    s.rig.outfit?.apply(lookOf(s.i), liveOf(s.i, pw.p));
    s.rig.update(dt);
    // Whole body: lean is in the bones; sliding over / standing up moves the character in its spot.
    s.rig.root.position.lerp(s.rootTarget.set(r?.root?.x || 0, r?.root?.y || 0, r?.root?.z || 0), 0.2);
    s.held.update(s.rig, now, !liveSelect());
    s.props.draw(liveSelect() ? null : s.rig, pw.p, true, pw.n);
  }
  for (const s of slots) if (!s.rig || !s.group.visible) { s.held.update(null, now, false); s.props.draw(null, null); }
  renderer.render(scene, camera);
  // Name plates under each avatar.
  for (const s of slots) {
    const show = avatar.tags && s.group.visible && !liveSelect();
    s.tag.hidden = !show;
    if (show) { const p = s.group.position.clone().project(camera); s.tag.style.left = ((p.x + 1) / 2 * 100).toFixed(2) + '%'; }
  }
}
resize();
applyAvatar(avatar);
connect();
requestAnimationFrame(render);
window.avatarStage = { get avatar() { return avatar; }, slots, applyAvatar, onMove, onPose, get linked() { return linked; } };
