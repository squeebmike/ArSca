// Store, 2026-12-29 (testing the blank cartoon): "The thing we're kind of missing is depth ... If I move my hand back
// and forth ... It doesn't go away from the camera. Also ... if I raise my right hand, it's raising his right hand, but
// I need to be mirrored." Runs on a tracked frame before solve() and before it is sent to the stage, so the stage
// needs no changes. Pure data in, new data out (the input frame is not changed).
//
// Depth. MediaPipe's pose z is very flat for arms reaching toward the camera. Each arm segment's real length is
// measured once at CALIBRATE (arms stretched out; store, 2026-12-30: the old "longest it has ever looked" guess pushed
// arms forward that weren't reaching); when it looks shorter on camera, the missing length is depth:
// z = sqrt(L^2 - seen^2), past a dead zone and smoothed. MediaPipe's own z picks the sign when it is
// sure; otherwise the arm is taken to reach toward the camera (reaching behind you is rare on a show).
//
// Mirror. Raise your right hand and the avatar's hand on that same side of the screen goes up, like a mirror: every
// left/right landmark pair swaps and x flips (pose, hands, face turn, and the left/right face blendshapes).

// MediaPipe pose landmark pairs (left, right).
const PAIRS = [[1, 4], [2, 5], [3, 6], [7, 8], [9, 10], [11, 12], [13, 14], [15, 16], [17, 18], [19, 20], [21, 22], [23, 24], [25, 26], [27, 28], [29, 30], [31, 32]];
const SWAP = (() => { const m = Array.from({ length: 33 }, (_, i) => i); for (const [a, b] of PAIRS) { m[a] = b; m[b] = a; } return m; })();
// Share of the shoulder-to-shoulder width an arm segment can be (MediaPipe shoulder points sit ~0.33 m apart; an upper
// arm is ~0.29 m, a forearm ~0.26 m). Learned lengths are kept under this times 1.2 so one bad frame can't inflate them.
const RATIO = { upper: 0.88, lower: 0.8 };
// Before an arm has been seen stretched out, assume at least this share of the shoulder width (on the short side, so a
// straight arm hanging at your side never gets pushed forward).
const FLOOR = { upper: 0.7, lower: 0.62 };
const ARMS = { left: [11, 13, 15], right: [12, 14, 16] };

const mirrorPoint = p => (p ? { ...p, x: -p.x } : p);
const mirrorImagePoint = p => (p ? { ...p, x: 1 - p.x } : p);
const swapList = (list, f) => (Array.isArray(list) && list.length === 33 ? SWAP.map(i => f(list[i])) : list);

export function mirrorFrame(frame) {
  const out = { ...frame };
  if (frame.pose) out.pose = { ...frame.pose, world: swapList(frame.pose.world, mirrorPoint), image: swapList(frame.pose.image, mirrorImagePoint) };
  if (Array.isArray(frame.hands)) out.hands = frame.hands.map(h => ({
    ...h,
    world: h.world?.map(mirrorPoint), image: h.image?.map(mirrorImagePoint),
    label: h.label === 'Left' ? 'Right' : h.label === 'Right' ? 'Left' : h.label,
  }));
  if (frame.face) {
    const face = { ...frame.face };
    if (face.matrix && face.matrix.length >= 16) {
      // M' = S M S with S = diag(-1, 1, 1, 1): flip every entry in exactly one of row 0 / column 0 (column-major).
      const m = Array.from(face.matrix);
      for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++) if ((row === 0) !== (col === 0)) m[col * 4 + row] = -m[col * 4 + row];
      face.matrix = m;
    }
    if (face.blendshapes) {
      const bs = {};
      for (const [k, v] of Object.entries(face.blendshapes)) bs[k.replace(/Left$/, '\u0000').replace(/Right$/, 'Left').replace('\u0000', 'Right')] = v;
      face.blendshapes = bs;
    }
    if (face.image) face.image = face.image.map(mirrorImagePoint);
    out.face = face;
  }
  return out;
}

const len3 = (a, b) => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
const len2 = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

// Measured arm lengths, as shares of the shoulder width, from pose world points with the arms stretched out (the
// CALIBRATE step asks for that). The longer-looking of the two sides counts; anything outside believable limits is
// clamped. Returns { upper, lower } or null when the arms weren't seen.
export function measureArms(worlds = [], { minVisibility = 0.5 } = {}) {
  const got = { upper: [], lower: [] };
  for (const w of worlds) {
    if (!Array.isArray(w) || w.length !== 33 || !w[11] || !w[12]) continue;
    const sh = len3(w[11], w[12]);
    if (!(sh > 0.05)) continue;
    for (const [s, e, wr] of Object.values(ARMS)) {
      if (![s, e, wr].every(i => (w[i]?.visibility ?? 1) > minVisibility)) continue;
      got.upper.push(len3(w[s], w[e]) / sh); got.lower.push(len3(w[e], w[wr]) / sh);
    }
  }
  if (got.upper.length < 3) return null;
  const pick = (list, seg) => { const v = list.sort((x, y) => x - y)[Math.floor(list.length * 0.75)]; return Math.min(RATIO[seg] * 1.15, Math.max(FLOOR[seg], v)); };
  return { upper: pick(got.upper, 'upper'), lower: pick(got.lower, 'lower') };
}

// Arm reach that looks shorter than this share of the arm is ignored (a bent or slightly turned arm, tracking wobble):
// depth only shows up for a real reach toward the camera, and grows smoothly from there.
export const DEPTH = { dead: 0.3, follow: 0.35 };

// state: a plain object kept by the caller between frames. state.arms = measured lengths (measureArms) when calibrated;
// without them, typical lengths are used. Returns a frame with arm depth filled in.
export function addArmDepth(frame, state = {}, { minVisibility = 0.5 } = {}) {
  const w = frame.pose?.world;
  if (!Array.isArray(w) || w.length !== 33) return frame;
  const ls = w[11], rs = w[12];
  if (!ls || !rs) return frame;
  const shoulders = len3(ls, rs);
  if (!(shoulders > 0.05)) return frame;
  state.dz = state.dz || {};
  const world = w.map(p => ({ ...p }));
  for (const [side, [s, e, wr]] of Object.entries(ARMS)) {
    const seen = [s, e, wr].every(i => (world[i]?.visibility ?? 1) > minVisibility);
    if (!seen) { for (const seg of ['upper', 'lower']) delete state.dz[side + seg]; continue; }
    for (const [seg, a, b] of [['upper', s, e], ['lower', e, wr]]) {
      const key = side + seg;
      // Not calibrated: on the short side of typical, so an arm hanging at your side is never pushed forward.
      const L = (state.arms?.[seg] || RATIO[seg] * 0.85) * shoulders, flat = len2(world[a], world[b]);
      const need = Math.sqrt(Math.max(0, L * L - flat * flat)), dead = DEPTH.dead * L;
      // Past the dead zone, scaled so a segment pointing straight at the camera still gets its whole length.
      const reach = need <= dead ? 0 : (need - dead) * L / (L - dead);
      const mpDz = w[b].z - w[a].z; // MediaPipe: negative = toward the camera
      const sign = Math.abs(mpDz) > 0.35 * need && need > 0 ? Math.sign(mpDz) : -1;
      const target = reach > Math.abs(mpDz) ? reach * sign : mpDz;
      const prev = state.dz[key];
      const dz = prev == null ? target : prev + (target - prev) * DEPTH.follow;
      state.dz[key] = dz;
      // Move this joint (and everything after it on the arm) to the new depth.
      const shift = world[a].z + dz - world[b].z;
      for (const i of b === e ? [e, wr] : [wr]) world[i].z += shift;
    }
  }
  return { ...frame, pose: { ...frame.pose, world } };
}

export function prepareFrame(frame, { mirror = true, depth = true, state = {} } = {}) {
  let f = frame;
  if (mirror) f = mirrorFrame(f);
  if (depth) f = addArmDepth(f, state);
  return f;
}
