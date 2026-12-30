// Arms that can't go through the body or through each other (store, 2026-12-30: "Can we have it have, you know,
// collisions so that way my arms can't cross, my arms can't go in my body, all that kind of shit?").
//
// Works on the tracked arm points before the arm bones are aimed, in avatar space (+X the avatar's left, +Y up, +Z
// toward the camera), scaled to the person's own shoulder width so it fits anyone. The torso is a rounded column from
// the shoulders to the hips and the head a ball; an elbow, wrist or the middle of a forearm that ends up inside is
// pushed out to the surface (the shortest way). The two forearms are thick rods: when they get closer than their
// thickness they are pushed apart -- and when they cross, the one that was nearer the camera stays in front.
import * as THREE from '../../assets/vendor/three-0.160.0.module.min.js';

// Shares of the shoulder width (shoulder joint to shoulder joint).
export const BODY_SHAPE = { halfWidth: 0.4, halfDepth: 0.28, top: 0.05, bottom: -1.7, headUp: 0.62, headForward: 0.05, headRadius: 0.27, armRadius: 0.085 };

const V = () => new THREE.Vector3();

// Closest points between segments p1-q1 and p2-q2: { s, t, c1, c2 } (s, t from 0 to 1 along each).
export function closestSegments(p1, q1, p2, q2) {
  const d1 = V().subVectors(q1, p1), d2 = V().subVectors(q2, p2), r = V().subVectors(p1, p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r);
  let s = 0, t = 0;
  if (a < 1e-12 && e < 1e-12) { s = t = 0; }
  else if (a < 1e-12) { t = Math.min(1, Math.max(0, f / e)); }
  else {
    const c = d1.dot(r);
    if (e < 1e-12) { s = Math.min(1, Math.max(0, -c / a)); }
    else {
      const b = d1.dot(d2), den = a * e - b * b;
      s = den > 1e-12 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    }
  }
  return { s, t, c1: p1.clone().addScaledVector(d1, s), c2: p2.clone().addScaledVector(d2, t) };
}

// pts: { lShoulder, rShoulder, lElbow, rElbow, lWrist, rWrist } as Vector3 (changed in place), up: the body's up
// direction (Vector3, unit). Returns how many pushes were made (0 = nothing touched).
export function keepArmsOut(pts, up = new THREE.Vector3(0, 1, 0), shape = BODY_SHAPE) {
  const { lShoulder: L, rShoulder: R } = pts;
  if (!L || !R) return 0;
  const sw = L.distanceTo(R);
  if (!(sw > 0.05)) return 0;
  const X = V().subVectors(L, R).normalize(), Y = up.clone().sub(X.clone().multiplyScalar(X.dot(up))).normalize(), Z = V().crossVectors(X, Y);
  const C = V().addVectors(L, R).multiplyScalar(0.5);
  const hx = shape.halfWidth * sw, hz = shape.halfDepth * sw, top = shape.top * sw, bottom = shape.bottom * sw;
  const head = C.clone().addScaledVector(Y, shape.headUp * sw).addScaledVector(Z, shape.headForward * sw), hr = shape.headRadius * sw;
  const rod = shape.armRadius * sw;
  let pushes = 0;
  // How far a point must move to leave the torso / head (a zero vector when it is outside).
  const outOfBody = p => {
    const d = V().subVectors(p, C), u = d.dot(X), v = d.dot(Y), w = d.dot(Z), out = V();
    if (v < top && v > bottom) {
      const ex = hx + rod, ez = hz + rod, k = Math.hypot(u / ex, w / ez);
      if (k < 1) {
        // A hand inside the chest goes out the front (where hands live on a show) unless it is clearly at the side or
        // behind, where it goes out the nearest way.
        let nu, nw;
        if (w > -0.3 * ez && Math.abs(u) < 0.85 * ex) { nu = u; nw = ez * Math.sqrt(1 - (u / ex) ** 2); }
        else { nu = k > 1e-6 ? u / k : 0; nw = k > 1e-6 ? w / k : ez; }
        out.addScaledVector(X, nu - u).addScaledVector(Z, nw - w);
      }
    }
    const h = V().subVectors(p, head), hd = h.length(), lim = hr + rod;
    if (hd < lim) out.add(hd > 1e-6 ? h.multiplyScalar((lim - hd) / hd) : Z.clone().multiplyScalar(lim));
    return out;
  };
  const bodyPass = () => {
    for (const s of ['l', 'r']) {
      const E = pts[s + 'Elbow'], W = pts[s + 'Wrist'];
      if (!E || !W) continue;
      let o = outOfBody(E); if (o.lengthSq() > 0) { E.add(o); W.add(o); pushes++; }
      o = outOfBody(W); if (o.lengthSq() > 0) { W.add(o); pushes++; }
      const mid = V().addVectors(E, W).multiplyScalar(0.5);
      o = outOfBody(mid); if (o.lengthSq() > 0) { E.add(o); W.add(o); pushes++; }
    }
  };
  // Two rods: keep them a rod's thickness apart. Only the points named in `move` are moved.
  const apart = (a1, b1, a2, b2, move1, move2) => {
    const c = closestSegments(a1, b1, a2, b2), gap = 2 * rod;
    const n = V().subVectors(c.c1, c.c2);
    let d = n.length();
    if (d >= gap) return;
    // Crossing (or nearly touching side by side at one depth): keep whichever was nearer the camera in front.
    if (d < 0.3 * gap || Math.abs(n.dot(Z)) > 0.5 * d) { const front = n.dot(Z) >= 0 ? 1 : -1; n.copy(Z).multiplyScalar(front); d = 0; }
    else n.multiplyScalar(1 / d);
    const push = gap - d, share = move1 && move2 ? 0.5 : 1;
    // Spread over the two ends so the touching point itself moves the whole amount.
    const k1 = push * share / ((1 - c.s) ** 2 + c.s ** 2), k2 = push * share / ((1 - c.t) ** 2 + c.t ** 2);
    if (move1) { a1.addScaledVector(n, k1 * (1 - c.s)); b1.addScaledVector(n, k1 * c.s); }
    if (move2) { a2.addScaledVector(n, -k2 * (1 - c.t)); b2.addScaledVector(n, -k2 * c.t); }
    pushes++;
  };
  const armPass = () => {
    const { lElbow: lE, lWrist: lW, rElbow: rE, rWrist: rW } = pts;
    if (!lE || !lW || !rE || !rW) return;
    apart(lE, lW, rE, rW, true, true);
    // A forearm crossing over the other arm's upper arm (arms folded): the forearm moves, the shoulder can't.
    apart(lE, lW, R, rE, true, false);
    apart(rE, rW, L, lE, true, false);
  };
  bodyPass(); armPass(); armPass(); bodyPass();
  return pushes;
}
