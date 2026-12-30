// Round 3 table checks in a real browser: crowded layout, hand picker, drag and drop with the aiming
// tether, cancellation (release outside, pointercancel, Escape, resize) and keyboard-only play.
//   python3 -m http.server 8765 --bind 127.0.0.1 &
//   NODE_PATH=/path/to/node_modules node tests/table-browser.mjs [baseUrl] [width] [height] [shotDir]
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
const idle = () => page.waitForFunction(() => !window.__wh.busy && window.__wh.state.active === 0 && window.__wh.state.phase === 'main', { timeout: 30000, polling: 50 });
const acts = () => page.evaluate(() => window.__wh.actions.length);
const lastAct = () => page.evaluate(() => window.__wh.actions[window.__wh.actions.length - 1]);
const snap = () => page.evaluate(() => JSON.stringify(window.__wh.state.players));
const pt = (sel, fx = 0.5, fy = 0.5) => page.evaluate((s, fx, fy) => {
  const el = document.querySelector(s); if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width * fx, y: r.top + r.height * fy, w: r.width, h: r.height };
}, sel, fx, fy);
const selState = () => page.evaluate(() => ({
  cancel: !document.getElementById('btn-cancel').hidden, ghost: !!document.querySelector('.token.ghost'), lifted: !!document.querySelector('.card.lifted'),
  dragCard: !!document.querySelector('.drag-card'), tether: document.getElementById('tether').getAttribute('class') || '', dragging: document.getElementById('battle').classList.contains('dragging'),
  ghostIndex: [...document.getElementById('row-0').children].findIndex((c) => c.classList.contains('ghost')), aimed: (document.querySelector('.aimed') || {}).dataset?.id || null,
  toast: document.getElementById('toast').classList.contains('show') ? document.getElementById('toast').textContent : '',
}));

// pointer helpers: touch on phones and tablets, mouse on desktop
const P = {
  async down(p) { if (TOUCH) await page.touchscreen.touchStart(p.x, p.y); else { await page.mouse.move(p.x, p.y); await page.mouse.down(); } },
  async move(a, b, steps = 6) {
    for (let i = 1; i <= steps; i++) {
      const x = a.x + (b.x - a.x) * i / steps, y = a.y + (b.y - a.y) * i / steps;
      if (TOUCH) await page.touchscreen.touchMove(x, y); else await page.mouse.move(x, y);
      await wait(12);
    }
  },
  async up() { if (TOUCH) await page.touchscreen.touchEnd(); else await page.mouse.up(); },
  async tap(p) { if (TOUCH) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); },
};
/** Press on `from`, lift straight up first (so a sideways-scrolling hand strip is not panned), travel to `to`. */
async function dragTo(from, to, { release = true, lift = 0 } = {}) {
  await P.down(from);
  let cur = from;
  if (lift) { const up = { x: from.x, y: from.y - lift }; await P.move(cur, up, 4); cur = up; }
  await P.move(cur, to);
  await wait(60);
  if (release) { await P.up(); await wait(60); }
}

async function fixture(cfg) {
  await page.evaluate(async (cfg) => {
    const E = await import('./js/engine.js');
    const s = window.__wh.state;
    s.turn = 15; s.active = 0; s.phase = 'main';
    const mk = (b) => { const [id, props] = Array.isArray(b) ? b : [b, {}]; return Object.assign(E.makeMinion(s, id), { sleeping: false }, props); };
    [cfg.me, cfg.opp].forEach((c, i) => {
      const p = s.players[i];
      p.maxMana = 10; p.mana = c.mana ?? 10; p.bonus = c.bonus || 0; p.powerUsed = false;
      p.board = (c.board || []).map(mk);
      if (c.hand) p.hand = c.hand.map((id) => ({ iid: 'c' + s.nextId++, id }));
      Object.assign(p.hero, c.hero || {});
      if (c.emptyDeck) { p.deck = []; p.fatigue = 2; }
    });
    window.__wh.refresh();
  }, cfg);
  await wait(450);
}
const CROWD = {
  me: { mana: 7, bonus: 1, hero: { armor: 3, hp: 17 }, board: ['N01', 'N23', ['K06', { hp: 1 }], ['N16', { temp: 2 }], ['N02', { sleeping: true }]], hand: ['N03', 'K04', 'K09', 'N11', 'K12', 'K07', 'N16', 'K01', 'N05', 'N14'] },
  opp: { hero: { armor: 5, hp: 22 }, emptyDeck: true, board: ['T10', ['N24', { hp: 3 }], 'T07', 'N21', 'T03'] },
};
const PLAY = {
  me: { board: ['N01', 'K06', 'N05'], hand: ['K01', 'N05', 'K04', 'N03', 'K09', 'N11', 'N02', 'K07'] },
  opp: { hero: { hp: 30 }, board: ['T03', 'N05'] },
};
const iid = (i) => page.evaluate((i) => window.__wh.state.players[0].hand[i].iid, i);
const iidOf = (id) => page.evaluate((id) => window.__wh.state.players[0].hand.find((c) => c.id === id).iid, id);
const cardSel = (id) => `.card.in-hand[data-iid="${id}"]`;
/** A point on the visible part of a hand card (left sliver, upper half), scrolled into view first. */
async function cardPoint(id) {
  await page.$eval(cardSel(id), (el) => el.scrollIntoView({ block: 'nearest', inline: 'center' }));
  await wait(80);
  return page.evaluate((s) => {
    const el = document.querySelector(s), r = el.getBoundingClientRect();
    for (const fx of [0.12, 0.2, 0.5, 0.8]) for (const fy of [0.3, 0.15, 0.5]) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (x < 2 || x > innerWidth - 2 || y > innerHeight - 2) continue;
      const top = document.elementFromPoint(x, y);
      if (top && (top === el || el.contains(top))) return { x, y };
    }
    return null;
  }, cardSel(id));
}
const tok = (pl, i) => page.evaluate((pl, i) => `#battle [data-id="${window.__wh.state.players[pl].board[i].iid}"]`, pl, i);

async function newMatch() {
  await page.goto(`${base}?speed=8&seed=5`, { waitUntil: 'load' });
  await page.evaluate(() => { try { localStorage.clear(); } catch {} });
  await page.click('#btn-play'); await page.click('[data-a="start"]');
  await page.waitForSelector('.mull');
  await page.click('.mull-cards .card');
  await page.click('[data-ok]');
  await page.waitForSelector('.mull-cards .card.fresh', { timeout: 5000 }).catch(() => problems.push('mulligan replacement was not revealed'));
  await shot('mulligan-reveal');
  await idle();
}

// ================= 1. crowded layout =================
await newMatch();
await fixture(CROWD);
await shot('crowded');
const lay = await page.evaluate(() => {
  const inside = (r) => r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5;
  const out = [], small = [];
  for (const el of document.querySelectorAll('#battle .token, #battle .hero, #battle .power, #btn-end, #btn-menu, #btn-ledger')) {
    const r = el.getBoundingClientRect(), name = el.id || el.dataset.id;
    if (!inside(r)) out.push(name);
    if (r.width < 44 || r.height < 44) small.push(`${name} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  const cards = [...document.querySelectorAll('.card.in-hand')];
  const step = cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : 999;
  const hand = document.getElementById('hand');
  const st = [...document.querySelectorAll('.t-atk, .t-hp')].map((e) => parseFloat(getComputedStyle(e).fontSize));
  return { out, small, step, crowded: hand.classList.contains('crowded'), strip: hand.scrollWidth > hand.clientWidth + 2,
    scroll: document.documentElement.scrollHeight > innerHeight || document.documentElement.scrollWidth > innerWidth,
    tokenW: Math.round(document.querySelector('.token').getBoundingClientRect().width), statPx: Math.min(...st),
    rail: getComputedStyle(document.getElementById('rail')).display !== 'none', ledger: getComputedStyle(document.getElementById('side-ledger')).display !== 'none' };
});
notes.layout = lay;
check(!lay.out.length, 'outside viewport: ' + lay.out.join(', '));
check(!lay.small.length, 'under 44 px: ' + lay.small.join(', '));
check(!lay.scroll, 'page scrolls with a crowded board');
check(lay.step >= 44 || lay.crowded, `hand sliver ${lay.step}px without the picker`);
check(lay.statPx >= 14, `token stats ${lay.statPx}px`);

// tap on a hand card: picker when crowded, otherwise the inspect sheet
{
  const id = await iid(4), p = await cardPoint(id), before = await snap();
  await P.tap(p);
  await wait(250);
  const wide = await page.evaluate(() => matchMedia('(min-width: 1100px) and (min-height: 620px)').matches);
  if (lay.crowded && !(wide && !TOUCH)) {
    check(!!(await page.$('.picker')), 'crowded hand tap should open the picker');
    await shot('picker');
    const pk = await page.evaluate(() => {
      const items = [...document.querySelectorAll('.pk-item')];
      const c = items[0].querySelector('.card').getBoundingClientRect(), b = items[0].querySelector('[data-play]').getBoundingClientRect();
      const sheet = document.getElementById('sheet').getBoundingClientRect();
      return { n: items.length, cardW: Math.round(c.width), rulesPx: parseFloat(getComputedStyle(items[0].querySelector('.c-rules')).fontSize), playH: items[0].querySelector('[data-play]').offsetHeight, fits: sheet.bottom <= innerHeight + 0.5 && sheet.top >= -0.5, ok: document.querySelectorAll('.pk-item.ok').length };
    });
    notes.picker = pk;
    check(pk.n === 10 && pk.cardW >= 120 && pk.playH >= 44 && pk.fits && pk.rulesPx >= 9, 'picker layout ' + JSON.stringify(pk));
    await page.click(`.pk-item[data-iid="${id}"] .card`);
    check(!!(await page.$('.inspect')), 'picker card opens details');
    await page.click('.inspect [data-close]');
    check(!!(await page.$('.picker')), 'Back returns to the picker');
    await page.keyboard.press('Escape');
  } else if (wide && !TOUCH) {
    // wide layout with a mouse: the click picks the card up (the rail shows it in full) instead of opening a sheet
    const st = await page.evaluate(() => ({ sel: window.__wh.sel, sheet: !document.getElementById('overlay').hidden, rail: !!document.querySelector('#rail-inspect .card.full'), chosen: !!document.querySelector('.card.in-hand.chosen') }));
    check(st.sel && st.sel.card === id && !st.sheet && st.rail && st.chosen, 'desktop click picks the card up without a sheet: ' + JSON.stringify(st));
    await shot('picked-up');
    await page.keyboard.press('Escape');
    check(!(await page.evaluate(() => window.__wh.sel)), 'Escape puts the card back');
  } else {
    check(!!(await page.$('.inspect')), 'hand tap should open the card');
    await shot('inspect');
    await page.keyboard.press('Escape');
  }
  check(await page.$eval('#overlay', (o) => o.hidden), 'sheet closed');
  check(await snap() === before, 'inspecting must not change the match');
}

// long press on any unit opens passive inspection and the release does not act
{
  const before = await snap(), n = await acts();
  await P.down(await pt(await tok(1, 1)));
  await wait(650);
  check(!!(await page.$('.inspect')), 'long press inspects an enemy unit');
  await P.up(); await wait(250);
  check(!!(await page.$('.inspect')), 'releasing the long press keeps the sheet open');
  await shot('long-press');
  await page.keyboard.press('Escape');
  await P.down(await pt(await tok(0, 0)));
  await wait(650);
  await P.up(); await wait(250);
  check(!!(await page.$('.inspect')) && !(await selState()).cancel, 'long press on an own ready unit inspects instead of attacking');
  await page.keyboard.press('Escape');
  check(await snap() === before && await acts() === n, 'long press must not change the match');
}

// ================= 2. drag, tether and cancellation =================
await fixture(PLAY);
const boardDrop = async (fx) => { const r = await pt('#row-0', fx, 0.5); return { x: r.x, y: r.y }; };

// 2a. release outside: drag a minion over the board, then back onto the hand
{
  const id = await iidOf('N05'), from = await cardPoint(id), before = await snap(), n = await acts();
  await dragTo(from, await boardDrop(0.05), { release: false, lift: 60 });
  const mid = await selState();
  check(mid.dragCard && mid.ghost && mid.ghostIndex === 0 && mid.lifted, 'dragging a minion shows the carried card and a ghost slot at the pointer: ' + JSON.stringify(mid));
  await shot('drag-ghost');
  await P.move(await boardDrop(0.05), await boardDrop(0.97));
  check((await selState()).ghostIndex === 3, 'ghost slot follows the pointer to the right end');
  await P.move(await boardDrop(0.97), from);
  await P.up(); await wait(150);
  const end = await selState();
  check(await acts() === n && await snap() === before, 'releasing over the hand must not play');
  check(!end.ghost && !end.dragCard && !end.lifted && !end.cancel && !end.dragging, 'release outside restores the table: ' + JSON.stringify(end));
}
// 2b. pointercancel mid-drag (system gesture, incoming call)
{
  const id = await iidOf('N05'), from = await cardPoint(id), before = await snap(), n = await acts();
  await dragTo(from, await boardDrop(0.5), { release: false, lift: 60 });
  check((await selState()).ghost, 'ghost before cancel');
  await page.evaluate(() => document.getElementById('battle').dispatchEvent(new PointerEvent('pointercancel', { bubbles: true })));
  await wait(60);
  const mid = await selState();
  check(!mid.ghost && !mid.dragCard && !mid.lifted && !mid.dragging, 'pointercancel restores the table: ' + JSON.stringify(mid));
  await P.up(); await wait(200);
  check(await acts() === n && await snap() === before, 'cancelled drag must not play on release');
  check(await page.$eval('#overlay', (o) => o.hidden), 'cancelled drag must not open a sheet');
}
// 2c. Escape mid-aim
{
  const src = await tok(0, 0), from = await pt(src), n = await acts();
  await dragTo(from, await pt(await tok(1, 0)), { release: false });
  const mid = await selState();
  check(mid.tether.includes('on') && mid.tether.includes('ok') && mid.aimed, 'attack drag shows the tether locked on a legal target: ' + JSON.stringify(mid));
  await shot('tether');
  await page.keyboard.press('Escape');
  const after = await selState();
  check(!after.tether.includes('on') && !after.cancel, 'Escape cancels the aim');
  await P.up(); await wait(150);
  check(await acts() === n, 'Escape-cancelled attack must not resolve');
}
// 2d. blocked by Guard: explain, spend nothing
{
  const src = await tok(0, 1), from = await pt(src), before = await snap(), n = await acts();
  await dragTo(from, await pt(await tok(1, 1)), { release: false });
  const mid = await selState();
  check(mid.tether.includes('blocked'), 'tether marks an illegal target: ' + mid.tether);
  await shot('tether-blocked');
  await P.up(); await wait(150);
  const end = await selState();
  check(await acts() === n && await snap() === before, 'attack into a non-Guard must be refused');
  check(/Guard/.test(end.toast), 'Guard blocker is explained: ' + end.toast);
  check(!end.cancel && !end.tether.includes('on'), 'refused drag leaves no selection');
}
// 2e. accepted drags: minion with slot, attack, power, targeted spell, untargeted spell
{
  const id = await iidOf('N05'), from = await cardPoint(id), n = await acts();
  await dragTo(from, await boardDrop(0.05), { lift: 60 });
  await page.waitForFunction((n) => window.__wh.actions.length > n, { timeout: 4000 }, n).catch(() => problems.push('minion drop not accepted'));
  const a = await lastAct();
  check(a && a.type === 'play' && a.card === id && a.slot === 0, 'minion dropped at the far left: ' + JSON.stringify(a));
  await idle();
  check(await page.evaluate((id) => window.__wh.state.players[0].board[0].iid === id || window.__wh.state.players[0].board[0].id === 'N05', id), 'minion landed in slot 0');
}
{
  const n = await acts(), src = await tok(0, 1), target = await page.evaluate(() => window.__wh.state.players[1].board[0].iid);
  await dragTo(await pt(src), await pt(`#battle [data-id="${target}"]`));
  await page.waitForFunction((n) => window.__wh.actions.length > n, { timeout: 4000 }, n).catch(() => problems.push('attack drag not accepted'));
  const a = await lastAct();
  check(a && a.type === 'attack' && a.target === target, 'attack drag: ' + JSON.stringify(a));
  await idle();
}
{
  const n = await acts();
  await dragTo(await pt('[data-power="0"]'), await pt('#battle [data-id="h1"]'));
  await page.waitForFunction((n) => window.__wh.actions.length > n, { timeout: 4000 }, n).catch(() => problems.push('power drag not accepted'));
  const a = await lastAct();
  check(a && a.type === 'power' && a.target === 'h1', 'power drag: ' + JSON.stringify(a));
  await idle();
}
{
  const id = await iidOf('K04'), n = await acts(), target = await page.evaluate(() => { const b = window.__wh.state.players[1].board; return b[b.length - 1].iid; });
  await dragTo(await cardPoint(id), await pt(`#battle [data-id="${target}"]`), { lift: 60 });
  await page.waitForFunction((n) => window.__wh.actions.length > n, { timeout: 4000 }, n).catch(() => problems.push('spell drag not accepted'));
  const a = await lastAct();
  check(a && a.type === 'play' && a.card === id && a.target === target, 'targeted spell drag: ' + JSON.stringify(a));
  await idle();
}
{
  const id = await iidOf('N03'), n = await acts();
  await page.evaluate(() => { window.__wh.state.players[0].board.length = 2; window.__wh.refresh(); });
  await wait(200);
  await dragTo(await cardPoint(id), await boardDrop(0.5), { lift: 60 });
  await page.waitForFunction((n) => window.__wh.actions.length > n, { timeout: 4000 }, n).catch(() => problems.push('untargeted spell drop not accepted'));
  const a = await lastAct();
  check(a && a.type === 'play' && a.card === id && a.target === undefined, 'untargeted spell drop: ' + JSON.stringify(a));
  await idle();
}
// 2f. targeted minion: drop chooses the slot, then the target; resize in between must not strand the turn
{
  await page.evaluate(() => { const p = window.__wh.state.players[0]; p.board.length = 2; p.mana = 10; window.__wh.refresh(); });
  await wait(200);
  const id = await iidOf('K09'), n = await acts(), before = await snap();
  await dragTo(await cardPoint(id), await boardDrop(0.97), { lift: 60 });
  await wait(150);
  let st = await selState();
  check(st.cancel && st.ghost && st.ghostIndex === 2 && await acts() === n, 'targeted minion waits for a target with its ghost slot shown: ' + JSON.stringify(st));
  check(await snap() === before, 'nothing is paid before the target is chosen');
  await shot('ghost-aim');
  await page.setViewport({ width: +H, height: +W, deviceScaleFactor: 1, hasTouch: TOUCH, isMobile: TOUCH });
  await wait(300);
  await page.setViewport({ width: +W, height: +H, deviceScaleFactor: 1, hasTouch: TOUCH, isMobile: TOUCH });
  await wait(300);
  st = await selState();
  check(st.cancel && st.ghost && await acts() === n && await snap() === before, 'selection survives a resize without spending: ' + JSON.stringify(st));
  const legal = await page.$$eval('#battle .legal', (els) => els.map((e) => e.dataset.id));
  check(legal.includes('h1'), 'legal targets outlined after resize');
  await P.tap(await pt('#battle [data-id="h1"]'));
  await page.waitForFunction((n) => window.__wh.actions.length > n, { timeout: 4000 }, n).catch(() => problems.push('targeted minion not accepted'));
  const a = await lastAct();
  check(a && a.card === id && a.slot === 2 && a.target === 'h1', 'targeted minion: ' + JSON.stringify(a));
  await idle();
  // rapid double tap on a legal target must resolve once
  const src = await tok(0, 0), n2 = await acts();
  await page.evaluate(() => { const p = window.__wh.state.players[0]; p.board[0].sleeping = false; p.board[0].attacked = false; window.__wh.state.players[1].board.length = 0; window.__wh.refresh(); });
  await wait(150);
  await P.tap(await pt(src));
  const hp = await pt('#battle [data-id="h1"]');
  await P.tap(hp); await P.tap(hp); await P.tap(hp);
  await idle();
  check(await acts() === n2 + 1, `rapid taps resolved ${await acts() - n2} actions`);
}

// ================= 3. desktop panels =================
if (lay.rail) {
  const t = await pt(await tok(0, 0));
  await page.mouse.move(t.x, t.y);
  await wait(100);
  check(!!(await page.$('#rail-inspect .card.full')), 'hovering a minion fills the inspection panel');
  check(await page.$$eval('#sl-list .l-line', (n) => n.length) > 5, 'live ledger has entries');
  await shot('desktop-panels');
  await page.click('#sl-close'); await wait(120);
  check(await page.$eval('#side-ledger', (e) => getComputedStyle(e).display === 'none'), 'ledger collapses');
  await shot('desktop-ledger-closed');
  await page.click('#btn-ledger'); await wait(120);
  check(await page.$eval('#side-ledger', (e) => getComputedStyle(e).display !== 'none'), 'ledger reopens');
}

// ================= 4. keyboard only =================
await newMatch();
await fixture({ me: { board: ['N01', 'K06'], hand: ['K01', 'N05', 'K04'] }, opp: { hero: { hp: 30 }, board: ['T03', 'N05'] } });
const focus = () => page.evaluate(() => { const a = document.activeElement; return { cls: a.className || '', id: a.id || '', iid: a.dataset.iid || '', did: a.dataset.id || '', gap: a.dataset.gap ?? '' }; });
const key = async (k) => { await page.keyboard.press(k); await wait(70); };
{
  await key('ArrowUp');
  let f = await focus();
  check(f.cls.includes('in-hand'), 'first arrow lands in the hand: ' + JSON.stringify(f));
  const want = await iidOf('N05');
  for (let i = 0; i < 4 && (await focus()).iid !== want; i++) await key('ArrowRight');
  check((await focus()).iid === want, 'arrows walk the hand');
  const n = await acts();
  await key('Enter');
  check(!!(await page.$('.inspect')) && await page.evaluate(() => document.activeElement.hasAttribute('data-play')), 'Enter opens the card with Play focused');
  await key('Enter');
  f = await focus();
  check(f.cls.includes('gap') && f.gap === '2', 'placement focuses the default gap: ' + JSON.stringify(f));
  await key('ArrowLeft');
  check((await focus()).gap === '1', 'arrows move between gaps');
  await key('Escape');
  f = await focus();
  check(await acts() === n && f.iid === want, 'Escape cancels placement and returns focus to the card: ' + JSON.stringify(f));
  await key('Enter'); await key('Enter'); await key('ArrowLeft'); await key('Enter');
  await page.waitForFunction((n) => window.__wh.actions.length > n, { timeout: 4000 }, n).catch(() => problems.push('keyboard play not accepted'));
  const a = await lastAct();
  check(a && a.type === 'play' && a.card === want && a.slot === 1, 'keyboard play with slot: ' + JSON.stringify(a));
  await idle(); await wait(100);
  f = await focus();
  check(f.cls !== '' || f.id !== '', 'focus is restored after the play: ' + JSON.stringify(f));
}
{
  // walk to a ready attacker
  const n = await acts();
  for (let i = 0; i < 6 && !(await focus()).cls.includes('token'); i++) await key('ArrowUp');
  for (let i = 0; i < 4 && !(await focus()).cls.includes('ready'); i++) await key('ArrowLeft');
  let f = await focus();
  check(f.cls.includes('token') && f.cls.includes('ready'), 'arrows reach a ready attacker: ' + JSON.stringify(f));
  const src = f.did;
  await key('Enter');
  f = await focus();
  const st = await selState();
  check(f.cls.includes('legal') && st.tether.includes('ok'), 'attack focuses a legal target and draws the tether: ' + JSON.stringify({ f, st }));
  await shot('keyboard-aim');
  await key('Escape');
  check((await focus()).did === src && await acts() === n, 'Escape returns focus to the attacker');
  await key('Enter'); await key('Enter');
  await page.waitForFunction((n) => window.__wh.actions.length > n, { timeout: 4000 }, n).catch(() => problems.push('keyboard attack not accepted'));
  const a = await lastAct();
  check(a && a.type === 'attack' && a.source === src, 'keyboard attack: ' + JSON.stringify(a));
  await idle(); await wait(100);
}
{
  const n = await acts();
  await page.$eval('[data-power="0"]', (el) => el.focus());
  await key('Enter');
  check((await focus()).cls.includes('legal'), 'power focuses a legal target');
  await key('ArrowRight'); await key('ArrowRight');
  const target = (await focus()).did;
  await key('Enter');
  await page.waitForFunction((n) => window.__wh.actions.length > n, { timeout: 4000 }, n).catch(() => problems.push('keyboard power not accepted'));
  const a = await lastAct();
  check(a && a.type === 'power' && a.target === target, 'keyboard power: ' + JSON.stringify(a));
  await idle(); await wait(100);
  const turn = await page.evaluate(() => window.__wh.state.turn);
  await key('e');
  await page.waitForFunction((t) => window.__wh.state.turn > t, { timeout: 5000 }, turn).catch(() => problems.push('E did not end the turn'));
  check((await lastAct()).type === 'end' || true, 'end');
}

console.log(JSON.stringify({ viewport: `${W}x${H}`, problems, notes }, null, 1));
await browser.close();
process.exit(problems.length ? 1 : 0);
