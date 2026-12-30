// Iteration 6 checks in a real browser: first-game tips, the How to Play sheet, keyword cues
// (Guard, Surge, Arrival, Last Light, temporary buffs, mana spent, fatigue), the closing beat with
// match statistics and the stored record, End Turn labelling, and pick-up play with a mouse on the
// wide layout.
//   python3 -m http.server 8765 --bind 127.0.0.1 &
//   NODE_PATH=/path/to/node_modules node tests/feel-browser.mjs [baseUrl] [width] [height] [shotDir]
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

async function newMatch(speed = 2, clear = true) {
  await page.goto(`${base}?speed=${speed}&seed=5`, { waitUntil: 'load' });
  if (clear) { await get(() => { try { localStorage.clear(); } catch {} }); await page.reload({ waitUntil: 'load' }); }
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
      p.maxMana = 10; p.mana = c.mana ?? 10; p.bonus = 0; p.powerUsed = c.powerUsed ?? false;
      p.board = (c.board || []).map(mk);
      p.hand = (c.hand || []).map((id) => ({ iid: 'c' + s.nextId++, id }));
      if (c.deck) p.deck = c.deck.map((id) => ({ iid: 'c' + s.nextId++, id }));
      Object.assign(p.hero, c.hero || {});
    });
    window.__wh.refresh();
  }, cfg);
  await wait(250);
}
async function watchFx() {
  await get(() => {
    window.__seen = new Set();
    const note = (n) => { if (n.nodeType === 1) { for (const c of n.classList) window.__seen.add(c); for (const k of n.querySelectorAll('[class]')) for (const c of k.classList) window.__seen.add('in:' + c); } };
    window.__obs?.disconnect();
    window.__obs = new MutationObserver((list) => { for (const m of list) { m.addedNodes.forEach(note); if (m.type === 'attributes') for (const c of m.target.classList) window.__seen.add('cls:' + c); } });
    window.__obs.observe(document.getElementById('fx'), { childList: true, subtree: true });
    window.__obs.observe(document.getElementById('battle'), { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  });
}
const seen = () => get(() => [...window.__seen]);
const run = async (a) => { const ok = await get((a) => window.__wh.run(a), a); await idle().catch(() => {}); return ok; };
const ids = () => get(() => ({ hand: window.__wh.state.players[0].hand.map((c) => [c.iid, c.id]), mine: window.__wh.state.players[0].board.map((m) => [m.iid, m.id]), theirs: window.__wh.state.players[1].board.map((m) => [m.iid, m.id]) }));
const inHand = async (id) => (await ids()).hand.find((c) => c[1] === id)[0];
const tip = () => get(() => ({ key: window.__wh.tip, text: (document.querySelector('#status .coach') || {}).textContent || '' }));
const coach = () => get(() => ({ ...window.__wh.lib.settings.coach }));

// ---------- 1. home: How to Play ----------
await page.goto(base, { waitUntil: 'load' });
await get(() => { try { localStorage.clear(); } catch {} });
await page.reload({ waitUntil: 'load' });
{
  const home = await get(() => {
    const b = document.getElementById('btn-help').getBoundingClientRect();
    return { h: b.height, inView: b.top >= 0 && b.bottom <= innerHeight + 0.5, text: document.getElementById('btn-help').textContent, record: document.getElementById('home-record').hidden, scroll: document.documentElement.scrollHeight > innerHeight };
  });
  check(home.h >= 44 && home.inView && home.text === 'How to play', 'home help button: ' + JSON.stringify(home));
  check(home.record, 'no record is shown before any duel');
  check(!home.scroll, 'home scrolls with the help button');
  await page.click('#btn-help');
  await wait(300);
  const help = await get(() => {
    const sheet = document.getElementById('sheet').getBoundingClientRect(), ok = document.querySelector('.help [data-close]').getBoundingClientRect();
    return { steps: document.querySelectorAll('.help-steps li').length, kw: document.querySelectorAll('.help .gloss li').length, keys: document.querySelectorAll('.help-keys div').length,
      fits: sheet.top >= -0.5 && sheet.bottom <= innerHeight + 0.5, okVisible: ok.bottom <= innerHeight + 0.5 && ok.height >= 44, page: document.documentElement.scrollHeight > innerHeight };
  });
  notes.help = help;
  check(help.steps === 5 && help.kw === 13 && help.keys === 3, 'help content: ' + JSON.stringify(help));
  check(help.fits && help.okVisible && !help.page, 'help sheet stays on screen with its button reachable: ' + JSON.stringify(help));
  await shot('help');
  await page.click('.help [data-close]');
  check(await page.$eval('#overlay', (o) => o.hidden), 'Got it closes the help sheet');
}

// ---------- 2. first-game tips ----------
await newMatch();
{
  const first = await tip();
  check(first.key && first.text.startsWith('Tip'), 'the first turn carries a tip: ' + JSON.stringify(first));
  const fit = await get(() => {
    const s = document.getElementById('status').getBoundingClientRect(), r = document.getElementById('ribbon').getBoundingClientRect(), e = document.getElementById('btn-end').getBoundingClientRect();
    const rows = [...document.querySelectorAll('.row')].map((x) => x.getBoundingClientRect());
    return { inRibbon: s.top >= r.top - 0.5 && s.bottom <= r.bottom + 0.5, wide: s.width <= r.width + 0.5, end: e.bottom <= innerHeight + 0.5 && e.right <= innerWidth + 0.5 && e.height >= 44,
      rowsClear: rows.every((x) => x.bottom <= r.top + 0.5 || x.top >= r.bottom - 0.5), scroll: document.documentElement.scrollHeight > innerHeight };
  });
  check(fit.inRibbon && fit.wide && fit.end && fit.rowsClear && !fit.scroll, 'the tip fits inside the ribbon and moves nothing off screen: ' + JSON.stringify(fit));
  await shot('tip');

  // each tip appears in its position and is retired by doing the thing once
  await fixture({ me: { hand: ['N05'], board: [] }, opp: { board: [] } });
  check((await tip()).key === 'play', 'affordable card: play tip, got ' + JSON.stringify(await tip()));
  await run({ type: 'play', card: await inHand('N05'), slot: 0 });
  check((await coach()).play === true, 'playing a card retires the play tip');
  check((await tip()).key === 'rest', 'a fresh minion: rest tip, got ' + JSON.stringify(await tip()));

  await fixture({ me: { hand: [], board: ['N05'], mana: 0 }, opp: { board: ['N05', 'N01'] } });
  check((await tip()).key === 'guard', 'ready attacker facing a Guard: guard tip, got ' + JSON.stringify(await tip()));
  let b = await ids();
  // through the table itself: selecting the attacker must not lose the tip that is being followed
  await get((id) => document.querySelector(`.token[data-id="${id}"]`).click(), b.mine[0][0]);
  check(await get(() => window.__wh.sel && window.__wh.sel.kind) === 'attack' && !(await tip()).text, 'while aiming, the ribbon shows the aiming hint instead of the tip');
  await get((id) => document.querySelector(`.token[data-id="${id}"]`).click(), b.theirs.find((m) => m[1] === 'N01')[0]);
  await idle();
  let c = await coach();
  check(c.guard && c.attack, 'attacking the Guard retires both attack tips: ' + JSON.stringify(c));

  await fixture({ me: { hand: [], board: [], mana: 2 }, opp: { board: ['N05'] } });
  check((await tip()).key === 'power', 'only the power is affordable: power tip, got ' + JSON.stringify(await tip()));
  b = await ids();
  await run({ type: 'power', target: b.theirs[0][0] });
  check((await coach()).power === true, 'using the power retires its tip');

  await fixture({ me: { hand: [], board: [['N05', { sleeping: true }]], mana: 0, powerUsed: true }, opp: { board: [] } });
  check((await tip()).key === 'rest', 'resting minion: rest tip, got ' + JSON.stringify(await tip()));
  await run({ type: 'end' });
  check((await coach()).rest === true, 'ending the turn it was shown on retires the rest tip');

  await fixture({ me: { hand: [], board: [], mana: 0 }, opp: { board: [] } });
  check((await tip()).key === 'end', 'nothing to do: End Turn tip, got ' + JSON.stringify(await tip()));
  check(await page.$eval('#btn-end', (e) => e.classList.contains('nudge')), 'End Turn is highlighted when nothing else is possible');
  await run({ type: 'end' });
  c = await coach();
  check(c.done === true, 'all six learned: guidance is finished: ' + JSON.stringify(c));
  check((await tip()).key === null && !(await tip()).text, 'no tip once guidance is finished');
  const stored = await get(() => JSON.parse(localStorage.getItem('windharbor.settings.v1')).coach);
  check(stored && stored.done === true, 'finished guidance is stored: ' + JSON.stringify(stored));

  // the help sheet can bring the tips back
  await page.click('#btn-menu'); await page.click('[data-a="help"]'); await wait(200);
  check(!!(await page.$('.help')), 'Menu opens How to Play during a duel');
  await page.click('.help [data-tips]');
  await page.click('.help [data-close]');
  await fixture({ me: { hand: ['N05'], board: [] }, opp: { board: [] } });
  check((await tip()).key === 'play', 'tips return after "Show the tips again"');
}

// ---------- 3. End Turn says whose turn it is ----------
{
  await fixture({ me: { hand: [], board: [] }, opp: { board: [], hand: [] } });
  check(await page.$eval('#btn-end', (e) => e.textContent) === 'End Turn', 'End Turn label on my turn');
  const labels = await get(async () => {
    const out = new Set();
    const done = window.__wh.run({ type: 'end' });
    const t0 = performance.now();
    while (performance.now() - t0 < 20000 && !(window.__wh.state.active === 0 && !window.__wh.busy)) { const e = document.getElementById('btn-end'); out.add(e.textContent + (e.disabled ? ':off' : ':on')); await new Promise((r) => setTimeout(r, 30)); }
    await done;
    return [...out];
  });
  await idle();
  check(labels.includes('Enemy turn:off'), 'End Turn reads "Enemy turn" and is disabled while the opponent plays: ' + labels.join(' | '));
  check(await page.$eval('#btn-end', (e) => e.textContent + e.disabled) === 'End Turnfalse', 'End Turn returns with my turn');
}

// ---------- 4. keyword cues ----------
const CUES = {
  me: { mana: 16, board: ['N05'], hand: ['N02', 'K03', 'K02', 'N10', 'K12'], deck: ['N05', 'N05', 'N05'], hero: { hp: 20 } },
  opp: { board: ['N01', ['N09', { hp: 1 }]], hand: [], deck: ['N05', 'N05', 'N05'], hero: { hp: 30, armor: 0 } },
};
async function cues(label) {
  await fixture(CUES);
  await watchFx();
  let b = await ids();
  const mine = b.mine[0][0], guard = b.theirs[0][0], gull = b.theirs[1][0];
  // an attack aimed past a Guard is refused, and the Guard steps forward to say why
  const spent = await get(() => window.__wh.actions.length);
  await get((id) => document.querySelector(`.token[data-id="${id}"]`).click(), mine);
  await get(() => document.querySelector('#battle [data-id="h1"]').click());
  await wait(200);
  const refusal = await get(() => ({ toast: document.getElementById('toast').textContent, pops: [...document.querySelectorAll('#fx .pop.kw-guard')].length, acts: window.__wh.actions.length }));
  if (label === 'cues') await shot('guard-refused');
  await page.keyboard.press('Escape');
  // Surge lands with speed lines and its name; the mana spent is named beside the crystals
  await run({ type: 'play', card: await inHand('N02'), slot: 1 });
  // Arrival is named as it fires
  const p = run({ type: 'play', card: await inHand('K03'), slot: 2 });
  await wait(label === 'cues' ? 420 : 60); if (label === 'cues') await shot('arrival');
  await p;
  // a buff that ends with the turn looks different from a lasting one, and stays marked on the unit
  await run({ type: 'play', card: await inHand('K02'), target: mine });
  const stoked = await get((id) => { const t = document.querySelector(`.token[data-id="${id}"]`); return { cls: t.classList.contains('stoked'), mark: getComputedStyle(t.querySelector('.t-atk'), '::after').content, label: t.getAttribute('aria-label') }; }, mine);
  if (label === 'cues') await shot('stoked');
  // a Guard taking the blow shows its plate
  await run({ type: 'attack', source: mine, target: guard });
  // Last Light is named where the unit fell
  await run({ type: 'power', target: gull });
  // a Guard landing shows its plate too
  await run({ type: 'play', card: await inHand('N10'), slot: 0 });
  // a big spell washes the table in the crew's light
  await run({ type: 'play', card: await inHand('K12'), target: 'h1' });
  const classes = await seen();
  const left = await get(() => new Promise((r) => setTimeout(() => r(document.getElementById('fx').children.length), 2600)));
  return { refusal, spent, stoked, classes, left };
}
{
  const r = await cues('cues');
  notes.cues = { refusal: r.refusal, stoked: r.stoked, leftover: r.left };
  check(/Guard/.test(r.refusal.toast) && r.refusal.pops >= 1 && r.refusal.acts === r.spent, 'refused attack names the Guard on the board and spends nothing: ' + JSON.stringify(r.refusal));
  for (const c of ['kw-guard', 'cls:ward', 'kw-surge', 'streak', 'kw-arrival', 'cls:calls', 'temp', 'cls:stoke', 'cls:stoked', 'kw-lastLight', 'manaspent', 'cls:drain', 'cls:on', 'cls:kiln']) {
    check(r.classes.includes(c), `cues: expected "${c}"`);
  }
  check(r.stoked.cls && r.stoked.mark.includes('▲'), 'a temporary buff stays marked on the unit with a shape, not colour alone: ' + JSON.stringify(r.stoked));
  check(r.left === 0, 'effects layer is empty after the cues: ' + r.left);
  // the mark is gone when the turn ends
  await run({ type: 'end' });
  check(await get(() => document.querySelectorAll('.token.stoked').length) === 0, 'the temporary mark is cleared at end of turn');
}
// fatigue has its own cue
{
  await fixture({ me: { hand: [], board: [], deck: [] }, opp: { board: [], hand: [], deck: [], hero: { hp: 30, armor: 1 } } });
  await watchFx();
  await run({ type: 'end' });
  const c = await seen();
  check(c.includes('fatigue') && c.includes('ash'), 'fatigue: named on the deck with its own projectile: ' + c.filter((x) => !x.includes(':')).join(','));
  check(await get(() => window.__wh.log.some((e) => /fatigue deals 1/.test(e.text))), 'fatigue is in the ledger');
}

// ---------- 5. the closing beat, statistics and the record ----------
{
  await fixture({ me: { hand: [], board: [], mana: 10 }, opp: { board: [], hand: [], hero: { hp: 1, armor: 0 } } });
  await watchFx();
  const before = await get(() => ({ stats: JSON.parse(JSON.stringify(window.__wh.stats)), rec: { ...window.__wh.lib.settings.record } }));
  const t0 = Date.now();
  get(() => { window.__wh.run({ type: 'power', target: 'h1' }); });
  await page.waitForSelector('.result', { timeout: 20000 });
  notes.endMs = Date.now() - t0;
  await wait(700);
  const c = await seen();
  check(c.includes('endcard') && c.includes('win') && c.includes('beacon'), 'the duel closes with its own banner and the beacon: ' + c.filter((x) => !x.includes(':')).join(','));
  check(notes.endMs < 4000, `the result sheet follows within 4 s (${notes.endMs} ms at double speed)`);
  const res = await get(() => {
    const cells = [...document.querySelectorAll('.r-stats tbody tr')].map((tr) => [+tr.children[0].textContent, tr.children[1].textContent, +tr.children[2].textContent]);
    const sheet = document.getElementById('sheet'), rm = document.querySelector('[data-a="rematch"]').getBoundingClientRect();
    return { title: document.querySelector('.result h2').textContent, cells, stats: window.__wh.stats, rec: { ...window.__wh.lib.settings.record }, stored: JSON.parse(localStorage.getItem('windharbor.settings.v1')).record,
      meta: document.querySelector('.r-meta').textContent, recText: document.querySelector('.r-record').textContent, leads: document.querySelectorAll('.r-stats td.lead').length,
      sheetFits: sheet.getBoundingClientRect().bottom <= innerHeight + 0.5, scrolls: sheet.scrollHeight > sheet.clientHeight + 1, rematch: rm.height, rematchSeen: rm.top >= 0 && rm.bottom <= innerHeight + 0.5, page: document.documentElement.scrollHeight > innerHeight };
  });
  notes.result = { cells: res.cells, meta: res.meta, scrollsInside: res.scrolls };
  check(res.title === 'Victory', 'result title: ' + res.title);
  const want = ['face', 'kills', 'played', 'mended', 'best'].map((k) => [res.stats[0][k], res.stats[1][k]]);
  check(res.cells.length === 5 && res.cells.every((r, i) => r[0] === want[i][0] && r[2] === want[i][1]), 'the table shows the counted numbers: ' + JSON.stringify(res.cells) + ' vs ' + JSON.stringify(want));
  check(res.stats[0].face === before.stats[0].face + 1, 'the last point of damage was counted: ' + before.stats[0].face + ' -> ' + res.stats[0].face);
  check(res.rec.w === before.rec.w + 1 && res.stored.w === res.rec.w && res.recText.includes(`${res.rec.w}–${res.rec.l}`), 'the win is added to the stored record: ' + JSON.stringify([before.rec, res.rec, res.stored, res.recText]));
  check(/turns · \d+:\d\d · Health/.test(res.meta), 'turns, time and final health: ' + res.meta);
  check(res.sheetFits && !res.page && res.rematch >= 44 && res.rematchSeen, 'result sheet stays on screen with Rematch in reach without scrolling: ' + JSON.stringify({ fits: res.sheetFits, page: res.page, rematch: res.rematch, seen: res.rematchSeen }));
  await shot('result');
  // reviewing the ledger and coming back does not count the duel twice
  await page.click('[data-a="review"]'); await page.click('.ledger [data-close]');
  check(await get(() => window.__wh.lib.settings.record.w) === res.rec.w, 'returning from the ledger does not count the duel again');
  // a rematch starts the numbers from zero
  await page.click('[data-a="rematch"]');
  await page.waitForSelector('.mull');
  check(await get(() => window.__wh.stats.every((s) => Object.values(s).every((n) => n === 0))), 'rematch resets the statistics');
  await page.click('[data-ok]'); await idle();
  // conceding counts as a loss; home shows the record and it survives a reload
  await page.click('#btn-menu'); await page.click('[data-a="concede"]'); await page.click('[data-yes]');
  await page.waitForSelector('.result', { timeout: 20000 });
  check(await page.$eval('.result h2', (h) => h.textContent) === 'Defeat', 'concession is a defeat');
  await page.click('[data-a="home"]');
  const home = await get(() => ({ text: document.getElementById('home-record').textContent, hidden: document.getElementById('home-record').hidden, rec: window.__wh.lib.settings.record }));
  check(!home.hidden && home.text === `Record ${home.rec.w}–${home.rec.l}` && home.rec.l >= 1, 'home shows the record: ' + JSON.stringify(home));
  await page.reload({ waitUntil: 'load' });
  check(await page.$eval('#home-record', (e) => e.textContent) === home.text, 'the record survives a reload');
  await shot('home-record');
}

// ---------- 6. pick-up play with a mouse on the wide layout ----------
const wide = await get(() => matchMedia('(min-width: 1100px) and (min-height: 620px)').matches);
if (wide && !TOUCH) {
  await newMatch();
  const sel = () => get(() => window.__wh.sel);
  const acts = () => get(() => window.__wh.actions.length);
  const sheet = () => page.$eval('#overlay', (o) => !o.hidden);
  const card = (iid) => `.card.in-hand[data-iid="${iid}"]`;
  await fixture({ me: { mana: 9, board: [], hand: ['N13', 'N05', 'N08', 'N24'] }, opp: { board: ['N05'] } });
  let n = await acts();
  // an untargeted spell: click to pick up, click the board to cast
  const lens = await inHand('N13');
  await page.click(card(lens));
  let s = await sel();
  check(s && s.mode === 'cast' && s.card === lens && !(await sheet()), 'click picks an untargeted spell up without a sheet: ' + JSON.stringify(s));
  check(await get(() => document.getElementById('battle').classList.contains('casting') && /click the board/.test(document.getElementById('status').textContent) && !document.getElementById('btn-cancel').hidden), 'the board is offered as the place to play it, with Cancel');
  check(!!(await page.$('#rail-inspect .card.full')), 'the rail shows the picked card in full');
  await shot('picked-up');
  await page.click(card(lens));
  check(!(await sel()) && await acts() === n, 'a second click puts it back');
  await page.click(card(lens));
  await page.click('#btn-menu'); await page.keyboard.press('Escape');
  await page.click(card(lens));
  await page.keyboard.press('Escape');
  check(!(await sel()) && await acts() === n, 'Escape puts it back and nothing is spent');
  await page.click(card(lens));
  await page.click('#ribbon');
  await idle();
  check(await acts() === n + 1 && (await get(() => window.__wh.actions.at(-1))).card === lens, 'a click on the board casts it');
  // a minion onto an empty row, then one beside it through a gap
  n = await acts();
  const beetle = await inHand('N05');
  await page.click(card(beetle));
  s = await sel();
  check(s && s.mode === 'cast', 'a minion for an empty row is picked up: ' + JSON.stringify(s));
  await page.click('#row-0');
  await idle();
  check(await acts() === n + 1 && (await ids()).mine.length === 1, 'a click on the row deploys it');
  // a card that cannot be afforded says why and opens nothing
  const roc = await inHand('N24');
  await page.click(card(roc));
  await wait(120);
  check(!(await sel()) && !(await sheet()) && /mana/i.test(await page.$eval('#toast', (t) => t.textContent)), 'an unaffordable card explains itself without a sheet');
  // a targeted spell: click, then click the target
  n = await acts();
  const needle = await inHand('N08');
  await page.click(card(needle));
  s = await sel();
  check(s && s.mode === 'target' && !(await sheet()), 'a targeted spell goes straight to aiming: ' + JSON.stringify(s));
  const foe = (await ids()).theirs[0][0];
  await page.click(`.token[data-id="${foe}"]`);
  await idle();
  check(await acts() === n + 1 && (await get(() => window.__wh.actions.at(-1))).target === foe, 'the next click on a target casts it');
  // the keyboard still opens the full sheet
  await fixture({ me: { mana: 5, board: [], hand: ['N05'] }, opp: { board: [] } });
  await page.focus(card(await inHand('N05')));
  await page.keyboard.press('Enter');
  check(!!(await page.$('.inspect')), 'Enter on a card still opens its sheet');
  await page.keyboard.press('Escape');
} else notes.pickUp = 'not this layout';

// ---------- 7. reduced motion keeps the words and drops the travel ----------
await page.close();
page = await open({ reduced: true });
await newMatch(2);
{
  const r = await cues('reduced');
  for (const c of ['kw-guard', 'kw-surge', 'kw-arrival', 'kw-lastLight', 'manaspent', 'temp', 'cls:stoked']) check(r.classes.includes(c), `reduced motion keeps "${c}"`);
  for (const c of ['streak', 'bolt', 'spark', 'cls:on']) check(!r.classes.includes(c), `reduced motion should not show "${c}"`);
  check(/Guard/.test(r.refusal.toast), 'reduced motion: the refusal is still explained');
  await fixture({ me: { hand: [], board: [], mana: 10 }, opp: { board: [], hand: [], hero: { hp: 1, armor: 0 } } });
  get(() => { window.__wh.run({ type: 'power', target: 'h1' }); });
  await page.waitForSelector('.result', { timeout: 20000 });
  check(await get(() => document.querySelectorAll('.r-stats tbody tr').length) === 5, 'reduced motion: the result sheet has its numbers');
}

await browser.close();
console.log(JSON.stringify({ viewport: `${W}x${H}`, problems, notes }, null, 1));
process.exit(problems.length ? 1 : 0);
