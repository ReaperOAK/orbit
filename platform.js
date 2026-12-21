// Playgama Bridge adapter. On the plain web build there is no window.bridge: saves fall back to
// localStorage, ads and messages are no-ops.
const b = globalThis.bridge;
const quiet = (p) => Promise.resolve(p).catch(() => {});
const KEY = 'orbit';

// Bridge must finish initializing before the game loads anything.
const init = b ? Promise.resolve().then(() => b.initialize()).then(() => true, () => false) : Promise.resolve(false);
const send = (m) => init.then((ok) => ok && quiet(b.platform.sendMessage(m)));

export const platform = {
  init,
  // All saved data is one JSON value under one key, read once at startup.
  async load() {
    try {
      let raw;
      if (!b) raw = localStorage.getItem(KEY);
      else if (await init) { const d = await b.storage.get([KEY]); raw = Array.isArray(d) ? d[0] : d?.[KEY]; }
      return (typeof raw === 'string' ? JSON.parse(raw) : raw) ?? {}; // the real Bridge may hand back the parsed value
    } catch { return {}; }
  },
  // Call only when progress changes (a new best, a setting), never per frame.
  async save(data) {
    const json = JSON.stringify(data);
    try { if (!b) localStorage.setItem(KEY, json); else if (await init) await b.storage.set([KEY], [json]); } catch {}
  },
  progress(percent) { if (b) init.then((ok) => ok && quiet(b.setGameLoadingProgress?.(percent))); },
  // Call once the first playable frame is on screen.
  ready() { if (b) send(b.PLATFORM_MESSAGE.GAME_READY); },
  // Call when a round begins (true) or ends (false).
  gameplay(started) { if (b) send(started ? b.PLATFORM_MESSAGE.GAMEPLAY_STARTED : b.PLATFORM_MESSAGE.GAMEPLAY_STOPPED); },
  // cb({ audio, paused }) now with the current audio state, then on every platform change (ads, tab switch).
  watch(cb) {
    if (!b?.platform?.on) return;
    init.then((ok) => {
      if (!ok) return;
      const E = b.EVENT_NAME;
      cb({ audio: b.platform.isAudioEnabled !== false });
      b.platform.on(E.AUDIO_STATE_CHANGED, (v) => cb({ audio: !!v }));
      b.platform.on(E.PAUSE_STATE_CHANGED, (v) => cb({ paused: !!v }));
    });
  },
  // Touch controls follow the Bridge device type, not the screen width (rules 1.4.7, 1.5.4).
  get touch() { return b?.device?.type ? b.device.type !== 'desktop' : matchMedia('(pointer: coarse)').matches; },
  // The platform may start the game muted (rule 3.3.4).
  get audioEnabled() { return b?.platform?.isAudioEnabled !== false; },
  get canRewarded() { return !!b && b.advertisement.isRewardedSupported; },
  // Resolves true only if the player earned the reward.
  showRewarded(placement = 'revive') {
    return new Promise((resolve) => {
      if (!b) return resolve(false);
      const S = b.REWARDED_STATE, ev = b.EVENT_NAME.REWARDED_STATE_CHANGED;
      let earned = false;
      const on = (state) => {
        if (state === S.REWARDED) earned = true;
        if (state === S.CLOSED || state === S.FAILED) { b.advertisement.off(ev, on); resolve(earned); }
      };
      b.advertisement.on(ev, on);
      b.advertisement.showRewarded(placement);
    });
  },
  // Shows an interstitial at a natural break. The Bridge decides whether it is too soon and skips it.
  // Resolves when the ad closed, failed or is unsupported. Never keep a timer of our own.
  interstitial() {
    return new Promise((resolve) => {
      const a = b?.advertisement;
      if (!a?.isInterstitialSupported) return resolve();
      const ev = b.EVENT_NAME.INTERSTITIAL_STATE_CHANGED;
      const done = () => { clearTimeout(guard); a.off(ev, on); resolve(); };
      const on = (s) => { if (s === 'closed' || s === 'failed') done(); };
      const guard = setTimeout(done, 30000); // a stuck ad must never lock the game
      a.on(ev, on);
      a.showInterstitial();
    });
  },
};
