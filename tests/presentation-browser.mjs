// Round 4 presentation checks in a real browser: sound toggle and persistence, synthesized cues,
// audio failure, every motion sequence driven from rule events, reduced motion, scenery,
// opponent pacing and frame timing on a busy turn.
//   python3 -m http.server 8765 --bind 127.0.0.1 &
//   NODE_PATH=/path/to/node_modules node tests/presentation-browser.mjs [baseUrl] [width] [height] [shotDir]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const [, , base = 'http://127.0.0.1:8765/', W = '390', H = '844', shots = ''] = process.argv;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [], notes = {};
const check = (ok, msg) => { if (!ok) problems.push(msg); };
const TOUCH = +W < 900;

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
async function open({ reduced = false, noAudio = false } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width: +W, height: +H, deviceScaleFactor: 1, hasTouch: TOUCH, isMobile: TOUCH });
  if (reduced) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  if (noAudio) await page.evaluateOnNewDocument(() => { window.AudioContext = function () { throw new Error('no audio device'); }; window.webkitAudioContext = undefined; });
  page.on('pageerror', (e) => { problems.push('pageerror: ' + e.message); console.error('pageerror:', e.stack || e.message); });
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('data:')) problems.push('external request: ' + r.url()); });
  return page;
}
let page = await open();
const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${W}x${H}-${name}.png` }); };
const idle = () => page.waitForFunction(() => !window.__wh.busy && window.__wh.state.active === 0 && window.__wh.state.phase === 'main', { timeout: 40000, polling: 50 });

async function newMatch(speed = 1, clear = true) {
  await page.goto(`${base}?speed=${speed}&seed=5`, { waitUntil: 'load' });
  if (clear) { await page.evaluate(() => { try { localStorage.clear(); } catch {} }); await page.reload({ waitUntil: 'load' }); }
  await page.click('#btn-play'); await page.click('[data-a="start"]');
  await page.waitForSelector('.mull');
  await page.click('[data-ok]');
  await idle();
}
async function fixture(cfg) {
  await page.evaluate(async (cfg) => {
    const E = await import('./js/engine.js');
    const s = window.__wh.state;
    s.turn = 15; s.active = 0; s.phase = 'main';
    const mk = (b) => { const [id, props] = Array.isArray(b) ? b : [b, {}]; return Object.assign(E.makeMinion(s, id), { sleeping: false }, props); };
    [cfg.me, cfg.opp].forEach((c, i) => {
      const p = s.players[i];
      p.maxMana = 10; p.mana = c.mana ?? 10; p.bonus = 0; p.powerUsed = false;
      p.board = (c.board || []).map(mk);
      if (c.hand) p.hand = c.hand.map((id) => ({ iid: 'c' + s.nextId++, id }));
      if (c.deck) p.deck = c.deck.map((id) => ({ iid: 'c' + s.nextId++, id }));
      Object.assign(p.hero, c.hero || {});
    });
    window.__wh.refresh();
  }, cfg);
  await wait(500);
}
/** Record every class that appears in the effects layer (and on cards in flight) from now on. */
async function watchFx() {
  await page.evaluate(() => {
    window.__seen = new Set(); window.__cues = [];
    const note = (n) => { if (n.nodeType === 1) { for (const c of n.classList) window.__seen.add(c); for (const k of n.querySelectorAll('[class]')) for (const c of k.classList) window.__seen.add('in:' + c); } };
    window.__obs?.disconnect();
    window.__obs = new MutationObserver((list) => { for (const m of list) { m.addedNodes.forEach(note); if (m.type === 'attributes') for (const c of m.target.classList) window.__seen.add('cls:' + c); } });
    window.__obs.observe(document.getElementById('fx'), { childList: true, subtree: true });
    window.__obs.observe(document.getElementById('battle'), { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  });
}
const seen = () => page.evaluate(() => [...window.__seen]);
const run = async (a) => { const ok = await page.evaluate((a) => window.__wh.run(a), a); await idle().catch(() => {}); return ok; };
const ids = () => page.evaluate(() => ({ hand: window.__wh.state.players[0].hand.map((c) => [c.iid, c.id]), mine: window.__wh.state.players[0].board.map((m) => [m.iid, m.id]), theirs: window.__wh.state.players[1].board.map((m) => [m.iid, m.id]) }));
const inHand = async (id) => (await ids()).hand.find((c) => c[1] === id)[0];

// ---------- 1. sound toggle on home, persistence ----------
await page.goto(base, { waitUntil: 'load' });
await page.evaluate(() => { try { localStorage.clear(); } catch {} });
await page.reload({ waitUntil: 'load' });
const homeBtn = async () => page.$eval('#btn-sound', (b) => { const r = b.getBoundingClientRect(); return { pressed: b.getAttribute('aria-pressed'), label: b.getAttribute('aria-label'), w: r.width, h: r.height, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 }; });
let hb = await homeBtn();
check(hb.pressed === 'true' && hb.label === 'Sound on' && hb.w >= 44 && hb.h >= 44 && hb.inside, 'home sound toggle starts on, labelled, 44 px: ' + JSON.stringify(hb));
await shot('home');
await page.click('#btn-sound');
hb = await homeBtn();
check(hb.pressed === 'false' && hb.label === 'Sound off', 'home sound toggle mutes');
check(await page.evaluate(() => JSON.parse(localStorage.getItem('windharbor.settings.v1')).muted) === true, 'mute is stored in settings');
check(await page.evaluate(() => window.__wh.audio.cue('brass')) === false, 'muted: no cue is scheduled');
await page.reload({ waitUntil: 'load' });
check((await homeBtn()).pressed === 'false' && await page.evaluate(() => window.__wh.audio.isMuted()), 'mute survives a reload');
await page.click('#btn-sound');
check((await homeBtn()).pressed === 'true', 'unmute');
await wait(150);
const audio = await page.evaluate(() => {
  const A = window.__wh.audio, out = { state: A.audioState(), ok: [], bad: [] };
  for (const n of A.CUE_NAMES) (A.cue(n) ? out.ok : out.bad).push(n);
  // a burst far beyond the voice cap must neither throw nor pile up
  for (let i = 0; i < 60; i++) A.cue('impact');
  return out;
});
notes.audio = { state: audio.state, cues: audio.ok.length, refused: audio.bad };
check(audio.state === 'running', 'audio context runs after a gesture: ' + audio.state);
check(audio.ok.length >= 20, 'cues are scheduled: ' + JSON.stringify(audio));

// ---------- 2. scenery and in-battle toggle ----------
await newMatch(1, false);
const scn = await page.evaluate(() => {
  const r = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
  const hit = (a, b) => a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
  const out = { pieces: [], overlaps: [], off: [] };
  const solid = [...document.querySelectorAll('#battle .hero, #battle .power, #battle .chip, #btn-end, #mana, #battle .icon-btn')].map((el) => [el.id || el.className, r(el)]);
  for (const el of document.querySelectorAll('#battle .scn')) {
    if (!el.getClientRects().length || getComputedStyle(el).display === 'none') continue;
    const b = r(el);
    out.pieces.push(el.className.replace('scn ', '') + '@' + el.parentNode.id);
    if (b.l < 0 || b.r > innerWidth || b.t < 0 || b.b > innerHeight) out.off.push(el.className);
    for (const [name, s] of solid) if (hit(b, s)) out.overlaps.push(el.className + ' x ' + name);
  }
  out.vent = !!document.querySelector('#zone-0 .scn-vent'); out.gauge = !!document.querySelector('#zone-1 .scn-gauge');
  out.anim = getComputedStyle(document.querySelector('.scn-level, .scn-glow')).animationName;
  out.scroll = document.documentElement.scrollHeight > innerHeight || document.documentElement.scrollWidth > innerWidth;
  return out;
});
notes.scenery = scn;
await shot('table');
check(scn.vent && scn.gauge, 'Iva has a kiln vent and Oru a rain gauge');
check(!scn.overlaps.length && !scn.off.length && !scn.scroll, 'scenery stays clear of controls and inside the viewport: ' + JSON.stringify(scn));
check(scn.anim !== 'none', 'scenery breathes when motion is allowed');
await page.click('#btn-menu');
const menuBtn = await page.$eval('.menu [data-sound]', (b) => ({ pressed: b.getAttribute('aria-pressed'), text: b.textContent.trim(), h: b.offsetHeight }));
check(menuBtn.pressed === 'true' && menuBtn.text === 'Sound on' && menuBtn.h >= 44, 'battle menu has the sound toggle: ' + JSON.stringify(menuBtn));
await page.click('.menu [data-sound]');
check(await page.$eval('.menu [data-sound]', (b) => b.textContent.trim()) === 'Sound off' && await page.evaluate(() => window.__wh.lib.settings.muted), 'battle toggle mutes and updates its label');
await page.click('.menu [data-sound]');
await page.click('.menu [data-a="close"]');
await page.keyboard.press('m');
check(await page.evaluate(() => window.__wh.audio.isMuted()) === true, 'M mutes from the keyboard');
await page.keyboard.press('m');
check(await page.evaluate(() => window.__wh.audio.isMuted()) === false, 'M unmutes');

// ---------- 3. motion sequences, each driven by rule events ----------
const SEQ = {
  me: { mana: 16, board: ['N05', ['N06', {}], 'K01'], hand: ['K06', 'T08', 'K04', 'N13', 'N04'], deck: ['N05', 'N05', 'N05', 'N05'], hero: { hp: 20, armor: 0 } },
  opp: { board: ['N16', ['N09', { hp: 1 }], ['N05', { hp: 2 }], 'N18'], deck: ['N05', 'N05', 'N05'], hero: { hp: 30, armor: 2 } },
};
async function sequence(label) {
  await fixture(SEQ);
  await watchFx();
  const t0 = Date.now();
  // minion from hand: card carried to its slot, ripple on landing
  await run({ type: 'play', card: await inHand('K06'), slot: 1 });
  if (label === 'motion') await shot('after-play');
  // area spell: one sweep across the enemy row, Last Light marks, deaths with sparks
  const p = run({ type: 'play', card: await inHand('T08') });
  await wait(420); await shot(label + '-sweep');
  await wait(380); await shot(label + '-deaths');
  await p;
  // targeted spell at the armored keeper: projectile, armor absorbed separately
  await run({ type: 'play', card: await inHand('K04'), target: 'h1' });
  // attack into a Shell: lunge, fracture
  let b = await ids();
  const shell = b.theirs.find((m) => m[1] === 'N18');
  if (shell) { const q = run({ type: 'attack', source: b.mine[0][0], target: shell[0] }); await wait(260); await shot(label + '-shell'); await q; }
  // buff, draw two (deck to hand with a flip), power
  b = await ids();
  await run({ type: 'play', card: await inHand('N04'), target: b.mine[0][0] });
  const d = run({ type: 'play', card: await inHand('N13') });
  await wait(430); await shot(label + '-draw');
  await d;
  await run({ type: 'power', target: 'h1' });
  // end turn: opponent draws face-down, plays (revealed), my next draw
  await run({ type: 'end' });
  return { ms: Date.now() - t0, classes: await seen(), left: await page.evaluate(() => new Promise((r) => setTimeout(() => r(document.getElementById('fx').children.length), 2800))), state: await page.evaluate(() => ({ phase: window.__wh.state.phase, active: window.__wh.state.active, busy: window.__wh.busy })) };
}
const mo = await sequence('motion');
notes.motion = { ms: mo.ms, leftover: mo.left };
for (const c of ['fly-card', 'ring', 'brass', 'sweep', 'spark', 'paper', 'll-mark', 'bolt', 'impact', 'shard', 'pop', 'dmg', 'armor', 'shellbreak', 'buff', 'in:c-back', 'cls:flying', 'fly-back', 'cls:lunging', 'cls:dying', 'cls:hit']) {
  check(mo.classes.includes(c), `motion: expected effect "${c}"`);
}
check(mo.left === 0, 'effects layer is empty after the sequence: ' + mo.left);
check(mo.state.phase === 'main' && mo.state.active === 0 && !mo.state.busy, 'turn returns to the player after the sequence: ' + JSON.stringify(mo.state));

// ---------- 4. opponent pacing and decision time ----------
await fixture({ me: { board: ['N05', 'N01'], hand: [], hero: { hp: 30 } }, opp: { board: ['N05', 'N10', 'N02'], hand: ['T03', 'N05', 'T05'], hero: { hp: 24 } } });
const pace = await page.evaluate(async () => {
  const W = window.__wh, t = [], n0 = W.actions.length;
  let last = n0;
  const done = W.run({ type: 'end' });
  const t0 = performance.now();
  while (performance.now() - t0 < 30000) {
    if (W.actions.length !== last) { last = W.actions.length; t.push(performance.now()); }
    if (!W.busy && W.state.active === 0 && W.actions.length > n0 + 1) break;
    await new Promise((r) => setTimeout(r, 10));
  }
  await done;
  const gaps = t.slice(1).map((x, i) => Math.round(x - t[i]));
  return { botActions: t.length - 1, gaps, types: W.actions.slice(n0 + 1).map((a) => a.type), nodes: W.ai.nodes };
});
notes.pacing = pace;
check(pace.botActions >= 3, 'the opponent takes several visible steps: ' + JSON.stringify(pace));
check(pace.gaps.slice(1).every((g) => g >= 350), 'opponent steps are at least 350 ms apart: ' + pace.gaps.join(','));
// ---------- 5. frame timing on a busy turn (4x CPU throttle) ----------
const BUSY = {
  me: { board: ['N16', 'K11', 'K01', 'N09', 'K06'], hand: ['K08', 'K10', 'K12', 'N13', 'K04', 'N02', 'K07', 'K03', 'N05'], deck: ['N05', 'N05', 'N05', 'N05', 'N05'], hero: { hp: 18, armor: 2 } },
  opp: { board: ['N16', 'T10', ['N18', {}], 'N09', 'T07'], hand: ['N05', 'N05', 'N05', 'N05'], hero: { hp: 26, armor: 4 } },
};
await fixture(BUSY);
const think = await page.evaluate(async () => {
  const A = await import('./js/ai.js');
  const s = window.__wh.state, times = [];
  for (let i = 0; i < 12; i++) { const t0 = performance.now(); A.chooseAction(s, s.active, {}); times.push(performance.now() - t0); }
  times.sort((a, b) => a - b);
  return { medianMs: +times[6].toFixed(1), maxMs: +times[11].toFixed(1) };
});
notes.think = think;
check(think.maxMs < 300, 'a crowded decision is far shorter than the pacing gap: ' + JSON.stringify(think));
await page.emulateCPUThrottling(4);
const frames = await page.evaluate(async () => {
  const W = window.__wh, d = [];
  let on = true, prev = performance.now();
  const tick = (t) => { d.push(t - prev); prev = t; if (on) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  const card = (id) => W.state.players[0].hand.find((c) => c.id === id).iid;
  const waitIdle = async () => { for (let i = 0; i < 2000 && (W.busy || W.state.active !== 0); i++) await new Promise((r) => setTimeout(r, 10)); };
  await W.run({ type: 'play', card: card('K08') }); await waitIdle();     // Kiln Spill: both rows, deaths, four Last Lights
  await W.run({ type: 'play', card: card('K10') }); await waitIdle();     // buff all, draw
  for (const m of W.state.players[0].board.slice()) {
    const foe = W.state.players[1];
    const g = foe.board.find((x) => x.guard) || foe.board[0];
    if (W.state.phase !== 'main') break;
    await W.run({ type: 'attack', source: m.iid, target: g ? g.iid : 'h1' }); await waitIdle();
  }
  if (W.state.phase === 'main') { await W.run({ type: 'play', card: card('K12'), target: 'h1' }); await waitIdle(); }
  on = false;
  const f = d.slice(2).sort((a, b) => a - b), n = f.length;
  return { frames: n, medianMs: +f[n >> 1].toFixed(1), p95Ms: +f[Math.floor(n * 0.95)].toFixed(1), maxMs: +f[n - 1].toFixed(1), over33: f.filter((x) => x > 33.4).length, over50: f.filter((x) => x > 50).length, seconds: +(d.reduce((a, b) => a + b, 0) / 1000).toFixed(1) };
});
await page.emulateCPUThrottling(1);
notes.frames4x = frames;
check(frames.p95Ms <= 34, 'busy turn at 4x CPU throttle keeps 95% of frames within 2 vsync: ' + JSON.stringify(frames));
await page.close();

// ---------- 6. reduced motion: instant placement, text feedback, no travel or particles ----------
page = await open({ reduced: true });
await newMatch(1);
const rm = await sequence('reduced');
notes.reduced = { ms: rm.ms };
for (const c of ['fly-card', 'sweep', 'spark', 'bolt', 'ring', 'fly-back', 'cls:lunging', 'cls:shake', 'in:c-back']) check(!rm.classes.includes(c), `reduced motion: "${c}" should not appear`);
for (const c of ['pop', 'dmg', 'armor', 'shellbreak', 'buff']) check(rm.classes.includes(c), `reduced motion keeps textual feedback "${c}"`);
check(rm.state.phase === 'main' && rm.state.active === 0 && !rm.state.busy, 'reduced motion: turn returns to the player');
check(rm.ms < mo.ms, `reduced motion is quicker (${rm.ms} vs ${mo.ms} ms)`);
const still = await page.evaluate(() => ({ scn: [...document.querySelectorAll('.scn-glow, .scn-level, .scn-cloud, .scn-drip')].map((e) => getComputedStyle(e).animationName), ledger: window.__wh.log.length }));
check(still.scn.length > 0 && still.scn.every((a) => a === 'none'), 'reduced motion: no ambient drift: ' + still.scn.join(','));
check(still.ledger > 8, 'reduced motion: ledger still records every step');
await shot('reduced-end');
await page.close();

// ---------- 7. audio unavailable: the game plays on silently ----------
page = await open({ noAudio: true });
await newMatch(8);
await page.click('#btn-end');
await idle();
const na = await page.evaluate(() => ({ state: window.__wh.audio.audioState(), cue: window.__wh.audio.cue('brass'), turn: window.__wh.state.turn }));
notes.noAudio = na;
check(na.state === 'failed' && na.cue === false && na.turn >= 3, 'without Web Audio the match continues silently: ' + JSON.stringify(na));
await page.click('#btn-menu');
await page.click('.menu [data-sound]');
check(await page.evaluate(() => window.__wh.lib.settings.muted) === true, 'the toggle still works when audio failed');
await page.close();

await browser.close();
console.log(JSON.stringify({ viewport: `${W}x${H}`, problems, notes }, null, 1));
process.exit(problems.length ? 1 : 0);
