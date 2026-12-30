// Round 10 checks in a real browser: the Slipstream marker on hand cards (off, then on after a spell),
// the ribbon cue, the inspection note, the activation and its ledger line, Shell alone on Squall Skiff,
// reduced motion, the two new recipes, the Combos section of the deck advice and a full-deck
// substitution started from a suggested card.
//   NODE_PATH=/path/to/node_modules node tests/slipstream-browser.mjs [baseUrl] [width] [height] [shotDir]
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
  const b = el.querySelector('.c-slip'), sv = el.querySelector('.c-salv');
  const cs = b && getComputedStyle(b);
  return { name: el.querySelector('.c-name').textContent, badge: !!b, salv: !!sv, salvOn: el.classList.contains('salv-on'), on: el.classList.contains('slip-on'), label: el.getAttribute('aria-label'), border: cs && cs.borderTopStyle, bg: cs && cs.backgroundImage, w: b ? Math.round(b.getBoundingClientRect().width) : 0 };
}));
const run = async (a) => { await get((a) => window.__wh.run(a), a); await idle(); await wait(120); };
const ids = () => get(() => { const s = window.__wh.state; return { hand: s.players[0].hand.map((c) => [c.iid, c.id]), mine: s.players[0].board.map((m) => [m.iid, m.id]), theirs: s.players[1].board.map((m) => [m.iid, m.id]) }; });
const card = (st, id) => st.hand.find((c) => c[1] === id)[0];

async function table(reduced) {
  await newMatch();
  await fixture({ me: { hand: ['N26', 'K14', 'N03', 'N25', 'N05'], board: ['N05'] }, opp: { board: ['N05'], hero: { hp: 30, armor: 0 } } });
  let hs = await handState();
  const tag = reduced ? 'reduced: ' : '';
  check(hs.length === 5 && hs[0].badge && hs[1].badge && !hs[2].badge && !hs[3].badge && !hs[4].badge, tag + 'Slipstream cards carry the marker, others do not: ' + JSON.stringify(hs.map((x) => x.badge)));
  check(hs[3].salv && !hs[0].salv, tag + 'the Salvage card keeps its own marker');
  check(hs.every((x) => !x.on) && hs[0].border === 'dashed' && /Slipstream not active/.test(hs[0].label) && !/Slipstream/.test(hs[4].label), tag + 'the marker starts hollow and the label says not active');
  check(hs[0].w >= 12, tag + 'the marker is big enough to see: ' + hs[0].w);
  const offBg = hs[0].bg;
  if (!reduced) await shot('slip-off');
  let st = await ids();
  await get((iid) => { document.querySelector(`#hand .card[data-iid="${iid}"]`).focus(); }, card(st, 'N26'));
  await page.keyboard.press('i'); await wait(150);
  check(await get(() => { const n = document.querySelector('#sheet .slip-note'); return !!n && n.classList.contains('off') && /not active/.test(n.textContent); }), tag + 'inspection says Slipstream is not active');
  check(await get(() => /Slipstream/.test(document.querySelector('#sheet .gloss').textContent) && !!document.querySelector('#sheet .c-rules b')), tag + 'the glossary explains Slipstream and the keyword is bold');
  await page.keyboard.press('Escape'); await wait(100);
  // the hero power is not a spell
  await run({ type: 'power', target: st.theirs[0][0] });
  hs = await handState();
  check(hs.every((x) => !x.on), tag + 'a keeper power does not switch Slipstream on');
  // a spell: Wick Basket
  await watch();
  await run({ type: 'play', card: card(st, 'N03') });
  hs = await handState();
  let log = await added();
  check(hs[0].on && hs[1].on && /Slipstream active/.test(hs[0].label), tag + 'after a spell both Slipstream cards are marked active');
  check(!hs.some((x) => x.salvOn), tag + 'a spell does not switch Salvage on');
  check(hs[0].border === 'solid' && hs[0].bg !== offBg, tag + 'the active marker looks different from the hollow one');
  check(log.some((c) => /kw-slipstream\|Slipstream ready/.test(c)), tag + '"Slipstream ready" is announced: ' + log.filter((c) => /kw/.test(c)).join(' ; '));
  if (reduced) check(!log.some((c) => /^slip-ribbon/.test(c)), tag + 'no ribbon');
  else check(log.filter((c) => /^slip-ribbon/.test(c)).length === 2, tag + 'a ribbon crosses each ready card: ' + log.filter((c) => /^slip-ribbon/.test(c)).length);
  if (!reduced) await shot('slip-on');
  st = await ids();
  await get((iid) => document.querySelector(`#hand .card[data-iid="${iid}"]`).focus(), card(st, 'K14'));
  await page.keyboard.press('i'); await wait(150);
  check(await get(() => { const n = document.querySelector('#sheet .slip-note'); return !!n && n.classList.contains('on') && /is active/.test(n.textContent); }), tag + 'inspection says Slipstream is active');
  if (!reduced) await shot('slip-inspect');
  await page.keyboard.press('Escape'); await wait(100);
  // Squall Skiff: Shell alone
  await watch();
  await run({ type: 'play', card: card(st, 'N26') });
  log = await added();
  const skiff = await get(() => { const m = window.__wh.state.players[0].board.find((x) => x.id === 'N26'); return m && { shell: m.shell, guard: m.guard }; });
  check(skiff && skiff.shell && !skiff.guard, tag + 'Squall Skiff has Shell and no Guard: ' + JSON.stringify(skiff));
  check(log.some((c) => /kw-slipstream\|Slipstream$/.test(c)), tag + 'the activation is named on the table');
  check(log.some((c) => /^pop buff\|Shell$/.test(c)) && !log.some((c) => /Guard/.test(c)), tag + 'the grant reads "Shell", not "Shell + Guard": ' + log.filter((c) => /pop/.test(c)).join(' ; '));
  if (reduced) check(!log.some((c) => /^slip-ribbon|^pt /.test(c)), tag + 'no activation ribbon or particles');
  else check(log.some((c) => /^slip-ribbon/.test(c)), tag + 'a ribbon runs through the Skiff');
  check(await get(() => window.__wh.log.some((e) => /^Slipstream: Squall Skiff gets its bonus/.test(e.text))), tag + 'the ledger records the bonus');
  check(await get(() => window.__wh.log.some((e) => /Squall Skiff gains Shell\.$/.test(e.text))), tag + 'the ledger says Shell alone');
  // Furnace Soloist: 2 to the keeper
  st = await ids();
  await run({ type: 'play', card: card(st, 'K14') });
  check(await get(() => window.__wh.state.players[1].hero.hp) === 28, tag + 'Furnace Soloist dealt 2 to the enemy keeper');
  // next turn the marker is hollow again and a plain play shows no cue
  await fixture({ me: { hand: ['N26', 'K14'], board: [] }, opp: { board: [] } });
  await get(() => window.__wh.run({ type: 'end' }));
  await wait(400); await idle(); await wait(200);
  hs = await handState();
  check(hs.filter((x) => x.badge).length >= 2 && hs.every((x) => !x.on), tag + 'the marker is hollow again on the next turn');
  await watch();
  st = await ids();
  await get(() => { const s = window.__wh.state; s.players[0].mana = 10; s.players[0].board = []; window.__wh.refresh(); });
  await run({ type: 'play', card: card(st, 'N26') });
  log = await added();
  check(!log.some((c) => /kw-slipstream|slip-ribbon/.test(c)) && !(await get(() => window.__wh.state.players[0].board.find((m) => m.id === 'N26').shell)), tag + 'no cue and no Shell when Slipstream is off');
  await wait(700);
  check(await get(() => document.querySelectorAll('.pt, .pt-ripple, .slip-ribbon').length) === 0, tag + 'effects clean up');
}
await table(false);
await page.close();
page = await open({ reduced: true });
await table(true);
await page.close();

// ---------- recipes, collection, combos ----------
page = await open();
await page.goto(base, { waitUntil: 'load' });
await get(() => { try { localStorage.clear(); } catch {} });
await page.reload({ waitUntil: 'load' });
const tap = async (sel) => { await page.waitForSelector(sel, { visible: true }); await get((s) => { const el = document.querySelector(s); el.scrollIntoView({ block: 'center' }); el.click(); }, sel); await wait(120); };
await tap('#btn-decks');
const rec = await get(() => [...document.querySelectorAll('#recipes .recipe-card')].map((c) => ({ text: c.textContent, w: c.getBoundingClientRect().width })));
check(rec.length === 22 && rec.some((r) => /Bellstorm/.test(r.text)) && rec.some((r) => /Rainwake Choir/.test(r.text)), 'twenty-two recipes with both Slipstream lists: ' + rec.length);
check(rec.every((r) => r.w <= +W), 'recipe cards fit the screen');
check(await get(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no sideways scroll on the deck shelf');
await get(() => [...document.querySelectorAll('#recipes .recipe-card')].find((c) => /Rainwake Choir/.test(c.textContent)).scrollIntoView({ block: 'center' }));
await shot('recipes');
const editRecipe = async (name) => {
  await get((name) => [...document.querySelectorAll('#recipes .recipe-card')].find((c) => c.textContent.includes(name)).querySelector('[data-a="edit"]').click(), name);
  await wait(300);
};
await editRecipe('Rainwake Choir');
check(await get(() => document.body.dataset.screen === 'editor'), 'Copy and edit opens the editor');
check(await get(() => document.querySelectorAll('.tile').length) === 50, 'Oru sees 31 commons + 19 Tide cards: ' + await get(() => document.querySelectorAll('.tile').length));
const arts = await get(() => ['N26', 'T14'].map((id) => { const t = document.querySelector(`.tile[data-id="${id}"]`); const svg = t && t.querySelector('svg'); return { id, ok: !!svg, len: svg ? svg.innerHTML.length : 0, rules: t ? t.querySelector('.c-rules').innerHTML : '' }; }));
check(arts.every((a) => a.ok && a.len > 1500 && /<b>Slipstream<\/b>/.test(a.rules)) && arts[0].len !== arts[1].len, 'the new cards have their own art and a bold keyword: ' + JSON.stringify(arts.map((a) => a.len)));
const wide = +W >= 900;
const drawer = async () => { if (!wide && !(await get(() => document.getElementById('ed-deck').classList.contains('open')))) await tap('#ed-handle'); await get(() => { document.getElementById('ed-advice').open = true; }); await wait(250); };
await drawer();
const combosNow = () => get(() => [...document.querySelectorAll('#ed-advice-body .adv-combos li')].map((li) => ({ key: li.dataset.combo, have: li.classList.contains('have'), text: li.querySelector('.cb-text').textContent, add: (li.querySelector('[data-combo-add]') || {}).dataset?.open || null, w: li.getBoundingClientRect().width })));
let cb = await combosNow();
check(/Slipstream plan/.test(await get(() => document.getElementById('ed-advice-body').textContent)), 'deck advice names the Slipstream plan');
check(cb.length === 3 && cb.every((c) => c.have), 'three combos the list already holds: ' + JSON.stringify(cb.map((c) => c.key)));
const wick = cb.find((c) => c.key === 'N03+T14');
check(wick && /^Five mana\./.test(wick.text) && /\+1\/\+1/.test(wick.text), 'Wick Basket + Rainwake Conductor: five mana, +1/+1: ' + JSON.stringify(wick));
check(await get(() => { const b = document.getElementById('ed-advice-body'); return b.scrollWidth <= b.clientWidth + 1; }) && cb.every((c) => c.w <= +W), 'the Combos section fits the panel');
check(await get(() => [...document.querySelectorAll('#ed-advice-body .cb-pair button')].every((b) => b.getBoundingClientRect().height >= 30)), 'combo card names are tappable');
await get(() => document.querySelector('#ed-advice-body .adv-h').scrollIntoView({ block: 'start' }));
await shot('combos');
// a combo name opens the card
await get(() => document.querySelector('#ed-advice-body .adv-combos [data-open="T14"]').click());
await wait(200);
check(await get(() => /Rainwake Conductor/.test(document.querySelector('#sheet .card .c-name').textContent) && /spell earlier this turn/.test(document.querySelector('#sheet .gloss').textContent)), 'a combo name opens that card with the Slipstream glossary');
await shot('card-T14');
// remove both Conductors from the sheet: the section updates at once
await get(() => document.querySelector('#sheet [data-sub]').click()); await wait(120);
await get(() => document.querySelector('#sheet [data-sub]').click()); await wait(120);
await page.keyboard.press('Escape'); await wait(150);
cb = await combosNow();
check(!cb.some((c) => c.have && c.key.includes('T14')), 'combos update at once when the Conductor leaves: ' + JSON.stringify(cb.map((c) => [c.key, c.have])));
// leave without saving, then a full-deck substitution from a suggested card in Festival Rush
await get(() => { window.__leave = true; });
await page.goto(base, { waitUntil: 'load' });
await tap('#btn-decks');
await get(() => { const c = [...document.querySelectorAll('.shelf-card')].find((x) => /Festival Rush/.test(x.textContent)); c.querySelector('[data-a="edit"]').click(); });
await wait(300);
await drawer();
cb = await combosNow();
const sug = cb.find((c) => c.add);
check(!!sug, 'a list without the pair gets a one-card suggestion: ' + JSON.stringify(cb.map((c) => [c.key, c.add])));
if (sug) {
  const total = () => get(() => window.__whDeck ? 0 : [...document.querySelectorAll('.drow .d-n')].reduce((n, e) => n + +e.textContent.replace(/\D/g, ''), 0));
  const before = await total();
  await get((id) => document.querySelector(`#ed-advice-body [data-combo-add][data-open="${id}"]`).click(), sug.add);
  await wait(200);
  check(await get(() => !!document.querySelector('#sheet [data-swap]')), 'the suggested card offers Replace a card in a full deck');
  await get(() => document.querySelector('#sheet [data-swap]').click()); await wait(200);
  const out = await get(() => document.querySelector('#sheet .swap-list [data-out]').dataset.out);
  await get((id) => document.querySelector(`#sheet [data-out="${id}"]`).click(), out);
  await wait(300);
  await page.keyboard.press('Escape'); await wait(150);
  const after = await total();
  check(before === 24 && after === 24 && await get((id) => !!document.querySelector(`.drow[data-id="${id}"]`), sug.add), `substitution from a suggestion keeps 24 cards and adds ${sug.add}: ${before} -> ${after}`);
  const cb2 = await combosNow();
  check(cb2.some((c) => c.have && c.key === sug.key), 'the suggested pair is now listed as held: ' + JSON.stringify(cb2.map((c) => [c.key, c.have])));
  notes.substituted = `${out} -> ${sug.add}`;
}
// keyword filter and search
check(await get(() => !![...document.querySelectorAll('#editor button, #editor label')].find((x) => x.textContent.trim() === 'Slipstream')), 'the keyword filter lists Slipstream');
await get(() => { const i = document.getElementById('ed-search'); i.value = 'slipstream'; i.dispatchEvent(new Event('input', { bubbles: true })); });
await wait(250);
const found = await get(() => [...document.querySelectorAll('.tile')].filter((t) => t.offsetParent).map((t) => t.dataset.id).sort());
check(JSON.stringify(found) === JSON.stringify(['K14', 'N26']), 'searching "slipstream" finds the crew\'s Slipstream cards: ' + JSON.stringify(found));
await shot('collection-slipstream');
await tap('.tile[data-id="K14"] .tile-card');
check(await get(() => { const c = document.querySelector('#sheet .card'); const r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && c.querySelector('.c-rules span').scrollHeight <= c.querySelector('.c-rules').clientHeight + 2; }), 'the full card fits and its rules text is not clipped');
await shot('card-K14');
notes.recipes = rec.length;

await browser.close();
console.log(JSON.stringify({ viewport: `${W}x${H}`, notes, problems }, null, 2));
process.exit(problems.length ? 1 : 0);
