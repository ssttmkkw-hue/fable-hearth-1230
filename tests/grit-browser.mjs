// Round 14 checks in a real browser: the Grit marks on a minion in play, the inspection note, the
// spark-star, label and ledger line when a hurt minion lives, the Shell shattering, the ash of fatigue,
// reduced motion, the two new recipes, the keyword in the collection and the Struck Thrice challenge.
//   NODE_PATH=/path/to/node_modules node tests/grit-browser.mjs [baseUrl] [width] [height] [shotDir]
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

const toks = () => get(() => [...document.querySelectorAll('#row-0 .token')].map((el) => { const b = el.querySelector('.t-grit'), r = b && b.getBoundingClientRect(); return { id: el.dataset.id, badge: !!b, w: r ? r.width : 0, label: el.getAttribute('aria-label') }; }));

async function table(reduced) {
  const tag = reduced ? 'reduced: ' : '';
  await newMatch();
  await fixture({ me: { hand: ['K08'], board: ['K18', 'N30', 'N05'], hero: { hp: 30, armor: 0 } }, opp: { board: ['N01', 'N06'], hand: [], hero: { hp: 30, armor: 0 } } });
  let st = await ids(), tk = await toks();
  check(tk.filter((t) => t.badge).length === 2 && tk.filter((t) => t.badge).every((t) => t.w >= 8 && /, Grit/.test(t.label)) && !tk[2].badge, tag + 'the two Grit minions carry the scratch marks, the Beetle none: ' + JSON.stringify(tk));
  if (!reduced) await shot('grit-row');
  await get((iid) => { document.querySelector(`#battle [data-id="${iid}"]`).focus(); }, st.mine[0][0]);
  await page.keyboard.press('i'); await wait(150);
  check(await get(() => { const n = document.querySelector('#sheet .grit-note'); return !!n && /With 5 health, a blow of 4 or less/.test(n.textContent) && /takes damage and survives/i.test(document.querySelector('#sheet').textContent); }), tag + 'inspecting a Grit minion says how hard a blow it can take and explains the keyword');
  if (!reduced) await shot('grit-sheet');
  await page.keyboard.press('Escape'); await wait(100);
  // Kiln Spill: the Boar and the Urchin live and pay, the Beetle lives and does not, the Knotmouse dies, the Runner's Shell breaks
  await watch();
  await run({ type: 'play', card: card(st, 'K08') });
  const log = await added();
  const now = await ids();
  check(now.foe === 28, tag + 'the Boar dealt 2 to the enemy keeper: ' + now.foe);
  check(now.mine.find((m) => m[1] === 'N30')[2] === 3 && now.mine.find((m) => m[1] === 'N30')[3] === 2, tag + 'the Urchin is 3/2: ' + JSON.stringify(now.mine));
  check(log.filter((c) => /kw-grit\|Grit/.test(c)).length === 2, tag + 'the keyword is named twice: ' + log.filter((c) => /kw/.test(c)).join(' ; '));
  check(log.some((c) => /shellbreak\|Shell breaks/.test(c)), tag + 'the Shell break is named');
  const led = await get(() => document.getElementById('ledger-list')?.textContent || document.body.textContent);
  check(/Grit: Clinker Boar took damage and is still standing/.test(led) && /Grit: Flint Urchin took damage/.test(led), tag + 'the ledger has two Grit lines');
  if (reduced) check(!log.some((c) => /^grit-star|^shell-dome|^shell-frag|^ring shellring|^pt /.test(c)), tag + 'no star, dome, facets or particles: ' + log.filter((c) => /^grit-star|^shell-|^pt /.test(c)).length);
  else {
    check(log.filter((c) => /^grit-star/.test(c)).length === 2, 'two spark-stars: ' + log.filter((c) => /^grit-star/.test(c)).length);
    check(log.filter((c) => /^shell-dome/.test(c)).length === 1 && log.filter((c) => /^shell-frag/.test(c)).length >= 6 && log.filter((c) => /^ring shellring/.test(c)).length === 1, 'the Shell shatters: one dome, a ring and its facets: ' + log.filter((c) => /^shell-frag/.test(c)).length);
  }
  await wait(1100);
  check(await get(() => document.getElementById('fx').children.length === 0), tag + 'the effects layer is empty afterwards: ' + await get(() => [...document.getElementById('fx').children].map((n) => n.className).join(',')));
  // fatigue: my deck is empty, so the draw that opens my next turn knocks instead
  await fixture({ me: { hand: [], board: [], hero: { hp: 30, armor: 2 } }, opp: { board: [], hand: [], hero: { hp: 30, armor: 0 } } });
  await get(() => { const s = window.__wh.state; s.players[0].deck = []; s.players[0].fatigue = 2; s.players[1].hand = []; window.__wh.refresh(); });
  await watch();
  await get(() => document.getElementById('btn-end').click());
  await wait(400); await idle(); await wait(200);
  const l2 = await added();
  check(await get(() => window.__wh.state.players[0].hero.hp) === 29 && await get(() => window.__wh.state.players[0].hero.armor) === 0, tag + 'fatigue 3 took 2 armor and 1 health');
  check(l2.some((c) => /^pop fatigue\|Fatigue 3/.test(c)), tag + 'fatigue is named on the deck: ' + l2.filter((c) => /^pop/.test(c)).join(' ; '));
  if (reduced) check(!l2.some((c) => /^ash-flake|^ring ashring|^spark ashf|^pt /.test(c)), tag + 'no ash');
  else check(l2.filter((c) => /^ash-flake/.test(c)).length >= 9 && l2.filter((c) => /^ring ashring/.test(c)).length === 1 && l2.filter((c) => /^spark ashf/.test(c)).length === 6 && l2.some((c) => /^ring steel/.test(c)), 'ash from the deck, a violet ring, falling flakes and a ring on the armor: ' + l2.filter((c) => /^ash-flake/.test(c)).length);
  await wait(1300);
  check(await get(() => document.getElementById('fx').children.length === 0), tag + 'the effects layer is empty after fatigue: ' + await get(() => [...document.getElementById('fx').children].map((n) => n.className).join(',')));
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
check(rec.length === 22 && rec.some((r) => /Clinker Line/.test(r.text)) && rec.some((r) => /Saltback Wall/.test(r.text)), 'twenty-two recipes with both Grit lists: ' + rec.length);
check(rec.every((r) => r.w <= +W) && await get(() => document.documentElement.scrollWidth <= innerWidth + 1), 'recipe cards fit the screen');
await get(() => [...document.querySelectorAll('#recipes .recipe-card')].find((c) => /Saltback Wall/.test(c.textContent)).scrollIntoView({ block: 'center' }));
await shot('recipes');
await get(() => [...document.querySelectorAll('#recipes .recipe-card')].find((c) => c.textContent.includes('Saltback Wall')).querySelector('[data-a="edit"]').click());
await wait(300);
check(await get(() => document.body.dataset.screen === 'editor'), 'Copy and edit opens the editor');
check(await get(() => document.querySelectorAll('.tile').length) === 50, 'Oru sees 31 commons + 19 Tide cards: ' + await get(() => document.querySelectorAll('.tile').length));
const arts = await get(() => ['N30', 'T18'].map((id) => { const t = document.querySelector(`.tile[data-id="${id}"]`); const svg = t && t.querySelector('svg'); return { id, ok: !!svg, len: svg ? svg.innerHTML.length : 0, rules: t ? t.querySelector('.c-rules').innerHTML : '' }; }));
check(arts.every((a) => a.ok && a.len > 1500 && /<b>Grit<\/b>/.test(a.rules)) && arts[0].len !== arts[1].len, 'the new cards have their own art and a bold keyword: ' + JSON.stringify(arts.map((a) => a.len)));
const wide = +W >= 900;
if (!wide && !(await get(() => document.getElementById('ed-deck').classList.contains('open')))) await tap('#ed-handle');
await get(() => { document.getElementById('ed-advice').open = true; }); await wait(250);
check(/Grit plan/.test(await get(() => document.getElementById('ed-advice-body').textContent)), 'deck advice names the Grit plan');
const cb = await get(() => [...document.querySelectorAll('#ed-advice-body .adv-combos li')].map((li) => ({ key: li.dataset.combo, have: li.classList.contains('have'), w: li.getBoundingClientRect().width })));
check(cb.length >= 1 && cb.some((c) => /N30|T18/.test(c.key)), 'Combos lists at least one on a Grit minion: ' + JSON.stringify(cb.map((c) => c.key)));
check(await get(() => { const b = document.getElementById('ed-advice-body'); return b.scrollWidth <= b.clientWidth + 1; }) && cb.every((c) => c.w <= +W), 'the advice fits the panel');
await get(() => document.querySelector('#ed-advice-body .adv-h').scrollIntoView({ block: 'start' }));
await shot('advice');
if (!wide) await tap('#ed-handle');
check(await get(() => !![...document.querySelectorAll('#editor button, #editor label')].find((x) => x.textContent.trim() === 'Grit')), 'the keyword filter lists Grit');
await get(() => { const i = document.getElementById('ed-search'); i.value = 'grit'; i.dispatchEvent(new Event('input', { bubbles: true })); });
await wait(250);
const found = await get(() => [...document.querySelectorAll('.tile')].filter((t) => t.offsetParent).map((t) => t.dataset.id).sort());
check(JSON.stringify(found) === JSON.stringify(['N30', 'T18']), 'searching "grit" finds the crew\'s Grit cards: ' + JSON.stringify(found));
await shot('collection-grit');
await tap('.tile[data-id="T18"] .tile-card');
check(await get(() => { const c = document.querySelector('#sheet .card'); const r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && c.querySelector('.c-rules span').scrollHeight <= c.querySelector('.c-rules').clientHeight + 2 && /takes damage and survives/.test(document.querySelector('#sheet').textContent); }), 'the full card fits, its rules text is not clipped and the keyword is explained');
await shot('card-T18');
await page.keyboard.press('Escape');

// ---------- Struck Thrice, failed and solved through the page ----------
const PZ = await get(async () => (await import('./js/puzzles.js')).PUZZLES.filter((p) => p.id === 'struck-thrice').map((p) => ({ id: p.id, solution: p.solution, trap: p.trap })));
check(PZ.length === 1, 'the new challenge is in the list');
await page.goto(`${base}?speed=1`, { waitUntil: 'load' });
const settle = () => page.waitForFunction(() => !window.__wh.busy || (window.__wh.puzzle && window.__wh.puzzle.verdict), { timeout: 30000, polling: 40 });
for (const p of PZ) {
  for (const [line, want] of [[p.trap, 'failed'], [p.solution, 'solved']]) {
    await get((id) => window.__wh.startPuzzle(id), p.id);
    await page.waitForFunction((id) => window.__wh.puzzle && window.__wh.puzzle.id === id && !window.__wh.puzzle.verdict && !window.__wh.busy, { timeout: 20000 }, p.id);
    if (want === 'failed') await shot('challenge-struck-thrice');
    for (const step of line) {
      await get(async (step) => { const P = await import('./js/puzzles.js'); window.__wh.run(P.stepAction(window.__wh.state, step)); }, step);
      await settle(); await wait(80);
      if (await get(() => window.__wh.puzzle.verdict)) break;
    }
    if (!(await get(() => window.__wh.puzzle.verdict))) { await get(() => document.getElementById('btn-end').click()); await page.waitForFunction(() => window.__wh.puzzle && window.__wh.puzzle.verdict, { timeout: 40000 }); }
    const v = await get(() => window.__wh.puzzle.verdict);
    check(v === want, `${p.id}: ${want === 'solved' ? 'the Spill first wins' : 'the Soloist first fails'} (got ${v})`);
    await wait(300);
    await page.keyboard.press('Escape'); await wait(150);
  }
}
check((await get(() => JSON.parse(localStorage.getItem('windharbor.settings.v1') || '{}').puzzles || {}))['struck-thrice'] === true, 'the solved challenge is stored');
notes.recipes = rec.length;

await browser.close();
console.log(JSON.stringify({ viewport: `${W}x${H}`, notes, problems }, null, 2));
process.exit(problems.length ? 1 : 0);
