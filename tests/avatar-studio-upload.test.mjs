import assert from 'node:assert/strict';
import fs from 'node:fs';
import { addUpload, allCharacters, findCharacter, validateAvatar, selectOpen, selectMove, selectLock, publicAvatar, looksLikeVrm, uploadKey, AVATAR_DEFAULTS, MAX_UPLOADS, UPLOAD_ID } from '../scripts/avatar/avatar-room.mjs';
import { CHARACTERS } from '../scripts/avatar/characters.mjs';

// Avatar Studio (store, 2026-12-30: "if I select it here, it should change in the dashboard ... I really want it all in
// the studio"): a host uploads their own .vrm from the studio, and the stage settings save from the studio too.

// ── uploads join the list, the uploader wears it, old ones roll off ──
{
  const av = { ...AVATAR_DEFAULTS };
  const r = addUpload([], { id: 'up-0123456789abcdef', name: 'Shawn-Ink-2.1', seat: 'shawn' }, av, 1);
  assert.equal(r.avatar.seats[0].character, 'up-0123456789abcdef', 'the uploader wears it');
  assert.equal(r.avatar.seats[1].character, 'blank-teal', 'the other host keeps theirs');
  assert.equal(r.uploads[0].name, 'SHAWN-INK-2.1'); assert.equal(r.uploads[0].kind, 'upload');
  assert.throws(() => addUpload([], { id: 'up-x', seat: 'shawn' }, av, 1), /invalid/);
  assert.throws(() => addUpload([], { id: 'up-0123456789abcdee', seat: 'nobody' }, av, 1), /seat not found/);
  // settings and the select screen accept it
  assert.equal(validateAvatar({ seats: [{ character: 'up-0123456789abcdef' }, {}] }, av, r.uploads).seats[0].character, 'up-0123456789abcdef');
  assert.throws(() => validateAvatar({ seats: [{ character: 'up-ffffffffffffffff' }, {}] }, av, r.uploads), /not found/);
  const list = allCharacters(r.uploads);
  assert.equal(list.length, CHARACTERS.length + 1);
  let sel = selectOpen(r.avatar, 0, list); assert.equal(sel.cursor[0], CHARACTERS.length, 'the cursor starts on what they wear');
  sel = selectMove(sel, 1, -1, list); assert.equal(sel.cursor[1], 0);
  sel = selectLock(sel, 0, r.avatar, 0, list).sel; const done = selectLock(sel, 1, r.avatar, 0, list);
  assert.equal(done.avatar.seats[0].character, 'up-0123456789abcdef');
  const pub = publicAvatar(r.avatar, null, true, r.uploads);
  assert.deepEqual(pub.characters.at(-1), { id: 'up-0123456789abcdef', name: 'SHAWN-INK-2.1', color: '#18ffb4', tag: 'UPLOADED BY SHAWN', intro: 'wave', kind: 'upload', seat: 'shawn' });
  assert.equal(findCharacter('robo', r.uploads).name, 'ROBO');
  // past the limit, the oldest one nobody wears goes
  let ups = [], a = av, dropped = [];
  for (let i = 0; i < MAX_UPLOADS + 2; i++) { const x = addUpload(ups, { id: 'up-' + String(i).padStart(16, '0'), seat: i % 2 ? 'champ' : 'shawn' }, a, i); ups = x.uploads; a = x.avatar; dropped.push(...x.dropped); }
  assert.equal(ups.length, MAX_UPLOADS); assert.deepEqual(dropped, ['up-0000000000000000', 'up-0000000000000001']);
  assert.ok(ups.some(c => c.id === a.seats[0].character) && ups.some(c => c.id === a.seats[1].character), 'worn ones stay');
  assert.ok(looksLikeVrm(new Uint8Array([0x67, 0x6c, 0x54, 0x46, ...new Array(30).fill(0)]))); assert.ok(!looksLikeVrm(new TextEncoder().encode('<html>not a model at all, nope')));
  assert.equal(uploadKey('s1', 'up-0123456789abcdef'), 'live-studio/avatars/s1/up-0123456789abcdef.vrm');
  assert.ok(UPLOAD_ID.test('up-0123456789abcdef'));
}

// ── the room: an upload, then the studio's own controls over its seat socket ──
{
  const { ManaLiveStudio } = await import('../scripts/live-studio-room.mjs');
  let row = null;
  const sql = { exec(q, ...args) { if (/^SELECT value FROM studio/.test(q)) return { toArray: () => (row ? [{ value: row }] : []) }; if (/^INSERT OR REPLACE INTO studio/.test(q)) row = args[0]; return { toArray: () => [] }; } };
  const sockets = [];
  const ctx = { storage: { sql, setAlarm: async () => {}, transactionSync: f => f() }, getWebSockets: () => sockets.filter(s => !s.closed), acceptWebSocket: s => sockets.push(s) };
  const sock = () => { const s = { att: null, sent: [], closed: false, serializeAttachment(a) { this.att = a; }, deserializeAttachment() { return this.att; }, send(m) { this.sent.push(JSON.parse(m)); }, close(code, why) { this.closed = { code, why }; } }; s.serializeAttachment({ authenticated: false, expires: Date.now() + 5000 }); sockets.push(s); return s; };
  const room = new ManaLiveStudio(ctx, {});
  const link = await room.rotateAvatarLink();
  assert.equal(await room.checkAvatarToken(link.token), true); assert.equal(await room.checkAvatarToken('x'.repeat(72)), false); assert.equal(await room.checkAvatarToken(''), false);
  const stage = sock(), seat = sock();
  await room.webSocketMessage(stage, JSON.stringify({ token: link.token, avatar: true }));
  await room.webSocketMessage(seat, JSON.stringify({ token: link.token, avatar: true, seat: 'shawn' }));
  const up = room.addAvatarUpload({ id: 'up-00000000000000aa', name: 'Shawn Ink', seat: 'shawn' });
  assert.equal(up.avatar.seats[0].character, 'up-00000000000000aa'); assert.equal(room.hasAvatarUpload('up-00000000000000aa'), true);
  assert.equal(stage.sent.at(-1).avatar.seats[0].character, 'up-00000000000000aa', 'the stage hears it at once');
  assert.ok(room.publicState().avatar.characters.some(c => c.id === 'up-00000000000000aa'), 'the dashboard list has it');
  // studio controls: settings, a move, and a bad one answered with the reason
  await room.webSocketMessage(seat, JSON.stringify({ type: 'control', body: { action: 'settings', avatar: { on: true, layout: 'solo-a', size: 120 } } }));
  assert.deepEqual([room.publicState().avatar.on, room.publicState().avatar.layout, room.publicState().avatar.size], [true, 'solo-a', 120]);
  await room.webSocketMessage(seat, JSON.stringify({ type: 'control', body: { action: 'move', seat: 'shawn', move: 'wave' } }));
  assert.equal(stage.sent.at(-1).type, 'avatar-move');
  await room.webSocketMessage(seat, JSON.stringify({ type: 'control', body: { action: 'settings', avatar: { layout: 'sideways' } } }));
  assert.equal(seat.sent.at(-1).type, 'avatar-error'); assert.match(seat.sent.at(-1).error, /layout/);
  assert.equal(seat.closed, false);
  room.revokeAvatarLink();
  assert.equal(await room.checkAvatarToken(link.token), false, 'a revoked link cannot upload or download');
}

// ── wiring ──
{
  const api = fs.readFileSync('scripts/live-studio-api.mjs', 'utf8');
  const at = api.indexOf("'/live-studio/avatar-file'"), login = api.indexOf('requireStoreUser(request');
  assert.ok(at > 0 && at < login, 'the studio file route runs on the avatar link, before the dashboard login');
  assert.match(api, /checkAvatarToken\(token\)\) return deps\.json\(\{ok:false,error:'Expired or revoked avatar link'\},403\)/);
  assert.match(api, /hasAvatarUpload\(id\)/, 'only ids the room knows are served');
  const html = fs.readFileSync('avatar-studio.html', 'utf8');
  for (const id of ['upload', 'stagebox', 'st-on', 'st-layout', 'st-char0', 'st-char1', 'st-moves']) assert.match(html, new RegExp('id="' + id + '"'));
  const studio = fs.readFileSync('scripts/avatar/studio.mjs', 'utf8');
  assert.match(studio, /link\.ws\.send\(JSON\.stringify\(\{ type: 'control', body \}\)\)/);
  assert.match(studio, /uploadVrm\(link, seat, picked, name\)/);
  const stage = fs.readFileSync('scripts/avatar/stage.mjs', 'utf8');
  assert.match(stage, /c\.kind === 'upload' \? uploadedVrmUrl\(\{ worker, store, token \}, c\.id\)/);
  const wf = fs.readFileSync('.github/workflows/deploy-worker.yml', 'utf8');
  assert.match(wf, /scripts\/avatar\/avatar-room\.mjs/);
}
console.log('avatar studio upload ok');
