// Round 12 checks in a real browser: the Resound badge on a minion in play, the mark on spells in hand
// while it is there, the inspection note, the echo and ledger line when a spell is answered, the spell
// sigil, the band of light on a row-wide buff, press flecks on menu buttons, reduced motion, the two
// new recipes, the keyword in the collection and the Ring Twice challenge.
//   NODE_PATH=/path/to/node_modules node tests/resound-browser.mjs [baseUrl] [width] [height] [shotDir]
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
const handState = () => get(() => [...document.querySelectorAll('#hand .card')].map((el) => {
  const b = el.querySelector('.c-res'), r = b && b.getBoundingClientRect();
  return { name: el.querySelector('.c-name').textContent, mark: !!b, live: el.classList.contains('res-live'), shown: !!b && getComputedStyle(b).display !== 'none', w: r ? r.width : 0, label: el.getAttribute('aria-label') };
}));
const run = async (a) => { await get((a) => window.__wh.run(a), a); await idle(); await wait(120); };
const ids = () => get(() => { const s = window.__wh.state; return { hand: s.players[0].hand.map((c) => [c.iid, c.id]), mine: s.players[0].board.map((m) => [m.iid, m.id, m.atk, m.hp]), foe: s.players[1].hero.hp }; });
const card = (st, id) => st.hand.find((c) => c[1] === id)[0];

async function table(reduced) {
  const tag = reduced ? 'reduced: ' : '';
  await newMatch();
  await fixture({ me: { hand: ['K16', 'K04', 'N03', 'K10', 'N05'], board: ['N05'] }, opp: { board: ['N15'], hero: { hp: 30, armor: 0 } } });
  let hs = await handState();
  check(hs.filter((x) => x.mark).length === 3 && hs.every((x) => !x.live && !x.shown), tag + 'spells carry a hidden mark while no Resound minion is in play: ' + JSON.stringify(hs.map((x) => [x.mark, x.shown])));
  let st = await ids();
  // the Chorister lands: badge on the token, marks on the three spells
  await watch();
  await run({ type: 'play', card: card(st, 'K16') });
  st = await ids();
  const tok = await get((iid) => { const el = document.querySelector(`#battle [data-id="${iid}"]`); const b = el.querySelector('.t-res'); const r = b && b.getBoundingClientRect(); return { cls: el.className, badge: !!b, w: r ? r.width : 0, label: el.getAttribute('aria-label'), others: document.querySelectorAll('#battle .token .t-res').length }; }, st.mine.find((m) => m[1] === 'K16')[0]);
  check(tok.badge && tok.w >= 10 && /resound/.test(tok.cls) && /Resound/.test(tok.label) && tok.others === 1, tag + 'the Chorister wears the Resound badge and no other token does: ' + JSON.stringify(tok));
  hs = await handState();
  check(hs.filter((x) => x.live && x.shown).length === 3 && hs.filter((x) => x.live).every((x) => x.w >= 10) && !hs.find((x) => x.name === 'Ferry Beetle').live, tag + 'the three spells in hand show the mark, the minion does not: ' + JSON.stringify(hs.map((x) => [x.name, x.live, Math.round(x.w)])));
  check(/One Resound minion will answer it/.test(hs.find((x) => x.name === 'Spark Tongs').label), tag + 'the spell label says it will be answered');
  check(!(await added()).some((c) => /^sigil/.test(c)), tag + 'a minion draws no spell sigil');
  if (!reduced) await shot('res-marks');
  await get((iid) => { document.querySelector(`#hand .card[data-iid="${iid}"]`).focus(); }, card(st, 'K04'));
  await page.keyboard.press('i'); await wait(150);
  check(await get(() => { const n = document.querySelector('#sheet .res-note'); return !!n && /one of your minions will answer/.test(n.textContent); }), tag + 'inspecting a spell says a minion will answer it');
  await page.keyboard.press('Escape'); await wait(100);
  // Spark Tongs at the keeper: 2 from the spell, 1 from the answer
  await watch();
  await run({ type: 'play', card: card(st, 'K04'), target: 'h1' });
  st = await ids();
  let log = await added();
  check(st.foe === 27, tag + 'Tongs and the answer deal 3: ' + st.foe);
  check(log.some((c) => /kw-resound\|Resound/.test(c)), tag + 'the keyword is named when the minion answers: ' + log.filter((c) => /kw/.test(c)).join(' ; '));
  if (reduced) check(!log.some((c) => /^res-echo|^sigil|^pt /.test(c)), tag + 'no echo arcs, sigil or particles: ' + log.filter((c) => /^res-echo|^sigil|^pt /.test(c)).length);
  else {
    check(log.filter((c) => /^res-echo/.test(c)).length === 1, tag + 'one set of echo arcs: ' + log.filter((c) => /^res-echo/.test(c)).length);
    check(log.filter((c) => /^sigil kiln/.test(c)).length === 1, tag + 'a Kiln sigil is drawn for the spell');
  }
  check(await get(() => /Resound: Anvil Chorister answers Spark Tongs/.test(document.getElementById('ledger-list')?.textContent || document.body.textContent)), tag + 'the ledger has the Resound line');
  // Wick Basket: a common sigil, and a second answer
  await watch();
  await run({ type: 'play', card: card(st, 'N03') });
  st = await ids(); log = await added();
  check(st.foe === 26 && st.mine.length === 4, tag + 'the Basket is answered too: ' + st.foe);
  if (!reduced) check(log.some((c) => /^sigil common/.test(c)), 'a common spell draws the brass sigil');
  // Redshift Gong: the row-wide buff sends a band across the row
  await watch();
  await run({ type: 'play', card: card(st, 'K10') });
  st = await ids(); log = await added();
  check(st.foe === 25 && st.mine.length === 4, tag + 'the Gong buffs the row and is answered: ' + JSON.stringify(st.mine));
  if (reduced) check(!log.some((c) => /^sweep/.test(c)), tag + 'no band of light');
  else { check(log.filter((c) => /^sweep ember/.test(c)).length === 1, 'an ember band crosses the buffed row: ' + log.filter((c) => /^sweep/.test(c)).join(',')); await shot('res-after'); }
  check(log.filter((c) => /^pop buff temp\|/.test(c)).length === 4, tag + 'each of the four minions shows its buff: ' + log.filter((c) => /^pop buff/.test(c)).length);
  await wait(900);
  check(await get(() => document.getElementById('fx').children.length === 0 || [...document.getElementById('fx').children].every((n) => /ll-mark/.test(n.className))), tag + 'the effects layer is empty afterwards');
  await page.keyboard.press('Escape');
}
await table(false);
await page.close();
page = await open({ reduced: true });
await table(true);
await page.close();

// ---------- menus, recipes, collection, advice ----------
page = await open();
await page.goto(base, { waitUntil: 'load' });
await get(() => { try { localStorage.clear(); } catch {} });
await page.reload({ waitUntil: 'load' });
const tap = async (sel) => { await page.waitForSelector(sel, { visible: true }); await get((s) => { const el = document.querySelector(s); el.scrollIntoView({ block: 'center' }); el.click(); }, sel); await wait(120); };
check(/0\/16/.test(await get(() => document.getElementById('btn-puzzles').textContent)), 'home counts sixteen challenges');
// a real press on a menu button throws a few flecks in the layer above the sheets
const bx = await get(() => { const r = document.getElementById('btn-decks').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
await get(() => { window.__flecks = 0; new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) if (n.id === 'fx-top') new MutationObserver((l2) => { for (const m2 of l2) window.__flecks += m2.addedNodes.length; }).observe(n, { childList: true }); else if (n.nodeType === 1 && /pt/.test(n.className)) window.__flecks++; }).observe(document.body, { childList: true, subtree: true }); });
if (TOUCH) await page.touchscreen.tap(bx.x, bx.y); else await page.mouse.click(bx.x, bx.y);
await wait(200);
check(await get(() => window.__flecks) >= 1, 'pressing a menu button throws flecks: ' + await get(() => window.__flecks));
check(await get(() => document.body.dataset.screen === 'decks' || !!document.querySelector('#recipes')), 'the press still opens the deck shelf');
if (!(await get(() => !!document.querySelector('#recipes .recipe-card')))) await tap('#btn-decks');
const rec = await get(() => [...document.querySelectorAll('#recipes .recipe-card')].map((c) => ({ text: c.textContent, w: c.getBoundingClientRect().width })));
check(rec.length === 22 && rec.some((r) => /Anvil Chorus/.test(r.text)) && rec.some((r) => /Reedsong/.test(r.text)), 'twenty-two recipes with both Resound lists: ' + rec.length);
check(rec.every((r) => r.w <= +W) && await get(() => document.documentElement.scrollWidth <= innerWidth + 1), 'recipe cards fit the screen');
await get(() => [...document.querySelectorAll('#recipes .recipe-card')].find((c) => /Reedsong/.test(c.textContent)).scrollIntoView({ block: 'center' }));
await shot('recipes');
await get(() => [...document.querySelectorAll('#recipes .recipe-card')].find((c) => c.textContent.includes('Reedsong')).querySelector('[data-a="edit"]').click());
await wait(300);
check(await get(() => document.body.dataset.screen === 'editor'), 'Copy and edit opens the editor');
check(await get(() => document.querySelectorAll('.tile').length) === 50, 'Oru sees 31 commons + 19 Tide cards: ' + await get(() => document.querySelectorAll('.tile').length));
const arts = await get(() => ['N28', 'T16'].map((id) => { const t = document.querySelector(`.tile[data-id="${id}"]`); const svg = t && t.querySelector('svg'); return { id, ok: !!svg, len: svg ? svg.innerHTML.length : 0, rules: t ? t.querySelector('.c-rules').innerHTML : '' }; }));
check(arts.every((a) => a.ok && a.len > 1500 && /<b>Resound<\/b>/.test(a.rules)) && arts[0].len !== arts[1].len, 'the new cards have their own art and a bold keyword: ' + JSON.stringify(arts.map((a) => a.len)));
const wide = +W >= 900;
if (!wide && !(await get(() => document.getElementById('ed-deck').classList.contains('open')))) await tap('#ed-handle');
await get(() => { document.getElementById('ed-advice').open = true; }); await wait(250);
check(/Resound plan/.test(await get(() => document.getElementById('ed-advice-body').textContent)), 'deck advice names the Resound plan');
const cb = await get(() => [...document.querySelectorAll('#ed-advice-body .adv-combos li')].map((li) => ({ key: li.dataset.combo, have: li.classList.contains('have'), w: li.getBoundingClientRect().width })));
check(cb.length === 3 && cb.every((c) => c.have) && cb.some((c) => /N28|T16/.test(c.key)), 'three held combos, at least one on a Resound minion: ' + JSON.stringify(cb.map((c) => c.key)));
check(await get(() => { const b = document.getElementById('ed-advice-body'); return b.scrollWidth <= b.clientWidth + 1; }) && cb.every((c) => c.w <= +W), 'the Combos section fits the panel');
await get(() => document.querySelector('#ed-advice-body .adv-h').scrollIntoView({ block: 'start' }));
await shot('advice');
if (!wide) await tap('#ed-handle');
check(await get(() => !![...document.querySelectorAll('#editor button, #editor label')].find((x) => x.textContent.trim() === 'Resound')), 'the keyword filter lists Resound');
await get(() => { const i = document.getElementById('ed-search'); i.value = 'resound'; i.dispatchEvent(new Event('input', { bubbles: true })); });
await wait(250);
const found = await get(() => [...document.querySelectorAll('.tile')].filter((t) => t.offsetParent).map((t) => t.dataset.id).sort());
check(JSON.stringify(found) === JSON.stringify(['N28', 'T16']), 'searching "resound" finds the crew\'s Resound cards: ' + JSON.stringify(found));
await shot('collection-resound');
await tap('.tile[data-id="T16"] .tile-card');
check(await get(() => { const c = document.querySelector('#sheet .card'); const r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && c.querySelector('.c-rules span').scrollHeight <= c.querySelector('.c-rules').clientHeight + 2 && /each time you play a spell/.test(document.querySelector('#sheet').textContent); }), 'the full card fits, its rules text is not clipped and the keyword is explained');
await shot('card-T16');
await page.keyboard.press('Escape');

// ---------- Ring Twice, failed and solved through the page ----------
const PZ = await get(async () => (await import('./js/puzzles.js')).PUZZLES.filter((p) => p.id === 'ring-twice').map((p) => ({ id: p.id, solution: p.solution, trap: p.trap })));
check(PZ.length === 1, 'the new challenge is in the list');
await page.goto(`${base}?speed=1`, { waitUntil: 'load' });
const settle = () => page.waitForFunction(() => !window.__wh.busy || (window.__wh.puzzle && window.__wh.puzzle.verdict), { timeout: 30000, polling: 40 });
for (const p of PZ) {
  for (const [line, want] of [[p.trap, 'failed'], [p.solution, 'solved']]) {
    await get((id) => window.__wh.startPuzzle(id), p.id);
    await page.waitForFunction((id) => window.__wh.puzzle && window.__wh.puzzle.id === id && !window.__wh.puzzle.verdict && !window.__wh.busy, { timeout: 20000 }, p.id);
    for (const step of line) {
      await get(async (step) => { const P = await import('./js/puzzles.js'); window.__wh.run(P.stepAction(window.__wh.state, step)); }, step);
      await settle(); await wait(80);
      if (await get(() => window.__wh.puzzle.verdict)) break;
    }
    if (!(await get(() => window.__wh.puzzle.verdict))) { await get(() => document.getElementById('btn-end').click()); await page.waitForFunction(() => window.__wh.puzzle && window.__wh.puzzle.verdict, { timeout: 30000 }); }
    const v = await get(() => window.__wh.puzzle.verdict);
    check(v === want, `${p.id}: ${want === 'solved' ? 'the solution solves it' : 'the tempting order fails'} (got ${v})`);
    if (want === 'failed') await shot('challenge-ring-twice');
    await wait(300);
    await page.keyboard.press('Escape'); await wait(150);
  }
}
check((await get(() => JSON.parse(localStorage.getItem('windharbor.settings.v1') || '{}').puzzles || {}))['ring-twice'] === true, 'the solved challenge is stored');
notes.recipes = rec.length;

await browser.close();
console.log(JSON.stringify({ viewport: `${W}x${H}`, notes, problems }, null, 2));
process.exit(problems.length ? 1 : 0);
