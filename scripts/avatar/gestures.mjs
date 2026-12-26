// Gesture triggers from tracking. Each one has to be held (so a passing hand never fires it), then waits out a
// cooldown, and has to be let go before it can fire again. Whether a gesture does anything on the show is up to the
// arm switch in the dashboard (the room checks it), so nothing fires unless the hosts turned gestures on.
// Coordinates are MediaPipe world landmarks: metres, y pointing DOWN.
import { POSE } from './solve.mjs';

export const GESTURES = { handsUp: 'celebrate', thumbsUp: 'thumbsUp' };
const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// Both wrists above the head.
export function handsUp(pose) {
  const w = pose?.world; if (!w) return false;
  const n = w[POSE.nose], l = w[POSE.lWrist], r = w[POSE.rWrist];
  if (!n || !l || !r || Math.min(n.visibility ?? 1, l.visibility ?? 1, r.visibility ?? 1) < 0.5) return false;
  return l.y < n.y - 0.08 && r.y < n.y - 0.08;
}
// A fist with the thumb straight up.
export function thumbUp(hand) {
  if (!hand || hand.length !== 21) return false;
  const wrist = hand[0];
  const curled = [[8, 5], [12, 9], [16, 13], [20, 17]].every(([tip, base]) => d(hand[tip], wrist) < d(hand[base], wrist) * 1.25);
  const thumbOut = d(hand[4], wrist) > d(hand[3], wrist) && hand[4].y < hand[5].y - 0.025 && hand[4].y < hand[3].y;
  return curled && thumbOut;
}
// A decoded frame (wire.mjs) -> the gesture showing now, or ''.
export function gestureIn(frame) {
  if (handsUp(frame?.pose)) return 'handsUp';
  if (thumbUp(frame?.hands?.left?.world) || thumbUp(frame?.hands?.right?.world)) return 'thumbsUp';
  return '';
}

export class GestureWatcher {
  constructor({ holdMs = 500, cooldownMs = 4000 } = {}) { Object.assign(this, { holdMs, cooldownMs }); this.cur = ''; this.since = 0; this.fired = ''; this.lastAt = -Infinity; }
  // Returns the gesture name the moment it counts, else ''.
  update(name, t) {
    if (name !== this.cur) { this.cur = name; this.since = t; if (name !== this.fired) this.fired = ''; }
    if (!name || this.fired === name || t - this.since < this.holdMs || t - this.lastAt < this.cooldownMs) return '';
    this.fired = name; this.lastAt = t;
    return name;
  }
}
