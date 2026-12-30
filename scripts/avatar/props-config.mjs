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
// The book box (store, 2026-12-30: "I want to be able to have each book available for me to hold"): every loaded book
// waits in a box on that host's counter; reach in and close your hand to pull the next one out.
export const MAX_BOOKS = 200;
export const BOOKS_OUT = 6; // books out of the box at once (two in hand, the rest set down); past that the oldest set-down one goes back
export const BOX_HOST1 = 1, BOX_HOST2 = 2;
// Covers come from the publisher's image server or this store's own cover copies (both send CORS headers).
export const BOOK_HOSTS = ['images.penguinrandomhouse.com', 'still-resonance-4f87.swarnerauto.workers.dev'];

// A character with its own wardrobe (outfits.mjs): which built-in hat, top and hand pieces to show. '' = its own default.
export const LOOK_OPTIONS = {
  hat: ['', 'CapMariners', 'CapSeahawks', 'CapKraken', 'CapSonics', 'NoHat'],
  top: ['', 'Griffey24', 'Lynch24', 'Kraken', 'Mana-Mariners', 'Mana-Seahawks', 'Mana-Kraken'],
  left: ['', 'Gauntlet'],
  right: ['', 'Mic'],
};
export function cleanLook(look) {
  const out = {};
  for (const [k, list] of Object.entries(LOOK_OPTIONS)) out[k] = list.includes(look?.[k]) ? look[k] : '';
  return out;
}
const seatDefaults = () => ({ hat: '', glove: '', hand: 'r', mic: '', look: cleanLook({}) });
export const PROPS_DEFAULTS = { on: true, counter: true, seats: [seatDefaults(), seatDefaults()], books: [] };

export const allGear = (gear = []) => [...BUILTIN_GEAR, ...(Array.isArray(gear) ? gear : [])];
const gearOk = (id, kind, gear) => id === '' || allGear(gear).some(g => g.id === id && g.kind === kind);
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n);

export function cleanBook(b) {
  if (!b || typeof b !== 'object') return null;
  let u; try { u = new URL(String(b.img || '')); } catch { return null; }
  if (u.protocol !== 'https:' || !BOOK_HOSTS.includes(u.hostname) || u.href.length > 300) return null;
  // box: which hosts' boxes it's in -- 1 host 1, 2 host 2, 3 both (seat: 0 / 1 is the older way to say one host).
  const ratio = Number(b.ratio), box = Number.isInteger(b.box) ? b.box & 3 : b.seat === 0 ? 1 : b.seat === 1 ? 2 : 0;
  return { img: u.href, label: text(b.label, 60), ratio: Number.isInteger(ratio) && ratio > 1 && ratio <= 5000 ? ratio : 0, box };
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
    return { hat: s.hat, glove: s.glove, hand: s.hand === 'l' ? 'l' : 'r', mic: s.mic, look: cleanLook({ ...(ps?.look || {}), ...(input.seats?.[i]?.look || {}) }) };
  });
  const books = 'books' in input ? (Array.isArray(input.books) ? input.books : []) : (p.books || []);
  const seen = new Set();
  out.books = books.map(cleanBook).filter(b => b && b.box && !seen.has(b.img) && seen.add(b.img)).slice(0, MAX_BOOKS);
  return out;
}

// What's in a host's box, in order: [{ i (its place in props.books), img }].
export const boxBooks = (props, slot) => (props?.books || []).map((b, i) => ({ i, img: b.img, box: b.box })).filter(b => b.box & (slot === 1 ? BOX_HOST2 : BOX_HOST1));
// The new books list after a host loads `list` into their box (others' boxes kept; nobody's books dropped).
export function loadBox(books = [], list = [], slot = 0) {
  const bit = slot === 1 ? BOX_HOST2 : BOX_HOST1, want = new Map(list.map(b => [b.img, b]));
  const out = books.map(b => ({ ...b, box: (b.box & ~bit) | (want.has(b.img) ? bit : 0) }));
  const have = new Set(out.map(b => b.img));
  for (const b of list) if (!have.has(b.img)) out.push({ img: b.img, label: b.label, ratio: b.ratio || 0, box: bit });
  return out.filter(b => b.box).slice(0, MAX_BOOKS);
}
export function toggleBox(books = [], img, slot = 0, on = true, add = null) {
  const bit = slot === 1 ? BOX_HOST2 : BOX_HOST1;
  const out = books.map(b => (b.img === img ? { ...b, box: on ? b.box | bit : b.box & ~bit } : { ...b }));
  if (on && add && !out.some(b => b.img === img)) out.push({ img, label: add.label, ratio: add.ratio || 0, box: bit });
  return out.filter(b => b.box).slice(0, MAX_BOOKS);
}

// An uploaded model joins the gear list; past 16 the oldest one nobody has on is dropped. Returns { gear, dropped }.
export function addGear(gear = [], entry, props = PROPS_DEFAULTS) {
  // fit 'rig': made for this host's own avatar (Codex's pack) -- mounted at the bone exactly as modelled, not resized.
  const list = [...(gear || []), { id: entry.id, name: text(entry.name, 40) || 'Model', kind: PROP_KINDS.includes(entry.kind) ? entry.kind : 'hat', ...(entry.fit === 'rig' ? { fit: 'rig' } : {}) }];
  const used = new Set((props?.seats || []).flatMap(s => PROP_KINDS.map(k => s?.[k])));
  const dropped = [];
  while (list.length > MAX_GEAR) {
    const i = list.findIndex(g => !used.has(g.id));
    if (i < 0 || i === list.length - 1) break;
    dropped.push(list.splice(i, 1)[0].id);
  }
  return { gear: list, dropped };
}

// What a seat sends ~20 times a second: { v:1, t, n, p:[[id, mode, x,y,z, qx,qy,qz,qw], ...] }. id: hat, glove, mic, or
// b<N> for props.books[N] out of the box; n: the book that comes out next (shown at the front of the box), or -1;
// mode: H on the head, L / R in that hand (relative to the hand bone), F loose (in the host's own spot). Anything
// malformed is dropped.
export const PROP_IDS = ['hat', 'glove', 'mic'];
export const PROP_MODES = ['H', 'L', 'R', 'F'];
const BOOK_ID = /^b(0|[1-9][0-9]{0,2})$/;
export const isPropId = id => PROP_IDS.includes(id) || (BOOK_ID.test(id) && Number(id.slice(1)) < MAX_BOOKS);
export function cleanPropsWire(d) {
  if (!d || typeof d !== 'object' || d.v !== 1 || !Array.isArray(d.p) || d.p.length > PROP_IDS.length + BOOKS_OUT) return null;
  const seen = new Set(), p = [];
  for (const e of d.p) {
    if (!Array.isArray(e) || e.length !== 9 || typeof e[0] !== 'string' || !isPropId(e[0]) || !PROP_MODES.includes(e[1]) || seen.has(e[0])) return null;
    const n = e.slice(2);
    if (!n.every(Number.isFinite) || n.slice(0, 3).some(x => Math.abs(x) > 20) || n.slice(3).some(x => Math.abs(x) > 1.01)) return null;
    seen.add(e[0]); p.push([e[0], e[1], ...n]);
  }
  const n = Number.isInteger(d.n) && d.n >= 0 && d.n < MAX_BOOKS ? d.n : -1;
  return { v: 1, t: Number.isFinite(d.t) ? d.t : 0, n, p };
}
