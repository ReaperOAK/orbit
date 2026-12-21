// Test-only bot: exact lookahead over the player's reachable states (flip or keep every 50 ms).
// Used to prove the game is beatable. Obstacles move independently of the player, so this is a reachability search.
import { createGame, R, PR, OR, omega } from './logic.js';

const DT = 1 / 120, STEP = 0.05, SUB = 6, LOOK = 1.3, QUANT = 0.03, TAU = 2 * Math.PI;
const REACH = PR + OR;

// Seconds the player can survive (up to LOOK) if the first action is `flip` (true) or keep (false).
function survival(g, flip) {
  const steps = Math.round(LOOK / STEP), dt = STEP / SUB;
  // Obstacles inside the ring's danger band at each sub-step.
  const danger = [];
  for (let m = 1; m <= steps * SUB; m++) {
    const list = [];
    for (const o of g.obs) { const r = o.r - o.v * m * dt; if (r > R - REACH - 2 && r < R + REACH + 2) list.push([o.a, r]); }
    danger.push(list);
  }
  const key = (th, d) => Math.round((((th % TAU) + TAU) % TAU) / QUANT) * 2 + (d > 0 ? 1 : 0);
  let states = new Map([[0, [g.theta, flip ? -g.dir : g.dir]]]);
  for (let k = 0; k < steps; k++) {
    const next = new Map();
    for (const [th0, d0] of states.values()) {
      for (const d of k === 0 ? [d0] : [d0, -d0]) {
        let th = th0, ok = true;
        for (let j = 0; j < SUB && ok; j++) {
          const m = k * SUB + j;
          th += d * omega(g.t + (m + 1) * dt) * dt;
          for (const [a, r] of danger[m]) {
            if (R * R + r * r - 2 * R * r * Math.cos(th - a) < REACH * REACH) { ok = false; break; }
          }
        }
        if (ok) next.set(key(th, d), [th, d]);
      }
    }
    if (!next.size) return k * STEP;
    states = next;
  }
  return Infinity;
}

export function botPlay(seed, maxT = 90) {
  const g = createGame(seed);
  let tick = 0;
  while (!g.dead && g.t < maxT) {
    if (tick++ % 6 === 0) { // decide 20 times/s
      if (survival(g, true) > survival(g, false)) g.flip(); // ties keep direction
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
