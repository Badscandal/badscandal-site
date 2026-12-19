// 19 Dec 2026: The same high-contrast Farm controls now apply to the unified workspace shell.
/* HQ v3: Liquid Glass (8 Dec 2026, Luke: "improve the UI innovate on it make it nice … a liquid glass design").
   The look is ONE layer in hq.html, between its two marker comments, after both motion blocks and before the phone's
   16px field rule (which stays the last rule of the page). This file pins what must not drift: where the layer sits,
   HQ's floors inside it (nothing under 13px), the two schemes, the one script hook it needs (js/hq-shell.js), and the
   bug found on the way (the full-screen viewer's ".rc" rules also hit the Songs cards). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const PAGE = read("hq.html"), SHELL = read("js/hq-shell.js");
const A = "/* ==== HQ v3: Liquid Glass (8 Dec 2026) ==== */", B = "/* ==== end HQ v3 ==== */";
const CSS = PAGE.slice(PAGE.indexOf(A), PAGE.indexOf(B));
const bare = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
const STYLE = PAGE.slice(PAGE.indexOf("<style>"), PAGE.indexOf("</style>"));

test("the layer is there once, after both motion blocks, and the 16px field rule is still the last rule", () => {
  assert.equal(PAGE.split(A).length, 2, "one opening marker");
  assert.equal(PAGE.split(B).length, 2, "one closing marker");
  assert.ok(PAGE.indexOf(A) > PAGE.indexOf("/* ==== end MOTION B ==== */"), "after MOTION B");
  assert.ok(PAGE.indexOf(B) > PAGE.indexOf(A));
  assert.match(STYLE.trim(), /@media \(max-width:899px\)\{input,select,textarea\{font-size:16px !important\}\}$/);
  assert.ok(PAGE.indexOf(B) < PAGE.lastIndexOf("@media (max-width:899px){input,select,textarea{font-size:16px !important}}"));
});

test("floors: nothing under 13px in the layer, and no framework or outside file but the two fonts", () => {
  for (const m of bare.matchAll(/font(?:-size)?:[^;}]*?(\d+(?:\.\d+)?)px/g)) assert.ok(Number(m[1]) >= 13, "nothing under 13px: " + m[0]);
  /* the only addresses in the layer are its own data: pictures (the grain) */
  for (const m of bare.matchAll(/url\(([^)]*)\)/g)) assert.match(m[1], /^"data:image\/svg\+xml,/, m[1].slice(0, 40));
  assert.doesNotMatch(bare, /@import/);
  assert.match(PAGE, /<link href="https:\/\/fonts\.googleapis\.com\/css2\?family=Geist:wght@300\.\.900&family=Geist\+Mono:wght@400\.\.600&display=swap" rel="stylesheet">/);
  assert.match(bare, /--sans:"Geist",/);
  assert.match(bare, /--mono:"Geist Mono",/);
});

test("both schemes: every colour token the layer sets for dark has a light value too", () => {
  const dark = /:root\{([^}]*)\}/.exec(bare)[1];
  const light = /@media \(prefers-color-scheme: light\)\{\s*:root\{([^}]*)\}/.exec(bare)[1];
  const names = (s) => new Set([...s.matchAll(/(--[a-z0-9-]+):/g)].map((m) => m[1]));
  const d = names(dark), l = names(light);
  for (const t of ["--ink", "--ink-2", "--paper", "--uv", "--muted", "--accent", "--accent-ink", "--accent-soft", "--accent-line", "--red", "--amber", "--spot",
    "--ok", "--warn", "--glass", "--glass-2", "--chrome", "--glass-line", "--glass-edge", "--glass-shadow", "--float", "--sheen", "--fill-1", "--fill-2", "--fld-bg", "--dot", "--lens", "--spec"]) {
    assert.ok(d.has(t), "dark sets " + t);
    assert.ok(l.has(t), "light sets " + t);
  }
  /* the accent is the text colour, so the main button is ink on white (dark) and white on ink (light) */
  assert.match(dark, /--accent:#F6F5F1;--accent-ink:#0A0A0C/);
  assert.match(light, /--accent:#101113;--accent-ink:#FFFFFF/);
  /* red still means "needs you", green still means Spotify: neither is the accent */
  assert.doesNotMatch(dark, /--accent:var\(--(red|spot)\)/);
});

test("glass: a panel inside a panel never blurs a second time", () => {
  const inner = [...bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => /#shell \.tile \.tile/.test(m[1]) && /--glass-2/.test(m[2]));
  assert.ok(inner, "the nested-panel rule");
  assert.match(inner[2], /backdrop-filter:none/);
  /* the glass columns: the group is the glass, its tiles are clear */
  const cols = [...bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => /#shell \.hstats \.tile,#shell \.pg \.kpis \.tile,\.teamsum \.ts$/.test(m[1].trim()));
  assert.ok(cols, "the columns rule");
  assert.match(cols[2], /background:none/);
  assert.match(cols[2], /backdrop-filter:none/);
});

test("the header lifts off as glass once the page moves (js/hq-shell.js says when)", () => {
  assert.match(SHELL, /b\.classList\.toggle\("hq-scrolled", y > 6\)/);
  assert.match(bare, /body\.hq-scrolled \.hdr\{[^}]*backdrop-filter:var\(--chrome-blur\)/);
  /* on the phone it still slides away while scrolling down, clear of the notch */
  assert.match(bare, /body\.hdr-hide \.hdr\{transform:translateY\(calc\(-100% - 24px - env\(safe-area-inset-top\)\)\)\}/);
});

test("the pointer's light: a mouse only, one measure a frame, and the class the layer draws", () => {
  assert.match(SHELL, /matchMedia\("\(hover: hover\) and \(pointer: fine\)"\)\.matches/);
  assert.match(SHELL, /addEventListener\("pointermove",[^\n]*\{ passive: true \}\)/);
  assert.match(SHELL, /el\.classList\.add\("lit"\)/);
  assert.match(bare, /\.lit\{background-image:radial-gradient\([^}]*var\(--mx,50%\) var\(--my,0%\)/);
});

test("the full-screen viewer's drawing rules stay inside it: a Songs card is also .rc", () => {
  const css = STYLE.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(css, /(^|[},\n])\.rc\{[^}]*position:absolute/, "a bare .rc rule lifts every Coming up card out of the page");
  assert.match(css, /\.reel-chrome \.rc\{position:absolute;inset:0;/);
  assert.match(read("js/hq-edits.js"), /class="rc rc-tt"/);
  assert.match(read("js/hq-staff.js"), /relcard rc/);
});

test("the three-workspace Calendar has a visible primary action in both colour schemes", () => {
  const glass = read("css/hq-glass.css");
  assert.match(read("js/hq-workspaces.js"), /classList\.toggle\("ws-farm",suite \|\| !isAd\)/);
  assert.match(glass, /body\.ws-farm #editsBody:not\(\[hidden\]\)\s*\{\s*display:grid/);
  const themes = [...glass.matchAll(/html:has\(body\.ws-farm\)\s*\{([^}]+)\}/g)];
  assert.equal(themes.length, 2);
  function luminance(declarations, token) {
    const colour = declarations.split(token + ":")[1].split(";")[0].trim();
    assert.match(colour, /^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i);
    const hex = colour.length === 4 ? colour.slice(1).replace(/./g, c => c + c) : colour.slice(1);
    return hex.match(/../g).reduce((sum, byte, i) => {
      const x = parseInt(byte, 16) / 255;
      return sum + [0.2126, 0.7152, 0.0722][i] * (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
    }, 0);
  }
  for (const [, declarations] of themes) {
    const bg = luminance(declarations, "--farm");
    const fg = luminance(declarations, "--accent-ink");
    assert.ok((Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05) >= 4.5);
  }
  assert.match(glass, /button\.pw-primary[^{}]*\{[^}]*background:var\(--farm,var\(--paper\)\);color:var\(--accent-ink\)/);
});

test("week headings and time slots share one gutter without accumulating gaps", () => {
  const glass = read("css/hq-glass.css");
  assert.match(glass, /\.cs-calendar\s*\{[^}]*--pw-rail:\d+px/);
  assert.match(glass, /\.cs-week\s*\{margin-inline:calc\(var\(--pw-rail\) \+ 1px\) 1px;gap:0/);
  assert.match(glass, /\.pw-grid\s*\{[^}]*grid-template-columns:var\(--pw-rail\) repeat\(7,minmax\(0,1fr\)\);border:1px/);
});
