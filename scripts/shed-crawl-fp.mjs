// THE SHED CRAWL, first person (store, 2026-11-11: "go through the dungeon
// crawl like doom visuals ... walking through halls, rooms ... parts of the
// shed, looking for and through shit"; "all this has to be shitty shed
// themed. Comic, card, collectibles... even like local card shop"). A small raycaster, the classic
// early-90s way: a grid of walls, one ray per screen column, chunky pixels
// blown up 4x. A falling-apart shed someone turned into a card and comic
// shop: duct-taped board walls, comic racks, slab walls, binder pages,
// booster packs on pegboard, flyer corkboards, shelves of long boxes; dollar
// bins, comic stacks, card boxes, pizza boxes, leak buckets, a folding table
// with a playmat, boxed figures, raccoon eyes in the dark. All original,
// drawn in code -- no real covers, logos or products.
//
// Nothing is random. Each floor has a fixed layout (three, in turn) and a
// fixed route; how far along the route you are is the floor's mana. Sales
// walk you forward. At two fixed spots the view turns to rummage through a
// shelf ("SEARCHING THE LONG BOXES..."). The boss waits in the last room.
export const VIEW_W = 240, VIEW_H = 96;
// PROPS STAY IN THE HALL (store, 2026-11-14: "make the props stay where they are and move normal. But when they are on
// the same plane as the host, it'll display in front of the host. Right now it looks like things float around"): a prop
// moves with the hall like everything else and only crosses over in front of the hosts once it's right beside you.
export const NEAR_PROP = 0.7, NEAR_CHEST = 1.0;
// How far the camera looks past the boss (and an opening chest) with KEEP THE MIDDLE CLEAR on (radians).
export const ASIDE = 0.36;
// Where the floor's three chests sit along the walk (the same as CHEST_AT in live-studio-dungeon.mjs).
export const CHEST_T = [0.16, 0.47, 0.8];
// WATCH IT OPEN (store, 2026-12-04: "we walk past the chest and we can't see it open up"): the walk stops just short
// of an open chest -- close enough that it's right in front of the hosts -- turns to it, and the burst plays then.
// Until the walk gets there the chest still looks shut, so it never opens off screen or behind you.
export const chestStopAt = (layout, k) => Math.max(0, CHEST_T[k] - 0.3 / (layout.len || routeLength(layout)));

// ── Layouts: routes through a GRID x GRID map. Walls are carved around them. ──
// Store, 2026-11-12: "bigger dungeons ... more area to cover ... sheds and
// dungeons, each thing walks farther": 40 x 40, a walk about three times as
// long; the first half is the shed, then a trapdoor down into the dungeon under it.
export const GRID = 40;
// Each: the route (cell centers), the side rooms to peek into while
// searching (a cell beside the route), and the boss room's corner.
const LAYOUTS = [
  { route: [[2, 13], [2, 3], [8, 3], [8, 9], [13, 9], [13, 3]], boss: [12, 1, 3, 2], peeks: [{ at: 0.28, cell: [1, 8], tex: 3, label: 'DIGGING THROUGH THE LONG BOXES…' }, { at: 0.62, cell: [10, 10], tex: 8, label: 'FLIPPING THE BINDER PAGES…' }] },
  { route: [[13, 13], [3, 13], [3, 8], [12, 8], [12, 3], [4, 3]], boss: [1, 2, 3, 3], peeks: [{ at: 0.24, cell: [8, 14], tex: 6, label: 'CHECKING THE SLAB WALL…' }, { at: 0.58, cell: [7, 9], tex: 2, label: 'PICKING A PACK OFF THE PEGBOARD…' }] },
  { route: [[2, 2], [2, 12], [7, 12], [7, 6], [13, 6], [13, 12]], boss: [12, 13, 3, 2], peeks: [{ at: 0.3, cell: [1, 7], tex: 4, label: 'SEARCHING THE BACK ISSUE RACK…' }, { at: 0.66, cell: [10, 5], tex: 7, label: 'READING THE FLYERS ON THE CORKBOARD…' }] },
];
// Each shed's palette: boards, gaps, floor, ceiling, fog.
const PALETTES = {
  'GARDEN SHED': { a: [122, 74, 38], b: [104, 62, 31], gap: [40, 22, 10], floor: [70, 52, 36], ceil: [28, 20, 16], fog: [10, 8, 6] },
  'RUSTY TOOL SHED': { a: [120, 70, 50], b: [96, 56, 40], gap: [36, 20, 14], floor: [64, 54, 48], ceil: [26, 22, 20], fog: [10, 8, 8] },
  'FLOODED SHED': { a: [80, 86, 70], b: [64, 70, 58], gap: [20, 28, 26], floor: [30, 56, 66], ceil: [18, 24, 26], fog: [6, 12, 14] },
  'HAUNTED POTTING SHED': { a: [86, 72, 96], b: [70, 58, 80], gap: [24, 16, 30], floor: [50, 42, 58], ceil: [20, 14, 26], fog: [8, 4, 12] },
  'RACCOON-INFESTED SHED': { a: [110, 90, 60], b: [92, 74, 48], gap: [34, 26, 14], floor: [72, 62, 44], ceil: [26, 22, 14], fog: [10, 8, 4] },
  'BURNT-OUT SHED': { a: [60, 44, 36], b: [44, 32, 26], gap: [14, 8, 6], floor: [40, 32, 28], ceil: [16, 10, 8], fog: [16, 6, 2] },
  'THE SHED BENEATH THE SHED': { a: [70, 40, 90], b: [54, 30, 70], gap: [16, 6, 24], floor: [34, 22, 44], ceil: [12, 6, 18], fog: [10, 2, 16] },
  // Next week's sheds (live-studio-dungeon.mjs DUNGEON_SETS, 2026-12-06).
  'THE 8-BIT SHED': { a: [152, 34, 32], b: [120, 60, 0], gap: [0, 0, 0], floor: [8, 76, 196], ceil: [0, 0, 0], fog: [0, 0, 0], nes: true },
  'THE SNOWED-IN SHED': { a: [128, 120, 116], b: [108, 102, 100], gap: [60, 70, 84], floor: [196, 206, 218], ceil: [70, 78, 92], fog: [26, 32, 44] },
  'THE GARAGE': { a: [118, 112, 104], b: [100, 96, 90], gap: [44, 42, 40], floor: [92, 92, 90], ceil: [40, 40, 42], fog: [14, 14, 16] },
  'THE STORM SHED': { a: [84, 80, 88], b: [68, 64, 72], gap: [22, 20, 28], floor: [52, 54, 60], ceil: [18, 18, 24], fog: [8, 8, 14] },
  'THE OVERGROWN SHED': { a: [96, 100, 52], b: [78, 84, 42], gap: [26, 40, 14], floor: [60, 78, 36], ceil: [22, 34, 14], fog: [6, 14, 4] },
  'THE NIGHT SHIFT SHED': { a: [60, 52, 92], b: [48, 42, 76], gap: [14, 10, 30], floor: [36, 32, 54], ceil: [12, 10, 22], fog: [4, 2, 12] },
  'THE BIG SHED': { a: [140, 86, 44], b: [118, 72, 36], gap: [44, 24, 10], floor: [88, 64, 42], ceil: [32, 22, 14], fog: [12, 8, 4] },
  // HOLIDAY HAVOC (the 16th and the 23rd, 2026-12-10: "Christmas gone wrong"): each its own walls (style).
  'THE GINGERBREAD SHED': { a: [168, 98, 46], b: [150, 86, 40], gap: [96, 52, 22], floor: [200, 60, 60], ceil: [120, 70, 34], fog: [20, 10, 6], style: 'ginger' },
  'THE ICE RINK SHED': { a: [150, 196, 226], b: [128, 176, 210], gap: [200, 230, 250], floor: [190, 220, 240], ceil: [30, 40, 60], fog: [16, 26, 40], style: 'ice' },
  'THE TOY WORKSHOP': { a: [150, 36, 40], b: [30, 110, 56], gap: [50, 20, 14], floor: [120, 80, 46], ceil: [24, 18, 22], fog: [12, 6, 6], style: 'workshop' },
  'THE TANGLED LIGHTS SHED': { a: [70, 48, 34], b: [58, 40, 28], gap: [22, 14, 10], floor: [100, 28, 34], ceil: [10, 10, 16], fog: [6, 4, 10], style: 'lights' },
  'THE BURNT COOKIE SHED': { a: [226, 222, 212], b: [212, 206, 196], gap: [150, 146, 140], floor: [200, 196, 188], ceil: [70, 66, 62], fog: [30, 28, 26], style: 'kitchen' },
  'THE CHIMNEY SHED': { a: [150, 50, 40], b: [128, 42, 34], gap: [60, 56, 54], floor: [120, 44, 36], ceil: [24, 18, 16], fog: [14, 8, 6], style: 'chimney' },
  'THE SNOW GLOBE SHED': { a: [206, 220, 236], b: [188, 204, 224], gap: [140, 160, 190], floor: [226, 234, 244], ceil: [150, 180, 220], fog: [40, 56, 80], style: 'globe' },
};
// The weather each of next week's sheds always has (the others go by the time of year).
const SHED_WEATHER = { 'THE GINGERBREAD SHED': 'snow', 'THE ICE RINK SHED': 'snow', 'THE TOY WORKSHOP': 'snow', 'THE TANGLED LIGHTS SHED': 'snow', 'THE BURNT COOKIE SHED': 'snow', 'THE CHIMNEY SHED': 'snow', 'THE SNOW GLOBE SHED': 'snow', 'THE SNOWED-IN SHED': 'snow', 'THE STORM SHED': 'storm', 'THE 8-BIT SHED': 'rain', 'THE OVERGROWN SHED': 'clear', 'THE GARAGE': 'clear' };
export const shedWeather = shed => SHED_WEATHER[shed] || '';
// Store, 2026-11-11: "the sheds need to vary". Every floor gets its own
// layout, made from the floor number (a fixed seed -- the same floor is
// always the same shed, nothing random on stream): a winding hall with wide
// stretches and side rooms, two rummaging spots and the boss room at the end.
// The three hand-made layouts are the fallback.
const PEEK_POOL = [
  { tex: 3, label: 'DIGGING THROUGH THE LONG BOXES…' }, { tex: 8, label: 'FLIPPING THE BINDER PAGES…' }, { tex: 6, label: 'CHECKING THE SLAB WALL…' },
  { tex: 2, label: 'PICKING A PACK OFF THE PEGBOARD…' }, { tex: 4, label: 'SEARCHING THE BACK ISSUE RACK…' }, { tex: 7, label: 'READING THE FLYERS ON THE CORKBOARD…' },
];
const DUNGEON_PEEKS = [
  { tex: 18, label: 'PRYING OPEN A CRYPT…' }, { tex: 20, label: 'DIGGING THROUGH THE ROTTEN LONG BOXES…' }, { tex: 21, label: 'PULLING ON A RUSTY CHAIN…' },
];
// How far along the walk the shed ends and the dungeon begins.
export const DUNGEON_AT = 0.5;
// Where the floor's two locked long boxes sit along the walk (live-studio-dungeon.mjs LOCKBOX_AT).
export const LOCKBOX_AT = [0.62, 0.9];
// Where the floor's CRACKED WALL is (live-studio-dungeon.mjs SECRET_AT): chat's taps smash it; a vault is behind it.
export const SECRET_AT = 0.76;
// The crawl's photos and state from the show (one recipe for the green screen
// and the overlay's front layer, so both draw the same hall at the same spot).
export function crawlPictures(stage = {}, shedPics = []) {
  const all = [stage.now, ...(stage.next || []), ...(shedPics || [])].filter(x => x && x.image);
  const urls = [...new Set(all.map(x => x.image))].slice(0, 24);
  const items = urls.map(u => all.find(x => x.image === u) || null);
  return { urls, items, kinds: items.map(x => x?.kind || 'card') };
}
export function bossGrabFrom(stage = {}) { let grab = null; for (const n of [stage.now, ...(stage.next || [])]) if (n && n.image && (!grab || (Number(n.price) || 0) > (Number(grab.price) || 0))) grab = n; return grab; }
export function crawlStateFrom({ stats, stage = {}, urls = [], now = Date.now(), testUntil = 0, hideNear = true, aside = false }) {
  const d = stats?.dungeon; if (!d) return null;
  const last = Math.max(Number(stats.lastSaleAt) || 0, Number(d.lastAt) || 0), battery = last ? Math.max(0.15, Math.min(1, 1 - (now - last) / (6 * 60000))) : 1;
  const grab = bossGrabFrom(stage);
  return { floor: crawlKey(d.floor, d.wide), shed: d.shed, pct: d.pct, phase: Date.now() < testUntil ? 'boss' : d.phase, bossItem: grab ? urls.indexOf(grab.image) : -1, chests: [0, 1, 2].map(k => (d.opened || []).includes(k)), boxes: [0, 1].map(k => !!d.boxes?.[k]?.open), secret: d.secret ? { frac: d.secret.frac, broken: d.secret.broken } : null, merchant: stats.vote?.kind === 'merchant', day: dayPhase(stats.startedAt, now), weather: shedWeather(d.shed) || weatherFor(d.floor, now), battery, fork: d.fork || '', hideNear, aside: !!aside };
}
// TIME OF DAY (2026-11-12): the show starts in the morning and goes on into
// the night -- by how long it's been since the show's first sale.
export function dayPhase(startedAt, now = Date.now()) { if (!startedAt) return 'morning'; const h = (now - startedAt) / 3.6e6; return h < 0.4 ? 'morning' : h < 1 ? 'day' : h < 1.5 ? 'sunset' : 'night'; }
// The weather outside the shed's windows: by the time of year and the floor
// (a fixed pick, the same on every screen -- nothing drawn by chance).
export function weatherFor(floor, now = Date.now()) {
  const m = new Date(now).getMonth(), f = Math.max(1, floor | 0);
  const pool = m === 11 || m <= 1 ? ['snow', 'clear', 'snow', 'storm'] : m <= 4 ? ['rain', 'clear', 'storm', 'clear'] : m <= 7 ? ['clear', 'storm', 'clear', 'rain'] : ['leaves', 'rain', 'clear', 'leaves'];
  return pool[f % pool.length];
}
// The sky through a window, top to bottom, for the time of day.
const SKY = { morning: [[255, 196, 150], [150, 196, 240]], day: [[110, 170, 245], [190, 225, 255]], sunset: [[90, 40, 110], [255, 130, 60]], night: [[8, 10, 30], [24, 30, 64]] };
const seeded = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
// WIDER HALLS (store, 2026-12-06: "Wider paths. They seem a little narrow"): next week's sets walk 3-cell-wide halls.
// A wide floor's layout is its own (floor + WIDE_KEY), so this week's narrow sheds never change.
export const WIDE_KEY = 1000;
export const crawlKey = (floor, wide = false) => (wide ? WIDE_KEY : 0) + Math.max(1, Math.floor(floor) || 1);
export function generateLayout(floor) {
  const hw = floor > WIDE_KEY ? 1 : 0, fl = hw ? floor - WIDE_KEY : floor; // hw: the hall's half-width past the middle cell
  const N = GRID, lo = 2 + hw, hi = N - 3 - hw;
  for (let attempt = 0; attempt < 200; attempt++) {
    const rnd = seeded(floor * 7919 + 101 + attempt * 31), used = new Set(), key = (x, y) => x + ',' + y;
    const corners = [[lo, hi], [hi, hi], [lo, lo], [hi, lo]];
    let [x, y] = corners[(fl - 1) % 4]; const route = [[x, y]]; used.add(key(x, y));
    let horiz = rnd() < 0.5, ok = true, prevSeg = new Set([key(x, y)]);
    const segs = hw ? 8 + Math.floor(rnd() * 4) : 11 + Math.floor(rnd() * 5);
    // A wide hall keeps a wall between it and every other stretch: no other stretch's middle within 2 * hw + 1 cells.
    const crowded = (cx, cy) => { for (let yy = cy - 2 * hw - 1; yy <= cy + 2 * hw + 1; yy++) for (let xx = cx - 2 * hw - 1; xx <= cx + 2 * hw + 1; xx++) if (used.has(key(xx, yy)) && !prevSeg.has(key(xx, yy))) return true; return false; };
    for (let i = 0; i < segs && ok; i++) {
      let placed = false;
      for (const sign of rnd() < 0.5 ? [1, -1] : [-1, 1]) {
        const len = 4 + hw + Math.floor(rnd() * 7), nx = horiz ? x + sign * len : x, ny = horiz ? y : y + sign * len;
        if (nx < lo || nx > hi || ny < lo || ny > hi) continue;
        const cells = []; let clear = true;
        if (hw) { for (let k = 1; k <= len; k++) { const cx = horiz ? x + sign * k : x, cy = horiz ? y : y + sign * k; if (used.has(key(cx, cy)) || crowded(cx, cy)) { clear = false; break; } cells.push([cx, cy]); } }
        else for (let k = 1; k <= len; k++) { const cx = horiz ? x + sign * k : x, cy = horiz ? y : y + sign * k; if (used.has(key(cx, cy)) || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => used.has(key(cx + dx, cy + dy)) && !(cx + dx === x && cy + dy === y) && k === 1 ? false : used.has(key(cx + dx, cy + dy)) && k > 1)) { clear = false; break; } cells.push([cx, cy]); }
        if (!clear) continue;
        cells.forEach(([cx, cy]) => used.add(key(cx, cy))); prevSeg = new Set([key(x, y), ...cells.map(c => key(...c))]); x = nx; y = ny; route.push([x, y]); placed = true; break;
      }
      if (!placed) ok = i >= (hw ? 6 : 9);
      if (!placed) break;
      horiz = !horiz;
    }
    if (!ok || route.length < (hw ? 7 : 10)) continue;
    // The boss room: 3 x 2 past the end of the hall, inside the walls.
    const [ex, ey] = route[route.length - 1], [px, py] = route[route.length - 2];
    const dx = Math.sign(ex - px), dy = Math.sign(ey - py);
    let boss = dx ? [Math.max(1, Math.min(N - 4, dx > 0 ? ex + 1 : ex - 3)), Math.max(1, Math.min(N - 3, ey - 1)), 3, 2] : [Math.max(1, Math.min(N - 4, ex - 1)), Math.max(1, Math.min(N - 3, dy > 0 ? ey + 1 : ey - 2)), 3, 2];
    if (boss[0] < 1 || boss[1] < 1 || boss[0] + boss[2] > N - 1 || boss[1] + boss[3] > N - 1) continue;
    // THE BOSS ARENA (2026-11-12: "boss arenas"): a big 5 x 5 hall past the
    // end of the walk, when it fits without touching the hall.
    // 5 x 5 if it fits (centred first, then slid to the side), else 4 x 4.
    // Or pulled back over the end of the last stretch (you walk into it).
    let big = false, bossAt = null; const lastSeg = new Set(); for (let k = 0; k <= Math.abs(ex - px) + Math.abs(ey - py); k++) lastSeg.add(key(ex - dx * k, ey - dy * k));
    for (const sz of [5, 4]) for (const back of [0, 1, 2, 3]) for (const sh of [-(sz >> 1), -1, -(sz - 2), 0, -(sz - 1)]) {
      if (big) break;
      const A = dx ? [dx > 0 ? ex + 1 - back : ex - sz + back, ey + sh, sz, sz] : [ex + sh, dy > 0 ? ey + 1 - back : ey - sz + back, sz, sz];
      let fits = A[0] >= 2 && A[1] >= 2 && A[0] + sz <= N - 2 && A[1] + sz <= N - 2;
      for (let y = A[1] - 1 - hw; fits && y <= A[1] + sz + hw; y++) for (let x = A[0] - 1 - hw; x <= A[0] + sz + hw; x++) if (used.has(key(x, y)) && !lastSeg.has(key(x, y))) { fits = false; break; }
      if (fits) { big = true; boss = A; }
      if (fits) bossAt = [A[0] + sz / 2 + dx * (sz / 2 - 1.1), A[1] + sz / 2 + dy * (sz / 2 - 1.1)];
    }
    const L = { route, boss, arena: big, bossAt, peeks: [], rooms: [], split: DUNGEON_AT, ...(hw ? { hw } : {}) };
    // A cell just past the hall's wall (wide halls): clear of every other stretch, only its own hall beside it.
    const sideOk = (cell, cx, cy, nx, ny) => { if (!hw) return !used.has(key(...cell)); for (let yy = cell[1] - hw - 1; yy <= cell[1] + hw + 1; yy++) for (let xx = cell[0] - hw - 1; xx <= cell[0] + hw + 1; xx++) if (used.has(key(xx, yy)) && (xx - cx) * nx + (yy - cy) * ny !== 0) return false; return true; };
    // Two rummaging spots: a cell beside the hall, about a third and two thirds in.
    const picks = [PEEK_POOL[floor % 6], PEEK_POOL[(floor + 3) % 6]];
    for (const [j, at] of [[0, 0.3], [1, 0.64]]) {
      const pose = poseAt(L, at), cx = Math.floor(pose.x), cy = Math.floor(pose.y), side = j ? -1 : 1;
      const sx = Math.round(-Math.sin(pose.ang)) * side, sy = Math.round(Math.cos(pose.ang)) * side;
      const cell = [cx + sx * (1 + hw), cy + sy * (1 + hw)];
      if (cell[0] < 1 || cell[1] < 1 || cell[0] > N - 2 || cell[1] > N - 2 || !sideOk(cell, cx, cy, sx, sy)) continue;
      L.peeks.push({ at, cell, ...(at > DUNGEON_AT ? DUNGEON_PEEKS[floor % DUNGEON_PEEKS.length] : picks[j]) });
    }
    if (L.peeks.length < 2) continue;
    // Rooms (store, 2026-11-12: "more variation, make the rooms better, other
    // random cool shit in there"): two or three, 3 to 4 cells a side, each with
    // a theme -- the arcade corner, the TV room, the poster room, the stock
    // room, the neon room, the garage, the lounge.
    // Bigger floors, more rooms: four to six -- the shed's in the first half,
    // the dungeon's chambers (crypts, catacombs, a torch hall, a spider nest) in the second.
    const nRooms = 4 + (rnd() < 0.5 ? 1 : 0) + (rnd() < 0.5 ? 1 : 0), usedCorners = new Set(); let shedN = 0, dunN = 0;
    for (let j = 0; j < nRooms * 3 && L.rooms.length < nRooms; j++) {
      const ci = 1 + Math.floor(rnd() * (route.length - 2)); if (usedCorners.has(ci)) continue;
      const r = route[ci], w = 3 + hw + (rnd() < 0.5 ? 1 : 0), h = 3 + hw + (rnd() < 0.5 ? 1 : 0);
      const x0 = Math.max(1, Math.min(N - 1 - w, r[0] - 1 - hw - (w > 3 + hw && rnd() < 0.5 ? 1 : 0)));
      const y0 = Math.max(1, Math.min(N - 1 - h, r[1] - 1 - hw - (h > 3 + hw && rnd() < 0.5 ? 1 : 0)));
      const [bx0, by0, bw0, bh0] = boss;
      if (x0 < bx0 + bw0 + 1 && x0 + w > bx0 - 1 && y0 < by0 + bh0 + 1 && y0 + h > by0 - 1) continue;
      usedCorners.add(ci);
      const below = routeFrac(route, ci) > DUNGEON_AT;
      L.rooms.push([x0, y0, w, h, below ? SHED_THEMES + (floor + dunN++) % (ROOM_THEMES.length - SHED_THEMES) : (floor * 3 + shedN++ * 2) % SHED_THEMES]); // never the same theme twice on a floor
    }
    // Alcoves: a nook off the hall with a vending machine or a shelf of sealed.
    L.nooks = [];
    for (const [at, side, tex0] of [[0.14, -1, 10], [0.33, 1, 13], [0.62, 1, 18], [0.86, -1, 20]]) {
      const tex = at > DUNGEON_AT ? (tex0 === 10 ? 18 : tex0 === 13 ? 20 : tex0) : tex0;
      const pose = poseAt(L, at), cx = Math.floor(pose.x), cy = Math.floor(pose.y);
      const snx = Math.round(-Math.sin(pose.ang)) * side, sny = Math.round(Math.cos(pose.ang)) * side, cell = [cx + snx * (1 + hw), cy + sny * (1 + hw)];
      if (cell[0] < 1 || cell[1] < 1 || cell[0] > N - 2 || cell[1] > N - 2 || !sideOk(cell, cx, cy, snx, sny) || L.peeks.some(pk => pk.cell[0] === cell[0] && pk.cell[1] === cell[1])) continue;
      L.nooks.push({ cell, tex });
    }
    // THE CRACKED WALL (2026-11-12): beside the walk, deep in the dungeon,
    // with a 2 x 2 vault sealed behind it.
    L.secret = null;
    const inRect = (x, y, [rx, ry, rw, rh], m = 1) => x >= rx - m && x < rx + rw + m && y >= ry - m && y < ry + rh + m;
    for (const M of [2, 1]) for (const at of [SECRET_AT, SECRET_AT + 0.03, SECRET_AT - 0.03, SECRET_AT + 0.06, SECRET_AT - 0.06, SECRET_AT + 0.09, SECRET_AT - 0.09, SECRET_AT + 0.12, SECRET_AT - 0.12]) {
      if (L.secret) break;
      const pose = poseAt(L, at), cx = Math.floor(pose.x), cy = Math.floor(pose.y), lx = Math.round(Math.cos(pose.ang)), ly = Math.round(Math.sin(pose.ang));
      for (const side of [1, -1]) {
        const nx = Math.round(-Math.sin(pose.ang)) * side, ny = Math.round(Math.cos(pose.ang)) * side, wall = [cx + nx * (1 + hw), cy + ny * (1 + hw)];
        const cells = [[wall[0] + nx, wall[1] + ny], [wall[0] + 2 * nx, wall[1] + 2 * ny], [wall[0] + nx + lx, wall[1] + ny + ly], [wall[0] + 2 * nx + lx, wall[1] + 2 * ny + ly]];
        const xs = cells.map(c => c[0]), ys = cells.map(c => c[1]), room = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs) + 1, Math.max(...ys) - Math.min(...ys) + 1];
        let ok = room[0] >= 2 && room[1] >= 2 && room[0] + room[2] <= N - 2 && room[1] + room[3] <= N - 2 && !used.has(key(...wall));
        // Two cells clear all round (so the vault's gold walls never show from another hall).
        for (let y = room[1] - M - 2 * hw; ok && y <= room[1] + room[3] + M + 2 * hw - 1; y++) for (let x = room[0] - M - 2 * hw; x <= room[0] + room[2] + M + 2 * hw - 1; x++) if ((used.has(key(x, y)) && (M === 1 && !hw ? !(x === cx && y === cy) : (x - cx) * nx + (y - cy) * ny !== 0)) || inRect(x, y, L.boss, 0) || L.rooms.some(r => inRect(x, y, r, 0)) || L.peeks.some(pk => pk.cell[0] === x && pk.cell[1] === y) || L.nooks.some(nk => nk.cell[0] === x && nk.cell[1] === y)) { ok = false; break; }
        if (ok && !L.peeks.some(pk => pk.cell[0] === wall[0] && pk.cell[1] === wall[1]) && !L.nooks.some(nk => nk.cell[0] === wall[0] && nk.cell[1] === wall[1])) { L.secret = { at, wall, room, n: [nx, ny] }; break; }
      }
    }
    L.len = routeLength(L);
    return L;
  }
  const F = LAYOUTS[(Math.max(1, floor) - 1) % LAYOUTS.length];
  return { ...F, split: DUNGEON_AT, len: routeLength(F) };
}
// The walk's length in cells, and how far along it a corner sits (0..1).
export function routeLength(L) { let n = 0; for (let i = 1; i < L.route.length; i++) n += Math.hypot(L.route[i][0] - L.route[i - 1][0], L.route[i][1] - L.route[i - 1][1]); return n || 1; }
function routeFrac(route, ci) { let a = 0, all = 0; for (let i = 1; i < route.length; i++) { const d = Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]); all += d; if (i <= ci) a += d; } return all ? a / all : 0; }
const layoutCache = new Map();
// The rooms' themes: the wall all around it (a texture) and what's in it.
export const ROOM_THEMES = [
  { name: 'ARCADE CORNER', tex: 9, props: ['arcade', 'arcade', 'gumball'] },
  { name: 'TV ROOM', tex: 11, props: ['tv', 'tv', 'lavalamp'] },
  { name: 'POSTER ROOM', tex: 12, props: ['lavalamp', 'cat', 'table'] },
  { name: 'STOCK ROOM', tex: 13, props: ['table', 'cardbox', 'table'] },
  { name: 'NEON ROOM', tex: 14, props: ['gumball', 'lavalamp', 'arcade'] },
  { name: 'THE GARAGE', tex: 15, props: ['mower', 'cone', 'fridge'] },
  { name: 'THE LOUNGE', tex: 16, props: ['fridge', 'tv', 'pizza'] },
  // Down in the dungeon under the shed.
  { name: 'THE CRYPT', tex: 18, props: ['bones', 'coffin', 'candles'], dungeon: true },
  { name: 'THE TORCH HALL', tex: 19, props: ['brazier', 'skeleton', 'brazier'], dungeon: true },
  { name: 'THE LONG BOX CATACOMB', tex: 20, props: ['longboxstack', 'coffin', 'longboxopen'], dungeon: true },
  { name: 'THE SPIDER NEST', tex: 21, props: ['bones', 'crystal', 'candles'], dungeon: true },
  { name: 'THE FORGOTTEN STOCK', tex: 22, props: ['crate', 'longboxstack', 'shortbox'], dungeon: true },
];
const SHED_THEMES = 7;
// Each shed's floor and ceiling (2026-11-11: "PS1 graphics"): textured and
// lit, not a flat fade. f: planks / concrete / wet / carpet / dirt / scorched /
// stone; c: rafters / tin / tarp / drop tiles.
const SURFACES = {
  'GARDEN SHED': { f: 'planks', c: 'rafters' }, 'RUSTY TOOL SHED': { f: 'concrete', c: 'tin' }, 'FLOODED SHED': { f: 'wet', c: 'tarp' },
  'HAUNTED POTTING SHED': { f: 'dirt', c: 'rafters' }, 'RACCOON-INFESTED SHED': { f: 'carpet', c: 'drop' }, 'BURNT-OUT SHED': { f: 'scorched', c: 'tin' },
  'THE SHED BENEATH THE SHED': { f: 'stone', c: 'drop' },
  'THE 8-BIT SHED': { f: 'arcadecarpet', c: 'nessky' }, 'THE SNOWED-IN SHED': { f: 'snow', c: 'rafters' }, 'THE GARAGE': { f: 'concrete', c: 'tin' },
  'THE STORM SHED': { f: 'wet', c: 'tin' }, 'THE OVERGROWN SHED': { f: 'moss', c: 'rafters' }, 'THE NIGHT SHIFT SHED': { f: 'carpet', c: 'drop' },
  'THE BIG SHED': { f: 'planks', c: 'rafters' },
  'THE GINGERBREAD SHED': { f: 'candy', c: 'icingroof' }, 'THE ICE RINK SHED': { f: 'ice', c: 'lightsceil' }, 'THE TOY WORKSHOP': { f: 'planks', c: 'lightsceil' },
  'THE TANGLED LIGHTS SHED': { f: 'carpet', c: 'lightsceil' }, 'THE BURNT COOKIE SHED': { f: 'checker', c: 'drop' }, 'THE CHIMNEY SHED': { f: 'hearth', c: 'rafters' },
  'THE SNOW GLOBE SHED': { f: 'snow', c: 'globeglass' },
};
// HOLIDAY HAVOC'S DUNGEONS (store, 2026-12-10: "add more stuff to the dungeons for next week"): what's under each
// holiday shed -- its own stone (colours and what's set in it), floor, ceiling, props down there and what drifts in the
// air. The chests turn into wrapped presents.
export const HOLIDAY_DEEP = Object.freeze({
  'THE GINGERBREAD SHED': { name: 'THE CANDY CAVERNS', stone: [[176, 104, 52], [250, 238, 226], [206, 132, 70]], feature: 'gumdrops', f: 'caramel', c: 'icingroof', air: 'twinkle', props: ['gumdrop', 'pic', 'peppermint', 'giftchest', 'pic', 'gumdrop', 'candycane', 'pic', 'peppermint', 'frozenbox'] },
  'THE ICE RINK SHED': { name: 'THE FROZEN CATACOMB', stone: [[150, 200, 236], [84, 136, 186], [214, 238, 252]], feature: 'frozen', f: 'ice', c: 'icicles', air: 'snow', props: ['frozenbox', 'pic', 'icespike', 'frozenbox', 'pic', 'icespike', 'snowman', 'pic', 'frozenbox', 'sled'] },
  'THE TOY WORKSHOP': { name: 'THE BROKEN TOY VAULT', stone: [[122, 42, 38], [44, 20, 18], [160, 66, 54]], feature: 'toys', f: 'planks', c: 'rafters', air: 'dust', props: ['toypile', 'pic', 'longboxstack', 'toypile', 'pic', 'crate', 'toysoldier', 'pic', 'toypile', 'giftchest'] },
  'THE TANGLED LIGHTS SHED': { name: 'THE BLOWN FUSE CELLAR', stone: [[62, 62, 72], [22, 22, 28], [86, 86, 98]], feature: 'bulbs', f: 'rubber', c: 'lightsceil', air: 'twinkle', props: ['lightsball', 'pic', 'crate', 'lightsball', 'pic', 'longbox', 'lightsball', 'pic', 'shortbox', 'coalbrazier'] },
  'THE BURNT COOKIE SHED': { name: 'THE OVEN DEPTHS', stone: [[152, 62, 34], [52, 22, 12], [190, 92, 48]], feature: 'embers', f: 'hearth', c: 'vault', air: 'ember', props: ['coalbrazier', 'pic', 'oven', 'coalpile', 'pic', 'coalbrazier', 'cookietray', 'pic', 'longboxopen', 'coalpile'] },
  'THE CHIMNEY SHED': { name: 'THE COAL MINE', stone: [[40, 38, 42], [16, 14, 16], [70, 66, 72]], feature: 'seams', f: 'coal', c: 'rafters', air: 'ember', props: ['minecart', 'pic', 'coalpile', 'naughtylist', 'pic', 'coalpile', 'minecart', 'pic', 'coalbrazier', 'giftchest'] },
  'THE SNOW GLOBE SHED': { name: 'THE SNOW CAVE', stone: [[218, 228, 240], [168, 184, 206], [246, 250, 255]], feature: 'frozen', f: 'snow', c: 'icicles', air: 'snow', props: ['icespike', 'pic', 'snowman', 'sled', 'pic', 'icespike', 'frozenbox', 'pic', 'xtree', 'icespike'] },
});
for (const [shed, d] of Object.entries(HOLIDAY_DEEP)) if (PALETTES[shed]) PALETTES[shed] = { ...PALETTES[shed], deep: d };
// The stone down there: blocks in the shed's colours, and what's set in them (gumdrops, comics frozen in the ice,
// broken toys, dead bulbs, glowing embers, coal seams).
function deepStoneTex(d) {
  const [base, mortar, hi] = d.stone;
  return px => { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const bx = (x + ((y >> 3) % 2) * 8) & 15, by = y & 7, h = ((x * 73856093) ^ (y * 19349663)) >>> 0, k = (h % 13) - 6; px(x, y, bx === 0 || by === 0 ? mortar : by === 1 ? hi : [base[0] + k, base[1] + k, base[2] + k]); }
    if (d.feature === 'gumdrops') [[5, 11, 0], [22, 4, 2], [13, 20, 4], [27, 26, 1]].forEach(([x, y, c]) => { const b = BULBS[c]; fill(px, x - 1, y, 4, 2, b); fill(px, x, y - 1, 2, 1, b); px(x, y, [255, 255, 255]); });
    if (d.feature === 'frozen') [[3, 10], [19, 18]].forEach(([x, y], i) => { fill(px, x, y, 7, 10, [[200, 40, 40], [40, 90, 190]][i]); fill(px, x, y, 7, 2, [240, 230, 200]); fill(px, x + 2, y + 4, 3, 4, [250, 220, 120]); for (let k = 0; k < 7; k++) px(x - 1 + k + 2, y - 1 + k, [240, 250, 255]); });
    if (d.feature === 'toys') { fill(px, 4, 12, 5, 5, [255, 210, 60]); fill(px, 20, 19, 6, 6, [60, 120, 220]); fill(px, 21, 17, 4, 2, [230, 40, 50]); px(6, 14, [30, 30, 30]); }
    if (d.feature === 'bulbs') { for (let x = 0; x < T; x++) px(x, 9 + Math.round(Math.sin(x / 5) * 2), [30, 70, 40]); [[4, 1], [12, 3], [20, 0], [28, 4]].forEach(([x, c], i) => fill(px, x, 11 + Math.round(Math.sin(x / 5) * 2), 2, 3, i % 2 ? [70, 70, 70] : BULBS[c])); }
    if (d.feature === 'embers') [[6, 14], [18, 6], [25, 22], [10, 27]].forEach(([x, y]) => { fill(px, x, y, 3, 2, [255, 110, 30]); px(x + 1, y, [255, 220, 90]); });
    if (d.feature === 'seams') for (let x = 0; x < T; x++) { const y = 12 + Math.round(Math.sin(x / 4) * 3); px(x, y, [10, 10, 12]); px(x, y + 1, [90, 84, 92]); if (x % 9 === 3) px(x, y - 1, [200, 200, 210]); }
  };
}
function surfaceTex(kind) {
  const n = (x, y, k) => ((x * 73856093) ^ (y * 19349663) ^ (k * 83492791)) >>> 0;
  const noise = (x, y, k, a) => ((n(x, y, k) % 1000) / 1000 - 0.5) * a;
  return tex(px => {
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      let c;
      if (kind === 'planks') { const b = (y >> 3) % 2; c = b ? [96, 64, 40] : [110, 74, 46]; if ((y & 7) === 7) c = [40, 26, 14]; if ((x + (y >> 3) * 11) % 32 === 0) c = [50, 32, 18]; }
      else if (kind === 'concrete') { c = [104, 104, 100]; if ((x === 15 || y === 15)) c = [70, 70, 68]; }
      else if (kind === 'wet') { c = [70, 84, 86]; const d = Math.hypot(x - 20, y - 12); if (d < 7) c = [60, 110, 140]; if (d < 5) c = [90, 150, 180]; }
      else if (kind === 'carpet') { c = ((x >> 2) + (y >> 2)) % 2 ? [120, 34, 40] : [100, 26, 34]; if (Math.hypot(x - 9, y - 22) < 4) c = [70, 50, 30]; }
      else if (kind === 'dirt') c = [78, 60, 40];
      else if (kind === 'checker') { c = ((x >> 3) + (y >> 3)) % 2 ? [34, 32, 40] : [206, 200, 188]; if ((x * 11 + y * 7) % 53 === 0) c = [120, 110, 96]; }
      else if (kind === 'tile') { c = [178, 160, 128]; if ((x & 7) === 0 || (y & 7) === 0) c = [120, 106, 84]; if (((x >> 3) * 3 + (y >> 3)) % 5 === 0) c = [c[0] - 18, c[1] - 16, c[2] - 12]; }
      else if (kind === 'rubber') { c = [44, 46, 50]; if ((x + y) % 6 === 0 || (x - y + 64) % 6 === 0) c = [62, 64, 70]; }
      // The arcade's carpet: black, with neon squiggles, rings, pluses and dots (our own pattern).
      else if (kind === 'arcadecarpet') { const sx = x + ((y >> 3) & 1) * 4, cx = sx >> 3, cy = y >> 3, lx = sx & 7, ly = y & 7, h = n(cx, cy, 9) % 5, col = [[252, 116, 180], [60, 188, 252], [248, 216, 32], [128, 208, 16], [216, 40, 0]][n(cx, cy, 3) % 5], d = (lx - 3.5) ** 2 + (ly - 3.5) ** 2;
        const on = h === 0 ? ly === (lx % 4 < 2 ? 2 : 4) : h === 1 ? d > 3 && d < 7.5 : h === 2 ? (lx === 3 && ly >= 1 && ly <= 5) || (ly === 3 && lx >= 1 && lx <= 5) : h === 3 ? (lx === 1 && ly === 2) || (lx === 5 && ly === 5) : false;
        px(x, y, on ? col : [8, 8, 16]); continue; }
      else if (kind === 'nesground') { const bx = x & 7, by = y & 7; px(x, y, bx === 0 || by === 0 ? [0, 0, 0] : by === 1 || bx === 1 ? [252, 188, 176] : [200, 76, 12]); continue; }
      else if (kind === 'nestile') { const bx = x & 15, by = y & 15; c = bx === 0 || by === 0 ? [0, 30, 116] : bx === 1 || by === 1 ? [76, 154, 236] : [8, 76, 196]; px(x, y, c); continue; }
      else if (kind === 'nesstone') { const bx = (x + ((y >> 3) % 2) * 8) & 15, by = y & 7; c = bx === 0 || by === 0 ? [0, 0, 0] : by === 1 ? [188, 188, 236] : [152, 150, 152]; px(x, y, c); continue; }
      else if (kind === 'nessky') { c = (x * 13 + y * 7) % 61 === 0 ? [252, 252, 252] : [0, 0, 0]; px(x, y, c); continue; }
      else if (kind === 'snow') { c = [214, 222, 232]; if (Math.hypot((x & 15) - 8, (y & 15) - 6) < 3) c = [190, 200, 214]; if ((x * 5 + y * 11) % 37 === 0) c = [150, 120, 90]; }
      else if (kind === 'moss') { c = (x * 7 + y * 13) % 5 ? [70, 92, 40] : [92, 120, 52]; if ((y & 7) === 7) c = [50, 40, 24]; }
      else if (kind === 'scorched') { c = [52, 40, 34]; if ((x * y) % 13 === 0) c = [22, 16, 14]; }
      else if (kind === 'stone') { const bx = (x + ((y >> 3) % 2) * 8) & 15, by = y & 7; c = bx === 0 || by === 0 ? [30, 24, 40] : [70, 62, 84]; }
      else if (kind === 'cobble') { const cx = (x + ((y >> 3) % 2) * 4) % 8, cy = y % 8, e = Math.hypot(cx - 3.5, cy - 3.5); c = e > 3.6 ? [26, 24, 30] : [74 - e * 6, 70 - e * 6, 78 - e * 5]; if ((x * 7 + y * 3) % 23 === 0) c = [52, 74, 40]; }
      else if (kind === 'vault') { c = [36, 32, 40]; if ((y & 15) === 0 || (x & 15) === 0) c = [18, 16, 22]; if (((x + y) & 15) === 3) c = [44, 40, 50]; }
      else if (kind === 'rafters') { c = [34, 26, 20]; if ((x & 15) < 4) c = [92, 62, 38]; if ((x & 15) === 3) c = [50, 32, 20]; }
      else if (kind === 'tin') { c = (x >> 1) % 2 ? [92, 96, 104] : [70, 74, 80]; if ((x * 3 + y) % 29 === 0) c = [130, 74, 40]; }
      else if (kind === 'tarp') { c = [40, 70, 130]; if ((x + y) % 11 === 0) c = [30, 54, 104]; }
      // The holiday sheds' floors and ceilings: peppermint tiles, rink ice, a brick hearth, icing on a gingerbread roof,
      // strings of bulbs overhead, the snow globe's glass sky.
      else if (kind === 'candy') { const cx = (x & 15) - 7.5, cy = (y & 15) - 7.5, d = Math.hypot(cx, cy), a = Math.atan2(cy, cx); c = d > 7.4 ? [120, 30, 34] : (Math.floor((a + d * 0.35) / (Math.PI / 4)) + 8) % 2 ? [236, 236, 236] : [214, 36, 46]; }
      else if (kind === 'caramel') { c = [176, 104, 40]; const w = Math.sin(x * 0.4 + Math.sin(y * 0.3) * 2); if (w > 0.7) c = [214, 146, 70]; if (w < -0.8) c = [130, 70, 26]; if ((x * 7 + y * 13) % 41 === 0) c = [250, 240, 220]; }
      else if (kind === 'coal') { c = [34, 32, 36]; const cx = (x + ((y >> 2) % 2) * 2) & 3, cy = y & 3; if (cx === 0 || cy === 0) c = [18, 16, 18]; if ((x * 11 + y * 5) % 29 === 0) c = [96, 92, 104]; if ((x * 13 + y * 7) % 97 === 0) c = [230, 90, 30]; }
      else if (kind === 'icicles') { c = [150, 196, 230]; const col = x & 3, len = 6 + ((x >> 2) * 37 % 9); if (col !== 3 && (y & 15) < len - col) c = (y & 15) === 0 ? [230, 246, 255] : [196, 230, 250]; if ((y & 15) === 15) c = [110, 160, 205]; }
      else if (kind === 'ice') { c = [196, 226, 244]; if ((x * 3 + y * 5) % 23 === 0 || (x - y + 64) % 31 === 0) c = [236, 248, 255]; if (Math.abs(((x + y * 2) % 32) - 16) < 1) c = [168, 204, 230]; }
      else if (kind === 'hearth') { const bx = (x + ((y >> 2) % 2) * 4) & 7, by = y & 3; c = bx === 0 || by === 0 ? [70, 62, 58] : [150 - (x * y % 7) * 4, 54, 42]; }
      else if (kind === 'icingroof') { c = (x >> 3) % 2 ? [132, 76, 36] : [118, 68, 32]; const drip = 3 + ((x * 7) % 5) + (x % 4 === 0 ? 3 : 0); if ((y & 15) < drip) c = [246, 244, 240]; if ((y & 15) === 0 && x % 6 === 2) c = [230, 40, 60]; }
      else if (kind === 'lightsceil') { c = [14, 12, 20]; for (const k of [0, 1]) { const wy = Math.round(8 + k * 14 + Math.sin(x / 32 * Math.PI * 2 + k * 2) * 3); if (y === wy) c = [30, 70, 40]; if (y === wy + 1 && x % 4 === k * 2) c = [[255, 60, 60], [255, 220, 60], [80, 220, 120], [80, 160, 255]][(x >> 2) % 4]; } px(x, y, c); continue; }
      else if (kind === 'globeglass') { c = [150 + (y >> 1), 182 + (y >> 2), 226]; if ((x * 13 + y * 7) % 41 === 0) c = [252, 252, 255]; px(x, y, c); continue; }
      else { c = [170, 166, 150]; if ((x & 15) === 0 || (y & 15) === 0) c = [96, 94, 86]; if (Math.hypot(x - 22, y - 9) < 3) c = [140, 120, 70]; }
      const k = noise(x, y, kind.length, 18);
      px(x, y, [c[0] + k, c[1] + k, c[2] + k]);
    }
  });
}
// PS1-style color: a 4 x 4 ordered dither, then 5 bits per channel.

// THE SECTIONS OF A FLOOR (2026-12-08): the shed's walk is three stretches -- the way in, the collector wall, the stock
// room -- each with its own walls, floor, ceiling and things lying about, so the walk keeps changing. Fixed by where
// you are along the walk; nothing random.
export const SECTIONS = 3;
export const sectionAt = (fr, split = DUNGEON_AT) => Math.min(SECTIONS - 1, Math.max(0, Math.floor(fr / split * SECTIONS)));
const SECTION_WALLS = [[6, 4, 8, 6, 12, 4, 6, 8, 4, 6, 7, 8], [3, 2, 13, 3, 1, 2, 3, 13, 2, 3, 1, 2]];
const SECTION_FLOORS = [{ f: 'checker', c: 'drop' }, { f: 'tile', c: 'tin' }, { f: 'carpet', c: 'tarp' }, { f: 'rubber', c: 'rafters' }, { f: 'concrete', c: 'tarp' }, { f: 'planks', c: 'tin' }];
export function sectionSurfaces(shed, floor) {
  const base = SURFACES[shed] || SURFACES['GARDEN SHED'];
  if (shed === EIGHT_BIT) return [base, base, base];
  // A holiday shed's other thirds come from the other holiday sheds (snow, ice, candy, hearth), never a plain shed's.
  if (PALETTES[shed]?.style) { const pool = Object.keys(PALETTES).filter(k => PALETTES[k].style && k !== shed).map(k => SURFACES[k]).filter(x => x && x.f !== base.f && x.c !== base.c), k = Math.max(1, Math.floor(floor) || 1), two = pool[k % pool.length], rest = pool.filter(x => x.f !== two.f && x.c !== two.c); return [base, two, rest[(k + 1) % rest.length] || two]; }
  // Each third differs from the others in floor AND ceiling.
  const k = Math.max(1, Math.floor(floor) || 1), pool = SECTION_FLOORS.filter(x => x.f !== base.f && x.c !== base.c);
  const two = pool[k % pool.length], rest = pool.filter(x => x.f !== two.f && x.c !== two.c);
  return [base, two, rest[k % rest.length]];
}
// What lies about in each section, after the shed's own things in the first: the collector wall's, then the stock room's.
const SECTION_PROPS = [['figure', 'tv', 'lavalamp', 'arcade', 'crt', 'gumball'], ['cardbox', 'shortbox', 'crate', 'fridge', 'trashcan', 'longboxstack']];
export const layoutFor = floor => { const f = Math.max(1, Math.floor(floor) || 1); if (!layoutCache.has(f)) layoutCache.set(f, generateLayout(f)); return layoutCache.get(f); };

// The grid: everything wall (1..5 = texture) except the route, the peek
// cells and the boss room. Wall textures follow a fixed pattern.
export function buildMap(floor, fork = '') {
  const L = layoutFor(floor), hw = L.hw || 0, fl = floor > WIDE_KEY ? floor - WIDE_KEY : floor, N = GRID, grid = Array.from({ length: N }, () => Array(N).fill(1)), zone = new Uint8Array(N * N), sect = new Uint8Array(N * N), split = L.split ?? DUNGEON_AT;
  const open = (x, y) => { if (x > 0 && y > 0 && x < N - 1 && y < N - 1) grid[y][x] = 0; };
  // Each open cell is the shed (0) or the dungeon under it (1), by how far along the walk it is.
  const total = L.len || routeLength(L), mark = (x, y, z) => { if (x > 0 && y > 0 && x < N - 1 && y < N - 1) zone[y * N + x] = z; };
  let acc = 0;
  for (let i = 1; i < L.route.length; i++) {
    const [x0, y0] = L.route[i - 1], [x1, y1] = L.route[i];
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) { const fr = (acc + Math.hypot(x - x0, y - y0)) / total, z = fr > split ? 1 : 0, sc = sectionAt(fr, split); for (let yy = y - hw; yy <= y + hw; yy++) for (let xx = x - hw; xx <= x + hw; xx++) { if (hw && grid[yy]?.[xx] === 0 && zone[yy * N + xx] <= z) continue; open(xx, yy); mark(xx, yy, z); if (xx > 0 && yy > 0 && xx < N - 1 && yy < N - 1) sect[yy * N + xx] = sc; } }
    acc += Math.hypot(x1 - x0, y1 - y0);
  }
  const [bx, by, bw, bh] = L.boss;
  for (let y = by; y < by + bh; y++) for (let x = bx; x < bx + bw; x++) { open(x, y); mark(x, y, 1); }
  for (const p of L.peeks) { open(...p.cell); mark(...p.cell, p.at > split ? 1 : 0); }
  for (const [rx, ry, rw, rh, th] of L.rooms || []) for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) { open(x, y); mark(x, y, ROOM_THEMES[th ?? 0]?.dungeon ? 1 : 0); }
  if (L.secret) { const [vx, vy, vw, vh] = L.secret.room; for (let y = vy; y < vy + vh; y++) for (let x = vx; x < vx + vw; x++) { open(x, y); mark(x, y, 1); } }
  for (const nk of L.nooks || []) { open(...nk.cell); mark(...nk.cell, nk.tex >= 17 ? 1 : 0); }
  // A wall is the dungeon's when every open cell beside it is.
  const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) if (grid[y][x]) { const side = N4.filter(([dx, dy]) => grid[y + dy][x + dx] === 0); if (side.length && side.every(([dx, dy]) => zone[(y + dy) * N + x + dx])) zone[y * N + x] = 1; }
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) if (grid[y][x]) { const o = N4.find(([dx, dy]) => grid[y + dy][x + dx] === 0); if (o) sect[y * N + x] = sect[(y + o[1]) * N + x + o[0]]; }
  // Textures on a fixed pattern: duct-taped boards (1), booster pegboard (2),
  // long-box shelves (3), the comic rack (4), the slab wall (6), the flyer
  // corkboard (7), binder pages (8); each peek looks at its own; the boss room is 5.
  // Chat's pick at the fork changes the shed: LEFT is the collector side
  // (slabs, binders, racks), RIGHT the bargain side (long boxes, bins, packs).
  const PATTERN = fork === 'left' ? [6, 8, 4, 6, 1, 8, 4, 6, 1, 8, 6, 4] : fork === 'right' ? [3, 1, 2, 3, 7, 1, 3, 2, 1, 3, 7, 2] : [1, 4, 2, 1, 3, 6, 1, 7, 8, 1, 4, 3];
  // Each shed mixes its own extras into the walls (posters, garage doors, TVs, neon...).
  const EXTRA = [[12, 15], [15, 13], [12, 11], [12, 14], [16, 15], [15, 12], [14, 9]][(Math.max(1, fl) - 1) % 7];
  const pat = PATTERN.slice(); pat[floor % 12] = EXTRA[0]; pat[(floor + 6) % 12] = EXTRA[1];
  // EACH SECTION ITS OWN LOOK (store, 2026-12-08: "The sections of each floor should feel new and refreshing"): the
  // walk's middle and last stretches get their own wall mixes -- the collector wall, then the stock-room side -- each
  // with the shed's extras worked in. (Chat's fork still sets the whole shed's walls.)
  const pats = fork ? [pat, pat, pat] : [pat, ...SECTION_WALLS.map((w, k) => { const q = w.slice(); q[(floor + k) % 12] = EXTRA[k % 2]; q[(floor + 4 + k) % 12] = EXTRA[(k + 1) % 2]; return q; })];
  // The dungeon's walls: stone, crypt niches, rotten long boxes, cobwebs and chains.
  const DPAT = [17, 17, 21, 17, 20, 22, 17, 21, 17, 18, 20, 17];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (grid[y][x]) grid[y][x] = zone[y * N + x] ? DPAT[(x * 3 + y * 5 + floor) % 12] : pats[sect[y * N + x]][(x * 3 + y * 5 + floor) % 12];
  // A themed room's walls all around it.
  for (const [rx, ry, rw, rh, th] of L.rooms || []) { const tx = ROOM_THEMES[th ?? 0]?.tex; if (tx) for (let y = ry - 1; y <= ry + rh; y++) for (let x = rx - 1; x <= rx + rw; x++) if (grid[y]?.[x]) grid[y][x] = tx; }
  for (const nk of L.nooks || []) { const [cx, cy] = nk.cell; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (grid[cy + dy]?.[cx + dx]) grid[cy + dy][cx + dx] = nk.tex; }
  for (const p of L.peeks) { const [cx, cy] = p.cell; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (grid[cy + dy]?.[cx + dx]) grid[cy + dy][cx + dx] = p.tex; }
  // The vault's gold walls, and the cracked wall that seals it.
  // (Only walls that face nothing but the vault -- from the hall it's plain stone.)
  if (L.secret) { const [vx, vy, vw, vh] = L.secret.room, inV = (x, y) => x >= vx && x < vx + vw && y >= vy && y < vy + vh; for (let y = vy - 1; y <= vy + vh; y++) for (let x = vx - 1; x <= vx + vw; x++) if (grid[y]?.[x] && N4.every(([dx, dy]) => grid[y + dy]?.[x + dx] !== 0 || inV(x + dx, y + dy))) grid[y][x] = 28; grid[L.secret.wall[1]][L.secret.wall[0]] = 25; }
  // The arena's walls: rune stone, a torch on every other one.
  for (let y = by - 1; y <= by + bh; y++) for (let x = bx - 1; x <= bx + bw; x++) if (grid[y]?.[x]) grid[y][x] = L.arena ? ((x + y) % 2 ? 23 : 19) : 5;
  // Walls that face the walk and are racks or slab walls become frames for
  // the store's own item photos (1000 + n*100 + the wall's own texture, which
  // shows when there are no photos).
  let n = 0;
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) if ((grid[y][x] === 4 || grid[y][x] === 6 || (grid[y][x] === 12 && (x + y) % 2 === 0) || (grid[y][x] === 1 && (x * 7 + y * 3 + floor) % 3 === 0) || ((grid[y][x] === 18 || grid[y][x] === 20) && (x * 5 + y * 3 + floor) % 2 === 0) || (grid[y][x] === 17 && (x * 3 + y * 7 + floor) % 4 === 0) || (grid[y][x] === 23 && L.arena)) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => grid[y + dy][x + dx] === 0)) grid[y][x] = 1000 + (n++) * 100 + grid[y][x];
  // WINDOWS (2026-11-12: "weather in the shed has to make sense, we're
  // inside -- through open windows"): now and then a plain shed wall is an
  // open window; the sky and the weather show through it, and daylight comes in.
  const wins = [];
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const c = grid[y][x]; if (zone[y * N + x] || !(c === 1 || c === 3 || c === 7) || (x * 5 + y * 7 + floor) % 7) continue;
    const o = N4.find(([dx, dy]) => grid[y + dy][x + dx] === 0 && !zone[(y + dy) * N + x + dx]); if (!o) continue;
    grid[y][x] = 24; wins.push({ x: x + 0.5 + o[0] * 0.8, y: y + 0.5 + o[1] * 0.8, win: true, nx: o[0], ny: o[1] });
  }
  // Lights along the walk: bare bulbs in the shed, torches on the dungeon's walls.
  const lights = [...wins];
  for (let k = 0, step = 5 / total; k * step < 0.985; k++) {
    const t = 0.04 + k * step, p = poseAt(L, t), below = t > split;
    if (!below) { lights.push({ x: p.x, y: p.y, torch: false }); continue; }
    const side = k % 2 ? 1 : -1, wx = Math.floor(p.x + Math.round(-Math.sin(p.ang)) * side * (1 + hw)), wy = Math.floor(p.y + Math.round(Math.cos(p.ang)) * side * (1 + hw));
    if (grid[wy]?.[wx] && grid[wy][wx] < 1000 && ![5, 25, 28].includes(grid[wy][wx])) grid[wy][wx] = 19; // the torch hangs on the wall beside the walk
    lights.push({ x: p.x + (wx + 0.5 - p.x) * 0.55, y: p.y + (wy + 0.5 - p.y) * 0.55, torch: true });
  }
  for (const [rx, ry, rw, rh] of L.rooms || []) lights.push({ x: rx + rw / 2, y: ry + rh / 2, torch: !!zone[Math.floor(ry + rh / 2) * N + Math.floor(rx + rw / 2)] });
  if (L.secret) { const [vx, vy, vw, vh] = L.secret.room; lights.push({ x: vx + vw / 2, y: vy + vh / 2, torch: true, vault: true }); }
  // The arena: a torch in each corner.
  if (L.arena) for (const [cx, cy] of [[bx + 0.6, by + 0.6], [bx + bw - 0.6, by + 0.6], [bx + 0.6, by + bh - 0.6], [bx + bw - 0.6, by + bh - 0.6]]) lights.push({ x: cx, y: cy, torch: true, arena: true });
  return { grid, layout: L, zone, sect, lights };
}

// Where you stand at a point along the route (0..1): position and facing.
// The last stretch ends at the boss room; turns ease in near corners.
export function poseAt(layout, t) {
  const pts = layout.route.map(([x, y]) => [x + 0.5, y + 0.5]);
  const segs = []; let total = 0;
  for (let i = 1; i < pts.length; i++) { const len = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(len); total += len; }
  let d = Math.max(0, Math.min(1, t)) * total * 0.94;
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i] || i === segs.length - 1) {
      const f = Math.min(1, d / segs[i]), [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      let ang = Math.atan2(by - ay, bx - ax);
      // Start turning toward the next stretch in the last 0.8 of a cell.
      // Turns ease across the corner (half before, half after), so the view
      // never snaps and never stares into the corner wall.
      const wrap = v => { while (v > Math.PI) v -= 2 * Math.PI; while (v < -Math.PI) v += 2 * Math.PI; return v; };
      if (i + 1 < segs.length && segs[i] - d < 1.3) { const next = Math.atan2(pts[i + 2][1] - by, pts[i + 2][0] - bx), e = 1 - (segs[i] - d) / 1.3; ang += wrap(next - ang) * e * e * (3 - 2 * e) * 0.5; }
      else if (i > 0 && d < 1.3) { const prev = Math.atan2(ay - pts[i - 1][1], ax - pts[i - 1][0]), e = 1 - d / 1.3; ang += wrap(prev - ang) * e * e * (3 - 2 * e) * 0.5; }
      return { x: ax + (bx - ax) * f, y: ay + (by - ay) * f, ang };
    }
    d -= segs[i];
  }
  return { x: pts[0][0], y: pts[0][1], ang: 0 };
}

// ── Textures (32 x 32), drawn once ──
const T = 32;
function tex(draw) { const c = new Uint8ClampedArray(T * T * 3); const px = (x, y, [r, g, b]) => { if (x < 0 || y < 0 || x >= T || y >= T) return; const i = (y * T + x) * 3; c[i] = r; c[i + 1] = g; c[i + 2] = b; }; draw(px); return c; }
const fill = (px, x0, y0, w, h, col) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) px(x, y, col); };
// A tiny 3x5 font for price stickers and flyers.
const FONT = { 'W': '101101111111101', 'I': '111010010010111', '8': '111101111101111', 'H': '101101111101101', 'K': '101110100110101', '!': '010010010000010', '$': '011110010011110', '1': '010110010010111', '0': '111101101101111', 'F': '111100110100100', 'N': '101111111111101', 'M': '101111111101101', 'B': '110101111101110', 'U': '101101101101111', 'Y': '101101010010010', '2': '111001111100111', '5': '111100111001111', 'S': '111100111001111', 'A': '010101111101101', 'L': '100100100100111', 'E': '111100110100111', 'C': '111100100100111', 'G': '111100101101111', 'D': '110101101101110', 'R': '110101110101101', 'T': '111010010010010', 'P': '110101110100100', 'O': '111101101101111' };
function text(px, x, y, str, col) { [...str].forEach((ch, k) => { const g = FONT[ch]; if (!g) return; for (let i = 0; i < 15; i++) if (g[i] === '1') px(x + k * 4 + (i % 3), y + Math.floor(i / 3), col); }); }
// Stone brick for the dungeon (no chance: the speckle is a fixed hash).
function stoneTex(px) { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const bx = (x + ((y >> 3) % 2) * 8) & 15, by = y & 7, h = ((x * 73856093) ^ (y * 19349663)) >>> 0, k = (h % 17) - 8; px(x, y, bx === 0 || by === 0 ? [24, 22, 28] : [72 + k, 70 + k, 80 + k]); if (h % 61 === 0) px(x, y, [54, 80, 44]); } }
// THE HOLIDAY SHEDS' WALLS (2026-12-10): gingerbread with icing and gumdrops, ice blocks, the workshop's red and green
// planks under a candy stripe, boards wrapped in tangled lights, kitchen tile going brown from the smoke, sooty
// chimney brick, the snow globe's frosted boards. The other textures (shelves, racks, posters) sit on these.
const BULBS = [[255, 60, 60], [255, 220, 60], [80, 220, 120], [80, 160, 255], [255, 120, 220]];
function holidayWall(p) {
  const h = (x, y) => (((x * 73856093) ^ (y * 19349663)) >>> 0) % 100;
  if (p.style === 'ginger') return px => { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) px(x, y, (x >> 3) % 2 ? p.a : p.b);
    for (let x = 7; x < T; x += 8) for (let y = 0; y < T; y++) if ((y >> 1) % 2) px(x, y, [246, 244, 238]);
    for (let x = 0; x < T; x++) { const z = Math.abs((x % 6) - 3); px(x, 2 + z, [250, 250, 246]); px(x, 26 + z, [250, 250, 246]); }
    [[4, 12, 0], [12, 18, 1], [20, 11, 2], [27, 17, 4]].forEach(([x, y, k]) => { fill(px, x, y, 3, 3, BULBS[k]); px(x, y, [255, 255, 255]); }); };
  if (p.style === 'ice') return px => { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const bx = (x + ((y >> 3) % 2) * 8) & 15, by = y & 7; px(x, y, bx === 0 || by === 0 ? p.gap : by === 1 ? [226, 244, 255] : h(x, y) < 6 ? [236, 248, 255] : (x + y) % 9 === 0 ? p.b : p.a); }
    for (let k = 0; k < 9; k++) { px(5 + k, 20 + (k >> 1), [96, 140, 180]); px(22 - (k >> 1), 4 + k, [96, 140, 180]); } };
  if (p.style === 'workshop') return px => { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) px(x, y, (x >> 3) % 2 ? p.a : p.b); for (let x = 7; x < T; x += 8) fill(px, x, 0, 1, T, p.gap);
    for (let y = 0; y < 4; y++) for (let x = 0; x < T; x++) px(x, y, ((x + y) >> 1) % 2 ? [240, 240, 240] : [220, 30, 40]); fill(px, 0, 4, T, 1, [60, 30, 20]);
    fill(px, 3, 14, 26, 1, [90, 60, 36]); [[5, 10, [255, 210, 60]], [13, 9, [80, 160, 255]], [21, 10, [240, 240, 240]]].forEach(([x, y, c]) => fill(px, x, y, 5, 4, c)); };
  if (p.style === 'lights') return px => { for (let x = 0; x < T; x++) for (let y = 0; y < T; y++) px(x, y, (x >> 3) % 2 ? p.a : p.b); for (let x = 7; x < T; x += 8) fill(px, x, 0, 1, T, p.gap);
    // Three strands, tangled: they wander across each other; a bulb every few pixels.
    [[6, 0.7, 0], [15, 1.3, 2], [24, 0.9, 4]].forEach(([y0, f, ph], s) => { for (let x = 0; x < T; x++) { const y = Math.round(y0 + Math.sin(x / T * Math.PI * 2 * f + ph) * 5 + Math.sin(x * 0.7 + s) * 1.2); px(x, y, [20, 60, 30]); if ((x + s * 2) % 5 === 0) { const c = BULBS[(x + s) % 5]; px(x, y + 1, c); px(x, y + 2, c); px(x - 1, y + 1, c.map(v => v * 0.6)); } } }); };
  if (p.style === 'kitchen') return px => { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const bx = (x + ((y >> 2) % 2) * 4) & 7, by = y & 3, smoke = Math.max(0, 1 - y / 14) * (0.55 + 0.25 * Math.sin(x * 0.4)); let c = bx === 0 || by === 0 ? p.gap : by === 1 ? [244, 242, 236] : p.a; px(x, y, c.map(v => v * (1 - smoke * 0.6) + 40 * smoke * 0.3)); }
    for (let x = 0; x < T; x++) px(x, 18, [200, 40, 40]); };
  if (p.style === 'chimney') return px => { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const bx = (x + ((y >> 2) % 2) * 4) & 7, by = y & 3, soot = Math.max(0, 1 - y / 20) * 0.7 + (h(x, y) < 8 ? 0.3 : 0); const c = bx === 0 || by === 0 ? p.gap : by === 1 ? [176, 70, 56] : (x * 3 + y) % 11 === 0 ? p.b : p.a; px(x, y, c.map(v => v * (1 - soot))); }
    for (let x = 2; x < 30; x++) { px(x, 26, [60, 34, 20]); px(x, 27, [90, 52, 30]); } };
  // the snow globe: frosted pale boards, a snow drift along the bottom, frost in the corners
  return px => { for (let x = 0; x < T; x++) for (let y = 0; y < T; y++) px(x, y, (x >> 3) % 2 ? p.a : p.b); for (let x = 7; x < T; x += 8) fill(px, x, 0, 1, T, p.gap);
    for (let x = 0; x < T; x++) { const top = 25 - Math.round(2 + 2 * Math.sin(x * 0.45)); for (let y = top; y < T; y++) px(x, y, y === top ? [255, 255, 255] : [232, 240, 250]); }
    for (let k = 0; k < 7; k++) { px(k, 0, [255, 255, 255]); px(0, k, [255, 255, 255]); px(31 - k, 0, [255, 255, 255]); px(31, k, [255, 255, 255]); px(k >> 1, k, [240, 248, 255]); } };
}
function makeTextures(p) {
  // In THE 8-BIT SHED the dungeon's stone is clean grey blocks too.
  const stone = p.deep ? deepStoneTex(p.deep) : p.nes ? px => { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const bx = (x + ((y >> 3) % 2) * 8) & 15, by = y & 7; px(x, y, bx === 0 || by === 0 ? [0, 0, 0] : by === 1 ? [188, 188, 236] : [120, 124, 136]); } } : stoneTex;
  // THE 8-BIT SHED's walls are bricks: rows of red brick, black mortar, a highlight along each top.
  const bricks = px => { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const by = y & 7, bx = (x + ((y >> 3) % 2) * 8) & 15; px(x, y, by === 7 || bx === 15 ? [0, 0, 0] : by === 0 ? [236, 106, 100] : p.a); } };
  const boards = p.nes ? bricks : p.style ? holidayWall(p) : px => { for (let x = 0; x < T; x++) for (let y = 0; y < T; y++) px(x, y, (x >> 3) % 2 ? p.a : p.b); for (let x = 7; x < T; x += 8) fill(px, x, 0, 1, T, p.gap); fill(px, 3, 6, 1, 1, [30, 30, 30]); fill(px, 19, 24, 1, 1, [30, 30, 30]); fill(px, 12, 15, 2, 2, p.gap); };
  // A made-up comic cover: a color, a title band, a hero blob.
  const cover = (px, x, y, c, i) => { fill(px, x, y, 7, 10, c); fill(px, x, y, 7, 2, [240, 230, 200]); fill(px, x + 1, y, 5, 1, [200, 30, 30]); fill(px, x + 2, y + 3 + (i % 2), 3, 4, [250 - i * 20, 220, 120 + i * 20]); fill(px, x + 3, y + 3, 1, 1, [20, 20, 20]); };
  const COV = [[200, 40, 40], [40, 90, 190], [230, 170, 30], [60, 150, 70], [130, 50, 160], [20, 20, 20]];
  const out = {
    // Board walls, a strip of duct tape and a taped-up "NO REFUNDS" style sign (blank).
    1: tex(px => { boards(px); fill(px, 0, 4, T, 3, [150, 150, 158]); fill(px, 0, 4, T, 1, [180, 180, 188]); fill(px, 18, 14, 10, 8, [235, 230, 214]); fill(px, 19, 16, 8, 1, [40, 40, 40]); fill(px, 19, 18, 6, 1, [40, 40, 40]); fill(px, 17, 13, 3, 2, [150, 150, 158]); fill(px, 26, 13, 3, 2, [150, 150, 158]); }),
    // Pegboard of booster packs (made-up foil packs) and a blister card.
    2: tex(px => { fill(px, 0, 0, T, T, [150, 120, 84]); for (let y = 2; y < T; y += 4) for (let x = 2; x < T; x += 4) px(x, y, [70, 52, 34]); const FOIL = [[220, 40, 60], [40, 170, 220], [240, 190, 40], [150, 60, 210], [50, 190, 90], [230, 110, 30]]; for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) { const x = 1 + c * 8, y = 2 + r * 15, f = FOIL[(r * 4 + c) % 6]; fill(px, x + 2, y, 2, 1, [60, 60, 60]); fill(px, x, y + 1, 6, 11, f); fill(px, x, y + 1, 6, 1, [255, 255, 255]); fill(px, x + 1, y + 4, 4, 4, [255, 255, 255].map((v, i) => (v + f[i]) >> 1)); fill(px, x, y + 11, 6, 1, [255, 255, 255]); } }),
    // Shelves of comic long boxes, hand-written labels.
    3: tex(px => { boards(px); for (const sy of [9, 21]) { fill(px, 0, sy, T, 2, [60, 36, 18]); for (let x = 1; x < T - 6; x += 10) { fill(px, x, sy - 7, 8, 7, [214, 206, 186]); fill(px, x, sy - 7, 8, 1, [170, 160, 140]); fill(px, x + 1, sy - 4, 6, 1, [40, 40, 40]); fill(px, x + 2, sy - 2, 3, 1, [200, 40, 40]); } } fill(px, 0, 29, T, 2, [60, 36, 18]); fill(px, 4, 23, 6, 6, [214, 206, 186]); fill(px, 14, 24, 5, 5, [214, 206, 186]); fill(px, 22, 25, 8, 4, [200, 160, 60]); }),
    // The back-issue rack: rows of made-up covers on a wire rack.
    4: tex(px => { fill(px, 0, 0, T, T, [50, 44, 40]); let i = 0; for (let y = 1; y < T - 10; y += 15) for (let x = 0; x < T; x += 8) cover(px, x, y, COV[i++ % COV.length], i); for (const y of [12, 27]) fill(px, 0, y, T, 1, [160, 160, 170]); }),
    // The boss room: boards burned red, claw marks.
    5: tex(px => { for (let x = 0; x < T; x++) for (let y = 0; y < T; y++) px(x, y, (x >> 3) % 2 ? [110, 30, 34] : [90, 22, 28]); for (let x = 7; x < T; x += 8) fill(px, x, 0, 1, T, [30, 6, 8]); for (let i = 0; i < 12; i++) { px(8 + i, 6 + i, [20, 4, 4]); px(12 + i, 6 + i, [20, 4, 4]); px(16 + i, 6 + i, [20, 4, 4]); } }),
    // The slab wall: graded slabs (clear case, red label, a card inside).
    6: tex(px => { fill(px, 0, 0, T, T, [40, 34, 30]); for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) { const x = 1 + c * 8, y = 1 + r * 16; fill(px, x, y, 7, 14, [200, 210, 220]); fill(px, x, y, 7, 3, [210, 40, 40]); fill(px, x + 1, y + 1, 5, 1, [255, 255, 255]); fill(px, x + 1, y + 4, 5, 9, COV[(r * 4 + c + 2) % COV.length]); fill(px, x + 2, y + 6, 3, 4, [240, 220, 160]); } }),
    // The corkboard: flyers -- FNM, BUY, $5, a lost-cat-style sheet.
    7: tex(px => { fill(px, 0, 0, T, T, [170, 120, 70]); for (let i = 0; i < 40; i++) px((i * 7) % T, (i * 13) % T, [140, 96, 52]); fill(px, 1, 2, 14, 9, [240, 240, 230]); text(px, 2, 4, 'FNM', [30, 30, 160]); fill(px, 17, 1, 13, 9, [250, 230, 90]); text(px, 18, 3, 'BUY', [180, 30, 30]); fill(px, 3, 14, 11, 9, [140, 220, 140]); text(px, 4, 16, '$5', [20, 20, 20]); fill(px, 17, 13, 12, 16, [235, 235, 235]); fill(px, 19, 15, 8, 6, [90, 90, 90]); fill(px, 19, 23, 8, 1, [30, 30, 30]); fill(px, 19, 25, 6, 1, [30, 30, 30]); for (const [x, y] of [[7, 2], [23, 1], [8, 14], [22, 13]]) px(x, y, [220, 30, 30]); }),
    // Binder pages: 9-pocket sheets of made-up cards.
    // 9 arcade cabinets: marquee, glowing screen, buttons.
    9: tex(px => { fill(px, 0, 0, T, T, [18, 14, 26]); [[1, [255, 60, 170], [30, 190, 240]], [17, [255, 200, 40], [80, 240, 120]]].forEach(([x, m, sc]) => { fill(px, x, 0, 14, T, [70, 30, 120]); fill(px, x + 1, 1, 12, 4, m); fill(px, x + 2, 7, 10, 9, sc); for (let y = 8; y < 16; y += 2) fill(px, x + 2, y, 10, 1, sc.map(v => v * 0.7)); fill(px, x + 4, 9, 2, 2, [250, 255, 255]); fill(px, x, 18, 14, 3, [50, 50, 60]); px(x + 3, 19, [230, 40, 50]); px(x + 6, 19, [255, 220, 40]); px(x + 9, 19, [40, 200, 80]); fill(px, x + 5, 24, 4, 3, [200, 170, 60]); fill(px, x + 6, 25, 2, 1, [30, 20, 10]); }); }),
    // 10 a vending machine: rows of cans behind glass.
    10: tex(px => { fill(px, 0, 0, T, T, [30, 26, 24]); fill(px, 2, 0, 28, T, [190, 30, 40]); fill(px, 4, 3, 18, 22, [20, 30, 50]); const CAN = [[240, 60, 60], [60, 200, 240], [250, 210, 40], [80, 220, 100], [240, 240, 240]]; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) fill(px, 5 + c * 4, 4 + r * 5, 3, 4, CAN[(r + c) % CAN.length]); fill(px, 24, 4, 4, 6, [230, 230, 230]); for (let y = 12; y < 22; y += 3) fill(px, 25, y, 2, 2, [40, 40, 40]); fill(px, 6, 27, 14, 3, [12, 12, 14]); }),
    // 11 a stack of CRT TVs, all on different channels.
    11: tex(px => { boards(px); const SC = [[60, 120, 230], [40, 200, 90], [230, 80, 160], [200, 200, 210]]; for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) { const x = 1 + c * 16, y = 1 + r * 16, sc = SC[r * 2 + c]; fill(px, x, y, 14, 14, [64, 58, 52]); fill(px, x + 2, y + 2, 10, 8, sc); for (let k = 0; k < 10; k++) px(x + 2 + (k * 7 + r * 3 + c) % 10, y + 2 + (k * 3 + c) % 8, [240, 240, 250]); px(x + 11, y + 12, [210, 200, 160]); px(x + 9, y + 12, [210, 200, 160]); } }),
    // 12 posters (all made up): a sunset, a robot, a starburst SALE.
    12: tex(px => { boards(px); fill(px, 1, 2, 9, 13, [250, 140, 60]); fill(px, 1, 9, 9, 6, [80, 40, 120]); fill(px, 3, 5, 5, 3, [255, 230, 120]); fill(px, 12, 3, 8, 12, [40, 60, 90]); fill(px, 14, 5, 4, 4, [170, 180, 190]); px(15, 6, [255, 60, 60]); px(16, 6, [255, 60, 60]); fill(px, 14, 10, 4, 4, [140, 150, 160]); fill(px, 22, 2, 9, 12, [255, 230, 40]); for (let k = 0; k < 9; k++) { px(26 + Math.round(Math.cos(k) * 4), 8 + Math.round(Math.sin(k) * 4), [230, 40, 40]); } text(px, 3, 20, 'SALE', [255, 255, 255]); fill(px, 1, 18, 17, 9, [200, 30, 40]); text(px, 3, 20, 'SALE', [255, 240, 200]); [[1, 2], [9, 2], [12, 3], [19, 3], [22, 2], [30, 2]].forEach(([x, y]) => px(x, y, [200, 200, 190])); }),
    // 13 a metal shelf of sealed boxes (made-up foil boxes).
    13: tex(px => { fill(px, 0, 0, T, T, [44, 42, 48]); fill(px, 0, 0, 2, T, [120, 120, 128]); fill(px, 30, 0, 2, T, [120, 120, 128]); const FOIL = [[220, 40, 60], [40, 170, 220], [240, 190, 40], [150, 60, 210], [50, 190, 90], [240, 120, 30]]; [9, 20, 31].forEach((sy, r) => { fill(px, 0, sy, T, 1, [140, 140, 148]); for (let x = 3, k = r; x < 28; x += 7, k++) { const c = FOIL[k % FOIL.length]; fill(px, x, sy - 8, 6, 8, c); fill(px, x, sy - 8, 6, 2, c.map(v => Math.min(255, v + 50))); fill(px, x + 1, sy - 5, 4, 1, [250, 250, 240]); } }); }),
    // 14 a brick wall with a neon OPEN sign and a lightning bolt.
    14: tex(px => { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) px(x, y, (y % 4 === 3 || (x + (y >> 2) % 2 * 4) % 8 === 7) ? [24, 14, 16] : [66, 30, 34]); for (let x = 3; x < 29; x++) { px(x, 4, [255, 60, 180]); px(x, 13, [255, 60, 180]); } for (let y = 4; y < 14; y++) { px(3, y, [255, 60, 180]); px(28, y, [255, 60, 180]); } text(px, 8, 7, 'OPEN', [90, 240, 255]); [[22, 17], [20, 20], [23, 20], [21, 23], [19, 27], [24, 22], [22, 25]].forEach(([x, y]) => fill(px, x, y, 2, 2, [255, 230, 60])); }),
    // 15 a roll-up garage door with spray paint.
    15: tex(px => { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) px(x, y, (y >> 2) % 2 ? [130, 134, 140] : [106, 110, 116]); for (let y = 3; y < T; y += 4) fill(px, 0, y, T, 1, [70, 72, 78]); for (let k = 0; k < 18; k++) { const x = 4 + k, y = 12 + Math.round(Math.sin(k / 2) * 3); fill(px, x, y, 2, 2, [40, 220, 120]); } for (let k = 0; k < 10; k++) fill(px, 8 + k * 2, 21 + (k % 2), 2, 2, [240, 70, 200]); fill(px, 13, 28, 6, 2, [50, 50, 54]); }),
    // 16 brick with string lights and a dartboard.
    16: tex(px => { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) px(x, y, (y % 5 === 4 || (x + ((y / 5) | 0) % 2 * 5) % 10 === 9) ? [60, 40, 34] : [130, 66, 48]); const BUL = [[255, 80, 80], [255, 220, 60], [80, 220, 120], [80, 160, 255]]; for (let x = 0; x < T; x++) { const y = 4 + Math.round(Math.sin(x / 5) * 2); px(x, y, [30, 30, 30]); if (x % 4 === 1) fill(px, x, y + 1, 2, 2, BUL[(x >> 2) % 4]); } for (let r = 7; r > 0; r -= 2) for (let a = 0; a < 40; a++) px(16 + Math.round(Math.cos(a / 6.4) * r), 20 + Math.round(Math.sin(a / 6.4) * r), r % 4 === 1 ? [230, 220, 200] : [30, 30, 30]); px(16, 20, [220, 40, 40]); }),
    // ── The dungeon under the shed ──
    // 17 stone brick, a little moss.
    17: tex(px => { stone(px); }),
    // 18 crypt niches: two arches, a skull and bones in each.
    18: tex(px => { stone(px); for (const x0 of [2, 18]) { fill(px, x0, 6, 12, 18, [14, 12, 16]); fill(px, x0 + 1, 4, 10, 2, [14, 12, 16]); fill(px, x0 + 3, 14, 6, 5, [222, 216, 196]); px(x0 + 4, 16, [20, 16, 16]); px(x0 + 7, 16, [20, 16, 16]); fill(px, x0 + 4, 18, 4, 1, [40, 34, 30]); fill(px, x0 + 1, 21, 10, 2, [205, 198, 178]); } }),
    // 19 a torch in an iron bracket.
    19: tex(px => { stone(px); fill(px, 14, 18, 4, 9, [60, 56, 62]); fill(px, 12, 16, 8, 2, [80, 76, 84]); fill(px, 14, 10, 4, 6, [255, 130, 30]); fill(px, 15, 8, 2, 4, [255, 220, 90]); px(15, 7, [255, 240, 160]); fill(px, 13, 12, 1, 3, [240, 90, 20]); fill(px, 18, 12, 1, 3, [240, 90, 20]); }),
    // 20 a catacomb of rotting long boxes in stone niches.
    20: tex(px => { stone(px); for (const y0 of [2, 17]) { fill(px, 1, y0, 30, 12, [16, 14, 18]); for (const x0 of [2, 16]) { fill(px, x0, y0 + 3, 13, 8, [150, 124, 84]); fill(px, x0, y0 + 3, 13, 1, [176, 150, 106]); fill(px, x0 + 3, y0 + 6, 5, 2, [214, 206, 180]); px(x0 + 10, y0 + 9, [90, 70, 40]); } } }),
    // 21 cobwebs and a hanging chain.
    21: tex(px => { stone(px); for (let k = 0; k < 12; k++) { px(k, k, [200, 200, 210]); px(k, Math.floor(k / 2), [180, 180, 190]); px(Math.floor(k / 2), k, [180, 180, 190]); } for (const r of [4, 8]) for (let a = 0; a <= r; a++) px(a, r - a, [170, 170, 180]); for (let y = 0; y < 26; y += 3) { fill(px, 22, y, 3, 2, [96, 92, 100]); px(23, y + 2, [60, 58, 64]); } }),
    // 22 a collapsed heap of long boxes in the stone, comics spilling out.
    22: tex(px => { stone(px); [[1, 18, 14, 7, 0], [15, 20, 16, 7, 1], [4, 11, 13, 7, 2], [17, 12, 12, 7, 0], [8, 4, 14, 7, 1]].forEach(([x, y, w, h, k]) => { fill(px, x, y, w, h, [196 - k * 14, 182 - k * 14, 150 - k * 12]); fill(px, x, y, w, 1, [222, 212, 186]); fill(px, x + 2, y + 3, 4, 2, [240, 236, 220]); }); [[3, 26], [12, 27], [21, 28], [27, 26]].forEach(([x, y], i) => fill(px, x, y, 5, 4, [[220, 50, 50], [50, 110, 220], [240, 190, 40], [60, 170, 80]][i])); }),
    // 25 the cracked wall: stone with hairline cracks (chat's taps open them up -- drawn live).
    25: tex(px => { stone(px); for (let k = 0; k < 9; k++) { px(15 + k, 14 + (k >> 1), [30, 26, 30]); px(15 - k, 15 - (k >> 2), [30, 26, 30]); } }),
    // 28 the vault: gold bricks, gems set in them.
    28: tex(px => { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const bx = (x + ((y >> 3) % 2) * 8) & 15, by = y & 7; px(x, y, bx === 0 || by === 0 ? [120, 82, 18] : [228 - (x + y) % 5 * 6, 178 - (x * 3 + y) % 7 * 5, 50]); } [[5, 4, [230, 40, 60]], [21, 12, [60, 140, 255]], [10, 20, [60, 220, 120]], [26, 27, [200, 80, 255]]].forEach(([x, y, c]) => fill(px, x, y, 3, 3, c)); }),
    // 23 the arena: dark stone, a glowing red rune circle, an iron chain.
    23: tex(px => { stone(px); for (let a = 0; a < 40; a++) { const r = a / 40 * Math.PI * 2; px(16 + Math.round(Math.cos(r) * 9), 15 + Math.round(Math.sin(r) * 9), [235, 44, 30]); } for (let k = -6; k <= 6; k++) { px(16 + k, 15 + Math.round(k * 0.6), [255, 90, 40]); px(16 + k, 15 - Math.round(k * 0.6), [255, 90, 40]); } for (let y = 0; y < 30; y += 3) { fill(px, 3, y, 3, 2, [96, 92, 100]); fill(px, 27, y + 1, 3, 2, [96, 92, 100]); } }),
    // 29 THE GARAGE's open door: the rolled-up door along the top; below it the street, drawn live (streetPixel).
    29: tex(px => { fill(px, 0, 0, T, T, [255, 0, 255]); for (let y = 0; y < 5; y++) fill(px, 0, y, T, 1, y % 2 ? [92, 96, 104] : [146, 152, 162]); fill(px, 0, 5, T, 1, [36, 36, 40]); }),
    // 24 an open window: a wooden frame and sill; the magenta is drawn as the sky outside.
    24: tex(px => { boards(px); fill(px, 4, 4, 24, 20, [74, 46, 22]); fill(px, 6, 6, 20, 16, [255, 0, 255]); fill(px, 15, 6, 2, 16, [74, 46, 22]); fill(px, 3, 24, 26, 2, [120, 80, 42]); fill(px, 3, 26, 26, 1, [60, 36, 16]); }),
    // THE 8-BIT SHED's posters (store, 2026-12-07: "nes style reminiscing looking posters... nintendo power style"): our own
    // game magazine, MANA POWER -- the masthead, a hero leaping, the issue burst -- and a black-box game poster, TURBO.
    // Ours from top to bottom: no one else's name, logo or characters.
    30: tex(px => { boards(px); fill(px, 3, 1, 26, 30, [0, 0, 0]); fill(px, 4, 2, 24, 28, [48, 50, 236]); fill(px, 4, 2, 24, 13, [236, 88, 180]); text(px, 8, 3, 'MANA', [252, 252, 252]); text(px, 6, 9, 'POWER', [252, 252, 252]); fill(px, 4, 15, 24, 1, [252, 252, 252]);
      fill(px, 4, 24, 24, 6, [8, 124, 0]); fill(px, 4, 24, 24, 1, [116, 196, 0]); fill(px, 12, 17, 4, 4, [228, 196, 144]); fill(px, 11, 16, 6, 2, [152, 34, 32]); fill(px, 12, 21, 4, 3, [8, 76, 196]); px(10, 19, [228, 196, 144]); px(17, 18, [228, 196, 144]); px(13, 18, [0, 0, 0]);
      fill(px, 20, 17, 7, 5, [252, 216, 40]); px(19, 19, [252, 216, 40]); px(27, 19, [252, 216, 40]); text(px, 21, 17, '8', [152, 34, 32]); fill(px, 6, 18, 3, 3, [212, 136, 32]); px(7, 19, [252, 252, 252]); }),
    31: tex(px => { boards(px); fill(px, 4, 1, 24, 30, [10, 10, 10]); for (let y = 2; y < 30; y += 2) fill(px, 5, y, 22, 1, [30, 30, 30]); fill(px, 4, 4, 24, 2, [236, 88, 100]); text(px, 6, 7, 'TURBO', [252, 252, 252]);
      fill(px, 7, 14, 18, 13, [8, 16, 144]); fill(px, 7, 23, 18, 4, [92, 30, 228]); fill(px, 10, 17, 4, 6, [160, 162, 160]); fill(px, 10, 16, 1, 1, [160, 162, 160]); fill(px, 13, 16, 1, 1, [160, 162, 160]); fill(px, 11, 20, 2, 3, [0, 0, 0]);
      fill(px, 17, 18, 5, 3, [116, 196, 0]); fill(px, 21, 16, 2, 3, [116, 196, 0]); px(22, 16, [252, 216, 40]); fill(px, 18, 21, 1, 2, [116, 196, 0]); fill(px, 20, 21, 1, 2, [116, 196, 0]); for (let k = 0; k < 6; k++) px(8 + k * 3, 15, [252, 252, 252]); text(px, 6, 28, 'BOO', [236, 88, 100]); }),
    // INSIDE THE GAMES (store, 2026-12-09: "it should feel like we are inside nes games. Think nick arcade"): walls that
    // are levels you walk into -- our own, nobody's characters. 32 a day level: sky, clouds, hills, a floating row of
    // bricks with a gold MANA block and a coin, ground blocks along the bottom.
    32: tex(px => { fill(px, 0, 0, T, T, [92, 148, 252]); for (const [cx, cy] of [[6, 4], [22, 8]]) { fill(px, cx - 3, cy, 8, 2, [252, 252, 252]); fill(px, cx - 1, cy - 1, 4, 1, [252, 252, 252]); fill(px, cx - 3, cy + 2, 8, 1, [188, 188, 236]); }
      for (let x = 0; x < T; x++) { const hh = Math.round(4 + 3 * Math.sin(x / 32 * Math.PI * 2)); fill(px, x, 26 - hh, 1, hh, [0, 168, 0]); px(x, 26 - hh, [128, 208, 16]); }
      for (let x = 0; x < T; x++) for (let y = 26; y < T; y++) px(x, y, (x & 7) === 0 || y === 26 || y === 29 ? [0, 0, 0] : y === 27 ? [252, 188, 176] : [200, 76, 12]);
      for (let k = 0; k < 4; k++) { const x0 = 6 + k * 5; fill(px, x0, 13, 5, 5, [0, 0, 0]); fill(px, x0 + 1, 14, 3, 3, k === 2 ? [252, 160, 68] : [200, 76, 12]); fill(px, x0 + 1, 14, 3, 1, k === 2 ? [252, 228, 160] : [252, 188, 176]); }
      px(17, 15, [0, 0, 0]); px(19, 15, [0, 0, 0]); px(18, 14, [0, 0, 0]); fill(px, 26, 15, 2, 3, [248, 216, 32]); px(26, 15, [252, 252, 252]); }),
    // 33 a night castle level: dark bricks, stone ledges, coins in a row, lava glowing along the bottom.
    33: tex(px => { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const bx = (x + ((y >> 3) % 2) * 8) & 15, by = y & 7; px(x, y, bx === 0 || by === 0 ? [0, 0, 0] : [24, 24, 72]); }
      for (const [x0, y0, w] of [[2, 18, 12], [18, 11, 12]]) { fill(px, x0, y0, w, 3, [188, 188, 188]); fill(px, x0, y0, w, 1, [252, 252, 252]); fill(px, x0, y0 + 3, w, 1, [0, 0, 0]); }
      for (let k = 0; k < 3; k++) { fill(px, 20 + k * 4, 6, 2, 3, [248, 216, 32]); px(20 + k * 4, 6, [252, 252, 252]); }
      for (let x = 0; x < T; x++) { const top = 27 + ((x >> 2) % 2); for (let y = top; y < T; y++) px(x, y, y === top ? [252, 216, 168] : y < top + 2 ? [252, 116, 96] : [216, 40, 0]); } }),
    8: tex(px => { fill(px, 0, 0, T, T, [30, 30, 36]); fill(px, 1, 1, 30, 30, [70, 70, 80]); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const x = 2 + c * 10, y = 2 + r * 10, k = COV[(r * 3 + c) % COV.length]; fill(px, x, y, 8, 9, [220, 210, 160]); fill(px, x + 1, y + 1, 6, 4, k); fill(px, x + 1, y + 6, 6, 1, [60, 60, 60]); fill(px, x + 1, y + 7, 4, 1, [120, 120, 120]); px(x, y, [255, 255, 255]); } }),
  };
  // HOLIDAY HAVOC: every wall in a holiday shed gets a garland along the top (tinsel and bulbs), whatever is on it.
  if (p.style) for (const k of Object.keys(out)) { const c = out[k]; if (!(c instanceof Uint8ClampedArray)) continue; for (let x = 0; x < T; x++) { const w = 2 + Math.round(Math.sin(x / T * Math.PI * 2) * 1.5); for (let y = 0; y < 5; y++) { if (y < w - 1 || y > w + 1) continue; const i = (y * T + x) * 3, g = (x + y) % 3 ? [34, 120, 52] : [70, 170, 80]; c[i] = g[0]; c[i + 1] = g[1]; c[i + 2] = g[2]; } if (x % 5 === 2) { const b = BULBS[(x / 5 | 0) % 5]; for (const [ax, ay] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const xx = x + ax, yy = w + 2 + ay; if (xx < T) { const i = (yy * T + xx) * 3; c[i] = b[0]; c[i + 1] = b[1]; c[i + 2] = b[2]; } } } } }
  return out;
}
// Props along the hallway, 16 x 16 sprites ('.' is see-through).
const SPRITES = {
  // The dollar bin: a beat-up box of comics with a "$1" sign.
  dollarbin: ['..aaaaaaaaaaa...', '..abbbbbbbbba...', '..abwwwwwwwba...', '..abw$1wwwwba...', '..abwwwwwwwba...', '..aaaaaaaaaaa...', '.ccdcedcfdcecc..', '.aaaaaaaaaaaaa..', '.agggggggggggga.', '.agggggggggggga.', '.agggggggggggga.', '.aaaaaaaaaaaaaa.'],
  // A leaning stack of comics.
  comics: ['....cccccccc....', '....dddddddd....', '...eeeeeeee.....', '....ffffffff....', '...cccccccc.....', '....dddddddd....', '....eeeeeeee....', '...ffffffff.....', '....cccccccc....', '....dddddddd....'],
  // A white card storage box (800 count), lid half off.
  cardbox: ['.aaaaaaaaaaaaa..', '.awwwwwwwwwwwa..', '..aaaaaaaaaaaaa.', '..awwwwwwwwwwwa.', '..awwbbbbbwwwwa.', '..awwwwwwwwwwwa.', '..awwwwwwwwwwwa.', '..aaaaaaaaaaaaa.'],
  // An empty pizza box (game night).
  pizza: ['..aaaaaaaaaaaa..', '..abbbbbbbbbba..', '..abbbrrrbbbba..', '..abbrrrrrbbba..', '..abbbrrrbbbba..', '..aaaaaaaaaaaa..'],
  // A bucket catching the roof leak.
  bucket: ['.......c........', '.......c........', '................', '...aaaaaaaaaa...', '...abccccccba...', '....abbbbbba....', '....abbbbbba....', '.....aaaaaa.....'],
  // A folding table with a playmat and two decks.
  table: ['aaaaaaaaaaaaaaaa', 'abbbbbbbbbbbbbba', 'abbcccbbbbcccbba', 'abbcccbbbbcccbba', 'aaaaaaaaaaaaaaaa', '.d............d.', '.d............d.', '.d............d.', 'dd............dd'],
  // A boxed figure in a window box (made up).
  figure: ['...aaaaaaaa.....', '...abbbbbbba.....', '...abcccccba.....', '...abcdddcba.....', '...abcdedcba.....', '...abcdddcba.....', '...abccfccba.....', '...abcffccba.....', '...abcccccba.....', '...abbbbbbba.....', '...aaaaaaaa.....'],
  eyes: ['................', '....a.....a.....', '...aaa...aaa....'],
  // Random cool stuff (2026-11-12), all made up: an arcade cabinet, a CRT TV on
  // a cart, a gumball machine, a traffic cone, a skeleton, a raccoon, a trash
  // can, a rubber duck, candles, a fire barrel, a glowing crystal, a garden
  // gnome, a push mower, a mini fridge, a lava lamp, a black cat.
  arcade: ['..aaaaaaaaaaaa..', '..ammmmmmmmmma..', '..ammmmmmmmmma..', '..aaaaaaaaaaaa..', '..abbbbbbbbbba..', '..abssssssssba..', '..abswsssswsba..', '..abssssssssba..', '..absssswsssba..', '..abbbbbbbbbba..', '.cccccccccccccc.', '.ccyccrcccgcccc.', '..abbbbbbbbbba..', '..abbbbddbbbba..', '..abbbbbbbbbba..', '..aaaaaaaaaaaa..'],
  // The 8-bit shed's TV (2026-12-07): a wood-grain CRT on a cart, a console and a pad in front; the screen plays games.
  crt: ['................', '..bbbbbbbbbbbb..', '.bkkkkkkkkkkkkb.', '.bkssssssssskhb.', '.bkssssssssskwb.', '.bkssssssssskhb.', '.bkssssssssskwb.', '.bkssssssssskhb.', '.bkssssssssskkb.', '.bkkkkkkkkkkkkb.', '.bbbbbbbbbbbbbb.', '..mmmmmmmmmmmm..', '..m.ggggr.dd.m..', '..m.gggg..dd.m..', '..mmmmmmmmmmmm..', '..m..........m..'],
  tv: ['....a....a......', '.....a..a.......', '......aa........', '.bbbbbbbbbbbbb..', '.bsssssssssssb..', '.bszsszsszszsb..', '.bsssssssssssb..', '.bszszsszsszsb..', '.bsssssssssssb..', '.bbbbbbbbbkbkb..', '...cc......cc...'],
  gumball: ['......ccc.......', '....gggggggg....', '...grgybgrygg...', '..gybrgyrbgyrg..', '..grygbrygbryg..', '..gybrgybrgybg..', '...grybgrybgg...', '....gggggggg....', '....aaaaaaaa....', '....aaakkaaa....', '....aaaaaaaa....', '.....aaaaaa.....', '....aaaaaaaa....'],
  cone: ['.......oo.......', '.......oo.......', '......owwo......', '......owwo......', '.....oooooo.....', '.....oooooo.....', '....owwwwwwo....', '....oooooooo....', '...oooooooooo...', '..aaaaaaaaaaaa..'],
  skeleton: ['......wwww......', '.....wwwwww.....', '.....wkwwkw.....', '.....wwwwww.....', '......wkkw......', '.......ww.......', '....wwwwwwww....', '...w.wkwwkw.w...', '...w.wwwwww.w...', '..w..wkwwkw..w..', '.......ww.......', '......wwww......', '......w..w......', '......w..w......', '.....w....w.....', '....ww....ww....'],
  raccoon: ['..a.......a.....', '..aa.....aa.....', '..agggggggga....', '..akwkggkwka....', '..agggnnggga....', '...aggggggga....', '..aggggggggggat.', '..agggggggggatat', '..aa.aa..aa.aa..'],
  trashcan: ['...aaaaaaaaaaa..', '..abbbbbbbbbbba.', '...aaaaaaaaaaa..', '...acbcbcbcbca..', '...acbcbcbcbca..', '...acbcbcbcbca..', '...acbcbcbcbca..', '...acbcbcbcbca..', '...acbcbcbcbca..', '...acbcbcbcbca..', '...aaaaaaaaaaa..'],
  forklift: ['..r.............', '.kkkkkkkk..m....', '.k......k..m....', '.k......k..m....', '.k..ss..k..m....', '.k..ss..k..mbbbb', '.k.oooo.k..mbcbb', '.k.oooo.k..mbbbb', '.k..oo..k..mbbcb', 'yyyyyyyyyy.mbbbb', 'yyyyyyyyyyymwwww', 'yyyyyyyyyyymffff', 'yyyyyyyyyyym....', 'ayyyyyyyyyy.....', '.kkk....kkk.....', '.kkk....kkk.....'],
  courier: ['......pppp......', '.....pppppyy....', '.....ssssss.....', '.....skssks.....', '.....ssrsss.....', '......ssss......', '...pppppppppp...', '..sbbbbbbbbbbs..', '..sbbbbttbbbbs..', '...bbmmttbbbb...', '...bbbbttbbbb...', '....pppppppp....', '....nnnn.nnnn...', '....nnn...nnn...', '....nnn...nnn...', '...kkkk...kkkk..'],
  courier2: ['......pppp......', '.....pppppyy....', '.....ssssss.....', '.....skssks.....', '.....ssrsss.....', '......ssss......', '...pppppppppp...', '..sbbbbbbbbbbs..', '..sbbbbttbbbbs..', '...bbmmttbbbb...', '...bbbbttbbbb...', '....pppppppp....', '....nnnn.nnnn...', '.....nnn.nnn....', '....nnn...nnn...', '..kkkk.....kkkk.'],
  courierback: ['......pppp......', '.....pppppp.....', '.....pppppp.....', '.....hhhhhh.....', '......ssss......', '......ssss......', '...pppppppppp...', '..spppyyyyppps..', '..spppppppppps..', '..s.pppppppp.s..', '....pppppppp....', '....pppppppp....', '....nnnn.nnnn...', '....nnn...nnn...', '....nnn...nnn...', '...kkkk...kkkk..'],
  courierback2: ['......pppp......', '.....pppppp.....', '.....pppppp.....', '.....hhhhhh.....', '......ssss......', '......ssss......', '...pppppppppp...', '..spppyyyyppps..', '..spppppppppps..', '..s.pppppppp.s..', '....pppppppp....', '....pppppppp....', '....nnnn.nnnn...', '.....nnn.nnn....', '....nnn...nnn...', '..kkkk.....kkkk.'],
  parcel: ['..bbbbbbbbbbbb..', '..bbbbbttbbbbb..', '..bbbbbttbbbbb..', '..bmmmbttbbbbb..', '..bmwmbttbbbbb..', '..bmmmbttbbbbb..', '..bbbbbttbbbbb..', '..aaaaaaaaaaaa..'],
  duck: ['.....yyyy.......', '....yyyyyy......', '....yykyyyoo....', '.....yyyyyoo....', '.yy..yyyy.......', '.yyyyyyyyyy.....', '..yyyyyyyyy.....', '...yyyyyyy......'],
  candles: ['...f.....f......', '..fff...fff..f..', '...w.....w..fff.', '..www...www..w..', '..www...www.www.', '..www...www.www.', '..www...www.www.', '.aaaaaaaaaaaaaa.'],
  barrel: ['.....f...f......', '....fff.fff.....', '...ffyfffyff....', '...fyyyfyyyf....', '..aaaaaaaaaaa...', '..abbbbbbbbba...', '..aaaaaaaaaaa...', '..abbbbbbbbba...', '..abbbbbbbbba...', '..aaaaaaaaaaa...', '..abbbbbbbbba...', '..abbbbbbbbba...', '..aaaaaaaaaaa...'],
  crystal: ['.......c........', '......ccc.......', '......cdc...c...', '.....ccdcc.ccc..', '.....cdddc.cdc..', '..c..ccdcc.ccc..', '.ccc.ccdcc.cdc..', '.cdc.cdddc.ccc..', '.ccc.ccdcc.ccc..', '.aaaaaaaaaaaaa..'],
  gnome: ['.......r........', '......rr........', '......rrr.......', '.....rrrr.......', '.....rrrrr......', '....rrrrrr......', '....ssssss......', '....skssks......', '....wwwwww......', '...wwwwwwww.....', '...bwwwwwwb.....', '...bbbbbbbb.....', '....kk..kk......', '...kkk..kkk.....'],
  mower: ['h...............', '.h..............', '..h.............', '...h............', '....h...........', '.....aaaaaaaa...', '....arrrrrrrra..', '...arrrrrrrrrra.', '...kk.......kk..'],
  fridge: ['...aaaaaaaaaa...', '...awwwwwwwwa...', '...awwrwwwwwa...', '...awwwwwbwwa...', '...awwwwwwwwa...', '...aaaaaaaaaa...', '...awwwwwwwka...', '...awwywwwwka...', '...awwwwwwwka...', '...awwwwgwwka...', '...awwwwwwwka...', '...aaaaaaaaaa...', '....k......k....'],
  lavalamp: ['.......aa.......', '......aaaa......', '......lggl......', '......glgg......', '.....gglggg.....', '.....ggggll.....', '.....glllgg.....', '....gggggllg....', '....ggllgggg....', '....glllllgg....', '.....aaaaaa.....', '....aaaaaaaa....', '...aaaaaaaaaa...', '...aaaaaaaaaa...'],
  // Down in the dungeon, and the critters that keep the place moving.
  bones: ['.....wwww.......', '....wkwwkw......', '....wwwwww.ww...', '.ww..wkkw.wwwww.', 'wwwwwwwwwwww.ww.', '.ww.wwww..wwwww.'],
  coffin: ['...aaaaaaaaaa...', '..abbbbbbbbbba..', '.abbbwwwwwbbbba.', '.abbbwkkkwbbbba.', '.abbbwwwwwbbbba.', '.abbbbbbbbbbbba.', '.abbbbbbbbbbbba.', '..abbbbbbbbbba..', '...aaaaaaaaaa...'],
  brazier: ['......f.........', '.....fyf..f.....', '....fyyyffyf....', '...fyyyyyyyyf...', '...aaaaaaaaaa...', '....abbbbbba....', '.....abbbba.....', '......abba......', '.......aa.......', '.......aa.......', '......aaaa......', '.....aaaaaa.....'],
  trapdoor: ['..aaaaaaaaaaaa..', '..abbbbbbbbbba..', '..abbbbccbbbba..', '..abbbbbbbbbba..', '..aaaaaaaaaaaa..'],
  rat: ['..........aa....', '...bbbbbbbbbbe..', '..bbbbbbbbbbbbn.', 'tt.bbbbbbbbbbb..', '.t..f..f...f....'],
  rat2: ['..........aa....', '...bbbbbbbbbbe..', '..bbbbbbbbbbbbn.', 'tt.bbbbbbbbbbb..', '.t...f..f..f....'],
  bat: ['a..............a', '.aa....bb....aa.', '..aaa.bbbb.aaa..', '....aabrrbaa....', '......bbbb......'],
  bat2: ['.......bb.......', '......bbbb......', '....aabrrbaa....', '..aaa.bbbb.aaa..', '.aa..........aa.', 'a..............a'],
  spider: ['.......w........', '.......w........', '.......w........', '.......w........', '.......w........', '.......w........', '.......w........', '.......w........', '.......w........', '.......w........', '...l...w...l....', '....l.bbb.l.....', '..llbbbbbbbll...', '....bbrbrbb.....', '..ll.bbbbb.ll...', '....l.....l.....'],
  // THE RESIDENTS (store, 2026-12-09: "make each floor feel alive"): who lives on each floor, always about.
  coin: ['......yyyy......', '....yyyyyyyy....', '...yywwyyyyoy...', '...ywyyyyyyyoy..', '...ywyyyyyyyoy..', '...yyyyyyyyyoy..', '....yyyyyyyoo...', '......oooo......'],
  coin2: ['.......yy.......', '......yyyy......', '......ywoy......', '......ywoy......', '......ywoy......', '......yyoy......', '......yyoy......', '.......oo.......'],
  butterfly: ['..pp......pp....', '.pqqp....pqqp...', '.pqqppkkppqqp...', '..ppppkkpppp....', '...pqp.kk.pqp...', '....p..k...p....'],
  butterfly2: ['......pp........', '.....pqqp.......', '.....pqqp.......', '......kk........', '......kk........', '.......k........'],
  pigeon: ['..........gg....', '.........gkgo...', '.........ggg....', '..ggggggggggg...', '.gggaaagggggg...', '..gggaaagggg....', '...ggggggg......', '.....o..o.......'],
  pigeon2: ['................', '................', '................', '..ggggggggg.....', '.gggaaaggggggg..', '..gggaaagggggkgo', '...ggggggg......', '.....o..o.......'],
  // THE 8-BIT SHED's chests are floating MANA blocks (store, 2026-12-09): a gold block with our M; opened, it's spent
  // and a coin pops out the top. Our own block -- no one else's.
  block: ['................', '................', '................', '.oooooooooooooo.', '.oykyyyyyyyykyo.', '.oyyywyyyywyyyo.', '.oyyywwyywwyyyo.', '.oyyywywwywyyyo.', '.oyyywyyyywyyyo.', '.oyyywyyyywyyyo.', '.oyyyyyyyyyyyyo.', '.oykyyyyyyyykyo.', '.oooooooooooooo.', '................', '................'],
  blockopen: ['.......cc.......', '......cwcc......', '.......cc.......', '.oooooooooooooo.', '.oukuuuuuuuukuo.', '.ouuuuuuuuuuuuo.', '.ouuuuuuuuuuuuo.', '.ouuuuuuuuuuuuo.', '.ouuuuuuuuuuuuo.', '.ouuuuuuuuuuuuo.', '.ouuuuuuuuuuuuo.', '.oukuuuuuuuukuo.', '.oooooooooooooo.', '................', '................'],
  // Little go-kart racers zipping round the floor (our own drivers; three colours).
  kart: ['......hhh.......', '.....hhvvh......', '.....hhhhh......', '..bbbbbbbbbbb...', '.bbbwwbbbbbbbbb.', '.bbbbbbbbbbbbbb.', '..kk.......kk...', '..kk.......kk...'],
  // A shed ghost (next week's moments): a sheet with eyes, a wavy hem.
  ghost: ['......wwww......', '....wwwwwwww....', '...wwwwwwwwww...', '...wwkwwwwkww...', '...wwkwwwwkww...', '...wwwwwwwwww...', '..wwwwwkkwwwww..', 'www.wwwkkwwww.ww', 'ww..wwwwwwwww..w', '....wwwwwwwww...', '....wwwwwwwwww..', '...wwwwwwwwwww..', '...wwwwwwwwwwww.', '..wwwwwwwwwwwww.', '..ww.wwww..wwww.', '..w...ww....ww..'],
  snowball: ['......wwww......', '....wwwwwwww....', '...wwwwwwwwbw...', '..wwwwwwwwwbbw..', '..wwwwwwwwwwbw..', '..wwwwwwwwwwbw..', '...wwwwwwwwbw...', '....wwwwwwww....', '......wwww......'],
  cat: ['...k...k........', '...kk.kk........', '...kkkkk........', '...kykyk........', '...kkkkk........', '....kkk.........', '...kkkkkk.......', '..kkkkkkkk...k..', '..kkkkkkkk..k...', '..kkkkkkkkkk....'],
  // Treasure chests: shut, and open once chat hits its goal.
  // Treasure chests (2026-11-12: "the chests need to be better looking, I don't
  // really notice them"): a big wooden chest, gold bands, a glowing lock; open,
  // it spills gold light and coins.
  chest: ['...aaaaaaaaaa...', '..abbybbbbybba..', '.abbbybbbbybbba.', '.abbbybbbbybbba.', '.aaaayaaaayaaaa.', '.gggggggggggggg.', '.abbbybwwbybbba.', '.abbbybkkbybbba.', '.abbbybbbbybbba.', '.abbbybbbbybbba.', '.abbbybbbbybbba.', '.aaaaaaaaaaaaaa.', '.d............d.'],
  chestopen: ['..s....s....s...', '...aaaaaaaaaa...', '..abbybbbbybba..', '.aaaayaaaayaaaa.', '.cccccccccccccc.', '.cyycyycyycyycc.', '.gggggggggggggg.', '.abbbybwwbybbba.', '.abbbybbbbybbba.', '.abbbybbbbybbba.', '.abbbybbbbybbba.', '.aaaaaaaaaaaaaa.', '.d............d.'],
  // HOLIDAY HAVOC (2026-12-10): our own pixel art -- a tree, presents, a melting snowman, candy canes, a runaway
  // gingerbread man, penguins, a toy soldier, the burnt-cookie oven, a rink machine, a skater, big snowflakes.
  xtree: [".......yy.......", "......yyyy......", ".......gg.......", "......gggg......", ".....ggrggg.....", ".....gggggg.....", "....ggggbgggg...", "....gyggggggg...", "...ggggggrgggg..", "...gggbgggggyg..", "..ggrggggggbggg.", "..gggggyggggggg.", ".ggbggggggrggggg", ".......kk.......", ".......kk.......", ".....pppppp....."],
  present: [".....y...y......", "......y.y.......", "..rrrrryrrrrr...", "..rrrrryrrrrr...", "..yyyyyyyyyyy...", "..rrrrryrrrrr...", "..rrrrryrrrrr...", "..rrrrryrrrrr...", "..rrrrryrrrrr...", "..dddddyddddd..."],
  snowman: [".....kkkk.......", ".....kkkk.......", "....kkkkkk......", "....wwwwww......", "...wwkwwkww.....", "...wwwwoooo.....", "....wwwwww......", "...rrrrrrrr.....", "..wwwwkwwwww....", ".wwwwwwwwwwww...", ".wwwwwkwwwwww...", ".wwwwwwwwwwwww..", "bwwwwwwwwwwwwwb.", "bbbbbbbbbbbbbbbb"],
  candycane: ["....rrww........", "...ww..rr.......", "...rr...ww......", "........rr......", "........ww......", "........rr......", "........ww......", "........rr......", "........ww......", "........rr......", "........ww......", "........rr......"],
  gingerman: ["......bbbb......", ".....bwbbwb.....", ".....bbbbbb.....", ".....bwwwwb.....", "...bbbbbbbbbb...", "..bwbbbrbbbbwb..", ".....bbbgbb.....", ".....bbrbbb.....", ".....bb..bb.....", "....bb....bb....", "....bw....wb...."],
  gingerman2: ["......bbbb......", ".....bwbbwb.....", ".....bbbbbb.....", ".....bwwwwb.....", "...bbbbbbbbbb...", "..bwbbbrbbbbwb..", ".....bbbgbb.....", ".....bbrbbb.....", "......bbbb......", "......b..b......", ".....bw..wb....."],
  penguin: ["......kkkk......", ".....kkwkwk.....", ".....kkkook.....", "....kkwwwwkk....", "...kkwwwwwwkk...", "...kkwwwwwwkk...", "....kwwwwwwk....", "....kkwwwwkk....", ".....oo..oo....."],
  penguin2: ["......kkkk......", ".....kkwkwk.....", ".....kkkook.....", "....kkwwwwkk....", "...kkwwwwwwkk...", "...kkwwwwwwkk...", "....kwwwwwwk....", "....kkwwwwkk....", "......oooo......"],
  toysoldier: ["......kkkk......", "......kkkk......", "......kkkk......", ".....yyyyyy.....", "......ssss......", "......sksk......", "......ssss......", ".....rrrrrr.....", "....srryyrrs....", "....srryyrrs....", ".....rrrrrr.....", ".....bbbbbb.....", ".....bb..bb.....", ".....bb..bb.....", ".....kk..kk....."],
  toysoldier2: ["......kkkk......", "......kkkk......", "......kkkk......", ".....yyyyyy.....", "......ssss......", "......sksk......", "......ssss......", ".....rrrrrr.....", "....srryyrrs....", "....srryyrrs....", ".....rrrrrr.....", ".....bbbbbb.....", "......bbbb......", ".....bb...b.....", "....kk....kk...."],
  oven: [".kkkkkkkkkkkkkk.", ".ksyssyssyssssk.", ".kkkkkkkkkkkkkk.", ".kssssssssssssk.", ".ksggggggggggsk.", ".ksgffffffffgsk.", ".ksgfcfcfcffgsk.", ".ksgffffffffgsk.", ".ksggggggggggsk.", ".kssssssssssssk.", ".ksswwwwwwwwssk.", ".kssssssssssssk.", ".kkkkkkkkkkkkkk.", ".kk..........kk."],
  cookietray: ["...s....s.......", "..s....s....s...", ".....s....s.....", ".cc.cc.cc.cc.cc.", ".cc.cc.cc.cc.cc.", "mmmmmmmmmmmmmmmm", ".mmmmmmmmmmmmmm."],
  resurfacer: ["...kkkk.........", "...kwwk.........", "..bbbbbbbbbbbb..", ".bbwwbbbbbbbbbb.", ".bbbbbbbbbbyybb.", ".bbbbbbbbbbbbbb.", ".bbbbbbbbbbbbbb.", "mmmmmmmmmmmmmmmm", "..kk.......kk...", "..kk.......kk..."],
  skater: ["......rrrr......", ".....rrrrrr.....", "......ssss......", "......sksk......", "......ssss......", "....gggggggcc...", "...sgggggggcc...", ".....ggggg......", ".....bbbbb......", "....bb...bb.....", "...bb.....bb....", "..ww.......ww..."],
  flake: [".......w........", ".....w.w.w......", "......www.......", "..w...www...w...", "...w..www..w....", "....wwwwwww.....", ".wwwwwwwwwwwww..", "....wwwwwww.....", "...w..www..w....", "..w...www...w...", "......www.......", ".....w.w.w......", ".......w........"],
  flake2: [".......w........", "......www.......", ".......w........", ".......w........", "......www.......", ".....wwwww......", "....wwwwwww.....", ".....wwwww......", "......www.......", ".......w........", ".......w........", "......www.......", ".......w........"],
};
// ── EACH HOLIDAY SHED'S OWN LIFE (store, 2026-12-20: "I don't understand why some of these sheds have bats and rats if
// it's not that type of a shed ... each shed should have its own shit"): what rolls along its walls, hangs from its
// ceiling, flies about its dungeon and swoops at you. All original pixel art.
Object.assign(SPRITES, {
  ornament: ['.......k........', '.......k........', '.......k........', '.......k........', '.......k........', '......yyy.......', '......yky.......', '....rrrrrrr.....', '...rrwwrrrrr....', '..rrwwrrrrrrr...', '..rrwrrrrrrrr...', '..rrrrrrrrrrr...', '..rrrrrrrrrrr...', '...rrrrrrrrr....', '....rrrrrrr.....', '......rrr.......'],
  bulb: ['.......g........', '.......g........', '.......g........', '.......g........', '.......g........', '.......g........', '......ggg.......', '......sss.......', '......sss.......', '.....bbbbb......', '.....bwbbb......', '....bbwbbbb.....', '....bbbbbbb.....', '.....bbbbb......', '......bbb.......', '.......b........'],
  icicle: ['cccccccccccccccc', '.cwcccwccccwccc.', '.cwcc.wccc.wcc..', '.cwc..wcc..wc...', '..wc..wc...wc...', '..wc..wc....c...', '..c...wc....c...', '..c....c........', '.......c........', '.......c........', '.......c........', '................', '.......d........', '................', '................', '................'],
  stocking: ['.......k........', '.......k........', '.......k........', '....wwwwwww.....', '....wwwwwww.....', '....wwwwwww.....', '.....rrrrr......', '.....rgrrr......', '.....rrrrr......', '.....rrgrr......', '.....rrrrr......', '.....rrrrrrr....', '.....rrrrrrrr...', '.....rrrrrrrrr..', '......rrrrrrrr..', '.......rrrrrr...'],
  whisk: ['.......k........', '......k.k.......', '.......k........', '......bbb.......', '......bbb.......', '......bbb.......', '......bbb.......', '......sss.......', '.....s.s.s......', '....s..s..s.....', '....s..s..s.....', '...s...s...s....', '...s...s...s....', '...s...s...s....', '....s..s..s.....', '.....sssss......'],
  ladle: ['.......k........', '......k.k.......', '.......k........', '.......s........', '.......s........', '.......s........', '.......s........', '.......s........', '.......s........', '.......s........', '.......s........', '.....sssss......', '....swwwwws.....', '....sssssss.....', '.....sssss......', '................'],
  cookie: ['......cccc......', '....cccccccc....', '...ccdccccdcc...', '...cccccccccc...', '...cccdccdccc...', '...cdccccccdc...', '....cccccccc....', '......cccc......'],
  cookie2: ['......cccc......', '....ccccdccc....', '...cccccccccc...', '...cdcccdcccc...', '...cccccccccd...', '...ccccdccccc...', '....ccdccccc....', '......cccc......'],
  mouse: ['.....yy.........', '.....y..........', '....yyy....aa...', '...bbbbbbbbbbe..', '..bbbbbbbbbbbbn.', 'tt.bbbbbbbbbbb..', '.t..o.....o.....'],
  mouse2: ['....y.y.........', '.....y..........', '....yyy....aa...', '...bbbbbbbbbbe..', '..bbbbbbbbbbbbn.', 'tt.bbbbbbbbbbb..', '.t...o.....o....'],
  penguinslide: ['..........kkk...', '.kkkkkkkkkkwkk..', 'kkwwwwwwwwkkkoo.', '.kwwwwwwwwwkk...', 'oo.kkkkkkkkk....'],
  penguinslide2: ['..........kkk...', '.kkkkkkkkkkwkk..', 'kkwwwwwwwwkkkoo.', '.kwwwwwwwwwkk...', '.o.kkkkkkkkk....'],
  spark: ['.......y........', '...y...y...y....', '....y.yyy.y.....', '.....ywwwy......', '..yyywwwwwyyy...', '.....ywwwy......', '....y.yyy.y.....', '...y...y...y....', '.......y........'],
  spark2: ['.....y...y......', '......y.y.......', '...y..www..y....', '....yywwwyy.....', '.....wwwww......', '....yywwwyy.....', '...y..www..y....', '......y.y.......', '.....y...y......'],
  mint: ['.....wwwwww.....', '...wwrrwwrrww...', '..wrrrwwrrrwww..', '..wwrrwwrrwwrw..', '..rwwrrrrwwrrw..', '..rrwwrrwwrrww..', '..wrrwwrrrwwrw..', '...wwrrwwrrww...', '.....wwwwww.....'],
  plane: ['.....rrrrrrrr...', '.......k..k...p.', '.y.bbbbbbbbbbbp.', 'yybbbbwwbbbbbbp.', '.y.bbbbbbbbbbbp.', '.......k..k...p.', '.....rrrrrrrr...', '.........k......'],
  plane2: ['.....rrrrrrrr.p.', '.......k..k...p.', '.y.bbbbbbbbbbb..', 'yybbbbwwbbbbbbb.', '.y.bbbbbbbbbbb..', '.......k..k...p.', '.....rrrrrrrr.p.', '.........k......'],
  elf: ['.........w......', '........rr......', '.......rrr......', '......rrrrr.....', '.....wwwwwww....', '...s.sssssss.s..', '....ssksssks....', '.....sssssss....', '......ssnss.....', '.....ggggggg....', '....sggyyyggs...', '.....ggggggg....', '......gg.gg.....', '......kk.kk.....', '.....kk...kk....'],
  elf2: ['.........w......', '........rr......', '.......rrr......', '......rrrrr.....', '.....wwwwwww....', '...s.sssssss.s..', '....ssksssks....', '.....sssssss....', '......ssnss.....', '.....ggggggg....', '....sggyyyggs...', '.....ggggggg....', '.......ggg......', '.......kkk......', '.......kk.......'],
});
SPRITES.iceshard = ['.......w........', '......wc........', '......cw....w...', '..w...cc...wc...', '..cw..cc...cc...', '..cc.wccw..cc...', '.wccwcccc.wccw..', '.cccccccccccccc.', 'cccccccccccccccc'];
SPRITES.mint2 = SPRITES.mint.map(r => r.replace(/[rw]/g, c => (c === 'r' ? 'w' : 'r')));
for (const k of ['ornamentg', 'ornamentb', 'ornamenty']) SPRITES[k] = SPRITES.ornament;
for (const k of ['bulb2', 'bulbb', 'bulbb2', 'bulby', 'bulby2']) SPRITES[k] = SPRITES.bulb;
for (const k of ['burnt', 'coalbit']) { SPRITES[k] = SPRITES.cookie; SPRITES[k + '2'] = SPRITES.cookie2; }
SPRITES.burntman = SPRITES.gingerman; SPRITES.burntman2 = SPRITES.gingerman2; SPRITES.stockingg = SPRITES.stocking; SPRITES.ember = SPRITES.spark; SPRITES.ember2 = SPRITES.spark2;
const SPRITE_COLORS = {
  coin: { y: [255, 210, 40], w: [255, 250, 200], o: [200, 130, 20] }, coin2: { y: [255, 210, 40], w: [255, 250, 200], o: [200, 130, 20] },
  butterfly: { p: [40, 20, 10], q: [255, 150, 30], k: [30, 24, 20] }, butterfly2: { p: [40, 20, 10], q: [255, 150, 30], k: [30, 24, 20] },
  moth: { p: [120, 108, 90], q: [214, 204, 180], k: [60, 52, 44] }, moth2: { p: [120, 108, 90], q: [214, 204, 180], k: [60, 52, 44] },
  pigeon: { g: [138, 142, 156], a: [96, 100, 116], k: [20, 20, 24], o: [230, 110, 60] }, pigeon2: { g: [138, 142, 156], a: [96, 100, 116], k: [20, 20, 24], o: [230, 110, 60] },
  block: { o: [136, 20, 0], y: [252, 160, 68], k: [80, 30, 0], w: [252, 252, 252] }, blockopen: { o: [80, 30, 0], u: [160, 90, 40], k: [60, 20, 0], c: [248, 216, 32], w: [252, 252, 252] },
  kart: { h: [252, 252, 252], v: [60, 188, 252], b: [216, 40, 0], w: [252, 252, 252], k: [20, 20, 20] }, kartb: { h: [252, 252, 252], v: [252, 160, 68], b: [0, 88, 248], w: [252, 252, 252], k: [20, 20, 20] }, kartg: { h: [252, 252, 252], v: [252, 116, 180], b: [0, 168, 0], w: [252, 252, 252], k: [20, 20, 20] },
  ghost: { w: [236, 240, 255], k: [30, 30, 50] }, snowball: { w: [244, 248, 255], b: [180, 196, 220] },
  dollarbin: { a: [40, 26, 14], b: [200, 40, 40], w: [250, 240, 200], $: [20, 120, 30], 1: [20, 120, 30], c: [200, 40, 40], d: [40, 90, 190], e: [230, 170, 30], f: [60, 150, 70], g: [160, 120, 70] },
  comics: { c: [200, 40, 40], d: [40, 90, 190], e: [230, 170, 30], f: [130, 50, 160] },
  cardbox: { a: [120, 120, 130], w: [240, 240, 236], b: [40, 40, 40] },
  pizza: { a: [110, 80, 40], b: [200, 160, 100], r: [190, 50, 30] },
  bucket: { a: [40, 40, 50], b: [120, 120, 140], c: [90, 150, 220] },
  table: { a: [40, 40, 40], b: [40, 90, 70], c: [200, 190, 160], d: [130, 130, 140] },
  figure: { a: [30, 30, 30], b: [230, 90, 30], c: [200, 230, 250], d: [240, 200, 160], e: [20, 20, 20], f: [60, 70, 200] },
  eyes: { a: [255, 230, 80] },
  arcade: { a: [20, 16, 26], m: [255, 60, 170], b: [70, 30, 120], s: [30, 190, 240], w: [220, 255, 255], c: [50, 50, 60], y: [255, 220, 40], r: [230, 40, 50], g: [40, 200, 80], d: [200, 170, 60] },
  crt: { b: [120, 60, 0], k: [40, 40, 44], s: [0, 0, 0], h: [212, 136, 32], w: [160, 162, 160], m: [84, 84, 84], g: [160, 162, 160], r: [236, 88, 100], d: [60, 60, 64] },
  tv: { a: [140, 140, 150], b: [70, 56, 44], s: [70, 120, 220], z: [220, 230, 255], k: [200, 190, 150], c: [40, 40, 40] },
  gumball: { c: [200, 30, 40], g: [200, 230, 240], r: [230, 40, 50], y: [250, 210, 40], b: [50, 120, 230], a: [200, 30, 40], k: [220, 220, 220] },
  cone: { o: [240, 110, 20], w: [240, 240, 240], a: [40, 40, 40] },
  skeleton: { w: [230, 226, 210], k: [40, 30, 30] },
  raccoon: { a: [60, 56, 56], g: [130, 126, 120], k: [20, 20, 20], w: [250, 250, 250], n: [10, 10, 10], t: [40, 36, 36] },
  trashcan: { a: [70, 76, 80], b: [110, 116, 120], c: [90, 96, 100] },
  duck: { y: [250, 220, 30], k: [20, 20, 20], o: [240, 120, 20] },
  courier: { h: [70, 46, 30], p: [110, 50, 190], y: [255, 214, 60], s: [232, 182, 140], k: [24, 20, 28], r: [180, 70, 70], b: [196, 148, 88], t: [230, 210, 160], m: [255, 63, 210], n: [40, 36, 70] },
  parcel: { b: [196, 148, 88], t: [230, 210, 160], m: [110, 50, 190], w: [255, 214, 60], a: [120, 86, 50] },
  forklift: { k: [30, 30, 34], s: [230, 180, 140], o: [255, 140, 20], y: [250, 196, 30], a: [40, 40, 40], m: [120, 120, 128], b: [200, 150, 90], c: [230, 60, 60], r: [255, 150, 20], w: [150, 100, 60], f: [90, 90, 96] },
  candles: { f: [255, 200, 60], w: [230, 220, 200], a: [60, 50, 40] },
  barrel: { f: [255, 120, 20], y: [255, 230, 80], a: [60, 40, 30], b: [120, 60, 40] },
  crystal: { c: [150, 80, 255], d: [230, 200, 255], a: [50, 40, 60] },
  gnome: { r: [210, 30, 40], s: [240, 190, 150], k: [40, 30, 20], w: [240, 240, 240], b: [40, 90, 200] },
  mower: { h: [140, 140, 150], a: [40, 40, 40], r: [200, 40, 30], k: [20, 20, 20] },
  fridge: { a: [90, 90, 96], w: [220, 224, 230], k: [60, 60, 64], r: [230, 50, 50], b: [50, 120, 230], y: [250, 210, 40], g: [40, 190, 80] },
  lavalamp: { a: [160, 160, 170], g: [120, 30, 140], l: [255, 120, 40] },
  cat: { k: [24, 22, 28], y: [180, 255, 80] },
  bones: { w: [225, 220, 200], k: [30, 25, 25] },
  coffin: { a: [60, 45, 30], b: [150, 120, 80], w: [210, 200, 170], k: [40, 30, 20] },
  brazier: { f: [255, 120, 20], y: [255, 230, 90], a: [50, 45, 50], b: [90, 80, 90] },
  trapdoor: { a: [40, 30, 20], b: [100, 70, 40], c: [190, 190, 200] },
  rat: { a: [200, 140, 150], b: [110, 100, 95], e: [20, 20, 20], n: [230, 140, 150], t: [190, 140, 140], f: [190, 140, 140] },
  rat2: { a: [200, 140, 150], b: [110, 100, 95], e: [20, 20, 20], n: [230, 140, 150], t: [190, 140, 140], f: [190, 140, 140] },
  bat: { a: [70, 50, 80], b: [44, 32, 54], r: [255, 70, 70] },
  bat2: { a: [70, 50, 80], b: [44, 32, 54], r: [255, 70, 70] },
  spider: { w: [190, 190, 200], l: [30, 25, 30], b: [44, 32, 44], r: [255, 50, 50] },
  chest: { a: [44, 24, 10], b: [156, 88, 36], y: [255, 205, 60], g: [240, 178, 40], w: [255, 244, 180], k: [30, 18, 8], d: [44, 24, 10] },
  chestopen: { a: [44, 24, 10], b: [156, 88, 36], y: [255, 205, 60], g: [240, 178, 40], w: [255, 244, 180], c: [255, 248, 200], s: [255, 255, 220], d: [44, 24, 10] },
  xtree: { y: [255, 214, 60], g: [30, 120, 50], r: [230, 40, 50], b: [60, 140, 255], k: [90, 56, 30], p: [180, 30, 40] },
  present: { r: [210, 40, 50], y: [255, 220, 80], d: [150, 24, 34] },
  present2: { r: [40, 150, 70], y: [245, 245, 245], d: [24, 100, 46] },
  snowman: { k: [20, 20, 26], w: [240, 246, 255], o: [255, 130, 30], r: [210, 40, 50], b: [190, 215, 240] },
  candycane: { r: [220, 30, 40], w: [250, 250, 250] },
  gingerman: { b: [176, 104, 48], w: [250, 250, 250], r: [220, 40, 50], g: [60, 170, 80] },
  penguin: { k: [20, 22, 30], w: [240, 240, 245], o: [255, 150, 30] },
  toysoldier: { k: [20, 20, 30], y: [255, 210, 60], s: [240, 196, 160], r: [200, 30, 40], b: [40, 60, 160] },
  oven: { k: [40, 40, 44], s: [200, 200, 206], y: [220, 60, 60], g: [30, 20, 16], f: [255, 120, 30], c: [60, 30, 10], w: [120, 120, 128] },
  cookietray: { s: [150, 150, 150], c: [50, 26, 12], m: [170, 170, 180] },
  resurfacer: { k: [24, 24, 28], w: [180, 220, 255], b: [40, 120, 200], y: [255, 210, 60], m: [160, 170, 180] },
  skater: { r: [210, 30, 40], s: [240, 196, 160], k: [20, 20, 20], g: [40, 150, 70], c: [255, 220, 60], b: [40, 40, 80], w: [220, 230, 240] },
  flake: { w: [235, 245, 255] },
};
for (const k of ['gingerman', 'penguin', 'toysoldier', 'flake']) SPRITE_COLORS[k + '2'] = SPRITE_COLORS[k];
const ORN = (r, w) => ({ k: [70, 70, 80], y: [240, 200, 60], r, w });
const BULB = (b, w) => ({ g: [30, 90, 40], s: [40, 120, 50], b, w });
Object.assign(SPRITE_COLORS, {
  ornament: ORN([210, 30, 50], [255, 220, 220]), ornamentg: ORN([30, 150, 80], [210, 255, 220]), ornamentb: ORN([40, 90, 220], [210, 225, 255]), ornamenty: ORN([235, 180, 40], [255, 245, 200]),
  bulb: BULB([255, 60, 60], [255, 220, 200]), bulb2: BULB([90, 30, 30], [120, 90, 90]), bulbb: BULB([70, 140, 255], [220, 235, 255]), bulbb2: BULB([30, 50, 100], [90, 100, 130]), bulby: BULB([255, 210, 50], [255, 250, 210]), bulby2: BULB([100, 85, 30], [130, 120, 90]),
  icicle: { c: [190, 228, 252], w: [250, 254, 255], d: [210, 240, 255] }, iceshard: { c: [170, 216, 248], w: [250, 254, 255] },
  stocking: { k: [70, 70, 80], w: [250, 250, 250], r: [200, 30, 40], g: [40, 150, 70] }, stockingg: { k: [70, 70, 80], w: [250, 250, 250], r: [40, 140, 70], g: [220, 40, 50] },
  whisk: { k: [70, 70, 80], b: [40, 30, 26], s: [196, 200, 210] }, ladle: { k: [70, 70, 80], s: [180, 184, 196], w: [120, 124, 136] },
  cookie: { c: [222, 170, 96], d: [92, 54, 30] }, cookie2: { c: [222, 170, 96], d: [92, 54, 30] },
  burnt: { c: [62, 38, 26], d: [255, 110, 40] }, burnt2: { c: [62, 38, 26], d: [255, 110, 40] },
  coalbit: { c: [34, 32, 36], d: [255, 90, 30] }, coalbit2: { c: [34, 32, 36], d: [255, 90, 30] },
  mouse: { b: [160, 168, 182], a: [230, 150, 160], e: [20, 20, 20], n: [220, 40, 50], t: [90, 90, 100], o: [40, 40, 48], y: [240, 200, 60] },
  penguinslide: { k: [20, 22, 30], w: [240, 240, 245], o: [255, 150, 30] },
  spark: { y: [255, 230, 80], w: [255, 255, 230] }, ember: { y: [255, 120, 30], w: [255, 220, 120] },
  mint: { r: [220, 30, 50], w: [250, 250, 250] },
  burntman: { b: [70, 40, 26], w: [150, 140, 130], r: [255, 110, 40], g: [255, 170, 60] },
  plane: { r: [210, 40, 40], b: [40, 100, 210], y: [250, 200, 40], w: [200, 230, 255], k: [40, 40, 48], p: [170, 170, 180] },
  elf: { r: [200, 30, 40], w: [250, 250, 250], s: [240, 196, 160], k: [30, 24, 20], n: [220, 110, 110], g: [40, 150, 70], y: [240, 200, 60] },
});
for (const k of ['burntman', 'mouse', 'penguinslide', 'spark', 'ember', 'mint', 'plane', 'elf']) SPRITE_COLORS[k + '2'] = SPRITE_COLORS[k];
SPRITES.present2 = SPRITES.present;
// The courier's other frames wear the same uniform; a moth is a butterfly in drab.
SPRITES.moth = SPRITES.butterfly; SPRITES.moth2 = SPRITES.butterfly2; SPRITES.kartb = SPRITES.kartg = SPRITES.kart;
for (const k of ['courier2', 'courierback', 'courierback2']) SPRITE_COLORS[k] = SPRITE_COLORS.courier;
// Props that move (2026-11-12): TV static, cycling arcade screens, flowing
// lava lamps, dancing flames, pulsing crystals. Pure functions of time.
const hashN = (a, b, c) => (((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) >>> 0) % 1000 / 1000;
// What's on the 8-bit shed's TV (gx, gy 0..1 across the screen): three made-up games in turn on the studio clock -- a
// runner jumping blocks, a ship shooting a row of invaders, a paddle game -- with scanlines. All ours.
export function crtGame(gx, gy, tm) {
  if (gx < 0 || gx > 1 || gy < 0 || gy > 1) return [0, 0, 0];
  const game = Math.floor(tm / 20) % 3, t = tm % 20, X = Math.floor(gx * 32), Y = Math.floor(gy * 24); let c;
  if (game === 0) { const scroll = Math.floor(t * 8), gnd = 19, jump = Math.max(0, Math.sin(((t * 1.4) % 1) * Math.PI)) * 7, hx = 8, hy = gnd - 4 - Math.round(jump);
    c = [92, 148, 252]; if ((X * 7 + 3) % 29 < 6 && Y > 3 && Y < 6) c = [252, 252, 252];
    if (Y >= gnd) c = Y === gnd ? [116, 196, 0] : ((X + scroll) % 4 === 0 || Y % 3 === 0 ? [120, 60, 0] : [200, 76, 12]);
    const bx = 31 - ((scroll + 4) % 40); if (Y >= gnd - 3 && Y < gnd && X >= bx && X < bx + 3) c = [212, 136, 32];
    if (((X + scroll) % 13 === 5) && Y === 9) c = [252, 216, 40];
    if (X >= hx && X < hx + 3 && Y >= hy && Y < hy + 4) c = Y === hy ? [152, 34, 32] : Y === hy + 1 ? [252, 188, 176] : [8, 76, 196]; }
  else if (game === 1) { c = ((X * 13 + Y * 7 + Math.floor(t * 6) * 32) % 41 === 0) ? [160, 162, 160] : [0, 0, 0];
    const sx = 14 + Math.round(Math.sin(t * 1.7) * 10), off = Math.round(Math.sin(t * 0.9) * 4);
    for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) { const ax = 3 + k * 5 + off, ay = 3 + r * 4; if (X >= ax && X < ax + 3 && Y >= ay && Y < ay + 2) c = r ? [76, 208, 32] : [228, 84, 236]; }
    const by = 20 - Math.floor((t * 24) % 18); if (X === sx + 1 && Y === by) c = [252, 216, 40];
    if (Y >= 20 && Y < 23 && X >= sx + 1 - (Y - 20) && X <= sx + 1 + (Y - 20)) c = [252, 252, 252]; }
  else { c = X === 16 && Y % 3 !== 0 ? [84, 84, 84] : [0, 0, 0]; const bxp = (t * 13) % 56, bx = Math.round(bxp < 28 ? bxp : 56 - bxp) + 2, byp = (t * 9) % 40, by = Math.round(byp < 20 ? byp : 40 - byp) + 2;
    const p1 = Math.max(1, Math.min(18, by - 2)), p2 = Math.max(1, Math.min(18, Math.round(12 + Math.sin(t * 1.3) * 8)));
    if ((X === 1 && Y >= p1 && Y < p1 + 5) || (X === 30 && Y >= p2 && Y < p2 + 5)) c = [252, 252, 252]; if (X === bx && Y === by) c = [252, 216, 40];
    if (Y === 1 && (X === 12 || X === 20)) c = [252, 252, 252]; }
  const scan = Math.floor(gy * 48) % 2 ? 0.72 : 1, edge = 1 - 0.35 * Math.max(Math.abs(gx - 0.5), Math.abs(gy - 0.5)) ** 2 * 4;
  return c.map(v => v * scan * edge);
}
const ANIM = {
  chest: (ch, col, u, v, tm) => ('ygw'.includes(ch) ? col.map(c => c * (0.85 + 0.5 * Math.max(0, 1 - Math.abs(u + v * 0.4 - ((tm * 0.45) % 1) * 2.2 + 0.3) * 6))) : col),
  chestopen: (ch, col, u, v, tm) => ('cs'.includes(ch) ? col.map(c => c * (0.8 + 0.2 * Math.sin(tm * 6 + u * 9))) : col),
  crt: (ch, col, u, v, tm) => ch === 's' ? crtGame((u * 16 - 3) / 9, (v * 16 - 3) / 6, tm) : col,
  tv: (ch, col, u, v, tm) => (ch === 's' || ch === 'z') ? (hashN(Math.floor(u * 16), Math.floor(v * 16), Math.floor(tm * 12)) > 0.55 ? [225, 230, 255] : [50 + 40 * Math.sin(tm), 80, 190]) : col,
  arcade: (ch, col, u, v, tm) => ch === 's' ? [30 + 60 * (1 + Math.sin(tm * 2 + v * 6)), 140 + 50 * Math.sin(tm * 1.3), 220] : ch === 'm' ? (Math.floor(tm * 3 + u * 8) % 2 ? [255, 60, 170] : [255, 220, 60]) : col,
  lavalamp: (ch, col, u, v, tm) => (ch === 'g' || ch === 'l') ? (Math.sin(v * 14 - tm * 1.6 + Math.sin(u * 6 + tm) * 1.5) > 0.35 ? [255, 120, 40] : [120, 30, 140]) : col,
  candles: (ch, col, u, v, tm) => ch === 'f' ? col.map(c => c * (0.75 + 0.25 * Math.sin(tm * 17 + u * 13 + v * 7))) : col,
  brazier: (ch, col, u, v, tm) => (ch === 'f' || ch === 'y') ? col.map(c => c * (0.7 + 0.3 * Math.sin(tm * 15 + u * 11 + v * 9))) : col,
  barrel: (ch, col, u, v, tm) => (ch === 'f' || ch === 'y') ? col.map(c => c * (0.7 + 0.3 * Math.sin(tm * 15 + u * 11 + v * 9))) : col,
  crystal: (ch, col, u, v, tm) => col.map(c => c * (0.8 + 0.2 * Math.sin(tm * 2 + v * 3))),
  // the tree's lights chase round it; the oven's coils pulse
  xtree: (ch, col, u, v, tm) => 'rby'.includes(ch) && v > 0.15 ? (Math.floor(tm * 3 + u * 7 + v * 5) % 3 === 0 ? col.map(c => c * 0.35) : col.map(c => Math.min(255, c * 1.2))) : col,
  oven: (ch, col, u, v, tm) => ch === 'f' ? col.map(c => c * (0.7 + 0.3 * Math.sin(tm * 9 + u * 7))) : col,
};
// What glows in the dark (screens, flames, crystals, eyes) and how big each prop stands.
const SPRITE_GLOW = { chest: 'ygw', block: 'yw', blockopen: 'c', chestopen: 'ygwcs', arcade: 'msw', tv: 'sz', barrel: 'fy', crystal: 'cd', lavalamp: 'gl', candles: 'f', raccoon: 'w', cat: 'y', brazier: 'fy', bat: 'r', bat2: 'r', spider: 'r', forklift: 'r', crt: 's' };
const SPRITE_SIZE = { block: 0.85, blockopen: 0.85, kart: 0.42, kartb: 0.42, kartg: 0.42, crt: 0.78, courier: 0.62, courier2: 0.62, courierback: 0.62, courierback2: 0.62, parcel: 0.3, forklift: 0.95, ghost: 0.55, snowball: 0.22, chest: 0.85, chestopen: 0.85, arcade: 0.95, fridge: 0.7, skeleton: 0.85, tv: 0.6, gumball: 0.6, lavalamp: 0.5, duck: 0.3, candles: 0.4, cone: 0.45, mower: 0.55, gnome: 0.5, crystal: 0.6, barrel: 0.6, trashcan: 0.6, raccoon: 0.45, cat: 0.4, bones: 0.3, coffin: 0.5, brazier: 0.55, trapdoor: 0.45, rat: 0.16, rat2: 0.16, bat: 0.2, bat2: 0.2, spider: 0.5 };
Object.assign(SPRITE_GLOW, { xtree: 'yrb', oven: 'f', resurfacer: 'y', ornament: 'yw', ornamentg: 'yw', ornamentb: 'yw', ornamenty: 'yw', bulb: 'bw', bulbb: 'bw', bulby: 'bw', icicle: 'w', burnt: 'd', burnt2: 'd', coalbit: 'd', coalbit2: 'd', spark: 'yw', spark2: 'yw', ember: 'yw', ember2: 'yw' });
Object.assign(SPRITE_SIZE, { ornament: 0.42, ornamentg: 0.42, ornamentb: 0.42, ornamenty: 0.42, bulb: 0.4, bulb2: 0.4, bulbb: 0.4, bulbb2: 0.4, bulby: 0.4, bulby2: 0.4, icicle: 0.36, stocking: 0.46, stockingg: 0.46, whisk: 0.44, ladle: 0.44,
  cookie: 0.18, cookie2: 0.18, burnt: 0.18, burnt2: 0.18, coalbit: 0.17, coalbit2: 0.17, mouse: 0.17, mouse2: 0.17, penguinslide: 0.24, penguinslide2: 0.24, spark: 0.2, spark2: 0.2, ember: 0.16, ember2: 0.16,
  mint: 0.2, mint2: 0.2, plane: 0.3, plane2: 0.3, elf: 0.48, elf2: 0.48, burntman: 0.38, burntman2: 0.38 });
Object.assign(SPRITE_SIZE, { xtree: 1.0, present: 0.42, present2: 0.42, snowman: 0.72, candycane: 0.62, gingerman: 0.38, gingerman2: 0.38, penguin: 0.42, penguin2: 0.42, toysoldier: 0.58, toysoldier2: 0.58, oven: 0.72, cookietray: 0.3, resurfacer: 0.95, skater: 0.64, flake: 0.26, flake2: 0.26 });
// The 3D-only props drawn flat when the 3D photos aren't there (no WebGL).
const FLAT = { pedestal: 'crystal', merchant: 'figure', lockbox: 'cardbox', lockboxopen: 'comics', longbox: 'cardbox', longboxopen: 'comics', longboxstack: 'cardbox', shortbox: 'cardbox', crate: 'dollarbin', giftchest: 'present', giftchestopen: 'chestopen', coalpile: 'coalbit', minecart: 'cardbox', icespike: 'iceshard', frozenbox: 'cardbox', gumdrop: 'present2', peppermint: 'candycane', toypile: 'toysoldier', lightsball: 'xtree', coalbrazier: 'brazier', naughtylist: 'figure', sled: 'present' };
// Each 3D prop's photo, as a share of the wall's height.
const MODEL_SIZE = { pedestal: 0.9, merchant: 1.15, lockbox: 0.85, lockboxopen: 0.9, chest: 0.95, chestopen: 0.95, rat: 0.55, bat: 0.6, spider: 0.75, longbox: 0.8, longboxopen: 0.85, longboxstack: 1.0, shortbox: 0.75, crate: 0.8, coffin: 0.85, bones: 0.6, brazier: 0.9, giftchest: 0.95, giftchestopen: 0.95, coalpile: 0.7, minecart: 0.95, icespike: 1.05, frozenbox: 0.95, gumdrop: 0.6, peppermint: 1.1, toypile: 0.85, lightsball: 0.75, coalbrazier: 0.9, naughtylist: 1.0, sled: 0.85 };
// The cracked wall's cracks: each pixel and the stage (1-3) it opens at. Fixed, no chance.
const CRACK = (() => { const m = new Uint8Array(32 * 32); [[0.3, 13], [1.2, 12], [2.1, 14], [2.9, 11], [3.8, 13], [4.6, 12], [5.5, 14]].forEach(([a, len], b) => { let x = 16, y = 15; for (let k = 0; k < len; k++) { x += Math.cos(a + Math.sin(k * 0.9 + b) * 0.5); y += Math.sin(a + Math.sin(k * 0.9 + b) * 0.5); const i = (Math.round(y) & 31) * 32 + (Math.round(x) & 31); const st = 1 + Math.floor(k / len * 3); if (!m[i] || st < m[i]) m[i] = st; if (k % 4 === 2) { const j = i + 1; if (!m[j]) m[j] = Math.min(3, st + 1); } } }); return m; })();
// WALL DECALS (2026-11-13 polish: "long walls shouldn't repeat"): drawn once,
// 32 x 32 with see-through; each plain wall picks one (or none) by where it is.
const DECALS = (() => {
  const mk = draw => { const d = new Uint8ClampedArray(32 * 32 * 4); draw((x, y, c, a = 255) => { if (x < 0 || y < 0 || x > 31 || y > 31) return; const i = (y * 32 + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = a; }); return d; };
  const h = (x, y) => (((x * 73856093) ^ (y * 19349663)) >>> 0) % 100 / 100;
  const stain = mk(px => { for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const d = Math.hypot((x - 15) / 1.2, y - 21) / (8 + 3 * Math.sin(x * 0.7) + 2 * h(x, y)); if (d < 1) px(x, y, [26, 20, 12], 110 * (1 - d)); } for (let x = 13; x < 18; x++) for (let y = 4; y < 14; y++) if (h(x, y) < 0.35) px(x, y, [30, 24, 16], 70); });
  const crack = mk(px => { let x = 8, y = 3; for (let k = 0; k < 26; k++) { px(Math.round(x), Math.round(y), [22, 18, 18], 230); if (k % 5 === 2) px(Math.round(x) + 1, Math.round(y), [22, 18, 18], 160); x += 0.5 + Math.sin(k * 1.3) * 0.7; y += 1; } x = 18; y = 14; for (let k = 0; k < 10; k++) { px(Math.round(x), Math.round(y), [22, 18, 18], 200); x += 1; y += Math.sin(k) * 0.8; } });
  const poster = (bg, ink) => mk(px => { for (let y = 5; y < 22; y++) for (let x = 10; x < 23; x++) { if (x > 20 && y < 8 && x - 20 > y - 5) continue; px(x, y, bg); } for (let y = 8; y < 14; y++) for (let x = 12; x < 21; x++) px(x, y, ink); for (const yy of [16, 18, 20]) for (let x = 12; x < 21 - (yy === 20 ? 3 : 0); x++) px(x, yy, ink, 200); px(16, 5, [190, 190, 196]); px(16, 6, [120, 120, 126]); });
  const graffiti = mk(px => { const pts = [[5, 20], [8, 12], [11, 20], [14, 12], [17, 20], [19, 13], [23, 13], [23, 17], [19, 17], [26, 22]]; for (let k = 1; k < pts.length; k++) { const [ax, ay] = pts[k - 1], [bx, by] = pts[k], n = Math.max(Math.abs(bx - ax), Math.abs(by - ay)); for (let j = 0; j <= n; j++) { const x = Math.round(ax + (bx - ax) * j / n), y = Math.round(ay + (by - ay) * j / n); px(x, y, [255, 70, 190]); px(x, y + 1, [140, 30, 100]); } } });
  const moss = mk(px => { for (let y = 18; y < 32; y++) for (let x = 0; x < 32; x++) { const v = h(x, y) + (y - 18) / 14 * 0.6; if (v > 0.75) px(x, y, [50 + h(y, x) * 30, 92 + h(x + 1, y) * 30, 40], 210); } });
  const tally = mk(px => { for (const x0 of [9, 12, 15, 18]) for (let y = 9; y < 20; y++) px(x0 + (y % 3 === 0 ? 1 : 0), y, [170, 166, 172], 220); for (let k = 0; k < 13; k++) px(7 + k, 18 - k, [190, 186, 192], 230); });
  return { stain, crack, posters: [poster([226, 214, 180], [190, 40, 40]), poster([60, 160, 220], [250, 250, 240]), poster([250, 200, 40], [30, 30, 30]), poster([230, 90, 60], [255, 240, 200])], graffiti, moss, tally };
})();
const PLAIN = new Set([1, 2, 3, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17, 18, 20, 21, 22]);
function decalFor(mx, my, side, cell, deep) {
  if (!PLAIN.has(cell)) return null;
  const h = (((mx * 92837111) ^ (my * 689287499) ^ (side * 283923481)) >>> 0) % 23;
  if (deep) return h === 0 ? DECALS.stain : h === 1 || h === 2 ? DECALS.crack : h === 3 || h === 4 ? DECALS.moss : h === 5 ? DECALS.tally : null;
  return h === 0 ? DECALS.stain : h === 1 ? DECALS.crack : h === 2 || h === 3 ? DECALS.posters[(mx + my) % 4] : h === 4 ? DECALS.graffiti : null;
}
// Dungeon walls whose item photos sit in a stone niche.
const NICHE = new Set([17, 18, 20, 23]);
const MODEL_GLOW = new Set(['pedestal', 'merchant', 'chestopen', 'brazier', 'lockbox', 'lockboxopen']);
// Critters move on their own; they never hide for the props passing in front.
const CRITTERS = new Set(['rat', 'rat2', 'bat', 'bat2', 'spider', 'coin', 'coin2', 'butterfly', 'butterfly2', 'moth', 'moth2', 'pigeon', 'pigeon2', 'kart', 'kartb', 'kartg', 'gingerman', 'gingerman2', 'penguin', 'penguin2', 'toysoldier', 'toysoldier2', 'flake', 'flake2',
  'ornament', 'ornamentg', 'ornamentb', 'ornamenty', 'bulb', 'bulb2', 'bulbb', 'bulbb2', 'bulby', 'bulby2', 'icicle', 'stocking', 'stockingg', 'whisk', 'ladle', 'cookie', 'cookie2', 'burnt', 'burnt2',
  'coalbit', 'coalbit2', 'mouse', 'mouse2', 'penguinslide', 'penguinslide2', 'spark', 'spark2', 'ember', 'ember2', 'mint', 'mint2', 'plane', 'plane2', 'snowball', 'burntman', 'burntman2', 'elf', 'elf2']);
// Each shed's own critters (store, 2026-12-20: "each shed should have its own shit"). wall: what runs or rolls along the
// bottom of the walls; hang: what hangs from the ceiling and how (a spider on its thread, ornaments and stockings swaying,
// light bulbs blinking, icicles, snowflakes drifting down); deep: what flies round the dungeon below; swoop: what comes
// straight at you every 23 seconds. The classic sheds keep their rats, spiders and bats.
export const CLASSIC_LIFE = Object.freeze({ wall: ['rat', 'rat2'], hang: ['spider'], how: 'thread', deep: ['bat', 'bat2'], swoop: ['bat', 'bat2'] });
export const SHED_LIFE = Object.freeze({
  'THE GINGERBREAD SHED': { wall: ['cookie', 'cookie2'], hang: ['ornament', 'ornamenty'], how: 'sway', deep: ['mint', 'mint2'], swoop: ['mint', 'mint2'] },
  'THE ICE RINK SHED': { wall: ['penguinslide', 'penguinslide2'], hang: ['icicle'], how: 'fixed', deep: ['flake', 'flake2'], swoop: ['snowball', 'snowball'] },
  'THE TOY WORKSHOP': { wall: ['mouse', 'mouse2'], hang: ['ornamentg', 'ornamentb'], how: 'sway', deep: ['plane', 'plane2'], swoop: ['plane', 'plane2'] },
  'THE TANGLED LIGHTS SHED': { wall: ['spark', 'spark2'], hang: ['bulb', 'bulbb', 'bulby'], how: 'blink', deep: ['moth', 'moth2'], swoop: ['moth', 'moth2'] },
  'THE BURNT COOKIE SHED': { wall: ['burnt', 'burnt2'], hang: ['whisk', 'ladle'], how: 'sway', deep: ['ember', 'ember2'], swoop: ['burnt', 'burnt2'] },
  'THE CHIMNEY SHED': { wall: ['coalbit', 'coalbit2'], hang: ['stocking', 'stockingg'], how: 'sway', deep: ['ember', 'ember2'], swoop: ['coalbit', 'coalbit2'] },
  'THE SNOW GLOBE SHED': { wall: ['snowball', 'snowball'], hang: ['flake'], how: 'fall', deep: ['flake', 'flake2'], swoop: ['snowball', 'snowball'] },
});
export const lifeFor = shed => SHED_LIFE[shed] || CLASSIC_LIFE;
// What hangs over a stretch of hall (x, y where it hangs; i the stretch, n which one), at time t; models: 3D photos on.
export function hangAt(life, x, y, i, n, t, models = false) {
  const kind = life.hang[(i + n) % life.hang.length], size = SPRITE_SIZE[kind] || 0.4;
  if (life.how === 'thread') { const ph = (t * 0.07 + i * 0.29) % 1, drop = ph < 0.15 ? ph / 0.15 : ph < 0.55 ? 1 : ph < 0.75 ? (0.75 - ph) / 0.2 : 0; return { x, y, kind, lift: (models ? 0.86 : 0.92) - drop * (models ? 0.48 : 0.42) + Math.sin(t * 0.8 + i) * 0.02, face: t * 0.3 + i }; }
  if (life.how === 'blink') return { x, y, kind: ((t * 2 + i * 0.7 + n * 1.3) | 0) % 3 === 0 ? kind + '2' : kind, lift: 1 - size + Math.sin(t * 1.1 + i + n) * 0.01, face: 0 };
  if (life.how === 'fall') { const ph = (t * 0.09 + i * 0.31 + n * 0.47) % 1; return { x: x + Math.sin(t * 1.3 + n) * 0.08, y: y + Math.cos(t * 1.1 + i) * 0.08, kind: (t * 3 + n | 0) % 2 ? kind : kind + '2', lift: (1 - size) * (1 - ph), scale: 0.55, face: 0 }; }
  return { x: x + (life.how === 'sway' ? Math.sin(t * 1.4 + i + n * 2) * 0.04 : 0), y, kind, lift: 1 - size, face: 0 };
}
// THE RESIDENTS (store, 2026-12-09: "Do another pass to make eaxh floor feel alive"): every floor has its own, always
// out in the hall on a fixed clock -- coins hanging in the air in the 8-bit shed (bobbing, spinning), pigeons pecking
// round the snowed-in shed and the big shed (now and then they take off), moths round the lights in the storm and on
// the night shift, butterflies in the overgrown and garden sheds.
export const RESIDENTS = { 'THE GINGERBREAD SHED': 'gingerman', 'THE ICE RINK SHED': 'penguin', 'THE TOY WORKSHOP': 'toysoldier', 'THE TANGLED LIGHTS SHED': 'moth', 'THE BURNT COOKIE SHED': 'burntman', 'THE CHIMNEY SHED': 'elf', 'THE SNOW GLOBE SHED': 'flake', 'THE 8-BIT SHED': 'coin', 'THE SNOWED-IN SHED': 'pigeon', 'THE STORM SHED': 'moth', 'THE OVERGROWN SHED': 'butterfly', 'THE NIGHT SHIFT SHED': 'moth', 'THE BIG SHED': 'pigeon', 'GARDEN SHED': 'butterfly', 'HAUNTED POTTING SHED': 'moth' };
// Where they are on a stretch of hall (cx,cy its middle; ux,uy along it; i the stretch), at time t: a list of sprites.
// The holiday ones borrow a way of moving: snowflakes hang and turn like the coins; gingerbread men, penguins and
// toy soldiers mill about like the pigeons, and run off instead of flying.
const RESIDENT_STYLE = { flake: 'coin', gingerman: 'pigeon', penguin: 'pigeon', toysoldier: 'pigeon', burntman: 'pigeon', elf: 'pigeon' }; // (2026-12-20) the burnt cookie shed's charred gingerbread men, the chimney's elves
export function residentsAt(kind0, cx, cy, ux, uy, i, t) {
  const out = [], lx = -uy, ly = ux, spr = RESIDENT_STYLE[kind0] ? kind0 : '', kind = RESIDENT_STYLE[kind0] || kind0;
  if (kind === 'coin') for (let k = -1; k <= 1; k++) { const spin = (t * 2.2 + k * 0.4 + i) % 1; out.push({ x: cx + ux * k * 0.42 + lx * 0.15 * ((i % 3) - 1), y: cy + uy * k * 0.42 + ly * 0.15 * ((i % 3) - 1), kind: spin < 0.5 ? (spr || 'coin') : (spr ? spr + '2' : 'coin2'), lift: (spr ? 0.55 : 0.42) + Math.sin(t * 2.6 + k + i) * 0.05, scale: 0.3, face: 0 }); }
  else if (kind === 'butterfly' || kind === 'moth') for (let k = 0; k < 2; k++) { const a = t * (kind === 'moth' ? 1.9 : 0.8) + k * 3.1 + i, r = kind === 'moth' ? 0.28 : 0.6;
    out.push({ x: cx + Math.cos(a) * r * ux + Math.sin(a * 1.3) * r * lx, y: cy + Math.cos(a) * r * uy + Math.sin(a * 1.3) * r * ly, kind: (t * (kind === 'moth' ? 14 : 7) + k) % 2 < 1 ? kind : kind + '2', lift: (kind === 'moth' ? 0.72 : 0.38) + Math.sin(a * 2.1) * 0.12, scale: 0.32, face: a }); }
  else if (kind === 'pigeon') for (let k = 0; k < 2; k++) { const cyc = (t / 19 + i * 0.31 + k * 0.17) % 1, side = (k ? 1 : -1) * 0.38, along = (k - 0.5) * 0.5;
    if (cyc < 0.78) { const peck = spr ? (t * 3 + k) % 2 < 1 : Math.sin(t * 5 + k * 2) > 0.3, step = Math.floor(t * 0.7 + k) % 3 - 1; out.push({ x: cx + ux * (along + step * 0.06) + lx * side, y: cy + uy * (along + step * 0.06) + ly * side, kind: spr ? (peck ? spr + '2' : spr) : peck ? 'pigeon2' : 'pigeon', scale: 0.6, face: Math.atan2(uy, ux) * (k ? 1 : -1) }); }
    else { const f = (cyc - 0.78) / 0.22; out.push({ x: cx + ux * (along + f * 3) + lx * side * (1 - f), y: cy + uy * (along + f * 3) + ly * side * (1 - f), kind: spr ? ((t * 8 | 0) % 2 ? spr : spr + '2') : 'pigeon', lift: spr ? 0 : f * 0.9, scale: 0.6, face: Math.atan2(uy, ux) }); } }
  return out;
}
// The racers: three karts lapping the walk (above the dungeon), each at its own speed, side by side in the hall.
export const KART_SHEDS = new Set(['THE 8-BIT SHED', 'THE BIG SHED']);
export function kartsAt(layout, t) {
  const split = layout.split ?? DUNGEON_AT, hw = layout.hw || 0;
  return [['kart', 0.0105, 0, -0.22], ['kartb', 0.0118, 0.31, 0], ['kartg', 0.0096, 0.62, 0.22]].map(([kind, sp, off, lane]) => {
    const f = ((t * sp + off) % 1) * (split - 0.02) + 0.01, p = poseAt(layout, f), sd = lane * (1 + hw);
    return { x: p.x - Math.sin(p.ang) * sd, y: p.y + Math.cos(p.ang) * sd, kind, face: p.ang, lift: Math.abs(Math.sin(t * 18 + off * 9)) * 0.012 };
  });
}
// The storm's lightning through the cracks: a double flash every 13 seconds (how bright, 0..1).
export function lightningAt(shed, t) { if (shed !== 'THE STORM SHED') return 0; const u = t % 13; return u < 0.09 ? 1 : u > 0.18 && u < 0.3 ? 0.7 : 0; }
// One prop, drawn big and crisp on a 2D canvas (the overlay's props in front
// of the hosts): kind is any SPRITES key; px is the size of one pixel.
export const SPRITE_KINDS = Object.keys(SPRITES);
export function drawSprite(ctx, kind, px = 10, shade = 1) {
  const rows = SPRITES[kind], cols = SPRITE_COLORS[kind]; if (!rows) return false;
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const top = (16 - rows.length) * px;
  rows.forEach((row, y) => [...row].forEach((ch, x) => { const c = cols[ch]; if (!c || ch === '.') return; ctx.fillStyle = `rgb(${c[0] * shade | 0},${c[1] * shade | 0},${c[2] * shade | 0})`; ctx.fillRect(x * px, top + y * px, px, px); }));
  return true;
}

// Where the props sit: fixed spots along each stretch of the route.
// 'pic' is one of the store's items in a top loader on a little stand.
// Next week's sheds' own things, by name.
const NEW_SHED_PROPS = { 'THE 8-BIT SHED': ['crt', 'gumball', 'duck', 'crt'], 'THE SNOWED-IN SHED': ['gnome', 'barrel', 'fridge', 'cone'], 'THE GARAGE': ['mower', 'cone', 'fridge', 'trashcan'],
  'THE STORM SHED': ['barrel', 'bucket', 'trashcan', 'cone'], 'THE OVERGROWN SHED': ['gnome', 'cat', 'gnome', 'mower'], 'THE NIGHT SHIFT SHED': ['tv', 'pizza', 'lavalamp', 'cat'],
  'THE BIG SHED': ['raccoon', 'arcade', 'crystal', 'gumball'],
};
// HOLIDAY HAVOC's own things, every third of the shed (2026-12-20: "make them more thematic, add some more details"):
// theme (its own, all the way), cool (where the plain sheds put an arcade or a lava lamp), s1/s2 the middle and far thirds.
export const HOLIDAY_PROPS = Object.freeze({
  'THE GINGERBREAD SHED': { theme: ['candycane', 'gumdrop', 'peppermint', 'gingerman'], cool: ['gumdrop', 'present', 'peppermint', 'xtree'], s1: ['peppermint', 'gingerman', 'gumdrop', 'candycane'], s2: ['gumdrop', 'candycane', 'present2', 'peppermint'] },
  'THE ICE RINK SHED': { theme: ['snowman', 'icespike', 'skater', 'penguin'], cool: ['sled', 'frozenbox', 'snowman', 'xtree'], s1: ['icespike', 'penguin', 'sled', 'snowman'], s2: ['frozenbox', 'snowman', 'icespike', 'skater'] },
  'THE TOY WORKSHOP': { theme: ['toysoldier', 'toypile', 'present', 'sled'], cool: ['toypile', 'present2', 'toysoldier', 'xtree'], s1: ['present', 'toypile', 'present2', 'toysoldier'], s2: ['sled', 'present', 'toypile', 'present2'] },
  'THE TANGLED LIGHTS SHED': { theme: ['lightsball', 'xtree', 'present', 'lightsball'], cool: ['xtree', 'lightsball', 'snowman', 'present2'], s1: ['lightsball', 'xtree', 'present2', 'lightsball'], s2: ['xtree', 'present', 'lightsball', 'snowman'] },
  'THE BURNT COOKIE SHED': { theme: ['oven', 'cookietray', 'burntman', 'fridge'], cool: ['cookietray', 'oven', 'burntman', 'candycane'], s1: ['cookietray', 'burntman', 'oven', 'present2'], s2: ['oven', 'cookietray', 'candycane', 'burntman'] },
  'THE CHIMNEY SHED': { theme: ['coalpile', 'present2', 'naughtylist', 'xtree'], cool: ['coalbrazier', 'present', 'coalpile', 'xtree'], s1: ['present', 'coalpile', 'xtree', 'present2'], s2: ['naughtylist', 'present2', 'coalpile', 'xtree'] },
  'THE SNOW GLOBE SHED': { theme: ['snowman', 'xtree', 'sled', 'snowman'], cool: ['xtree', 'snowman', 'present', 'sled'], s1: ['snowman', 'xtree', 'snowman', 'present2'], s2: ['xtree', 'sled', 'snowman', 'present'] },
});
for (const [shed, h] of Object.entries(HOLIDAY_PROPS)) NEW_SHED_PROPS[shed] = h.theme;
const SHED_PROPS = [['gnome', 'mower', 'cone', 'cat'], ['cone', 'barrel', 'fridge', 'mower'], ['duck', 'bucket', 'duck', 'cone'], ['skeleton', 'candles', 'cat', 'crystal'], ['raccoon', 'trashcan', 'raccoon', 'pizza'], ['barrel', 'skeleton', 'trashcan', 'candles'], ['crystal', 'candles', 'skeleton', 'crystal']];
export function propsFor(layout, floor, shed = '', eve = false) {
  // THEME: this shed's own (gnomes in the garden shed, raccoons in the
  // raccoon one, skeletons and candles when it's haunted...); COOL: anywhere.
  const kinds = ['dollarbin', 'pic', 'THEME', 'comics', 'table', 'pic', 'COOL', 'comics', 'pic', 'THEME', 'cardbox', 'table', 'pic', 'figure', 'COOL', 'comics', 'THEME', 'pizza', 'eyes'], out = []; let picN = 0;
  const hp = HOLIDAY_PROPS[shed], hw = layout.hw || 0, theme = NEW_SHED_PROPS[shed] || SHED_PROPS[(Math.min(Math.max(1, floor), SHED_PROPS.length)) - 1], cool = hp?.cool || ['arcade', 'tv', 'gumball', 'lavalamp', 'fridge', 'cat'];
  const deep = ['longbox', 'pic', 'bones', 'longboxopen', 'pic', 'brazier', 'longboxstack', 'pic', 'coffin', 'shortbox', 'pic', 'crate', 'skeleton', 'pic', 'longbox', 'candles', 'longboxopen', 'pic', 'crystal'], split = layout.split ?? DUNGEON_AT, total = layout.len || routeLength(layout); let acc = 0, deepN = floor;
  let themeN = 0, coolN = floor, cabN = 0; // each in turn, so every one of them shows up
  // A holiday shed's other thirds get the season too (trees, snowmen, presents, candy canes), not the plain sheds' props.
  const sTheme = [theme, ...(hp ? [hp.s1, hp.s2] : PALETTES[shed]?.style ? [['xtree', 'snowman', 'present', 'candycane'], ['present2', 'xtree', 'snowman', 'present']] : SECTION_PROPS)], sN = [0, floor, floor * 2];
  const pick = (k, sc = 0) => k === 'eyes' && hp ? hp.cool[coolN++ % hp.cool.length] : k === 'THEME' ? theme[themeN++ % theme.length] : k === 'COOL' ? (sc ? sTheme[sc][sN[sc]++ % sTheme[sc].length] : cool[coolN++ % cool.length]) : k === 'table' && sc === 2 ? 'cardbox' : k === 'comics' && sc === 1 ? 'figure' : k;
  for (let i = 1; i < layout.route.length; i++) {
    const [x0, y0] = layout.route[i - 1], [x1, y1] = layout.route[i], n = Math.max(1, Math.floor(Math.hypot(x1 - x0, y1 - y0) / 2.5));
    const segLen = Math.hypot(x1 - x0, y1 - y0);
    for (let k = 1; k <= n; k++) {
      const f = k / (n + 1), side = ((i + k) % 2 ? 1 : -1) * (0.32 + hw * 0.9), dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
      const below = (acc + f * segLen) / total > split, k0 = kinds[(i * 3 + k + floor) % kinds.length];
      const fr = (acc + f * segLen) / total, kind = below && (k0 === 'THEME' || k0 === 'COOL' || k0 === 'pizza' || k0 === 'figure' || k0 === 'dollarbin') ? (HOLIDAY_DEEP[shed] ? HOLIDAY_DEEP[shed].props[deepN++ % HOLIDAY_DEEP[shed].props.length] : deep[deepN++ % deep.length]) : pick(k0, below ? 0 : sectionAt(fr, split));
      out.push({ x: x0 + 0.5 + dx * f + (-dy / len) * side, y: y0 + 0.5 + dy * f + (dx / len) * side, kind, idx: picN++, face: Math.atan2(-(dx / len) * side, (dy / len) * side) });
      // THE 8-BIT SHED is an arcade (store, 2026-12-09: "8 bit should have that arcade vibe"): a row of cabinets down
      // the hall, one across from every prop, screens going.
      if (shed === EIGHT_BIT && fr < split - 0.02 && CHEST_T.every(c => Math.abs(c - fr) > 0.03)) out.push({ x: x0 + 0.5 + dx * f + (dy / len) * side, y: y0 + 0.5 + dy * f - (dx / len) * side, kind: 'arcade', idx: 600 + cabN++, face: Math.atan2((dx / len) * side, -(dy / len) * side) });
    }
    acc += segLen;
  }
  // The trapdoor down into the dungeon.
  { const p = poseAt(layout, split); out.push({ x: p.x + Math.cos(p.ang) * 0.6, y: p.y + Math.sin(p.ang) * 0.6, kind: 'trapdoor', idx: picN++ }); }
  // Each room's own things, in its corners.
  for (const [rx, ry, rw, rh, th] of layout.rooms || []) {
    const things = shed === EIGHT_BIT && !ROOM_THEMES[th ?? 0]?.dungeon ? ['crt', 'arcade', 'crt'] : PALETTES[shed]?.style && !ROOM_THEMES[th ?? 0]?.dungeon ? [theme[0], hp ? hp.cool[(th ?? 0) % hp.cool.length] : 'xtree', theme[2]] : HOLIDAY_DEEP[shed] && ROOM_THEMES[th ?? 0]?.dungeon ? HOLIDAY_DEEP[shed].props.filter(k => k !== 'pic').slice((th ?? 0) % 3, (th ?? 0) % 3 + 3) : ROOM_THEMES[th ?? 0]?.props || [];
    [[rx + 0.5, ry + 0.5], [rx + rw - 0.5, ry + rh - 0.5], [rx + rw - 0.5, ry + 0.5]].forEach(([x, y], j) => { if (things[j]) out.push({ x, y, kind: things[j], idx: picN++, face: Math.atan2(ry + rh / 2 - y, rx + rw / 2 - x) }); });
  }
  // The vault's pedestal behind the cracked wall.
  if (layout.secret) { const [vx, vy, vw, vh] = layout.secret.room; out.push({ x: vx + vw / 2, y: vy + vh / 2, kind: 'pedestal', idx: 950, face: Math.atan2(-layout.secret.n[1], -layout.secret.n[0]) }); }
  // Two LOCKED long boxes down in the dungeon (chat's taps open them).
  for (const [k, t] of LOCKBOX_AT.map((t, k) => [k, t])) { const p = poseAt(layout, t), side = (k % 2 ? -1 : 1) * (0.36 + (layout.hw || 0) * 0.8); out.push({ x: p.x - Math.sin(p.ang) * side, y: p.y + Math.cos(p.ang) * side, kind: 'lockbox', idx: k, face: Math.atan2(-Math.cos(p.ang) * side, Math.sin(p.ang) * side) }); }
  // The arena: a brazier in each corner, bones on the floor.
  if (layout.arena) { const [bx, by, bw, bh] = layout.boss; [[bx + 0.5, by + 0.5], [bx + bw - 0.5, by + 0.5], [bx + 0.5, by + bh - 0.5], [bx + bw - 0.5, by + bh - 0.5]].forEach(([x, y], j) => out.push({ x, y, kind: HOLIDAY_DEEP[shed] ? 'coalbrazier' : 'brazier', idx: 900 + j, face: Math.atan2(by + bh / 2 - y, bx + bw / 2 - x) })); out.push({ x: bx + 1.3, y: by + bh / 2 + 0.8, kind: HOLIDAY_DEEP[shed] ? 'coalpile' : 'bones', idx: 904, face: 0.6 }); }
  // Three treasure chests along the way (chat's goals open them).
  for (const [k, t] of CHEST_T.entries()) { const p = poseAt(layout, t), side = (k % 2 ? 1 : -1) * (0.34 + (layout.hw || 0) * 0.8); out.push({ x: p.x - Math.sin(p.ang) * side, y: p.y + Math.cos(p.ang) * side, kind: 'chest', idx: k, face: Math.atan2(-Math.cos(p.ang) * side, Math.sin(p.ang) * side) }); }
  if (shed === EIGHT_BIT) for (const p of out) if (p.kind === 'tv') p.kind = 'crt'; // the 8-bit shed's TVs play games
  // CHRISTMAS EVE in the holiday sheds: the folding tables and dollar bins are presents now.
  if (eve && HOLIDAY_SALE[shed]) out.forEach((p, k) => { if (p.kind === 'table' || p.kind === 'dollarbin' || p.kind === 'cardbox') p.kind = k % 2 ? 'present2' : 'present'; });
  return out;
}

// Which of the store's items a prop shows (2026-11-11: "a box of pokemon
// cards on the table", "a few comics laid out"): an item stand shows any item,
// a folding table shows a sealed one, a comic stack shows a real comic.
// kinds[i] is 'comic' / 'sealed' / 'card' for photo i. Null: the plain sprite.
export function itemFor(p, kinds) {
  const n = kinds.length; if (!n) return null;
  if (p.kind === 'pic') return { i: p.idx % n, how: kinds[p.idx % n] || 'card' };
  const want = p.kind === 'table' ? 'sealed' : p.kind === 'comics' ? 'comic' : '';
  const list = want ? kinds.map((k, i) => k === want ? i : -1).filter(i => i >= 0) : [];
  return list.length ? { i: list[p.idx % list.length], how: want } : null;
}

// The store's item photos, framed for the walls (48 x 64, a black frame and
// a price-tag stripe). Images must allow CORS; the caller passes a proxied URL.
export const PIC_W = 96, PIC_H = 128;
export function loadPicture(src) {
  return new Promise(resolve => {
    if (!src || typeof Image === 'undefined') return resolve(null);
    const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
    im.onload = () => { try {
      const c = document.createElement('canvas'); c.width = PIC_W; c.height = PIC_H; const x = c.getContext('2d');
      // (2026-11-12: "item images need to be clearer, so we can tell what they are"):
      // a thin frame, the item filling it, a touch more contrast and colour.
      x.fillStyle = '#111'; x.fillRect(0, 0, PIC_W, PIC_H);
      const iw = PIC_W - 4, ih = PIC_H - 7, k = Math.min(iw / im.width, ih / im.height), w = im.width * k, h = im.height * k;
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.filter = 'contrast(1.15) saturate(1.25)'; x.drawImage(im, 2 + (iw - w) / 2, 2 + (ih - h) / 2, w, h); x.filter = 'none';
      x.fillStyle = '#d23'; x.fillRect(2, PIC_H - 4, PIC_W - 4, 3);
      const d = x.getImageData(0, 0, PIC_W, PIC_H).data, out = new Uint8ClampedArray(PIC_W * PIC_H * 3);
      for (let i = 0, j = 0; i < d.length; i += 4, j += 3) { out[j] = d[i]; out[j + 1] = d[i + 1]; out[j + 2] = d[i + 2]; }
      resolve(out);
    } catch { resolve(null); } };
    im.onerror = () => resolve(null);
    im.src = src;
  });
}

// Where the eye is: a little behind the walker when there's room (so the view
// looks down the hall). The overlay's props-in-front use the same pose.
export function eyePose(layout, grid, t) {
  const raw = poseAt(layout, t), bx = raw.x - Math.cos(raw.ang) * 0.45, by = raw.y - Math.sin(raw.ang) * 0.45;
  return grid[Math.floor(by)]?.[Math.floor(bx)] === 0 ? { ...raw, x: bx, y: by } : raw;
}

// THE 8-BIT SHED (store, 2026-12-06: "the 1st shed a nes inspired 8 bit shed. Things that look like nes games without us
// getting in trouble ... Almost like an homage"): the whole view in chunky pixels and an 8-bit console's colours -- a
// homage to the look, drawn by us; no one else's characters, sprites or logos. Its water is a nod to the old water levels.
export const EIGHT_BIT = 'THE 8-BIT SHED';
// A 54-colour palette in the spirit of the 8-bit consoles (the colours a CRT showed; our own values).
export const NES_COLORS = [[84, 84, 84], [0, 30, 116], [8, 16, 144], [48, 0, 136], [68, 0, 100], [92, 0, 48], [84, 4, 0], [60, 24, 0], [32, 42, 0], [8, 58, 0], [0, 64, 0], [0, 60, 0], [0, 50, 60],
  [152, 150, 152], [8, 76, 196], [48, 50, 236], [92, 30, 228], [136, 20, 176], [160, 20, 100], [152, 34, 32], [120, 60, 0], [84, 90, 0], [40, 114, 0], [8, 124, 0], [0, 118, 40], [0, 102, 120],
  [236, 238, 236], [76, 154, 236], [120, 124, 236], [176, 98, 236], [228, 84, 236], [236, 88, 180], [236, 106, 100], [212, 136, 32], [160, 170, 0], [116, 196, 0], [76, 208, 32], [56, 204, 108], [56, 180, 204],
  [168, 204, 236], [188, 188, 236], [212, 178, 236], [236, 174, 236], [236, 174, 212], [236, 180, 176], [228, 196, 144], [204, 210, 120], [180, 222, 120], [168, 226, 144], [152, 226, 180], [160, 214, 228], [160, 162, 160], [0, 0, 0], [252, 252, 252]];
const nesCache = new Map();
const nesNear = (r, g, b) => { const key = (r >> 3) << 10 | (g >> 3) << 5 | (b >> 3); let c = nesCache.get(key); if (c) return c; let best = 0, bd = 1e9; for (let k = 0; k < NES_COLORS.length; k++) { const [R, G, B] = NES_COLORS[k], d = (r - R) ** 2 * 3 + (g - G) ** 2 * 4 + (b - B) ** 2 * 2; if (d < bd) { bd = d; best = k; } } c = NES_COLORS[best]; nesCache.set(key, c); return c; };
// Chunky pixels (about 128 across, like the console's screen at this size) in those colours; see-through stays see-through.
export function nesify(data, W, H, alpha = false) {
  const B = Math.max(2, Math.round(W / 128));
  for (let y = 0; y < H; y += B) for (let x = 0; x < W; x += B) {
    const i0 = (Math.min(H - 1, y + (B >> 1)) * W + Math.min(W - 1, x + (B >> 1))) * 4, a = data[i0 + 3];
    const r0 = data[i0], g0 = data[i0 + 1], b0 = data[i0 + 2], m = Math.max(r0, g0, b0, 1), k = m < 24 ? 1 : Math.min(2.2, 200 / m) * 0.5 + 0.5; // flat, bright console light
    const c = alpha && a < 40 ? null : nesNear(Math.min(255, r0 * k), Math.min(255, g0 * k), Math.min(255, b0 * k));
    for (let yy = y; yy < Math.min(H, y + B); yy++) for (let xx = x; xx < Math.min(W, x + B); xx++) { const i = (yy * W + xx) * 4; if (!c) { data[i + 3] = 0; continue; } data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; if (alpha) data[i + 3] = a < 128 ? a : 255; }
  }
}

// The moments in turn, by shed (each shed's own first), and how far into the current one we are (f, 0..1).
// What a boss can do in the arena (smash and saber: next week's Smashley and Jedi Squirrel, 2026-12-07).
export const ATTACKS = ['fire', 'flood', 'barrage', 'chomp', 'snatch', 'curse', 'trash', 'comics', 'smash', 'saber'];
export const MOMENT_EVERY = 24; // 2026-12-09: twice as often (was 40) -- the floors feel alive
// Each shed's own big event first (2026-12-07): the water rising in the 8-bit shed, snow piling up at the door, the storm
// knocking the power out (flashlight only), the security cameras on the night shift, a forklift through the big shed.
const MOMENTS = { 'THE 8-BIT SHED': ['rising', 'duck', 'raccoon', 'ghost', 'parade', 'cat'], 'THE SNOWED-IN SHED': ['drift', 'snowball', 'cat', 'raccoon', 'lights', 'ghost'],
  'THE STORM SHED': ['blackout', 'duck', 'raccoon', 'ghost', 'cat'], 'THE NIGHT SHIFT SHED': ['cctv', 'ghost', 'lights', 'raccoon', 'cat'], 'THE BIG SHED': ['forklift', 'parade', 'cat', 'ghost', 'lights', 'raccoon'] };
// HOLIDAY HAVOC's own (2026-12-10): the gingerbread walls crumble and a gingerbread man makes a run for it, the rink
// machine crosses the ice, the workshop's belt jams and presents pour across, the tangled lights blow a fuse, the
// cookies burn (smoke and the alarm), soot comes down the chimney, and a giant hand shakes the snow globe.
// (2026-12-20: "each shed should have its own shit") No raccoons, ghosts or the shed cat in them any more: an elf runs
// across with a comic, the shed's own folk march past (gingerbread men, penguins, toy soldiers), a skater glides by.
Object.assign(MOMENTS, { 'THE GINGERBREAD SHED': ['crumble', 'march', 'elf', 'lights'], 'THE ICE RINK SHED': ['resurfacer', 'skate', 'march', 'snowball', 'elf'],
  'THE TOY WORKSHOP': ['jam', 'march', 'elf', 'lights'], 'THE TANGLED LIGHTS SHED': ['fuse', 'elf', 'lights'], 'THE BURNT COOKIE SHED': ['smoke', 'march', 'elf'],
  'THE CHIMNEY SHED': ['soot', 'elf', 'lights'], 'THE SNOW GLOBE SHED': ['shake', 'snowball', 'elf', 'skate'] });
// Who marches past in each.
export const MARCHERS = { 'THE GINGERBREAD SHED': 'gingerman', 'THE ICE RINK SHED': 'penguin', 'THE TOY WORKSHOP': 'toysoldier', 'THE BURNT COOKIE SHED': 'burntman' };
// What a sale does in each holiday shed (store, 2026-12-10: "something different for each shed that makes sense"):
// icing and gumdrops splat down the gingerbread, a skater zooms past with the book, a present drops off the workshop
// belt onto the pile, the tangled lights flash, a tray of (burnt) cookies comes out of the oven, a stocking with the
// buyer's name goes up on the mantel, the snow globe bursts with snow. Each shows the buyer's name.
export const HOLIDAY_SALE = { 'THE GINGERBREAD SHED': 'icing', 'THE ICE RINK SHED': 'skater', 'THE TOY WORKSHOP': 'present', 'THE TANGLED LIGHTS SHED': 'flash', 'THE BURNT COOKIE SHED': 'tray', 'THE CHIMNEY SHED': 'stocking', 'THE SNOW GLOBE SHED': 'burst' };
export const HOLIDAY_SALE_LEN = { icing: 2.8, skater: 2.4, present: 3, flash: 1.8, tray: 3, stocking: 3, burst: 2 };
// Christmas Eve (the 23rd's show and the days round it): more snow, more presents.
export const isEveAt = (ms = Date.now()) => { const d = new Date(ms); return d.getMonth() === 11 && d.getDate() >= 21 && d.getDate() <= 27; };
export const HOLIDAY_MOMENTS = ['crumble', 'resurfacer', 'jam', 'fuse', 'smoke', 'soot', 'shake'];
const MOMENT_LEN = { elf: 2.6, march: 4.5, skate: 3, crumble: 6, resurfacer: 7, jam: 6, fuse: 8, smoke: 9, soot: 6, shake: 7, raccoon: 2.4, parade: 4, cat: 5, duck: 5, ghost: 5, snowball: 1.4, lights: 3, rising: 9, drift: 9, blackout: 10, cctv: 8, forklift: 6 };
export function momentAt(shed, t) {
  const list = MOMENTS[shed] || ['raccoon', 'cat', 'ghost', 'lights'], k = Math.floor(t / MOMENT_EVERY), into = t - k * MOMENT_EVERY - 6, kind = list[((k % list.length) + list.length) % list.length], len = MOMENT_LEN[kind];
  return into >= 0 && into < len ? { kind, f: into / len } : null;
}
// The lights going out (a stutter, dark, then back), as a dimmer on the flashlight.
export function momentDim(shed, t) { const m = momentAt(shed, t); if (!m || m.kind !== 'lights') return 1; const f = m.f; return f < 0.2 ? ((f * 40 | 0) % 2 ? 0.25 : 1) : f < 0.8 ? 0.12 : 0.4 + (f - 0.8) * 3; }

// ── THE GARAGE's open doors (store, 2026-12-06: "one with a garage door open behind us ... hyper realistic, like cars
// going by, like the Amazon looking truck pulls up ... A guy walks out and brings a delivery"; "Mana Pocket Express van
// with our logo"). Along the first stretches of THE GARAGE the side walls are open garage doors onto the street: cars
// go by both ways, a neighbour walks past, and on a fixed clock (nothing drawn by chance) our own Mana Pocket Express
// van pulls up, the driver walks a box up the driveway, sets it down and drives off. Our own branding, no one else's.
export const STREET_CYCLE = 70; // seconds: the van's visit, then the street on its own
const CAR_COLS = [[200, 40, 40], [40, 90, 200], [230, 190, 40], [30, 150, 140], [190, 196, 204], [60, 60, 66]];
let streetLogo = null, streetLogoAsked = false;
function loadStreetLogo() {
  if (streetLogoAsked || typeof Image === 'undefined' || typeof document === 'undefined') return; streetLogoAsked = true;
  const im = new Image(); im.onload = () => { try { const c = document.createElement('canvas'); c.width = 62; c.height = 40; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 62, 40); streetLogo = { w: 62, h: 40, d: x.getImageData(0, 0, 62, 40).data }; } catch { /* no logo: the van is still ours by its colours */ } };
  im.src = new URL('../assets/mana-pocket-label-logo.png', import.meta.url).href;
}
// One person (the driver, a neighbour): feet at (fx, vf), hf tall; walking legs; a box held in front if carrying.
function personPixel(u, v, fx, vf, hf, t, shirt, carry) {
  const a = (vf - v) / hf, dx = (u - fx) / hf; if (a < 0 || a > 1) return null;
  if (a > 0.82) { const hx = dx, hy = a - 0.9; if (hx * hx + hy * hy < 0.0081) return a > 0.94 ? [96, 40, 180] : [222, 172, 136]; return null; } // head, a purple cap
  if (carry && a > 0.36 && a < 0.64 && Math.abs(dx - 0.12) < 0.2) return Math.abs(a - 0.5) < 0.012 ? [150, 110, 60] : [196, 150, 92]; // the box
  if (a > 0.42) return Math.abs(dx) < 0.15 ? shirt : null;
  const step = Math.sin(t * 7) * 0.08 * (0.42 - a) / 0.42; // legs swing
  return Math.abs(dx - step) < 0.055 || Math.abs(dx + step) < 0.055 ? [40, 44, 60] : null;
}
function carPixel(du, dv, L, H, col, night, right) {
  // du 0..L along the car (front at L when going right), dv 0 (roof) .. H (ground).
  if (du < 0 || du > L || dv < 0 || dv > H) return null;
  const f = right ? du / L : 1 - du / L, y = dv / H;
  const wheel = (Math.abs(f - 0.2) < 0.09 || Math.abs(f - 0.8) < 0.09) && y > 0.78; if (wheel) return [18, 18, 20];
  if (y < 0.42) { if (f < 0.22 || f > 0.74) return null; if (y < 0.08) return col.map(c => c * 0.8); return f > 0.48 && f < 0.52 ? col : [140, 190, 220]; }
  if (night && f > 0.95 && y < 0.62) return [255, 250, 210]; if (night && f < 0.04 && y < 0.62) return [255, 40, 40];
  return y > 0.74 ? col.map(c => c * 0.6) : col;
}
// The van: white, purple and green stripes, our logo on the side, the cab at the front.
function vanPixel(du, dv, night) {
  const L = 1.3, H = 0.46; if (du < 0 || du > L || dv < 0 || dv > H) return null;
  const f = du / L, y = dv / H;
  if ((Math.abs(f - 0.17) < 0.07 || Math.abs(f - 0.82) < 0.07) && y > 0.84) return [18, 18, 20];
  if (y < 0.06 && (f < 0.03 || f > 0.97)) return null;
  if (f > 0.8 && y < 0.36) return f > 0.83 && y > 0.08 ? [150, 200, 230] : [236, 236, 240]; // the cab's windshield
  if (night && f > 0.97 && y > 0.4 && y < 0.6) return [255, 250, 210];
  if (y > 0.7 && y < 0.75) return [163, 230, 53]; if (y >= 0.75 && y < 0.8) return [124, 58, 237];
  if (y > 0.84) return [60, 60, 70];
  // The logo (the store's own Mana Pocket patch), on the side behind the cab.
  const lx = (du - 0.14) / 0.62, ly = (dv - 0.04) / 0.27;
  if (lx >= 0 && lx < 1 && ly >= 0 && ly < 1) { if (streetLogo) { const i = (Math.floor(ly * streetLogo.h) * streetLogo.w + Math.floor(lx * streetLogo.w)) * 4, d = streetLogo.d; if (d[i + 3] > 100) return [d[i], d[i + 1], d[i + 2]]; } else if (Math.abs(ly - 0.5) < 0.22 && (Math.floor(lx * 9) % 2 === 0)) return [124, 58, 237]; }
  return [238, 238, 242];
}
// ── THE STREET, BETTER (store, 2026-12-06: "Do the garage shed in the better graphics. The cars trucks dogs. Ect.
// Animated delivery guy"): the street's things drawn once as detailed pixel art on small canvases (our own drawings),
// then shown through the garage doors frame by frame. Without a canvas (tests) the simple street below stands in.
let ART = null, artAsked = false, artLogo = null;
const ART_PX = 160; // canvas pixels per cell
function buildStreetArt() {
  if (artAsked || typeof document === 'undefined') return; artAsked = true;
  try {
    const mk = (w, h, draw) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); const x = c.getContext('2d'); x.imageSmoothingEnabled = false; draw(x, c.width, c.height); return { w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data }; };
    const rr = (x, X, Y, W, H, R, fill, line) => { x.beginPath(); x.roundRect(X, Y, W, H, R); if (fill) { x.fillStyle = fill; x.fill(); } if (line) { x.strokeStyle = line; x.lineWidth = 2; x.stroke(); } };
    const wheel = (x, cx, cy, r, f) => { x.fillStyle = '#111'; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.fillStyle = '#9aa0a8'; x.beginPath(); x.arc(cx, cy, r * 0.5, 0, 7); x.fill(); x.strokeStyle = '#555'; x.lineWidth = 2; for (let k = 0; k < 3; k++) { const a = f * 0.6 + k * 2.09; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * r * 0.48, cy + Math.sin(a) * r * 0.48); x.stroke(); } };
    // The houses across the street: one 8-cell stretch, repeated (siding, gables, windows, porches, trees, a fence, a lamp post).
    const backdrop = mk(8 * ART_PX, 0.62 * ART_PX * 2, (x, w, h) => {
      const S = h / 0.62; // pixels per unit of v
      const houses = [[0.2, 2.3, '#c9a27a', '#7a3b2e'], [2.9, 2.2, '#8fb3c9', '#3d4b5c'], [5.5, 2.3, '#e3d6a8', '#5a4636']];
      for (const [u0, wU, wall, roof] of houses) {
        const X = u0 * ART_PX, W = wU * ART_PX, top = 0.3 * S, base = 0.6 * S;
        x.fillStyle = wall; x.fillRect(X, top, W, base - top);
        x.fillStyle = 'rgba(0,0,0,0.08)'; for (let y = top + 6; y < base; y += 8) x.fillRect(X, y, W, 2); // siding
        x.fillStyle = roof; x.beginPath(); x.moveTo(X - 14, top + 2); x.lineTo(X + W / 2, 0.14 * S); x.lineTo(X + W + 14, top + 2); x.closePath(); x.fill();
        x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(X - 14, top - 2, W + 28, 4);
        for (const wx of [0.18, 0.62]) { const WX = X + W * wx, WY = top + 0.06 * S, WW = W * 0.2, WH = 0.1 * S; x.fillStyle = '#f4f1ea'; x.fillRect(WX - 4, WY - 4, WW + 8, WH + 8); x.fillStyle = 'rgb(120,170,210)'; x.fillRect(WX, WY, WW, WH); x.fillStyle = '#f4f1ea'; x.fillRect(WX + WW / 2 - 2, WY, 4, WH); x.fillRect(WX, WY + WH / 2 - 2, WW, 4); }
        x.fillStyle = '#5b3a24'; x.fillRect(X + W * 0.44, base - 0.16 * S, W * 0.12, 0.16 * S); x.fillStyle = '#d4af37'; x.fillRect(X + W * 0.53, base - 0.08 * S, 4, 4);
        x.fillStyle = '#2f6b35'; for (const bx of [0.08, 0.3, 0.7, 0.9]) { x.beginPath(); x.arc(X + W * bx, base - 8, 16, Math.PI, 0); x.fill(); }
      }
      for (const tu of [2.6, 5.2, 7.85]) { const X = tu * ART_PX; x.fillStyle = '#5a3d24'; x.fillRect(X - 6, 0.36 * S, 12, 0.24 * S); x.fillStyle = '#2e7d3a'; for (const [dx, dy, r] of [[0, 0.3, 34], [-22, 0.36, 26], [22, 0.36, 26], [0, 0.22, 26]]) { x.beginPath(); x.arc(X + dx, dy * S, r, 0, 7); x.fill(); } x.fillStyle = 'rgba(255,255,255,0.12)'; x.beginPath(); x.arc(X - 8, 0.2 * S, 12, 0, 7); x.fill(); }
      x.fillStyle = '#eeeeea'; for (let X = 0; X < w; X += 18) x.fillRect(X, 0.53 * S, 5, 0.07 * S); x.fillRect(0, 0.55 * S, w, 4); // a picket fence
      { const X = 4.3 * ART_PX; x.fillStyle = '#333'; x.fillRect(X, 0.12 * S, 6, 0.5 * S); x.fillRect(X - 14, 0.12 * S, 20, 5); x.fillStyle = '#ffe9a0'; x.fillRect(X - 16, 0.12 * S + 5, 12, 8); }
      { const X = 1.4 * ART_PX; x.fillStyle = '#333'; x.fillRect(X, 0.5 * S, 4, 0.1 * S); x.fillStyle = '#2b4c9b'; rr(x, X - 10, 0.47 * S, 24, 14, 6, '#2b4c9b'); }
      x.fillStyle = '#a9a69c'; x.fillRect(0, 0.6 * S, w, 0.02 * S); // the curb's top
    });
    const car = (L, H, col, kind, left = false) => [0, 1].map(f => mk(L * ART_PX, H * ART_PX, (x, w, h) => { if (left) { x.translate(w, 0); x.scale(-1, 1); }
      const g = h * 0.78; x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(4, h - 6, w - 8, 6);
      if (kind === 'truck') { rr(x, 2, 2, w * 0.7, g - 2, 6, '#f2f2ef', '#222'); x.fillStyle = '#2f6fb3'; x.fillRect(2, g * 0.45, w * 0.7, g * 0.12); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#fff'; x.font = 'bold ' + Math.round(h * 0.13) + 'px Arial'; x.fillText('SHED CITY MOVERS', left ? w * 0.32 : 12, g * 0.38); x.restore(); rr(x, w * 0.71, g * 0.28, w * 0.27, g * 0.72, 8, col, '#222'); x.fillStyle = '#9fd0ee'; x.fillRect(w * 0.82, g * 0.33, w * 0.13, g * 0.25); }
      else if (kind === 'pickup') { rr(x, 2, g * 0.45, w - 4, g * 0.55, 8, col, '#222'); rr(x, w * 0.42, g * 0.08, w * 0.3, g * 0.45, 10, col, '#222'); x.fillStyle = '#9fd0ee'; x.fillRect(w * 0.46, g * 0.14, w * 0.22, g * 0.28); x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(8, g * 0.5, w * 0.32, 5); }
      else { rr(x, 2, g * 0.42, w - 4, g * 0.58, 12, col, '#222'); x.beginPath(); x.moveTo(w * 0.2, g * 0.45); x.lineTo(w * 0.32, g * 0.06); x.lineTo(w * 0.68, g * 0.06); x.lineTo(w * 0.82, g * 0.45); x.closePath(); x.fillStyle = col; x.fill(); x.strokeStyle = '#222'; x.lineWidth = 2; x.stroke(); x.fillStyle = '#9fd0ee'; x.beginPath(); x.moveTo(w * 0.25, g * 0.42); x.lineTo(w * 0.34, g * 0.12); x.lineTo(w * 0.49, g * 0.12); x.lineTo(w * 0.49, g * 0.42); x.closePath(); x.fill(); x.beginPath(); x.moveTo(w * 0.52, g * 0.42); x.lineTo(w * 0.52, g * 0.12); x.lineTo(w * 0.66, g * 0.12); x.lineTo(w * 0.77, g * 0.42); x.closePath(); x.fill(); }
      x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(8, g * 0.6, w - 16, 3); x.fillStyle = '#ffe9a0'; x.fillRect(w - 8, g * 0.55, 6, 8); x.fillStyle = '#d22'; x.fillRect(2, g * 0.55, 5, 8);
      wheel(x, w * 0.2, g, h * 0.2, f); wheel(x, w * 0.8, g, h * 0.2, f);
    }));
    const van = open => [0, 1].map(f => mk(1.3 * ART_PX, 0.46 * ART_PX, (x, w, h) => {
      const g = h * 0.84; x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(6, h - 6, w - 12, 6);
      x.beginPath(); x.moveTo(6, 6); x.lineTo(w * 0.8, 6); x.quadraticCurveTo(w * 0.9, 8, w * 0.96, g * 0.42); x.lineTo(w - 4, g * 0.55); x.lineTo(w - 4, g); x.lineTo(6, g); x.closePath(); x.fillStyle = '#f4f4f6'; x.fill(); x.strokeStyle = '#222'; x.lineWidth = 3; x.stroke();
      x.fillStyle = '#9fd0ee'; x.beginPath(); x.moveTo(w * 0.83, 12); x.quadraticCurveTo(w * 0.9, 14, w * 0.94, g * 0.42); x.lineTo(w * 0.83, g * 0.42); x.closePath(); x.fill();
      x.fillStyle = '#a3e635'; x.fillRect(6, g * 0.74, w - 10, g * 0.05); x.fillStyle = '#7c3aed'; x.fillRect(6, g * 0.79, w - 10, g * 0.06);
      if (open) { x.fillStyle = '#2a2730'; x.fillRect(w * 0.5, g * 0.12, w * 0.26, g * 0.6); x.fillStyle = '#b98a52'; for (const [bx, by] of [[0.52, 0.5], [0.62, 0.5], [0.56, 0.3]]) { x.fillRect(w * bx, g * by, w * 0.09, g * 0.2); x.fillStyle = '#8a6438'; x.fillRect(w * bx, g * by + g * 0.09, w * 0.09, 3); x.fillStyle = '#b98a52'; } }
      if (artLogo) { const lh = g * 0.5, lw = lh * artLogo.width / artLogo.height; x.drawImage(artLogo, w * 0.06, g * 0.1, Math.min(lw, w * (open ? 0.42 : 0.62)), lh * Math.min(1, (w * (open ? 0.42 : 0.62)) / lw)); }
      x.fillStyle = '#7c3aed'; x.font = 'italic 900 ' + Math.round(g * 0.12) + 'px Arial Black, Arial'; x.fillText('EXPRESS', w * 0.1, g * 0.7);
      x.fillStyle = '#ffe9a0'; x.fillRect(w - 10, g * 0.6, 6, 10); x.fillStyle = '#d22'; x.fillRect(6, g * 0.55, 5, 10);
      wheel(x, w * 0.18, g, h * 0.15, f); wheel(x, w * 0.82, g, h * 0.15, f);
    }));
    // People: feet at the bottom, side view facing right. pose: walk (4 frames), carry (4), set, wave.
    const person = (shirt, pants, cap, pose, k) => mk(48, 96, (x, w, h) => {
      const cx = w / 2, sw = pose === 'walk' || pose === 'carry' ? Math.sin(k * Math.PI / 2) : 0, crouch = pose === 'set' ? 14 : 0;
      x.lineCap = 'round'; x.strokeStyle = pants; x.lineWidth = 9;
      x.beginPath(); x.moveTo(cx, 54 + crouch); x.lineTo(cx + sw * 9, 90); x.stroke(); x.beginPath(); x.moveTo(cx, 54 + crouch); x.lineTo(cx - sw * 9, 90); x.stroke();
      x.fillStyle = '#222'; x.fillRect(cx + sw * 9 - 5, 88, 12, 6); x.fillRect(cx - sw * 9 - 5, 88, 12, 6);
      rr(x, cx - 10, 26 + crouch, 20, 32, 6, shirt);
      x.fillStyle = '#e0b08a'; x.beginPath(); x.arc(cx + 1, 16 + crouch, 9, 0, 7); x.fill();
      x.fillStyle = cap; x.beginPath(); x.arc(cx + 1, 13 + crouch, 9, Math.PI, 0); x.fill(); x.fillRect(cx + 4, 11 + crouch, 10, 3);
      x.strokeStyle = '#e0b08a'; x.lineWidth = 6;
      if (pose === 'carry' || pose === 'set') { x.beginPath(); x.moveTo(cx, 32 + crouch); x.lineTo(cx + 12, 44 + crouch); x.stroke(); const by = pose === 'set' ? 74 : 34 + crouch; x.fillStyle = '#c69455'; x.fillRect(cx + 4, by, 22, 18); x.fillStyle = '#e8d3a8'; x.fillRect(cx + 4, by + 7, 22, 3); }
      else if (pose === 'wave') { x.beginPath(); x.moveTo(cx, 32); x.lineTo(cx + 8 + k * 4, 8); x.stroke(); x.beginPath(); x.moveTo(cx, 32); x.lineTo(cx - 4, 52); x.stroke(); }
      else { x.beginPath(); x.moveTo(cx, 32); x.lineTo(cx - sw * 10, 52); x.stroke(); x.beginPath(); x.moveTo(cx, 32); x.lineTo(cx + sw * 10, 52); x.stroke(); }
    });
    const driver = { walk: [0, 1, 2, 3].map(k => person('#7c3aed', '#6b5b3e', '#5b21b6', 'walk', k)), carry: [0, 1, 2, 3].map(k => person('#7c3aed', '#6b5b3e', '#5b21b6', 'carry', k)), set: person('#7c3aed', '#6b5b3e', '#5b21b6', 'set', 0), wave: [0, 1].map(k => person('#7c3aed', '#6b5b3e', '#5b21b6', 'wave', k)) };
    const walker = [0, 1, 2, 3].map(k => person('#2e8b57', '#2b3a67', '#8b2e2e', 'walk', k));
    const dog = [0, 1].map(f => mk(48, 30, (x, w, h) => { x.fillStyle = '#8b5a2b'; rr(x, 8, 8, 28, 12, 6, '#8b5a2b'); x.beginPath(); x.arc(38, 9, 7, 0, 7); x.fill(); x.fillStyle = '#5c3a1a'; x.fillRect(40, 2, 4, 7); x.fillStyle = '#111'; x.fillRect(44, 9, 3, 3); x.strokeStyle = '#8b5a2b'; x.lineWidth = 4; x.lineCap = 'round'; for (const [lx, d] of [[12, 1], [18, -1], [28, 1], [33, -1]]) { x.beginPath(); x.moveTo(lx, 18); x.lineTo(lx + (f ? d : -d) * 3, 28); x.stroke(); } x.beginPath(); x.moveTo(8, 12); x.lineTo(2, 4 + f * 3); x.stroke(); }));
    const CARS = [[0.95, 0.3, '#c0392b'], [0.95, 0.3, '#2563eb'], [1.05, 0.32, '#1f7a5c', 'pickup'], [0.95, 0.3, '#e5b830'], [1.6, 0.5, '#b8bcc4', 'truck'], [0.95, 0.3, '#3b3b44']];
    ART = { backdrop, cars: CARS.map(c => car(...c)), carsLeft: CARS.map(c => car(c[0], c[1], c[2], c[3], true)), van: van(false), vanOpen: van(true), driver, walker, dog };
    if (!artLogo) { const im = new Image(); im.onload = () => { artLogo = im; const a = ART; artAsked = false; buildStreetArt(); if (!ART) ART = a; }; im.src = new URL('../assets/mana-pocket-label-logo.png', import.meta.url).href; }
  } catch { ART = null; }
}
const CAR_DIMS = [[0.95, 0.3], [0.95, 0.3], [1.05, 0.32], [0.95, 0.3], [1.6, 0.5], [0.95, 0.3]];
// A sprite's pixel at (u, v) if it covers it: placed at (u0, v0), L x H in cells; flip faces it left.
const sprAt = (S, u, v, u0, v0, L, H, flip) => { if (!S) return null; const fx = (u - u0) / L, fy = (v - v0) / H; if (fx < 0 || fx >= 1 || fy < 0 || fy >= 1) return null; let sx = Math.floor(fx * S.w); if (flip) sx = S.w - 1 - sx; const i = (Math.floor(fy * S.h) * S.w + sx) * 4; return S.d[i + 3] > 128 ? [S.d[i], S.d[i + 1], S.d[i + 2]] : null; };
const personAt = (S, u, v, fx, vf, hf, flip) => sprAt(S, u, v, fx - hf * 0.25, vf - hf, hf * 0.5, hf, flip);
function streetArtPixel(u, v, t, day) {
  const A = ART, night = day === 'night', dim = c => night ? [c[0] * 0.35, c[1] * 0.35, c[2] * 0.45] : c, ph = ((t % STREET_CYCLE) + STREET_CYCLE) % STREET_CYCLE, wf = Math.floor(t * 6) % 2;
  const vanX = ph < 6 ? -9 * (1 - ph / 6) ** 2 : ph < 26 ? 0 : ph < 32 ? 10 * ((ph - 26) / 6) ** 2 : null, parked = ph >= 6 && ph < 26;
  // The driver: out the side door (8), up the driveway with the box (9-15), sets it down (15-16.5), waves (16.5-18), back (18-23).
  if (ph >= 8 && ph < 23.5) {
    const p = ph < 9 ? 0 : ph < 15 ? (ph - 9) / 6 : ph < 18 ? 1 : ph < 23 ? 1 - (ph - 18) / 5 : 0, hf = 0.3 + 0.5 * p, vf = 0.84 + 0.15 * p, fx = 0.1 - 0.25 * p, step = Math.floor(t * 6) % 4;
    const D = A.driver, S = ph < 9 ? D.carry[0] : ph < 15 ? D.carry[step] : ph < 16.5 ? D.set : ph < 18 ? D.wave[Math.floor(t * 4) % 2] : D.walk[step];
    const c = personAt(S, u, v, fx, vf, hf, ph >= 18); if (c) return dim(c);
  }
  if (ph >= 16 && ph < 62 && Math.abs(u + 0.1) < 0.09 && v > 0.93 && v < 0.99) return dim(Math.abs(v - 0.955) < 0.004 ? [232, 211, 168] : [198, 148, 85]); // the box on the driveway
  if (vanX != null) { const c = sprAt(parked && ph > 7.5 && ph < 24 ? A.vanOpen[0] : A.van[wf], u, v, vanX - 0.65, 0.42, 1.3, 0.46, false); if (c) return dim(c); }
  else for (let k = 0; k < 2; k++) { const ci = (k * 3 + 2 + Math.floor((t * 2.6 + k * 11) / 22)) % 6, [L, H] = CAR_DIMS[ci], x = 9 - ((t * 2.6 + k * 11) % 22); const c = sprAt(A.carsLeft[ci][wf], u, v, x, 0.87 - H, L, H, false); if (c) return dim(c); }
  for (let k = 0; k < 3; k++) { const ci = (k * 2 + Math.floor((t * 1.9 + k * 9) / 26)) % 6, [L, H] = CAR_DIMS[ci], x = ((t * 1.9 + k * 9) % 26) - 13; const c = sprAt(A.cars[ci][wf], u, v, x, 0.75 - H * 0.78, L * 0.78, H * 0.78, false); if (c) return dim(c); }
  // A neighbour walking the dog along the far sidewalk.
  { const wx = ((t * 0.4) % 18) - 9, st = Math.floor(t * 5) % 4; let c = personAt(A.walker[st], u, v, wx, 0.645, 0.24, false); if (!c) c = sprAt(A.dog[st % 2], u, v, wx + 0.18, 0.6, 0.2, 0.06, false); if (!c && v > 0.6 && v < 0.62 && u > wx && u < wx + 0.2 && Math.abs(v - (0.6 + (u - wx) * 0.05)) < 0.003) c = [40, 40, 40]; if (c) return dim(c); }
  // The street and our driveway.
  if (v >= 0.87) { const j = ((u * 2) % 1 + 1) % 1; return dim(j < 0.012 ? [128, 126, 120] : [170, 168, 160]); }
  if (v >= 0.855) return dim([200, 198, 190]);
  if (v >= 0.66) { if (Math.abs(v - 0.765) < 0.005 && ((u * 1.5) % 1 + 1) % 1 < 0.5) return dim([235, 205, 70]); return night ? [26, 26, 32] : [((u * 37 | 0) % 5 ? 60 : 66), 60, 66]; }
  if (v >= 0.62) return dim([158, 156, 148]);
  // The houses (the backdrop), the sky behind.
  const bu = ((u % 8) + 8) % 8, b = A.backdrop, bi = (Math.floor(v / 0.62 * b.h) * b.w + Math.floor(bu / 8 * b.w)) * 4;
  if (b.d[bi + 3] > 128) { const c = [b.d[bi], b.d[bi + 1], b.d[bi + 2]]; if (night && c[0] === 120 && c[1] === 170 && c[2] === 210) return (Math.floor(bu * 3) % 3) ? [255, 214, 120] : [30, 34, 50]; if (night && c[0] === 255 && c[1] === 233) return c; return dim(c); }
  const sky = SKY[day] || SKY.day, k = Math.max(0, Math.min(1, v / 0.6));
  if (night && ((Math.floor(u * 9) * 31 + Math.floor(v * 40) * 17) % 37 === 0)) return [240, 240, 210];
  return [0, 1, 2].map(i => sky[0][i] + (sky[1][i] - sky[0][i]) * k);
}
// One pixel of the street through an open garage door: u across (cells, 0 = the middle of this door), v down (0..1).
export function streetPixel(u, v, t, day = 'day') {
  buildStreetArt(); if (ART) return streetArtPixel(u, v, t, day);
  loadStreetLogo();
  const night = day === 'night', sky = SKY[day] || SKY.day, ph = ((t % STREET_CYCLE) + STREET_CYCLE) % STREET_CYCLE;
  // The van's visit: pulls up (0-6 s), parks; the driver walks the box up (9-15), sets it down, walks back (17-22); leaves (26-32).
  const vanX = ph < 6 ? -9 * (1 - ph / 6) ** 2 : ph < 26 ? 0 : ph < 32 ? 10 * ((ph - 26) / 6) ** 2 : null;
  const boxDown = ph >= 16 && ph < 60;
  // Up close first: the driver, and the box on the driveway.
  if (ph >= 8 && ph < 24) {
    const p = ph < 9 ? 0 : ph < 15 ? (ph - 9) / 6 : ph < 17 ? 1 : ph < 22 ? 1 - (ph - 17) / 5 : 0, hf = 0.24 + 0.56 * p, vf = 0.86 + 0.13 * p, fx = 0.55 - 0.35 * p;
    const c = personPixel(u, v, fx, vf, hf, ph < 15 || (ph >= 17 && ph < 22) ? t : 0, [124, 58, 237], ph < 16); if (c) return c;
  }
  if (boxDown && Math.abs(u - 0.32) < 0.13 && v > 0.9 && v < 1) return Math.abs(v - 0.95) < 0.006 ? [150, 110, 60] : [196, 150, 92];
  // The near lane (cars going left, none while the van is in), then the van.
  if (vanX != null) { const c = vanPixel(u - vanX + 0.65, v - 0.42, night); if (c) return c; }
  else for (let k = 0; k < 2; k++) { const x = 9 - ((t * 2.6 + k * 11) % 22), c = carPixel(u - x, v - 0.68, 0.95, 0.19, CAR_COLS[(k * 3 + 1) % 6], night, false); if (c) return c; }
  // The far lane (cars going right).
  for (let k = 0; k < 3; k++) { const x = ((t * 1.9 + k * 9) % 26) - 13, c = carPixel(u - x, v - 0.6, 0.72, 0.15, CAR_COLS[k * 2 % 6], night, true); if (c) return c; }
  // A neighbour on the far sidewalk.
  { const c = personPixel(u, v, ((t * 0.4) % 18) - 9, 0.64, 0.2, t, [46, 140, 90], false); if (c) return c; }
  // The street: sky, houses and trees over the road, the far sidewalk, the road, the curb, our driveway.
  if (v >= 0.87) return ((u * 3) % 1 + 1) % 1 < 0.02 ? [120, 118, 112] : [164, 162, 154];
  if (v >= 0.855) return [196, 194, 186];
  if (v >= 0.66) { if (Math.abs(v - 0.765) < 0.006 && ((u * 1.5) % 1 + 1) % 1 < 0.5) return [230, 200, 60]; return night ? [30, 30, 36] : [58, 58, 64]; }
  if (v >= 0.62) return night ? [70, 70, 72] : [150, 148, 140];
  const hk = Math.floor(u / 2.2), hu = u - hk * 2.2, top = 0.26 + ((hk * 7) % 3 + 3) % 3 * 0.04;
  if (hu > 0.25 && hu < 1.95 && v > top) {
    const wall = [[196, 160, 120], [150, 170, 190], [210, 200, 170], [170, 120, 110]][((hk % 4) + 4) % 4];
    if (v < top + 0.05) return [90, 60, 50]; // the roof's edge
    const wu = (hu - 0.25) % 0.42, row = (v - top - 0.07) % 0.14;
    if (wu > 0.12 && wu < 0.3 && row > 0.02 && row < 0.09 && v < 0.58) return night ? ((hk + Math.floor(hu * 3)) % 3 ? [255, 214, 120] : [30, 34, 50]) : [120, 160, 196];
    return night ? wall.map(c => c * 0.35) : wall;
  }
  if (((hu < 0.25 && hu > -0.1) || hu > 1.95) && v > 0.3) return night ? [16, 30, 18] : [52, 110, 56]; // a tree between houses
  const k = Math.max(0, Math.min(1, v / 0.6)); const c = [0, 1, 2].map(i => sky[0][i] + (sky[1][i] - sky[0][i]) * k);
  if (night && ((Math.floor(u * 9) * 31 + Math.floor(v * 40) * 17) % 37 === 0)) return [240, 240, 210];
  return c;
}
// Make THE GARAGE's side walls open garage doors (runs of 3+ cells along the first stretches of the walk).
// THE 8-BIT SHED's rooms and hallway (2026-12-07): its rooms are poster rooms (MANA POWER, TURBO), and every so often a
// poster on the hallway's bricks -- a fixed pattern, the same every show.
export function addEightBitPosters(map) {
  const g = map.grid, N = GRID, ROOMS = [9, 11, 12, 13, 14, 15, 16], HALL = [1, 2, 3, 4, 7];
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const c = g[y][x]; if (!c || map.zone?.[y * N + x]) continue;
    if (ROOMS.includes(c)) g[y][x] = [32, 30, 33, 32, 31, 33][((x >> 1) + (y >> 1) * 2) % 6];
    else if (HALL.includes(c) && [g[y - 1][x], g[y + 1][x], g[y][x - 1], g[y][x + 1]].includes(0)) { const h = (x * 7 + y * 13) % 9; if (h === 0) g[y][x] = (x + y) % 2 ? 30 : 31; else if (h === 3 || h === 6) g[y][x] = (x + y) % 2 ? 32 : 33; }
  }
}
export function addGarageDoors(map) {
  const L = map.layout, hw = L.hw || 0, N = GRID, g = map.grid, runs = new Map();
  for (const [t0, t1, side] of [[0.03, 0.2, -1], [0.22, 0.42, 1]]) {
    let cur = null;
    const flush = () => { if (cur && cur.cells.length >= 3) { const uc = cur.cells.reduce((a, c) => a + c.us, 0) / cur.cells.length; for (const c of cur.cells) { g[c.y][c.x] = 29; runs.set(c.y * N + c.x, { uc }); map.lights.push({ x: c.x + 0.5 - cur.nx * 0.8, y: c.y + 0.5 - cur.ny * 0.8, win: true }); } } cur = null; };
    for (let t = t0; t <= t1; t += 0.004) {
      const p = poseAt(L, t), cx = Math.floor(p.x), cy = Math.floor(p.y), nx = Math.round(-Math.sin(p.ang)) * side, ny = Math.round(Math.cos(p.ang)) * side, x = cx + nx * (1 + hw), y = cy + ny * (1 + hw), c = g[y]?.[x];
      if (!c || [5, 19, 23, 25, 28].includes(c) || map.zone[y * N + x] || g[y - ny]?.[x - nx] !== 0 || x < 1 || y < 1 || x > N - 2 || y > N - 2) { flush(); continue; }
      if (cur && (cur.nx !== nx || cur.ny !== ny)) flush();
      if (cur?.keys.has(y * N + x)) continue;
      const sd = nx !== 0 ? 0 : 1, flip = sd === 0 ? nx < 0 : ny > 0, U = (sd ? x : y) + 0.5;
      if (!cur) cur = { nx, ny, cells: [], keys: new Set() };
      cur.cells.push({ x, y, us: flip ? -U : U }); cur.keys.add(y * N + x);
    }
    flush();
  }
  map.garage = runs;
  return map;
}

// ── The renderer ──
// w x h: 240 x 96 for the overlay window; tall (180 x 320) for the green-screen background.
// layer 'front' (2026-11-13: "the props look like they're on the screen, not in
// the dungeon, and they move with the camera"): the same hall from the same
// camera, but only the props close in front of you, on a see-through canvas --
// the overlay puts it over the hosts, lined up with the green screen behind them.
export function createShedCrawl(canvas, { w: VW = VIEW_W, h: VH = VIEW_H, fov: FOV = 0.66, layer = '' } = {}) {
  const FG = layer === 'front';
  // One clock for every screen (the green screen and the overlay): the camera's
  // sway and glances, the torches and critters all keep the same time.
  let clockOffset = 0; const shared = () => ((Date.now() + clockOffset) % 3.6e6) / 1000;
  canvas.width = VW; canvas.height = VH;
  const ctx = canvas.getContext('2d'), img = ctx.createImageData(VW, VH), zbuf = new Float32Array(VW);
  // THE BOSS INTRO (2026-12-07): the camera whips round to the boss, pushes in between black bars, then its signature move.
  let introAt = -1e9, introT = 0, camText = '', bigAt = -1e9, headless = false, cam3 = null;
  // STREAM BOOST (2026-12-07: "sometimes I don't see a lot of the particles or lights on Whatnot"): bigger sparks and glows that survive the stream.
  let BOOST = 1.8;
  // THE GARAGE's street: a sale brings the van (its visit starts over), otherwise the street's own clock.
  const streetT = () => { const k = (performance.now() - saleAt) / 1000; return k >= 0 && k < STREET_CYCLE ? k : shared(); };
  // THE DELIVERY (2026-12-07: "make more things trigger in the shed when people buy ... the delivery guy is awesome"):
  // every sale, our Mana Pocket Express courier walks up the hall with the box, sets it down, and walks off; the boxes
  // stay on the floor (the show's sales piling up), the sold book pops up over its box.
  let saleAt = -1e9, courier = null, parcels = [];
  // HOLIDAY HAVOC: the last sale's reaction in this shed (kind, when, the buyer), and the chimney's stockings this floor.
  let hol = null, stockings = [];
  const eveNow = () => isEveAt(Date.now() + clockOffset), holK = () => (hol ? (performance.now() - hol.at) / 1000 / (HOLIDAY_SALE_LEN[hol.kind] || 2) : 9);
  const courierAt = now => {
    if (!courier) return null; const k = (now - courier.at) / 5200; if (k >= 1) { courier = null; return null; }
    const { sx, sy, dx, dy } = courier, f = k < 0.42 ? k / 0.42 : k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
    if (k >= 0.46 && !courier.dropped) { courier.dropped = true; const near = parcels.filter(p => Math.hypot(p.x - dx, p.y - dy) < 0.3).length; parcels.push({ x: dx, y: dy, idx: courier.idx, at: now, stack: near }); if (parcels.length > 16) parcels.shift(); }
    return { x: sx + (dx - sx) * f, y: sy + (dy - sy) * f, back: k >= 0.55, carry: k < 0.46, step: Math.floor((now - courier.at) / 230) % 2, face: Math.atan2(sy - dy, sx - dx) };
  };
  let koAt = -1e9, koUntil = 0, pendingSet = null, arriveAt = -1e9, bossRect = null, lastView = null, hitAt = -1e9, chestBurst = {}, revealed = new Uint8Array(GRID * GRID), lastPose = null, seenPic = null, pics = [], picKinds = [], surf = null, bulbs = [], tick = 0, models = null, bossAnim = null, arenaK = 0, atk = null, crumbleAt = -1e9, first2 = true;
  // The arena's spot: just inside it, from the end of the hall, looking at the boss.
  // KEEP THE MIDDLE CLEAR: in a boss fight the camera turns so the boss stands in the right third (ASIDE radians right
  // of the view's center), wherever the floor put it -- never straight behind the host.
  function asideAng(p, ang) {
    if (asideK < 0.002 || !map.layout.boss) return ang;
    const [bx, by, bw, bh] = map.layout.boss, bx0 = map.layout.bossAt?.[0] ?? bx + bw / 2, by0 = map.layout.bossAt?.[1] ?? by + bh / 2;
    let da = Math.atan2(by0 - p.y, bx0 - p.x) - ASIDE - ang; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    return ang + da * asideK;
  }
  function arenaPose(p, k) {
    if (k < 0.002) return p;
    const r = map.layout.route, [ex, ey] = r[r.length - 1], [bx, by] = map.layout.bossAt, d = Math.hypot(bx - ex - 0.5, by - ey - 0.5) || 1;
    const ax = ex + 0.5 + (bx - ex - 0.5) / d * Math.max(0, d - 2.6), ay = ey + 0.5 + (by - ey - 0.5) / d * Math.max(0, d - 2.6), aang = Math.atan2(by - ay, bx - ax);
    let da = aang - p.ang; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    return { x: p.x + (ax - p.x) * k, y: p.y + (ay - p.y) * k, ang: p.ang + da * k };
  }
  let state = { floor: 1, shed: 'GARDEN SHED', pct: 0, phase: 'floor', battery: 1, fork: '' }, map = buildMap(1), textures = makeTextures(PALETTES['GARDEN SHED']), props = propsFor(map.layout, 1);
  let asideK = 0;
  let first = true, shown = 0, target = 0, look = 0, peek = null, peekUntil = 0, done = new Set(), bossPx = null, raf = 0, last = 0, bob = 0, walking = false, dipAt = -99, fogMix = 0;
  const listeners = { peek: () => {} };
  // Turn to look at chest k and stand there for ms (like a peek).
  function faceChest(k, ms) {
    const c = props?.find(p => p.kind === 'chest' && p.idx === k); if (!c || !map) return;
    const eye = eyePose(map.layout, map.grid, shown); let turn = Math.atan2(c.y - eye.y, c.x - eye.x) - eye.ang;
    while (turn > Math.PI) turn -= 2 * Math.PI; while (turn < -Math.PI) turn += 2 * Math.PI;
    if (state.aside) turn -= Math.sign(turn || 1) * ASIDE; // it opens beside the host, not behind them
    peek = { label: 'A TREASURE CHEST OPENS!', turn: Math.max(-1.2, Math.min(1.2, turn)) }; peekUntil = Date.now() + ms; listeners.peek(peek.label);
  }
  // A chest looks open once it's open AND the walk has reached it.
  const chestOpen = k => !!state.chests?.[k] && (done.has('chest' + k) || shown >= chestStopAt(map.layout, k) - 1e-6);
  const chestLook = k => state.shed === EIGHT_BIT ? (chestOpen(k) ? 'blockopen' : 'block') : HOLIDAY_DEEP[state.shed] ? (chestOpen(k) ? 'giftchestopen' : 'giftchest') : chestOpen(k) ? 'chestopen' : 'chest';
  let clockNow = 0, manual = { yaw: 0, pitch: 0, at: -1e9 }, scoutAt = -1e9, backAt = -1e9, pitchNow = 0, scoutNow = 0;
  function setBoss(sourceCanvas) {
    bossAnim = null;
    if (!sourceCanvas) { bossPx = null; return; }
    // The 3D boss, photographed through its idle animation (live-studio-3d.mjs bakeBoss).
    if (sourceCanvas.frames?.length) { bossAnim = sourceCanvas; bossPx = sourceCanvas.frames[0]; bossFeet = feetOf(sourceCanvas.frames); return; }
    const c = sourceCanvas.getContext('2d'), d = c.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
    bossPx = { w: sourceCanvas.width, h: sourceCanvas.height, data: d.data }; bossFeet = feetOf([bossPx]);
  }
  // THE BOSS STANDS ON THE FLOOR (store, 2026-11-14: "boss needs to be on the floor. It floats now"): the 3D
  // photos have empty space under the feet; the drawing reads only down to the lowest row the boss covers.
  let bossFeet = 1;
  function feetOf(frames) { let low = 0; for (const f of frames) for (let y = f.h - 1; y > low; y--) { let hit = false; for (let x = 0; x < f.w; x++) if (f.data[(y * f.w + x) * 4 + 3] > 128) { hit = true; break; } if (hit) { low = y; break; } } return low ? Math.min(1, (low + 1) / frames[0].h) : 1; }
  function set(next, afterKo = false) {
    // THE BOSS GOES DOWN (2026-11-13: "keep going -- what else does it need?"):
    // the arena holds for the knockout (2.6 s), then you go down to the next floor.
    if (koUntil > performance.now()) { pendingSet = { ...(pendingSet || {}), ...next }; return; }
    if (!afterKo && !first && state.phase === 'boss' && next.floor > state.floor && bossPx && map.layout.arena) { koAt = performance.now(); koUntil = koAt + 2600; pendingSet = next; setTimeout(() => { const n = pendingSet; pendingSet = null; koUntil = 0; if (n) set(n, true); }, 2650); return; }
    // A new floor: you climb down and stand up in the dark, the light comes up.
    if (!first && next.floor > state.floor) arriveAt = performance.now();
    const floorChanged = first || next.floor !== state.floor || next.shed !== state.shed; first = false;
    const forkChanged = (next.fork || '') !== (state.fork || '');
    // A chest that just opened bursts (not one already open when you join).
    if (Array.isArray(state.chests) && next.floor === state.floor) (next.chests || []).forEach((o, k) => { if (o && !state.chests?.[k]) { if (shown >= chestStopAt(map.layout, k) - 1e-6) { chestBurst[k] = performance.now(); faceChest(k, 3200); done.add('chest' + k); } } });
    state = { ...state, ...next };
    if (forkChanged && !floorChanged) { map = buildMap(state.floor, state.fork || ''); if (state.shed === 'THE GARAGE') addGarageDoors(map); if (state.shed === EIGHT_BIT) addEightBitPosters(map); }
    if (floorChanged || forkChanged) revealed = new Uint8Array(GRID * GRID);
    if (floorChanged) { map = buildMap(state.floor, state.fork || ''); if (state.shed === 'THE GARAGE') addGarageDoors(map); if (state.shed === EIGHT_BIT) addEightBitPosters(map); textures = makeTextures(PALETTES[state.shed] || PALETTES['GARDEN SHED']); props = propsFor(map.layout, state.floor, state.shed, eveNow()); shown = 0; done = new Set(); }
    if (floorChanged) { surf = { f: surfaceTex((SURFACES[state.shed] || SURFACES['GARDEN SHED']).f), c: surfaceTex((SURFACES[state.shed] || SURFACES['GARDEN SHED']).c), r: surfaceTex((SURFACES[state.shed] || {}).f === 'carpet' ? 'planks' : 'carpet'), df: surfaceTex(HOLIDAY_DEEP[state.shed]?.f || 'cobble'), dc: surfaceTex(HOLIDAY_DEEP[state.shed]?.c || 'vault') }; if (state.shed === EIGHT_BIT) surf = { ...surf, r: surfaceTex('nesground'), df: surfaceTex('nesstone'), dc: surfaceTex('nessky') }; const ss = sectionSurfaces(state.shed, state.floor); surf.fs = ss.map(x => surfaceTex(x.f)); surf.cs = ss.map(x => surfaceTex(x.c)); }
    bulbs = map.lights || [];
    target = state.phase === 'boss' ? 1 : Math.max(0, Math.min(1, state.pct / 100));
    // Joining partway (or a reload): what's already been walked shows on the map.
    if (floorChanged || forkChanged) for (let t = 0; t <= target; t += 0.004) { const p = poseAt(map.layout, t); for (let y = Math.floor(p.y) - 3; y <= Math.floor(p.y) + 3; y++) for (let x = Math.floor(p.x) - 3; x <= Math.floor(p.x) + 3; x++) if (x >= 0 && y >= 0 && x < GRID && y < GRID && (x + 0.5 - p.x) ** 2 + (y + 0.5 - p.y) ** 2 <= 10) revealed[y * GRID + x] = 1; }
    if (floorChanged) { parcels = []; courier = null; stockings = []; hol = null; }
    if (floorChanged) { shown = target; arenaK = 0; look = 0; if (shown >= (map.layout.split ?? DUNGEON_AT)) done.add('down'); } // a new floor: not still standing in the old arena
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - last < 33) return; // 30 fps (2026-11-12: smoother walking)
    const dt = Math.min(0.2, (now - (last || now)) / 1000); last = now;
    // Walk toward the floor's progress; stop to rummage at the peek spots.
    if (Date.now() < peekUntil) { look += (peek.turn - look) * Math.min(1, dt * 4); walking = false; }
    else {
      // Standing still, the camera never freezes (2026-11-12: "things need to feel
      // animated when we aren't moving"): a slow sway, and every 13 seconds a
      // glance to one side and back.
      const tm = shared(), ph = (tm % 13) / 13, side = Math.floor(tm / 13) % 2 ? 1 : -1;
      const glance = ph > 0.55 && ph < 0.8 ? Math.sin((ph - 0.55) / 0.25 * Math.PI) * 0.42 * side : 0;
      let idle = walking ? 0 : Math.sin(tm * 0.31) * 0.06 + glance;
      // Walking past a room, you turn your head to look in (2026-11-13 polish).
      if (walking) { const pw = eyePose(map.layout, map.grid, shown); for (const [rx0, ry0, rw, rh] of map.layout.rooms || []) { const dx = rx0 + rw / 2 - pw.x, dy = ry0 + rh / 2 - pw.y, dd = Math.hypot(dx, dy); if (dd > 3.4 || dd < 0.6) continue; let da = Math.atan2(dy, dx) - pw.ang; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; if (Math.abs(da) > 0.4 && Math.abs(da) < 2.2) { idle = Math.max(-0.55, Math.min(0.55, da * 0.45)) * (1 - dd / 3.4) * 1.6; break; } } }
      // The host's joystick wins for 3 seconds after it last moved; LOOK BACK
      // turns all the way round and back.
      const held = now - manual.at < 3000, back = (now - backAt) / 2600;
      if (held) idle = manual.yaw * 1.1;
      if (back >= 0 && back < 1) idle = Math.PI * (back < 0.3 ? back / 0.3 : back > 0.72 ? (1 - back) / 0.28 : 1);
      look += (idle - look) * Math.min(1, dt * (held || back < 1 ? 3 : walking ? 4 : 1.6));
      pitchNow += ((held ? manual.pitch : 0) - pitchNow) * Math.min(1, dt * 3);
      // The intro's whip: looking away, then a snap round onto the boss with a little overshoot.
      { const ik = (now - introAt - 1500) / 900; if (ik >= -0.6 && ik < 0) look = 0.45 * Math.min(1, (ik + 0.6) / 0.3); else if (ik >= 0 && ik < 1) { const e = 1 + 2.7 * (ik - 1) ** 3 + 1.7 * (ik - 1) ** 2; look = 0.45 * (1 - e); } }
      // SCOUT AHEAD: the camera runs on around the next corner, waits, and comes back.
      const sc = (now - scoutAt) / 7000, reach = Math.min(0.12, 10 / (map.layout.len || 30));
      scoutNow = sc >= 0 && sc < 1 ? reach * (sc < 0.35 ? Math.sin(sc / 0.35 * Math.PI / 2) : sc > 0.65 ? Math.cos((sc - 0.65) / 0.35 * Math.PI / 2) : 1) : 0;
      walking = shown < target - 0.002;
      if (walking) {
        // Steady footsteps (about 1.6 cells a second) on these long floors, a
        // little quicker to catch up after a big sale.
        const len = map.layout.len || routeLength(map.layout), step = Math.min(target - shown, dt * Math.max(1.6 / len, (target - shown) / 12));
        const split = map.layout.split ?? DUNGEON_AT;
        if (!done.has('down') && shown < split && shown + step >= split) { done.add('down'); dipAt = now; listeners.peek('DOWN THE TRAPDOOR INTO THE DUNGEON…'); }
        const sp = map.layout.secret && state.secret?.broken ? [{ at: map.layout.secret.at, cell: [map.layout.secret.room[0], map.layout.secret.room[1]], label: 'A SECRET VAULT BEHIND THE WALL!' }] : [];
        const hit = [...map.layout.peeks, ...sp].find(p => !done.has(p.at) && shown < p.at && shown + step >= p.at);
        const ck = hit ? -1 : CHEST_T.findIndex((_, k) => { const at = chestStopAt(map.layout, k); return state.chests?.[k] && !done.has('chest' + k) && shown < at && shown + step >= at; });
        if (ck >= 0) { done.add('chest' + ck); shown = chestStopAt(map.layout, ck); chestBurst[ck] = performance.now(); faceChest(ck, 3200); }
        else if (hit) { done.add(hit.at); shown = hit.at; const pose = poseAt(map.layout, shown); let turn = Math.atan2(hit.cell[1] + 0.5 - pose.y, hit.cell[0] + 0.5 - pose.x) - pose.ang; while (turn > Math.PI) turn -= 2 * Math.PI; while (turn < -Math.PI) turn += 2 * Math.PI; peek = { ...hit, turn }; peekUntil = Date.now() + 2600; listeners.peek(hit.label); }
        else shown += step;
      } else if (shown > target) shown = target;
    }
    const scoutWalk = now - scoutAt < 7000 && (now - scoutAt < 2450 || now - scoutAt > 4550); // footsteps out and back
    bob = walking || scoutWalk ? shared() * 9 : bob * 0.9;
    clockNow = now;
    draw();
  }
  function draw() {
    // The eye sits a little behind the walker (when there's room), so the view looks down the hall, not into the wall.
    // A boss up: walk on into the arena and face it.
    arenaK += ((state.phase === 'boss' && map.layout.arena && map.layout.bossAt ? 1 : 0) - arenaK) * 0.04;
    asideK += ((state.aside && state.phase === 'boss' ? 1 : 0) - asideK) * 0.04;
    // KEEP THE MIDDLE CLEAR (2026-12-06: "I'm usually in the center ... I'm blocking a lot of the shit from behind me"):
    // the arena's camera looks a little past the boss, so it stands in the right third, not behind the host.
    const pose = arenaPose(eyePose(map.layout, map.grid, Math.min(0.99, shown + scoutNow)), arenaK), ang = asideAng(pose, pose.ang + look), introK = (clockNow - introAt) / 5200, fov = FOV * (introK >= 0.48 && introK < 1 ? 1 - 0.24 * Math.min(1, (introK - 0.48) / 0.1, (1 - introK) / 0.15) : 1), batt = (0.25 + 0.75 * Math.max(0, Math.min(1, state.battery ?? 1))) * (map.layout.hw ? momentDim(state.shed, shared()) : 1);
    const dirX = Math.cos(ang), dirY = Math.sin(ang), planeX = -dirY * fov, planeY = dirX * fov;
    const tm = shared(), N = GRID, zone = map.zone;
    // BOSS ATTACKS in the arena (2026-11-12): 3.6 seconds each, all show.
    const atkA = atk ? (clockNow - atk.at) / 3600 : -1, atkOn = atkA >= 0 && atkA < 1, mv = atkOn ? atk.move : '';
    const env = atkOn ? Math.min(1, atkA / 0.15, (1 - atkA) / 0.2) : 0; // in, hold, out
    const lunge = mv === 'chomp' || mv === 'snatch' ? Math.max(0, Math.sin(Math.min(1, atkA / 0.7) * Math.PI)) * (mv === 'chomp' ? 0.75 : 0.6) : 0;
    const atkShake = !atkOn ? 0 : (mv === 'chomp' ? Math.sin(tm * 47) * lunge * VH * 0.05 : mv === 'trash' ? Math.sin(tm * 41) * env * VH * 0.025 : mv === 'fire' || mv === 'barrage' ? Math.sin(tm * 33) * env * VH * 0.01 : mv === 'smash' && atkA > 0.4 && atkA < 0.75 ? Math.sin(tm * 61) * (1 - (atkA - 0.4) / 0.35) * VH * 0.07 : mv === 'saber' ? Math.sin(tm * 29) * env * VH * 0.006 : 0);
    // SMASH: up into a leap, then down onto the floor at 0.4.
    const hop = mv === 'smash' ? (atkA < 0.32 ? Math.sin(atkA / 0.32 * Math.PI / 2) * 0.45 : atkA < 0.4 ? 0.45 * (1 - (atkA - 0.32) / 0.08) : 0) : 0;
    if (atk && atkA >= 1) atk = null;
    // Breathing while standing; a dip as you climb down the trapdoor.
    const dip = (clockNow - dipAt) / 1600, breathe = walking ? 0 : Math.sin(tm * 1.3) * VH * 0.006;
    const pal0 = PALETTES[state.shed] || PALETTES['GARDEN SHED'], data = img.data, horizon = (VH >> 1) + Math.round(Math.sin(bob) * 1.5 + breathe + pitchNow * VH * 0.28 + atkShake + (clockNow - arriveAt < 1500 ? -((1 - (clockNow - arriveAt) / 1500) ** 2) * VH * 0.22 : 0) + (clockNow - koAt < 700 ? Math.sin(tm * 53) * (1 - (clockNow - koAt) / 700) * VH * 0.05 : 0) + (clockNow - hitAt < 420 ? Math.sin(tm * 61) * (1 - (clockNow - hitAt) / 420) * VH * 0.03 : 0) + (clockNow - crumbleAt < 1400 ? Math.sin(tm * 43) * (1 - (clockNow - crumbleAt) / 1400) * VH * 0.04 : 0) + (state.phase === 'boss' ? Math.sin(tm * 37) * Math.max(0, Math.sin(tm * 0.9)) ** 3 * VH * 0.02 : 0) + (dip > 0 && dip < 1 ? Math.sin(dip * Math.PI) * VH * 0.12 : 0));
    // Down in the dungeon the fog turns colder and darker.
    const inDeep = zone ? zone[Math.floor(pose.y) * N + Math.floor(pose.x)] : 0; fogMix += ((inDeep ? 1 : 0) - fogMix) * 0.05;
    const pal = { ...pal0, fog: pal0.fog.map((c, k) => Math.round(c * (1 - fogMix) + [4, 3, 8][k] * fogMix)) };
    const boss = state.phase === 'boss', rooms = map.layout.rooms || [];
    // THE MINI-MAP (2026-11-12): it fills in as you walk -- what's within 3 cells of you.
    lastPose = pose;
    for (let y = Math.max(0, Math.floor(pose.y) - 3); y <= Math.min(N - 1, Math.floor(pose.y) + 3); y++) for (let x = Math.max(0, Math.floor(pose.x) - 3); x <= Math.min(N - 1, Math.floor(pose.x) + 3); x++) if ((x + 0.5 - pose.x) ** 2 + (y + 0.5 - pose.y) ** 2 <= 10) revealed[y * N + x] = 1;
    // THE GARAGE IN 3D (2026-12-07): the 3D scene draws this floor; the crawl only walks it and hands over its camera.
    if (headless) { cam3 = { x: pose.x, y: pose.y, ang, prog: shown, fov: fov / FOV, shift: (horizon - (VH >> 1)) / VH, boss, atk: mv, atkA, hop: typeof hop === 'number' ? hop : 0, lunge, koT: (clockNow - koAt) / 2600, hitT: (clockNow - hitAt) / 220, bigT: (clockNow - bigAt) / 3400, introK, arriveT: (clockNow - arriveAt) / 1500, bossAt: map.layout.bossAt || (map.layout.boss ? [map.layout.boss[0] + map.layout.boss[2] / 2, map.layout.boss[1] + map.layout.boss[3] / 2] : null), arena: !!map.layout.arena, streetT: streetT(), saleT: (clockNow - saleAt) / 700, boost: BOOST }; return; }
    // The cracked wall: how far chat has smashed it (0-3), and once it's open, rubble and dust.
    const sec = map.layout.secret, crackSt = state.secret ? (state.secret.broken ? 3 : Math.min(3, Math.floor((state.secret.frac || 0) * 3) + ((state.secret.frac || 0) > 0 ? 1 : 0))) : 0;
    if (sec && state.secret?.broken && map.grid[sec.wall[1]][sec.wall[0]]) { map.grid[sec.wall[1]][sec.wall[0]] = 0; if (!first2) crumbleAt = clockNow; }
    first2 = false;
    // Daylight through the windows, the sky in them, the weather out there.
    const day = state.day || 'day', wth = state.weather || 'clear', sky = SKY[day] || SKY.day, sunF = { morning: 0.9, day: 1.1, sunset: 0.6, night: 0 }[day] ?? 1;
    const flash = wth === 'storm' && tm % 11 < 0.14;
    if (bossAnim) bossPx = bossAnim.frames[Math.floor(tm * 8) % bossAnim.frames.length];
    // The lights near you, each flickering: bulbs buzz and now and then dip;
    // torches dance. (A fixed rhythm per light -- no chance, the same everywhere.)
    const near = [];
    for (let k = 0; k < bulbs.length; k++) { const b = bulbs[k]; if ((b.x - pose.x) ** 2 + (b.y - pose.y) ** 2 > 81) continue;
      if (b.win) { if (sunF > 0 || flash) near.push({ ...b, f: flash ? 1.6 : sunF * (wth === 'clear' ? 1 : 0.7) }); continue; }
      const f = b.torch ? 0.78 + 0.14 * Math.sin(tm * 9 + k * 1.7) + 0.08 * Math.sin(tm * 23 + k * 3.1) : ((Math.floor(tm * 4) + k * 13) % 53 === 0 ? 0.3 : 0.93 + 0.07 * Math.sin(tm * 3 + k));
      // A boss up: the arena's torches roar.
      near.push({ x: b.x, y: b.y, torch: b.torch, f: f * (b.torch ? (boss && b.arena ? 1.6 + 0.3 * Math.sin(tm * 13 + k) : 1.15) : 0.9) }); }
    // Each locked long box's padlock glows a little.
    for (const pr of props) if (pr.kind === 'lockbox' && !state.boxes?.[pr.idx] && (pr.x - pose.x) ** 2 + (pr.y - pose.y) ** 2 < 64) near.push({ x: pr.x, y: pr.y, torch: true, f: 0.55 + 0.15 * Math.sin(tm * 3 + pr.idx) });
    // Each chest glows: a warm gold pool of light around it, brighter while it's shut.
    for (const pr of props) if (pr.kind === 'chest' && (pr.x - pose.x) ** 2 + (pr.y - pose.y) ** 2 < 100) near.push({ x: pr.x, y: pr.y, torch: true, f: state.chests?.[pr.idx] ? 0.7 : 1.3 + 0.3 * Math.sin(tm * 2.4 + pr.idx) });
    let litO = 0;
    // Floor and ceiling, textured (floor casting): each row is a distance;
    // lit by the flashlight and the bulbs, fading into the shed's fog.
    const bulbLight = (wx, wy) => { let l = 0, o = 0; for (let k = 0; k < near.length; k++) { const b = near[k], v = b.f / (1 + ((wx - b.x) ** 2 + (wy - b.y) ** 2) * 1.6); l += v; if (b.torch) o += v; } litO = o; return l; };
    const rx0 = dirX - planeX, ry0 = dirY - planeY, rx1 = dirX + planeX, ry1 = dirY + planeY, posZ = 0.5 * VH;
    if (FG) data.fill(0); else for (let y = 0; y < VH; y++) {
      const floorRow = y > horizon, p = floorRow ? y - horizon : horizon - y;
      if (p <= 0 || !surf) { for (let x = 0; x < VW; x++) { const i = (y * VW + x) * 4; data[i] = pal.fog[0]; data[i + 1] = pal.fog[1]; data[i + 2] = pal.fog[2]; data[i + 3] = 255; } continue; }
      const rowDist = posZ / p, stepX = rowDist * (rx1 - rx0) / VW, stepY = rowDist * (ry1 - ry0) / VW, tRow = floorRow ? surf.f : surf.c;
      let fx = pose.x + rowDist * rx0, fy = pose.y + rowDist * ry0;
      const base = Math.min(1, 1.7 / (1 + rowDist * 0.5)) * batt * (floorRow ? 1 : 0.7);
      for (let x = 0; x < VW; x++, fx += stepX, fy += stepY) {
        const tx = (Math.floor(fx * T) % T + T) % T, ty = (Math.floor(fy * T) % T + T) % T, ti = (ty * T + tx) * 3, i = (y * VW + x) * 4;
        // A rug down in each room.
        const deep = zone && zone[(fy | 0) * N + (fx | 0)];
        const t = deep ? (floorRow ? surf.df : surf.dc) : floorRow && rooms.length && rooms.some(([ax, ay, aw, ah]) => fx >= ax + 0.2 && fx < ax + aw - 0.2 && fy >= ay + 0.2 && fy < ay + ah - 0.2) ? surf.r : (map.sect && surf.fs ? (floorRow ? surf.fs : surf.cs)[map.sect[(fy | 0) * N + (fx | 0)]] || tRow : tRow);
        // Contact shadow: the floor and ceiling darken where they meet a wall.
        const cx = fx | 0, cy = fy | 0, ex = fx - cx, ey = fy - cy, g = map.grid;
        let edge = 1; if (g[cy]?.[cx - 1]) edge = Math.min(edge, ex); if (g[cy]?.[cx + 1]) edge = Math.min(edge, 1 - ex); if (g[cy - 1]?.[cx]) edge = Math.min(edge, ey); if (g[cy + 1]?.[cx]) edge = Math.min(edge, 1 - ey);
        const ao = 0.55 + 0.45 * Math.min(1, edge * 3.2);
        const l = Math.min(1.25, base * (deep ? 0.75 : 1) * (1 - Math.abs(2 * x / VW - 1) * 0.3) * ao + bulbLight(fx, fy) * 0.55 * (0.6 + 0.4 * ao)), fog = Math.max(0, Math.min(1, l)), o = litO * 0.5;
        // The dungeon's floor is wet: torchlight glints off it.
        const sheen = deep && floorRow && litO > 0.25 ? (litO - 0.25) ** 2 * (0.55 + 0.45 * Math.sin(fx * 9.1 + fy * 6.3 + tm * 1.7)) * 120 : 0;
        data[i] = t[ti] * l * (1 + o * 0.5) + pal.fog[0] * (1 - fog) + sheen; data[i + 1] = t[ti + 1] * l * (0.96 + o * 0.08) + pal.fog[1] * (1 - fog) + sheen * 0.8; data[i + 2] = t[ti + 2] * l * (0.88 - o * 0.3) + pal.fog[2] * (1 - fog) + sheen * 0.55; data[i + 3] = 255;
      }
    }
    let nearPic = null; // the item photo nearest the middle of the view, close by
    // Out of the window: the sky's colour for the time of day, a tree line at
    // the bottom, and the weather -- rain streaks, snow, leaves, lightning, stars.
    const windowSky = (tx, ty, wx, x) => {
      const v = (ty - 6) / 16, c = [0, 1, 2].map(k => sky[0][k] + (sky[1][k] - sky[0][k]) * v);
      if (flash) return [235, 235, 255];
      if (ty >= 18 && (ty >= 20 || (tx * 7 + Math.floor(wx * 9)) % 3)) return day === 'night' ? [6, 10, 12] : [30, 62, 34];
      if (day === 'night' && (tx * 31 + ty * 17) % 23 === 0 && wth !== 'storm' && wth !== 'rain') return [240, 240, 210];
      const g = tx + Math.floor(wx * 4) * 5;
      if ((wth === 'rain' || wth === 'storm') && ((g + Math.floor(ty * 0.5 + tm * 30)) % 6 === 0)) return [c[0] * 0.6 + 90, c[1] * 0.6 + 100, c[2] * 0.6 + 120];
      if (wth === 'snow' && (g * 13 + Math.floor(ty - tm * 8 + Math.sin(tm + g) * 2) * 7) % 11 === 0) return [250, 250, 255];
      if (wth === 'leaves' && (g * 5 + Math.floor(ty - tm * 5) * 3 + Math.floor(tm * 3)) % 17 === 0) return [[214, 110, 30], [180, 60, 24], [230, 170, 40]][g % 3];
      return wth === 'rain' || wth === 'storm' ? c.map(v2 => v2 * 0.62) : c;
    };
    // A torch's flame: taller and shorter, swaying, white-hot in the middle,
    // red at the edges, an ember now and then. Each torch on its own rhythm.
    const torchFlame = (tx, ty, sx) => {
      const ph = Math.floor(sx / 7) * 1.7, H = 10 + 2.2 * Math.sin(tm * 11 + ph) + Math.sin(tm * 23 + ph * 2), rel = (16 - ty) / H;
      if (rel < 0 || rel > 1.25) return null;
      if (rel > 1) { const e = (Math.floor(tm * 6 + ph) % 5 === 0) && Math.abs(tx + 0.5 - (16 + Math.sin(tm * 5 + ph) * 2)) < 0.6 && Math.abs(rel - 1.05 - ((tm * 2 + ph) % 0.2)) < 0.06; return e ? [255, 200, 90] : null; }
      const c = 16 + Math.sin(tm * 7 + ty * 0.6 + ph) * rel * 1.6, hw = 3.3 * Math.pow(1 - rel, 0.7) * (1 + 0.15 * Math.sin(tm * 17 + ty + ph)) + 0.3, d = Math.abs(tx + 0.5 - c) / hw;
      if (d > 1) return null;
      return d < 0.35 && rel < 0.6 ? [255, 250, 210] : d < 0.7 ? [255, 190 - rel * 70, 50] : [235, 80 + (1 - rel) * 40, 20];
    };
    // Walls: one ray per column (DDA).
    for (let x = 0; x < VW; x++) {
      const cam = 2 * x / VW - 1, rx = dirX + planeX * cam, ry = dirY + planeY * cam;
      let mx = Math.floor(pose.x), my = Math.floor(pose.y);
      const ddx = Math.abs(1 / rx), ddy = Math.abs(1 / ry), sx = rx < 0 ? -1 : 1, sy = ry < 0 ? -1 : 1;
      let sdx = rx < 0 ? (pose.x - mx) * ddx : (mx + 1 - pose.x) * ddx, sdy = ry < 0 ? (pose.y - my) * ddy : (my + 1 - pose.y) * ddy, side = 0, cell = 0;
      for (let g = 0; g < 128 && !cell; g++) { if (sdx < sdy) { sdx += ddx; mx += sx; side = 0; } else { sdy += ddy; my += sy; side = 1; } cell = map.grid[my]?.[mx] ?? 1; }
      const dist = Math.max(0.05, side ? sdy - ddy : sdx - ddx); zbuf[x] = dist; if (FG) continue;
      const h = Math.floor(VH / dist), top = Math.max(0, horizon - (h >> 1)), bot = Math.min(VH - 1, horizon + (h >> 1));
      let wx = side ? pose.x + dist * rx : pose.y + dist * ry; wx -= Math.floor(wx);
      // Flip on the walls seen from the other side, so signs read the right way.
      const flip = (!side && rx < 0) || (side && ry > 0);
      // A photo wall: the store's item, framed; without photos, the wall's own texture.
      const pic = cell >= 1000 && pics.length ? pics[Math.floor((cell - 1000) / 100) % pics.length] || null : null;
      const tw = pic ? PIC_W : T, th = pic ? PIC_H : T;
      let tx = Math.floor(wx * tw); if (flip) tx = tw - 1 - tx;
      if (pic && dist < 2.8 && Math.abs(cam) < 0.45 && (!nearPic || dist < nearPic.d)) nearPic = { i: Math.floor((cell - 1000) / 100) % pics.length, d: dist };
      const t = pic || textures[cell >= 1000 ? cell % 100 : cell] || textures[1], tb = pic && NICHE.has(cell % 100) ? textures[cell % 100] : null;
      // Flashlight + fog: bright in the middle and close, dark at the edges and far.
      const light0 = Math.min(1.2, Math.max(0.1, Math.min(1, 2 / (1 + dist * 0.42)) * (1 - Math.abs(cam) * 0.35) * (side ? 0.8 : 1) * batt) + bulbLight(pose.x + dist * rx, pose.y + dist * ry) * 0.4), wo = Math.min(1, litO * 0.6);
      const deepW = zone && zone[my * N + mx], dec = pic ? null : decalFor(mx, my, side, cell, deepW);
      // Doorways and openings: where this wall ends, a wooden jamb in the shed, a stone arch edge below.
      const g2 = map.grid, alongA = side ? g2[my]?.[mx - 1] === 0 : g2[my - 1]?.[mx] === 0, alongB = side ? g2[my]?.[mx + 1] === 0 : g2[my + 1]?.[mx] === 0, fw = wx;
      const jamb = !pic && ((alongA && fw < 0.11) || (alongB && fw > 0.89)) ? (deepW ? [128, 122, 136] : [104, 66, 34]) : null, jambEdge = jamb && ((alongA && fw < 0.03) || (alongB && fw > 0.97));
      for (let y = top; y <= bot; y++) {
        const ty = Math.min(th - 1, Math.floor((y - horizon + (h >> 1)) * th / h)), ti = (ty * tw + tx) * 3, i = (y * VW + x) * 4;
        const vy = (y - horizon + (h >> 1)) / h, wao = 0.62 + 0.38 * Math.min(1, Math.min(vy, 1 - vy) * 5.5), light = light0 * wao;
        if (tb) { const u = tx / tw, v = ty / th; if (u < 0.09 || u > 0.91 || v < 0.06 || v > 0.95) { const bi = (Math.min(T - 1, (v * T) | 0) * T + Math.min(T - 1, (u * T) | 0)) * 3; data[i] = tb[bi] * light + pal.fog[0] * (1 - light); data[i + 1] = tb[bi + 1] * light + pal.fog[1] * (1 - light); data[i + 2] = tb[bi + 2] * light + pal.fog[2] * (1 - light); continue; } if (u < 0.11 || u > 0.89 || v < 0.08 || v > 0.93) { data[i] = 16 * light; data[i + 1] = 12 * light; data[i + 2] = 10 * light; continue; } }
        if (pic) { const pl = Math.max(0.85, Math.min(1.1, light)); data[i] = t[ti] * pl; data[i + 1] = t[ti + 1] * pl; data[i + 2] = t[ti + 2] * pl; continue; }
        // A torch: its flame dances (2026-11-12: "are the torches animated?").
        if (cell === 19 && tx >= 9 && tx <= 22 && ty >= 1 && ty <= 16) { const fc = torchFlame(tx, ty, x); if (fc) { data[i] = fc[0]; data[i + 1] = fc[1]; data[i + 2] = fc[2]; continue; } if (ty <= 15) { const si = (ty * T + tx) * 3, st = textures[17]; data[i] = st[si] * light + pal.fog[0] * (1 - light); data[i + 1] = st[si + 1] * light + pal.fog[1] * (1 - light); data[i + 2] = st[si + 2] * light + pal.fog[2] * (1 - light); continue; } }
        if (cell === 25 && crackSt && T === tw) { const c = CRACK[ty * 32 + tx]; if (c && c <= crackSt) { const leak = crackSt >= 3 && Math.abs(tx - 16) + Math.abs(ty - 15) < 9; data[i] = leak ? 255 : 14; data[i + 1] = leak ? 196 : 10; data[i + 2] = leak ? 70 : 12; continue; } }
        if (cell === 29 && t[ti] === 255 && t[ti + 1] === 0 && t[ti + 2] === 255) { const run = map.garage?.get(my * N + mx), U = (side ? mx : my) + wx, c = streetPixel((flip ? -U : U) - (run ? run.uc : 0), vy, streetT(), day); data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; continue; }
        if (cell === 24 && t[ti] === 255 && t[ti + 1] === 0 && t[ti + 2] === 255) { const c = windowSky(tx, ty, wx, x); data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; continue; }
        let r0 = t[ti], g0 = t[ti + 1], b0 = t[ti + 2];
        if (dec && tw === T) { const di = (ty * 32 + tx) * 4, da = dec[di + 3] / 255; if (da) { r0 += (dec[di] - r0) * da; g0 += (dec[di + 1] - g0) * da; b0 += (dec[di + 2] - b0) * da; } }
        if (jamb) { const k = jambEdge ? 0.55 : 1; r0 = jamb[0] * k; g0 = jamb[1] * k; b0 = jamb[2] * k; }
        data[i] = r0 * light * (1 + wo * 0.5) + pal.fog[0] * (1 - light); data[i + 1] = g0 * light * (1 + wo * 0.05) + pal.fog[1] * (1 - light); data[i + 2] = b0 * light * (1 - wo * 0.3) + pal.fog[2] * (1 - light);
      }
    }
    // Props and the boss: sprites, farthest first, hidden behind walls.
    const list = props.map(p => ({ ...p }));
    // Critters on their rounds (fixed paths and timings): rats dart along the
    // walls, bats circle in the dungeon, spiders bob on their threads.
    const R = map.layout.route, split = map.layout.split ?? DUNGEON_AT, total = map.layout.len || 1, life = lifeFor(state.shed); let acc = 0;
    for (let i = 1; i < R.length; i++) {
      const [x0, y0] = R[i - 1], [x1, y1] = R[i], len = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / len, uy = (y1 - y0) / len, mid = (acc + len / 2) / total; acc += len;
      if (Math.abs((x0 + x1) / 2 - pose.x) + Math.abs((y0 + y1) / 2 - pose.y) > 16) continue;
      const cyc = (tm / 11 + i * 0.37) % 1;
      // A rat runs along the bottom of the wall, stops halfway to sniff, runs on.
      if (i % 2 && cyc < 0.35) { const f = cyc / 0.35, fwd = i % 4 === 1, ff = f < 0.4 ? f / 0.4 * 0.45 : f < 0.62 ? 0.45 : 0.45 + (f - 0.62) / 0.38 * 0.55, sniff = f >= 0.4 && f < 0.62, a = fwd ? ff : 1 - ff; list.push({ x: x0 + 0.5 + ux * len * a - uy * 0.42, y: y0 + 0.5 + uy * len * a + ux * 0.42, kind: (tm * (sniff ? 3 : 8) | 0) % 2 ? life.wall[0] : life.wall[1], face: Math.atan2(fwd ? uy : -uy, fwd ? ux : -ux) }); }
      if (mid > split && i % 2 === 0) { const cx = x0 + 0.5 + ux * len / 2, cy = y0 + 0.5 + uy * len / 2, a = tm * 1.3 + i; list.push({ x: cx + Math.cos(a) * 0.7, y: cy + Math.sin(tm * 1.7 + i) * 0.45, kind: (tm * 9 | 0) % 2 ? life.deep[0] : life.deep[1], lift: (models && life === CLASSIC_LIFE ? 0.3 : 0.62) + Math.sin(tm * 2.3 + i) * 0.08, face: a + Math.PI / 2 }); }
      // A spider lets itself down on its thread, hangs there, climbs back up.
      if (mid <= split && RESIDENTS[state.shed]) for (let a = 1.5, n = 0; a < len - 0.5; a += 3.2, n++) if ((i + n) % 2 === 0) list.push(...residentsAt(RESIDENTS[state.shed], x0 + 0.5 + ux * a, y0 + 0.5 + uy * a, ux, uy, i * 5 + n, tm));
      if (i % 3 === 0) for (let n = 0; n < (life.how === 'thread' ? 1 : 3); n++) { const a = n ? Math.min(len - 0.3, n * len / 3) : 0, sd = life.how === 'thread' ? 0.3 : (n % 2 ? -0.32 : 0.32); list.push(hangAt(life, x0 + 0.5 + ux * a - uy * sd, y0 + 0.5 + uy * a + ux * sd, i, n, tm, !!models)); }
    }
    // Every 23 seconds a bat (or the shed's own: a toy plane, a snowball, a lump of coal...) swoops down the hall, straight at you and over your head (in front of the hosts).
    { const sw = (tm % 23) / 2.2; if (sw < 1 && fogMix > 0.3) { const fx0 = Math.cos(pose.ang), fy0 = Math.sin(pose.ang), d = 3.2 - sw * 3.6, sd = Math.sin(sw * Math.PI * 1.5) * 0.35;
      list.push({ x: pose.x + fx0 * d - fy0 * sd, y: pose.y + fy0 * d + fx0 * sd, kind: (tm * 14 | 0) % 2 ? life.swoop[0] : life.swoop[1], swoop: true, lift: 0.18 + sw * 0.5, face: pose.ang + Math.PI }); } }
    // THE RACERS (store, 2026-12-09): three little go-karts lapping the floor, all day, on the clock.
    if (KART_SHEDS.has(state.shed) && !boss) for (const k of kartsAt(map.layout, tm)) list.push(k);
    // BACKGROUND MOMENTS (store, 2026-12-06: "Its hard to do a chest every 3 mins ... we just need more engaging shit"):
    // next week's wide sheds play one every 40 seconds, in turn (a fixed clock -- nothing by chance), out ahead in the
    // hall: a raccoon dashing across with a comic, the shed cat, a ghost, the lights going out, and each shed's own.
    if (map.layout.hw && !boss) { const m = momentAt(state.shed, tm); if (m) { const fx0 = Math.cos(pose.ang), fy0 = Math.sin(pose.ang), lx = -fy0, ly = fx0, open = (x, y) => map.grid[Math.floor(y)]?.[Math.floor(x)] === 0;
      let d = 2.8; while (d > 1.4 && !open(pose.x + fx0 * d, pose.y + fy0 * d)) d -= 0.4;
      const at = (dd, sd, kind, extra = {}) => { const x = pose.x + fx0 * dd + lx * sd, y = pose.y + fy0 * dd + ly * sd; if (open(x, y)) list.push({ x, y, kind, moment: true, face: Math.atan2(ly, lx) * (sd < 0 ? 1 : -1), ...extra }); };
      const f = m.f, cross = -1.35 + 2.7 * f;
      if (m.kind === 'raccoon') { at(d, cross, 'raccoon'); at(d - 0.05, cross + 0.18, 'comics', { lift: 0.08, scale: 0.4 }); }
      else if (m.kind === 'parade') for (let k = 0; k < 3; k++) at(d + k * 0.15, cross - k * 0.45, 'raccoon');
      else if (m.kind === 'cat') at(d, 1.35 - 2.7 * f, 'cat');
      else if (m.kind === 'elf') { at(d, cross, (tm * 8 | 0) % 2 ? 'elf' : 'elf2'); at(d - 0.05, cross + 0.2, 'comics', { lift: 0.14, scale: 0.4 }); }
      else if (m.kind === 'march') { const who = MARCHERS[state.shed] || 'toysoldier'; for (let k = 0; k < 4; k++) at(d + (k % 2) * 0.15, -1.5 + 3.4 * f - k * 0.38, (tm * 5 + k | 0) % 2 ? who : who + '2'); }
      else if (m.kind === 'skate') at(d + 0.1, 1.6 - 3.2 * f, 'skater', { lift: Math.abs(Math.sin(f * 14)) * 0.03 });
      else if (m.kind === 'forklift') at(d + 0.2, -1.5 + 3 * f, 'forklift');
      else if (m.kind === 'resurfacer') at(d + 0.2, 1.6 - 3.2 * f, 'resurfacer');
      else if (m.kind === 'crumble') { if (f > 0.25) at(d - 0.3, -1.4 + 3 * (f - 0.25) / 0.75 * 1.0, (tm * 8 | 0) % 2 ? 'gingerman' : 'gingerman2'); }
      else if (m.kind === 'jam') for (let k = 0; k < 6; k++) { const ph = f * 1.6 - k * 0.12; if (ph > 0 && ph < 1) at(d + (k % 2) * 0.25, -1.4 + 2.8 * ph, k % 2 ? 'present2' : 'present', { lift: Math.abs(Math.sin(ph * 9)) * 0.06 }); }
      else if (m.kind === 'duck') { at(d, cross, 'duck'); at(d + 0.1, cross - 0.3, 'duck'); }
      else if (m.kind === 'ghost') at(d, Math.sin(f * Math.PI * 2) * 0.9, 'ghost', { lift: 0.25 + Math.sin(f * 9) * 0.05 });
      else if (m.kind === 'snowball') at(Math.max(0.5, d * (1 - f)), 0.2, 'snowball', { lift: 0.35 + Math.sin(f * Math.PI) * 0.2, swoop: true }); } }
    // A sale in the ice rink: a skater zooms across ahead of you with the book.
    if (hol?.kind === 'skater' && holK() < 1) { const k = holK(), fx0 = Math.cos(pose.ang), fy0 = Math.sin(pose.ang), sd = 1.6 - 3.2 * k, d = 2.1; const x = pose.x + fx0 * d - fy0 * sd, y = pose.y + fy0 * d + fx0 * sd; if (map.grid[Math.floor(y)]?.[Math.floor(x)] === 0) list.push({ x, y, kind: 'skater', moment: true, face: 0, lift: Math.abs(Math.sin(k * 14)) * 0.03 }); }
    // THE BIG SALE's boxes, out ahead: they drop in, shake, then burst (3.4 s).
    { const bt = (clockNow - bigAt) / 3400; if (bt >= 0 && bt < 0.32) { const fx0 = Math.cos(pose.ang), fy0 = Math.sin(pose.ang), drop = Math.max(0, 1 - bt / 0.08), shk = bt > 0.12 ? Math.sin(tm * 60) * 0.03 : 0; for (let k = -1; k <= 1; k++) list.push({ x: pose.x + fx0 * (1.9 + Math.abs(k) * 0.2) - fy0 * (k * 0.55 + shk), y: pose.y + fy0 * (1.9 + Math.abs(k) * 0.2) + fx0 * (k * 0.55 + shk), kind: 'cardbox', moment: true, lift: drop * 0.8 }); } }
    // What came out: an opened long box's item hovers over it; the vault's over its pedestal.
    for (const pr of props) {
      if (pr.kind === 'lockbox' && state.boxes?.[pr.idx]) list.push({ x: pr.x, y: pr.y, kind: 'pic', float: true, idx: 970 + pr.idx, lift: 0.32 + Math.sin(tm * 2 + pr.idx) * 0.03 });
      if (pr.kind === 'pedestal' && state.secret?.broken) list.push({ x: pr.x, y: pr.y, kind: 'pic', float: true, idx: 990, lift: 0.62 + Math.sin(tm * 1.6) * 0.04 });
    }
    // The delivery: the courier (two steps, the box in his arms, then walking off), the boxes left, the sold book over the new one.
    { const cu = courierAt(clockNow); if (cu) list.push({ x: cu.x, y: cu.y, kind: cu.back ? (cu.step ? 'courierback' : 'courierback2') : cu.carry ? (cu.step ? 'courier' : 'courier2') : 'courierback', moment: true, face: cu.face, lift: cu.step ? 0.01 : 0 });
      for (const p of parcels) { const fall = p.kind === 'comics' || p.kind === 'present' || p.kind === 'present2' || p.kind === 'cookietray' ? Math.max(0, 1 - (clockNow - p.at) / 400) : 0; list.push({ x: p.x, y: p.y, kind: p.kind || 'parcel', moment: true, scale: p.kind === 'comics' ? 0.55 : undefined, lift: p.stack * 0.11 + fall * fall * 0.6 }); const pk = (clockNow - p.at) / 4500; if (pk >= 0 && pk < 1 && p.idx >= 0 && pics.length) list.push({ x: p.x, y: p.y, kind: 'pic', float: true, moment: true, idx: p.idx, lift: 0.3 + p.stack * 0.11 + Math.min(1, pk * 5) * 0.12 + Math.sin(tm * 3) * 0.02 }); } }
    if (state.merchant) { const mp = eyePose(map.layout, map.grid, Math.min(0.99, shown + 1.8 / (map.layout.len || 30))); list.push({ x: mp.x, y: mp.y, kind: 'merchant', idx: 960, face: mp.ang + Math.PI, lift: Math.sin(tm * 2) * 0.01 }); near.push({ x: mp.x, y: mp.y, torch: true, f: 0.9 + 0.1 * Math.sin(tm * 7) }); }
    // The boss holds up one of the store's items (2026-11-12: "boss taunts with your products").
    if (boss && bossPx && state.bossItem >= 0 && pics.length) { const [bx, by, bw, bh] = map.layout.boss, bx0 = map.layout.bossAt?.[0] ?? bx + bw / 2, by0 = map.layout.bossAt?.[1] ?? by + bh / 2, k = 0.55; list.push({ x: bx0 + (pose.x - bx0) * 0.12 - Math.cos(pose.ang + Math.PI / 2) * k, y: by0 + (pose.y - by0) * 0.12 - Math.sin(pose.ang + Math.PI / 2) * k, kind: 'pic', float: true, idx: state.bossItem, lift: (map.layout.arena ? 0.62 : 0.5) + Math.sin(tm * 3.2) * 0.05 + (atkOn ? 0.1 : 0) }); }
    if (boss && bossPx) { const [bx, by, bw, bh] = map.layout.boss, bx0 = map.layout.bossAt?.[0] ?? bx + bw / 2, by0 = map.layout.bossAt?.[1] ?? by + bh / 2, side = mv === 'snatch' ? Math.sin(atkA * Math.PI * 3) * 0.5 * lunge : 0; list.push({ x: bx0 + (pose.x - bx0) * lunge - Math.sin(pose.ang) * side, y: by0 + (pose.y - by0) * lunge + Math.cos(pose.ang) * side, kind: 'boss', lift: (map.layout.arena ? 0.06 + Math.sin(tm * 3.2) * 0.04 : 0) + hop }); }
    const inv = 1 / (planeX * dirY - dirX * planeY);
    lastView = { pose, dirX, dirY, planeX, planeY, inv, horizon };
    list.map(s => ({ ...s, d: (s.x - pose.x) ** 2 + (s.y - pose.y) ** 2 })).sort((a, b) => b.d - a.d).forEach(s => {
      const rx = s.x - pose.x, ry = s.y - pose.y, tX = inv * (dirY * rx - dirX * ry), tY = inv * (-planeY * rx + planeX * ry);
      if (tY <= 0.15 || (CRITTERS.has(s.kind) && !s.swoop && tY < 0.8)) return;
      if (s.kind === 'boss' && clockNow - koAt < 2600) { const rx2 = s.x - pose.x, ry2 = s.y - pose.y; bossRect = { scx: Math.floor((VW / 2) * (1 + (inv * (dirY * rx2 - dirX * ry2)) / tY)), top: horizon + Math.floor(VH / tY / 2) - Math.floor(Math.floor(VH / tY) * (map.layout.arena ? 1.9 : 1.5)), size: Math.floor(Math.floor(VH / tY) * (map.layout.arena ? 1.9 : 1.5)), tY }; return; } // a critter right in your face isn't drawn huge
      // Passing in front of the hosts on the overlay right now (props in front): not drawn here too.
      if (s.kind === 'eyes' && (tm / 5 + (s.idx || 0) * 0.37) % 1 < 0.05) return; // they blink
      if (state.hideNear && !s.moment && s.kind !== 'boss' && s.kind !== 'eyes' && (!CRITTERS.has(s.kind) || s.swoop)) { const fwd = rx * Math.cos(pose.ang) + ry * Math.sin(pose.ang), side = -rx * Math.sin(pose.ang) + ry * Math.cos(pose.ang); const close = !(state.aside && /^chest/.test(s.kind)) && fwd >= 0.15 && fwd <= (s.kind === 'chest' ? NEAR_CHEST : NEAR_PROP) && Math.abs(side) <= 1.05; if (FG ? !close : close) return; } else if (FG) return;
      const it = s.idx != null && s.kind !== 'chest' ? itemFor(s, picKinds) : null, pd = it ? pics[it.i] : null, how = it?.how;
      // A 3D prop: the photo taken from the angle you see it from (8 around), and its frame.
      const named = s.kind === 'chest' ? chestLook(s.idx) : s.kind === 'lockbox' ? (state.boxes?.[s.idx] ? 'lockboxopen' : 'lockbox') : s.kind, base = named === 'rat2' ? 'rat' : named === 'bat2' ? 'bat' : named;
      const mdl = !pd && models?.[base] ? models[base] : null;
      let shot = null;
      // (2026-11-22 "rat walks backwards") The models are photographed turning the other way round from the map's
      // angles, so the view index runs backwards (-rel): a side view had the head where the tail should be.
      if (mdl) { const rel = Math.atan2(pose.y - s.y, pose.x - s.x) - (s.face ?? 0), k = ((Math.round(-rel / (Math.PI / 4)) % 8) + 8) % 8, fr = named === 'rat2' || named === 'bat2' ? 1 : base === 'brazier' || base === 'coalbrazier' ? (tm * 6 | 0) % 2 : base === 'lightsball' ? (tm * 3 | 0) % 2 : base === 'toypile' ? (tm * 4 | 0) % 2 : 0; shot = mdl.frames[Math.min(fr, mdl.frames.length - 1)][k]; }
      if (pd && tY < 2.6 && Math.abs(tX / tY) < 0.5 && (!nearPic || tY < nearPic.d)) nearPic = { i: it.i, d: tY };
      const scx = Math.floor((VW / 2) * (1 + tX / tY)); let size = Math.max(2, Math.floor(Math.floor(VH / tY) * (s.kind === 'boss' ? (map.layout.arena ? 1.6 : 1.25) : s.kind === 'eyes' ? 0.3 : pd ? 0.82 : shot ? (MODEL_SIZE[base] || 0.8) : (SPRITE_SIZE[s.kind] || 0.55)) * (s.scale || 1)));
      const floorY = horizon + Math.floor(VH / tY / 2);
      // THE WHOLE BOSS ON SCREEN (store, 2026-11-19: "Boss is too close or too big?" -- only its legs showed): its head
      // stays below the top of the view, so close up it's never taller than the room the feet leave it.
      if (s.kind === 'boss') size = Math.max(2, Math.min(size, floorY - Math.floor((s.lift || 0) * VH / tY) - Math.floor(VH * 0.08)));
      const top = (s.kind === 'eyes' ? horizon - size : floorY - size) - Math.floor((s.lift || 0) * VH / tY);
      const bl = bulbLight(s.x, s.y), warm = Math.min(1, litO * 0.6), light = Math.max(0.15, Math.min(1.3, Math.min(1, 2 / (1 + tY * 0.42)) * batt + bl * 0.45));
      // Its shadow on the floor (a soft dark oval under it; flyers cast a smaller one).
      if (s.kind !== 'eyes' && tY > 0.35) {
        const rx2 = Math.max(2, size * (s.kind === 'boss' ? 0.36 : 0.42) * (1 - Math.min(0.6, (s.lift || 0) * 1.2))), ry2 = Math.max(1, size * 0.07);
        for (let yy = Math.floor(floorY - ry2); yy <= floorY + ry2; yy++) for (let xx = Math.floor(scx - rx2); xx <= scx + rx2; xx++) {
          if (xx < 0 || yy < 0 || xx >= VW || yy >= VH || tY > zbuf[xx]) continue;
          const dd = ((xx - scx) / rx2) ** 2 + ((yy - floorY) / ry2) ** 2; if (dd > 1) continue;
          const k = 0.45 + 0.55 * dd, i = (yy * VW + xx) * 4; data[i] *= k; data[i + 1] *= k; data[i + 2] *= k; if (FG && data[i + 3] < 200) data[i + 3] = Math.max(data[i + 3], (1 - k) * 230);
        }
      }
      for (let sx = Math.max(0, scx - (size >> 1)); sx < Math.min(VW, scx + (size >> 1)); sx++) {
        if (tY > zbuf[sx]) continue;
        const u = (sx - (scx - (size >> 1))) / size;
        for (let sy = Math.max(0, top); sy < Math.min(VH, top + size); sy++) {
          const v = (sy - top) / size; let col = null, glow = false;
          if (s.kind === 'boss') { bossRect = { scx, top, size, tY }; const bxp = Math.floor(u * bossPx.w), byp = Math.min(bossPx.h - 1, Math.floor(v * bossFeet * bossPx.h)), bi = (byp * bossPx.w + bxp) * 4; if (bossPx.data[bi + 3] > 128) col = [bossPx.data[bi], bossPx.data[bi + 1], bossPx.data[bi + 2]]; }
          else if (pd) {
            // The store's item, by what it is: a comic leaning in the hall, a
            // sealed box on a folding table, a card in a top loader on a stand.
            const box = s.float ? [0.2, 0.8, 0.04, 0.96] : how === 'comic' ? [0.2, 0.8, 0.3, 1] : how === 'sealed' ? [0.16, 0.84, 0.12, 0.6] : [0.18, 0.82, 0, 0.94];
            const uu = (u - box[0]) / (box[1] - box[0]), vv = (v - box[2]) / (box[3] - box[2]);
            if (uu >= 0 && uu < 1 && vv >= 0 && vv < 1) { const ti = (Math.floor(Math.min(0.999, vv) * PIC_H) * PIC_W + Math.floor(uu * PIC_W)) * 3; col = [pd[ti], pd[ti + 1], pd[ti + 2]]; }
            else if (how === 'sealed' && v >= 0.6 && v < 0.66 && u > 0.04 && u < 0.96) col = [120, 120, 126];
            else if (how === 'sealed' && v >= 0.66 && (Math.abs(u - 0.12) < 0.03 || Math.abs(u - 0.88) < 0.03)) col = [70, 70, 76];
            else if (!s.float && how === 'card' && v >= 0.94 && uu >= 0 && uu < 1) col = [60, 60, 66];
          }
          else if (shot) { const bi = (Math.min(shot.h - 1, Math.floor(v * shot.h)) * shot.w + Math.min(shot.w - 1, Math.floor(u * shot.w))) * 4; if (shot.data[bi + 3] > 110) { col = [shot.data[bi], shot.data[bi + 1], shot.data[bi + 2]]; glow = MODEL_GLOW.has(base) && shot.data[bi] > 200; } }
          else { const k0 = s.kind === 'chest' ? chestLook(s.idx) : s.kind === 'lockbox' ? (state.boxes?.[s.idx] ? 'lockboxopen' : 'lockbox') : s.kind === 'pic' ? 'comics' : s.kind, kind = SPRITES[k0] ? k0 : FLAT[k0] || 'comics', rows = SPRITES[kind], row = rows[Math.floor(v * 16) - (16 - rows.length)], ch = row?.[Math.floor(u * 16)]; if (ch && ch !== '.') { col = SPRITE_COLORS[kind][ch]; glow = (SPRITE_GLOW[kind] || '').includes(ch); if (ANIM[kind]) col = ANIM[kind](ch, col, u, v, tm); } }
          if (!col) continue;
          const i = (sy * VW + sx) * 4, l = glow || s.float || s.kind === 'eyes' || (pd && col && how !== 'sealed' && v < 0.95) || s.kind === 'boss' || (s.kind === 'chest' && state.chests?.[s.idx]) ? 1 : light;
          const wm = l === light ? warm : 0;
          data[i] = col[0] * l * (1 + wm * 0.25); data[i + 1] = col[1] * l; data[i + 2] = col[2] * l * (1 - wm * 0.2); data[i + 3] = 255;
        }
      }
    });
    // PARTICLES AND GLOW IN FRONT, SEE-THROUGH (2026-11-13: "are there particle
    // effects that are transparent so you can still see the hosts, like the
    // gleam from chests? we want it to appear 3D and that we are there"):
    // anything closer than FXN cells goes on the front layer, over the hosts,
    // half see-through; the rest stays in the hall behind them.
    const FRONT = FG || !!state.hideNear, FXN = NEAR_CHEST + 0.05; // the same reach as the chests in front (3 cells), so a chest and its gleam are on the same side of the hosts
    const fx = (i, col, a, tY) => {
      if (FG) { if (tY >= FXN || a <= 0) return; const o = data[i + 3] / 255, na = a + o * (1 - a); data[i] = (col[0] * a + data[i] * o * (1 - a)) / na; data[i + 1] = (col[1] * a + data[i + 1] * o * (1 - a)) / na; data[i + 2] = (col[2] * a + data[i + 2] * o * (1 - a)) / na; data[i + 3] = na * 255; return; }
      if (FRONT && tY < FXN) return;
      data[i] += (col[0] - data[i]) * a; data[i + 1] += (col[1] - data[i + 1]) * a; data[i + 2] += (col[2] - data[i + 2]) * a;
    };
    // Whole-screen moments (the jaws, the flood, a hit's flash, your breath): on the front layer when there is one.
    const scr = (i, col, a) => { if (FG) fx(i, col, a, 0); else if (!FRONT) { data[i] += (col[0] - data[i]) * a; data[i + 1] += (col[1] - data[i + 1]) * a; data[i + 2] += (col[2] - data[i + 2]) * a; } };
    // A soft glow (a light's halo) around a point in the hall.
    const glowAt = (x, y, z, r, col, a) => { const rx = x - pose.x, ry = y - pose.y, tX = inv * (dirY * rx - dirX * ry), tY = inv * (-planeY * rx + planeX * ry); if (tY <= 0.25) return; const sx = (VW / 2) * (1 + tX / tY), sy = horizon + (0.5 - z) * VH / tY, rr = Math.max(2, r * VH / tY * (1 + (BOOST - 1) * 0.5));
      for (let yy = Math.max(0, Math.floor(sy - rr)); yy <= Math.min(VH - 1, sy + rr); yy++) for (let xx = Math.max(0, Math.floor(sx - rr)); xx <= Math.min(VW - 1, sx + rr); xx++) { if (tY > zbuf[xx] + 0.3) continue; const d = Math.hypot(xx - sx, yy - sy) / rr; if (d < 1) fx((yy * VW + xx) * 4, col, a * (1 - d) * (1 - d), tY); } };
    // The air (2026-11-12: "more atmospheric ... critters, particles"): dust in
    // the light, fireflies in the garden shed, drips where it's flooded, embers
    // where it burnt, spores down below -- around you, behind the walls hidden.
    const eve = eveNow();
    const AIR = { 'THE GINGERBREAD SHED': 'snow', 'THE ICE RINK SHED': 'snow', 'THE TOY WORKSHOP': 'dust', 'THE TANGLED LIGHTS SHED': 'twinkle', 'THE BURNT COOKIE SHED': 'smoke', 'THE CHIMNEY SHED': 'ember', 'THE SNOW GLOBE SHED': 'snow', 'THE 8-BIT SHED': 'drip', 'THE SNOWED-IN SHED': 'snow', 'THE STORM SHED': 'drip', 'THE OVERGROWN SHED': 'firefly', 'THE BIG SHED': 'dust', 'GARDEN SHED': 'firefly', 'FLOODED SHED': 'drip', 'BURNT-OUT SHED': 'ember', 'HAUNTED POTTING SHED': 'spore', 'THE SHED BENEATH THE SHED': 'spore' };
    const cx0 = Math.floor(pose.x), cy0 = Math.floor(pose.y);
    for (let gy = cy0 - 6; gy <= cy0 + 6; gy++) for (let gx = cx0 - 6; gx <= cx0 + 6; gx++) {
      if (map.grid[gy]?.[gx] !== 0) continue;
      const deepC = zone && zone[gy * N + gx];
      for (let j = 0; j < 2; j++) {
        const h = ((gx * 73856093) ^ (gy * 19349663) ^ (j * 83492791)) >>> 0, h1 = (h % 997) / 997, h2 = ((h >> 10) % 991) / 991, h3 = ((h >> 20) % 983) / 983;
        const kind = deepC ? (HOLIDAY_DEEP[state.shed] ? (j ? HOLIDAY_DEEP[state.shed].air : 'dust') : j ? 'drip' : 'dust') : (j ? AIR[state.shed] || 'dust' : HOLIDAY_SALE[state.shed] && (eve || state.shed === 'THE SNOW GLOBE SHED') ? 'snow' : 'dust');
        let x = gx + h1, y = gy + h2, z, col, a = 0.55, len = 1;
        if (kind === 'firefly') { if (Math.sin(tm * 2 + h3 * 20) < 0.2) continue; x += Math.sin(tm * 0.6 + h3 * 9) * 0.3; y += Math.cos(tm * 0.5 + h1 * 9) * 0.3; z = 0.3 + Math.sin(tm * 0.7 + h2 * 9) * 0.15; col = [210, 255, 120]; a = 0.95; }
        else if (kind === 'ember') { z = (h3 + tm * 0.22) % 1; x += Math.sin(tm * 1.7 + h1 * 9) * 0.12; col = [255, 140 + 80 * (1 - z), 40]; a = 0.9 * (1 - z); }
        else if (kind === 'twinkle') { if (Math.sin(tm * 3 + h1 * 20) < -0.2) continue; z = 0.5 + h3 * 0.45; col = BULBS[(h >>> 3) % 5]; a = 0.95; }
        else if (kind === 'smoke') { z = (h3 + tm * 0.05) % 1; x += Math.sin(tm * 0.5 + h1 * 9) * 0.35; col = [128, 124, 120]; a = 0.45 * (1 - z * 0.5); len = 2; }
        else if (kind === 'drip') { if (h3 > 0.45) continue; z = 1 - (h3 * 3 + tm * 0.9) % 1; col = [150, 200, 255]; len = 3; a = 0.7; }
        else if (kind === 'snow') { z = 1 - (h3 + tm * 0.12) % 1; x += Math.sin(tm * 0.8 + h1 * 9) * 0.25; col = [240, 246, 255]; a = 0.85; }
        else if (kind === 'spore') { z = (h3 + tm * 0.04) % 1; x += Math.sin(tm * 0.4 + h1 * 9) * 0.25; col = deepC ? [140, 220, 160] : [200, 150, 255]; a = 0.7; }
        else { z = 0.2 + ((h3 + tm * 0.015) % 1) * 0.7; x += Math.sin(tm * 0.3 + h3 * 6) * 0.2; y += Math.cos(tm * 0.27 + h2 * 6) * 0.2; col = deepC ? [150, 160, 140] : [235, 225, 195]; a = 0.35; }
        const rx = x - pose.x, ry = y - pose.y, tX = inv * (dirY * rx - dirX * ry), tY = inv * (-planeY * rx + planeX * ry);
        if (tY <= 0.25 || tY > 7) continue;
        const sx = Math.floor((VW / 2) * (1 + tX / tY)), sy = horizon + Math.floor((0.5 - z) * VH / tY);
        if (sx < 0 || sx >= VW || tY > zbuf[sx]) continue;
        const k = a * Math.min(1, 1.6 - tY * 0.2), w = tY < 1.5 ? 2 : 1;
        for (let yy = sy; yy < sy + len * w; yy++) for (let xx = sx; xx < sx + w; xx++) { if (xx >= VW || yy < 0 || yy >= VH) continue; fx((yy * VW + xx) * 4, col, k, tY); }
      }
    }
    // Sparkles circling each shut chest, and a gold arrow bobbing over it once it's close.
    for (const pr of props) {
      if (pr.kind !== 'chest' || chestOpen(pr.idx)) continue;
      const crx = pr.x - pose.x, cry = pr.y - pose.y, cTY = inv * (-planeY * crx + planeX * cry);
      if (cTY <= 0.4 || cTY > 9) continue;
      const put = (x, y, z, col, w) => { const rx = x - pose.x, ry = y - pose.y, tX = inv * (dirY * rx - dirX * ry), tY = inv * (-planeY * rx + planeX * ry); if (tY <= 0.3) return; const sx = Math.floor((VW / 2) * (1 + tX / tY)), sy = horizon + Math.floor((0.5 - z) * VH / tY); for (let yy = sy; yy < sy + w; yy++) for (let xx = sx; xx < sx + w; xx++) { if (xx < 0 || xx >= VW || yy < 0 || yy >= VH || tY > zbuf[xx] + 0.2) continue; fx((yy * VW + xx) * 4, col, 0.95, tY); } };
      // A warm gleam around the chest: a soft halo (see-through when it's in front of you).
      glowAt(pr.x, pr.y, 0.22, 0.42, [255, 210, 90], 0.42 + 0.12 * Math.sin(tm * 2.4 + pr.idx));
      for (let k = 0; k < 6; k++) { const a = tm * 1.4 + k * 1.05, tw = Math.sin(tm * 5 + k * 2.3); if (tw < -0.2) continue; put(pr.x + Math.cos(a) * 0.32, pr.y + Math.sin(a) * 0.32, 0.12 + ((tm * 0.35 + k / 6) % 1) * 0.5, tw > 0.7 ? [255, 255, 230] : [255, 214, 70], cTY < 2.5 ? 2 : 1); }
      // A loot beam: a column of gold light from the chest up to the ceiling, pulsing -- seen from far down the hall.
      { const rx = pr.x - pose.x, ry = pr.y - pose.y, tX = inv * (dirY * rx - dirX * ry), cx = Math.floor((VW / 2) * (1 + tX / cTY)), half = Math.max(2, Math.floor(VH / cTY * 0.16)), ceil = 0, // up through the ceiling: a marker, not a lamp
           floorY = horizon + Math.floor(VH / cTY * 0.5), pulse = 0.5 + 0.15 * Math.sin(tm * 3);
        for (let X = cx - half; X <= cx + half; X++) { if (X < 0 || X >= VW || cTY > zbuf[X] + 0.2) continue; const edge = 1 - Math.abs(X - cx) / (half + 1);
          for (let Y = Math.max(0, ceil); Y < Math.min(VH, floorY - Math.floor(VH / cTY * 0.3)); Y++) { const a = pulse * Math.sqrt(edge) * (0.45 + 0.55 * (Y - ceil) / Math.max(1, floorY - ceil)); fx((Y * VW + X) * 4, [255, 222, 110], FG ? a * 0.6 : a, cTY); } } }
      if (cTY < 7) { const z = 0.8 + Math.abs(Math.sin(tm * 3)) * 0.1, px = Math.max(3, Math.round(6 / cTY));
        // A small down arrow, 5 wide and 4 tall, in pixels of px.
        const rx = pr.x - pose.x, ry = pr.y - pose.y, tX = inv * (dirY * rx - dirX * ry), sx0 = Math.floor((VW / 2) * (1 + tX / cTY)), sy0 = horizon + Math.floor((0.5 - z) * VH / cTY);
        ['#####', '.###.', '..#..'].forEach((row, ry2) => [...row].forEach((c, rx2) => { if (c !== '#') return; for (let yy = 0; yy < px; yy++) for (let xx = 0; xx < px; xx++) { const X = sx0 + (rx2 - 2) * px + xx, Y = sy0 + ry2 * px + yy; if (X < 0 || X >= VW || Y < 0 || Y >= VH || cTY > zbuf[X] + 0.2) continue; fx((Y * VW + X) * 4, [255, 210 + 40 * Math.sin(tm * 6), 60], 1, cTY); } })); }
    }
    // Moths around the bulbs.
    for (let k = 0; k < near.length; k++) { const b = near[k]; if (b.torch || b.win) continue;
      for (let m = 0; m < 3; m++) { const a = tm * (2.4 + m * 0.7) + m * 2.1 + k, x = b.x + Math.cos(a) * 0.28, y = b.y + Math.sin(a * 1.3) * 0.28, z = 0.86 + Math.sin(a * 2) * 0.05;
        const rx = x - pose.x, ry = y - pose.y, tX = inv * (dirY * rx - dirX * ry), tY = inv * (-planeY * rx + planeX * ry); if (tY <= 0.25) continue;
        const sx = Math.floor((VW / 2) * (1 + tX / tY)), sy = horizon + Math.floor((0.5 - z) * VH / tY); if (sx < 0 || sx >= VW || sy < 0 || sy >= VH || tY > zbuf[sx]) continue;
        fx((sy * VW + sx) * 4, [225, 215, 190], 0.9, tY); } }
    // The cracked wall coming down: a cloud of dust, then rubble on the floor; the vault glows.
    if (sec && state.secret?.broken) {
      const wx0 = sec.wall[0] + 0.5, wy0 = sec.wall[1] + 0.5, cd = (clockNow - crumbleAt) / 2200;
      const put2 = (x, y, z, w, col) => { const rx = x - pose.x, ry = y - pose.y, tX = inv * (dirY * rx - dirX * ry), tY = inv * (-planeY * rx + planeX * ry); if (tY <= 0.25) return; const sx = Math.floor((VW / 2) * (1 + tX / tY)), sy = horizon + Math.floor((0.5 - z) * VH / tY), ww = Math.max(1, Math.round(w * VH / tY)); for (let yy = sy - ww; yy <= sy; yy++) for (let xx = sx - ww; xx <= sx + ww; xx++) { if (xx < 0 || xx >= VW || yy < 0 || yy >= VH || tY > zbuf[xx] + 0.2) continue; fx((yy * VW + xx) * 4, col, 0.9, tY); } };
      for (let k = 0; k < 12; k++) put2(wx0 + Math.cos(k * 2.3) * 0.45 - sec.n[0] * 0.35, wy0 + Math.sin(k * 2.3) * 0.45 - sec.n[1] * 0.35, 0.03, 0.025 + (k % 3) * 0.012, [[92, 88, 96], [70, 66, 74], [120, 114, 124]][k % 3]);
      if (cd >= 0 && cd < 1) for (let k = 0; k < 30; k++) { const a = k * 2.4, r = cd * (0.5 + (k % 5) * 0.2); put2(wx0 - sec.n[0] * (0.2 + r * 0.6) + Math.cos(a) * r * 0.5, wy0 - sec.n[1] * (0.2 + r * 0.6) + Math.sin(a) * r * 0.5, 0.15 + (k % 7) * 0.1 + cd * 0.2, 0.02 + cd * 0.03, cd < 0.5 ? [180, 170, 160] : [130, 124, 118]); }
    }
    // In through the open windows (we're inside): snow or leaves blowing in,
    // dust floating in the sunbeam; rain stays out -- drips off the sill.
    for (const b of near) {
      if (!b.win) continue;
      for (let m = 0; m < 6; m++) {
        const rain = wth === 'rain' || wth === 'storm'; if (rain && m > 1) break;
        if (!rain && wth === 'clear' && day !== 'morning' && day !== 'day') break;
        const ph = (tm * (rain ? 0.9 : wth === 'leaves' ? 0.3 : 0.18) + m / 6) % 1, sw = Math.sin(tm * 1.7 + m * 2.3) * 0.18;
        const x = b.x + b.nx * (rain ? 0.05 : ph * 1.6) + (b.ny ? sw : 0) - b.nx * 0.3, y = b.y + b.ny * (rain ? 0.05 : ph * 1.6) + (b.nx ? sw : 0) - b.ny * 0.3;
        const z = rain ? 0.22 - ph * 0.22 : wth === 'clear' ? 0.45 + Math.sin(tm * 0.7 + m) * 0.15 : 0.62 - ph * 0.6;
        const col = rain ? [150, 175, 210] : wth === 'snow' ? [240, 244, 255] : wth === 'leaves' ? [[206, 110, 30], [170, 60, 22], [226, 168, 40]][m % 3] : [255, 236, 170];
        const rx = x - pose.x, ry = y - pose.y, tX = inv * (dirY * rx - dirX * ry), tY = inv * (-planeY * rx + planeX * ry); if (tY <= 0.25) continue;
        const sx = Math.floor((VW / 2) * (1 + tX / tY)), sy = horizon + Math.floor((0.5 - z) * VH / tY), w = Math.round((tY < 2 ? 2 : 1) * BOOST);
        for (let yy = sy; yy < sy + w; yy++) for (let xx = sx; xx < sx + w; xx++) { if (xx < 0 || xx >= VW || yy < 0 || yy >= VH || tY > zbuf[xx]) continue; fx((yy * VW + xx) * 4, col, 0.9, tY); }
      }
    }
    // The shed's light by the time of day: warm at sunset, dark and blue at
    // night (the bulbs and the flashlight carry it). Down in the dungeon it's always night.
    const shedK = 1 - fogMix;
    // COLOUR GRADING (2026-11-13 polish): each shed has its mood; the dungeon is cold, its spider nest green.
    if (!FG) { const GR = { 'GARDEN SHED': [1.04, 1.02, 0.9], 'RUSTY TOOL SHED': [1.08, 0.97, 0.86], 'FLOODED SHED': [0.92, 1.0, 1.1], 'BURNT-OUT SHED': [1.12, 0.94, 0.82], 'HAUNTED POTTING SHED': [0.94, 0.98, 1.08], 'THE SHED BENEATH THE SHED': [0.95, 0.95, 1.05], 'THE 8-BIT SHED': [0.9, 1.0, 1.12], 'THE SNOWED-IN SHED': [0.96, 1.0, 1.1], 'THE GARAGE': [1.02, 1.0, 0.98], 'THE STORM SHED': [0.9, 0.94, 1.08], 'THE OVERGROWN SHED': [0.96, 1.08, 0.88], 'THE NIGHT SHIFT SHED': [0.92, 0.9, 1.12], 'THE BIG SHED': [1.08, 1.0, 0.9], 'THE GINGERBREAD SHED': [1.08, 1.0, 0.9], 'THE ICE RINK SHED': [0.94, 1.0, 1.1], 'THE TOY WORKSHOP': [1.06, 1.0, 0.94], 'THE TANGLED LIGHTS SHED': [1.0, 0.96, 1.04], 'THE BURNT COOKIE SHED': [1.06, 1.0, 0.92], 'THE CHIMNEY SHED': [1.1, 0.96, 0.88], 'THE SNOW GLOBE SHED': [0.96, 1.0, 1.08] }[state.shed] || [1.03, 1.0, 0.94];
      const nest = rooms.some(([ax, ay, aw, ah, th]) => th != null && ROOM_THEMES[th]?.tex === 21 && pose.x >= ax - 1 && pose.x < ax + aw + 1 && pose.y >= ay - 1 && pose.y < ay + ah + 1), dg = nest ? [0.88, 1.08, 0.9] : [0.9, 0.96, 1.1];
      const m = [0, 1, 2].map(k => GR[k] * (1 - fogMix) + dg[k] * fogMix);
      if (Math.abs(m[0] - 1) + Math.abs(m[1] - 1) + Math.abs(m[2] - 1) > 0.02) for (let i = 0; i < data.length; i += 4) { data[i] *= m[0]; data[i + 1] *= m[1]; data[i + 2] *= m[2]; } }
    // THE SHED EVENTS (2026-12-07), over the whole view (not on the front layer over the hosts).
    const ev = !FG && map.layout.hw && !boss ? momentAt(state.shed, tm) : null; camText = '';
    if (ev?.kind === 'rising') { const f = ev.f, rise = f < 0.3 ? f / 0.3 : f < 0.75 ? 1 : 1 - (f - 0.75) / 0.25, lvl = VH - VH * 0.5 * rise;
      for (let x = 0; x < VW; x++) { const top = Math.floor(lvl + (Math.sin((x >> 3) * 0.9 + tm * 4) > 0 ? 3 : 0)); for (let y = Math.max(0, top); y < VH; y++) { const i = (y * VW + x) * 4, foam = y - top < 3, bub = ((x * 7 + y * 13 + Math.floor(tm * 6) * 31) % 397) === 0; const c = foam || bub ? [252, 252, 252] : y - top < 6 ? [60, 188, 252] : [0, 88, 248]; const a = foam || bub ? 1 : 0.62; data[i] += (c[0] - data[i]) * a; data[i + 1] += (c[1] - data[i + 1]) * a; data[i + 2] += (c[2] - data[i + 2]) * a; } } }
    if (ev?.kind === 'drift') { const f = ev.f, grow = f < 0.7 ? f / 0.7 : 1, fall = 1 + 3 * (f < 0.85 ? 1 : (1 - f) / 0.15);
      for (let k = 0; k < 160 * fall; k++) { const x = Math.floor((k * 73.3 + tm * (12 + (k % 3) * 9) + Math.sin(tm + k) * 6) % VW), y = Math.floor((k * 131.7 + tm * (26 + (k % 5) * 11)) % VH); for (let yy = y; yy < Math.min(VH, y + 2); yy++) for (let xx = x; xx < Math.min(VW, x + 2); xx++) { const i = (yy * VW + xx) * 4; data[i] = data[i + 1] = 245; data[i + 2] = 255; } }
      for (let x = 0; x < VW; x++) { const u = x / VW, h = VH * grow * (0.1 + 0.16 * (Math.abs(u - 0.5) * 2) ** 1.5 + 0.03 * Math.sin(x * 0.09) + 0.02 * Math.sin(x * 0.23 + 1)); for (let y = Math.max(0, Math.floor(VH - h)); y < VH; y++) { const i = (y * VW + x) * 4, sh = 0.86 + 0.14 * Math.min(1, (y - (VH - h)) / 8); data[i] = 232 * sh; data[i + 1] = 240 * sh; data[i + 2] = 255 * sh; } } }
    if (ev?.kind === 'blackout') { const f = ev.f, flash = f < 0.12 ? (f < 0.03 || (f > 0.06 && f < 0.08) ? 0.8 : 0) : f > 0.5 && f < 0.52 ? 0.35 : 0, out = f < 0.1 ? 0 : f < 0.86 ? 1 : (Math.floor(f * 60) % 2 ? 0.6 : 0.2) * (1 - (f - 0.86) / 0.14);
      const cx = VW / 2 + Math.sin(tm * 0.9) * VW * 0.12, cy = VH * 0.56 + Math.sin(tm * 1.7) * VH * 0.04, r = VH * 0.36;
      if (out > 0) for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) { const dd = Math.hypot(x - cx, (y - cy) * 1.2) / r, lit = dd < 1 ? 1 - 0.35 * dd * dd : Math.max(0.05, 0.65 - (dd - 1) * 2.5) * 0.12, k = 1 - out * (1 - lit), i = (y * VW + x) * 4; data[i] *= k * 1.04; data[i + 1] *= k; data[i + 2] *= k * 0.92; }
      if (flash) for (let i = 0; i < data.length; i += 4) { data[i] += (235 - data[i]) * flash; data[i + 1] += (240 - data[i + 1]) * flash; data[i + 2] += (255 - data[i + 2]) * flash; } }
    if (ev?.kind === 'cctv') { const f = ev.f, cam = 1 + Math.floor(f * 3) % 3, cut = (f * 3) % 1 < 0.04;
      for (let y = 0; y < VH; y++) { const scan = y % 2 ? 0.78 : 1, jit = ((Math.floor(tm * 20) * 7 + y) % 53) === 0 ? 1 : 0; for (let x = 0; x < VW; x++) { const i = (y * VW + x) * 4, g = (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11), v = 1 - 0.55 * (((x / VW - 0.5) ** 2 + (y / VH - 0.5) ** 2) * 2.2), n = (hashN(x, y, Math.floor(tm * 15)) - 0.5) * 34, lum = cut ? 230 : Math.max(0, (g * 1.15 + n) * v * scan + jit * 60); data[i] = lum * 0.72; data[i + 1] = lum; data[i + 2] = lum * 0.78; } }
      const t = new Date(Date.now() + clockOffset); camText = 'CAM 0' + cam + '|' + [t.getHours(), t.getMinutes(), t.getSeconds()].map(n => String(n).padStart(2, '0')).join(':'); }
    // HOLIDAY HAVOC's events and sale reactions, over the whole view.
    let shk = null;
    if (ev?.kind === 'crumble') { const f = ev.f; if (f < 0.3) shk = [Math.round(Math.sin(tm * 70) * 5 * (1 - f / 0.3)), Math.round(Math.cos(tm * 57) * 4 * (1 - f / 0.3))];
      // The roof gives: chunks of gingerbread (icing on some) rain down, and a haze of crumbs.
      const haze = 0.25 * Math.max(0, Math.min(1, f * 4, (1 - f) * 3)); if (haze) for (let i = 0; i < data.length; i += 4) { data[i] += (170 - data[i]) * haze; data[i + 1] += (110 - data[i + 1]) * haze; data[i + 2] += (60 - data[i + 2]) * haze; }
      const sz = Math.max(3, Math.round(VH / 60));
      for (let k = 0; k < 90; k++) { const ph = f * 1.5 - (k % 9) * 0.06; if (ph <= 0) continue; const x0 = Math.floor(((k * 97.3) % VW) + Math.sin(k) * 6), y0 = Math.floor(-VH * 0.1 + ph * VH * (1.1 + (k % 5) * 0.12)); if (y0 >= VH) continue; const r = sz * (1 + (k % 3)), ice = k % 4 === 0;
        for (let yy = Math.max(0, y0); yy < Math.min(VH, y0 + r); yy++) for (let xx = Math.max(0, x0); xx < Math.min(VW, x0 + r); xx++) { const i = (yy * VW + xx) * 4, top = yy - y0 < sz * 0.5 && ice, edge = yy === y0 || yy === y0 + r - 1 || xx === x0 || xx === x0 + r - 1; if (edge) { data[i] = 60; data[i + 1] = 30; data[i + 2] = 12; continue; } data[i] = top ? 248 : 196 - ((xx + yy) % 3) * 14; data[i + 1] = top ? 244 : 118 - ((xx + yy) % 3) * 8; data[i + 2] = top ? 236 : 56; } } }
    if (ev?.kind === 'fuse') { const f = ev.f;
      if (f < 0.25) { const c = BULBS[Math.floor(tm * 12) % 5]; for (let i = 0; i < data.length; i += 4) { data[i] += (c[0] - data[i]) * 0.3; data[i + 1] += (c[1] - data[i + 1]) * 0.3; data[i + 2] += (c[2] - data[i + 2]) * 0.3; } }
      else if (f < 0.29) for (let i = 0; i < data.length; i += 4) { data[i] = data[i + 1] = 250; data[i + 2] = 255; }
      else { const dim = f < 0.85 ? 0.14 : Math.floor(f * 70) % 2 ? 0.8 : 0.3; for (let i = 0; i < data.length; i += 4) { data[i] *= dim; data[i + 1] *= dim; data[i + 2] *= dim * 1.1; }
        if (f < 0.85) for (let k = 0; k < 5; k++) if (Math.sin(tm * 9 + k * 2.7) > 0.85) { const sx = Math.floor((k * 0.21 + 0.08) * VW), sy = Math.floor(VH * (0.12 + (k % 2) * 0.08)); for (let r = 0; r < 6; r++) for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [1, 1], [-1, 1]]) { const xx = sx + ax * r, yy = sy + ay * r; if (xx >= 0 && xx < VW && yy >= 0 && yy < VH) { const i = (yy * VW + xx) * 4; data[i] = 255; data[i + 1] = 240; data[i + 2] = 160; } } } } }
    if (ev?.kind === 'smoke') { const f = ev.f, a0 = Math.min(0.85, f * 2.6) * (f > 0.8 ? (1 - f) / 0.2 : 1), blink = f < 0.85 && Math.floor(tm * 2.5) % 2 === 0;
      // The oven's done it again: smoke rolls in along the ceiling and down, the alarm's red light going.
      for (let y = 0; y < VH; y++) { const down = Math.max(0, Math.min(1, (f * 2.2 * VH - y) / (VH * 0.35))); if (!down) continue; for (let x = 0; x < VW; x++) { const i = (y * VW + x) * 4, puff = 0.75 + 0.25 * Math.sin(x * 0.045 + tm * 0.8 + Math.sin(y * 0.05 + tm * 0.6) * 2), w = a0 * down * puff, g = 70 + 30 * Math.sin(x * 0.02 + y * 0.03 + tm * 0.5); data[i] += (g - data[i]) * w; data[i + 1] += (g - 4 - data[i + 1]) * w; data[i + 2] += (g - 8 - data[i + 2]) * w; if (blink) data[i] = Math.min(255, data[i] + 60 * a0); } } }
    if (ev?.kind === 'soot') { const f = ev.f, front = VH * Math.min(1.1, f * 2.4), clear = f > 0.55 ? (f - 0.55) / 0.45 : 0;
      for (let y = 0; y < Math.min(VH, front); y++) for (let x = 0; x < VW; x++) { const edge = front - y - 18 * (0.5 + 0.5 * Math.sin(x * 0.07 + tm * 3)), a = Math.max(0, Math.min(0.9, edge / 30)) * (1 - clear); if (a <= 0) continue; const i = (y * VW + x) * 4, n = hashN(x >> 2, y >> 2, Math.floor(tm * 6)) * 20; data[i] += (18 + n - data[i]) * a; data[i + 1] += (16 + n - data[i + 1]) * a; data[i + 2] += (16 + n - data[i + 2]) * a; } }
    if (ev?.kind === 'shake') { const f = ev.f, amp = f < 0.5 ? 7 * (1 - f / 0.5) : 0; if (amp) shk = [Math.round(Math.sin(tm * 45) * amp), Math.round(Math.cos(tm * 38) * amp * 0.6)];
      for (let k = 0; k < 360; k++) { const a = k * 2.4 + tm * (1.8 - f) * (k % 2 ? 1 : -1), r = ((k * 37) % 100) / 100 * VW * 0.55 * (0.4 + f * 0.6), x = Math.floor(VW / 2 + Math.cos(a) * r), y = Math.floor(VH / 2 + Math.sin(a) * r * 0.8 + f * VH * 0.25 * ((k % 3) / 2)); if (x < 0 || x >= VW - 1 || y < 0 || y >= VH - 1) continue; for (const [ax, ay] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = ((y + ay) * VW + x + ax) * 4; data[i] = 245; data[i + 1] = 248; data[i + 2] = 255; } } }
    // The snow globe's glass: the curve of it at the edges, a highlight up top-left.
    if (!FG && state.shed === 'THE SNOW GLOBE SHED') for (let y = 0; y < VH; y += 1) { const v = (y / VH - 0.5) * 2; for (let x = 0; x < VW; x++) { const u = (x / VW - 0.5) * 2, d = Math.hypot(u * 0.92, v); if (d < 0.86) continue; const a = Math.min(0.55, (d - 0.86) * 2.4), i = (y * VW + x) * 4; data[i] += (210 - data[i]) * a; data[i + 1] += (228 - data[i + 1]) * a; data[i + 2] += (255 - data[i + 2]) * a; } }
    if (!FG && state.shed === 'THE SNOW GLOBE SHED') for (let k = 0; k < 40; k++) { const a = -2.4 + k * 0.012, x = Math.floor(VW / 2 + Math.cos(a) * VW * 0.43), y = Math.floor(VH / 2 + Math.sin(a) * VH * 0.43); for (let w = 0; w < 3; w++) { const yy = y + w; if (x >= 0 && x < VW && yy >= 0 && yy < VH) { const i = (yy * VW + x) * 4; data[i] += (255 - data[i]) * 0.5; data[i + 1] += (255 - data[i + 1]) * 0.5; data[i + 2] += (255 - data[i + 2]) * 0.5; } } }
    if (!FG && hol && holK() < 1) { const k = holK();
      if (hol.kind === 'icing') for (let x = 0; x < VW; x++) { const len = Math.min(1, k * 2.2) * VH * (0.05 + 0.18 * hashN(x >> 2, 7, 3) + (hashN(x >> 3, 5, 1) > 0.8 ? 0.15 : 0)) * (k > 0.8 ? (1 - k) / 0.2 : 1); for (let y = 0; y < len; y++) { const i = (y * VW + x) * 4; data[i] = 250; data[i + 1] = 246; data[i + 2] = 240; } }
      if (hol.kind === 'icing') for (let g = 0; g < 9; g++) { const x0 = Math.floor((g + 0.5) / 9 * VW), y0 = Math.floor(Math.min(1, k * 1.5 - g * 0.04) * VH * 0.75 - Math.abs(Math.sin(k * 12 + g)) * VH * 0.06), c = BULBS[g % 5], r = Math.max(3, Math.round(VH / 40)); if (y0 < 0) continue; for (let yy = y0 - r; yy <= y0 + r; yy++) for (let xx = x0 - r; xx <= x0 + r; xx++) if (xx >= 0 && xx < VW && yy >= 0 && yy < VH && (xx - x0) ** 2 + (yy - y0) ** 2 <= r * r) { const i = (yy * VW + xx) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; } }
      if (hol.kind === 'flash') { const c = BULBS[Math.floor(k * 18) % 5], a = 0.4 * (1 - k); for (let i = 0; i < data.length; i += 4) { data[i] += (c[0] - data[i]) * a; data[i + 1] += (c[1] - data[i + 1]) * a; data[i + 2] += (c[2] - data[i + 2]) * a; } }
      if (hol.kind === 'tray' && k < 0.6) { const a = 0.5 * (1 - k / 0.6); for (let y = Math.floor(VH * 0.3); y < VH; y++) for (let x = 0; x < VW; x++) { const dd = Math.hypot((x - VW / 2) / (VW * 0.4), (y - VH) / (VH * 0.7)); if (dd < 1) { const i = (y * VW + x) * 4, w = a * (1 - dd); data[i] += (140 - data[i]) * w; data[i + 1] += (136 - data[i + 1]) * w; data[i + 2] += (132 - data[i + 2]) * w; } } }
      if (hol.kind === 'burst') { const a = 0.55 * Math.max(0, 1 - k * 3); if (a) for (let i = 0; i < data.length; i += 4) { data[i] += (250 - data[i]) * a; data[i + 1] += (252 - data[i + 1]) * a; data[i + 2] += (255 - data[i + 2]) * a; }
        for (let q = 0; q < 240; q++) { const ang = q * 2.399, r = k * VW * (0.3 + (q % 10) / 10 * 0.6), x = Math.floor(VW / 2 + Math.cos(ang) * r), y = Math.floor(VH * 0.45 + Math.sin(ang) * r * 0.75 + k * k * VH * 0.2); if (x < 0 || x >= VW - 1 || y < 0 || y >= VH - 1) continue; for (const [ax, ay] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = ((y + ay) * VW + x + ax) * 4; data[i] = 250; data[i + 1] = 252; data[i + 2] = 255; } } } }
    if (!FG && shedK > 0.02 && (day === 'sunset' || day === 'night')) { const m = day === 'sunset' ? [1.1, 0.9, 0.72] : [0.52, 0.58, 0.82]; for (let i = 0; i < data.length; i += 4) { data[i] *= 1 + (m[0] - 1) * shedK; data[i + 1] *= 1 + (m[1] - 1) * shedK; data[i + 2] *= 1 + (m[2] - 1) * shedK; } }
    // The boss's attack, in the room with you.
    if (atkOn && boss) {
      const B = map.layout.bossAt || [map.layout.boss[0] + map.layout.boss[2] / 2, map.layout.boss[1] + map.layout.boss[3] / 2];
      const dot = (x, y, z, r, col, sq = false) => { const rx = x - pose.x, ry = y - pose.y, tX = inv * (dirY * rx - dirX * ry), tY = inv * (-planeY * rx + planeX * ry); if (tY <= 0.2) return; const sx = Math.floor((VW / 2) * (1 + tX / tY)), sy = horizon + Math.floor((0.5 - z) * VH / tY), rr = Math.max(1, Math.round(r * VH / tY * BOOST)); for (let yy = sy - rr; yy <= sy + rr; yy++) for (let xx = sx - rr; xx <= sx + rr; xx++) { if (xx < 0 || xx >= VW || yy < 0 || yy >= VH || tY > zbuf[xx] + 0.3 || (!sq && (xx - sx) ** 2 + (yy - sy) ** 2 > rr * rr) || (sq && Math.abs(yy - sy) > rr * 0.6)) continue; const band = sq && yy - sy < -rr * 0.25; fx((yy * VW + xx) * 4, band ? [230, 40, 50] : col, 0.94, tY); } };
      // From the boss's mouth toward you, spread a little each way (a fixed spread).
      const stream = (n, speed, spread, z0, z1, r, cols, gap = 0, sq = false) => { for (let k = 0; k < n; k++) { const ph = ((atkA * speed + k / n) % 1), wob = Math.sin(k * 2.4) * spread * ph, w = Math.cos(k * 1.7) * Math.min(0.25, spread * 0.2) * ph; if (atkA * speed < k / n * gap) continue; dot(B[0] + (pose.x - B[0]) * ph * 0.95 - Math.sin(pose.ang) * wob, B[1] + (pose.y - B[1]) * ph * 0.95 + Math.cos(pose.ang) * wob, z0 + (z1 - z0) * ph + w, r * (0.5 + ph), cols[k % cols.length], sq); } };
      if (mv === 'fire') stream(48, 2.2, 0.9, 0.62, 0.35, 0.05, [[255, 220, 90], [255, 140, 30], [240, 70, 20], [255, 250, 200]]);
      // COMIC STORM (store, 2026-11-14: Mr Fister "throws comics from our inventory at us"): the store's own covers
      // fly out of the boss room at you, turning end over end (fixed paths, no dice).
      if (mv === 'comics') for (let k = 0; k < 14; k++) {
        if (atkA * 1.1 < k / 14) continue;
        const ph = (atkA * 1.1 + k / 14) % 1, wob = Math.sin(k * 2.4) * 0.9 * ph, x = B[0] + (pose.x - B[0]) * ph * 0.95 - Math.sin(pose.ang) * wob, y = B[1] + (pose.y - B[1]) * ph * 0.95 + Math.cos(pose.ang) * wob, z = 0.62 - 0.22 * ph;
        const rx = x - pose.x, ry = y - pose.y, tX = inv * (dirY * rx - dirX * ry), tY = inv * (-planeY * rx + planeX * ry); if (tY <= 0.2) continue;
        const sx = Math.floor((VW / 2) * (1 + tX / tY)), sy = horizon + Math.floor((0.5 - z) * VH / tY), hh = Math.max(3, Math.round(0.11 * (0.5 + ph) * VH / tY * 2)), turn = Math.cos(tm * 7 + k * 1.3), ww = Math.max(1, Math.round(hh * 0.66 * Math.abs(turn)));
        const pd = pics.length ? pics[k % pics.length] : null;
        for (let yy = sy - (hh >> 1); yy < sy + (hh >> 1); yy++) for (let xx = sx - (ww >> 1); xx < sx + (ww >> 1) + 1; xx++) {
          if (xx < 0 || xx >= VW || yy < 0 || yy >= VH || tY > zbuf[xx] + 0.3) continue;
          const u = (xx - (sx - (ww >> 1))) / Math.max(1, ww), v = (yy - (sy - (hh >> 1))) / hh, edge = u < 0.06 || u > 0.94 || v < 0.04 || v > 0.96;
          let col = [235, 235, 225]; if (!edge && pd && turn > 0) { const ti = (Math.min(PIC_H - 1, Math.floor(v * PIC_H)) * PIC_W + Math.min(PIC_W - 1, Math.floor((u) * PIC_W))) * 3; col = [pd[ti], pd[ti + 1], pd[ti + 2]]; } else if (edge) col = [20, 16, 24];
          fx((yy * VW + xx) * 4, col, 0.97, tY);
        }
      }
      if (mv === 'barrage') stream(26, 1.5, 0.9, 0.6, 0.45, 0.07, [[250, 250, 240], [255, 236, 150], [240, 240, 255]], 1, true); // price tags flying at you
      if (mv === 'curse') { stream(18, 0.9, 1.6, 0.75, 0.5, 0.06, [[140, 255, 150], [200, 120, 255]]); for (let k = 0; k < 16; k++) { const a = tm * 1.8 + k * 0.39, r = 0.9 + Math.sin(tm * 2 + k) * 0.25; dot(pose.x + Math.cos(a) * r, pose.y + Math.sin(a) * r, 0.5 + Math.sin(a * 2) * 0.25, 0.06, k % 2 ? [120, 255, 140] : [200, 120, 255]); } }
      if (mv === 'trash') for (let k = 0; k < 28; k++) { const fall = Math.min(1, Math.max(0, atkA * 2.2 - k * 0.07)), bounce = fall >= 1 ? Math.abs(Math.sin((atkA * 2.2 - k * 0.07 - 1) * 9)) * 0.08 * Math.max(0, 1 - (atkA * 2.2 - k * 0.07 - 1)) : 0; dot(pose.x + Math.cos(k * 2.1) * (0.4 + (k % 3) * 0.35) + Math.cos(pose.ang) * 1.6, pose.y + Math.sin(k * 2.1) * (0.4 + (k % 3) * 0.35) + Math.sin(pose.ang) * 1.6, 1 - fall * 0.92 + bounce, 0.08 + (k % 3) * 0.02, [[150, 156, 166], [201, 138, 60], [70, 70, 76], [90, 140, 70]][k % 4]); }
      // SMASH (Smashley): the leap, the slam -- a shock ring across the floor, boards and junk thrown up at you, a flash.
      if (mv === 'smash' && atkA >= 0.4) { const imp = atkA - 0.4;
        for (let k = 0; k < 36; k++) { const a = k / 36 * Math.PI * 2, r = 0.2 + imp * 4.2; dot(B[0] + Math.cos(a) * r, B[1] + Math.sin(a) * r, 0.02, 0.035, [255, 240, 200]); }
        for (let k = 0; k < 30; k++) { const a = k * 2.399, sp = 0.6 + (k % 5) * 0.12, ph = Math.min(1, imp * 2.4), r = 0.25 + ph * sp * 1.6; dot(B[0] + Math.cos(a) * r + (pose.x - B[0]) * ph * 0.3, B[1] + Math.sin(a) * r + (pose.y - B[1]) * ph * 0.3, 0.05 + Math.sin(ph * Math.PI) * (0.3 + (k % 4) * 0.1), 0.035 + (k % 3) * 0.015, [[120, 84, 50], [160, 160, 150], [80, 200, 70], [230, 226, 210]][k % 4], k % 2 === 0); }
        if (imp < 0.06) for (let i = 0; i < data.length; i += 4) scr(i, [210, 255, 200], 0.6 * (1 - imp / 0.06)); }
      // SABER (Jedi Squirrel): the blade hums on beside it, grows to full length, then swings -- and a green wave comes at you.
      if (mv === 'saber') { const lx = -Math.sin(pose.ang), ly = Math.cos(pose.ang), len = 0.85 * Math.min(1, atkA / 0.15), sw = atkA < 0.35 ? 0 : Math.sin((atkA - 0.35) * 9) * 0.55, hum = 0.9 + 0.1 * Math.sin(tm * 40);
        const bx = B[0] + (pose.x - B[0]) * 0.1 + lx * 0.38, by = B[1] + (pose.y - B[1]) * 0.1 + ly * 0.38;
        glowAt(bx, by, 0.55, 0.9, [120, 255, 140], 0.45 * env * hum);
        for (let k = 0; k <= 24; k++) { const q = k / 24 * len, x = bx + lx * sw * q, y = by + ly * sw * q, z = 0.28 + q * (1 - Math.abs(sw) * 0.3); dot(x, y, z, 0.045 * hum, [110, 255, 130]); }
        for (let k = 0; k <= 24; k++) { const q = k / 24 * len, x = bx + lx * sw * q, y = by + ly * sw * q, z = 0.28 + q * (1 - Math.abs(sw) * 0.3); dot(x, y, z, 0.018, [240, 255, 240]); }
        if (atkA > 0.4) stream(16, 1.1, 1.2, 0.6, 0.45, 0.05, [[120, 255, 140], [220, 255, 220]]); }
      // CHOMP: the jaws snap shut on the screen at the lunge's peak.
      if (mv === 'chomp' && lunge > 0.55) { const shut = Math.min(1, (lunge - 0.55) / 0.2) * VH * 0.32; for (let x = 0; x < VW; x++) { const tooth = (x % 12) < 6 ? (x % 12) : 12 - (x % 12), hT = shut + tooth * 1.4; for (let y = 0; y < VH; y++) if (y < hT || y > VH - hT) scr((y * VW + x) * 4, [245, 240, 225], 1); } }
      // FLOOD: the water rises up the screen, waves on top.
      if (mv === 'flood') { const lvl = VH - env * VH * 0.38; for (let x = 0; x < VW; x++) { const top = Math.floor(lvl + Math.sin(x * 0.18 + tm * 5) * 2 + Math.sin(x * 0.05 - tm * 3) * 2); for (let y = Math.max(0, top); y < VH; y++) { const i = (y * VW + x) * 4, foam = y - top < 2; if (FRONT) { scr(i, foam ? [220, 240, 255] : [30, 100, 180], foam ? 0.95 : 0.45); continue; } data[i] = foam ? 220 : data[i] * 0.35 + 20; data[i + 1] = foam ? 240 : data[i + 1] * 0.45 + 80; data[i + 2] = foam ? 255 : data[i + 2] * 0.5 + 150; } } }
      // The whole room takes the attack's colour.
      // SNATCH: it grabs your flashlight -- the room goes dark, then it's back.
      const dark = mv === 'snatch' ? 0.15 + 0.85 * (1 - Math.max(0, Math.min(1, (atkA - 0.35) / 0.08, (0.8 - atkA) / 0.08))) : 1;
      const tint = mv === 'snatch' ? [dark, dark, dark * 1.05] : { fire: [1.25, 0.95, 0.7], curse: [0.7, 1.2, 0.85], barrage: [1.08, 1.08, 1.08], flood: [0.85, 0.95, 1.15], smash: [0.95, 1.1, 0.9], saber: [0.85, 1.12, 0.9] }[mv];
      const e2 = mv === 'snatch' ? 1 : env;
      if (tint && !FG) for (let i = 0; i < data.length; i += 4) { data[i] *= 1 + (tint[0] - 1) * e2; data[i + 1] *= 1 + (tint[1] - 1) * e2; data[i + 2] *= 1 + (tint[2] - 1) * e2; }
    }
    // THE KNOCKOUT: the boss blows apart into pieces that tumble and fall; a
    // spray of gold coins flies at you (in front of the hosts when it's close).
    const kt = (clockNow - koAt) / 2600;
    if (kt >= 0 && kt < 1 && bossRect && bossPx) {
      const { scx, top, size, tY: bTY } = bossRect, bs = Math.max(2, Math.floor(size / 8)), T6 = kt * 6;
      if (!FG) for (let gy = 0; gy < 8; gy++) for (let gx = 0; gx < 8; gx++) {
        const ox = scx - (size >> 1) + gx * bs + (gx - 3.5) * bs * 0.9 * T6 * 0.6, oy = top + gy * bs - (8 - gy) * bs * 0.35 * T6 + 0.9 * bs * T6 * T6, fl = Math.max(0, 1 - kt * 4);
        for (let yy = 0; yy < bs; yy++) for (let xx = 0; xx < bs; xx++) { const X = Math.floor(ox + xx), Y = Math.floor(oy + yy); if (X < 0 || X >= VW || Y < 0 || Y >= VH || bTY > zbuf[X] + 0.5) continue;
          const bi = ((Math.floor((gy * bs + yy) / size * bossPx.h)) * bossPx.w + Math.floor((gx * bs + xx) / size * bossPx.w)) * 4; if (bossPx.data[bi + 3] < 128) continue;
          const i = (Y * VW + X) * 4; data[i] = bossPx.data[bi] + (255 - bossPx.data[bi]) * fl; data[i + 1] = bossPx.data[bi + 1] + (255 - bossPx.data[bi + 1]) * fl; data[i + 2] = bossPx.data[bi + 2] + (255 - bossPx.data[bi + 2]) * fl; } }
      const Bk = map.layout.bossAt || [map.layout.boss[0] + map.layout.boss[2] / 2, map.layout.boss[1] + map.layout.boss[3] / 2];
      for (let k = 0; k < 36; k++) { const ph = Math.min(1, kt * 1.8 + (k % 6) * 0.03), wob = Math.sin(k * 2.4) * 1.1 * ph, z = 0.6 + Math.sin(ph * Math.PI) * 0.35 - ph * 0.3 + Math.cos(k * 1.7) * 0.1;
        const x = Bk[0] + (pose.x - Bk[0]) * ph * 0.92 - Math.sin(pose.ang) * wob, y = Bk[1] + (pose.y - Bk[1]) * ph * 0.92 + Math.cos(pose.ang) * wob, rx = x - pose.x, ry = y - pose.y, tX = inv * (dirY * rx - dirX * ry), tY = inv * (-planeY * rx + planeX * ry); if (tY <= 0.25) continue;
        const sx = Math.floor((VW / 2) * (1 + tX / tY)), sy = horizon + Math.floor((0.5 - z) * VH / tY), r = Math.max(1, Math.round(0.035 * VH / tY * BOOST)), spin = Math.abs(Math.sin(tm * 9 + k));
        for (let yy = -r; yy <= r; yy++) for (let xx = -Math.ceil(r * spin); xx <= Math.ceil(r * spin); xx++) { const X = sx + xx, Y = sy + yy; if (X < 0 || X >= VW || Y < 0 || Y >= VH || tY > zbuf[X] + 0.3) continue; fx((Y * VW + X) * 4, xx === 0 ? [255, 250, 200] : [255, 200, 40], 1, tY); } }
      if (kt < 0.1) for (let i = 0; i < data.length; i += 4) scr(i, [255, 255, 255], 0.55 * (1 - kt / 0.1));
    }
    // Arriving on a new floor: the light comes up.
    const arr = (clockNow - arriveAt) / 1500; if (!FG && arr >= 0 && arr < 1) { const k = arr * arr; for (let i = 0; i < data.length; i += 4) { data[i] *= k; data[i + 1] *= k; data[i + 2] *= k; } }
    // A boss up: the room flushes red.
    if (boss && !FG) for (let i = 0; i < data.length; i += 4) data[i] = Math.min(255, data[i] * 1.18 + 10);
    // A chest opening: a burst of gold flying up and out, and a flash of light (2.5 seconds).
    for (const pr of props) { if (pr.kind !== 'chest' || !(clockNow - (chestBurst[pr.idx] ?? -1e9) < 2500)) continue; const b = (clockNow - chestBurst[pr.idx]) / 2500;
      glowAt(pr.x, pr.y, 0.4, 0.9 * (1 - b) + 0.2, [255, 236, 150], 0.7 * (1 - b));
      for (let k = 0; k < 40; k++) { const a = k * 2.399, sp = 0.35 + (k % 7) * 0.08, r = sp * b * 1.4, z = 0.25 + b * (1.1 + (k % 5) * 0.12) - b * b * 1.2;
        const rx = pr.x + Math.cos(a) * r - pose.x, ry = pr.y + Math.sin(a) * r - pose.y, tX = inv * (dirY * rx - dirX * ry), tY = inv * (-planeY * rx + planeX * ry); if (tY <= 0.25) continue;
        const sx = Math.floor((VW / 2) * (1 + tX / tY)), sy = horizon + Math.floor((0.5 - z) * VH / tY), w = Math.round((tY < 2 ? 2 : 1) * BOOST);
        for (let yy = sy; yy < sy + w; yy++) for (let xx = sx; xx < sx + w; xx++) { if (xx < 0 || xx >= VW || yy < 0 || yy >= VH || tY > zbuf[xx] + 0.2) continue; fx((yy * VW + xx) * 4, k % 3 ? [255, 214, 70] : [255, 255, 230], 1 - b * 0.6, tY); } } }
    // THE BIG SALE's burst: cardboard flaps and the store's comics, end over end, up and out at you.
    { const bt = (clockNow - bigAt) / 3400; if (bt >= 0.3 && bt < 1) { const b = (bt - 0.3) / 0.7, fx0 = Math.cos(pose.ang), fy0 = Math.sin(pose.ang);
      if (b < 0.06 && !FG) for (let i = 0; i < data.length; i += 4) scr(i, [255, 244, 200], 0.5 * (1 - b / 0.06));
      for (let n = 0; n < 30; n++) { const k = n % 3 - 1, ox = pose.x + fx0 * (1.9 + Math.abs(k) * 0.2) - fy0 * k * 0.55, oy = pose.y + fy0 * (1.9 + Math.abs(k) * 0.2) + fx0 * k * 0.55, a = n * 2.399, sp = 0.5 + (n % 5) * 0.12, ph = Math.min(1, b * 1.3 + (n % 4) * 0.02);
        const toward = n % 3 ? 0.95 : 0.5, x = ox + (pose.x - ox) * ph * toward + Math.cos(a) * sp * ph, y = oy + (pose.y - oy) * ph * toward + Math.sin(a) * sp * ph, z = 0.2 + Math.sin(ph * Math.PI) * (0.3 + (n % 3) * 0.1) + ph * 0.2;
        const rx = x - pose.x, ry = y - pose.y, tX = inv * (dirY * rx - dirX * ry), tY = inv * (-planeY * rx + planeX * ry); if (tY <= 0.2) continue;
        const sx = Math.floor((VW / 2) * (1 + tX / tY)), sy = horizon + Math.floor((0.5 - z) * VH / tY), flap = n >= 22, hh = Math.max(3, Math.round((flap ? 0.07 : 0.12) * VH / tY)), turn = Math.cos(tm * (6 + n % 3) + n * 1.3), ww = Math.max(1, Math.round(hh * 0.68 * Math.abs(turn)));
        const pd = !flap && pics.length ? pics[n % pics.length] : null;
        for (let yy = sy - (hh >> 1); yy < sy + (hh >> 1); yy++) for (let xx = sx - (ww >> 1); xx < sx + (ww >> 1) + 1; xx++) {
          if (xx < 0 || xx >= VW || yy < 0 || yy >= VH || tY > zbuf[xx] + 0.3) continue;
          const u = (xx - (sx - (ww >> 1))) / Math.max(1, ww), v = (yy - (sy - (hh >> 1))) / hh, edge = u < 0.06 || u > 0.94 || v < 0.04 || v > 0.96;
          let col = flap ? [196, 148, 88] : [[235, 60, 60], [60, 120, 235], [250, 210, 50], [70, 190, 90]][n % 4]; if (edge) col = [20, 16, 24]; else if (pd && turn > 0) { const ti = (Math.min(PIC_H - 1, Math.floor(v * PIC_H)) * PIC_W + Math.min(PIC_W - 1, Math.floor(u * PIC_W))) * 3; col = [pd[ti], pd[ti + 1], pd[ti + 2]]; } else if (!flap && v < 0.18) col = [245, 240, 225];
          fx((yy * VW + xx) * 4, col, 0.97, tY);
        } } } }
    // A sale landing on the boss: a white flash over everything (on the front layer, over the hosts).
    { const lt = map.layout.hw && !boss ? lightningAt(state.shed, tm) : 0; if (lt) for (let i = 0; i < data.length; i += 4) scr(i, [220, 230, 255], 0.42 * lt); }
    const hitT = (clockNow - hitAt) / 220; if (boss && hitT >= 0 && hitT < 1) for (let i = 0; i < data.length; i += 4) scr(i, [255, 255, 255], 0.38 * (1 - hitT));
    // Cold down there: your breath fogs in front of you now and then while you stand.
    const br = ((shared() + 1.3) % 4.6) / 1.6; if (fogMix > 0.6 && !walking && br < 1) { const cx = VW / 2, cy = VH * (0.86 - br * 0.25), rr = VH * (0.08 + br * 0.14);
      for (let yy = Math.max(0, Math.floor(cy - rr)); yy < Math.min(VH, cy + rr); yy++) for (let xx = Math.max(0, Math.floor(cx - rr * 1.6)); xx < Math.min(VW, cx + rr * 1.6); xx++) { const d = Math.hypot((xx - cx) / 1.6, yy - cy) / rr; if (d < 1) scr((yy * VW + xx) * 4, [225, 232, 240], 0.22 * (1 - d) * Math.sin(br * Math.PI)); } }
    // The bulbs themselves: little glowing dots up in the rafters.
    if (!FG) for (const b of near) {
      if (b.torch || b.win) continue; // a torch's flame is on its wall; a window is daylight
      const rx = b.x - pose.x, ry = b.y - pose.y, tX = inv * (dirY * rx - dirX * ry), tY = inv * (-planeY * rx + planeX * ry);
      if (tY <= 0.2) continue;
      const sx = Math.floor((VW / 2) * (1 + tX / tY)), sy = horizon - Math.floor(VH / tY * 0.42), r = Math.max(1, Math.floor(3 / tY));
      if (sx < 0 || sx >= VW || tY > zbuf[sx]) continue;
      const g = Math.min(1, b.f + 0.1);
      for (let yy = sy - r; yy <= sy + r; yy++) for (let xx = sx - r; xx <= sx + r; xx++) { if (xx < 0 || yy < 0 || xx >= VW || yy >= VH || (xx - sx) ** 2 + (yy - sy) ** 2 > r * r) continue; const i = (yy * VW + xx) * 4; data[i] = 255 * g; data[i + 1] = 236 * g; data[i + 2] = 170 * g; }
    }
    seenPic = nearPic ? { ...nearPic, at: clockNow } : seenPic;
    // No dither (store, 2026-11-11: "the graphics need to not have that
    // texture on them -- can't tell what they are"): clean colours, so the
    // items on the walls read on camera.
    tick++;
    // A sale: the lights pulse gold for a moment.
    { const sp = (clockNow - saleAt) / 700; if (!FG && sp >= 0 && sp < 1) for (let i = 0; i < data.length; i += 4) { const a = 0.16 * (1 - sp); data[i] += (255 - data[i]) * a; data[i + 1] += (214 - data[i + 1]) * a; data[i + 2] += (90 - data[i + 2]) * a; } }
    // The intro's black bars, top and bottom (not on the front layer over the hosts).
    if (!FG && introK >= 0 && introK < 1) { const bar = Math.round(VH * 0.12 * Math.min(1, introK / 0.08, (1 - introK) / 0.12)); for (let y = 0; y < bar; y++) for (let x = 0; x < VW; x++) { const i = (y * VW + x) * 4, j = ((VH - 1 - y) * VW + x) * 4; data[i] = data[i + 1] = data[i + 2] = 0; data[j] = data[j + 1] = data[j + 2] = 0; } }
    if (state.shed === EIGHT_BIT) nesify(data, VW, VH, FG);
    if (shk) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, VH); ctx.putImageData(img, shk[0], shk[1]); } else ctx.putImageData(img, 0, 0);
    // The holiday sheds: the chimney's stockings along the top (one per sale this floor, the buyer's name on each),
    // and the buyer's name with each sale's reaction.
    if (!FG && state.shed === 'THE CHIMNEY SHED' && stockings.length) { const fs = Math.max(8, Math.round(VH / 30)), n = 6, sw = VW / (n + 1); ctx.save(); ctx.fillStyle = '#5a3418'; ctx.fillRect(0, Math.round(VH * 0.035), VW, Math.max(3, Math.round(VH / 60)));
      stockings.forEach((nm, k) => { const x = Math.round(sw * (k + 1)), drop = hol?.kind === 'stocking' && k === stockings.length - 1 ? Math.max(0, 1 - holK() * 4) : 0, y = Math.round(VH * 0.05 - drop * VH * 0.2), sway = Math.sin(performance.now() / 500 + k) * 1.5, w = Math.max(6, Math.round(VH / 28)), h = Math.round(w * 1.8);
        ctx.fillStyle = k % 2 ? '#1f8a3c' : '#c8202e'; ctx.fillRect(x - w / 2 + sway, y + w * 0.4, w, h); ctx.fillRect(x - w / 2 + sway, y + w * 0.4 + h - w * 0.7, w * 1.6, w * 0.7); ctx.fillStyle = '#f4f4f4'; ctx.fillRect(x - w / 2 - 1 + sway, y, w + 2, w * 0.5);
        ctx.font = `bold ${fs}px sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; const t = nm.length > 8 ? nm.slice(0, 7) + '…' : nm; ctx.strokeText(t, x + sway, y + w * 0.4 + h + fs + 2); ctx.fillText(t, x + sway, y + w * 0.4 + h + fs + 2); });
      ctx.restore(); }
    if (!FG && hol?.name && holK() < 1) { const k = holK(), fs = Math.max(10, Math.round(VH / 14)), a = Math.min(1, k * 6, (1 - k) * 5), LBL = { icing: 'SWEET! @', skater: 'ON ICE: @', present: 'FOR @', flash: 'LIT! @', tray: 'FRESH (ISH) FOR @', stocking: 'STOCKING FOR @', burst: 'SNOW DAY FOR @' };
      ctx.save(); ctx.globalAlpha = a; ctx.font = `900 ${fs}px sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = Math.max(3, fs / 5); ctx.strokeStyle = '#7a0d16'; ctx.fillStyle = '#fff'; const t = (LBL[hol.kind] || '@') + hol.name, y = Math.round(VH * (hol.kind === 'stocking' ? 0.34 : 0.2)); ctx.strokeText(t, VW / 2, y); ctx.fillText(t, VW / 2, y); ctx.restore(); }
    // The security camera's labels: which camera, REC blinking, the time.
    if (camText) { const [cam, time] = camText.split('|'), fs = Math.max(8, Math.round(VH / 22)); ctx.save(); ctx.font = `bold ${fs}px monospace`; ctx.textBaseline = 'top'; ctx.fillStyle = '#e8ffe8'; ctx.fillText(cam, fs, VH - fs * 2.2); ctx.textAlign = 'right'; ctx.fillText(time, VW - fs, VH - fs * 2.2); if (Math.floor(clockNow / 500) % 2) { ctx.fillStyle = '#ff3030'; ctx.beginPath(); ctx.arc(VW - fs * 4.6, fs * 1.9, fs * 0.4, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#e8ffe8'; ctx.fillText('REC', VW - fs, fs * 1.4); } ctx.restore(); }
  }
  return {
    set, setBoss, onPeek: fn => { listeners.peek = fn; },
    // The 3D props' photos (scripts/prop-models.mjs bakeProps); null keeps the flat sprites.
    setModels(m) { models = m || null; },
    // A sale landing on the boss: the flash and a shake (both screens, at once).
    hit() { hitAt = performance.now(); },
    // Where a prop is on this canvas right now ({ x, y } in canvas pixels, y at its middle), or null off screen.
    screenOf(kind, idx) { const v = lastView, pr = props.find(p => p.kind === kind && p.idx === idx); if (!v || !pr) return null; const rx = pr.x - v.pose.x, ry = pr.y - v.pose.y, tX = v.inv * (v.dirY * rx - v.dirX * ry), tY = v.inv * (-v.planeY * rx + v.planeX * ry); if (tY <= 0.2) return null; const x = (VW / 2) * (1 + tX / tY), y = v.horizon + 0.25 * VH / tY; return x < -VW * 0.2 || x > VW * 1.2 ? null : { x, y, w: VW, h: VH }; },
    walking: () => walking,
    // The server's clock minus this computer's (ms), so every screen's camera keeps the same time.
    setClock(offsetMs) { clockOffset = Number(offsetMs) || 0; },
    // The mini-map, sharp, on any 2D canvas: what you've seen of this floor,
    // you (an arrow), the chests, locked long boxes, the cracked wall, the arena.
    drawMap(ctx, { cell = 6 } = {}) {
      const N = GRID, g = map.grid, z = map.zone, L = map.layout;
      let x0 = N, y0 = N, x1 = 0, y1 = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!g[y][x]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(N - 1, x1 + 1); y1 = Math.min(N - 1, y1 + 1);
      const W = (x1 - x0 + 1) * cell, H = (y1 - y0 + 1) * cell; if (ctx.canvas.width !== W || ctx.canvas.height !== H) { ctx.canvas.width = W; ctx.canvas.height = H; }
      ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#0b0612cc'; ctx.fillRect(0, 0, W, H);
      const X = x => (x - x0) * cell, Y = y => (y - y0) * cell, seen = (x, y) => revealed[Math.floor(y) * N + Math.floor(x)];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (!revealed[y * N + x]) continue;
        const c = g[y][x];
        ctx.fillStyle = c === 0 ? (z[y * N + x] ? '#5b5866' : '#a0703c') : c === 28 ? '#d9a640' : c === 23 || c === 19 && L.arena && x >= L.boss[0] - 1 && x <= L.boss[0] + L.boss[2] && y >= L.boss[1] - 1 && y <= L.boss[1] + L.boss[3] ? '#7a1f22' : (z[y * N + x] ? '#24212b' : '#3b2614');
        ctx.fillRect(X(x), Y(y), cell, cell);
      }
      const dot = (x, y, col, r = cell * 0.42) => { if (!seen(x, y)) return; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(x), Y(y), r, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.stroke(); };
      for (const pr of props) {
        if (pr.kind === 'chest') dot(pr.x, pr.y, state.chests?.[pr.idx] ? '#6b5a20' : '#ffd84a');
        if (pr.kind === 'lockbox') dot(pr.x, pr.y, state.boxes?.[pr.idx] ? '#6b5530' : '#e8c88a');
      }
      if (L.secret && seen(L.secret.wall[0] + 0.5, L.secret.wall[1] + 0.5)) { ctx.fillStyle = state.secret?.broken ? '#ffd84a' : '#9a96a6'; ctx.font = `${Math.round(cell * 1.4)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(state.secret?.broken ? '✦' : '▦', X(L.secret.wall[0] + 0.5), Y(L.secret.wall[1] + 0.5)); }
      if (L.boss && seen(L.boss[0] + L.boss[2] / 2, L.boss[1] + L.boss[3] / 2)) { ctx.font = `${Math.round(cell * 2.2)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('💀', X(L.boss[0] + L.boss[2] / 2), Y(L.boss[1] + L.boss[3] / 2)); }
      if (lastPose) { const p = lastPose, a = p.ang, r = cell * 1.3; ctx.save(); ctx.translate(X(p.x), Y(p.y)); ctx.rotate(a); ctx.fillStyle = '#7CFF4F'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(-r * 0.7, r * 0.65); ctx.lineTo(-r * 0.35, 0); ctx.lineTo(-r * 0.7, -r * 0.65); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
      return { w: W, h: H };
    },
    // The store item you're walking right past (its index in setPictures' list), for a sharp close-up.
    nearItem() { return seenPic && clockNow - seenPic.at < 400 ? seenPic.i : -1; },
    // The boss's attack in the arena: 'fire' | 'flood' | 'barrage' | 'chomp' | 'snatch' | 'curse' | 'trash'.
    attack(move) { atk = { move: ATTACKS.includes(move) ? move : 'chomp', at: performance.now() }; },
    // A BIG SALE (2026-12-07): long boxes drop in ahead of you, shake, burst, and the store's comics fly out at you.
    bigSale() { bigAt = performance.now(); },
    // A SALE: the courier brings it in (idx: the sold item's picture, -1 for none); in THE GARAGE the van pulls up too.
    // (2026-12-07: "Off this week. On next week and only in the garage shed. And I like the books piling up"): with
    // courier false the sold book just drops onto the pile (no courier), the pile grows all floor.
    sale(idx = -1, { courier: withCourier = true, kind: pileKind = 'comics', inView = false } = {}) { const now = performance.now(); saleAt = now; const p = lastPose; if (!p) return; const vd = inView && lastView ? Math.hypot(lastView.dirX, lastView.dirY) || 1 : 0, fx = vd ? lastView.dirX / vd : Math.cos(p.ang), fy = vd ? lastView.dirY / vd : Math.sin(p.ang), side = (parcels.length % 3 - 1) * 0.45, open = (x, y) => map.grid[Math.floor(y)]?.[Math.floor(x)] === 0;
      let far = 3.6; while (far > 1.8 && !open(p.x + fx * far, p.y + fy * far)) far -= 0.3; let dx = p.x + fx * 1.4 - fy * side, dy = p.y + fy * 1.4 + fx * side; if (!open(dx, dy)) { dx = p.x + fx * 1.4; dy = p.y + fy * 1.4; }
      const id = Number.isInteger(idx) ? idx : -1;
      if (!withCourier) { const near = parcels.filter(q => Math.hypot(q.x - dx, q.y - dy) < 0.3).length; parcels.push({ x: dx, y: dy, idx: id, at: now, stack: near, kind: pileKind }); if (parcels.length > 16) parcels.shift(); return; }
      courier = { at: now, idx: id, sx: p.x + fx * far, sy: p.y + fy * far, dx, dy, dropped: false }; },
    // A SALE IN A HOLIDAY SHED (2026-12-10): that shed's own reaction, with the buyer's name. False elsewhere.
    holiday(buyer = '') { const kind = HOLIDAY_SALE[state.shed]; if (!kind) return false; const name = String(buyer || '').replace(/^@/, '').slice(0, 18); hol = { kind, at: performance.now(), name };
      if (kind === 'present' || kind === 'tray') this.sale(-1, { courier: false, inView: true, kind: kind === 'tray' ? 'cookietray' : parcels.length % 2 ? 'present2' : 'present' });
      if (kind === 'stocking') { stockings.push(name || 'A FRIEND'); if (stockings.length > 6) stockings.shift(); }
      return true; },
    // STREAM BOOST on or off.
    setBoost(on) { BOOST = on === false ? 1 : 1.8; },
    // THE GARAGE IN 3D: stop drawing (the 3D scene takes over) but keep walking; its camera, and what's on the floor.
    setHeadless(on) { headless = !!on; if (!on) cam3 = null; },
    camera: () => cam3,
    scene: () => ({ map, props, state, pics, courier: courierAt(performance.now()), parcels }),
    // The boss walks out: into the arena, the camera snaps round onto it and pushes in, then (3 s in) its signature move.
    intro(move) { introAt = performance.now(); clearTimeout(introT); introT = setTimeout(() => { atk = { move: ATTACKS.includes(move) ? move : 'chomp', at: performance.now() }; }, 3000); },
    // Where the camera's looking right now (the props in front follow the hall, not the screen).
    view() { return { look, pitch: pitchNow, scout: scoutNow, fov: FOV }; },
    // The host's joystick: { yaw, pitch } (-1..1) to look; { action: 'scout' | 'back' }.
    setCamera(c = {}) { const now = performance.now(); if (c.action === 'scout') scoutAt = now; else if (c.action === 'back') backAt = now; else manual = { yaw: Math.max(-1, Math.min(1, Number(c.yaw) || 0)), pitch: Math.max(-1, Math.min(1, Number(c.pitch) || 0)), at: now }; },
    // The store's item photos for the walls (from loadPicture).
    // Order kept (a photo that didn't load is a gap), so the overlay's items match.
    setPictures(list, kinds = []) { pics = (list || []).slice(0, 24); picKinds = kinds.slice(0, pics.length); while (picKinds.length < pics.length) picKinds.push('card'); },
    start() { if (!raf) raf = requestAnimationFrame(frame); },
    stop() { cancelAnimationFrame(raf); raf = 0; },
    // For tests: where the walker is.
    floor: () => state.floor,
    peekState: () => ({ shown, target, peeking: Date.now() < peekUntil, label: peek?.label || '' }),
    drawNow: draw,
  };
}
