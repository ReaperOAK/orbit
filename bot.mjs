// Test-only bot: looks ahead and flips to avoid obstacles. Used to prove the game is beatable.
import { createGame, hits, omega } from './logic.js';

const DT = 1 / 120, LOOK = 2.0, STEP = 1 / 60;
const TIMES = [0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.3, 1.6];
// plans: no flip, one flip, or two flips (list of flip times)
const PLANS = [[], ...TIMES.map((a) => [a]), ...TIMES.flatMap((a, i) => TIMES.slice(i + 1).map((b) => [a, b]))];

// Time until first hit for one plan (flip at the listed seconds). Infinity = safe for the horizon.
function survival(g, plan) {
  let theta = g.theta, dir = g.dir, k = 0;
  const obs = g.obs.map((o) => ({ a: o.a, r: o.r, v: o.v }));
  for (let s = 0; s < LOOK; s += STEP) {
    while (k < plan.length && s >= plan[k]) { dir = -dir; k++; }
    theta += dir * omega(g.t + s) * STEP;
    for (const o of obs) { o.r -= o.v * STEP; if (hits(theta, o.a, o.r)) return s; }
  }
  return Infinity;
}

export function botPlay(seed, maxT = 90) {
  const g = createGame(seed);
  let tick = 0;
  while (!g.dead && g.t < maxT) {
    if (tick++ % 6 === 0) { // decide 20 times/s
      let best = null, bestS = -1;
      for (const p of PLANS) { const s = survival(g, p); if (s > bestS) { bestS = s; best = p; } }
      if (best[0] === 0) g.flip(); // later flips are re-planned on later ticks
    }
    g.step(DT);
  }
  return g;
}
export const idlePlay = (seed, maxT = 120) => {
  const g = createGame(seed);
  while (!g.dead && g.t < maxT) g.step(DT);
  return g;
};
