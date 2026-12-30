// Show props for the avatars (store, 2026-12-30: "I should be able to take off the hat ... put it back on ... spin it,
// twirl it ... take it off, throw it around, catch it ... If it falls on the ground, I should be able to pick it up ...
// If I put it on backwards, it's backwards." Gauntlet, mic, and real books from the show on the counter.)
// This part has no 3D code: what the dashboard / Avatar Studio may set, and what a seat may send. The Live Studio room
// imports it. The 3D side is props.mjs.

export const PROP_KINDS = ['hat', 'glove', 'mic'];
// Built-in stand-ins, drawn in props.mjs, so props work before any model is uploaded.
export const BUILTIN_GEAR = [
  { id: 'cap', name: 'Mana cap (built-in)', kind: 'hat' },
  { id: 'gauntlet', name: 'Gauntlet (built-in)', kind: 'glove' },
  { id: 'mic', name: 'Mic (built-in)', kind: 'mic' },
];
export const GEAR_ID = /^gr-[0-9a-f]{16}$/;
export const MAX_GEAR = 16;
export const MAX_GEAR_BYTES = 20 * 1024 * 1024;
export const gearKey = (storeId, id) => 'live-studio/gear/' + storeId + '/' + id + '.glb';
export const MAX_BOOKS = 24;
export const BOOKS_PER_SEAT = 3;
// Covers come from the publisher's image server or this store's own cover copies (both send CORS headers).
export const BOOK_HOSTS = ['images.penguinrandomhouse.com', 'still-resonance-4f87.swarnerauto.workers.dev'];

const seatDefaults = () => ({ hat: '', glove: '', hand: 'r', mic: '' });
export const PROPS_DEFAULTS = { on: true, counter: true, seats: [seatDefaults(), seatDefaults()], books: [] };

export const allGear = (gear = []) => [...BUILTIN_GEAR, ...(Array.isArray(gear) ? gear : [])];
const gearOk = (id, kind, gear) => id === '' || allGear(gear).some(g => g.id === id && g.kind === kind);
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n);

export function cleanBook(b) {
  if (!b || typeof b !== 'object') return null;
  let u; try { u = new URL(String(b.img || '')); } catch { return null; }
  if (u.protocol !== 'https:' || !BOOK_HOSTS.includes(u.hostname) || u.href.length > 300) return null;
  const ratio = Number(b.ratio), seat = b.seat === 0 || b.seat === 1 ? b.seat : null;
  return { img: u.href, label: text(b.label, 80), ratio: Number.isInteger(ratio) && ratio > 1 && ratio <= 5000 ? ratio : 0, seat };
}

// Merge a change into the props settings. Unknown gear is refused; books past the limits are dropped.
export function cleanPropsConfig(input, prev = PROPS_DEFAULTS, gear = []) {
  const p = { ...PROPS_DEFAULTS, ...(prev || {}) };
  if (!input || typeof input !== 'object') throw new Error('Props settings are missing');
  const out = { on: 'on' in input ? input.on === true : p.on !== false, counter: 'counter' in input ? input.counter === true : p.counter !== false };
  const prevSeats = Array.isArray(p.seats) && p.seats.length === 2 ? p.seats : PROPS_DEFAULTS.seats;
  if ('seats' in input && (!Array.isArray(input.seats) || input.seats.length !== 2)) throw new Error('Props seats must be two');
  out.seats = prevSeats.map((ps, i) => {
    const s = { ...seatDefaults(), ...ps, ...(input.seats?.[i] || {}) };
    for (const k of PROP_KINDS) { s[k] = String(s[k] ?? ''); if (!gearOk(s[k], k, gear)) throw new Error('Prop not found: ' + s[k].slice(0, 30)); }
    return { hat: s.hat, glove: s.glove, hand: s.hand === 'l' ? 'l' : 'r', mic: s.mic };
  });
  const books = 'books' in input ? (Array.isArray(input.books) ? input.books : []) : (p.books || []);
  const count = [0, 0];
  out.books = books.map(cleanBook).filter(Boolean).slice(0, MAX_BOOKS).map(b => {
    if (b.seat !== null && count[b.seat]++ >= BOOKS_PER_SEAT) return { ...b, seat: null };
    return b;
  });
  return out;
}

// A seat's books on the counter, in order (at most 3).
export const counterBooks = (props, slot) => (props?.books || []).filter(b => b.seat === slot).slice(0, BOOKS_PER_SEAT);

// An uploaded model joins the gear list; past 16 the oldest one nobody has on is dropped. Returns { gear, dropped }.
export function addGear(gear = [], entry, props = PROPS_DEFAULTS) {
  const list = [...(gear || []), { id: entry.id, name: text(entry.name, 40) || 'Model', kind: PROP_KINDS.includes(entry.kind) ? entry.kind : 'hat' }];
  const used = new Set((props?.seats || []).flatMap(s => PROP_KINDS.map(k => s?.[k])));
  const dropped = [];
  while (list.length > MAX_GEAR) {
    const i = list.findIndex(g => !used.has(g.id));
    if (i < 0 || i === list.length - 1) break;
    dropped.push(list.splice(i, 1)[0].id);
  }
  return { gear: list, dropped };
}

// What a seat sends ~20 times a second: { v:1, t, p:[[id, mode, x,y,z, qx,qy,qz,qw], ...] }. id: hat, glove, mic, b0-b2;
// mode: H on the head, L / R in that hand (relative to the hand bone), F loose (in the host's own spot). Anything
// malformed is dropped.
export const PROP_IDS = ['hat', 'glove', 'mic', 'b0', 'b1', 'b2'];
export const PROP_MODES = ['H', 'L', 'R', 'F'];
export function cleanPropsWire(d) {
  if (!d || typeof d !== 'object' || d.v !== 1 || !Array.isArray(d.p) || d.p.length > PROP_IDS.length) return null;
  const seen = new Set(), p = [];
  for (const e of d.p) {
    if (!Array.isArray(e) || e.length !== 9 || !PROP_IDS.includes(e[0]) || !PROP_MODES.includes(e[1]) || seen.has(e[0])) return null;
    const n = e.slice(2);
    if (!n.every(Number.isFinite) || n.slice(0, 3).some(x => Math.abs(x) > 20) || n.slice(3).some(x => Math.abs(x) > 1.01)) return null;
    seen.add(e[0]); p.push([e[0], e[1], ...n]);
  }
  return { v: 1, t: Number.isFinite(d.t) ? d.t : 0, p };
}
