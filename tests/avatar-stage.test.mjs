import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../assets/vendor/three-0.160.0.module.min.js';
import { encodeFrame, decodeFrame } from '../scripts/avatar/wire.mjs';
import { GestureWatcher, gestureIn, handsUp, thumbUp } from '../scripts/avatar/gestures.mjs';
import { MOVES, MOVE_NAMES, evalMove, applyMove, idlePose, moveLength, buildPose, IDLE } from '../scripts/avatar/moves.mjs';
import { AVATAR_DEFAULTS, AVATAR_MOVES, validateAvatar, selectOpen, selectMove, selectLock, selectLive, gestureMove, seatIndex, publicAvatar, VERSUS_MS, GESTURE_COOLDOWN_MS } from '../scripts/avatar/avatar-room.mjs';
import { CHARACTERS, characterById } from '../scripts/avatar/characters.mjs';
import { createMannequin } from '../scripts/avatar/rig.mjs';
import { solve, POSE } from '../scripts/avatar/solve.mjs';
import { PoseSmoother } from '../scripts/avatar/filter.mjs';

// 3D avatars on the show (store, 2026-12-26: "Build 1 2 and 3"): the shared stage, the controls, the character select.
const angle = q => new THREE.Quaternion().angleTo(q);
const rest = createMannequin().rest;

// ── wire: a seat's frame survives the trip and solves the same on the stage ──
const world = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0.1 }));
Object.assign(world[POSE.lShoulder], { x: 0.18, y: -0.45, z: 0, visibility: 1 }); Object.assign(world[POSE.rShoulder], { x: -0.18, y: -0.45, z: 0, visibility: 1 });
Object.assign(world[POSE.lHip], { x: 0.1, y: 0, z: 0, visibility: 1 }); Object.assign(world[POSE.rHip], { x: -0.1, y: 0, z: 0, visibility: 1 });
Object.assign(world[POSE.lElbow], { x: 0.18, y: -0.18, z: 0, visibility: 1 }); Object.assign(world[POSE.lWrist], { x: 0.18, y: 0.07, z: 0, visibility: 1 });
Object.assign(world[POSE.nose], { x: 0, y: -0.62, z: -0.05, visibility: 1 });
const matrix = new THREE.Matrix4().makeRotationY(0.4).toArray();
const frame = { face: { matrix, blendshapes: { jawOpen: 0.5, eyeBlinkLeft: 0.9, mouthSmileLeft: 0.001 } }, pose: { world, image: null }, hands: [] };
{
  const cal = { head: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.1), blink: 0.12, jaw: 0.04 };
  const d = encodeFrame(frame, cal, 1234.5);
  const size = JSON.stringify({ type: 'pose', d }).length;
  assert.ok(size < 4000, 'a frame is small: ' + size + ' bytes');
  assert.ok(!('mouthSmileLeft' in d.f.s), 'near-zero blendshapes are left out');
  const back = decodeFrame(JSON.parse(JSON.stringify(d)));
  assert.equal(back.t, 1235);
  const a = solve(frame, rest, cal), b = solve(back.frame, rest, back.cal);
  for (const n of ['leftUpperArm', 'leftLowerArm', 'neck', 'head', 'spine', 'chest']) assert.ok(a.bones[n].angleTo(b.bones[n]) < 0.01, n + ' solves the same after the trip');
  assert.ok(Math.abs(a.expr.aa - b.expr.aa) < 0.01 && b.expr.blinkLeft === a.expr.blinkLeft);
  // Garbage from a seat never throws: that part just isn't tracked.
  assert.equal(decodeFrame(null), null); assert.equal(decodeFrame({ v: 2 }), null);
  const bad = decodeFrame({ v: 1, f: { m: [1, 2] }, p: { w: ['x'], v: [] }, h: { l: [1, 2, 3], r: 'no' }, c: { h: [NaN, 0, 0, 1] } });
  assert.deepEqual([bad.frame.face, bad.frame.pose, bad.frame.hands.left, bad.frame.hands.right, bad.cal.head], [null, null, null, null, null]);
  assert.ok(solve(bad.frame, rest, bad.cal), 'solving an empty frame is fine');
}

// ── gestures: held, then a cooldown, then let go before it fires again ──
{
  const up = { pose: { world: world.map((p, i) => (i === POSE.lWrist || i === POSE.rWrist ? { x: 0, y: -0.8, z: 0, visibility: 1 } : p)) } };
  assert.equal(handsUp(up.pose), true); assert.equal(handsUp(frame.pose), false);
  assert.equal(gestureIn(up), 'handsUp'); assert.equal(gestureIn(decodeFrame(encodeFrame(frame)).frame), '');
  // A fist with the thumb up (hand world coordinates, y down).
  const hand = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  for (const [base, x] of [[5, 0.02], [9, 0], [13, -0.02], [17, -0.04]]) { hand[base] = { x, y: -0.08, z: 0 }; hand[base + 1] = { x, y: -0.1, z: 0.02 }; hand[base + 2] = { x, y: -0.08, z: 0.04 }; hand[base + 3] = { x, y: -0.05, z: 0.03 }; }
  hand[1] = { x: 0.03, y: -0.03, z: 0 }; hand[2] = { x: 0.05, y: -0.07, z: 0 }; hand[3] = { x: 0.05, y: -0.11, z: 0 }; hand[4] = { x: 0.05, y: -0.15, z: 0 };
  assert.equal(thumbUp(hand), true);
  const open = hand.map((p, i) => ([8, 12, 16, 20].includes(i) ? { ...p, y: -0.19 } : p));
  assert.equal(thumbUp(open), false, 'an open hand is not a thumbs-up');
  assert.equal(gestureIn({ hands: { right: { world: hand } } }), 'thumbsUp');
  const g = new GestureWatcher({ holdMs: 500, cooldownMs: 4000 });
  assert.equal(g.update('handsUp', 0), ''); assert.equal(g.update('handsUp', 300), '', 'not held long enough');
  assert.equal(g.update('handsUp', 520), 'handsUp', 'held: fires');
  assert.equal(g.update('handsUp', 2000), '', 'still held: fires once');
  g.update('', 2100); g.update('handsUp', 2200);
  assert.equal(g.update('handsUp', 2800), '', 'cooling down');
  g.update('', 4600); g.update('handsUp', 4700);
  assert.equal(g.update('handsUp', 5300), 'handsUp', 'after the cooldown and a fresh hold');
  const flick = new GestureWatcher(); flick.update('thumbsUp', 0); flick.update('', 200);
  assert.equal(flick.update('thumbsUp', 600), '', 'a flicker never adds up to a hold');
}

// ── moves: every one works on the avatar's own skeleton, eases in and out, and is the same every time ──
{
  for (const name of MOVE_NAMES) {
    const len = moveLength(name);
    assert.ok(len >= 1500 && len <= 2500, name + ' length');
    assert.equal(evalMove(name, 0, rest).weight, 0, name + ' starts blended out');
    const mid = evalMove(name, len / 2, rest);
    assert.equal(mid.weight, 1, name + ' full in the middle');
    assert.ok(Object.keys(mid.bones).includes('rightUpperArm'), name + ' moves the arms');
    assert.equal(evalMove(name, len, rest), null, name + ' ends');
    assert.deepEqual(evalMove(name, 700, rest).bones.rightUpperArm.toArray(), evalMove(name, 700, rest).bones.rightUpperArm.toArray(), 'deterministic');
  }
  assert.equal(evalMove('nope', 10, rest), null);
  assert.deepEqual(new Set(MOVE_NAMES), new Set(AVATAR_MOVES), 'the room and the stage know the same moves');
  // Idle: arms down at the sides (not a T-pose), elbows a little bent.
  const idle = idlePose(rest), d = rest.dirs.leftUpperArm.clone().applyQuaternion(idle.leftUpperArm);
  assert.ok(d.y < -0.9, 'idle arm hangs down');
  // The wave raises the right hand above the shoulder; the point aims at the camera.
  const wave = buildPose(MOVES.wave[1][1], rest), w = rest.dirs.rightUpperArm.clone().applyQuaternion(wave.rightUpperArm);
  assert.ok(w.y > 0.4 && w.x < 0, 'wave: right arm up and out to its side');
  const pt = buildPose(MOVES.point[1][1], rest), pd = rest.dirs.rightUpperArm.clone().applyQuaternion(pt.rightUpperArm);
  assert.ok(pd.z > 0.9, 'point: toward the viewer');
  assert.ok(angle(pt.rightIndexIntermediate) < 0.01 && angle(pt.rightMiddleIntermediate) > 1, 'point: index straight, others curled');
  // A move over tracking: full weight wins, zero weight leaves tracking alone.
  const base = { rightUpperArm: new THREE.Quaternion() };
  assert.equal(applyMove(base, null), base);
  assert.ok(angle(applyMove(base, { bones: { rightUpperArm: wave.rightUpperArm }, weight: 1 }).rightUpperArm) > 0.5);
  assert.ok(angle(applyMove(base, { bones: { rightUpperArm: wave.rightUpperArm }, weight: 0 }).rightUpperArm) < 1e-6);
  // Untracked arms sit in (and lost ones return to) the idle pose.
  const sm = new PoseSmoother({ rest: idle });
  assert.ok(sm.update({}, 0).leftUpperArm.angleTo(idle.leftUpperArm) < 1e-6, 'starts in idle');
  let t = 0; const out = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.2);
  for (let i = 0; i < 30; i++) sm.update({ leftUpperArm: out }, (t += 16));
  for (let i = 0; i < 120; i++) sm.update({}, (t += 16));
  assert.ok(sm.q.leftUpperArm.angleTo(idle.leftUpperArm) < 0.05, 'a lost arm goes back to idle, not the T-pose');
}

// ── room rules ──
{
  const a = validateAvatar({ on: true, layout: 'solo-b', face: 999, size: 10, seats: [{ seat: 'Shawn!', name: 'shawn <b>', character: 'robo' }, { seat: 'champ', name: '', character: 'blank' }] });
  assert.equal(a.on, true); assert.equal(a.layout, 'solo-b'); assert.equal(a.face, 70); assert.equal(a.size, 40);
  assert.deepEqual(a.seats[0], { seat: 'shawn', name: 'SHAWN  B', character: 'robo' }); assert.equal(a.seats[1].name, 'CHAMP');
  assert.throws(() => validateAvatar({ layout: 'trio' }), /^Error: Avatar layout/);
  assert.throws(() => validateAvatar({ seats: [{ seat: 'a', character: 'nobody' }, { seat: 'b', character: 'blank' }] }), /Avatar character not found/);
  assert.throws(() => validateAvatar({ seats: [{ seat: 'a', character: 'blank' }, { seat: 'a', character: 'blank' }] }), /two different/);
  assert.equal(validateAvatar({ gestures: 'yes' }).gestures, false, 'only true turns gestures on');
  assert.equal(validateAvatar({ face: 'x' }, { ...AVATAR_DEFAULTS, face: 30 }).face, 30);
  // Select: wraps, a locked side stays put, both locked -> VERSUS with the picks applied and the stage on.
  let sel = selectOpen(AVATAR_DEFAULTS, 1000);
  assert.deepEqual(sel.cursor, [0, 1]);
  sel = selectMove(sel, 0, -1); assert.equal(sel.cursor[0], CHARACTERS.length - 1, 'wraps around');
  let r = selectLock(sel, 0, AVATAR_DEFAULTS, 2000); sel = r.sel; assert.equal(sel.phase, 'pick');
  assert.equal(selectMove(sel, 0, 1).cursor[0], CHARACTERS.length - 1, 'locked: no moving');
  sel = selectLock(sel, 0, AVATAR_DEFAULTS, 2100).sel; assert.equal(sel.locked[0], false, 'tap LOCK again to change your mind');
  sel = selectLock(sel, 0, AVATAR_DEFAULTS, 2200).sel;
  r = selectLock(sel, 1, AVATAR_DEFAULTS, 3000);
  assert.equal(r.sel.phase, 'versus'); assert.equal(r.sel.at, 3000);
  assert.deepEqual(r.avatar.seats.map(s => s.character), [CHARACTERS[CHARACTERS.length - 1].id, CHARACTERS[1].id]); assert.equal(r.avatar.on, true);
  assert.throws(() => selectMove(r.sel, 0, 1), /not open/);
  assert.equal(selectLive(r.sel, 3000 + VERSUS_MS - 1), r.sel); assert.equal(selectLive(r.sel, 3000 + VERSUS_MS + 1), null, 'the splash ends');
  assert.throws(() => selectMove(null, 0, 1), /^Error: Avatar select/);
  // Gestures: only when armed, and not again within the cooldown.
  assert.equal(gestureMove(AVATAR_DEFAULTS, 'handsUp', 0, 10000), '', 'gestures are off by default');
  const armed = { ...AVATAR_DEFAULTS, gestures: true };
  assert.equal(gestureMove(armed, 'handsUp', 0, 10000), 'celebrate');
  assert.equal(gestureMove(armed, 'handsUp', 9000, 10000), '');
  assert.equal(gestureMove(armed, 'handsUp', 10000 - GESTURE_COOLDOWN_MS, 10000), 'celebrate');
  assert.equal(gestureMove(armed, 'wiggle', 0, 10000), '');
  assert.equal(seatIndex(AVATAR_DEFAULTS, 'CHAMP'), 1); assert.equal(seatIndex(AVATAR_DEFAULTS, 0), 0); assert.throws(() => seatIndex(AVATAR_DEFAULTS, 'zed'), /Avatar seat/);
  const pub = publicAvatar(AVATAR_DEFAULTS, null, true);
  assert.equal(pub.linked, true); assert.ok(pub.characters.every(c => c.id && c.name && !('file' in c)), 'characters go out without file paths');
  for (const c of CHARACTERS) { assert.ok(characterById(c.id)); if (c.file) assert.ok(fs.existsSync(c.file), c.file); assert.ok(MOVES[c.intro], c.id + ' intro move exists'); }
}

// ── the Live Studio room, end to end with stand-in sockets ──
{
  const { ManaLiveStudio } = await import('../scripts/live-studio-room.mjs');
  let row = null;
  const sql = { exec(q, ...args) { if (/^SELECT value FROM studio/.test(q)) return { toArray: () => (row ? [{ value: row }] : []) }; if (/^INSERT OR REPLACE INTO studio/.test(q)) row = args[0]; return { toArray: () => [] }; } };
  const sockets = [];
  const ctx = { storage: { sql, setAlarm: async () => {}, transactionSync: f => f() }, getWebSockets: () => sockets.filter(s => !s.closed), acceptWebSocket: s => sockets.push(s) };
  const sock = () => { const s = { att: null, sent: [], closed: false, serializeAttachment(a) { this.att = a; }, deserializeAttachment() { return this.att; }, send(m) { this.sent.push(JSON.parse(m)); }, close(code, why) { this.closed = { code, why }; } }; s.serializeAttachment({ authenticated: false, expires: Date.now() + 5000 }); sockets.push(s); return s; };
  const room = new ManaLiveStudio(ctx, {});
  const { token } = await room.rotateOverlay();
  const link = await room.rotateAvatarLink();
  assert.equal(link.token.length, 72); assert.equal(link.avatar.linked, true);
  const overlay = sock(), stage = sock(), seat = sock(), bad = sock(), wrong = sock();
  await room.webSocketMessage(overlay, JSON.stringify({ token }));
  await room.webSocketMessage(stage, JSON.stringify({ token: link.token, avatar: true }));
  await room.webSocketMessage(seat, JSON.stringify({ token: link.token, avatar: true, seat: 'Shawn' }));
  await room.webSocketMessage(bad, JSON.stringify({ token, avatar: true, seat: 'shawn' }));
  await room.webSocketMessage(wrong, JSON.stringify({ token: link.token }));
  assert.equal(overlay.sent[0].type, 'snapshot'); assert.ok(overlay.sent[0].avatar, 'the overlay snapshot carries the avatar settings');
  assert.equal(stage.att.role, 'stage'); assert.equal(seat.att.role, 'seat'); assert.equal(seat.att.seat, 'shawn');
  assert.equal(stage.sent[0].type, 'avatar');
  assert.ok(bad.closed, 'the overlay link cannot sign in a seat'); assert.ok(wrong.closed, 'the avatar link is not an overlay link');
  // Motion: seat -> stage only, never back to the seats or to the overlays; throttled.
  await room.webSocketMessage(seat, JSON.stringify({ type: 'pose', seat: 'champ', d: { v: 1, t: 1 } }));
  assert.deepEqual(stage.sent.at(-1), { type: 'pose', seat: 'shawn', d: { v: 1, t: 1 } }, 'the room names the seat, not the sender');
  assert.equal(overlay.sent.filter(m => m.type === 'pose').length, 0); assert.equal(seat.sent.filter(m => m.type === 'pose').length, 0);
  await room.webSocketMessage(seat, JSON.stringify({ type: 'pose', d: { v: 1, t: 2 } }));
  assert.equal(stage.sent.filter(m => m.type === 'pose').length, 1, 'a second frame within 28 ms is dropped');
  await room.webSocketMessage(seat, 'x'.repeat(9000)); await room.webSocketMessage(seat, '{not json');
  assert.equal(seat.closed, false, 'junk from a seat is ignored');
  await room.webSocketMessage(overlay, JSON.stringify({ type: 'pose', d: {} }));
  assert.ok(overlay.closed, 'an overlay still cannot send anything but a screen-share answer');
  // Gestures: nothing while off; armed -> the move goes to the stage and the seats.
  await room.webSocketMessage(seat, JSON.stringify({ type: 'gesture', name: 'handsUp' }));
  assert.equal(stage.sent.filter(m => m.type === 'avatar-move').length, 0, 'gestures off: nothing');
  room.avatarControl({ action: 'settings', avatar: { gestures: true } });
  assert.equal(stage.sent.at(-1).type, 'avatar'); assert.equal(stage.sent.at(-1).avatar.gestures, true);
  await room.webSocketMessage(seat, JSON.stringify({ type: 'gesture', name: 'handsUp' }));
  assert.deepEqual([stage.sent.at(-1).type, stage.sent.at(-1).move, stage.sent.at(-1).slot, stage.sent.at(-1).by], ['avatar-move', 'celebrate', 0, 'gesture']);
  await room.webSocketMessage(seat, JSON.stringify({ type: 'gesture', name: 'handsUp' }));
  assert.equal(stage.sent.filter(m => m.type === 'avatar-move').length, 1, 'cooldown');
  assert.equal(overlay.sent.filter(m => m.type === 'avatar-move' || m.type === 'avatar').length, 0, 'the overlays never get avatar traffic');
  // Moves and the select screen from the dashboard.
  assert.deepEqual(room.avatarControl({ action: 'move', seat: 'champ', move: 'wave' }), { move: 'wave', slot: 1 });
  assert.equal(seat.sent.at(-1).move, 'wave', 'the seats hear the moves too');
  assert.throws(() => room.avatarControl({ action: 'move', seat: 0, move: 'backflip' }), /Avatar move not found/);
  assert.throws(() => room.avatarControl({ action: 'explode' }), /Avatar control not found/);
  room.avatarControl({ action: 'select-open' });
  room.avatarControl({ action: 'select-move', player: 1, dir: 1 });
  room.avatarControl({ action: 'select-lock', player: 0 });
  const done = room.avatarControl({ action: 'select-lock', player: 1 });
  assert.equal(done.avatar.select.phase, 'versus'); assert.deepEqual(done.avatar.seats.map(s => s.character), ['blank', CHARACTERS[2].id]);
  assert.equal(room.publicState().avatar.seats[1].character, CHARACTERS[2].id, 'the picks are saved');
  // Revoke: the seat and stage are cut off at once; overlays are untouched.
  room.revokeAvatarLink();
  assert.ok(stage.closed && seat.closed); assert.equal(overlay.closed.why, 'Read-only overlay', 'the overlay was only closed by its own bad message above');
}

// ── the pages and the API are wired ──
{
  const api = fs.readFileSync('scripts/live-studio-api.mjs', 'utf8');
  assert.match(api, /\/live-studio\/avatar-link'\) return deps\.json\(\{ok:true,\.\.\.await \(body\.revoke===true\?room\.revokeAvatarLink\(\):room\.rotateAvatarLink\(\)\)\}\)/);
  assert.match(api, /\/live-studio\/avatar'\) return deps\.json\(\{ok:true,\.\.\.await room\.avatarControl\(body\)\}\)/);
  assert.match(api, /\|Avatar\)\//, 'avatar errors reach the dashboard as written');
  const stage = fs.readFileSync('avatar-stage.html', 'utf8'), dash = fs.readFileSync('dashboard.html', 'utf8');
  assert.match(stage, /<script type="module" src="scripts\/avatar\/stage\.mjs"><\/script>/);
  assert.match(dash, /<div id="mana-avatars"><\/div>/); assert.match(dash, /<script src="scripts\/avatar-controls\.js\?v=[^"]+" defer><\/script>/);
  const studio = fs.readFileSync('scripts/avatar/studio.mjs', 'utf8');
  assert.match(studio, /ws\.send\(JSON\.stringify\(\{ token: link\.token, avatar: true, seat \}\)\)/, 'the seat signs in on the avatar link');
  assert.doesNotMatch(fs.readFileSync('scripts/avatar/stage.mjs', 'utf8') + studio, /Math\.random/, 'nothing left to chance');
}
console.log('avatar stage ok');
