// Pure game rules. No DOM, so Node can test it.
export const W = 360, H = 640, CX = 180, CY = 320, R = 110, PR = 8, OR = 9;

export function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const dateKey = (d = new Date()) => d.toISOString().slice(0, 10); // UTC: same daily seed worldwide

export function hashStr(s) {
  let h = 2166136261;
  for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// Difficulty curve (exported so the test bot can look ahead with the same numbers).
export const omega = (t) => Math.min(2.4 + 0.05 * t, 4.4);      // player angular speed, rad/s
export const speed = (t) => 45 + Math.min(t * 8, 170);          // obstacle inward speed, px/s (slow start = readable intro)
export const interval = (t) => Math.max(0.35, 1.0 - 0.08 * Math.min(t, 7) - 0.005 * Math.max(0, t - 20)); // seconds between spawns: quick ramp, then a slow squeeze
export const SPAWN_R = 330;
export const IDLE = 8;                                           // seconds without a flip before an aimed obstacle spawns
export const INVULN = 1.0;                                       // seconds of safety after a revive

// Squared distance (law of cosines) between player on ring at angle theta and obstacle at polar (a, r).
const dist2 = (theta, a, r) => R * R + r * r - 2 * R * r * Math.cos(theta - a);
export const hits = (theta, a, r) => dist2(theta, a, r) < (PR + OR) ** 2;

export function createGame(seed) {
  const rng = mulberry32(seed);
  const g = { t: 0, theta: -Math.PI / 2, dir: 1, obs: [], near: 0, score: 0, dead: false, revived: false, inv: 0, events: [], next: 1.4, lastA: 0, lastFlip: 0 };

  g.flip = () => { if (!g.dead) { g.dir = -g.dir; g.lastFlip = g.t; g.events.push('flip'); } };

  // One revive per run: clear the ring area and give a short grace period.
  g.revive = () => {
    if (!g.dead || g.revived) return false;
    g.dead = false; g.revived = true; g.inv = INVULN; g.lastFlip = g.t;
    g.obs = g.obs.filter((o) => o.r > R + 90);
    g.events.push('revive');
    return true;
  };

  g.step = (dt) => {
    if (g.dead) return;
    g.t += dt;
    g.inv = Math.max(0, g.inv - dt);
    g.theta += g.dir * omega(g.t) * dt;
    g.next -= dt;
    while (g.next <= 0) {
      // Fairness: avoid back-to-back obstacles in nearly the same lane (they form unavoidable walls).
      let a;
      for (let i = 0; i < 6; i++) {
        a = rng() * Math.PI * 2;
        if (Math.abs(((a - g.lastA + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) > 0.5) break;
      }
      // Anti-idle: a player who has not flipped for IDLE s gets one obstacle aimed where they will be. Any flip dodges it.
      const v = speed(g.t);
      if (g.t - g.lastFlip > IDLE) a = g.theta + g.dir * omega(g.t + 1) * ((SPAWN_R - R) / v);
      g.lastA = a;
      g.obs.push({ a, r: SPAWN_R, v, crossed: false });
      g.next += interval(g.t);
    }
    for (const o of g.obs) {
      o.r -= o.v * dt;
      if (!g.inv && hits(g.theta, o.a, o.r)) { g.dead = true; g.events.push('dead'); break; }
      if (!o.crossed && o.r <= R) {
        o.crossed = true;
        if (Math.sqrt(dist2(g.theta, o.a, o.r)) < 32) { g.near++; g.events.push('near'); }
      }
    }
    g.obs = g.obs.filter((o) => o.r > 10);
    g.score = Math.floor(g.t * 10) + g.near * 5;
  };

  return g;
}
