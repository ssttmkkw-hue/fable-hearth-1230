// Round 9 checks in a real browser: the Salvage marker on hand cards (off, then on after a friendly
// death), the note in card inspection, the activation cue and ledger line, reduced motion, the three
// new cards in the collection with their own art, the keyword filter and the two new recipes.
//   NODE_PATH=/path/to/node_modules node tests/salvage-browser.mjs [baseUrl] [width] [height] [shotDir]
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
      p.maxMana = 10; p.mana = c.mana ?? 10; p.bonus = 0; p.powerUsed = false; p.fallen = 0;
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
  const b = el.querySelector('.c-salv');
  const cs = b && getComputedStyle(b);
  return { name: el.querySelector('.c-name').textContent, badge: !!b, on: el.classList.contains('salv-on'), label: el.getAttribute('aria-label'), border: cs && cs.borderTopStyle, bg: cs && cs.backgroundImage, w: b ? Math.round(b.getBoundingClientRect().width) : 0 };
}));
const run = async (a) => { await get((a) => window.__wh.run(a), a); await idle(); await wait(120); };
const ids = () => get(() => { const s = window.__wh.state; return { hand: s.players[0].hand.map((c) => [c.iid, c.id]), mine: s.players[0].board.map((m) => [m.iid, m.id]), theirs: s.players[1].board.map((m) => [m.iid, m.id]) }; });

async function table(reduced) {
  await newMatch();
  await fixture({ me: { hand: ['N25', 'K13', 'N05'], board: ['N02', 'K01'] }, opp: { board: ['N05', 'N10'] } });
  let hs = await handState();
  const tag = reduced ? 'reduced: ' : '';
  check(hs.length === 3 && hs[0].badge && hs[1].badge && !hs[2].badge, tag + 'Salvage cards carry the marker, others do not: ' + JSON.stringify(hs.map((x) => x.badge)));
  check(hs.every((x) => !x.on) && hs[0].border === 'dashed' && /Salvage not active/.test(hs[0].label) && !/Salvage/.test(hs[2].label), tag + 'the marker starts hollow and the label says not active');
  check(hs[0].w >= 12, tag + 'the marker is big enough to see: ' + hs[0].w);
  const offBg = hs[0].bg;
  if (!reduced) await shot('salvage-off');
  // inspection while off
  let st = await ids();
  await get((iid) => { const el = document.querySelector(`#hand .card[data-iid="${iid}"]`); el.focus(); }, st.hand[0][0]);
  await page.keyboard.press('i'); await wait(150);
  check(await get(() => { const n = document.querySelector('#sheet .salv-note'); return !!n && n.classList.contains('off') && /not active/.test(n.textContent); }), tag + 'inspection says Salvage is not active');
  check(await get(() => /Salvage/.test(document.querySelector('#sheet .gloss').textContent) && !!document.querySelector('#sheet .c-rules b')), tag + 'the glossary explains Salvage and the keyword is bold');
  check(await get(() => !document.querySelector('#sheet [data-play]').disabled), tag + 'the card is still playable without the bonus');
  await page.keyboard.press('Escape'); await wait(100);
  // a friendly minion dies: the Finch attacks the Anchor Pup (Guard)
  await watch();
  await run({ type: 'attack', source: st.mine[0][0], target: st.theirs[1][0] });
  hs = await handState();
  let log = await added();
  check(hs[0].on && hs[1].on && !hs[2].on && /Salvage active/.test(hs[0].label), tag + 'after a friendly death both Salvage cards are marked active');
  check(hs[0].border === 'solid' && hs[0].bg !== offBg, tag + 'the active marker looks different from the hollow one');
  check(log.some((c) => /kw-salvage\|Salvage ready/.test(c)), tag + '"Salvage ready" is announced: ' + log.filter((c) => /kw/.test(c)).join(' ; '));
  if (reduced) check(!log.some((c) => /^pt /.test(c)), tag + 'no particles');
  else check(log.filter((c) => /^pt /.test(c)).length >= 6, tag + 'fragments gather on the ready cards');
  if (!reduced) await shot('salvage-on');
  await get((iid) => document.querySelector(`#hand .card[data-iid="${iid}"]`).focus(), st.hand[0][0]);
  await page.keyboard.press('i'); await wait(150);
  check(await get(() => { const n = document.querySelector('#sheet .salv-note'); return !!n && n.classList.contains('on') && /is active/.test(n.textContent); }), tag + 'inspection says Salvage is active');
  if (!reduced) await shot('salvage-inspect');
  await page.keyboard.press('Escape'); await wait(100);
  // play Quay Scavenger: the cue, the Wicklings and the ledger line
  await watch();
  await run({ type: 'play', card: st.hand[0][0] });
  log = await added();
  st = await ids();
  check(st.mine.filter((m) => m[1] === 'WICK').length === 2 && st.mine.some((m) => m[1] === 'N25'), tag + 'Quay Scavenger brought two Wicklings: ' + JSON.stringify(st.mine.map((m) => m[1])));
  check(log.some((c) => /kw-salvage\|Salvage$/.test(c)), tag + 'the activation is named on the table');
  if (reduced) check(!log.some((c) => /^pt /.test(c)), tag + 'no activation particles');
  else check(log.filter((c) => /^pt common/.test(c)).length >= 8, tag + 'the activation gathers common fragments: ' + log.filter((c) => /^pt /.test(c)).length);
  check(await get(() => window.__wh.log.some((e) => /^Salvage: Quay Scavenger gets its bonus/.test(e.text))), tag + 'the ledger records the bonus');
  // Cinder Net with Salvage on: damage, then a draw
  const before = await get(() => window.__wh.state.players[0].hand.length);
  await run({ type: 'play', card: st.hand[0][0], target: st.theirs[0][0] });
  check(await get(() => window.__wh.state.players[0].hand.length) === before, tag + 'Cinder Net replaced itself with a draw');
  // next turn the marker is hollow again
  await fixture({ me: { hand: ['T13', 'N25'], board: ['N05'] }, opp: { board: [] } });
  await get(() => window.__wh.run({ type: 'end' }));
  await wait(400); await idle(); await wait(200);
  hs = await handState();
  check(hs.filter((x) => x.badge).length >= 2 && hs.every((x) => !x.on), tag + 'the marker is hollow again on the next turn');
  // an inactive play shows no activation
  await watch();
  st = await ids();
  const scav = st.hand.find((c) => c[1] === 'N25');
  await get(() => { const s = window.__wh.state; s.players[0].mana = 10; s.players[0].board = s.players[0].board.slice(0, 1); window.__wh.refresh(); });
  await run({ type: 'play', card: scav[0] });
  log = await added();
  check(!log.some((c) => /kw-salvage/.test(c)) && !(await get(() => window.__wh.state.players[0].board.some((m) => m.id === 'WICK'))), tag + 'no cue and no Wicklings when Salvage is off');
  await wait(600);
  check(await get(() => document.querySelectorAll('.pt, .pt-ripple').length) === 0, tag + 'effects clean up');
}
await table(false);
await page.close();
page = await open({ reduced: true });
await table(true);
await page.close();

// ---------- collection, filter, recipes ----------
page = await open();
await page.goto(base, { waitUntil: 'load' });
await get(() => { try { localStorage.clear(); } catch {} });
await page.reload({ waitUntil: 'load' });
const tap = async (sel) => { await page.waitForSelector(sel, { visible: true }); await get((s) => { const el = document.querySelector(s); el.scrollIntoView({ block: 'center' }); el.click(); }, sel); await wait(120); };
await tap('#btn-decks');
const rec = await get(() => [...document.querySelectorAll('#recipes .recipe-card')].map((c) => ({ name: c.querySelector('h3, .s-name, b')?.textContent || c.textContent.slice(0, 30), text: c.textContent, w: c.getBoundingClientRect().width })));
check(rec.length === 22 && rec.some((r) => /Ash Exchange/.test(r.text)) && rec.some((r) => /Wrecklight Watch/.test(r.text)), 'twenty-two recipes with both Salvage lists: ' + rec.length);
check(rec.every((r) => r.w <= +W), 'recipe cards fit the screen');
check(await get(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no sideways scroll on the deck shelf');
await get(() => [...document.querySelectorAll('#recipes .recipe-card')].find((c) => /Wrecklight Watch/.test(c.textContent)).scrollIntoView({ block: 'center' }));
await shot('recipes');
// copy and edit Wrecklight Watch
await get(() => [...document.querySelectorAll('#recipes .recipe-card')].find((c) => /Wrecklight Watch/.test(c.textContent)).querySelector('[data-a="edit"]').click());
await wait(300);
check(await get(() => document.body.dataset.screen === 'editor'), 'Copy and edit opens the editor');
check(await get(() => document.querySelectorAll('.tile').length) === 50, 'Oru sees 31 commons + 19 Tide cards: ' + await get(() => document.querySelectorAll('.tile').length));
const arts = await get(() => ['N25', 'T13'].map((id) => { const t = document.querySelector(`.tile[data-id="${id}"]`); const svg = t && t.querySelector('svg'); return { id, ok: !!svg, len: svg ? svg.innerHTML.length : 0, rules: t ? t.querySelector('.c-rules').innerHTML : '' }; }));
check(arts.every((a) => a.ok && a.len > 1500 && /<b>Salvage<\/b>/.test(a.rules)) && arts[0].len !== arts[1].len, 'the new cards have their own art and a bold keyword: ' + JSON.stringify(arts.map((a) => a.len)));
check(await get(() => /Salvage plan/.test(document.getElementById('ed-advice-body').textContent)), 'deck advice names the Salvage plan');
// keyword filter
const hasFilter = await get(() => { const b = [...document.querySelectorAll('#editor button, #editor label')].find((x) => x.textContent.trim() === 'Salvage'); return !!b; });
check(hasFilter, 'the keyword filter lists Salvage');
await get(() => { const i = document.getElementById('ed-search'); i.value = 'salvage'; i.dispatchEvent(new Event('input', { bubbles: true })); });
await wait(250);
const found = await get(() => [...document.querySelectorAll('.tile')].filter((t) => t.offsetParent).map((t) => t.dataset.id).sort());
check(JSON.stringify(found) === JSON.stringify(['N25', 'T13']), 'searching "salvage" finds the crew\'s Salvage cards: ' + JSON.stringify(found));
await shot('collection-salvage');
await tap('.tile[data-id="T13"] .tile-card');
check(await get(() => /Salvage/.test(document.querySelector('#sheet .gloss').textContent) && /died earlier this turn/.test(document.querySelector('#sheet .gloss').textContent)), 'the collection sheet explains Salvage');
check(await get(() => { const c = document.querySelector('#sheet .card'); const r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && c.querySelector('.c-rules span').scrollHeight <= c.querySelector('.c-rules').clientHeight + 2; }), 'the full card fits and its rules text is not clipped');
await shot('card-T13');
notes.recipes = rec.length;

await browser.close();
console.log(JSON.stringify({ viewport: `${W}x${H}`, notes, problems }, null, 2));
process.exit(problems.length ? 1 : 0);
