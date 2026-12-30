// Round 15 checks in a real browser: the warning on an enemy Grit minion that would survive the blow
// being aimed, a minion's death (halves, cut, wisp), the result sheet's lanterns and ash, reduced
// motion, the two lists that join two keywords and the Mind the Boar challenge.
//   NODE_PATH=/path/to/node_modules node tests/finish-browser.mjs [baseUrl] [width] [height] [shotDir]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const [, , base = 'http://127.0.0.1:8765/', W = '390', H = '844', shots = ''] = process.argv;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [], notes = {};
const check = (ok, msg) => { if (!ok) problems.push(msg); };
const TOUCH = +W < 900;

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

async function newMatch(speed = 1) {
  await page.goto(`${base}?speed=${speed}&seed=5`, { waitUntil: 'load' });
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
      p.maxMana = 10; p.mana = c.mana ?? 10; p.bonus = 0; p.powerUsed = false; p.fallen = 0; p.spells = 0;
      p.board = (c.board || []).map(mk);
      p.hand = (c.hand || []).map((id) => ({ iid: 'c' + s.nextId++, id }));
      Object.assign(p.hero, c.hero || {});
    });
    window.__wh.refresh();
  }, cfg);
  await wait(250);
}
// Effects are short-lived: record every node added to the effects layers while an action plays.
async function watch() {
  await get(() => {
    window.__log = { added: [] };
    window.__obs?.disconnect();
    window.__obs = new MutationObserver((list) => { for (const m of list) m.addedNodes.forEach((n) => { if (n.nodeType === 1) window.__log.added.push(n.className + '|' + (n.textContent || '').slice(0, 40)); }); });
    window.__obs.observe(document.getElementById('fx'), { childList: true });
    const top = document.getElementById('fx-top'); if (top) window.__obs.observe(top, { childList: true });
  });
}
const added = () => get(() => window.__log.added.slice());
const run = async (a) => { await get((a) => window.__wh.run(a), a); await idle(); await wait(120); };
const ids = () => get(() => { const s = window.__wh.state; return { hand: s.players[0].hand.map((c) => [c.iid, c.id]), mine: s.players[0].board.map((m) => [m.iid, m.id, m.atk, m.hp]), foe: s.players[1].hero.hp }; });
const card = (st, id) => st.hand.find((c) => c[1] === id)[0];


const warned = () => get(() => [...document.querySelectorAll('#row-1 .token')].map((el) => ({ id: el.dataset.id, warn: el.classList.contains('grit-warn'), tag: getComputedStyle(el, '::after').content })));
const status = () => get(() => document.getElementById('status').textContent);
const foeIds = () => get(() => window.__wh.state.players[1].board.map((m) => [m.iid, m.id, m.hp]));
const esc = async () => { await page.keyboard.press('Escape'); await wait(150); };
const clickTok = async (iid) => { await get((iid) => document.querySelector(`#battle [data-id="${iid}"]`).click(), iid); await wait(200); };
const DECO = '.death-half, .death-cut, .death-wisp';

async function table(reduced) {
  const tag = reduced ? 'reduced: ' : '';
  await newMatch();
  await fixture({ me: { hand: [], board: ['N05', 'N21'], hero: { hp: 30, armor: 0 } }, opp: { board: ['K18', 'N30', ['K18', { hp: 2 }]], hand: [], hero: { hp: 30, armor: 0 } } });
  const st = await ids(), foe = await foeIds();
  const beetle = st.mine.find((m) => m[1] === 'N05')[0], whale = st.mine.find((m) => m[1] === 'N21')[0];
  // a 2-attack minion: the 5-health Boar and the 4-health Urchin live and pay, the 2-health Boar dies
  await clickTok(beetle);
  let w = await warned();
  check(w[0].warn && w[1].warn && !w[2].warn, tag + 'a 2-attack attacker is warned off the two Grit minions that would live: ' + JSON.stringify(w));
  check(/Grit!/.test(w[0].tag), tag + 'the warning is a written tag: ' + w[0].tag);
  check(/Grit/.test(await status()), tag + 'the status line explains the tag: ' + await status());
  if (!reduced) await shot('grit-warn');
  await esc();
  check((await warned()).every((x) => !x.warn), tag + 'cancelling clears the warning');
  // a 5-attack minion kills the Boar and the Urchin outright: no warning on either
  await clickTok(whale);
  w = await warned();
  check(w.every((x) => !x.warn), tag + 'no warning when the blow kills: ' + JSON.stringify(w));
  check(!/Grit/.test(await status()), tag + 'and the status line says nothing about Grit: ' + await status());
  await esc();
  // Hot Rivet deals 1: all three live and pay
  await get(() => document.querySelector('[data-power="0"]').click()); await wait(200);
  w = await warned();
  check(w.length === 3 && w.every((x) => x.warn), tag + 'the power is warned off all three: ' + JSON.stringify(w));
  await esc();
  // a death: the Whale kills the Urchin
  await watch();
  await get((a) => { window.__wh.run(a); }, { type: 'attack', source: whale, target: foe[1][0] });
  await wait(reduced ? 60 : 120);
  const mid = await get((sel) => ({ deco: document.querySelectorAll(sel).length, cleft: document.querySelectorAll('.token.cleft').length }), DECO);
  if (!reduced) await shot('death-mid');
  await idle(); await wait(900);
  const a = await added();
  const n = (re) => a.filter((x) => re.test(x.split('|')[0])).length;
  if (!reduced) {
    check(n(/death-half/) === 2 && n(/death-cut/) === 1 && n(/death-wisp/) === 1, tag + 'one death: two halves, a cut and a wisp: ' + JSON.stringify([n(/death-half/), n(/death-cut/), n(/death-wisp/)]));
    notes.deathMid = mid;
  } else check(n(/death-/) === 0 && mid.cleft === 0, tag + 'no death decoration: ' + JSON.stringify(a));
  check(await get((sel) => document.querySelectorAll(sel).length, DECO) === 0, tag + 'the decoration is gone afterwards');
  check((await foeIds()).length === 2, tag + 'the Urchin left the row');
  // four deaths at once: wisps only, no halves
  await fixture({ me: { hand: ['K08'], board: [], hero: { hp: 30, armor: 0 } }, opp: { board: ['N01', 'N02', 'N06', 'N09'].map((id) => [id, { shell: false }]), hand: [], hero: { hp: 30, armor: 0 } } });
  await watch();
  await run({ type: 'play', card: card(await ids(), 'K08') });
  await wait(700);
  const b = await added(), m = (re) => b.filter((x) => re.test(x.split('|')[0])).length;
  if (!reduced) check(m(/death-half/) === 0 && m(/death-wisp/) === 4, tag + 'four deaths: four wisps and no halves: ' + JSON.stringify([m(/death-half/), m(/death-wisp/)]));
  else check(m(/death-/) === 0, tag + 'no decoration for four deaths');
  // the result sheet
  await fixture({ me: { hand: [], board: [], hero: { hp: 30, armor: 0 } }, opp: { board: [], hand: [], hero: { hp: 1, armor: 0 } } });
  await get(() => { window.__wh.run({ type: 'power', target: 'h1' }); });
  await page.waitForSelector('.result', { timeout: 30000 });
  await wait(500);
  const r = await get(() => { const fx = document.querySelector('.result .r-fx'), btn = document.querySelector('.result [data-a="rematch"]').getBoundingClientRect(); return { title: document.querySelector('.result h2').textContent, fx: fx && fx.className, n: fx ? fx.querySelectorAll('i').length : 0, rays: !!(fx && fx.querySelector('.r-rays')), ptr: fx && getComputedStyle(fx).pointerEvents, btnIn: btn.top >= 0 && btn.bottom <= innerHeight + 1, hit: document.elementFromPoint(btn.left + btn.width / 2, btn.top + btn.height / 2).dataset.a, scroll: document.documentElement.scrollWidth > innerWidth + 1 }; });
  check(r.title === 'Victory' && r.btnIn && r.hit === 'rematch' && !r.scroll, tag + 'the win sheet shows and Rematch can be pressed: ' + JSON.stringify(r));
  if (!reduced) { check(/win/.test(r.fx) && r.n === 16 && r.rays && r.ptr === 'none', tag + 'sixteen lanterns and rays behind a win: ' + JSON.stringify(r)); await shot('result-win'); }
  else check(!r.fx, tag + 'no decoration on the result sheet');
  // a loss
  await get(() => document.querySelector('.result [data-a="rematch"]').click());
  await page.waitForSelector('.mull'); await page.click('[data-ok]'); await idle();
  check(await get(() => document.querySelectorAll('.r-fx').length) === 0, tag + 'a rematch starts without the decoration');
  await get(() => { window.__wh.run({ type: 'concede', player: 0 }); });
  await page.waitForSelector('.result', { timeout: 30000 });
  await wait(500);
  const l = await get(() => { const fx = document.querySelector('.result .r-fx'); return { title: document.querySelector('.result h2').textContent, fx: fx && fx.className, n: fx ? fx.querySelectorAll('i').length : 0, rays: !!(fx && fx.querySelector('.r-rays')) }; });
  check(l.title === 'Defeat', tag + 'conceding is a defeat');
  if (!reduced) { check(/lose/.test(l.fx) && l.n === 12 && !l.rays, tag + 'twelve ash flakes and no rays behind a loss: ' + JSON.stringify(l)); await shot('result-lose'); }
  else check(!l.fx, tag + 'no decoration on the loss sheet');
}
await table(false);
await page.close();
page = await open({ reduced: true });
await table(true);
await page.close();

// the two lists
page = await open();
await page.goto(base, { waitUntil: 'load' });
await get(() => { try { localStorage.clear(); } catch {} });
await page.reload({ waitUntil: 'load' });
const tap = async (sel) => { await page.waitForSelector(sel, { visible: true }); await get((s) => { const el = document.querySelector(s); el.scrollIntoView({ block: 'center' }); el.click(); }, sel); await wait(120); };
check(/0\/16/.test(await get(() => document.getElementById('btn-puzzles').textContent)), 'home counts sixteen challenges');
await tap('#btn-decks');
const rec = await get(() => [...document.querySelectorAll('#recipes .recipe-card')].map((c) => ({ text: c.textContent, w: c.getBoundingClientRect().width })));
check(rec.length === 22 && rec.some((r) => /Struck Bell/.test(r.text)) && rec.some((r) => /Moored Fleet/.test(r.text)), 'twenty-two recipes with both two-keyword lists: ' + rec.length);
check(rec.every((r) => r.w <= +W) && await get(() => document.documentElement.scrollWidth <= innerWidth + 1), 'recipe cards fit the screen');
await get(() => [...document.querySelectorAll('#recipes .recipe-card')].find((c) => /Struck Bell/.test(c.textContent)).scrollIntoView({ block: 'center' }));
await shot('recipes');
notes.recipes = rec.length;

// ---------- Mind the Boar: the tag in a challenge, then failed and solved through the page ----------
const PZ = await get(async () => (await import('./js/puzzles.js')).PUZZLES.filter((p) => p.id === 'mind-the-boar').map((p) => ({ id: p.id, solution: p.solution, trap: p.trap })));
check(PZ.length === 1, 'the new challenge is in the list');
await page.goto(`${base}?speed=1`, { waitUntil: 'load' });
const settle = () => page.waitForFunction(() => !window.__wh.busy || (window.__wh.puzzle && window.__wh.puzzle.verdict), { timeout: 30000, polling: 40 });
for (const p of PZ) {
  for (const [line, want] of [[p.trap, 'failed'], [p.solution, 'solved']]) {
    await get((id) => window.__wh.startPuzzle(id), p.id);
    await page.waitForFunction((id) => window.__wh.puzzle && window.__wh.puzzle.id === id && !window.__wh.puzzle.verdict && !window.__wh.busy, { timeout: 20000 }, p.id);
    if (want === 'failed') {
      // aiming the Beetle at the Boar shows the tag; aiming the Ram does not
      const mine = await get(() => window.__wh.state.players[0].board.map((m) => [m.iid, m.id]));
      await clickTok(mine.find((m) => m[1] === 'N05')[0]);
      check((await warned())[0].warn, 'challenge: the Beetle is warned off the Boar');
      await shot('challenge-mind-the-boar');
      await esc();
      await clickTok(mine.find((m) => m[1] === 'N19')[0]);
      check(!(await warned())[0].warn, 'challenge: the Ram is not warned');
      await esc();
    }
    for (const step of line) {
      await get(async (step) => { const P = await import('./js/puzzles.js'); window.__wh.run(P.stepAction(window.__wh.state, step)); }, step);
      await settle(); await wait(80);
      if (await get(() => window.__wh.puzzle.verdict)) break;
    }
    if (!(await get(() => window.__wh.puzzle.verdict))) { await get(() => document.getElementById('btn-end').click()); await page.waitForFunction(() => window.__wh.puzzle && window.__wh.puzzle.verdict, { timeout: 40000 }); }
    const v = await get(() => window.__wh.puzzle.verdict);
    check(v === want, `${p.id}: ${want === 'solved' ? 'the Ram first wins' : 'Spark Tongs on the Boar fails'} (got ${v})`);
    await page.waitForSelector('.pz-result', { timeout: 20000 }); await wait(300);
    const fx = await get(() => { const f = document.querySelector('.pz-result .r-fx'); return f ? f.className : ''; });
    check(want === 'solved' ? /win/.test(fx) : !fx, `${p.id}: lanterns only behind a solved challenge: "${fx}"`);
    if (want === 'solved') await shot('challenge-solved');
    await page.keyboard.press('Escape'); await wait(150);
  }
}
check((await get(() => JSON.parse(localStorage.getItem('windharbor.settings.v1') || '{}').puzzles || {}))['mind-the-boar'] === true, 'the solved challenge is stored');

await browser.close();
console.log(JSON.stringify({ viewport: `${W}x${H}`, notes, problems }, null, 2));
process.exit(problems.length ? 1 : 0);
