// Builds dist-portal/: the same game plus the Playgama Bridge SDK, ready to upload to a portal.
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync, statSync } from 'node:fs';
import assert from 'node:assert/strict';

const out = 'dist-portal';
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const f of ['logic.js', 'platform.js']) cpSync(f, `${out}/${f}`);
cpSync('audio', `${out}/audio`, { recursive: true });
cpSync('node_modules/@playgama/bridge/dist/playgama-bridge.js', `${out}/playgama-bridge.js`);
// Bridge fetches this at start. Banners are off. Interstitials stay on with the platform defaults (the Bridge sets the interval). Revive is the rewarded fallback placement.
const config = { advertisement: { banner: { disable: true }, rewarded: { placementFallback: 'revive' } } };
writeFileSync(`${out}/playgama-bridge-config.json`, JSON.stringify(config, null, 2) + '\n');

const html = readFileSync('index.html', 'utf8');
assert.ok(html.includes('<meta charset="utf-8">'), 'charset meta not found');
// The SDK must be the first script in <head>, loaded normally (not async).
writeFileSync(`${out}/index.html`, html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<script src="playgama-bridge.js"></script>'));

const size = (d) => readdirSync(d).reduce((n, f) => n + (statSync(`${d}/${f}`).isDirectory() ? size(`${d}/${f}`) : statSync(`${d}/${f}`).size), 0);
const bytes = size(out);
console.log(`dist-portal: ${(bytes / 1024).toFixed(0)} KB`);
assert.ok(bytes < 1_000_000, 'portal build must stay under 1 MB');
