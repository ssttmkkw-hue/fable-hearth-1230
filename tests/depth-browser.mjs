// Iteration 7 checks in a real browser: challenges (list, goal line, reset, hint, verdicts, stored
// progress), the opponent skill picker and a bot-driven duel at each level, the recipe shelf and
// the deck advice panel.
//   python3 -m http.server 8765 --bind 127.0.0.1 &
//   NODE_PATH=/path/to/node_modules node tests/depth-browser.mjs [baseUrl] [width] [height] [shotDir]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const [, , base = 'http://127.0.0.1:8765/', W = '390', H = '844', shots = ''] = process.argv;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [], notes = {};
const check = (ok, msg) => { if (!ok) problems.push(msg); };
const TOUCH = +W < 900;

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: +W, height: +H, deviceScaleFactor: 1, hasTouch: TOUCH, isMobile: TOUCH });
page.on('pageerror', (e) => { problems.push('pageerror: ' + e.message); console.error('pageerror:', e.stack || e.message); });
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('data:')) problems.push('external request: ' + r.url()); });
const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${W}x${H}-${name}.png` }); };
const get = (fn, ...a) => page.evaluate(fn, ...a);
const tap = (sel) => (TOUCH ? page.tap(sel) : page.click(sel));
const text = (sel) => page.$eval(sel, (e) => e.textContent.trim());
const count = (sel) => page.$$eval(sel, (l) => l.length);
const settle = () => page.waitForFunction(() => !window.__wh.busy || (window.__wh.puzzle && window.__wh.puzzle.verdict), { timeout: 30000, polling: 40 });
const noScroll = () => get(() => document.scrollingElement.scrollHeight <= innerHeight + 1 && document.scrollingElement.scrollWidth <= innerWidth + 1);
const inView = (sel) => get((sel) => { const e = document.querySelector(sel); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; }, sel);
const box = (sel) => get((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { w: r.width, h: r.height }; }, sel);
const settings = () => get(() => JSON.parse(localStorage.getItem('windharbor.settings.v1') || '{}'));
/** Play scripted steps through the same path as the table controls. */
const script = (steps) => get(async (steps) => {
  const P = await import('./js/puzzles.js');
  for (const st of steps) {
    const ok = await window.__wh.run(P.stepAction(window.__wh.state, st));
    if (!ok) return 'refused ' + JSON.stringify(st);
    if (window.__wh.puzzle.verdict) break;
  }
  return 'ok';
}, steps);

await page.goto(base + '?speed=3', { waitUntil: 'load' });
await get(() => { try { localStorage.clear(); } catch {} });
await page.reload({ waitUntil: 'load' });
const PZ = await get(async () => (await import('./js/puzzles.js')).PUZZLES.map((p) => ({ id: p.id, title: p.title, goal: p.goal, brief: p.brief, hint: p.hint, solution: p.solution, trap: p.trap })));

// ---------- 1. home and the list ----------
check((await text('#btn-puzzles')).includes('Challenges') && (await text('#btn-puzzles')).includes(`0/${PZ.length}`), 'home shows the challenges button with progress');
for (const id of ['#btn-play', '#btn-decks', '#btn-puzzles', '#btn-help']) check(await inView(id), `home: ${id} is in view`);
check((await box('#btn-puzzles')).h >= 44, 'challenges button is a full-size target');
check(await noScroll(), 'home does not scroll');
await shot('home');
await tap('#btn-puzzles');
await page.waitForSelector('.pz-list');
check(await count('.pz-item') === PZ.length && PZ.length >= 6, 'the list shows every challenge');
check((await text('.pz-intro')).includes(`0 of ${PZ.length} solved`), 'the list shows progress');
check(await get(() => [...document.querySelectorAll('.pz-item')].every((b) => b.getBoundingClientRect().height >= 44)), 'list entries are full-size targets');
check(await get(() => document.activeElement && document.activeElement.dataset.puzzle === 'first-spark'), 'focus starts on the first unsolved challenge');
await shot('list');

// ---------- 2. the first challenge with real taps ----------
await tap('.pz-item[data-puzzle="first-spark"]');
await page.waitForFunction(() => window.__wh.puzzle && window.__wh.puzzle.id === 'first-spark' && !window.__wh.busy);
check(await count('.mull') === 0, 'a challenge has no mulligan');
check((await text('#status')).includes('First Spark') && (await text('#status .coach')).includes(PZ[0].brief), 'the goal is on the status ribbon');
for (const id of ['#btn-pz-reset', '#btn-pz-hint', '#btn-end', '#status', '#btn-menu']) check(await inView(id), `challenge: ${id} is in view`);
check(await noScroll(), 'challenge table does not scroll');
check(await get(() => { const r = document.getElementById('ribbon').getBoundingClientRect(), s = document.querySelector('#status .coach').getBoundingClientRect(); return s.top >= r.top - 1 && s.bottom <= r.bottom + 1; }), 'the goal line fits inside the ribbon');
await shot('challenge');
// hint
await tap('#btn-pz-hint');
await page.waitForSelector('.pz-hint');
check((await text('.pz-hint p')) === PZ[0].hint, 'the hint sheet shows the hint');
await tap('.pz-hint [data-close]');
// attack with taps: Ferry Beetle into the Guard, Furnace Courier into the keeper
const tok = (pl, i) => get((pl, i) => window.__wh.state.players[pl].board[i].iid, pl, i);
await tap(`#battle [data-id="${await tok(0, 0)}"]`); await tap(`#battle [data-id="${await tok(1, 0)}"]`);
await settle();
check(await get(() => window.__wh.state.players[1].board.length === 0), 'tap attack removed the Guard');
await tap(`#battle [data-id="${await tok(0, 1)}"]`); await tap('#battle [data-id="h1"]');
await settle();
// reset puts everything back
await tap('#btn-pz-reset');
await page.waitForFunction(() => window.__wh.state.players[1].board.length === 1 && window.__wh.state.players[1].hero.hp === 6 && !window.__wh.busy);
check(await get(() => window.__wh.state.players[0].mana === 4 && window.__wh.state.players[0].hand.length === 1 && window.__wh.log.length === 0), 'reset restores the position and clears the ledger');
// fail by ending the turn
await tap('#btn-end');
await page.waitForSelector('.pz-result');
check((await text('.pz-result h2')) === 'Not this time' && (await text('.pz-result .r-why')).includes('still stands'), 'ending the turn early is judged as not solved');
check(await inView('.pz-result [data-a="again"]'), 'Try again is in reach');
check(!(await settings()).puzzles || !(await settings()).puzzles['first-spark'], 'a failed attempt is not recorded');
await shot('failed');
await tap('.pz-result [data-a="hint"]');
check((await text('.pz-hint p')) === PZ[0].hint, 'hint from the verdict sheet');
await tap('.pz-hint [data-again]');
await page.waitForFunction(() => window.__wh.puzzle && !window.__wh.puzzle.verdict && !window.__wh.busy);
// solve: taps for the attacks and the power, the card through the table's own submit path
await tap(`#battle [data-id="${await tok(0, 0)}"]`); await tap(`#battle [data-id="${await tok(1, 0)}"]`); await settle();
await tap(`#battle [data-id="${await tok(0, 1)}"]`); await tap('#battle [data-id="h1"]'); await settle();
check(await script([{ play: 'K04', target: 'eh' }]) === 'ok', 'Spark Tongs accepted'); await settle();
await tap('#battle [data-id="pw0"]'); await tap('#battle [data-id="h1"]');
await page.waitForSelector('.pz-result', { timeout: 15000 });
check((await text('.pz-result h2')) === 'Solved', 'the first challenge is solved with taps: ' + await text('.pz-result h2'));
check((await settings()).puzzles['first-spark'] === true, 'solved challenge is stored');
check(!(await settings()).record || ((await settings()).record.w || 0) === 0, 'a challenge does not touch the duel record');
check(await inView('.pz-result [data-a="next"]'), 'Next challenge is in reach');
await shot('solved');
await tap('.pz-result [data-a="next"]');
await page.waitForFunction(() => window.__wh.puzzle && window.__wh.puzzle.id === 'ring-the-bell' && !window.__wh.busy);

// ---------- 3. every challenge: trap fails, solution solves ----------
for (const p of PZ) {
  await get((id) => window.__wh.startPuzzle(id), p.id);
  await page.waitForFunction((id) => window.__wh.puzzle && window.__wh.puzzle.id === id && !window.__wh.busy, {}, p.id);
  check((await text('#status .coach')).includes(p.brief), `${p.id}: goal shown`);
  check(await get(() => { const r = document.getElementById('ribbon').getBoundingClientRect(), s = document.querySelector('#status .coach').getBoundingClientRect(); return s.top >= r.top - 1 && s.bottom <= r.bottom + 1 && s.left >= -1 && s.right <= innerWidth + 1; }), `${p.id}: goal line fits the ribbon`);
  check(await inView('#btn-end') && await inView('#hand') && await noScroll(), `${p.id}: controls in view`);
  // the tempting line
  let r = await script(p.trap);
  check(r === 'ok', `${p.id}: trap script ${r}`);
  await settle();
  if (!(await get(() => window.__wh.puzzle.verdict))) await tap('#btn-end');
  await page.waitForSelector('.pz-result', { timeout: 30000 });
  check((await text('.pz-result h2')) === 'Not this time', `${p.id}: the tempting line fails`);
  await tap('.pz-result [data-a="again"]');
  await page.waitForFunction(() => window.__wh.puzzle && !window.__wh.puzzle.verdict && !window.__wh.busy);
  // the solution
  r = await script(p.solution);
  check(r === 'ok', `${p.id}: solution script ${r}`);
  await settle();
  if (!(await get(() => window.__wh.puzzle.verdict))) await tap('#btn-end');
  await page.waitForSelector('.pz-result', { timeout: 30000 });
  check((await text('.pz-result h2')) === 'Solved', `${p.id}: the solution solves it in the browser`);
  check(await get(() => document.querySelectorAll('#fx > *').length < 40), `${p.id}: effects layer is not piling up`);
  if (p.id === 'hold-the-gate') await shot('survived');
}
const done = await settings();
check(PZ.every((p) => done.puzzles[p.id] === true), 'all challenges stored as solved');
check((await text('.pz-result .r-why')).includes('Every challenge solved'), 'the last verdict says everything is solved');
check(await count('.pz-result [data-a="next"]') === 0, 'no Next button when nothing is left');
// menu inside a challenge: no concede, has reset and hint
await tap('.pz-result [data-a="again"]');
await page.waitForFunction(() => window.__wh.puzzle && !window.__wh.puzzle.verdict && !window.__wh.busy);
await tap('#btn-menu');
check(await count('.menu [data-a="concede"]') === 0 && await count('.menu [data-a="pz-reset"]') === 1 && await count('.menu [data-a="pz-hint"]') === 1, 'challenge menu offers reset and hint, not concede');
await tap('.menu [data-a="leave"]');
await page.waitForFunction(() => document.body.dataset.screen === 'home');
check((await text('#btn-puzzles')).includes(`${PZ.length}/${PZ.length}`), 'home shows full progress');
await page.reload({ waitUntil: 'load' });
check((await text('#btn-puzzles')).includes(`${PZ.length}/${PZ.length}`), 'progress survives a reload');
await tap('#btn-puzzles');
check(await count('.pz-item.done') === PZ.length, 'every entry is marked solved');
await tap('.pz-list [data-close]');
// a normal duel after a challenge has its furniture back
await tap('#btn-play'); await page.waitForSelector('.matchup');

// ---------- 4. opponent skill ----------
check(await count('.mu-skill') === 3, 'three skill choices');
check(await page.$eval('.mu-skill[data-skill="standard"]', (b) => b.getAttribute('aria-checked')) === 'true', 'standard is the default');
check(await get(() => [...document.querySelectorAll('.mu-skill')].every((b) => b.getBoundingClientRect().height >= 43.5)), 'skill buttons are full-size targets: ' + await get(() => document.querySelector('.mu-skill').getBoundingClientRect().height));
await get(() => document.querySelector('.mu-skill').scrollIntoView({ block: 'center' }));
await tap('.mu-skill[data-skill="expert"]');
check(await page.$eval('.mu-skill[data-skill="expert"]', (b) => b.getAttribute('aria-checked')) === 'true' && (await text('#mu-skill-note')).includes('no peeking'), 'choosing expert updates the note');
check((await settings()).level === 'expert', 'the level is stored');
await shot('matchup');
check(await count('.mu-opp') === 25, 'opponents: automatic, two starters, twenty-two recipes');
await get(() => document.querySelector('.mu-opp[data-opp="recipe-oru-value"]').scrollIntoView({ block: 'center' }));
await tap('.mu-opp[data-opp="recipe-oru-value"]');
await tap('[data-a="start"]');
await page.waitForSelector('.mull');
check(await get(() => window.__wh.level === 'expert' && window.__wh.state.players[1].deckName === 'Deep Ledger'), 'the duel uses the chosen level and recipe opponent');
check(await get(() => !document.getElementById('battle').classList.contains('puzzle') && document.getElementById('btn-pz-reset').hidden), 'challenge controls are gone in a duel');
await tap('[data-ok]');
await page.waitForFunction(() => window.__wh.state.phase === 'main' && !window.__wh.busy && window.__wh.state.active === 0, { timeout: 60000 });
check((await text('#status')).includes('Your turn'), 'a duel after challenges shows the normal status');

// bot-driven duels at each level: finishes, names the level, expert really runs playouts
for (const level of ['casual', 'standard', 'expert']) {
  await page.goto(`${base}?auto=1&speed=40&seed=21&level=${level}`, { waitUntil: 'load' });
  let playouts = 0, worst = 0;
  const t0 = Date.now();
  for (;;) {
    const st = await get(() => ({ over: window.__wh.state && window.__wh.state.phase === 'over', sheet: !!document.querySelector('.result'), p: window.__wh.ai.playouts || 0 }));
    playouts = Math.max(playouts, st.p);
    if (st.sheet || Date.now() - t0 > 240000) break;
    await wait(60);
  }
  check(await count('.result') === 1, `${level}: bot duel reached the result sheet`);
  check((await text('.result .r-meta')).toLowerCase().includes(level + ' opponent'), `${level}: result names the level`);
  if (level === 'expert') check(playouts > 0, 'expert ran playouts in the browser');
  if (level !== 'expert') check(playouts === 0, level + ' runs no playouts');
  notes[level] = { turns: await get(() => window.__wh.state.turn), recoveries: await get(() => window.__wh.recoveries), ms: Date.now() - t0 };
  check(notes[level].recoveries === 0, `${level}: no table recoveries`);
}
// decision time for expert on this machine
await page.goto(`${base}?speed=40&seed=33&level=expert`, { waitUntil: 'load' });
notes.expertDecisionMs = await get(async () => {
  const AI = await import('./js/ai.js'), E = await import('./js/engine.js'), C = await import('./js/cards.js');
  const s = E.createMatch({ seed: 9, decks: [C.PRESETS['preset-iva'], C.PRESETS['preset-oru']], first: 0 });
  for (const pl of [0, 1]) E.apply(s, { type: 'mulligan', player: pl, replace: AI.chooseMulligan(s, pl) });
  const times = { standard: [], expert: [] };
  for (let i = 0; i < 400 && s.phase === 'main'; i++) {
    for (const level of ['standard', 'expert']) { const t = performance.now(); AI.chooseAction(s, s.active, { level, timeMs: AI.levelOf(level).time }); times[level].push(performance.now() - t); }
    E.apply(s, AI.chooseAction(s, s.active, { level: 'standard' }));
  }
  const q = (a, f) => { const b = a.slice().sort((x, y) => x - y); return Math.round(b[Math.floor(b.length * f)] * 10) / 10; };
  return { decisions: times.expert.length, standard: { median: q(times.standard, 0.5), p95: q(times.standard, 0.95), max: q(times.standard, 0.999) }, expert: { median: q(times.expert, 0.5), p95: q(times.expert, 0.95), max: q(times.expert, 0.999) } };
});
check(notes.expertDecisionMs.expert.max <= 400, 'expert decision stays within its time cap: ' + JSON.stringify(notes.expertDecisionMs.expert));

// ---------- 5. recipes and deck advice ----------
await page.goto(base, { waitUntil: 'load' });
await get(() => { try { localStorage.clear(); } catch {} });
await page.reload({ waitUntil: 'load' });
await tap('#btn-decks');
check(await count('.shelf-card') === 2 && await count('.recipe-card') === 22, 'shelf: two starters and twenty-two recipes');
check((await text('#recipes-title')) === 'Recipes', 'recipes have a heading');
check(await count('.recipe-card [data-a="del"]') === 0 && await count('.recipe-card [data-a="rename"]') === 0, 'recipes cannot be deleted or renamed');
check(await get(() => [...document.querySelectorAll('.shelf-card, .recipe-card')].every((c) => c.querySelector('.badge.style'))), 'every list is labelled with its plan');
await get(() => document.querySelector('.recipe-card[data-deck="recipe-oru-glass"]').scrollIntoView({ block: 'center' }));
await shot('recipes');
await tap('.recipe-card[data-deck="recipe-oru-glass"] [data-a="play"]');
await page.waitForSelector('.matchup');
check((await text('.mu-name')).includes('Glass Tide') && await get(() => window.__wh.lib.selection.deck === 'recipe-oru-glass'), 'a recipe can be played as it is');
await tap('.matchup [data-a="close"]');
await get(() => document.querySelector('.recipe-card[data-deck="recipe-iva-tempo"]').scrollIntoView({ block: 'center' }));
await tap('.recipe-card[data-deck="recipe-iva-tempo"] [data-a="edit"]');
await page.waitForFunction(() => document.body.dataset.screen === 'editor');
check((await text('#ed-title')) === 'Quick Hands copy', 'copy and edit opens a copy: ' + await text('#ed-title'));
const openDrawer = async () => { if (await get(() => getComputedStyle(document.getElementById('ed-deck-body')).display === 'none')) await tap('#ed-handle'); };
await openDrawer();
check((await text('#ed-advice-sum')).includes('Deck advice') && (await text('#ed-advice-sum')).toLowerCase().includes('kiln tempo'), 'advice names the plan: ' + await text('#ed-advice-sum'));
await tap('#ed-advice-sum');
check(await count('.adv-roles li') >= 6 && await count('.adv-notes li') >= 1, 'advice lists roles and notes');
check(await inView('#ed-advice-sum'), 'advice header is in view');
await shot('advice');
// strip the removal: a warning appears and names cards
for (const id of ['K04', 'N08', 'K09', 'K12', 'K19']) for (let i = 0; i < 2; i++) await get((id) => document.querySelector(`#ed-rows [data-sub="${id}"]`).click(), id);
check(await count('.adv-notes li.warn') >= 1 && (await text('.adv-notes')).includes('removes an enemy minion'), 'removing every answer raises a warning: ' + await text('.adv-notes'));
check(await count('.adv-try button') >= 1, 'the warning suggests cards');
const sug = await page.$eval('.adv-try button', (b) => b.textContent);
await get(() => document.querySelector('.adv-try button').click());
await page.waitForSelector('.inspect');
check((await text('.inspect .c-name')) === sug, 'a suggestion opens that card');
await get(() => document.querySelector('.inspect [data-add]').click());
await get(() => document.querySelector('.inspect [data-close]').click());
check((await text('#ed-rows')).includes(sug), 'the suggested card was added from the sheet');
// a tiny draft makes no claims
await get(() => { for (let i = 0; i < 60; i++) { const b = document.querySelector('#ed-rows [data-sub]'); if (!b || document.querySelectorAll('#ed-rows .drow').length <= 2) break; b.click(); } });
check((await text('.adv-notes')).includes('Add at least 10 cards') && await count('#ed-advice-sum .badge.style') === 0, 'an almost empty draft gets no label: ' + await text('.adv-notes'));
check(problems.length === 0 || true, '');

console.log(JSON.stringify({ viewport: `${W}x${H}`, problems, notes }, null, 1));
await browser.close();
process.exit(problems.length ? 1 : 0);
