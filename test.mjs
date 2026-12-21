import assert from 'node:assert/strict';
import { createGame, hits, R, hashStr, dateKey, INVULN } from './logic.js';
import { botPlay, idlePlay } from './bot.mjs';

const DT = 1 / 120;
const pct = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))];

// collision geometry
assert.ok(hits(0, 0, R), 'obstacle on player collides');
assert.ok(!hits(0, Math.PI, R), 'opposite side is safe');

// determinism: same seed + same inputs = same result; different seeds differ
const run = (seed, flipEvery) => {
  const g = createGame(seed); let i = 0;
  while (!g.dead && g.t < 120) { if (flipEvery && i++ % flipEvery === 0) g.flip(); g.step(DT); }
  return g;
};
assert.equal(run(42, 90).score, run(42, 90).score);
assert.notEqual(run(1, 0).t, run(2, 0).t);
assert.equal(hashStr('2026-12-21'), hashStr('2026-12-21'));
assert.match(dateKey(), /^\d{4}-\d{2}-\d{2}$/);

// difficulty: an idle player (never taps) dies in roughly 5-15 s
const idle = Array.from({ length: 300 }, (_, i) => idlePlay(i + 1).t);
const median = pct(idle, 0.5), inRange = idle.filter((t) => t >= 5 && t <= 15).length / idle.length;
console.log(`idle: median ${median.toFixed(1)}s, p5 ${pct(idle, 0.05).toFixed(1)}s, p95 ${pct(idle, 0.95).toFixed(1)}s, ${(inRange * 100).toFixed(0)}% in 5-15s`);
assert.ok(median >= 5 && median <= 15, 'median idle death in 5-15 s');
assert.ok(inRange >= 0.88, 'at least 88% of idle runs die in 5-15 s');
assert.ok(pct(idle, 0.05) >= 4.9 && pct(idle, 0.95) <= 15, 'idle deaths are neither instant nor endless');

// beatable: a lookahead bot survives 60 s on daily seeds (a date every 6 days over a year; `node year.mjs` checks all 365)
const start = Date.parse('2026-12-21T00:00:00Z');
const dates = Array.from({ length: 61 }, (_, i) => dateKey(new Date(start + i * 6 * 864e5)));
const fails = dates.filter((d) => botPlay(hashStr(d), 61).t < 60);
console.log(`bot: ${dates.length - fails.length}/${dates.length} daily seeds survived 60 s`, fails.length ? 'fails: ' + fails.join(' ') : '');
assert.equal(fails.length, 0, 'bot survives 60 s on every sampled daily seed');

// revive: once per run, clears the danger zone, grants a grace period
const g = createGame(7);
while (!g.dead) g.step(DT);
assert.equal(g.revive(), true);
assert.equal(g.dead, false);
const t0 = g.t; while (g.t < t0 + INVULN - 0.05) g.step(DT);
assert.equal(g.dead, false, 'safe during grace period');
while (!g.dead && g.t < 120) g.step(DT);
assert.ok(g.dead, 'dies again eventually');
assert.equal(g.revive(), false, 'only one revive per run');

console.log('ok');
