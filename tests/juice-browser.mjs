// Round 8 checks in a real browser: interaction particles (press, keyboard, drag trail, charge,
// confirm, landing, impact, refusal), their cap and cleanup, reduced motion, and the full-deck
// "Replace a card" flow in the editor.
//   python3 -m http.server 8765 --bind 127.0.0.1 &
//   NODE_PATH=/path/to/node_modules node tests/juice-browser.mjs [baseUrl] [width] [height] [shotDir]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const [, , base = 'http://127.0.0.1:8765/', W = '390', H = '844', shots = ''] = process.argv;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [], notes = {};
const check = (ok, msg) => { if (!ok) problems.push(msg); };
const TOUCH = +W < 900, WIDE = +W >= 1100 && +H >= 620;

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
async function open({ reduced = false } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width: +W, height: +H, deviceScaleFactor: 1, hasTouch: TOUCH, isMobile: TOUCH });
  if (reduced) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  page.on('pageerror', (e) => { problems.push('pageerror: ' + e.message); console.error('pageerror:', e.stack || e.message); });
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('data:')) problems.push('external request: ' + r.url()); });
  return page;
}
let page = await open();
const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${W}x${H}-${name}.png` }); };
const idle = () => page.waitForFunction(() => !window.__wh.busy && window.__wh.state.active === 0 && window.__wh.state.phase === 'main', { timeout: 60000, polling: 50 });
const get = (fn, ...a) => page.evaluate(fn, ...a);

async function newMatch() {
  await page.goto(`${base}?speed=1&seed=5`, { waitUntil: 'load' });
  await get(() => { try { localStorage.clear(); } catch {} });
  await page.reload({ waitUntil: 'load' });
  await page.click('#btn-play'); await page.click('[data-a="start"]');
  await page.waitForSelector('.mull');
  await page.click('[data-ok]');
  await idle();
}
async function fixture(cfg) {
  await get(async (cfg) => {
    const E = await import('./js/engine.js');
    const s = window.__wh.state;
    s.turn = 15; s.active = 0; s.phase = 'main';
    const mk = (b) => { const [id, props] = Array.isArray(b) ? b : [b, {}]; return Object.assign(E.makeMinion(s, id), { sleeping: false }, props); };
    [cfg.me, cfg.opp].forEach((c, i) => {
      const p = s.players[i];
      p.maxMana = 10; p.mana = c.mana ?? 10; p.bonus = 0; p.powerUsed = c.powerUsed ?? false;
      p.board = (c.board || []).map(mk);
      p.hand = (c.hand || []).map((id) => ({ iid: 'c' + s.nextId++, id }));
      Object.assign(p.hero, c.hero || {});
    });
    window.__wh.refresh();
  }, cfg);
  await wait(250);
}
/** Record every element added to either effects layer, every class that appears on the table, and the largest number of particles alive at once. */
async function watch() {
  await get(() => {
    window.__log = { added: [], cls: new Set(), max: 0 };
    window.__obs?.disconnect();
    const live = () => document.querySelectorAll('#fx .pt, #fx .pt-ripple, #fx-top .pt, #fx-top .pt-ripple').length;
    window.__obs = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'attributes') { for (const c of m.target.classList) window.__log.cls.add(c); continue; }
        m.addedNodes.forEach((n) => { if (n.nodeType !== 1) return; if (n.id === 'fx-top') { window.__obs.observe(n, { childList: true }); for (const k of n.children) window.__log.added.push('top ' + k.className); } else if (n.parentNode && /^fx/.test(n.parentNode.id)) window.__log.added.push((n.parentNode.id === 'fx-top' ? 'top ' : '') + n.className); });
      }
      window.__log.max = Math.max(window.__log.max, live(), window.__wh.fx.active);
    });
    window.__obs.observe(document.getElementById('fx'), { childList: true });
    window.__obs.observe(document.body, { childList: true });
    const top = document.getElementById('fx-top');
    if (top) window.__obs.observe(top, { childList: true });
    for (const id of ['battle', 'editor', 'sheet']) { const el = document.getElementById(id); if (el) window.__obs.observe(el, { subtree: true, attributes: true, attributeFilter: ['class'] }); }
  });
}
const log = () => get(() => ({ added: window.__log.added.slice(), cls: [...window.__log.cls], max: window.__log.max }));
const parts = (l, fam) => l.added.filter((c) => /(^| )pt /.test(c) && (!fam || c.includes(' ' + fam + ' ')));
const ripples = (l, cls) => l.added.filter((c) => c.includes('pt-ripple') && (!cls || c.includes(cls)));
const ids = () => get(() => ({ hand: window.__wh.state.players[0].hand.map((c) => [c.iid, c.id]), mine: window.__wh.state.players[0].board.map((m) => [m.iid, m.id]), theirs: window.__wh.state.players[1].board.map((m) => [m.iid, m.id]) }));
const inHand = async (id) => (await ids()).hand.find((c) => c[1] === id)[0];
const mid = (sel) => get((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
const snap = () => get(() => { const p = window.__wh.state.players[0]; return { mana: p.mana, hand: p.hand.length, board: p.board.length, acts: window.__wh.actions.length, sel: window.__wh.sel }; });
/** Put whatever a click opened (sheet, picked-up card, target mode) away again. */
async function putBack() {
  for (let i = 0; i < 3; i++) {
    if (await get(() => !!document.querySelector('#sheet [data-close]') && !document.getElementById('overlay')?.hidden)) await get(() => document.querySelector('#sheet [data-close]').click());
    else if (await get(() => !!window.__wh.sel)) await page.keyboard.press('Escape');
    await wait(60);
  }
}
const SETUP = {
  me: { hand: ['K03', 'T03', 'N05', 'K04'], board: [['N19', {}], ['K03', {}]], mana: 10 },
  opp: { board: [['N10', {}], ['N05', {}]], hero: { hp: 30 } },
};

// ---------- 1. pressing a playable card: crew families differ in shape and in motion ----------
await newMatch();
await fixture(SETUP);
const kCard = `#hand .card[data-iid="${await inHand('K03')}"]`, tCard = `#hand .card[data-iid="${await inHand('T03')}"]`, nCard = `#hand .card[data-iid="${await inHand('N05')}"]`;
const before = await snap();
const fam = {};
for (const [name, sel] of [['kiln', kCard], ['tide', tCard], ['common', nCard]]) {
  await watch();
  const pt = await mid(sel);
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.down();
  fam[name] = await get(() => [...document.querySelectorAll('#fx .pt')].map((n) => { const cs = getComputedStyle(n), a = n.getAnimations()[0]; return { cls: n.className, clip: cs.clipPath, radius: cs.borderTopLeftRadius, ease: a ? String(a.effect.getKeyframes()[1].offset) : '', ms: a ? a.effect.getComputedTiming().duration : 0, pe: cs.pointerEvents }; }));
  if (name === 'kiln') await shot('press-kiln');
  if (name === 'tide') await shot('press-tide');
  await page.mouse.up();
  await wait(80);
  const l = await log();
  check(parts(l, name).length >= 4 && parts(l, name).length <= 7, `${name} press: 4 to 7 particles, got ${parts(l, name).length}`);
  check(parts(l).length === parts(l, name).length, `${name} press: only its own family`);
  check(ripples(l, name).length === 1, `${name} press: one contact ripple`);
  check(l.cls.includes('rim'), `${name} press: rim highlight on the card`);
  await putBack();
}
check(fam.kiln.length && fam.tide.length && fam.common.length, 'particles were alive right after the press: ' + JSON.stringify([fam.kiln.length, fam.tide.length, fam.common.length]));
if (fam.kiln.length && fam.tide.length) {
  check(fam.kiln.every((p) => p.pe === 'none'), 'particles are pointer-transparent');
  check(fam.kiln.some((p) => p.clip !== 'none') && fam.tide.every((p) => p.clip === 'none'), 'Kiln is angular (clipped chips), Tide is not');
  check(fam.tide.some((p) => p.radius === '50%'), 'Tide has round droplets');
  check(fam.kiln[0].ease !== fam.tide[0].ease, 'Kiln and Tide move on different curves');
  const avg = (a) => a.reduce((n, p) => n + p.ms, 0) / a.length;
  check(avg(fam.kiln) < avg(fam.tide), `Kiln is faster than Tide (${avg(fam.kiln).toFixed(0)} vs ${avg(fam.tide).toFixed(0)} ms)`);
  check(fam.kiln.concat(fam.tide).every((p) => p.ms >= 100 && p.ms <= 340), 'press particles are short-lived');
  notes.pressMs = { kiln: Math.round(avg(fam.kiln)), tide: Math.round(avg(fam.tide)) };
}
check(await get(() => document.getElementById('fx').getAttribute('aria-hidden')) === 'true', 'effects layer is hidden from assistive technology');
check(JSON.stringify(await snap()) === JSON.stringify(before), 'pressing and putting back spends nothing');

// ---------- 2. keyboard: the same answer from the middle of the card ----------
await watch();
await page.focus(kCard);
await page.keyboard.press('Enter');
await wait(80);
{ const l = await log(); check(parts(l, 'kiln').length >= 4 && l.cls.includes('rim'), 'keyboard selection gives particles and a rim'); }
await putBack();

// ---------- 3. drag: a sparse trail, bounded, gone on cancel, and one play per drop ----------
await watch();
{
  const pt = await mid(nCard);
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.down();
  await wait(60);
  await get(() => { window.__log.added.length = 0; });
  // 400 small moves in a tight loop: far more events than particles
  for (let i = 0; i < 100; i++) await page.mouse.move(pt.x + Math.sin(i / 4) * 60, pt.y - 60 - (i % 40) * 3);
  const l = await log();
  const trail = l.added.filter((c) => c.includes('trail'));
  check(trail.length >= 2 && trail.length < 100, `drag leaves a sparse trail (${trail.length} particles for 100 moves)`);
  check(l.max <= (await get(() => window.__wh.fx.max)), `never more than the cap alive at once (peak ${l.max})`);
  notes.trail = { moves: 100, particles: trail.length, peak: l.max };
  await shot('drag-trail');
  await page.keyboard.press('Escape');
  check(await get(() => document.querySelectorAll('#fx .pt.trail').length) === 0, 'the trail stops at once when the drag is cancelled');
  await page.mouse.up();
  await wait(80);
  check(JSON.stringify(await snap()) === JSON.stringify(before), 'a cancelled drag spends nothing');
  // now drop it on the board, with a burst of extra presses and releases around the drop
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(pt.x, pt.y - i * 40);
  const row = await mid('#row-0');
  await page.mouse.move(row.x + 120, row.y);
  await page.mouse.up();
  await page.mouse.down(); await page.mouse.up(); await page.mouse.down(); await page.mouse.up();
  await idle(); await wait(120); await putBack();
  const after = await snap();
  check(after.board === before.board + 1 && after.mana === before.mana - 2 && after.hand === before.hand - 1 && after.acts === before.acts + 1, 'drop plus rapid taps plays the card exactly once: ' + JSON.stringify(after));
  const l2 = await log();
  check(parts(l2, 'common').length >= 8, 'the minion lands with a low burst around its base');
  check(await get(() => document.querySelectorAll('#fx .pt.trail').length) === 0, 'no trail after the drop');
}

// ---------- 4. attacker: charge, refusal by a Guard, confirmed target, heavy impact ----------
{
  const b = await ids();
  const mine = b.mine.find((m) => m[1] === 'N19')[0], guard = b.theirs.find((m) => m[1] === 'N10')[0], other = b.theirs.find((m) => m[1] === 'N05')[0];
  await watch();
  const a = await mid(`[data-id="${mine}"]`);
  await page.mouse.click(a.x, a.y);
  await wait(60);
  let l = await log();
  check(l.cls.includes('charging') && parts(l).length >= 4, 'selecting an attacker shows a charge');
  check(await get(() => document.querySelectorAll('#battle .legal').length) > 0, 'legal targets stay outlined during the charge');
  await shot('charge');
  const s0 = await snap();
  await watch();
  const o = await mid(`[data-id="${other}"]`);
  await page.mouse.click(o.x, o.y);
  await wait(60);
  l = await log();
  check(l.cls.includes('rejected') && ripples(l, 'nope').length === 1, 'a blocked attack gets a refusal pulse');
  check(parts(l).length === 0, 'a refused action throws no success particles');
  check(/Guard/.test(await get(() => document.getElementById('toast').textContent)), 'the refusal is still explained');
  check((await snap()).acts === s0.acts, 'the refused attack did not happen');
  await shot('refused');
  await watch();
  const g = await mid(`[data-id="${guard}"]`);
  await page.mouse.click(g.x, g.y);
  await wait(40);
  l = await log();
  check(parts(l).length >= 4, 'confirming a target converges on it');
  await wait(330); await shot('impact');
  await idle(); await wait(100);
  l = await log();
  check(parts(l).filter((c) => c.includes('v2')).length >= 4, 'a heavy hit throws directional streaks');
  check((await snap()).acts === s0.acts + 1, 'the attack resolved once');
}

// ---------- 5. power: a rising charge; unaffordable: refusal ----------
{
  await watch();
  const p = await mid('[data-power="0"]');
  await page.mouse.click(p.x, p.y);
  await wait(60);
  let l = await log();
  check(l.cls.includes('charging') && parts(l, 'kiln').length >= 4, 'preparing the power shows a crew charge');
  await putBack();
  await get(() => { window.__wh.state.players[0].mana = 0; window.__wh.refresh(); });
  await watch();
  await page.mouse.click(p.x, p.y);
  await wait(60);
  l = await log();
  check(l.cls.includes('rejected') && parts(l).length === 0, 'an unaffordable power is refused without sparks');
  await putBack();
}

// ---------- 6. nothing is left behind; a new table starts clean ----------
await wait(700);
check(await get(() => document.getElementById('fx').children.length === 0 && window.__wh.fx.active === 0), 'effects layer is empty after the sequence');
await get(() => { window.__wh.state.players[0].mana = 10; window.__wh.refresh(); });
{
  const pt = await mid(kCard);
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.down();
  const alive = await get(() => window.__wh.fx.active);
  // a challenge started mid-effect (the same path as Reset) takes the particles with it
  const left = await get(async () => { const { PUZZLES } = await import('./js/puzzles.js'); window.__wh.startPuzzle(PUZZLES[0].id); return window.__wh.fx.active + document.querySelectorAll('#fx .pt, #fx .pt-ripple').length; });
  await page.mouse.up();
  check(alive > 0 && left === 0, `starting a challenge clears live particles (${alive} before, ${left} after)`);
}
await newMatch();
// round 13: the opening draw now throws a short glint of its own; give it time to finish, then nothing may be left
await wait(900);
check(await get(() => document.querySelectorAll('#fx .pt, #fx .pt-ripple').length === 0 && window.__wh.fx.active === 0), 'a rematch starts with no particles');
await page.close();

// ---------- 7. reduced motion: no travelling particles, the static answers stay ----------
page = await open({ reduced: true });
await newMatch();
await fixture(SETUP);
{
  await watch();
  const k = `#hand .card[data-iid="${await inHand('K03')}"]`, n = `#hand .card[data-iid="${await inHand('N05')}"]`;
  let pt = await mid(k);
  await page.mouse.move(pt.x, pt.y); await page.mouse.down(); await page.mouse.up(); await wait(60); await putBack();
  pt = await mid(n);
  await page.mouse.move(pt.x, pt.y); await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(pt.x, pt.y - i * 35);
  await page.mouse.up(); await idle(); await wait(80); await putBack();
  const b = await ids();
  const mine = b.mine.find((m) => m[1] === 'N19')[0], other = b.theirs.find((m) => m[1] === 'N05')[0], guard = b.theirs.find((m) => m[1] === 'N10')[0];
  let a = await mid(`[data-id="${mine}"]`); await page.mouse.click(a.x, a.y); await wait(40);
  a = await mid(`[data-id="${other}"]`); await page.mouse.click(a.x, a.y); await wait(40);
  const said = await get(() => document.getElementById('toast').textContent);
  a = await mid(`[data-id="${guard}"]`); await page.mouse.click(a.x, a.y); await idle(); await wait(80);
  const l = await log();
  check(parts(l).length === 0 && ripples(l).length === 0, `reduced motion: no particles or ripples (${parts(l).length + ripples(l).length})`);
  for (const c of ['rim', 'charging', 'rejected']) check(l.cls.includes(c), `reduced motion keeps the static "${c}" answer`);
  check(/Guard/.test(said), 'reduced motion: the refusal is explained in words');
  check((await snap()).board === 3, 'reduced motion: the drag still played the card');
}
await page.close();

// ---------- 8. deck editor: add and remove feedback, Replace a card on a full deck ----------
page = await open();
await page.goto(base, { waitUntil: 'load' });
await get(() => { try { localStorage.clear(); } catch {} });
await page.reload({ waitUntil: 'load' });
const tap = async (sel) => {
  const pt = await get((s) => { const el = document.querySelector(s); if (!el) return null; el.scrollIntoView({ block: 'center', inline: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
  if (!pt) { problems.push('missing ' + sel); return; }
  await page.mouse.click(pt.x, pt.y); await wait(50);
};
const total = () => get(() => +document.querySelector('#ed-handle b').textContent.match(/(\d+)\/24/)[1]);
const toastText = () => get(() => { const t = document.getElementById('toast'); return t.classList.contains('show') ? t.textContent : ''; });
const presets = () => get(() => JSON.stringify(window.__wh.lib.all().filter((d) => d.preset || d.recipe).map((d) => d.cards)));
const rowsOf = () => get(() => Object.fromEntries([...document.querySelectorAll('#ed-rows li[data-id]')].map((li) => [li.dataset.id, +li.querySelector('.d-n').textContent.slice(1)])));
const frozen = await presets();
await tap('#btn-decks');
await tap('.shelf-card:nth-child(1) [data-a="edit"]');
check(await total() === 24, 'editing a starter opens a full copy');
const start = await rowsOf();
const inId = 'N24', twoId = Object.keys(start).find((id) => start[id] === 2);
check(!start[inId], 'fixture: the card to add is not in the starter');
await get((id) => document.querySelector(`.tile[data-id="${id}"]`).scrollIntoView({ block: 'center' }), inId);
const scroll0 = await get(() => document.getElementById('ed-coll').scrollTop);
await watch();
await tap(`.tile[data-id="${inId}"] .tile-add`);
check((await toastText()).includes('24 cards') && await total() === 24, 'a 25th card is still refused');
check((await log()).cls.includes('rejected'), 'the refused add button says no');
// a card already at two copies offers no replacement
await tap(`.tile[data-id="${twoId}"] .tile-card`);
check(await get(() => !document.querySelector('#sheet [data-swap]') && document.querySelector('#sheet [data-add]').disabled), 'no Replace for a card already at two copies');
await get(() => document.querySelector('#sheet [data-close]').click());
// the eligible card offers it
await tap(`.tile[data-id="${inId}"] .tile-card`);
check((await get(() => (document.querySelector('#sheet [data-swap]') || {}).textContent || '')).includes('Replace a card'), 'a full deck offers "Replace a card"');
await shot('replace-offer');
await get(() => document.querySelector('#sheet [data-swap]').click());
await wait(80);
const list = await get(() => [...document.querySelectorAll('#sheet .swap-list [data-out]')].map((b) => ({ id: b.dataset.out, cost: b.querySelector('.d-cost').textContent, name: b.querySelector('.d-name').textContent, n: b.querySelector('.d-n').textContent, h: b.getBoundingClientRect().height })));
check(list.length === Object.keys(start).length && list.every((r) => r.name && r.cost !== '' && /^×[12]$/.test(r.n) && r.h >= 44), 'the list shows every deck card with name, cost and copies: ' + list.length);
check(await get(() => { const b = document.querySelector('#sheet [data-no]').getBoundingClientRect(); return b.bottom <= innerHeight && b.top >= 0; }), 'Cancel is in reach on the replace sheet');
await shot('replace-list');
await get(() => document.querySelector('#sheet [data-no]').click());
await wait(60);
check(JSON.stringify(await rowsOf()) === JSON.stringify(start) && await total() === 24, 'cancelling leaves the draft exactly as it was');
check(await get(() => !!document.querySelector('#sheet [data-swap]')), 'cancel returns to the card');
await get(() => document.querySelector('#sheet [data-swap]').click());
await wait(60);
await page.keyboard.press('Escape');
await wait(60);
check(JSON.stringify(await rowsOf()) === JSON.stringify(start), 'Escape leaves the draft exactly as it was');
await tap(`.tile[data-id="${inId}"] .tile-card`);
await get(() => document.querySelector('#sheet [data-swap]').click());
await wait(60);
await watch();
// the helper centres whatever it taps, so the reference is taken after the last tap, right before the swap itself
const scroll1 = await get(() => document.getElementById('ed-coll').scrollTop);
const outId = list[0].id;
await get((id) => document.querySelector(`#sheet [data-out="${id}"]`).click(), outId);
await wait(60);
{
  const now = await rowsOf(), l = await log();
  check(await total() === 24 && now[inId] === 1 && (now[outId] || 0) === start[outId] - 1, 'one out, one in, still 24: ' + JSON.stringify([now[inId], now[outId]]));
  check((await get(() => document.getElementById('ed-badges').textContent)).includes('Ready'), 'the deck is still legal');
  check((await toastText()).includes('out') && (await toastText()).includes('in'), 'the swap is announced');
  check(l.added.some((c) => c.startsWith('top ') && c.includes('pt ')), 'the swap throws particles above the sheet');
  check(await get((id) => document.querySelector(`.tile[data-id="${id}"] .pips i`).classList.contains('on'), inId), 'the grid tile shows the new copy');
  check(Math.abs(await get(() => document.getElementById('ed-coll').scrollTop) - scroll1) < 2, 'the grid kept its scroll position: ' + scroll0 + ' ' + scroll1);
  await shot('replace-done');
  await get(() => document.querySelector('#sheet [data-close]').click());
}
// plain remove and add: counters pulse, particles from the button
await watch();
await tap(`.tile[data-id="${inId}"] .tile-card`);
await get(() => document.querySelector('#sheet [data-sub]').click());
await wait(60);
check(await total() === 23, 'remove from the sheet');
await get(() => document.querySelector('#sheet [data-close]').click());
await watch();
await tap(`.tile[data-id="${inId}"] .tile-add`);
{
  const l = await log();
  check(await total() === 24 && parts(l).length >= 4 && l.cls.includes('bump'), `adding pulses the counters and throws particles (${parts(l).length})`);
  // round 17: this add completes the list, so the seal's fountain in the keeper's colours (Kiln) joins the card's own
  check(parts(l).every((c) => c.includes(' common ') || c.includes(' kiln ')) && parts(l).some((c) => c.includes(' common ')), 'the add effect is in the card\'s crew family, the seal in the keeper\'s');
}
check(await presets() === frozen, 'starters and recipes are untouched');
check(await get(() => window.__wh.lib.saved.length) === 0, 'nothing was saved without asking');
await wait(500);
check(await get(() => document.querySelectorAll('.pt, .pt-ripple').length) === 0, 'editor effects clean up');

await browser.close();
console.log(JSON.stringify({ viewport: `${W}x${H}`, notes, problems }, null, 2));
process.exit(problems.length ? 1 : 0);
