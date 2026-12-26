// The same feedback box in every game: <script src="feedback.js" data-game="name">, then any [data-feedback] button opens it.
// It sends a mood, the player's own words and a few numbers about their play. Nothing that says who they are.
(function () {
  'use strict';
  const me = document.currentScript, game = me.dataset.game, own = /(^|\.)owaiskhan\.website$/.test(location.hostname), URL_ = window.feedbackUrl ?? (own ? 'https://offcut.owaiskhan.website' : '');
  const css = document.createElement('style');
  css.textContent = `#fb{border:0;padding:24px 26px;width:min(94vw,470px);max-height:94vh;margin:auto;border-radius:6px;background:var(--fb-paper,#f3f6e8);color:var(--fb-ink,#22304f);font:17px/1.4 var(--fb-font,inherit);user-select:text;-webkit-user-select:text}#fb::backdrop{background:#0b1024b0}#fb h2{font-size:27px;line-height:1.1;margin:0 0 14px;color:inherit;text-shadow:none}#fb fieldset{border:0;padding:0;margin:0 0 14px;display:grid;grid-template-columns:repeat(3,1fr);gap:8px}#fb legend{padding:0;margin-bottom:6px}#fb label.m{position:relative;display:grid;place-items:center;text-align:center;min-height:54px;padding:6px;border:2px solid currentColor;border-radius:4px;cursor:pointer;line-height:1.15}#fb label.m input{position:absolute;inset:0;opacity:0;margin:0;width:100%;height:100%;cursor:pointer}#fb label.m:has(:checked){background:var(--fb-ink,#22304f);color:var(--fb-paper,#f3f6e8)}#fb label.m:has(:focus-visible),#fb button:focus-visible,#fb textarea:focus-visible{outline:3px solid #2f6fd0;outline-offset:2px}#fb textarea{box-sizing:border-box;width:100%;min-height:96px;margin-top:6px;padding:9px 11px;font:inherit;color:#1b2238;background:#fff;border:2px solid var(--fb-ink,#22304f);border-radius:4px;resize:vertical}#fb .r{display:flex;gap:10px;align-items:center;margin-top:12px;flex-wrap:wrap}#fb button{font:inherit;font-weight:700;padding:11px 18px;border:0;border-radius:4px;cursor:pointer;background:var(--fb-go,#ffe14d);color:var(--fb-go-ink,#1f2944)}#fb button[value=x]{background:none;color:inherit;font-weight:400;text-decoration:underline}#fb small{display:block;margin-top:10px;font-size:14px;opacity:.8}#fb p{margin:0;min-height:1.4em}`;
  const d = document.createElement('dialog'); d.id = 'fb'; d.setAttribute('aria-labelledby', 'fbh');
  d.innerHTML = `<form method="dialog"><h2 id="fbh">Tell the maker what you think</h2><fieldset><legend>How was it?</legend>${['I got bored', 'It was fine', 'One more go!'].map((t, i) => `<label class="m"><input type="radio" name="fbm" value="${i + 1}">${t}</label>`).join('')}</fieldset><label>What should change? <textarea maxlength="600" id="fbt" placeholder="What confused you, what broke, what you want next"></textarea></label><div class="r"><button id="fbs" type="button">Send</button><button value="x">Close</button><p role="status" id="fbp"></p></div><small>It goes to the person who made this game, with no name and a few numbers about how far you got.</small></form>`;
  document.head.append(css); document.body.append(d); const q = s => d.querySelector(s);
  const post = (path, body) => fetch(URL_ + path, { method: 'POST', body: JSON.stringify({ game, ...body }), signal: AbortSignal.timeout(8000), keepalive: true }).then(r => { if (!r.ok) throw new Error(r.status); });
  const info = () => { try { return window.feedbackInfo?.() || {}; } catch { return {}; } };
  // The game underneath must not hear the typing.
  for (const t of ['keydown', 'keyup', 'pointerdown', 'click', 'touchstart', 'mousedown']) d.addEventListener(t, e => e.stopPropagation());
  q('#fbs').onclick = async () => {
    const mood = +(q('input:checked')?.value || 0), text = q('#fbt').value.trim(); if (!mood) return q('#fbp').textContent = 'Pick one of the three first.';
    q('#fbs').disabled = true; q('#fbp').textContent = 'Sending…';
    try { await post('/say', { mood, text, info: info() }); q('#fbp').textContent = 'Sent. Thank you!'; q('#fbt').value = ''; setTimeout(() => d.close(), 1100); } catch { q('#fbp').textContent = 'It did not go through. Try again in a minute.'; }
    q('#fbs').disabled = false;
  };
  window.Feedback = { on: !!URL_, open() { q('#fbp').textContent = ''; d.showModal(); }, log(what) { if (URL_) post('/log', { info: what }).catch(() => {}); }, get showing() { return d.open; } };
  if (!URL_) { const s = document.createElement('style'); s.textContent = '[data-feedback]{display:none!important}'; document.head.append(s); }
  document.addEventListener('click', e => { if (e.target.closest?.('[data-feedback]')) window.Feedback.open(); });
})();
