// Builds dist-portal/: the same game plus the Playgama Bridge SDK, ready to upload to a portal.
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync, statSync } from 'node:fs';
import assert from 'node:assert/strict';

const out = 'dist-portal';
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const f of ['logic.js', 'platform.js']) cpSync(f, `${out}/${f}`);
cpSync('node_modules/@playgama/bridge/dist/playgama-bridge.js', `${out}/playgama-bridge.js`);
writeFileSync(`${out}/playgama-bridge-config.json`, '{}\n'); // Bridge fetches this; defaults are fine until ads are configured

const html = readFileSync('index.html', 'utf8');
assert.ok(html.includes('<script type="module">'), 'module script tag not found');
writeFileSync(`${out}/index.html`, html.replace('<script type="module">', '<script src="playgama-bridge.js"></script>\n<script type="module">'));

const bytes = readdirSync(out).reduce((n, f) => n + statSync(`${out}/${f}`).size, 0);
console.log(`dist-portal: ${(bytes / 1024).toFixed(0)} KB`);
assert.ok(bytes < 1_000_000, 'portal build must stay under 1 MB');
