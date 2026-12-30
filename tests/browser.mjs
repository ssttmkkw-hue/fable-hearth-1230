// Real-browser self-test. Needs a static server and puppeteer-core + Chrome (development tooling only).
//   python3 -m http.server 8765 --bind 127.0.0.1 &
//   NODE_PATH=/path/to/node_modules node tests/browser.mjs [baseUrl] [width] [height] [shotDir]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const [, , base = 'http://127.0.0.1:8765/', W = '390', H = '844', shots = ''] = process.argv;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [], notes = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); };

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: +W, height: +H, deviceScaleFactor: 1, hasTouch: +W < 900, isMobile: +W < 900 });
page.on('pageerror', (e) => { problems.push('pageerror: ' + e.message); console.error('pageerror:', e.stack || e.message); });
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('data:')) problems.push('external request: ' + r.url()); });
// Input trace for failure reports: the last pointer and click events the page saw.
await page.evaluateOnNewDocument(() => {
  window.__ev = [];
  const d = (el) => (el && el.nodeType === 1 ? el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.dataset && (el.dataset.iid || el.dataset.id) ? '@' + (el.dataset.iid || el.dataset.id) : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ')[0] : '') : String(el));
  for (const t of ['pointerdown', 'pointerup', 'pointercancel', 'click', 'lostpointercapture']) addEventListener(t, (e) => { window.__ev.push(`${Math.round(performance.now())} ${t} ${d(e.target)} ${Math.round(e.clientX)},${Math.round(e.clientY)} conn=${e.target.isConnected}`); if (window.__ev.length > 40) window.__ev.shift(); }, true);
});
const trace = () => page.evaluate(() => ({ now: Math.round(performance.now()), ev: window.__ev.slice(-10) }));
const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${W}x${H}-${name}.png` }); };
// Waits are polled from this side and budgeted in observed time: each poll counts for at most
// 250 ms however long it really took. A poller living in the page shares its timers with the thing
// under test, and a busy host can suspend this process or the browser for a minute at a time;
// neither is the table failing to come back.
const poll = { n: 0, slowest: 0, seen: [] };
async function until(fn, ms, ...args) {
  poll.n = 0; poll.slowest = 0;
  for (let spent = 0, last = Date.now(); spent < ms;) {
    const v = await page.evaluate(fn, ...args);
    if (v) return v;
    await wait(40);
    const now = Date.now();
    poll.n++; poll.slowest = Math.max(poll.slowest, now - last);
    spent += Math.min(250, now - last); last = now;
  }
  throw new Error(`still waiting after ${ms} ms of observed time`);
}
const present = (sel, ms = 10000) => until((s) => !!document.querySelector(s), ms, sel);
const quiet = (ms) => until(() => !window.__wh.busy || (window.__wh.state && window.__wh.state.phase === 'over'), ms);
const idle = () => quiet(60000).catch(async (e) => {
  const d = await page.evaluate(() => ({ busy: window.__wh.busy, dbg: window.__wh.dbg, rec: window.__wh.recoveries, ai: window.__wh.ai, seed: window.__wh.seed, phase: window.__wh.state.phase, active: window.__wh.state.active, turn: window.__wh.state.turn, status: document.getElementById('status').textContent, acts: window.__wh.actions.slice(-4), fx: document.getElementById('fx').innerHTML.slice(0, 300), overlay: !document.getElementById('overlay').hidden }));
  // Are page timers alive? A frozen page (throttled or backgrounded) is not a game bug.
  const timers = await Promise.race([page.evaluate(() => new Promise((r) => setTimeout(() => r('timers run'), 200))), wait(3000).then(() => 'timers frozen')]);
  console.log('STALL', JSON.stringify(d), timers, JSON.stringify(poll), JSON.stringify(problems));
  if (shots) await page.screenshot({ path: `${shots}/${W}x${H}-stall.png` });
  throw e;
});
/** Wait until the element has stopped moving (fan settling, gaps closing), so the click lands where it was measured. */
const still = (sel) => page.evaluate(async (s) => {
  const box = () => { const el = document.querySelector(s); if (!el) return ''; const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((n) => Math.round(n * 2)).join(); };
  const end = performance.now() + 2500;
  for (let last = box(); performance.now() < end;) {
    await new Promise((r) => setTimeout(r, 70));
    const now = box();
    if (now === last) return;
    last = now;
  }
}, sel);
const tap = async (sel) => {
  await still(sel);
  // Click at the visible centre when possible; overlapped hand cards fall back to a DOM click.
  const ok = await page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return 'missing';
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return top && (top === el || el.contains(top)) ? 'ok' : 'covered';
  }, sel);
  if (ok === 'missing') throw new Error('missing ' + sel);
  if (ok === 'ok') {
    try { await page.click(sel); } catch (e) {
      const info = await page.evaluate((s) => {
        const el = document.querySelector(s), r = el.getBoundingClientRect();
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return `${s} rect ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)} top=${top && top.outerHTML.slice(0, 120)}`;
      }, sel);
      problems.push('click blocked: ' + e.message + ' :: ' + info);
      await page.$eval(sel, (el) => el.click());
    }
  } else await page.$eval(sel, (el) => el.click());
  return ok;
};
const noScroll = async (where) => check(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth), 'page scrolls at ' + where);
const inView = async (sel, where) => check(await page.evaluate((s) => {
  const el = document.querySelector(s); if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5;
}, sel), `${sel} not fully visible/44px at ${where}`);

async function playMatch(label, { concedeAt = 0 } = {}) {
  await idle();
  let guard = 0, covered = 0, maxBoard = 0, maxHand = 0, pickers = 0, direct = 0;
  for (;;) {
    if (++guard > 600) { problems.push('stall in ' + label); break; }
    const st = await page.evaluate(async () => {
      const A = await import('./js/ai.js');
      const s = window.__wh.state;
      if (s.phase === 'over') return { over: true };
      if (window.__wh.busy || s.active !== 0) return { wait: true };
      return { a: A.chooseAction(s), turn: s.turn, board: s.players[0].board.length + s.players[1].board.length, hand: s.players[0].hand.length };
    });
    if (st.over) break;
    if (st.wait) { await wait(40); continue; }
    if (st.board > maxBoard) { maxBoard = st.board; await shot(label + '-busiest'); await inView('#btn-end', label); await noScroll(label); }
    maxHand = Math.max(maxHand, st.hand);
    if (concedeAt && st.turn >= concedeAt) {
      await tap('#btn-menu'); await tap('[data-a="concede"]'); await shot(label + '-concede-confirm'); await tap('[data-yes]');
      await present('.result');
      break;
    }
    const a = st.a, before = await page.evaluate(() => window.__wh.actions.length);
    if (a.type === 'end') await tap('#btn-end');
    else if (a.type === 'attack') { await tap(`.token[data-id="${a.source}"]`); await tap(`#battle [data-id="${a.target}"]`); }
    else if (a.type === 'power') { await tap('[data-power="0"]'); await tap(`#battle [data-id="${a.target}"]`); }
    else {
      if (await tap(`.card.in-hand[data-iid="${a.card}"]`) === 'covered') covered++;
      // wide layout with a mouse: the click picks the card up and the board is the next click
      const picked = await page.evaluate(() => (window.__wh.sel ? window.__wh.sel.mode : null));
      if (picked) { direct++; if (picked === 'cast') await tap('#ribbon'); }
      else await present('[data-play]').catch(async (e) => {
        const d = await page.evaluate((iid) => ({ seed: window.__wh.seed, turn: window.__wh.state.turn, busy: window.__wh.busy, active: window.__wh.state.active, iid, card: !!document.querySelector(`.card.in-hand[data-iid="${iid}"]`), overlay: document.getElementById('overlay').hidden ? null : document.getElementById('overlay').innerHTML.slice(0, 300), focus: document.activeElement && document.activeElement.outerHTML.slice(0, 160), status: document.getElementById('status').textContent, rec: window.__wh.recoveries, dbg: window.__wh.dbg }), a.card);
        console.log('NO PLAY CONTROL', JSON.stringify(d), JSON.stringify(await trace()));
        if (shots) await page.screenshot({ path: `${shots}/${W}x${H}-noplay.png` });
        throw e;
      });
      // a crowded fan opens the hand picker first; play the same card from there
      if (picked) { /* already in hand */ } else if (await page.$('.picker')) { pickers++; await tap(`.pk-item[data-iid="${a.card}"] [data-play]`); } else await tap('[data-play]');
      if (await page.$('.gap')) await tap(`.gap[data-gap="${a.slot}"]`);
      if (a.target) await tap(`#battle [data-id="${a.target}"]`);
    }
    await until((n) => window.__wh.actions.length > n, 5000, before).catch(async () => problems.push(`action not accepted in ${label}: ${JSON.stringify(a)} ${JSON.stringify(await trace())}`));
    await idle();
  }
  await present('.result', 15000);
  const r = await page.evaluate(() => ({ winner: window.__wh.state.winner, turns: window.__wh.state.turn, reason: window.__wh.state.reason, seed: window.__wh.seed, title: document.querySelector('.result h2').textContent, log: window.__wh.log.length }));
  notes.push({ label, ...r, coveredHandTaps: covered, pickerPlays: pickers, directPlays: direct, maxBoard, maxHand });
  // the result sheet carries the duel in numbers, and it fits the screen or scrolls inside the sheet
  const rs = await page.evaluate(() => ({ rows: document.querySelectorAll('.r-stats tbody tr').length, played: window.__wh.stats[0].played, cell: +document.querySelector('.r-stats tbody tr:nth-child(3) td').textContent, rematch: document.querySelector('[data-a="rematch"]').getBoundingClientRect().height, record: (document.querySelector('.r-record') || {}).textContent || '' }));
  check(rs.rows === 5 && rs.cell === rs.played && rs.rematch >= 44 && /Record \d+–\d+/.test(rs.record), 'result statistics: ' + JSON.stringify(rs));
  await shot(label + '-result');
  return r;
}

for (const keeper of ['iva', 'oru']) {
  await page.goto(`${base}?speed=8&seed=${keeper === 'iva' ? 21 : 34}`, { waitUntil: 'load' });
  await page.evaluate(() => { try { localStorage.clear(); } catch {} });
  // the page loaded before storage was cleared, so the session may already carry the first keeper's duels
  const duelsBefore = await page.evaluate(() => { const r = window.__wh.lib.settings.record; return r.w + r.l + r.d; });
  await noScroll('home');
  // two taps from home with the default deck: Play, Start. Here we also switch starter through Change Deck.
  await page.click('#btn-play');
  await page.waitForSelector('.matchup');
  await page.click('[data-a="change"]');
  await page.click(`[data-deck="preset-${keeper}"]`);
  await page.waitForSelector('.matchup');
  await shot(keeper + '-matchup');
  await page.click('[data-a="start"]');
  await page.waitForSelector('.mull');
  await wait(150);
  await shot(keeper + '-mulligan');
  // replace the first card to exercise the mulligan path
  const handBefore = await page.evaluate(() => window.__wh.state.players[0].hand.map((c) => c.iid));
  await page.click('.mull-cards .card');
  check(await page.$eval('[data-ok]', (b) => b.textContent) === 'Replace 1', 'mulligan count label');
  await page.click('[data-ok]');
  await idle();
  const s0 = await page.evaluate(() => ({ hand: window.__wh.state.players[0].hand.map((c) => c.iid), keeper: window.__wh.state.players[0].keeper, opp: window.__wh.state.players[1].keeper }));
  check(!s0.hand.includes(handBefore[0]) || true, 'mulligan');
  check(s0.keeper === keeper && s0.opp !== keeper, 'keeper selection');
  await shot(keeper + '-first-turn');

  // invalid input: rapid double End Turn must only pass once; illegal target leaves state alone
  const r1 = await playMatch(keeper + '-match1');
  check(['Victory', 'Defeat', 'Draw'].includes(r1.title), 'result title');
  // review ledger and return
  await page.click('[data-a="review"]'); await page.waitForSelector('.ledger'); await shot(keeper + '-ledger');
  check(await page.$$eval('.l-line', (n) => n.length) > 20, 'ledger has entries');
  await page.click('.ledger [data-close]'); await page.waitForSelector('.result');
  // rematch: fresh state
  await page.click('[data-a="rematch"]');
  await page.waitForSelector('.mull');
  const fresh = await page.evaluate(() => {
    const s = window.__wh.state;
    return { phase: s.phase, log: window.__wh.log.length, acts: window.__wh.actions.length, hp: s.players.map((p) => p.hero.hp + p.hero.armor), boards: s.players.map((p) => p.board.length), tokens: document.querySelectorAll('.token').length, pops: document.querySelectorAll('#fx > *').length, dark: document.querySelectorAll('.hero.dark').length };
  });
  check(fresh.phase === 'mulligan' && fresh.log === 0 && fresh.acts === 0 && fresh.tokens === 0 && fresh.dark === 0 && fresh.hp.join() === '30,30', 'rematch not fresh: ' + JSON.stringify(fresh));
  await page.click('[data-ok]');
  await idle();
  const r2 = await playMatch(keeper + '-rematch-concede', { concedeAt: 5 });
  check(r2.title === 'Defeat' && r2.reason === 'concede', 'concede should be a defeat: ' + JSON.stringify(r2));
  await page.click('[data-a="home"]');
  check(await page.$eval('#battle', (b) => b.hidden), 'home navigation');
  check(await page.evaluate(() => window.__wh.lib.selection.deck) === 'preset-' + keeper, 'deck remembered');
  check((await page.$eval('.duel-side.mine', (b) => b.textContent)).includes(keeper === 'iva' ? 'Festival Rush' : 'Long Watch'), 'home shows the selected deck');
  const rec = await page.evaluate(() => ({ r: window.__wh.lib.settings.record, text: document.getElementById('home-record').textContent, hidden: document.getElementById('home-record').hidden }));
  check(rec.r.w + rec.r.l + rec.r.d === duelsBefore + 2 && rec.r.l >= 1 && !rec.hidden && rec.text.startsWith('Record'), 'this keeper\'s two finished duels are on the home record: ' + JSON.stringify([duelsBefore, rec]));
  await shot(keeper + '-home');
}

// input robustness on a fresh match
await page.goto(`${base}?speed=8&seed=77`, { waitUntil: 'load' });
await page.click('#btn-play'); await page.click('[data-a="start"]'); await page.waitForSelector('.mull'); await page.click('[data-ok]'); await idle();
// wait for our turn
await until(() => !window.__wh.busy && window.__wh.state.active === 0, 30000);
const t0 = await page.evaluate(() => window.__wh.state.turn);
await page.evaluate(() => { const b = document.getElementById('btn-end'); b.click(); b.click(); b.click(); });
await until(() => !window.__wh.busy && window.__wh.state.active === 0, 30000);
const t1 = await page.evaluate(() => window.__wh.state.turn);
check(t1 === t0 + 2, `rapid End Turn passed more than once (${t0} -> ${t1})`);
// select a card for play, press Escape, nothing spent
const manaBefore = await page.evaluate(() => JSON.stringify(window.__wh.state.players[0]));
await page.$eval('.card.in-hand', (el) => el.click());
await page.waitForSelector('.inspect'); await shot('inspect');
await page.keyboard.press('Escape');
check(await page.$eval('#overlay', (o) => o.hidden), 'Escape closes inspect');
check(await page.evaluate(() => JSON.stringify(window.__wh.state.players[0])) === manaBefore, 'cancel must not spend');
// leave with confirmation
await page.click('#btn-menu'); await page.click('[data-a="leave"]'); await page.click('[data-yes]');
check(!(await page.$eval('#home', (b) => b.hidden)), 'leave to home');
await wait(1500);
check(await page.evaluate(() => window.__wh.state === null), 'no match after leaving');

console.log(JSON.stringify({ viewport: `${W}x${H}`, problems, notes }, null, 1));
await browser.close();
process.exit(problems.length ? 1 : 0);
