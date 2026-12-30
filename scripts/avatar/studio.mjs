// Avatar Studio page (avatar-studio.html): one seat = one person = one webcam. Open the page once per person
// (?seat=shawn, ?seat=champ) -- each keeps its own camera, avatar and calibration. ?obs=1 hides the controls and uses a
// transparent background for an OBS Browser Source.
// With an avatar link (#avatar=TOKEN&store=...&worker=..., from the dashboard's AVATARS panel) the page also streams
// this person's motion to the avatar stage in OBS, sends gestures, and wears the character the dashboard picked.
import * as THREE from '../../assets/vendor/three-0.160.0.module.min.js';
import { solve } from './solve.mjs';
import { headRotation } from './solve.mjs';
import { PoseSmoother, ExpressionSmoother, LandmarkFilter } from './filter.mjs';
import { createMannequin, loadVrm } from './rig.mjs';
import { createTracker, createObjectDetector } from './tracker.mjs';
import { encodeFrame, decodeFrame } from './wire.mjs';
import { GestureWatcher, gestureIn } from './gestures.mjs';
import { idlePose, evalMove, applyMove } from './moves.mjs';
import { pickCharacter, uploadedVrmUrl, uploadVrm, uploadGear } from './uploads.mjs';
import { PropSim, PropView, measureRig } from './props.mjs';
import { Outfit, liveLook } from './outfits.mjs';
import { boxBooks, cleanPropsConfig, PROPS_DEFAULTS, allGear, loadBox, toggleBox } from './props-config.mjs';
import { assignHands } from './solve.mjs';
import { prepareFrame, measureArms } from './mirror-depth.mjs';
import { pickHeld, handsBox, HeldTracker, holdGeometry, cropToJpeg, cleanHeld, sidesCode, HeldItem, HELD_TIMING, describeImage, bestCover } from './held.mjs';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const seat = (params.get('seat') || 'me').replace(/[^a-z0-9_-]/gi, '').slice(0, 30) || 'me';
const obs = params.get('obs') === '1';
const store = {
  get: (k, d) => { try { const v = localStorage.getItem('avatar-studio:' + seat + ':' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('avatar-studio:' + seat + ':' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
document.body.classList.toggle('obs', obs);
if (obs) document.documentElement.style.background = 'transparent';
$('seat-name').textContent = seat.toUpperCase();

// ── scene ──
const canvas = $('stage');
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
scene.add(new THREE.HemisphereLight(0xffffff, 0x302040, 1.6));
const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(1.2, 2.5, 2.5); scene.add(key);
const rim = new THREE.DirectionalLight(0x18ffb4, 0.9); rim.position.set(-2, 2, -1.5); scene.add(rim);
let avatar = null;
function setAvatar(a) { if (avatar) scene.remove(avatar.root); avatar = a; scene.add(a.root); a.propsM ||= measureRig(a); a.outfit ||= new Outfit(a); a.outfit.key = ''; smooth = new PoseSmoother({ rest: idlePose(a.rest) }); frame(); configureProps(); }
// ── props (props.mjs): this page runs my hat, glove, mic and books from my own tracking, and sends where they are ──
const propSpace = new THREE.Group(); scene.add(propSpace);
const props = { sim: new PropSim(), view: new PropView(propSpace, { gearUrl: id => uploadedVrmUrl(link, id) }), hands: { left: null, right: null }, sentAt: 0 };
// Not on a show link: the built-in cap and mic, to try it out.
const TRY_PROPS = cleanPropsConfig({ seats: [{ hat: 'cap', glove: '', hand: 'r', mic: 'mic' }, {}] }, PROPS_DEFAULTS, []);
function propsFor() {
  if (!lastAv) return { cfg: TRY_PROPS, i: 0, gear: [] };
  const i = lastAv.seats.findIndex(x => x.seat === seat);
  return { cfg: i < 0 ? null : lastAv.props, i: Math.max(0, i), gear: lastAv.gear };
}
// The show's books, boiled down for recognising one in my hands (held.mjs describeImage).
function loadCoverDescs(books = []) {
  const key = books.map(b => b.img).join('|'); if (key === held.coverKey) return; held.coverKey = key; held.covers = [];
  books.forEach((b, i) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { try { if (held.coverKey === key) held.covers.push({ i, d: describeImage(im) }); } catch { /* not readable */ } }; im.src = b.img; });
}
function configureProps() {
  const { cfg, i, gear } = propsFor(), m = avatar?.propsM || null;
  loadCoverDescs(cfg?.books || []);
  props.view.setup(cfg, i, gear, m);
  if (m) props.sim.configure(cfg?.on ? cfg.seats?.[i] : null, cfg?.on ? boxBooks(cfg, i) : [], m, gear || []);
  paintBooks();
}
function frame() {
  if (!avatar) return;
  const keep = avatar.root.position.clone(); avatar.root.position.set(0, 0, 0);
  avatar.root.updateMatrixWorld(true);
  // Fit the shot from the top of the head down: chest up ~0.6 m, waist up ~1 m, or the whole figure.
  const box = new THREE.Box3().setFromObject(avatar.root), top = box.max.y + 0.04, shot = $('shot')?.value || store.get('shot', 'waist');
  const span = shot === 'full' ? top - box.min.y + 0.08 : shot === 'waist' ? 1.0 : 0.62, y = top - span / 2;
  const dist = (span / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(0, y + 0.03, dist + 0.3); camera.lookAt(0, y, 0);
  avatar.root.position.copy(keep);
}
function resize() {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
function background() {
  const bg = obs ? 'transparent' : ($('bg')?.value || store.get('bg', 'dark'));
  scene.background = bg === 'green' ? new THREE.Color(0x00b140) : bg === 'dark' ? new THREE.Color(0x120a1e) : null;
}

// ── tracking state ──
let tracker = null, video = null, latest = null, rawFace = null, cal = loadCal();
const depthState = { arms: cal.arms || null }; // measured arm lengths + smoothing for arm depth (mirror-depth.mjs)
let rawPose = null; // the latest tracked body points, for calibration
// Record 10 seconds (store, 2026-12-30): the tracked points only -- never video -- saved to a file to send in, so the
// motion can be tuned on real movement. replay() plays one back through this page.
const rec = { on: false, until: 0, frames: [], start: 0 };
// What I'm holding (held.mjs): the detector loads the first time it's needed.
const held = { detector: null, loading: null, tracker: new HeldTracker(), lastDetect: 0, lastImg: 0, was: false, label: '', canvas: null, item: null, covers: [], coverKey: '', cover: null };
const poseFilter = new LandmarkFilter({ minCutoff: 1.0, beta: 1.5 }), imageFilter = new LandmarkFilter({ minCutoff: 1.0, beta: 1.5 });
let smooth = new PoseSmoother(), move = null;
const exprSmooth = new ExpressionSmoother();
const stats = { trackFrames: 0, renderFrames: 0, trackFps: 0, renderFps: 0, ms: {}, latency: 0, since: performance.now() };
function loadCal() { const c = store.get('cal', null); return c ? { ...c, head: c.head ? new THREE.Quaternion().fromArray(c.head) : null } : {}; }

async function cameras() {
  const sel = $('camera'); if (!sel || !navigator.mediaDevices?.enumerateDevices) return;
  const list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'), want = store.get('camera', '');
  sel.innerHTML = list.map((d, i) => `<option value="${d.deviceId}">${(d.label || 'Camera ' + (i + 1)).replace(/</g, '&lt;')}</option>`).join('');
  if (want && list.some(d => d.deviceId === want)) sel.value = want;
}
async function start() {
  status('Starting camera…');
  try {
    stop();
    const id = $('camera')?.value || store.get('camera', ''), fps = Number($('fps')?.value || store.get('fps', 30));
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...(id ? { deviceId: { exact: id } } : {}), width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: fps } } });
    video = $('video'); video.srcObject = stream; await video.play();
    const track = stream.getVideoTracks()[0], set = track.getSettings?.() || {};
    if (set.deviceId) store.set('camera', set.deviceId);
    await cameras();
    if (!tracker) { status('Loading tracking models (first time takes a few seconds)…'); tracker = await createTracker({ delegate: $('delegate')?.value || 'GPU' }); }
    status(`Tracking · ${set.width || '?'}×${set.height || '?'} @ ${Math.round(set.frameRate || 0)} fps · ${tracker.delegate}`);
    loop();
  } catch (e) { status('Could not start: ' + e.message, true); }
}
function stop() { if (video?.srcObject) for (const t of video.srcObject.getTracks()) t.stop(); if (video) video.srcObject = null; }
function status(text, bad = false) { const s = $('status'); if (s) { s.textContent = text; s.classList.toggle('bad', bad); } }

// Each new camera frame is tracked once; frames that arrive while one is being tracked are skipped (newest wins).
function loop() {
  if (!video?.srcObject) return;
  const onFrame = (now, meta) => {
    if (!video?.srcObject) return;
    const captured = meta?.captureTime || now, t = performance.now();
    try {
      const r = replaying ? replayFrame(t) : tracker.detect(video, t);
      if (r.pose && !replaying) r.pose = { world: poseFilter.filter(r.pose.world, t), image: imageFilter.filter(r.pose.image, t) };
      if (rec.on) recordFrame(r, t);
      rawPose = r.pose?.world || null;
      // Mirror me / arm depth: applied once here, so this page and the stage see the same motion.
      const m = prepareFrame(r, { mirror: $('mirror')?.checked !== false, depth: $('depth')?.checked !== false, state: depthState });
      rawFace = m.face;
      latest = { ...solve(m, avatar.rest, cal, { swapEyes: $('swap-eyes')?.checked }), captured, hands: r.hands, poseImage: r.pose?.image || null, faceImage: r.face?.image || null };
      stats.ms = r.ms; stats.trackFrames++;
      share(m, t);
      { const a = assignHands(m.hands || [], m.pose?.image || null); props.hands = { left: a.left?.world || null, right: a.right?.world || null }; }
      if ($('held')?.checked !== false && !replaying) heldTick(r, m, t); else if (held.was) { held.was = false; sendHeld(null); }
      // Whole body: the rest position is where your head was at calibration (or when tracking first saw you).
      if (!cal.pos && m.face?.matrix) { cal.pos = [12, 13, 14].map(i => m.face.matrix[i]); store.set('cal', { ...cal, head: cal.head ? cal.head.toArray() : null }); }
    } catch (e) { console.warn('tracking frame failed', e); }
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onFrame); else requestAnimationFrame(n => onFrame(n, null));
  };
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onFrame); else requestAnimationFrame(n => onFrame(n, null));
}

// ── render ──
let last = performance.now();
const rootTarget = new THREE.Vector3();
function render(now) {
  requestAnimationFrame(render);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (avatar) {
    let bones = smooth.update(latest?.bones || {}, now);
    const mv = move ? evalMove(move.name, Math.max(0, now - move.start), avatar.rest) : null;
    if (move && !mv) move = null;
    bones = applyMove(bones, mv);
    avatar.setPose(bones);
    avatar.setExpressions(exprSmooth.update(latest?.expr || null, now));
    { const { cfg, i, gear } = propsFor(); avatar.outfit?.apply(cfg?.seats?.[i]?.look || {}, liveLook(cfg?.on ? cfg.seats?.[i] : null, gear, props.lastWire)); }
    avatar.update(dt);
    const root = latest?.root;
    avatar.root.position.lerp(rootTarget.set(root?.x || 0, root?.y || 0, root?.z || 0), 0.2);
    if (avatar.propsM) {
      props.sim.step(avatar, props.hands, dt, now, id => props.view.boxOf(id), id => props.view.mountOf(id));
      const d = props.sim.wire(now); props.lastWire = d.p;
      props.view.draw(avatar, d.p, false, d.n);
      if (d.n !== props.shownNext) { props.shownNext = d.n; paintBooks(); }
      if (now - props.sentAt >= 50 && d.p.length) {
        props.sentAt = now; local?.postMessage({ type: 'props', seat, d });
        if (link.on) try { link.ws.send(JSON.stringify({ type: 'props', d })); } catch { /* reconnects */ }
      }
    }
    if (!held.item) { held.item = new HeldItem(scene); held.item.coverOf = i => (propsFor().cfg?.books || [])[i]?.img || null; }
    held.item.update(avatar, now, $('held')?.checked !== false);
  }
  renderer.render(scene, camera);
  stats.renderFrames++;
  if (latest?.captured) stats.latency = 0.9 * stats.latency + 0.1 * (performance.now() - latest.captured);
  if (now - stats.since > 1000) {
    const s = (now - stats.since) / 1000;
    stats.trackFps = stats.trackFrames / s; stats.renderFps = stats.renderFrames / s; stats.trackFrames = stats.renderFrames = 0; stats.since = now;
    hud();
  }
  if ($('preview-on')?.checked) drawPreview();
}
function hud() {
  const el = $('hud'); if (!el) return;
  const p = latest?.present || {}, ms = stats.ms || {}, f = n => (n == null ? '–' : n.toFixed(1));
  el.innerHTML = `<b>${stats.trackFps.toFixed(0)}</b> tracked fps · <b>${stats.renderFps.toFixed(0)}</b> drawn fps · camera→avatar <b class="${stats.latency > 100 ? 'warn' : ''}">${stats.latency.toFixed(0)} ms</b><br>` +
    `face ${f(ms.face)} ms · body ${f(ms.pose)} ms · hands ${f(ms.hands)} ms<br>` +
    ['face', 'pose', 'left', 'right'].map(k => `<span class="${p[k] ? 'on' : 'off'}">${{ face: 'FACE', pose: 'BODY', left: 'LEFT HAND', right: 'RIGHT HAND' }[k]}</span>`).join(' ') +
    (held.label ? `<br>holding: <span class="on">${held.label.replace(/[<>&]/g, '')}</span>` : '') +
    `<br>stage: <span class="${link.on ? 'on' : 'off'}">${link.token ? (link.on ? 'LINKED' : 'CONNECTING…') : 'NOT LINKED'}</span>${link.gesture ? ' · gesture: ' + link.gesture : ''}`;
}
// Camera preview with the tracked points, to see what the tracker sees.
function drawPreview() {
  const c = $('preview'); if (!c || !video?.videoWidth) return;
  const w = c.width = 320, h = c.height = Math.round(320 * video.videoHeight / video.videoWidth), g = c.getContext('2d');
  g.save(); g.translate(w, 0); g.scale(-1, 1); g.drawImage(video, 0, 0, w, h);
  const dots = (pts, color, r = 2) => { if (!pts) return; g.fillStyle = color; for (const p of pts) { g.beginPath(); g.arc(p.x * w, p.y * h, r, 0, 7); g.fill(); } };
  dots(latest?.faceImage?.filter((_, i) => i % 6 === 0), '#18ffb4', 1);
  dots(latest?.poseImage?.slice(11, 17), '#ffcc00', 3);
  for (const hnd of latest?.hands || []) dots(hnd.image, '#ff4fd8', 2);
  g.restore();
}

// ── the avatar stage: this seat's motion out, moves and the picked character in ──
const hashParams = new URLSearchParams(location.hash.slice(1));
const link = { token: hashParams.get('avatar'), store: hashParams.get('store'), worker: hashParams.get('worker'), ws: null, on: false, retry: 0, sentAt: 0, gesture: '' };
const local = 'BroadcastChannel' in window ? new BroadcastChannel('mana-avatar') : null;
const gestures = new GestureWatcher();
let manual = !!params.get('vrm'), wearing = '';
function share(r, t) {
  const d = encodeFrame(r, cal, t);
  local?.postMessage({ type: 'pose', seat, d });
  if (link.on && t - link.sentAt >= 33) { link.sentAt = t; try { link.ws.send(JSON.stringify({ type: 'pose', d })); } catch { /* reconnects */ } }
  const g = gestures.update(gestureIn(decodeFrame(d)?.frame), t);
  if (g) {
    link.gesture = g + ' ' + new Date().toLocaleTimeString();
    local?.postMessage({ type: 'gesture', seat, name: g });
    if (link.on) try { link.ws.send(JSON.stringify({ type: 'gesture', name: g })); } catch { /* reconnects */ }
  }
}
function linkConnect() {
  if (!link.token || !link.store || !link.worker) return;
  const url = new URL(link.worker); url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'; url.pathname = '/live-studio/socket'; url.search = '?store_id=' + encodeURIComponent(link.store);
  const ws = link.ws = new WebSocket(url);
  ws.onopen = () => ws.send(JSON.stringify({ token: link.token, avatar: true, seat }));
  ws.onmessage = ev => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (m.type === 'avatar') { link.on = true; link.retry = 0; follow(m.avatar); }
    if (m.type === 'avatar-error') status(m.error, true);
    if (m.type === 'avatar-move' && m.seat === seat) move = { name: m.move, start: performance.now() };
  };
  ws.onclose = ev => { link.on = false; if (ev.code === 1008) { status('Avatar link expired or revoked -- make a new one in the dashboard (AVATARS).', true); return; } setTimeout(linkConnect, Math.min(30000, 1000 * 2 ** Math.min(link.retry++, 5))); };
}
// Wear the character picked for this seat (here or in the dashboard), unless one was loaded here by hand.
let lastAv = null;
function follow(av) {
  lastAv = av; paintStage(); configureProps();
  const mine = av?.seats?.find(x => x.seat === seat), c = mine && pickCharacter(mine.character, av.characters);
  if (!c || manual || wearing === c.id) return;
  wearing = c.id;
  const p = c.kind === 'mannequin' ? Promise.resolve(createMannequin({ suit: parseInt(c.color.slice(1), 16) }))
    : c.kind === 'upload' ? uploadedVrmUrl(link, c.id).then(u => loadVrm(u))
    : loadVrm(new URL('../../' + c.file, import.meta.url).href);
  p.then(a => { if (wearing === c.id && !manual) { setAvatar(a); status('Avatar: ' + c.name + ' (your character on the show)'); } }).catch(e => { if (wearing === c.id) wearing = ''; status('Could not load ' + c.name + ': ' + e.message, true); });
}

// ── the show stage's settings, right here (the same ones as the dashboard's 3D AVATARS panel) ──
const STAGE_MOVES = [['wave', 'WAVE'], ['celebrate', 'CELEBRATE'], ['point', 'POINT'], ['bow', 'BOW'], ['slam', 'SLAM'], ['shrug', 'SHRUG'], ['thumbsUp', '👍']];
function control(body) {
  if (!link.on) { status('Not connected to the show yet -- open this page from your avatar link.', true); return false; }
  try { link.ws.send(JSON.stringify({ type: 'control', body })); return true; } catch { status('Lost the show connection -- reconnecting.', true); return false; }
}
function paintStage() {
  const box = $('stagebox'); if (!box || !lastAv) return;
  box.hidden = false;
  const busy = document.activeElement;
  const put = (id, fn) => { const el = $(id); if (el && el !== busy) fn(el); };
  for (const k of ['on', 'tags', 'sfx', 'gestures']) put('st-' + k, el => { el.checked = !!lastAv[k]; });
  put('st-layout', el => { el.value = lastAv.layout; });
  for (const k of ['size', 'lift', 'face']) put('st-' + k, el => { el.value = lastAv[k]; });
  const opts = (lastAv.characters || []).map(c => { const o = document.createElement('option'); o.value = c.id; o.textContent = c.name + ' · ' + (c.tag || ''); return o; });
  for (const i of [0, 1]) {
    const s = lastAv.seats[i];
    $('st-host' + i).textContent = 'Host ' + (i + 1) + (s.seat === seat ? ' (you)' : ' (' + s.seat + ')') + ' character';
    put('st-char' + i, el => { el.replaceChildren(...opts.map(o => o.cloneNode(true))); el.value = s.character; });
    put('st-name' + i, el => { el.value = s.name; });
  }
  paintProps();
}
// ── props: what each host has, models from Codex, and the books on the counters ──
const KIND_LABEL = { hat: 'Hat', glove: 'Glove', mic: 'Mic' };
const LOOK_LABELS = {
  top: [['', 'Mana hoodie'], ['Mana-Mariners', 'Mana · Mariners colors · WARNER 24'], ['Mana-Seahawks', 'Mana · Seahawks colors · WARNER 24'], ['Mana-Kraken', 'Mana · Kraken colors · WARNER 24'],
    ['Griffey24', 'Griffey 24 (official)'], ['Lynch24', 'Lynch 24 (official)'], ['Kraken', 'Kraken (official)']],
  hat: [['', 'Mana cap'], ['CapMariners', 'Mariners cap'], ['CapSeahawks', 'Seahawks cap'], ['CapKraken', 'Kraken cap'], ['CapSonics', 'Sonics cap'], ['NoHat', 'No hat']],
  left: [['', 'Hand'], ['Gauntlet', 'Gauntlet']],
  right: [['', 'Hand'], ['Mic', 'Holding the mic']],
};
const LOOK_KEYS = Object.keys(LOOK_LABELS);
function paintProps() {
  if (!lastAv || !$('pr-on')) return;
  const pr = { ...PROPS_DEFAULTS, ...(lastAv.props || {}) }, gear = allGear(lastAv.gear || []), busy = document.activeElement;
  const put = (id, fn) => { const el = $(id); if (el && el !== busy) fn(el); };
  put('pr-on', el => { el.checked = pr.on !== false; });
  put('pr-counter', el => { el.checked = pr.counter !== false; });
  for (const i of [0, 1]) {
    const s = pr.seats[i] || {}, who = lastAv.seats[i];
    $('pr-host' + i).textContent = (who?.name || 'Host ' + (i + 1)) + (who?.seat === seat ? ' (you)' : '');
    for (const k of ['hat', 'glove', 'mic']) put('pr-' + k + i, el => {
      el.replaceChildren(new Option('None', ''), ...gear.filter(g => g.kind === k).map(g => new Option(g.name, g.id)));
      el.value = s[k] || '';
    });
    put('pr-hand' + i, el => { el.value = s.hand === 'l' ? 'l' : 'r'; });
    for (const k of LOOK_KEYS) put('lk-' + k + i, el => {
      if (!el.options.length) el.replaceChildren(...LOOK_LABELS[k].map(([v, t]) => new Option(t, v)));
      el.value = s.look?.[k] || '';
    });
  }
  paintBooks();
}
function saveProps(extra = {}) {
  if (!lastAv) return;
  const next = { on: $('pr-on').checked, counter: $('pr-counter').checked,
    seats: [0, 1].map(i => ({ hat: $('pr-hat' + i).value, glove: $('pr-glove' + i).value, hand: $('pr-hand' + i).value, mic: $('pr-mic' + i).value,
      look: Object.fromEntries(LOOK_KEYS.map(k => [k, $('lk-' + k + i).value])) })), ...extra };
  if (control({ action: 'settings', avatar: { props: next } })) status('Props saved to the show.');
}
// The book box: this week's FOC books (the store's public preorder list). Everything loaded goes in my box; tap a
// cover to make it the next one out, x to take it out of my box.
let bookList = [];
const myIndex = () => Math.max(0, propsFor().i);
function paintBooks() {
  const grid = $('bk-grid'); if (!grid || !lastAv) return;
  const books = lastAv.props?.books || [], me = myIndex(), bit = me === 1 ? 2 : 1;
  const seen = new Set(books.map(b => b.img));
  const all = [...books.map((b, i) => ({ ...b, i })), ...bookList.filter(b => !seen.has(b.img)).map(b => ({ ...b, box: 0, i: -1 }))];
  const mine = all.filter(b => b.box & bit), rest = all.filter(b => !(b.box & bit));
  $('bk-count').textContent = mine.length ? mine.length + ' in your box' : 'Your box is empty';
  grid.replaceChildren(...[...mine, ...rest].map(b => {
    const d = document.createElement('div'); d.className = 'bk' + (b.box & bit ? ' in' : '') + (b.i >= 0 && b.i === props.shownNext ? ' next' : '');
    const img = document.createElement('img'); img.src = b.img; img.loading = 'lazy'; img.alt = b.label || 'cover'; d.append(img);
    if (b.ratio) { const r = document.createElement('i'); r.textContent = '1:' + b.ratio; d.append(r); }
    if (b.i >= 0 && b.i === props.shownNext) { const t = document.createElement('b'); t.textContent = 'NEXT'; d.append(t); }
    if (b.box & bit) { const x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.textContent = '×'; x.title = 'Take out of my box'; x.onclick = ev => { ev.stopPropagation(); saveProps({ books: toggleBox(books, b.img, me, false) }); }; d.append(x); }
    d.title = b.label || ''; d.tabIndex = 0;
    d.onclick = () => {
      if (b.box & bit) { props.sim.setNext(b.i); props.shownNext = null; status('Next out of the box: ' + (b.label || 'that cover')); }
      else saveProps({ books: toggleBox(books, b.img, me, true, b) });
    };
    return d;
  }));
}
async function loadBooks() {
  if (!link.worker || !link.store) { status('Open this page from your avatar link to load the show\'s books.', true); return; }
  const u = new URL('/public/preorders', link.worker); u.searchParams.set('store_id', link.store);
  status('Loading this week\'s FOC books…');
  try {
    const d = await (await fetch(u)).json();
    bookList = (d.families || []).flatMap(f => (f.variants || []).map(v => ({ img: v.coverImageUrl, label: (f.title || '') + (v.variantLabel ? ' · ' + v.variantLabel : ''), ratio: v.ratioThreshold > 1 ? v.ratioThreshold : 0 })))
      .filter(b => /^https:\/\//.test(b.img || ''));
    if (!bookList.length) { status('No books on the preorder list right now.', true); return; }
    saveProps({ books: loadBox(lastAv?.props?.books || [], bookList, myIndex()) });
    status(bookList.length + ' books in your box. Reach in and close your hand to pull one out.');
  } catch (e) { status('Could not load the books: ' + e.message, true); }
}
function bindProps() {
  if (!$('pr-on')) return;
  for (const id of ['pr-on', 'pr-counter', 'pr-hat0', 'pr-glove0', 'pr-hand0', 'pr-mic0', 'pr-hat1', 'pr-glove1', 'pr-hand1', 'pr-mic1', ...[0, 1].flatMap(i => LOOK_KEYS.map(k => 'lk-' + k + i))]) $(id).addEventListener('change', () => saveProps());
  $('pr-reset').onclick = () => { const { cfg, i } = propsFor(); props.sim.reset(cfg?.on ? cfg.seats?.[i] : null); status('Your props are back where they start.'); };
  $('bk-load').onclick = loadBooks;
  $('bk-clear').onclick = () => saveProps({ books: loadBox(lastAv?.props?.books || [], [], myIndex()) });
  let picked = null;
  $('gear-file').addEventListener('change', e => { picked = e.target.files?.[0] || null; });
  $('gear-up').onclick = async () => {
    if (!picked) { status('Pick a .glb file first.', true); return; }
    if (!link.token) { status('Open this page from your avatar link to upload.', true); return; }
    if (picked.size > 20 * 1024 * 1024) { status('That model is over 20 MB.', true); return; }
    const kind = $('gear-kind').value, name = picked.name.replace(/\.[^.]+$/, '');
    $('gear-up').disabled = true; status('Uploading ' + picked.name + '…');
    try {
      const d = await uploadGear(link, picked, name, kind, $('gear-fit')?.checked ? 'rig' : ''); follow(d.avatar);
      status(name + ' is in the ' + KIND_LABEL[kind].toLowerCase() + ' list. Pick it for a host above.');
    } catch (e) { status('Upload failed: ' + e.message, true); }
    finally { $('gear-up').disabled = false; }
  };
}
function saveStage() {
  if (!lastAv) return;
  const n = id => Number($(id).value);
  const next = { on: $('st-on').checked, tags: $('st-tags').checked, sfx: $('st-sfx').checked, gestures: $('st-gestures').checked, layout: $('st-layout').value, size: n('st-size'), lift: n('st-lift'), face: n('st-face'),
    seats: lastAv.seats.map((s, i) => ({ seat: s.seat, name: $('st-name' + i).value, character: $('st-char' + i).value })) };
  if (control({ action: 'settings', avatar: next })) status('Saved to the show.');
}
function bindStage() {
  const box = $('stagebox'); if (!box) return;
  bindProps();
  for (const id of ['st-on', 'st-tags', 'st-sfx', 'st-gestures', 'st-layout', 'st-size', 'st-lift', 'st-face', 'st-name0', 'st-name1']) $(id).addEventListener('change', saveStage);
  // Picking my own character here means I want to wear it, not whatever file I loaded by hand.
  for (const i of [0, 1]) $('st-char' + i).addEventListener('change', () => { if (lastAv?.seats[i]?.seat === seat) { manual = false; wearing = ''; } saveStage(); });
  $('st-moves').replaceChildren(...STAGE_MOVES.map(([m, label]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = () => { move = { name: m, start: performance.now() }; control({ action: 'move', seat, move: m }); }; return b; }));
  let picked = null;
  $('vrm-file').addEventListener('change', e => { picked = e.target.files?.[0] || null; const show = !!(picked && link.token); $('upload').hidden = !show; $('upload-help').hidden = !show; });
  $('upload').onclick = async () => {
    if (!picked) return;
    if (picked.size > 60 * 1024 * 1024) { status('That file is over 60 MB -- too big to upload.', true); return; }
    const b = $('upload'), name = picked.name.replace(/\.[^.]+$/, '');
    b.disabled = true; status('Uploading ' + picked.name + ' (' + (picked.size / 1048576).toFixed(1) + ' MB)…');
    try {
      const d = await uploadVrm(link, seat, picked, name);
      manual = false; wearing = d.id; follow(d.avatar);
      status('Uploaded. ' + name + ' is your character on the show now, and it is in the character list.');
      b.hidden = true; $('upload-help').hidden = true;
    } catch (e) { status('Upload failed: ' + e.message, true); } finally { b.disabled = false; }
  };
}

// ── what I'm holding: find it, cut it out, send it with where it sits in my hands ──
function heldTick(r, m, t) {
  if (!held.detector) { held.loading ||= createObjectDetector({ delegate: $('delegate')?.value || 'GPU' }).then(d => { held.detector = d; }).catch(e => { console.warn('object detector failed', e); held.loading = null; }); return; }
  if (t - held.lastDetect < HELD_TIMING.detectEveryMs) return;
  held.lastDetect = t;
  const aspect = video.videoWidth / video.videoHeight;
  const cur = held.tracker.update(pickHeld(held.detector.detect(video, t), r.hands) || handsBox(r.hands, r.pose?.image || null, aspect), t);
  const geo = cur ? holdGeometry(cur.box, m, { mirror: $('mirror')?.checked !== false, aspect }) : null;
  if (!geo) { held.cover = null; if (held.was) { held.was = false; held.label = ''; sendHeld(null); } return; }
  const d = { r: geo.rel, s: sidesCode(geo.sides) };
  if (t - held.lastImg >= HELD_TIMING.imageEveryMs || !held.was) {
    held.canvas ||= document.createElement('canvas'); d.img = cropToJpeg(video, cur.box, held.canvas); held.lastImg = t;
    // One of the show's books? Then the stage draws its real cover.
    if (d.img && held.covers.length) { held.cover = bestCover(describeImage(held.canvas), held.covers); }
  }
  if (held.cover != null) d.c = held.cover;
  held.was = true; held.label = cur.label;
  sendHeld(d);
}
function sendHeld(d) {
  held.item?.set(cleanHeld(d), performance.now());
  local?.postMessage({ type: 'held', seat, d });
  if (link.on) try { link.ws.send(JSON.stringify({ type: 'held', d })); } catch { /* reconnects */ }
}

// ── record 10 seconds / play a recording back ──
const round = (x, k = 1e4) => Math.round(x * k) / k;
const pts = (list, keep = []) => list?.map(p => { const o = { x: round(p.x), y: round(p.y), z: round(p.z ?? 0) }; for (const k of keep) if (p[k] != null) o[k] = round(p[k], 100); return o; }) || null;
function recordFrame(r, t) {
  if (t > rec.until) return finishRecording();
  rec.frames.push({
    t: Math.round(t - rec.start),
    face: r.face ? { matrix: Array.from(r.face.matrix || [], x => round(x)), blendshapes: Object.fromEntries(Object.entries(r.face.blendshapes || {}).filter(([, v]) => v > 0.01).map(([k, v]) => [k, round(v, 1000)])) } : null,
    pose: r.pose ? { world: pts(r.pose.world, ['visibility']), image: pts(r.pose.image, ['visibility']) } : null,
    hands: (r.hands || []).map(h => ({ label: h.label, world: pts(h.world), image: pts(h.image) })),
  });
}
function startRecording() {
  if (!tracker) return status('Start the camera first.', true);
  Object.assign(rec, { on: true, start: performance.now(), until: performance.now() + 10000, frames: [] });
  status('Recording 10 seconds of tracking (points only, no video) -- reach, lean, hold something up…');
}
function finishRecording() {
  rec.on = false;
  const out = { v: 1, kind: 'mana-avatar-recording', at: new Date().toISOString(), video: video ? { w: video.videoWidth, h: video.videoHeight } : null,
    settings: { mirror: $('mirror')?.checked !== false, depth: $('depth')?.checked !== false, body: $('body')?.checked !== false, collide: $('collide')?.checked !== false },
    cal: { ...cal, head: cal.head ? cal.head.toArray() : null }, frames: rec.frames };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' }));
  a.download = `avatar-recording-${out.at.slice(0, 19).replace(/[:T]/g, '-')}.json`;
  document.body.append(a); a.click(); a.remove();
  status(`Saved ${rec.frames.length} frames to ${a.download} -- send that file over.`);
}
let replaying = null;
function replayFrame(t) {
  const r = replaying; if (!r) return null;
  const at = (t - r.start) % (r.frames.at(-1).t + 1);
  let f = r.frames[0]; for (const x of r.frames) { if (x.t <= at) f = x; else break; }
  return { face: f.face, pose: f.pose, hands: f.hands || [], ms: {} };
}
// Plays a saved recording through this page (looping) in place of the camera. Pass the parsed JSON; null stops.
function replay(recording) {
  if (!recording) { replaying = null; return; }
  if (recording.kind !== 'mana-avatar-recording' || !recording.frames?.length) throw new Error('not an avatar recording');
  replaying = { frames: recording.frames, start: performance.now() };
  if (!video?.srcObject) {
    // No camera: drive the loop from the page's own clock.
    const tick = () => { if (!replaying) return; video = video || { videoWidth: recording.video?.w || 1280, videoHeight: recording.video?.h || 720 }; fakeTick(performance.now()); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
}
function fakeTick(t) {
  const r = replayFrame(t); if (!r) return;
  const m = prepareFrame(r, { mirror: $('mirror')?.checked !== false, depth: $('depth')?.checked !== false, state: depthState });
  rawFace = m.face; rawPose = r.pose?.world || null;
  latest = { ...solve(m, avatar.rest, cal, { swapEyes: $('swap-eyes')?.checked }), captured: t, hands: r.hands, poseImage: r.pose?.image || null, faceImage: null };
  share(m, t);
}

// ── calibration: sit as you normally do, look at the camera, relaxed face, mouth closed ──
async function calibrate() {
  if (!tracker) return status('Start the camera first.', true);
  const samples = [];
  const bodies = [];
  for (let n = 3; n > 0; n--) { status(`Calibrating in ${n}… look at the camera, relaxed face, mouth closed, arms stretched straight out to the sides`); await new Promise(r => setTimeout(r, 700)); }
  const end = performance.now() + 1500;
  while (performance.now() < end) { if (rawFace) samples.push(rawFace); if (rawPose) bodies.push(rawPose); await new Promise(r => setTimeout(r, 50)); }
  if (!samples.length) return status('No face seen -- check the camera and lighting, then try again.', true);
  const avg = k => samples.reduce((n, s) => n + Number(s.blendshapes?.[k] || 0), 0) / samples.length;
  const head = headRotation(samples[samples.length - 1].matrix);
  const lastM = samples[samples.length - 1].matrix;
  cal = { head, blink: (avg('eyeBlinkLeft') + avg('eyeBlinkRight')) / 2, jaw: avg('jawOpen'), mirrored: $('mirror')?.checked !== false,
    pos: lastM ? [12, 13, 14].map(i => lastM[i]) : null, body: $('body')?.checked !== false, collide: $('collide')?.checked !== false,
    arms: measureArms(bodies) };
  depthState.arms = cal.arms; depthState.dz = {};
  store.set('cal', { ...cal, head: head ? head.toArray() : null });
  status(cal.arms ? 'Calibrated. Your resting face, head, body position and arm length are set.' : 'Calibrated the face and body position -- your arms weren\'t both seen stretched out, so arm depth uses typical lengths. Try again with both arms straight out.', !cal.arms);
}

// ── controls ──
function bind() {
  for (const [id, k] of [['bg', 'bg'], ['shot', 'shot'], ['fps', 'fps']]) { const el = $(id); if (!el) continue; el.value = store.get(k, el.value); el.onchange = () => { store.set(k, el.value); background(); frame(); }; }
  const sw = $('swap-eyes'); if (sw) { sw.checked = store.get('swapEyes', false); sw.onchange = () => store.set('swapEyes', sw.checked); }
  // The calibrated head turn flips with the picture (S R S is (x, -y, -z, w) for a mirror across x), so a calibration
  // made with the mirror off still reads as "straight ahead" with it on, and the other way round.
  const matchCal = on => {
    if (!!cal.mirrored === on || !(cal.head || cal.pos)) return;
    if (cal.head) cal.head = new THREE.Quaternion(cal.head.x, -cal.head.y, -cal.head.z, cal.head.w);
    if (cal.pos) cal.pos = [-cal.pos[0], cal.pos[1], cal.pos[2]];
    cal.mirrored = on; store.set('cal', { ...cal, head: cal.head ? cal.head.toArray() : null });
  };
  const mi = $('mirror'); if (mi) { mi.checked = store.get('mirror', true); matchCal(mi.checked); mi.onchange = () => { store.set('mirror', mi.checked); matchCal(mi.checked); }; }
  const bo = $('body'); if (bo) { bo.checked = store.get('body', true); cal.body = bo.checked; bo.onchange = () => { store.set('body', bo.checked); cal.body = bo.checked; }; }
  const co = $('collide'); if (co) { co.checked = store.get('collide', true); cal.collide = co.checked; co.onchange = () => { store.set('collide', co.checked); cal.collide = co.checked; }; }
  if ($('record')) $('record').onclick = startRecording;
  const ho = $('held'); if (ho) { ho.checked = store.get('held', true); ho.onchange = () => store.set('held', ho.checked); }
  const de = $('depth'); if (de) { de.checked = store.get('depth', true); de.onchange = () => { store.set('depth', de.checked); depthState.dz = {}; }; }
  $('start').onclick = start; $('calibrate').onclick = calibrate;
  $('camera').onchange = () => { store.set('camera', $('camera').value); start(); };
  $('vrm-file').onchange = async e => {
    const f = e.target.files?.[0]; if (!f) return;
    status('Loading ' + f.name + '…');
    manual = true;
    try { setAvatar(await loadVrm(URL.createObjectURL(f))); status('Avatar: ' + f.name); } catch (err) { status('Could not load that avatar: ' + err.message, true); }
  };
  $('mannequin').onclick = () => { manual = true; setAvatar(createMannequin()); status('Avatar: built-in test mannequin'); };
  $('blank').onclick = () => { manual = true; loadBlank(); };
}

resize(); background(); bind(); bindStage();
// The blank cartoon test avatar (assets/avatars/mana-blank.vrm, built by scripts/avatar/build-test-avatar.mjs) is the
// default; the jointed mannequin shows until it loads, and stays if it cannot.
const BLANK = new URL('../../assets/avatars/mana-blank.vrm', import.meta.url).href;
function loadBlank(isDefault = false) { return loadVrm(BLANK).then(a => { if (isDefault && (wearing || manual)) return; setAvatar(a); status('Avatar: blank cartoon test avatar (rigged VRM)'); }).catch(e => status('Could not load the blank avatar: ' + e.message, true)); }
setAvatar(createMannequin());
const vrmUrl = params.get('vrm');
if (vrmUrl) loadVrm(vrmUrl).then(setAvatar).catch(e => status('Could not load ' + vrmUrl + ': ' + e.message, true));
else loadBlank(true);
linkConnect();
requestAnimationFrame(render);
cameras();
if (obs || params.get('autostart') === '1') start();
window.avatarStudio = { get stats() { return stats; }, get latest() { return latest; }, set latest(v) { latest = v; }, get avatar() { return avatar; }, get link() { return link; }, playMove(name) { move = { name, start: performance.now() }; }, start, calibrate, replay, startRecording };
