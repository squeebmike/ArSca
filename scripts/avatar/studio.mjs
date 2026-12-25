// Avatar Studio page (avatar-studio.html): one seat = one person = one webcam. Open the page once per person
// (?seat=shawn, ?seat=champ) -- each keeps its own camera, avatar and calibration. ?obs=1 hides the controls and uses a
// transparent background for an OBS Browser Source.
import * as THREE from '../../assets/vendor/three-0.160.0.module.min.js';
import { solve } from './solve.mjs';
import { headRotation } from './solve.mjs';
import { PoseSmoother, ExpressionSmoother, LandmarkFilter } from './filter.mjs';
import { createMannequin, loadVrm } from './rig.mjs';
import { createTracker } from './tracker.mjs';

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
function setAvatar(a) { if (avatar) scene.remove(avatar.root); avatar = a; scene.add(a.root); frame(); }
function frame() {
  if (!avatar) return;
  avatar.root.updateMatrixWorld(true);
  // Fit the shot from the top of the head down: chest up ~0.6 m, waist up ~1 m, or the whole figure.
  const box = new THREE.Box3().setFromObject(avatar.root), top = box.max.y + 0.04, shot = $('shot')?.value || store.get('shot', 'waist');
  const span = shot === 'full' ? top - box.min.y + 0.08 : shot === 'waist' ? 1.0 : 0.62, y = top - span / 2;
  const dist = (span / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(0, y + 0.03, dist + 0.3); camera.lookAt(0, y, 0);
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
const poseFilter = new LandmarkFilter({ minCutoff: 1.0, beta: 1.5 }), imageFilter = new LandmarkFilter({ minCutoff: 1.0, beta: 1.5 });
const smooth = new PoseSmoother(), exprSmooth = new ExpressionSmoother();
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
      const r = tracker.detect(video, t);
      if (r.pose) r.pose = { world: poseFilter.filter(r.pose.world, t), image: imageFilter.filter(r.pose.image, t) };
      rawFace = r.face;
      latest = { ...solve(r, avatar.rest, cal, { swapEyes: $('swap-eyes')?.checked }), captured, hands: r.hands, poseImage: r.pose?.image || null, faceImage: r.face?.image || null };
      stats.ms = r.ms; stats.trackFrames++;
    } catch (e) { console.warn('tracking frame failed', e); }
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onFrame); else requestAnimationFrame(n => onFrame(n, null));
  };
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onFrame); else requestAnimationFrame(n => onFrame(n, null));
}

// ── render ──
let last = performance.now();
function render(now) {
  requestAnimationFrame(render);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (avatar) {
    const bones = smooth.update(latest?.bones || {}, now);
    avatar.setPose(bones);
    avatar.setExpressions(exprSmooth.update(latest?.expr || null, now));
    avatar.update(dt);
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
    ['face', 'pose', 'left', 'right'].map(k => `<span class="${p[k] ? 'on' : 'off'}">${{ face: 'FACE', pose: 'BODY', left: 'LEFT HAND', right: 'RIGHT HAND' }[k]}</span>`).join(' ');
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

// ── calibration: sit as you normally do, look at the camera, relaxed face, mouth closed ──
async function calibrate() {
  if (!tracker) return status('Start the camera first.', true);
  const samples = [];
  for (let n = 3; n > 0; n--) { status(`Calibrating in ${n}… look at the camera, relaxed face, mouth closed`); await new Promise(r => setTimeout(r, 700)); }
  const end = performance.now() + 1200;
  while (performance.now() < end) { if (rawFace) samples.push(rawFace); await new Promise(r => setTimeout(r, 50)); }
  if (!samples.length) return status('No face seen -- check the camera and lighting, then try again.', true);
  const avg = k => samples.reduce((n, s) => n + Number(s.blendshapes?.[k] || 0), 0) / samples.length;
  const head = headRotation(samples[samples.length - 1].matrix);
  cal = { head, blink: (avg('eyeBlinkLeft') + avg('eyeBlinkRight')) / 2, jaw: avg('jawOpen') };
  store.set('cal', { ...cal, head: head ? head.toArray() : null });
  status('Calibrated. Your resting face and head position are now "neutral".');
}

// ── controls ──
function bind() {
  for (const [id, k] of [['bg', 'bg'], ['shot', 'shot'], ['fps', 'fps']]) { const el = $(id); if (!el) continue; el.value = store.get(k, el.value); el.onchange = () => { store.set(k, el.value); background(); frame(); }; }
  const sw = $('swap-eyes'); if (sw) { sw.checked = store.get('swapEyes', false); sw.onchange = () => store.set('swapEyes', sw.checked); }
  $('start').onclick = start; $('calibrate').onclick = calibrate;
  $('camera').onchange = () => { store.set('camera', $('camera').value); start(); };
  $('vrm-file').onchange = async e => {
    const f = e.target.files?.[0]; if (!f) return;
    status('Loading ' + f.name + '…');
    try { setAvatar(await loadVrm(URL.createObjectURL(f))); status('Avatar: ' + f.name); } catch (err) { status('Could not load that avatar: ' + err.message, true); }
  };
  $('mannequin').onclick = () => { setAvatar(createMannequin()); status('Avatar: built-in test mannequin'); };
  $('blank').onclick = () => loadBlank();
}

resize(); background(); bind();
// The blank cartoon test avatar (assets/avatars/mana-blank.vrm, built by scripts/avatar/build-test-avatar.mjs) is the
// default; the jointed mannequin shows until it loads, and stays if it cannot.
const BLANK = new URL('../../assets/avatars/mana-blank.vrm', import.meta.url).href;
function loadBlank() { return loadVrm(BLANK).then(a => { setAvatar(a); status('Avatar: blank cartoon test avatar (rigged VRM)'); }).catch(e => status('Could not load the blank avatar: ' + e.message, true)); }
setAvatar(createMannequin());
const vrmUrl = params.get('vrm');
if (vrmUrl) loadVrm(vrmUrl).then(setAvatar).catch(e => status('Could not load ' + vrmUrl + ': ' + e.message, true));
else loadBlank();
requestAnimationFrame(render);
cameras();
if (obs || params.get('autostart') === '1') start();
window.avatarStudio = { get stats() { return stats; }, get latest() { return latest; }, set latest(v) { latest = v; }, get avatar() { return avatar; }, start, calibrate };
