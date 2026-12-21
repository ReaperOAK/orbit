# Orbit

One-tap daily arcade for the browser. A dot orbits a ring; tap, click or press space to reverse direction and dodge the red orbs.
Daily mode uses the same obstacle pattern for everyone (seed = UTC date). No login, no dependencies at runtime.

Live: https://reaperoak.github.io/orbit/

## Run
    python -m http.server        # ES modules need http://, not file://

## Test
    npm i
    npm test                     # ~80 s: rules, idle-difficulty spread, lookahead bot on 61 daily seeds, revive
    npm run test:year            # slow: the bot on all 365 upcoming daily seeds
    npm run build:portal         # dist-portal/ = game + Playgama Bridge SDK (about 416 KB)
    npm run e2e                  # headless Edge: web build (native share stub), portal build (real Bridge SDK), fake rewarded-ad bridge
    node e2e.mjs <url>           # same round-trip against a live URL

## Portal build
`platform.js` calls Playgama Bridge when `window.bridge` exists (gameplay_started / gameplay_stopped on each round, one rewarded
"revive" per run when the platform supports rewarded ads). On the plain web build it does nothing.
Upload `dist-portal/` to a portal that Bridge supports; replace `playgama-bridge-config.json` with the config from the Bridge config editor.

## Playgama QA Tool

Serve the portal build (`npm run build:portal`, then `python -m http.server 5503 --directory dist-portal`), get a link from the Playgama MCP tool `get_local_game_qa_tool_link` with `mode: agent`, then run `node qa-run.mjs "<link>" <stage>`. Stages: `all` (rewarded success, failed load, early close), `interstitial`, `storage`, `pause`. The driver plays the game inside the QA Tool and answers each check from measured evidence.

## Audio

`audio/*.mp3` (music loop, flip, near miss, crash, revive, click) are rendered offline by `python tools/make-audio.py` (needs numpy and ffmpeg). The game decodes them with Web Audio; mute, platform audio state, ads and a hidden tab all suspend the audio context.
