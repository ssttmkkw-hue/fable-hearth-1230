// Round 11 checks in a real browser: the Flotilla marker on hand cards (hollow, then lit when the row
// reaches three), the pennant cue, the inspection note, the activation and its ledger line, the chain
// counter for the third and later card of a turn, reduced motion, the finishing blow, the two new
// recipes, the keyword in the collection and the three new challenges.
//   NODE_PATH=/path/to/node_modules node tests/flotilla-browser.mjs [baseUrl] [width] [height] [shotDir]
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
      p.maxMana = 10; p.mana = c.mana ?? 10; p.bonus = 0; p.powerUsed = false; p.fallen = 0; p.spells = 0;
      p.board = (c.board || []).map(mk);
      p.hand = (c.hand || []).map((id) => ({ iid: 'c' + s.nextId++, id }));
      Object.assign(p.hero, c.hero || {});
    });
    window.__wh.refresh();
  }, cfg);
  await wait(250);
}
async function watch() {
  await get(() => {
    window.__log = { added: [] };
    window.__obs?.disconnect();
    window.__obs = new MutationObserver((list) => { for (const m of list) m.addedNodes.forEach((n) => { if (n.nodeType === 1) window.__log.added.push(n.className + '|' + (n.textContent || '').slice(0, 40)); }); });
    window.__obs.observe(document.getElementById('fx'), { childList: true });
  });
}
const added = () => get(() => window.__log.added.slice());
const handState = () => get(() => [...document.querySelectorAll('#hand .card')].map((el) => {
  const b = el.querySelector('.c-flot'), sv = el.querySelector('.c-slip');
  const cs = b && getComputedStyle(b);
  return { name: el.querySelector('.c-name').textContent, badge: !!b, salv: !!sv, salvOn: el.classList.contains('slip-on'), on: el.classList.contains('flot-on'), label: el.getAttribute('aria-label'), border: cs && cs.borderTopStyle, bg: cs && getComputedStyle(b, '::before').backgroundImage + getComputedStyle(b, '::before').backgroundColor, right: b ? Math.round(b.getBoundingClientRect().right) : 0, w: b ? Math.round(b.getBoundingClientRect().width) : 0 };
}));
const run = async (a) => { await get((a) => window.__wh.run(a), a); await idle(); await wait(120); };
const ids = () => get(() => { const s = window.__wh.state; return { hand: s.players[0].hand.map((c) => [c.iid, c.id]), mine: s.players[0].board.map((m) => [m.iid, m.id]), theirs: s.players[1].board.map((m) => [m.iid, m.id]) }; });
const card = (st, id) => st.hand.find((c) => c[1] === id)[0];

async function table(reduced) {
  await newMatch();
  await fixture({ me: { hand: ['N27', 'K15', 'N03', 'K04', 'N26'], board: ['N05'] }, opp: { board: ['N02', 'N02', 'N15'], hero: { hp: 30, armor: 0 } } });
  let hs = await handState();
  const tag = reduced ? 'reduced: ' : '';
  check(hs.length === 5 && hs[0].badge && hs[1].badge && !hs[2].badge && !hs[3].badge && !hs[4].badge, tag + 'Flotilla cards carry the pennant, others do not: ' + JSON.stringify(hs.map((x) => x.badge)));
  check(hs[4].salv && !hs[0].salv, tag + 'the Slipstream card keeps its own marker');
  check(hs.every((x) => !x.on) && /Flotilla not active/.test(hs[0].label) && !/Flotilla/.test(hs[3].label), tag + 'the pennant starts hollow and the label says not active');
  check(hs[0].w >= 12 && hs[0].right <= +W + 2, tag + 'the pennant is big enough to see and on screen: ' + hs[0].w);
  const offBg = hs[0].bg;
  if (!reduced) await shot('flot-off');
  let st = await ids();
  await get((iid) => { document.querySelector(`#hand .card[data-iid="${iid}"]`).focus(); }, card(st, 'N27'));
  await page.keyboard.press('i'); await wait(150);
  check(await get(() => { const n = document.querySelector('#sheet .flot-note'); return !!n && n.classList.contains('off') && /not active/.test(n.textContent); }), tag + 'inspection says Flotilla is not active');
  check(await get(() => /three or more minions/.test(document.querySelector('#sheet .gloss').textContent) && !!document.querySelector('#sheet .c-rules b')), tag + 'the glossary explains Flotilla and the keyword is bold');
  await page.keyboard.press('Escape'); await wait(100);
  // card 1 of the turn: Wick Basket takes the row from one to three
  await watch();
  await run({ type: 'play', card: card(st, 'N03') });
  hs = await handState();
  let log = await added();
  check(hs[0].on && hs[1].on && /Flotilla active/.test(hs[0].label), tag + 'with three minions down both Flotilla cards are marked active');
  check(hs[0].bg !== offBg, tag + 'the lit pennant looks different from the hollow one');
  check(log.filter((c) => /kw-flotilla\|Flotilla ready/.test(c)).length === 1, tag + '"Flotilla ready" is announced once: ' + log.filter((c) => /kw/.test(c)).join(' ; '));
  if (reduced) check(!log.some((c) => /^flot-flags/.test(c)), tag + 'no pennants');
  else check(log.filter((c) => /^flot-flags/.test(c)).length === 2, tag + 'pennants rise over each ready card: ' + log.filter((c) => /^flot-flags/.test(c)).length);
  check(!log.some((c) => /chain/.test(c)), tag + 'one card is not a chain');
  if (!reduced) await shot('flot-on');
  st = await ids();
  await get((iid) => document.querySelector(`#hand .card[data-iid="${iid}"]`).focus(), card(st, 'K15'));
  await page.keyboard.press('i'); await wait(150);
  check(await get(() => { const n = document.querySelector('#sheet .flot-note'); return !!n && n.classList.contains('on') && /is active/.test(n.textContent); }), tag + 'inspection says Flotilla is active');
  if (!reduced) await shot('flot-inspect');
  await page.keyboard.press('Escape'); await wait(100);
  // card 2: Slag Drummer sweeps the two Finches
  await watch();
  await run({ type: 'play', card: card(st, 'K15') });
  log = await added();
  check(await get(() => window.__wh.state.players[1].board.length) === 1 && await get(() => window.__wh.state.players[1].board[0].hp) === 4, tag + 'Slag Drummer dealt 1 to every enemy minion');
  check(log.some((c) => /kw-flotilla\|Flotilla$/.test(c)), tag + 'the activation is named on the table: ' + log.filter((c) => /pop/.test(c)).join(' ; '));
  if (reduced) check(!log.some((c) => /^flot-flags|^pt /.test(c)), tag + 'no activation pennants or particles');
  else check(log.some((c) => /^flot-flags/.test(c)), tag + 'pennants rise over the Drummer');
  check(await get(() => window.__wh.log.some((e) => /^Flotilla: Slag Drummer gets its bonus/.test(e.text))), tag + 'the ledger records the bonus');
  check(!log.some((c) => /chain/.test(c)), tag + 'two cards are not a chain');
  // card 3: Pennant Runner draws, and the chain counter starts
  await watch();
  st = await ids();
  const handBefore = st.hand.length;
  await run({ type: 'play', card: card(st, 'N27') });
  log = await added();
  check((await ids()).hand.length === handBefore, tag + 'Pennant Runner replaced itself with a draw');
  check(log.some((c) => /chain chain-3\|Chain ×3/.test(c)), tag + 'the third card of the turn shows Chain ×3: ' + log.filter((c) => /pop/.test(c)).join(' ; '));
  if (!reduced) await shot('chain-3');
  // card 4: a spell
  await watch();
  st = await ids();
  await run({ type: 'play', card: card(st, 'K04'), target: 'h1' });
  log = await added();
  check(log.some((c) => /chain chain-4\|Chain ×4/.test(c)), tag + 'the fourth card shows Chain ×4');
  if (reduced) check(!log.some((c) => /^pt |^ring/.test(c)), tag + 'the chain adds no particles or rings');
  else check(log.some((c) => /^pt /.test(c)) && log.some((c) => /^ring/.test(c)), tag + 'the chain throws particles and a ring');
  check(await get(() => { const p = document.querySelector('.pop.chain'); if (!p) return true; const r = p.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), tag + 'the chain label stays on screen');
  // next turn the counter starts again and a Flotilla card on a short row shows no cue
  await fixture({ me: { hand: ['N27', 'N05'], board: ['N05'] }, opp: { board: [] } });
  await get(() => window.__wh.run({ type: 'end' }));
  await wait(400); await idle(); await wait(200);
  await get(() => { const s = window.__wh.state; s.players[0].mana = 10; s.players[0].board = s.players[0].board.slice(0, 1); window.__wh.refresh(); });
  await wait(150);
  hs = await handState();
  check(hs.filter((x) => x.badge).length >= 1 && hs.every((x) => !x.on), tag + 'the pennant is hollow on a row of one');
  await watch();
  st = await ids();
  await run({ type: 'play', card: card(st, 'N27') });
  log = await added();
  check(!log.some((c) => /kw-flotilla|flot-flags|chain/.test(c)), tag + 'no Flotilla cue and no chain for a plain first play: ' + log.filter((c) => /pop|flot/.test(c)).join(' ; '));
  // the finishing blow
  await fixture({ me: { hand: ['K04'], board: [] }, opp: { board: [], hero: { hp: 2, armor: 0 } } });
  await watch();
  st = await ids();
  await get((a) => window.__wh.run(a), { type: 'play', card: card(st, 'K04'), target: 'h1' });
  await page.waitForFunction(() => window.__wh.state.phase === 'over', { timeout: 20000 });
  await wait(900);
  log = await added();
  if (reduced) check(log.filter((c) => /^ring/.test(c)).length === 0, tag + 'no rings on the finishing blow');
  else check(log.filter((c) => /^ring/.test(c)).length >= 3, tag + 'the finishing blow sends out rings: ' + log.filter((c) => /^ring/.test(c)).length);
  if (!reduced) await shot('finish');
  await page.waitForFunction(() => !!document.querySelector('#sheet [data-a], #sheet button'), { timeout: 20000 });
  check(await get(() => /win|victory|won/i.test(document.getElementById('sheet').textContent)), tag + 'the result sheet follows the finishing blow');
  await wait(900);
  check(await get(() => document.querySelectorAll('.pt, .pt-ripple, .flot-flags, .ring').length) === 0, tag + 'effects clean up');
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
check(rec.length === 22 && rec.some((r) => /Lantern Parade/.test(r.text)) && rec.some((r) => /Pennant Fleet/.test(r.text)), 'twenty-two recipes with both Flotilla lists: ' + rec.length);
check(rec.every((r) => r.w <= +W), 'recipe cards fit the screen');
check(await get(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no sideways scroll on the deck shelf');
await get(() => [...document.querySelectorAll('#recipes .recipe-card')].find((c) => /Pennant Fleet/.test(c.textContent)).scrollIntoView({ block: 'center' }));
await shot('recipes');
await get(() => [...document.querySelectorAll('#recipes .recipe-card')].find((c) => c.textContent.includes('Pennant Fleet')).querySelector('[data-a="edit"]').click());
await wait(300);
check(await get(() => document.body.dataset.screen === 'editor'), 'Copy and edit opens the editor');
check(await get(() => document.querySelectorAll('.tile').length) === 50, 'Oru sees 31 commons + 19 Tide cards: ' + await get(() => document.querySelectorAll('.tile').length));
const arts = await get(() => ['N27', 'T15'].map((id) => { const t = document.querySelector(`.tile[data-id="${id}"]`); const svg = t && t.querySelector('svg'); return { id, ok: !!svg, len: svg ? svg.innerHTML.length : 0, rules: t ? t.querySelector('.c-rules').innerHTML : '' }; }));
check(arts.every((a) => a.ok && a.len > 1500 && /<b>Flotilla<\/b>/.test(a.rules)) && arts[0].len !== arts[1].len, 'the new cards have their own art and a bold keyword: ' + JSON.stringify(arts.map((a) => a.len)));
const wide = +W >= 900;
if (!wide && !(await get(() => document.getElementById('ed-deck').classList.contains('open')))) await tap('#ed-handle');
await get(() => { document.getElementById('ed-advice').open = true; }); await wait(250);
check(/Flotilla plan/.test(await get(() => document.getElementById('ed-advice-body').textContent)), 'deck advice names the Flotilla plan');
const cb = await get(() => [...document.querySelectorAll('#ed-advice-body .adv-combos li')].map((li) => ({ key: li.dataset.combo, have: li.classList.contains('have'), text: li.querySelector('.cb-text').textContent, w: li.getBoundingClientRect().width })));
check(cb.length === 3 && cb.every((c) => c.have) && cb.some((c) => /N27|T15/.test(c.key)), 'three held combos, at least one on a Flotilla card: ' + JSON.stringify(cb.map((c) => c.key)));
check(await get(() => { const b = document.getElementById('ed-advice-body'); return b.scrollWidth <= b.clientWidth + 1; }) && cb.every((c) => c.w <= +W), 'the Combos section fits the panel');
await get(() => document.querySelector('#ed-advice-body .adv-h').scrollIntoView({ block: 'start' }));
await shot('advice');
if (!wide) await tap('#ed-handle');
check(await get(() => !![...document.querySelectorAll('#editor button, #editor label')].find((x) => x.textContent.trim() === 'Flotilla')), 'the keyword filter lists Flotilla');
await get(() => { const i = document.getElementById('ed-search'); i.value = 'flotilla'; i.dispatchEvent(new Event('input', { bubbles: true })); });
await wait(250);
const found = await get(() => [...document.querySelectorAll('.tile')].filter((t) => t.offsetParent).map((t) => t.dataset.id).sort());
check(JSON.stringify(found) === JSON.stringify(['N27', 'T15']), 'searching "flotilla" finds the crew\'s Flotilla cards: ' + JSON.stringify(found));
await shot('collection-flotilla');
await tap('.tile[data-id="T15"] .tile-card');
check(await get(() => { const c = document.querySelector('#sheet .card'); const r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && c.querySelector('.c-rules span').scrollHeight <= c.querySelector('.c-rules').clientHeight + 2; }), 'the full card fits and its rules text is not clipped');
await shot('card-T15');
await page.keyboard.press('Escape');

// ---------- the three new challenges, solved and failed through the page ----------
const PZ = await get(async () => (await import('./js/puzzles.js')).PUZZLES.filter((p) => ['wreck-and-rebuild', 'second-voice', 'full-sail'].includes(p.id)).map((p) => ({ id: p.id, solution: p.solution, trap: p.trap })));
check(PZ.length === 3, 'three new challenges are in the list');
await get(() => { window.__leave = true; });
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
    if (want === 'failed' && p.id === 'full-sail') await shot('challenge-full-sail');
    await wait(300);
    await page.keyboard.press('Escape'); await wait(150);
  }
}
check((await get(() => JSON.parse(localStorage.getItem('windharbor.settings.v1') || '{}').puzzles || {}))['full-sail'] === true, 'a solved new challenge is stored');
notes.recipes = rec.length;

await browser.close();
console.log(JSON.stringify({ viewport: `${W}x${H}`, notes, problems }, null, 2));
process.exit(problems.length ? 1 : 0);
