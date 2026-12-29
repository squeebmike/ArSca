// The Live Studio room's avatar rules (pure, so they're testable without Cloudflare): the stage settings, the
// character select, which moves exist, and the gesture arm switch with its cooldown.
import { CHARACTERS, characterById } from './characters.mjs';

export const AVATAR_MOVES = ['wave', 'celebrate', 'point', 'bow', 'slam', 'shrug', 'thumbsUp'];
export const AVATAR_GESTURES = { handsUp: 'celebrate', thumbsUp: 'thumbsUp' };
export const GESTURE_COOLDOWN_MS = 4000;
export const VERSUS_MS = 4200;
const LAYOUTS = ['duo', 'solo-a', 'solo-b'];

export const AVATAR_DEFAULTS = {
  on: false, layout: 'duo', face: 25, size: 100, lift: 0, tags: true, gestures: false, sfx: true,
  seats: [{ seat: 'shawn', name: 'SHAWN', character: 'blank' }, { seat: 'champ', name: 'CHAMP', character: 'blank-teal' }],
};
export const cleanSeat = v => String(v || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 30);
const cleanName = v => String(v || '').replace(/[\u0000-\u001f<>]/g, ' ').trim().toUpperCase().slice(0, 16);
const num = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : d; };

// Merge a change from the dashboard into the stage settings. Unknown characters and bad values are refused.
export function validateAvatar(input = {}, prev = AVATAR_DEFAULTS) {
  const p = { ...AVATAR_DEFAULTS, ...prev, seats: (prev.seats || AVATAR_DEFAULTS.seats).map(s => ({ ...s })) };
  if (input == null || typeof input !== 'object') throw new Error('Avatar settings are missing');
  const out = { ...p };
  for (const k of ['on', 'tags', 'gestures', 'sfx']) if (k in input) out[k] = input[k] === true;
  if ('layout' in input) { if (!LAYOUTS.includes(input.layout)) throw new Error('Avatar layout must be duo, solo-a or solo-b'); out.layout = input.layout; }
  if ('face' in input) out.face = num(input.face, 0, 70, p.face);
  if ('size' in input) out.size = num(input.size, 40, 200, p.size);
  if ('lift' in input) out.lift = num(input.lift, -100, 100, p.lift);
  if ('seats' in input) {
    if (!Array.isArray(input.seats) || input.seats.length !== 2) throw new Error('Avatar seats must be two');
    out.seats = input.seats.map((s, i) => {
      const seat = cleanSeat(s?.seat ?? p.seats[i].seat), character = String(s?.character ?? p.seats[i].character);
      if (!seat) throw new Error('Avatar seat names use letters, numbers, - and _');
      if (!characterById(character)) throw new Error('Avatar character not found: ' + character.slice(0, 30));
      return { seat, name: cleanName(s?.name ?? p.seats[i].name) || seat.toUpperCase(), character };
    });
    if (out.seats[0].seat === out.seats[1].seat) throw new Error('Avatar seats need two different seat names');
  }
  return out;
}

// ── the character select: two cursors over CHARACTERS, each locks in; both locked -> VERSUS, then the picks apply ──
export function selectOpen(avatar, now) {
  const at = id => Math.max(0, CHARACTERS.findIndex(c => c.id === id));
  return { phase: 'pick', at: now, cursor: [at(avatar.seats[0].character), at(avatar.seats[1].character)], locked: [false, false] };
}
export function selectMove(sel, player, dir) {
  if (!sel || sel.phase !== 'pick') throw new Error('Avatar select is not open');
  if (![0, 1].includes(player) || ![-1, 1].includes(dir)) throw new Error('Avatar select: player 1 or 2, left or right');
  if (sel.locked[player]) return sel;
  const n = CHARACTERS.length, cursor = [...sel.cursor];
  cursor[player] = (((cursor[player] + dir) % n) + n) % n;
  return { ...sel, cursor };
}
// Returns { sel, avatar } -- once both have locked, the seats wear their picks and the VERSUS splash starts.
export function selectLock(sel, player, avatar, now) {
  if (!sel || sel.phase !== 'pick') throw new Error('Avatar select is not open');
  if (![0, 1].includes(player)) throw new Error('Avatar select: player 1 or 2');
  const locked = [...sel.locked]; locked[player] = !locked[player];
  if (!(locked[0] && locked[1])) return { sel: { ...sel, locked }, avatar };
  const seats = avatar.seats.map((s, i) => ({ ...s, character: CHARACTERS[sel.cursor[i]].id }));
  return { sel: { ...sel, locked, phase: 'versus', at: now }, avatar: { ...avatar, seats, on: true } };
}
// The VERSUS splash is over: the select screen is done.
export const selectLive = (sel, now) => (sel && !(sel.phase === 'versus' && now - sel.at > VERSUS_MS) ? sel : null);

// A gesture from a seat: the move it plays, or '' (gestures off, unknown, or still cooling down).
export function gestureMove(avatar, name, lastAt, now) {
  if (!avatar?.gestures || !AVATAR_GESTURES[name]) return '';
  if (now - (lastAt || 0) < GESTURE_COOLDOWN_MS) return '';
  return AVATAR_GESTURES[name];
}
// Which seat slot (0 or 1) a seat name or index means.
export function seatIndex(avatar, who) {
  if (who === 0 || who === 1) return who;
  const i = avatar.seats.findIndex(s => s.seat === cleanSeat(who));
  if (i < 0) throw new Error('Avatar seat not found');
  return i;
}
export const publicAvatar = (avatar, sel, linked) => ({ ...avatar, select: sel || null, linked: !!linked, characters: CHARACTERS.map(({ id, name, color, tag, intro }) => ({ id, name, color, tag, intro })) });

// A held-item message from a seat (avatar/held.mjs): { img?: small JPEG data URL, r:{cx,cy,w,h} in shoulder-widths
// from the gripping hand(s), s:'l'|'r'|'lr' }. Anything malformed -> null (the stage then shows nothing).
export function cleanHeld(d) {
  if (!d || typeof d !== 'object') return null;
  const r = d.r, num = (x, lo, hi) => Number.isFinite(x) && x >= lo && x <= hi;
  if (!r || !num(r.cx, -6, 6) || !num(r.cy, -6, 6) || !num(r.w, 0.05, 6) || !num(r.h, 0.05, 6)) return null;
  const s = ['l', 'r', 'lr'].includes(d.s) ? d.s : null;
  if (!s) return null;
  const img = typeof d.img === 'string' && d.img.length < 100000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d.img) ? d.img : null;
  return { r: { cx: r.cx, cy: r.cy, w: r.w, h: r.h }, s, img };
}
