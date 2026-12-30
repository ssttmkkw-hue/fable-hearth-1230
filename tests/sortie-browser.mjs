// Round 16 checks in a real browser: the Sortie pennant on a minion in play, the inspection note, the
// blue tag while it is aimed, the chevrons, label and ledger line when it comes back, the blade strokes
// and wake of every attack, reduced motion, the two new recipes, the keyword in the collection and the
// Out and Back challenge.
//   NODE_PATH=/path/to/node_modules node tests/sortie-browser.mjs [baseUrl] [width] [height] [shotDir]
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

const toks = () => get(() => [...document.querySelectorAll('#row-0 .token')].map((el) => { const b = el.querySelector('.t-sortie'), r = b && b.getBoundingClientRect(); return { id: el.dataset.id, badge: !!b, w: r ? r.width : 0, label: el.getAttribute('aria-label') }; }));
const foeToks = () => get(() => [...document.querySelectorAll('#row-1 .token')].map((el) => ({ id: el.dataset.id, ok: el.classList.contains('sortie-ok'), tag: getComputedStyle(el, '::after').content })));

async function table(reduced) {
  const tag = reduced ? 'reduced: ' : '';
  await newMatch();
  // the Raider (3/4) can come back from the Mouse (1 attack) and the Beetle (2), not from the Whale (5)
  await fixture({ me: { hand: [], board: ['K19', 'N31', 'N05'], hero: { hp: 30, armor: 0 } }, opp: { board: ['N05', 'T01', 'N24'], hand: [], hero: { hp: 30, armor: 0 } } });
  let st = await ids(), tk = await toks();
  check(tk.filter((t) => t.badge).length === 2 && tk.filter((t) => t.badge).every((t) => t.w >= 8 && /, Sortie/.test(t.label)) && !tk[2].badge, tag + 'the two Sortie minions fly the pennant, the Beetle none: ' + JSON.stringify(tk));
  if (!reduced) await shot('sortie-row');
  await get((iid) => { document.querySelector(`#battle [data-id="${iid}"]`).focus(); }, st.mine[0][0]);
  await page.keyboard.press('i'); await wait(150);
  check(await get(() => { const n = document.querySelector('#sheet .sortie-note'); return !!n && /attacks and is still standing/.test(n.textContent) && /attacks and survives/i.test(document.querySelector('#sheet').textContent); }), tag + 'inspecting a Sortie minion explains the keyword');
  if (!reduced) await shot('sortie-sheet');
  await page.keyboard.press('Escape'); await wait(100);
  // aim the Raider: the Beetle (2 attack) and the Collector (1) are tagged, the Roc (7) is not
  const pt = await get((iid) => { const r = document.querySelector(`#battle [data-id="${iid}"]`).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, st.mine[0][0]);
  if (TOUCH) await page.touchscreen.tap(pt.x, pt.y); else await page.mouse.click(pt.x, pt.y);
  await wait(250);
  const ft = await foeToks();
  check(ft.length === 3 && ft[0].ok && ft[1].ok && !ft[2].ok && /Sortie/.test(ft[0].tag), tag + 'the blue tag marks the two minions it would come back from: ' + JSON.stringify(ft));
  check(/blue tag: Sortie pays/.test(await get(() => document.getElementById('status').textContent)), tag + 'the status line says so: ' + await get(() => document.getElementById('status').textContent));
  check(await get((iid) => document.querySelector(`#battle [data-id="${iid}"]`).classList.contains('sortie-armed'), st.mine[0][0]), tag + 'the pennant of the aimed minion is lit');
  if (!reduced) await shot('sortie-aim');
  await page.keyboard.press('Escape'); await wait(150);
  check((await foeToks()).every((t) => !t.ok), tag + 'cancelling clears the tags');
  // the Raider attacks the enemy Beetle: it kills it, lives on 2, and its Sortie deals 1 to the Collector and the Roc
  const foe0 = await get(() => window.__wh.state.players[1].board.map((m) => m.iid));
  await watch();
  await run({ type: 'attack', source: st.mine[0][0], target: foe0[0] });
  let log = await added();
  const after = await get(() => window.__wh.state.players[1].board.map((m) => [m.id, m.hp]));
  check(JSON.stringify(after) === JSON.stringify([['T01', 2], ['N24', 6]]), tag + 'the sweep hit both survivors: ' + JSON.stringify(after));
  check(log.filter((c) => /kw-sortie\|Sortie/.test(c)).length === 1, tag + 'the keyword is named once: ' + log.filter((c) => /kw/.test(c)).join(' ; '));
  const led = await get(() => document.getElementById('ledger-list')?.textContent || document.body.textContent);
  check(/Sortie: Slagline Raider attacked and is still standing/.test(led), tag + 'the ledger has the Sortie line');
  if (reduced) check(!log.some((c) => /^sortie-chev|^ring sortiering|^slash|^pt /.test(c)), tag + 'no chevrons, strokes or particles: ' + log.filter((c) => /^sortie-chev|^slash|^pt /.test(c)).length);
  else {
    check(log.filter((c) => /^sortie-chev/.test(c)).length === 3 && log.filter((c) => /^ring sortiering/.test(c)).length === 1, 'three chevrons and a ring: ' + log.filter((c) => /^sortie-chev/.test(c)).length);
    check(log.filter((c) => /^slash crew-/.test(c)).length === 2, 'a blade stroke on each of the two fighters: ' + log.filter((c) => /^slash/.test(c)).join(' ; '));
    check(log.filter((c) => /^pt .* trail/.test(c)).length >= 3, 'the charge leaves a wake: ' + log.filter((c) => /trail/.test(c)).length);
  }
  // the Marten attacks the keeper: no blow back, a card
  const hand0 = (await ids()).hand.length;
  await watch();
  await run({ type: 'attack', source: st.mine[1][0], target: 'h1' });
  log = await added();
  check((await ids()).hand.length === hand0 + 1 && (await ids()).foe === 28, tag + 'the Marten drew a card for attacking the keeper');
  if (!reduced) check(log.filter((c) => /^slash crew-/.test(c)).length === 1 && log.filter((c) => /^sortie-chev/.test(c)).length === 3, 'one stroke on the keeper and three chevrons: ' + log.filter((c) => /^slash|^sortie/.test(c)).length);
  // the plain Beetle attacks: strokes but no Sortie
  await watch();
  await run({ type: 'attack', source: st.mine[2][0], target: 'h1' });
  log = await added();
  check(!log.some((c) => /sortie/.test(c)), tag + 'a minion without the keyword pays nothing');
  await wait(1100);
  check(await get(() => document.getElementById('fx').children.length === 0), tag + 'the effects layer is empty afterwards: ' + await get(() => [...document.getElementById('fx').children].map((n) => n.className).join(',')));
  // Shoal Lancer through the page: comes back with its Shell
  await fixture({ me: { hand: [], board: ['T19'], hero: { hp: 30, armor: 0 } }, opp: { board: ['N01'], hand: [], hero: { hp: 30, armor: 0 } } });
  st = await ids();
  const mouse = await get(() => window.__wh.state.players[1].board[0].iid);
  await run({ type: 'attack', source: st.mine[0][0], target: mouse });
  check(await get(() => { const m = window.__wh.state.players[0].board[0]; return m.shell === true && m.hp === 2; }) && await get(() => document.querySelector('#row-0 .token').classList.contains('shell')), tag + 'the Lancer is back on 2 health wearing a Shell');
  if (!reduced) await shot('sortie-lancer');
  await page.keyboard.press('Escape');
}
await table(false);
await page.close();
page = await open({ reduced: true });
await table(true);
await page.close();

// ---------- recipes, collection, advice ----------
page = await open();
await page.goto(base, { waitUntil: 'load' });
await get(() => { try { localStorage.clear(); } catch {} });
await page.reload({ waitUntil: 'load' });
const tap = async (sel) => { await page.waitForSelector(sel, { visible: true }); await get((s) => { const el = document.querySelector(s); el.scrollIntoView({ block: 'center' }); el.click(); }, sel); await wait(120); };
check(/0\/16/.test(await get(() => document.getElementById('btn-puzzles').textContent)), 'home counts sixteen challenges');
await tap('#btn-decks');
const rec = await get(() => [...document.querySelectorAll('#recipes .recipe-card')].map((c) => ({ text: c.textContent, w: c.getBoundingClientRect().width })));
check(rec.length === 22 && rec.some((r) => /Boarding Party/.test(r.text)) && rec.some((r) => /Shoal Lancers/.test(r.text)), 'twenty-two recipes with both Sortie lists: ' + rec.length);
check(rec.every((r) => r.w <= +W) && await get(() => document.documentElement.scrollWidth <= innerWidth + 1), 'recipe cards fit the screen');
await get(() => [...document.querySelectorAll('#recipes .recipe-card')].find((c) => /Shoal Lancers/.test(c.textContent)).scrollIntoView({ block: 'center' }));
await shot('recipes');
await get(() => [...document.querySelectorAll('#recipes .recipe-card')].find((c) => c.textContent.includes('Shoal Lancers')).querySelector('[data-a="edit"]').click());
await wait(300);
check(await get(() => document.body.dataset.screen === 'editor'), 'Copy and edit opens the editor');
check(await get(() => document.querySelectorAll('.tile').length) === 50, 'Oru sees 31 commons + 19 Tide cards: ' + await get(() => document.querySelectorAll('.tile').length));
const arts = await get(() => ['N31', 'T19'].map((id) => { const t = document.querySelector(`.tile[data-id="${id}"]`); const svg = t && t.querySelector('svg'); return { id, ok: !!svg, len: svg ? svg.innerHTML.length : 0, rules: t ? t.querySelector('.c-rules').innerHTML : '' }; }));
check(arts.every((a) => a.ok && a.len > 1500 && /<b>Sortie<\/b>/.test(a.rules)) && arts[0].len !== arts[1].len, 'the new cards have their own art and a bold keyword: ' + JSON.stringify(arts.map((a) => a.len)));
const wide = +W >= 900;
if (!wide && !(await get(() => document.getElementById('ed-deck').classList.contains('open')))) await tap('#ed-handle');
await get(() => { document.getElementById('ed-advice').open = true; }); await wait(250);
check(/Sortie plan/.test(await get(() => document.getElementById('ed-advice-body').textContent)), 'deck advice names the Sortie plan');
const cb = await get(() => [...document.querySelectorAll('#ed-advice-body .adv-combos li')].map((li) => ({ key: li.dataset.combo, have: li.classList.contains('have'), w: li.getBoundingClientRect().width })));
check(cb.length >= 1 && cb.some((c) => /N31|T19/.test(c.key)), 'Combos lists at least one on a Sortie minion: ' + JSON.stringify(cb.map((c) => c.key)));
check(await get(() => { const b = document.getElementById('ed-advice-body'); return b.scrollWidth <= b.clientWidth + 1; }) && cb.every((c) => c.w <= +W), 'the advice fits the panel');
await get(() => document.querySelector('#ed-advice-body .adv-h').scrollIntoView({ block: 'start' }));
await shot('advice');
if (!wide) await tap('#ed-handle');
check(await get(() => !![...document.querySelectorAll('#editor button, #editor label')].find((x) => x.textContent.trim() === 'Sortie')), 'the keyword filter lists Sortie');
await get(() => { const i = document.getElementById('ed-search'); i.value = 'sortie'; i.dispatchEvent(new Event('input', { bubbles: true })); });
await wait(250);
const found = await get(() => [...document.querySelectorAll('.tile')].filter((t) => t.offsetParent).map((t) => t.dataset.id).sort());
check(JSON.stringify(found) === JSON.stringify(['N31', 'T19']), 'searching "sortie" finds the crew\'s Sortie cards: ' + JSON.stringify(found));
await shot('collection-sortie');
await tap('.tile[data-id="T19"] .tile-card');
check(await get(() => { const c = document.querySelector('#sheet .card'); const r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && c.querySelector('.c-rules span').scrollHeight <= c.querySelector('.c-rules').clientHeight + 2 && /attacks and survives/.test(document.querySelector('#sheet').textContent); }), 'the full card fits, its rules text is not clipped and the keyword is explained');
await shot('card-T19');
await page.keyboard.press('Escape');

// ---------- Out and Back, failed and solved through the page ----------
const PZ = await get(async () => (await import('./js/puzzles.js')).PUZZLES.filter((p) => p.id === 'out-and-back').map((p) => ({ id: p.id, solution: p.solution, trap: p.trap })));
check(PZ.length === 1, 'the new challenge is in the list');
await page.goto(`${base}?speed=1`, { waitUntil: 'load' });
const settle = () => page.waitForFunction(() => !window.__wh.busy || (window.__wh.puzzle && window.__wh.puzzle.verdict), { timeout: 30000, polling: 40 });
for (const p of PZ) {
  for (const [line, want] of [[p.trap, 'failed'], [p.solution, 'solved']]) {
    await get((id) => window.__wh.startPuzzle(id), p.id);
    await page.waitForFunction((id) => window.__wh.puzzle && window.__wh.puzzle.id === id && !window.__wh.puzzle.verdict && !window.__wh.busy, { timeout: 20000 }, p.id);
    if (want === 'failed') await shot('challenge-out-and-back');
    for (const step of line) {
      await get(async (step) => { const P = await import('./js/puzzles.js'); window.__wh.run(P.stepAction(window.__wh.state, step)); }, step);
      await settle(); await wait(80);
      if (await get(() => window.__wh.puzzle.verdict)) break;
    }
    if (!(await get(() => window.__wh.puzzle.verdict))) { await get(() => document.getElementById('btn-end').click()); await page.waitForFunction(() => window.__wh.puzzle && window.__wh.puzzle.verdict, { timeout: 40000 }); }
    const v = await get(() => window.__wh.puzzle.verdict);
    check(v === want, `${p.id}: ${want === 'solved' ? 'the Raider on the Pup wins' : 'the Raider on the Mouse fails'} (got ${v})`);
    await wait(300);
    await page.keyboard.press('Escape'); await wait(150);
  }
}
check((await get(() => JSON.parse(localStorage.getItem('windharbor.settings.v1') || '{}').puzzles || {}))['out-and-back'] === true, 'the solved challenge is stored');
notes.recipes = rec.length;

await browser.close();
console.log(JSON.stringify({ viewport: `${W}x${H}`, notes, problems }, null, 2));
process.exit(problems.length ? 1 : 0);
