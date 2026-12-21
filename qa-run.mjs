// Drives the Playgama QA Tool (agent mode) against the local portal build. Usage: node qa-run.mjs <qaLink> <stage>
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const [url, stage = 'probe'] = process.argv.slice(2);
const origin = new URL(url).origin;
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights', '--allow-running-insecure-content'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
await ctx.addInitScript({ content: await (await fetch(origin + '/qa-tool/sensors.js')).text() });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(url);
await page.waitForFunction(() => window.playgamaCertification, null, { timeout: 60000 });

const qa = (fn, ...a) => page.evaluate(([f, args]) => window.playgamaCertification[f](...args), [fn, a]);
const frame = () => page.frameLocator('#qatool-game-frame');
const state = async () => { const s = await qa('getState'); return { active: s.activeTestId, phase: s.execution, avail: s.availableItemIds, btn: s.buttons, prog: s.progress }; };
const shot = (n) => page.screenshot({ path: `qa-${n}.png` });
const log = (...a) => console.log(...a);
const status = async (id) => {
  const find = (t) => (t.id === id ? t : (t.tests ?? []).map(find).find(Boolean));
  const tree = await qa('getTests');
  return tree.map(find).find(Boolean);
};

// audio sensor relay (needed so mute/audio checks exist)
await page.evaluate(() => {
  const qa = window.playgamaCertification;
  try { qa.registerSensor('audio'); } catch (e) { console.log('sensor reg', e.message); }
});

log('page text:', JSON.stringify((await page.locator('body').innerText()).slice(0, 500)));
log('state0', JSON.stringify(await state()));
try { log('ready', JSON.stringify(await qa('waitForAction', 20000)).slice(0, 300)); } catch (e) { log('waitForAction:', e.message); }
await page.waitForTimeout(1500);
await shot('ready');
log('state1', JSON.stringify(await state()));
const html = await frame().locator('body').innerText().catch((e) => 'ERR ' + e.message);
log('frame text:', JSON.stringify(html).slice(0, 400));

if (stage === 'probe') { log('errors', errors); await browser.close(); process.exit(0); }


const f = frame();
const scoreText = async () => (await f.locator('#big').textContent().catch(() => '')) || '';
const dead = () => f.locator('#big').isVisible().catch(() => false);
const playToDeath = async () => {
  if (await dead()) return;
  await f.locator('#stage').click({ position: { x: 200, y: 600 } });
  await f.locator('#big').waitFor({ state: 'visible', timeout: 45000 });
  await page.waitForTimeout(600);
};
const closeAd = async () => {
  const c = page.locator('button[aria-label="Close" i]').first();
  await c.waitFor({ state: 'visible', timeout: 10000 });
  await c.click();
  await page.waitForTimeout(1500);
};

const results = {};
async function scenario(name) {
  const groupId = 'ad:rewarded:' + name;
  await qa('openItem', groupId);
  await page.waitForTimeout(2000);
  const ev = {};
  for (let i = 0; i < 14; i++) {
    const st = await qa('getState');
    const id = st.activeTestId;
    if (!id || !id.startsWith(groupId + ':')) break;
    const step = id.slice(groupId.length + 1);
    const btns = st.buttons.map((b) => b.text);
    log(`[${name}] step=${step} phase=${st.execution.phase} buttons=${JSON.stringify(btns)}`);
    if (step === 'call') {
      await playToDeath();
      ev.before = { score: await scoreText(), revive: await f.locator('#revive').isVisible() };
      await f.locator('#revive').click();
      await page.waitForTimeout(1500);
    } else if (step === 'close') {
      ev.dialog = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 200);
      await closeAd();
      await qa('waitForAction', 8000).catch((e) => log('waitForAction', e.message));
    } else if (step === 'stability') {
      // a game action after the failed ad: tap to flip/retry must still work
      await f.locator('#stage').click({ position: { x: 200, y: 600 } });
      await page.waitForTimeout(800);
      const running = !(await dead());
      ev.afterFailure = { inputWorks: running };
      await qa('pressButton', id, running ? 0 : 1);
    } else if (step === 'granted') {
      await page.waitForTimeout(3500); // let a granted revive play out
      ev.after = { score: await scoreText(), revive: await f.locator('#revive').isVisible().catch(() => false), dead: await dead() };
      const revived = ev.before && Number(ev.after.score) > Number(ev.before.score);
      ev.granted = !!revived;
      const idx = st.buttons.findIndex((b) => (revived ? /^granted$/i : /not granted/i).test(b.text));
      log(`[${name}] evidence`, JSON.stringify(ev), 'answer idx', idx);
      await qa('pressButton', id, idx);
    } else {
      log(`[${name}] unhandled step ${step}`); break;
    }
    await page.waitForTimeout(800);
  }
  results[name] = ev;
  log(`[${name}] final state`, JSON.stringify(await state()).slice(0, 220));
}

await qa('answerQuestion', 'ad:rewarded:implemented', 0);
for (const name of stage === 'all' ? ['success', 'error', 'noreward'] : [stage]) {
  await scenario(name);
  if (name !== 'noreward') { await qa('reloadGame'); await page.waitForTimeout(3000); }
}
log('RESULTS', JSON.stringify(results));
log('errors', errors);
await browser.close();
