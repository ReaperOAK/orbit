// End-to-end check in real headless Edge: start -> flip -> die -> share -> retry, no console errors.
// Usage: node e2e.mjs            (tests ./ and ./dist-portal)
//        node e2e.mjs <url>      (tests a live URL, e.g. the GitHub Pages site)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };

function serve(root) {
  const srv = http.createServer(async (req, res) => {
    const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '') || 'index.html';
    try {
      const body = await readFile(join(root, p));
      res.writeHead(200, { 'content-type': MIME[extname(p)] ?? 'application/octet-stream' }); res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ srv, url: `http://127.0.0.1:${srv.address().port}/` })));
}

const FAKE_BRIDGE = () => { // stands in for a portal that supports rewarded ads, interstitials, storage, pause and audio events
  const L = {}; const store = {}; window.__msgs = []; window.__ints = 0;
  const emit = (e, ...a) => (L[e] || []).slice().forEach((f) => f(...a));
  window.__emit = emit;
  window.bridge = {
    initialize: () => Promise.resolve(),
    setGameLoadingProgress: (p) => { window.__progress = p; },
    PLATFORM_MESSAGE: { GAME_READY: 'game_ready', GAMEPLAY_STARTED: 'gameplay_started', GAMEPLAY_STOPPED: 'gameplay_stopped' },
    REWARDED_STATE: { OPENED: 'opened', REWARDED: 'rewarded', CLOSED: 'closed', FAILED: 'failed' },
    EVENT_NAME: { REWARDED_STATE_CHANGED: 'rs', INTERSTITIAL_STATE_CHANGED: 'is', PAUSE_STATE_CHANGED: 'pause', AUDIO_STATE_CHANGED: 'audio' },
    storage: { get: (k) => Promise.resolve(k.map((x) => store[x] ?? null)), set: (k, v) => { k.forEach((x, i) => { store[x] = v[i]; }); return Promise.resolve(); } },
    platform: {
      isAudioEnabled: true,
      sendMessage: (m) => { window.__msgs.push(m); return Promise.resolve(); },
      on: (e, f) => (L[e] ??= []).push(f),
    },
    advertisement: {
      isRewardedSupported: true,
      isInterstitialSupported: true,
      on: (e, f) => (L[e] ??= []).push(f),
      off: (e, f) => { L[e] = (L[e] || []).filter((x) => x !== f); },
      showRewarded: () => setTimeout(() => { for (const st of ['opened', 'rewarded', 'closed']) emit('rs', st); }, 50),
      showInterstitial: () => { window.__ints++; setTimeout(() => { emit('is', 'opened'); emit('is', 'closed'); }, 50); },
    },
  };
};

// mode: 'web' (no bridge) | 'portal' (real Bridge, mock platform) | 'fake' (fake bridge with rewarded ads)
async function playOnce(browser, url, mode) {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 760 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  // web mode exercises the native-share path with a stub; other modes force the clipboard fallback
  if (mode === 'web') await page.addInitScript(() => { navigator.share = async (d) => { window.__shared = d; }; });
  else await page.addInitScript(() => { navigator.share = undefined; });
  if (mode === 'fake') await page.addInitScript(FAKE_BRIDGE);
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('response', (r) => { if (r.status() >= 400) console.log('  http', r.status(), r.url()); });

  await page.goto(url, { waitUntil: 'load' });
  const hasBridge = await page.evaluate(() => {
    window.__msgs ??= []; const b = window.bridge;
    if (b?.platform.on && b.EVENT_NAME.PLATFORM_MESSAGE_SENT) b.platform.on(b.EVENT_NAME.PLATFORM_MESSAGE_SENT, (m) => window.__msgs.push(m));
    return !!b;
  });
  assert.equal(hasBridge, mode !== 'web', `bridge presence for mode ${mode}`);
  await page.waitForTimeout(500); // let Bridge initialize

  if (mode === 'portal') await page.evaluate(() => Object.defineProperty(window.bridge.advertisement, 'isRewardedSupported', { get: () => true, configurable: true }));
  const stage = page.locator('#stage');
  await stage.click({ position: { x: 200, y: 600 } });          // start
  await page.waitForSelector('#ui', { state: 'hidden' });
  await page.keyboard.press('Space');                           // flip
  await page.waitForSelector('#big:visible', { timeout: 40_000 }); // dies within seconds
  const score = Number(await page.locator('#big').textContent());
  assert.ok(score > 0, 'score shown on death');

  if (mode !== 'web') {
    const msgs = await page.evaluate(() => window.__msgs);
    assert.ok(msgs.includes('gameplay_started') && msgs.includes('gameplay_stopped'), 'gameplay events sent: ' + msgs);
    const canRevive = await page.locator('#revive').isVisible();
    assert.ok(canRevive, 'revive button shown when rewarded ads are reported as supported');
    if (mode === 'portal') { // real SDK on a platform without ads answers FAILED: no revive, button disappears, game stays over
      await page.locator('#revive').click();
      await page.waitForSelector('#revive', { state: 'hidden', timeout: 10_000 });
      assert.equal(await page.locator('#big').isVisible(), true, 'still on the game-over screen');
    } else {
      await page.locator('#revive').click();
      await page.waitForSelector('#ui', { state: 'hidden', timeout: 10_000 }); // run resumed
      await page.waitForSelector('#big:visible', { timeout: 40_000 });         // dies again
      assert.equal(await page.locator('#revive').isVisible(), false, 'only one revive per run');
    }
  } else assert.equal(await page.locator('#revive').isVisible(), false);

  // game_ready was sent, and best score goes through Bridge storage only (never localStorage) when a bridge exists
  if (mode !== 'web') {
    const msgs = await page.evaluate(() => window.__msgs);
    assert.ok(msgs.includes('game_ready'), 'game_ready sent: ' + msgs);
    const saved = await page.evaluate(async () => { const d = await window.bridge.storage.get(['orbit']); return Array.isArray(d) ? d[0] : d?.orbit; });
    const obj = typeof saved === 'string' ? JSON.parse(saved) : saved;
    assert.ok(obj && obj.daily > 0, 'best score saved through Bridge storage: ' + JSON.stringify(saved));
    // the fake bridge keeps data in memory, so anything in localStorage was written by the game itself (the real Bridge's mock platform uses localStorage as its own backend)
    if (mode === 'fake') assert.equal(await page.evaluate(() => localStorage.getItem('orbit')), null, 'game must not touch localStorage when a bridge exists');
  } else assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('orbit')).daily > 0), 'web build saves the best score');
  // mute button toggles and the label follows
  assert.equal((await page.locator('#mute').textContent()).trim(), 'Sound: on');
  await page.locator('#mute').click();
  assert.equal((await page.locator('#mute').textContent()).trim(), 'Sound: off');
  await page.locator('#mute').click();
  assert.equal((await page.locator('#mute').textContent()).trim(), 'Sound: on');

  await page.locator('#share').click();
  const RE = /^Orbit .* - \d+ \(\d+ near misses\)/;
  if (mode === 'web') assert.match((await page.evaluate(() => window.__shared)).text, RE, 'native share received the score text');
  else {
    await page.waitForFunction(() => document.querySelector('#share').textContent.trim() === 'Copied!', null, { timeout: 5000 });
    assert.match(await page.evaluate(() => navigator.clipboard.readText()), RE);
  }

  await page.waitForTimeout(400);
  await stage.click({ position: { x: 200, y: 600 } });          // retry (an interstitial plays first when the platform supports it)
  await page.waitForSelector('#ui', { state: 'hidden' });
  if (mode === 'fake') assert.equal(await page.evaluate(() => window.__ints), 1, 'interstitial shown once at the retry break');
  await page.screenshot({ path: `e2e-${mode}.png` });
  await ctx.close();
  assert.deepEqual(errors, [], 'console errors: ' + errors.join(' | '));
  return score;
}

// A platform pause (ad, tab switch) must freeze the run: an idle run dies by 10.1 s, so it must survive 11 s of pause.
async function pauseCheck(browser, url) {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 760 } });
  const page = await ctx.newPage();
  await page.addInitScript(FAKE_BRIDGE);
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(500);
  await page.locator('#stage').click({ position: { x: 200, y: 600 } });
  await page.waitForSelector('#ui', { state: 'hidden' });
  await page.evaluate(() => window.__emit('pause', true));
  await page.waitForTimeout(11_000);
  assert.equal(await page.locator('#big').isVisible(), false, 'run must not progress while paused');
  await page.evaluate(() => window.__emit('pause', false));
  await page.waitForSelector('#big:visible', { timeout: 20_000 }); // resumes and ends
  await ctx.close();
  console.log('pause ok');
}

const live = process.argv[2];
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  if (live) {
    console.log('live', live, 'score', await playOnce(browser, live, 'web'));
  } else {
    for (const [mode, root] of [['web', '.'], ['portal', 'dist-portal'], ['fake', '.']]) {
      const { srv, url } = await serve(root);
      console.log(mode, 'score', await playOnce(browser, url, mode));
      if (mode === 'fake') await pauseCheck(browser, url);
      srv.close();
    }
  }
  console.log('e2e ok');
} finally { await browser.close(); }
