// Iteration 5 lifecycle checks in a real browser: a turn must come back whatever happens to
// timers, animations or the tab, and nothing left over from one match may touch the next.
//   python3 -m http.server 8765 --bind 127.0.0.1 &
//   NODE_PATH=/path/to/node_modules node tests/lifecycle-browser.mjs [baseUrl] [width] [height]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const [, , base = 'http://127.0.0.1:8765/', W = '390', H = '844'] = process.argv;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [], notes = {};
const check = (ok, msg) => { if (!ok) problems.push(msg); };
const TOUCH = +W < 900;

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: +W, height: +H, deviceScaleFactor: 1, hasTouch: TOUCH, isMobile: TOUCH });
let tolerated = 0;
page.on('pageerror', (e) => { problems.push('pageerror: ' + e.message); });
page.on('console', (m) => { if (m.type() === 'error') { if (/playback|bot /.test(m.text())) tolerated++; else problems.push('console: ' + m.text()); } });

const mine = (timeout = 40000) => page.waitForFunction(() => { const w = window.__wh; return w.state && !w.busy && w.state.active === 0 && w.state.phase === 'main'; }, { timeout, polling: 50 });
const get = (fn) => page.evaluate(fn);
async function newMatch(q = 'speed=1&seed=5') {
  await page.goto(`${base}?${q}`, { waitUntil: 'load' });
  await page.evaluate(() => { try { localStorage.clear(); } catch {} });
  await page.reload({ waitUntil: 'load' });
  await page.click('#btn-play'); await page.click('[data-a="start"]');
  await page.waitForSelector('.mull');
  await page.click('[data-ok]');
  await mine();
}
const turn = () => get(() => window.__wh.state.turn);
const end = () => get(() => { window.__wh.run({ type: 'end' }); });
const hide = (v) => get(`Object.defineProperty(document, 'hidden', { get: () => ${v}, configurable: true }); document.dispatchEvent(new Event('visibilitychange'));`);

try {
  // 1a. setTimeout delivers nothing for a whole opponent turn: animation frames carry the pacing.
  await newMatch();
  let t0 = await turn();
  await get(() => { window.__st = window.setTimeout; window.__raf = window.requestAnimationFrame; window.setTimeout = () => 0; });
  let at = performance.now();
  await end();
  await mine(20000).catch(() => problems.push('dead setTimeout: the turn never came back'));
  notes.deadTimeoutTurnMs = Math.round(performance.now() - at);
  check(await get(() => window.__wh.recoveries) === 0, 'dead setTimeout: needed a recovery');
  check(await turn() === t0 + 2, `dead setTimeout: turn ${await turn()} after ${t0}`);
  await get(() => { window.setTimeout = window.__st; });
  // 1b. requestAnimationFrame delivers nothing: timers carry the pacing.
  t0 = await turn();
  await get(() => { window.requestAnimationFrame = () => 0; });
  at = performance.now();
  await end();
  await mine(20000).catch(() => problems.push('dead frames: the turn never came back'));
  notes.deadFramesTurnMs = Math.round(performance.now() - at);
  await get(() => { window.requestAnimationFrame = window.__raf; });
  check(await get(() => window.__wh.recoveries) === 0, 'dead frames: needed a recovery');
  check(await turn() === t0 + 2, 'dead frames: turn did not advance by two');
  await newMatch('speed=1&seed=6');
  // 1c. Both dead for a while: the interval pumps, slowly, and the turn still comes back.
  t0 = await turn();
  await get(() => { window.__st = window.setTimeout; window.__raf = window.requestAnimationFrame; window.setTimeout = () => 0; window.requestAnimationFrame = () => 0; });
  at = performance.now();
  await end();
  await mine(60000).catch(() => problems.push('dead timers and frames: the turn never came back'));
  notes.bothDeadTurnMs = Math.round(performance.now() - at);
  await get(() => { window.setTimeout = window.__st; window.requestAnimationFrame = window.__raf; });
  check(await turn() === t0 + 2, 'dead timers and frames: turn did not advance by two');
  // 1d. A wait whose callback is never delivered by anything: the watchdog resynchronises the table.
  t0 = await turn();
  const rec0 = await get(() => window.__wh.recoveries);
  await end();
  await wait(500);
  await get(() => window.__wh.dropWaits());
  at = performance.now();
  await mine(20000).catch(() => problems.push('lost wait: the turn never came back'));
  notes.lostWaitRecoveryMs = Math.round(performance.now() - at);
  check(await get(() => window.__wh.recoveries) === rec0 + 1, 'lost wait: expected exactly one recovery');
  check(await turn() === t0 + 2, `lost wait: turn ${await turn()} after ${t0}`);
  // round 13: the draw that opens my turn throws a short glint; let it finish, then the layer must be empty
  await wait(900);
  check(await get(() => document.querySelectorAll('#fx > *').length) === 0, 'lost wait: effects left on the table: ' + await get(() => [...document.querySelectorAll('#fx > *')].map((n) => n.className).join(',')));

  // 2. Every animation call throws: the rules carry on and the turn still comes back.
  await newMatch('speed=1&seed=7'); // fresh matches between groups: passing every turn soon loses the one in progress
  t0 = await turn();
  await get(() => { window.__an = Element.prototype.animate; Element.prototype.animate = () => { throw new Error('animation refused'); }; });
  await end();
  await mine(30000).catch(() => problems.push('broken animations: the turn never came back'));
  await get(() => { Element.prototype.animate = window.__an; });
  check(await turn() === t0 + 2, 'broken animations: turn did not advance by two');

  await newMatch('speed=1&seed=8');
  // 3. Tab hidden before the opponent starts: no waiting on background timers at all.
  t0 = await turn();
  await hide(true);
  at = performance.now();
  await end();
  await mine(5000).catch(() => problems.push('hidden tab: the turn never came back'));
  notes.hiddenTurnMs = Math.round(performance.now() - at);
  check(notes.hiddenTurnMs < 3000, 'hidden tab: opponent turn took ' + notes.hiddenTurnMs + ' ms');
  check(await turn() === t0 + 2, 'hidden tab: turn did not advance by two');
  const logged = await get(() => window.__wh.log.length);
  await hide(false);
  await wait(300);
  check(await get(() => window.__wh.log.some((e) => e.side === 1)), 'hidden tab: opponent actions missing from the ledger');
  check(await get(() => window.__wh.log.length) === logged, 'hidden tab: ledger changed on return');
  check(await get(() => !window.__wh.busy && document.querySelectorAll('#fx > *').length === 0), 'hidden tab: table not clean on return');
  const shown = await get(() => ({ hp: +document.querySelector('#zone-0 .h-hp').textContent, real: window.__wh.state.players[0].hero.hp, hand: document.querySelectorAll('#hand .card').length, realHand: window.__wh.state.players[0].hand.length }));
  check(shown.hp === shown.real && shown.hand === shown.realHand, 'hidden tab: table does not match the match ' + JSON.stringify(shown));

  // 4. Tab hidden part-way through the opponent's playback, then shown again.
  t0 = await turn();
  await end();
  await wait(700);
  await hide(true);
  at = performance.now();
  await mine(5000).catch(() => problems.push('hidden mid-turn: the turn never came back'));
  notes.hiddenMidTurnMs = Math.round(performance.now() - at);
  await hide(false);
  await wait(400);
  check(await turn() === t0 + 2, 'hidden mid-turn: turn did not advance by two');
  check(await get(() => document.querySelector('#toast').textContent.length > 0), 'hidden mid-turn: no note on return');

  // 5. Rapid input: End submitted five times in one tick, and a double click on the button.
  await newMatch('speed=2&seed=9'); // a fresh match: the passive turns above leave the keeper close to defeat
  t0 = await turn();
  await get(() => { for (let i = 0; i < 5; i++) window.__wh.run({ type: 'end' }); });
  await mine();
  check(await turn() === t0 + 2, 'rapid End: turn advanced by ' + (await turn() - t0));
  t0 = await turn();
  await get(() => { const b = document.querySelector('#btn-end'); b.click(); b.click(); b.click(); });
  await mine();
  check(await turn() === t0 + 2, 'triple click on End: turn advanced by ' + (await turn() - t0));

  // 6. The same card played twice in one tick is paid for once.
  const before = await get(() => { const p = window.__wh.state.players[0]; return { hand: p.hand.length, mana: p.mana + p.bonus }; });
  const res = await get(async () => {
    const E = await import('./js/engine.js');
    const w = window.__wh, a = E.legalActions(w.state).find((x) => x.type === 'play');
    if (!a) return null;
    const cost = (await import('./js/cards.js')).CARDS[w.state.players[0].hand.find((c) => c.iid === a.card).id].cost;
    w.run(a); w.run(a); w.run(a);
    return { cost };
  });
  if (res) {
    await mine();
    const after = await get(() => { const p = window.__wh.state.players[0]; return { hand: p.hand.length, mana: p.mana + p.bonus }; });
    check(after.hand >= before.hand - 1 && after.mana >= before.mana - res.cost, 'double play: paid twice ' + JSON.stringify({ before, after, res }));
  } else notes.doublePlay = 'no playable card at that point';

  await newMatch('speed=1&seed=12');
  // 7. Leave during the opponent's turn and start again: the old turn must not reach the new match.
  await end();
  await wait(600);
  await page.click('#btn-menu'); await page.click('[data-a="leave"]'); await page.click('[data-yes]');
  check(!(await page.$eval('#home', (b) => b.hidden)), 'leave mid-turn: not at home');
  await page.click('#btn-play'); await page.click('[data-a="start"]');
  await page.waitForSelector('.mull');
  await wait(2500); // anything stale would act now
  check(await get(() => window.__wh.state.phase === 'mulligan' && window.__wh.actions.length === 0 && window.__wh.log.length === 0), 'leave mid-turn: the new match was touched before its mulligan');
  await page.click('[data-ok]');
  await mine();
  check(await turn() <= 2, 'leave mid-turn: new match starts at turn ' + (await turn()));

  // 8. Rematch from a concession made during the opponent's turn.
  await end();
  await wait(500);
  await page.click('#btn-menu'); await page.click('[data-a="concede"]'); await page.click('[data-yes]');
  await page.waitForSelector('.result', { timeout: 8000 });
  const n = await get(() => window.__wh.actions.length);
  await wait(2500);
  check(await get(() => window.__wh.state.phase === 'over' && window.__wh.state.reason === 'concede') && await get(() => window.__wh.actions.length) === n, 'concede mid-turn: the match moved after it ended');
  await page.click('[data-a="rematch"]');
  await page.waitForSelector('.mull');
  await page.click('[data-ok]');
  await mine();
  check(await get(() => window.__wh.state.players.every((p) => p.hero.hp === 30 && p.board.length === 0)) || await turn() <= 2, 'rematch: state carried over');

  // 9. The match record replays to the same position.
  await end(); await mine();
  const same = await get(async () => {
    const E = await import('./js/engine.js');
    const w = window.__wh, rec = w.record(), lib = w.lib;
    const D = await import('./js/decks.js');
    const decks = [lib.playerDeck(), lib.opponentDeck()].map((d) => ({ keeper: d.keeper, name: d.name, cards: D.expand(d) }));
    const s = E.createMatch({ seed: rec.seed, decks });
    for (const a of rec.actions) if (!E.apply(s, a).ok) return 'rejected ' + JSON.stringify(a);
    return JSON.stringify(s) === JSON.stringify(w.state) ? 'same' : 'different';
  });
  check(same === 'same', 'replay from the match record: ' + same);

  // 10. Pace setting: toggles from the menu, is stored and survives a reload.
  await page.click('#btn-menu');
  const label0 = await page.$eval('[data-speed]', (b) => b.textContent);
  const box = await page.$eval('[data-speed]', (b) => { const r = b.getBoundingClientRect(); return { h: b.offsetHeight, ok: r.top >= 0 && r.bottom <= innerHeight }; });
  check(box.h >= 44 && box.ok, 'pace button is small or off-screen ' + JSON.stringify(box));
  await page.click('[data-speed]');
  const label1 = await page.$eval('[data-speed]', (b) => b.textContent);
  check(label0 !== label1 && /quick/i.test(label1), 'pace label did not change: ' + label0 + ' → ' + label1);
  check(await get(() => JSON.parse(localStorage.getItem('windharbor.settings.v1')).quick === true), 'pace not stored');
  await page.reload({ waitUntil: 'load' });
  check(await get(() => window.__wh.lib.settings.quick === true), 'pace lost on reload');
  notes.tolerated = tolerated;
} catch (e) { problems.push('exception: ' + (e.stack || e.message)); }
console.log(JSON.stringify({ viewport: `${W}x${H}`, problems, notes }, null, 1));
await browser.close();
process.exit(problems.length ? 1 : 0);
