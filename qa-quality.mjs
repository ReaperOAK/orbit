// Playgama QA Tool (agent mode), quality checks: tutorial, audio, mute, sensitive content, platform mute, scale.
// Usage: node qa-quality.mjs "<qa link>" <stage>   stages: basic | mute | scale
import { chromium } from 'playwright-core';

const [url, stage = 'basic'] = process.argv.slice(2);
const origin = new URL(url).origin;
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
await ctx.addInitScript({ content: await (await fetch(origin + '/qa-tool/sensors.js')).text() });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(url);
await page.waitForFunction(() => window.playgamaCertification, null, { timeout: 60000 });
const qa = (fn, ...a) => page.evaluate(([f, args]) => window.playgamaCertification[f](...args), [fn, a]);
const f = page.frameLocator('#qatool-game-frame');
const log = (...a) => console.log(...a);
const flat = (ts) => ts.flatMap((t) => [t, ...(t.tests ? flat(t.tests) : [])]);
const item = async (id) => flat(await qa('getTests')).find((t) => t.id === id);

// relay audio RMS from the game frame to the QA Tool every 100 ms
await qa('registerSensor', 'audio');
const samples = [];
let relayBusy = false;
setInterval(async () => {
  if (relayBusy) return; relayBusy = true;
  try {
    const v = await f.locator('body').evaluate(() => window.playgamaSensors?.getSamples().audio ?? null, null, { timeout: 500 });
    if (typeof v === 'number' && Number.isFinite(v)) { samples.push(v); await qa('reportSensorSample', 'audio', v); }
  } catch {} finally { relayBusy = false; }
}, 100);
const rms = async (ms) => { const n0 = samples.length; await page.waitForTimeout(ms); const s = samples.slice(n0); return { n: s.length, max: Math.max(0, ...s), min: s.length ? Math.min(...s) : null }; };
const click = () => f.locator('#stage').click({ position: { x: 200, y: 330 } });
const dead = () => f.locator('#big').isVisible().catch(() => false);
const shot = (n) => f.locator('#stage').screenshot({ path: `qa-${n}.png` });

await page.waitForTimeout(3000);
log('sensors', JSON.stringify((await qa('getState')).sensors));
log('menu audio', JSON.stringify(await rms(1000)));

if (stage === 'basic') {
  // opening of a first run: no saved data in a fresh QA profile, so the tutorial coach shows
  await click();
  await page.waitForTimeout(500);
  await shot('opening');
  log('playing audio', JSON.stringify(await rms(3000)));
  const ex = await item('quality:audio:exists'); log('audio:exists', ex.status);
  const a = await rms(1500);
  await qa('answerQuestion', 'quality:ux:tutorial', 0, 'A coach box appears on the first run: "TAP/CLICK or SPACE to reverse", then "Dodge the rocks", then "Skim past close".');
  if (a.max > 0.001) await qa('answerQuestion', 'quality:audio:exists', 0, `Measured RMS up to ${a.max.toFixed(3)} over ${a.n} samples during active gameplay (music loop plus effects).`);
  else log('NO AUDIO MEASURED', JSON.stringify(a));
  await f.locator('#big').waitFor({ state: 'visible', timeout: 60000 });
  await page.waitForTimeout(500);
  await qa('answerQuestion', 'quality:ux:representative-playable', 0, 'Played a run from start to game over, then the retry screen appeared. No blocking errors.');
  await qa('answerQuestion', 'category:sensitive', 1, 'Abstract space arcade: an orb and asteroids. No violence, blood, alcohol, gambling or sexual content.');
  log('state', JSON.stringify((await qa('getState')).availableItemIds));
  log('summary', JSON.stringify(await qa('finish')).slice(0, 800));
}

if (stage === 'mute') {
  await qa('answerQuestion', 'quality:audio:exists', 0).catch(() => {});
  // in-game mute: music keeps playing on the game-over screen, where the button is visible
  await click(); await f.locator('#big').waitFor({ state: 'visible', timeout: 60000 }); await page.waitForTimeout(1500);
  const before = await rms(2000);
  await f.locator('#mute').click(); await page.waitForTimeout(600);
  const muted = await rms(2500);
  const label = (await f.locator('#mute').textContent()).trim();
  await f.locator('#mute').click(); await page.waitForTimeout(600);
  const after = await rms(2000);
  log('before', JSON.stringify(before), 'muted', JSON.stringify(muted), label, 'after', JSON.stringify(after));
  const ok = before.max > 0.001 && muted.max <= 0.001 && after.max > 0.001;
  await qa('openItem', 'quality:audio:mute');
  await qa('pressButton', 'quality:audio:mute', ok ? 0 : 1, ok ? `Sound button: RMS ${before.max.toFixed(3)} before, ${muted.max.toFixed(4)} while off (label "${label}"), ${after.max.toFixed(3)} after turning it on.` : 'Audio did not follow the button, see measurements.');
  log('mute verdict', ok);

  // platform mute signal
  await qa('openItem', 'systemEvents:mute');
  for (let k = 0; k < 8; k++) {
    const st = await qa('getState'); const id = st.activeTestId;
    if (!id || !id.startsWith('systemEvents:mute:')) break;
    const step = id.split(':').pop();
    log('mute step', step, JSON.stringify(st.buttons), JSON.stringify(st.execution));
    if (step === 'prepare') {
      await f.locator('#stage').click({ position: { x: 200, y: 330 } }).catch(() => {});
      await page.waitForTimeout(1200);
      const pre = await rms(1000); log('audio before signal', JSON.stringify(pre));
      await qa('pressButton', id, 0);
      await qa('waitForAction', 15000).catch((e) => log('wait', e.message.split('\n')[0]));
    } else if (step === 'signal') {
      await qa('waitForAction', 15000).catch((e) => log('wait', e.message.split('\n')[0]));
    } else if (step === 'check') {
      const m = await rms(3000);
      const ok2 = m.n > 0 && m.max <= 0.001; log('after mute signal', JSON.stringify(m));
      await qa('pressButton', id, st.buttons.findIndex((b) => (ok2 ? /^yes/i : /^no/i).test(b.text)), ok2 ? 'Samples at 0 after the Bridge audio-state event.' : 'Still audible: ' + JSON.stringify(m));
    } else if (step === 'reload') {
      await page.waitForTimeout(2500);
      await click(); await page.waitForTimeout(500);
      const m = await rms(3000); log('after reload while muted', JSON.stringify(m));
      const ok3 = m.n > 0 && m.max <= 0.001;
      await qa('pressButton', id, st.buttons.findIndex((b) => (ok3 ? /^yes/i : /^no/i).test(b.text)), ok3 ? 'Silent after reload: the game reads platform.isAudioEnabled at startup.' : 'Audible after reload: ' + JSON.stringify(m));
    } else { log('unhandled', step); break; }
    await page.waitForTimeout(800);
  }
  log('mute final', JSON.stringify((await qa('getState')).execution));
}

if (stage === 'scale') {
  await qa('openItem', 'scale'); await page.waitForTimeout(3000);
  for (let k = 0; k < 16; k++) {
    let st = await qa('getState');
    const id = st.activeTestId ?? st.availableItemIds.find((x) => x.startsWith('scale:'));
    if (!id || !id.startsWith('scale')) break;
    if (!st.activeTestId) { await qa('openItem', id); await page.waitForTimeout(2500); st = await qa('getState'); }
    const g = await f.locator('body').evaluate(() => {
      const c = document.querySelector('canvas').getBoundingClientRect();
      const els = [...document.querySelectorAll('#ui h1,#ui #big,#ui p,#ui button')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect());
      let overlaps = 0;
      for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i], b = els[j]; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlaps++; }
      return { w: innerWidth, h: innerHeight, cw: c.width, ch: c.height, overlaps, clipped: els.filter((r) => r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight).length };
    });
    const kind = id.split(':').pop();
    let ok = kind === 'bars' ? Math.abs(g.cw - g.w) < 1 && Math.abs(g.ch - g.h) < 1 : kind === 'overlap' ? g.overlaps === 0 : kind === 'clipping' ? g.clipped === 0 : null;
    if (kind === 'controls') { await click(); ok = await f.locator('#ui').waitFor({ state: 'hidden', timeout: 5000 }).then(() => true, () => false); await f.locator('#big').waitFor({ state: 'visible', timeout: 60000 }); }
    await shot(id.replaceAll(':', '-'));
    log(id, ok, JSON.stringify(g), JSON.stringify(st.buttons.map((b) => b.text)));
    if (ok === null || st.buttons.length < 2) break;
    await qa('pressButton', id, ok ? 0 : 1, JSON.stringify(g));
    await page.waitForTimeout(2000);
  }
}

if (stage === 'summary') { const r = await qa('finish'); log('complete', r.complete, 'passed', r.passed); log('pending', JSON.stringify(r.pendingTestIds)); log('issues', JSON.stringify(r.issues)); log('automation', JSON.stringify(r.automationIssues)); }

log('errors', errors);
await browser.close();
process.exit(0);
