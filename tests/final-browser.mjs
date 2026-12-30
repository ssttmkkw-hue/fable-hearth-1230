// Round 17 checks in a real browser: the danger mark and beat on a keeper at 10 health or less, the
// motes a power draws in, the motes over refilled crystals, reduced motion, the two new two-keyword
// recipes with their deck advice, and the seal on the card that completes a list in the editor.
//   NODE_PATH=/path/to/node_modules node tests/final-browser.mjs [baseUrl] [width] [height] [shotDir]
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


const hero = (pl) => get((pl) => { const el = document.querySelector(`#battle .hero[data-id="h${pl}"]`); return { low: el.classList.contains('low'), beat: getComputedStyle(el, '::after').animationName, hp: +el.querySelector('.h-hp').textContent }; }, pl);

async function table(reduced) {
  const tag = reduced ? 'reduced: ' : '';
  await newMatch(reduced ? 4 : 1);
  check(await get(() => window.__wh.state.players[0].keeper) === 'iva', tag + 'fixture: the player is Iva');
  await fixture({ me: { board: ['N05'], hand: ['K04'], hero: { hp: 30 } }, opp: { board: [], hand: [], hero: { hp: 12, armor: 0 } } });
  let h1 = await hero(1);
  check(!h1.low && h1.hp === 12 && !(await hero(0)).low, tag + 'at 12 health no keeper is marked: ' + JSON.stringify(h1));
  // the power draws motes in and leaves a ripple; 11 health is not danger yet
  await watch();
  await run({ type: 'power', player: 0, target: 'h1' });
  let log = await added();
  h1 = await hero(1);
  check(h1.hp === 11 && !h1.low, tag + 'Hot Rivet lands and 11 is not danger: ' + JSON.stringify(h1));
  if (reduced) check(!log.some((x) => /^pt/.test(x)), tag + 'the power throws no particles: ' + log.filter((x) => /^pt/.test(x)).length);
  else check(log.some((x) => x.startsWith('pt-ripple kiln')) && log.filter((x) => x.startsWith('pt kiln')).length >= 8, tag + 'the power draws eight motes in and ripples: ' + JSON.stringify(log.filter((x) => /^pt/.test(x)).length));
  check(!log.some((x) => /danger/.test(x)), tag + 'no danger mark above 10');
  // Spark Tongs takes the keeper to 9: the mark fires once and the beat stays
  await watch();
  let st = await ids();
  await run({ type: 'play', player: 0, card: card(st, 'K04'), target: 'h1' });
  log = await added();
  h1 = await hero(1);
  check(h1.hp === 9 && h1.low, tag + 'at 9 health the keeper is marked: ' + JSON.stringify(h1));
  check(log.filter((x) => x.startsWith('pop danger|In danger')).length === 1, tag + 'one "In danger" label: ' + JSON.stringify(log.filter((x) => /danger/.test(x))));
  if (reduced) check(!log.some((x) => /dangerring/.test(x)) && h1.beat === 'none', tag + 'no ring and a still rim: ' + h1.beat);
  else check(log.some((x) => x.startsWith('ring dangerring')) && h1.beat === 'lowBeat', tag + 'a ring opens and the portrait beats: ' + h1.beat);
  if (!reduced) await shot('danger');
  // a second blow below the line does not repeat the label
  await watch();
  st = await ids();
  await run({ type: 'attack', player: 0, source: st.mine[0][0], target: 'h1' });
  log = await added();
  h1 = await hero(1);
  check(h1.hp === 7 && h1.low && !log.some((x) => /danger/.test(x)), tag + 'the mark is not repeated at 7: ' + JSON.stringify(log.filter((x) => /danger/.test(x))));
  // my own keeper: healing above the line clears the beat, a table refreshed below it shows it without a label
  await fixture({ me: { board: [], hand: [], hero: { hp: 8 } }, opp: { board: [], hand: [], hero: { hp: 30 }, mana: 0 } });
  check((await hero(0)).low && !(await hero(1)).low, tag + 'my keeper at 8 beats, theirs at 30 does not');
  check(await get(() => { const r = document.querySelector('#battle .hero[data-id="h0"]').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }), tag + 'the marked keeper stays on screen');
  // my next turn: every full crystal throws a mote as the row refills
  await get(() => { const s = window.__wh.state; s.players[1].hand = []; s.players[1].board = []; });
  await watch();
  await get(() => window.__wh.run({ type: 'end', player: 0 }));
  await page.waitForFunction(() => window.__wh.state.turn > 15 && window.__wh.state.active === 0 && !window.__wh.busy, { timeout: 60000, polling: 50 });
  await wait(500);
  log = await added();
  const motes = log.filter((x) => x.startsWith('pt kiln v0')).length;
  const gems = await get(() => document.querySelectorAll('#mana .gem.full').length);
  if (reduced) check(motes === 0, tag + 'no motes over the crystals: ' + motes);
  else check(gems >= 8 && motes >= gems, tag + `a mote for each of ${gems} full crystals: ${motes}`);
  await wait(900);
  check(await get(() => document.getElementById('fx').childElementCount) === 0, tag + 'the effects layer empties: ' + await get(() => document.getElementById('fx').childElementCount));
  check(await get(() => window.__wh.recoveries) === 0, tag + 'no recovery was needed');
}
await table(false);
await page.close();
page = await open({ reduced: true });
await table(true);
await page.close();

// ---------- recipes, advice, the sealed deck ----------
for (const reduced of [false, true]) {
  const tag = reduced ? 'reduced: ' : '';
  page = await open({ reduced });
  await page.goto(base, { waitUntil: 'load' });
  await get(() => { try { localStorage.clear(); } catch {} });
  await page.reload({ waitUntil: 'load' });
  const tap = async (sel) => { await page.waitForSelector(sel, { visible: true }); await get((s) => { const el = document.querySelector(s); el.scrollIntoView({ block: 'center' }); el.click(); }, sel); await wait(120); };
  await tap('#btn-decks');
  const rec = await get(() => [...document.querySelectorAll('#recipes .recipe-card')].map((c) => ({ text: c.textContent, w: c.getBoundingClientRect().width })));
  check(rec.length === 22 && rec.some((r) => /Cinder Regatta/.test(r.text) && /salvage and flotilla/i.test(r.text)) && rec.some((r) => /Riptide Drill/.test(r.text) && /grit and sortie/i.test(r.text)), tag + 'twenty-two recipes with both new two-keyword lists: ' + rec.length);
  check(rec.every((r) => r.w <= +W) && await get(() => document.documentElement.scrollWidth <= innerWidth + 1), tag + 'recipe cards fit the screen');
  if (!reduced) { await get(() => [...document.querySelectorAll('#recipes .recipe-card')].find((c) => /Riptide Drill/.test(c.textContent)).scrollIntoView({ block: 'center' })); await shot('recipes'); }
  for (const [name, plans, card] of [['Cinder Regatta', [/Salvage plan/, /Flotilla plan/], 'K01'], ['Riptide Drill', [/Grit plan/, /Sortie plan/], 'T01']]) {
    await get((name) => [...document.querySelectorAll('#recipes .recipe-card')].find((c) => c.textContent.includes(name)).querySelector('[data-a="edit"]').click(), name);
    await wait(300);
    check(await get(() => document.body.dataset.screen === 'editor'), tag + name + ': Copy and edit opens the editor');
    const total = () => get(() => +document.querySelector('#ed-handle b').textContent.match(/(\d+)\/24/)[1]);
    check(await total() === 24, tag + name + ': a full copy');
    const wide = +W >= 900;
    if (!wide && !(await get(() => document.getElementById('ed-deck').classList.contains('open')))) await tap('#ed-handle');
    await get(() => { document.getElementById('ed-advice').open = true; }); await wait(250);
    const advice = await get(() => document.getElementById('ed-advice-body').textContent);
    check(plans.every((p) => p.test(advice)), tag + name + ': deck advice names both plans: ' + advice.slice(0, 160));
    if (!reduced && name === 'Riptide Drill') await shot('advice');
    // take one card out and put it back: the card that completes the list seals the count
    await get((id) => document.querySelector(`#ed-rows li[data-id="${id}"] [data-sub]`).click(), card); await wait(200);
    check(await total() === 23 && !(await get(() => !!document.querySelector('#ed-handle .hd-count.sealed'))), tag + name + ': 23 cards and no seal');
    await get(() => { window.__fx = []; window.__obs2?.disconnect(); window.__obs2 = new MutationObserver((l) => { for (const m of l) m.addedNodes.forEach((n) => { if (n.nodeType === 1) window.__fx.push(n.className); }); }); for (const id of ['fx', 'fx-top']) { const el = document.getElementById(id); if (el) window.__obs2.observe(el, { childList: true }); } });
    await get((id) => document.querySelector(`.tile[data-id="${id}"] [data-add]`).click(), card); await wait(60);
    const sealed = await get(() => !!document.querySelector('#ed-handle .hd-count.sealed')), fxs = await get(() => window.__fx.slice());
    check(await total() === 24 && sealed, tag + name + ': the 24th card seals the count');
    if (reduced) check(!fxs.some((x) => /^pt/.test(x)), tag + name + ': no particles: ' + fxs.length);
    else check(fxs.filter((x) => /^pt /.test(x)).length >= 14 && fxs.some((x) => /^pt-ripple/.test(x)), tag + name + ': a fountain and a ripple: ' + fxs.length);
    if (!reduced && name === 'Riptide Drill') { await wait(120); await shot('sealed'); }
    await wait(1100);
    check(!(await get(() => !!document.querySelector('#ed-handle .hd-count.sealed'))), tag + name + ': the seal clears');
    // leave without saving: the draft is dropped with the page
    await page.goto(base, { waitUntil: 'load' }); await tap('#btn-decks');
  }
  await page.close();
}

await browser.close();
console.log(JSON.stringify({ viewport: `${W}x${H}`, notes, problems }, null, 2));
process.exit(problems.length ? 1 : 0);
