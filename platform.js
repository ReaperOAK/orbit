// Playgama Bridge adapter. On the plain web build there is no window.bridge, so everything is a no-op.
const b = globalThis.bridge;
const quiet = (p) => Promise.resolve(p).catch(() => {});

const ready = b
  ? b.initialize().then(() => quiet(b.platform.sendMessage(b.PLATFORM_MESSAGE.GAME_READY))).then(() => true, () => false)
  : Promise.resolve(false);

export const platform = {
  ready,
  // Call when a round begins (true) or ends (false).
  gameplay(started) {
    if (!b) return;
    const m = started ? b.PLATFORM_MESSAGE.GAMEPLAY_STARTED : b.PLATFORM_MESSAGE.GAMEPLAY_STOPPED;
    ready.then((ok) => ok && quiet(b.platform.sendMessage(m)));
  },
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
};
