// Builds dist-web/: the game for orbit.owaiskhan.website, with the feedback box. Portal builds never call other servers, so they do not get it.
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import assert from 'node:assert/strict';

const out = 'dist-web', put = (html, a, b) => { assert.equal(html.split(a).length, 2, a); return html.replace(a, () => b); };
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const f of ['logic.js', 'platform.js', 'feedback.js']) cpSync(f, `${out}/${f}`);
cpSync('covers/share.jpg', `${out}/share.jpg`);
cpSync('audio', `${out}/audio`, { recursive: true });
let html = readFileSync('index.html', 'utf8');
html = put(html, '<link rel="icon" href="data:,">', `<meta name="description" content="A one-tap arcade game with a new course every day. Reverse your orbit, dodge the rocks, skim past for bonus points.">
<meta property="og:title" content="Orbit">
<meta property="og:description" content="One tap reverses your orbit. Dodge the rocks, skim past for bonus points. A new course every day.">
<meta property="og:image" content="https://orbit.owaiskhan.website/share.jpg">
<meta property="og:url" content="https://orbit.owaiskhan.website/">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%23120b24'/%3E%3Ccircle cx='16' cy='16' r='10' fill='none' stroke='%23fff6' stroke-width='1.500'/%3E%3Ccircle cx='16' cy='16' r='5' fill='%23ffb85c'/%3E%3Ccircle cx='24' cy='10' r='3' fill='%236fd8ff'/%3E%3C/svg%3E">
<style>:root{--fb-paper:#1b1230;--fb-ink:#f4efe6;--fb-go:#ffc46b;--fb-go-ink:#1a1020;--fb-font:system-ui,sans-serif}</style>`);
html = put(html, '<button id="mute"></button>', '<button id="mute"></button>\n      <button data-feedback>Feedback</button>');
html = put(html, '<script type="module">', '<script src="feedback.js" data-game="orbit"></script>\n<script type="module">');
html = put(html, 'window.__orbit =', "window.feedbackInfo = () => ({ mode, score: game?.score || 0, near: game?.near || 0, best: save.free || 0, daily: save.day === today ? save.daily || 0 : 0, input: platform.touch ? 'touch' : 'mouse' });\nwindow.__orbit =");
writeFileSync(`${out}/index.html`, html);
console.log('dist-web built');
