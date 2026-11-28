# HQ motion: modern and alive (design, 28 Nov 2026)

## Intent

Luke: "lets improve the dashboard … making somethings animate or be unique". After seeing a proposal:
"lets remove the CRT wordmark it looks cheap, it doesn't need to feel badscandal it just needs to look
modern and cool pretty much everything you said. give it a go". Built by Fable agents, plain Node.js.

So: /hq should feel like a modern, polished app (think iOS / Linear / Arc): smooth, quick, things move
with purpose. Not themed, not retro.

## Decisions (Luke's)

- The CRT wordmark goes. Replace with a clean, static text logotype (same word, BADSCANDAL caps, the
  logo case is unchanged; don't switch it to lowercase without asking).
- No "badscandal" theming (no VHS, scanlines, stamps, red film).
- HQ does NOT need `prefers-reduced-motion` fallbacks: only Luke and Lilian use it and they never turn
  motion off (28 Nov 2026). The public site keeps that rule. Write this exception into CLAUDE.md.
- Everything else from the proposal, in its modern form.

## Goals (what gets built)

Look and feel (agent A):
1. **Logotype:** CRT canvas out; `js/crt.js` no longer loaded by hq.html or cached by hq-sw.js (the
   public site still uses crt.js; don't delete it). A crisp static wordmark in the header.
2. **Tab change:** the new view eases in (fade + small rise, ~240ms, spring-ish ease). No full-page flash.
3. **Bottom bar / rail:** the active pill slides between items instead of jumping.
4. **More sheet:** slides up with a spring; scrim fades.
5. **Press feedback:** buttons, chips and tappable cards shrink slightly on press (scale .97) and spring
   back. Never on text fields.
6. **Cards rise in:** on a tab's first show, its cards rise in one after another (stagger ~40ms, cap the
   total so nothing waits more than ~400ms). Cards further down rise as they scroll into view, once.
   A redraw of data (refresh, autorefresh) must NOT replay the entrance.
7. **Loading:** the `.ph` placeholders get a modern skeleton sweep; while a refresh runs, a thin
   progress line glides along the top of the screen; the refresh icon spins with an eased start/stop.
8. **Answering on Needs you:** on a successful answer (Yes / No / an option / reply that settles), the
   card shows a check that draws itself, then the card collapses smoothly, then the page redraws, and the
   "N need you" count ticks down. Total ≤ ~700ms before the redraw. A failed answer does nothing new.

Numbers and moments (agent B):
9. **Rolling numbers:** big numbers (Growth & Fans follower totals, the Needs you "11 need you · 9 to
   check" counts, other `.big` numbers) roll up odometer-style (each digit a column that slides) when
   their tab is shown. Formatting (commas, K, £) unchanged; screen readers get the plain value.
   Only on first show / value change, not on every redraw with the same value.
10. **Charts draw in:** the line draws left to right (~700ms), the area fades up under it, and a soft
    glowing dot pulses on the newest point. The existing scrub (finger along the chart) still works.
11. **Charts fit their numbers:** for running totals (followers/subscribers) the y-axis starts near the
    data instead of 0 (a "fit" option in hq-chart.js, nice rounded bottom), so a month of growth is
    visible. Daily-count charts (streams a day, spend) keep 0. Tests in tests/hq-chart.test.mjs.
12. **Release Radar countdown chip:** the days number flips (split-flap / slide) when shown.
13. **Upcoming progress bar (T-21 track):** fills from the start up to today when the card appears.
14. **Disputes stage line** (opened → submitted → … → solved): the highlight slides to the current
    stage.
15. **Release day:** on the day a song comes out, its Upcoming card gets a slowly turning gradient edge
    (accent colours, NOT red: red still only means "needs attention").

## Non-goals / anti-goals

- No libraries, no npm deps, no build tools (CLAUDE.md golden rules 1–2).
- Nothing that makes Luke wait: data appears as soon as it's there; motion is ≤ ~700ms; no motion
  loops except the release-day edge, the newest-point glow, loading states.
- No layout jank on the phone: animate transform/opacity (and stroke-dashoffset/clip for charts) only.
- Don't change words, numbers, data, the bots' connector, or `luke_briefing`.
- Nothing under 13px; 44px taps; red = attention only (existing rules stand).

## Constraints

- Repo is PUBLIC: no secrets, money amounts, names in tests.
- Tests on Node 24 and 22 (`npm test`, `npx -y node@22 --test tests/*.test.mjs`).
- One HQ script hash (`?v=`) in hq.html and hq-sw.js, recomputed after script changes; a file added or
  removed from the HQ list bumps the cache name (`bs-hq-v20` -> `bs-hq-v21`).
- Branch `hq-motion`, built on `upcoming-polish-bc` (#131), one PR, merge only on "deploy".

## Approaches considered

- **Chosen: hand-written CSS + one small `js/hq-motion.js` helper**, hooked into existing draw calls
  and events (`hq:refreshed`, `HQShell.show`). Cheap on the phone, no deps, fits the repo rules.
- Animation library (GSAP/Motion): ruled out by the no-libraries rule.
- WebGL/canvas effects everywhere: heavy on battery, and Luke asked for modern, not effects.

## Left to the builders

Exact easings and durations within the limits above; selectors; how odometer digits are built; the test
shape (pure helpers in HQLib get unit tests; markup/CSS get source checks like the existing tests).
