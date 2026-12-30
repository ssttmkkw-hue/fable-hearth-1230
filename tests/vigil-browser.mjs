// Round 13 checks in a real browser: the Vigil lantern on a minion in play (lit, then dark after it
// attacks), the lantern on End Turn, the inspection note, the glow and ledger line when the turn ends,
// the Last Light rays, the healing ring and crosses, reduced motion, the two new recipes, the keyword
// in the collection and the Keep the Lamps challenge.
//   NODE_PATH=/path/to/node_modules node tests/vigil-browser.mjs [baseUrl] [width] [height] [shotDir]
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

const toks = () => get(() => [...document.querySelectorAll('#row-0 .token')].map((el) => { const b = el.querySelector('.t-vig'), r = b && b.getBoundingClientRect(); return { id: el.dataset.id, badge: !!b, w: r ? r.width : 0, on: el.classList.contains('vig-on'), off: el.classList.contains('vig-off'), label: el.getAttribute('aria-label') }; }));
const endBtn = () => get(() => { const b = document.getElementById('btn-end'); return { vig: b.classList.contains('vig'), label: b.getAttribute('aria-label') || '', text: b.textContent }; });

async function table(reduced) {
  const tag = reduced ? 'reduced: ' : '';
  await newMatch();
  await fixture({ me: { hand: ['K17'], board: ['N29', 'K17', 'N05'], hero: { hp: 30, armor: 0 } }, opp: { board: ['N01'], hand: [], hero: { hp: 30, armor: 0 } } });
  let st = await ids(), tk = await toks();
  check(tk.filter((t) => t.badge).length === 2 && tk.filter((t) => t.badge).every((t) => t.on && !t.off && t.w >= 8 && /Vigil lit/.test(t.label)) && !tk[2].badge, tag + 'the two Vigil minions carry a lit lantern, the Beetle none: ' + JSON.stringify(tk));
  let eb = await endBtn();
  check(eb.vig && /2 Vigil minions will pay/.test(eb.label), tag + 'End Turn carries the lantern and says two will pay: ' + JSON.stringify(eb));
  if (!reduced) await shot('vig-lit');
  await get((iid) => { document.querySelector(`#battle [data-id="${iid}"]`).focus(); }, st.mine[0][0]);
  await page.keyboard.press('i'); await wait(150);
  check(await get(() => { const n = document.querySelector('#sheet .vig-note.on'); return !!n && /has not attacked this turn/.test(n.textContent) && /at the end of your turn/i.test(document.querySelector('#sheet').textContent); }), tag + 'inspecting a watcher says its Vigil is lit and explains the keyword');
  await page.keyboard.press('Escape'); await wait(100);
  // the Salamander attacks the Knotmouse: its lantern goes dark, End Turn now counts one
  const foe = await get(() => window.__wh.state.players[1].board[0].iid);
  await run({ type: 'attack', source: st.mine[1][0], target: foe });
  tk = await toks(); eb = await endBtn();
  const sal = tk.find((t) => t.id === st.mine[1][0]);
  check(sal && sal.off && !sal.on && /Vigil dark/.test(sal.label), tag + 'the attacker\'s lantern is dark: ' + JSON.stringify(sal));
  check(eb.vig && /One Vigil minion will pay/.test(eb.label), tag + 'End Turn counts one watcher: ' + eb.label);
  await get((iid) => { document.querySelector(`#battle [data-id="${iid}"]`).focus(); }, st.mine[1][0]);
  await page.keyboard.press('i'); await wait(150);
  check(await get(() => !!document.querySelector('#sheet .vig-note.off')), tag + 'inspecting the attacker says its Vigil is dark');
  await page.keyboard.press('Escape'); await wait(100);
  // a Salamander played this turn counts too
  await run({ type: 'play', card: card(st, 'K17') });
  eb = await endBtn();
  check(/2 Vigil minions will pay/.test(eb.label), tag + 'a watcher played this turn is counted: ' + eb.label);
  if (!reduced) await shot('vig-mixed');
  // end the turn: two watchers pay, the attacker does not
  await watch();
  await get(() => { window.__armor = 0; const t = setInterval(() => { const a = window.__wh.state.players[0].hero.armor; if (a > window.__armor) window.__armor = a; }, 20); setTimeout(() => clearInterval(t), 8000); });
  await get(() => document.getElementById('btn-end').click());
  await wait(400); await idle(); await wait(200);
  const log = await added();
  check(log.filter((c) => /kw-vigil\|Vigil/.test(c)).length === 2, tag + 'the keyword is named twice: ' + log.filter((c) => /kw/.test(c)).join(' ; '));
  check(await get(() => window.__armor) === 2, tag + 'the Heron gave 2 armor: ' + await get(() => window.__armor));
  const led = await get(() => document.getElementById('ledger-list')?.textContent || document.body.textContent);
  check((led.match(/Vigil: /g) || []).length === (reduced ? (led.match(/Vigil: /g) || []).length : 2) && (led.match(/Vigil: /g) || []).length >= 2 && /Vigil: Nightlamp Heron did not attack/.test(led) && /Vigil: Banked Salamander did not attack/.test(led), tag + 'the ledger has two Vigil lines');
  if (reduced) check(!log.some((c) => /^vig-lamp|^pt /.test(c)), tag + 'no lamp glow or particles: ' + log.filter((c) => /^vig-lamp|^pt /.test(c)).length);
  else check(log.filter((c) => /^vig-lamp/.test(c)).length === 2, 'two lamp glows: ' + log.filter((c) => /^vig-lamp/.test(c)).length);
  // Last Light and healing: Tongs on a wounded Cathedral Ray, whose Last Light heals the other keeper
  await fixture({ me: { hand: ['K04'], board: [] }, opp: { board: [['T10', { hp: 2 }]], hero: { hp: 20, armor: 0 } } });
  st = await ids();
  const ray = await get(() => window.__wh.state.players[1].board[0].iid);
  await watch();
  await run({ type: 'play', card: card(st, 'K04'), target: ray });
  const l2 = await added();
  check(await get(() => window.__wh.state.players[1].hero.hp) === 24, tag + 'the Ray\'s Last Light healed 4');
  check(l2.some((c) => /kw-lastLight/.test(c)) && l2.some((c) => /^pop heal\|\+4/.test(c)), tag + 'Last Light and the heal are named: ' + l2.filter((c) => /^pop/.test(c)).join(' ; '));
  if (reduced) check(!l2.some((c) => /^ll-rays|^heal-plus|^ring mendring/.test(c)), tag + 'no rays, crosses or ring');
  else {
    check(l2.filter((c) => /^ll-rays crew-tide/.test(c)).length === 1, 'Last Light rays in the Tide colour: ' + l2.filter((c) => /^ll-rays/.test(c)).join(','));
    check(l2.filter((c) => /^heal-plus/.test(c)).length >= 3 && l2.filter((c) => /^ring mendring/.test(c)).length === 1, 'a mint ring and rising crosses on the heal: ' + l2.filter((c) => /^heal-plus/.test(c)).length);
  }
  await wait(1100);
  check(await get(() => [...document.getElementById('fx').children].every((n) => /ll-mark/.test(n.className))), tag + 'the effects layer is empty afterwards: ' + await get(() => [...document.getElementById('fx').children].map((n) => n.className).join(',')));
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
check(rec.length === 22 && rec.some((r) => /Banked Fire/.test(r.text)) && rec.some((r) => /Still Water/.test(r.text)), 'twenty-two recipes with both Vigil lists: ' + rec.length);
check(rec.every((r) => r.w <= +W) && await get(() => document.documentElement.scrollWidth <= innerWidth + 1), 'recipe cards fit the screen');
await get(() => [...document.querySelectorAll('#recipes .recipe-card')].find((c) => /Still Water/.test(c.textContent)).scrollIntoView({ block: 'center' }));
await shot('recipes');
await get(() => [...document.querySelectorAll('#recipes .recipe-card')].find((c) => c.textContent.includes('Still Water')).querySelector('[data-a="edit"]').click());
await wait(300);
check(await get(() => document.body.dataset.screen === 'editor'), 'Copy and edit opens the editor');
check(await get(() => document.querySelectorAll('.tile').length) === 50, 'Oru sees 31 commons + 19 Tide cards: ' + await get(() => document.querySelectorAll('.tile').length));
const arts = await get(() => ['N29', 'T17'].map((id) => { const t = document.querySelector(`.tile[data-id="${id}"]`); const svg = t && t.querySelector('svg'); return { id, ok: !!svg, len: svg ? svg.innerHTML.length : 0, rules: t ? t.querySelector('.c-rules').innerHTML : '' }; }));
check(arts.every((a) => a.ok && a.len > 1500 && /<b>Vigil<\/b>/.test(a.rules)) && arts[0].len !== arts[1].len, 'the new cards have their own art and a bold keyword: ' + JSON.stringify(arts.map((a) => a.len)));
const wide = +W >= 900;
if (!wide && !(await get(() => document.getElementById('ed-deck').classList.contains('open')))) await tap('#ed-handle');
await get(() => { document.getElementById('ed-advice').open = true; }); await wait(250);
check(/Vigil plan/.test(await get(() => document.getElementById('ed-advice-body').textContent)), 'deck advice names the Vigil plan');
const cb = await get(() => [...document.querySelectorAll('#ed-advice-body .adv-combos li')].map((li) => ({ key: li.dataset.combo, have: li.classList.contains('have'), w: li.getBoundingClientRect().width })));
check(cb.length >= 1 && cb.some((c) => /N29|T17/.test(c.key)), 'Combos lists at least one on a Vigil minion: ' + JSON.stringify(cb.map((c) => c.key)));
check(await get(() => { const b = document.getElementById('ed-advice-body'); return b.scrollWidth <= b.clientWidth + 1; }) && cb.every((c) => c.w <= +W), 'the advice fits the panel');
await get(() => document.querySelector('#ed-advice-body .adv-h').scrollIntoView({ block: 'start' }));
await shot('advice');
if (!wide) await tap('#ed-handle');
check(await get(() => !![...document.querySelectorAll('#editor button, #editor label')].find((x) => x.textContent.trim() === 'Vigil')), 'the keyword filter lists Vigil');
await get(() => { const i = document.getElementById('ed-search'); i.value = 'vigil'; i.dispatchEvent(new Event('input', { bubbles: true })); });
await wait(250);
const found = await get(() => [...document.querySelectorAll('.tile')].filter((t) => t.offsetParent).map((t) => t.dataset.id).sort());
check(JSON.stringify(found) === JSON.stringify(['N29', 'T17']), 'searching "vigil" finds the crew\'s Vigil cards: ' + JSON.stringify(found));
await shot('collection-vigil');
await tap('.tile[data-id="T17"] .tile-card');
check(await get(() => { const c = document.querySelector('#sheet .card'); const r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && c.querySelector('.c-rules span').scrollHeight <= c.querySelector('.c-rules').clientHeight + 2 && /did not attack this turn/.test(document.querySelector('#sheet').textContent); }), 'the full card fits, its rules text is not clipped and the keyword is explained');
await shot('card-T17');
await page.keyboard.press('Escape');

// ---------- Keep the Lamps, failed and solved through the page ----------
const PZ = await get(async () => (await import('./js/puzzles.js')).PUZZLES.filter((p) => p.id === 'keep-the-lamps').map((p) => ({ id: p.id, solution: p.solution, trap: p.trap })));
check(PZ.length === 1, 'the new challenge is in the list');
await page.goto(`${base}?speed=1`, { waitUntil: 'load' });
const settle = () => page.waitForFunction(() => !window.__wh.busy || (window.__wh.puzzle && window.__wh.puzzle.verdict), { timeout: 30000, polling: 40 });
for (const p of PZ) {
  for (const [line, want] of [[p.trap, 'failed'], [p.solution, 'solved']]) {
    await get((id) => window.__wh.startPuzzle(id), p.id);
    await page.waitForFunction((id) => window.__wh.puzzle && window.__wh.puzzle.id === id && !window.__wh.puzzle.verdict && !window.__wh.busy, { timeout: 20000 }, p.id);
    if (want === 'failed') await shot('challenge-keep-the-lamps');
    for (const step of line) {
      await get(async (step) => { const P = await import('./js/puzzles.js'); window.__wh.run(P.stepAction(window.__wh.state, step)); }, step);
      await settle(); await wait(80);
      if (await get(() => window.__wh.puzzle.verdict)) break;
    }
    if (!(await get(() => window.__wh.puzzle.verdict))) { await get(() => document.getElementById('btn-end').click()); await page.waitForFunction(() => window.__wh.puzzle && window.__wh.puzzle.verdict, { timeout: 40000 }); }
    const v = await get(() => window.__wh.puzzle.verdict);
    check(v === want, `${p.id}: ${want === 'solved' ? 'standing still survives' : 'attacking first fails'} (got ${v})`);
    await wait(300);
    await page.keyboard.press('Escape'); await wait(150);
  }
}
check((await get(() => JSON.parse(localStorage.getItem('windharbor.settings.v1') || '{}').puzzles || {}))['keep-the-lamps'] === true, 'the solved challenge is stored');
notes.recipes = rec.length;

await browser.close();
console.log(JSON.stringify({ viewport: `${W}x${H}`, notes, problems }, null, 2));
process.exit(problems.length ? 1 : 0);
