// Smoothing for Avatar Studio. A One Euro filter (Casiez et al. 2012) per number: heavy smoothing when you hold still
// (no jitter), light when you move fast (little lag). Rotations are smoothed by slerping toward the newest solve with
// the same speed-dependent amount. Tracking loss: a part not seen for `holdMs` eases back to its rest pose.
import * as THREE from '../../assets/vendor/three-0.160.0.module.min.js';

const IDENTITY = new THREE.Quaternion();
const alpha = (cutoff, dt) => { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); };

export class OneEuro {
  constructor({ minCutoff = 1.2, beta = 0.02, dCutoff = 1 } = {}) { Object.assign(this, { minCutoff, beta, dCutoff }); this.x = null; this.dx = 0; this.t = null; }
  filter(x, t) {
    if (this.x === null || this.t === null || !(t > this.t)) { this.x = x; this.t = t; return x; }
    const dt = (t - this.t) / 1000; this.t = t;
    const dx = (x - this.x) / dt, ad = alpha(this.dCutoff, dt);
    this.dx = ad * dx + (1 - ad) * this.dx;
    const a = alpha(this.minCutoff + this.beta * Math.abs(this.dx), dt);
    this.x = a * x + (1 - a) * this.x;
    return this.x;
  }
  reset() { this.x = null; this.t = null; this.dx = 0; }
}

// Landmark lists ([{x,y,z,visibility}]) smoothed point by point.
export class LandmarkFilter {
  constructor(opts) { this.opts = opts; this.f = []; }
  filter(points, t) {
    if (!points) return null;
    return points.map((p, i) => {
      const f = this.f[i] || (this.f[i] = [new OneEuro(this.opts), new OneEuro(this.opts), new OneEuro(this.opts)]);
      return { ...p, x: f[0].filter(p.x, t), y: f[1].filter(p.y, t), z: f[2].filter(p.z, t) };
    });
  }
  reset() { this.f = []; }
}

// Rotations per bone: follow the solve with a speed-dependent slerp; ease to rest once a part has been lost.
// `rest` ({ bone: Quaternion }, e.g. the idle pose from moves.mjs) is where untracked bones sit and lost ones go back
// to -- arms relaxed at the sides rather than a T-pose. Without it they go back to the model's own rest pose.
export class PoseSmoother {
  constructor({ minCutoff = 2.5, beta = 0.6, holdMs = 250, fadeMs = 600, rest = {} } = {}) { Object.assign(this, { minCutoff, beta, holdMs, fadeMs }); this.q = {}; this.seen = {}; this.speed = {}; this.t = null; this.setRest(rest); }
  setRest(rest = {}) { this.rest = rest; for (const [n, q] of Object.entries(rest)) if (!this.q[n]) this.q[n] = q.clone(); }
  // target: { bone: Quaternion }, t ms. Returns the smoothed { bone: Quaternion } for every bone ever seen.
  update(target, t) {
    const dt = this.t == null ? 1 / 60 : Math.max(1e-3, (t - this.t) / 1000); this.t = t;
    for (const [name, q] of Object.entries(target)) {
      this.seen[name] = t;
      const cur = this.q[name] || (this.q[name] = q.clone());
      const ang = cur.angleTo(q), sp = ang / dt;
      this.speed[name] = 0.7 * (this.speed[name] || 0) + 0.3 * sp;
      cur.slerp(q, alpha(this.minCutoff + this.beta * this.speed[name], dt));
    }
    for (const name of Object.keys(this.q)) {
      if (name in target) continue;
      const lost = t - (this.seen[name] || 0);
      if (lost > this.holdMs) this.q[name].slerp(this.rest[name] || IDENTITY, Math.min(1, dt * 1000 / this.fadeMs * 3));
    }
    return this.q;
  }
}

// Expressions (0..1 numbers): smoothed, and faded to 0 when the face is lost.
export class ExpressionSmoother {
  constructor(opts = { minCutoff: 3, beta: 2 }, { holdMs = 250 } = {}) { this.opts = opts; this.holdMs = holdMs; this.f = {}; this.v = {}; this.seen = 0; }
  update(expr, t) {
    if (expr) {
      this.seen = t;
      for (const [k, x] of Object.entries(expr)) this.v[k] = (this.f[k] || (this.f[k] = new OneEuro(this.opts))).filter(x, t);
    } else if (t - this.seen > this.holdMs) {
      for (const k of Object.keys(this.v)) { this.v[k] *= 0.85; this.f[k]?.reset(); }
    }
    return this.v;
  }
}
