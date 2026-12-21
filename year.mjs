// Slow check (minutes): the lookahead bot must survive 60 s on every daily seed for the next 365 days.
import { botPlay } from './bot.mjs';
import { hashStr, dateKey } from './logic.js';
const start = Date.parse(process.argv[2] ? process.argv[2] + 'T00:00:00Z' : dateKey() + 'T00:00:00Z');
const fails = [];
for (let i = 0; i < 365; i++) {
  const d = dateKey(new Date(start + i * 864e5));
  const t = botPlay(hashStr(d), 61).t;
  if (t < 60) fails.push(`${d}@${t.toFixed(1)}`);
}
console.log(`daily seeds from ${dateKey(new Date(start))}: ${365 - fails.length}/365 survived 60 s`, fails.length ? 'FAILS: ' + fails.join(' ') : '');
process.exit(fails.length ? 1 : 0);
