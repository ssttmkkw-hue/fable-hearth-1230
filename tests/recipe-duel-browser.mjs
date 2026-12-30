// A complete duel through the page with each Slipstream, Flotilla and Resound recipe as the player's deck. The player's
// seat is driven by the standard opponent logic through the same entry point the UI uses, with
// normal playback (speeded up), until the result sheet appears.
//   NODE_PATH=/path/to/node_modules node tests/recipe-duel-browser.mjs [baseUrl] [width] [height]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const [, , base = 'http://127.0.0.1:8765/', W = '390', H = '844', only = ''] = process.argv;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [], notes = {};
const check = (ok, msg) => { if (!ok) problems.push(msg); };
const TOUCH = +W < 900;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
for (const [id, seed] of [['recipe-iva-bell', 41], ['recipe-oru-choir', 52], ['recipe-iva-parade', 63], ['recipe-oru-fleet', 74], ['recipe-iva-anvil', 85], ['recipe-oru-reed', 96], ['recipe-iva-banked', 107], ['recipe-oru-still', 118], ['recipe-iva-clinker', 129], ['recipe-oru-saltback', 140], ['recipe-iva-struck', 151], ['recipe-oru-moored', 162], ['recipe-iva-boarding', 173], ['recipe-oru-shoal', 184], ['recipe-iva-regatta', 195], ['recipe-oru-riptide', 206]].filter((x) => !only || x[0].includes(only))) {
  const page = await browser.newPage();
  await page.setViewport({ width: +W, height: +H, deviceScaleFactor: 1, hasTouch: TOUCH, isMobile: TOUCH });
  page.on('pageerror', (e) => problems.push(`${id} pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${id} console: ${m.text()}`); });
  await page.goto(`${base}?speed=8&seed=${seed}`, { waitUntil: 'load' });
  await page.evaluate(() => { try { localStorage.clear(); } catch {} });
  await page.reload({ waitUntil: 'load' });
  await page.click('#btn-play'); await page.waitForSelector('.matchup');
  await page.click('[data-a="change"]');
  await page.waitForSelector(`[data-deck="${id}"]`);
  await page.evaluate((id) => { const b = document.querySelector(`[data-deck="${id}"]`); b.scrollIntoView({ block: 'center' }); b.click(); }, id);
  await page.waitForSelector('.matchup');
  await page.click('[data-a="start"]');
  await page.waitForSelector('.mull');
  await page.click('[data-ok]');
  let turns = 0, acts = 0, over = false;
  for (let i = 0; i < 900 && !over; i++) {
    try {
      await page.waitForFunction(() => window.__wh.state.phase === 'over' || (!window.__wh.busy && window.__wh.state.active === 0 && window.__wh.state.phase === 'main'), { timeout: 90000, polling: 50 });
    } catch (e) {
      const dump = await page.evaluate(() => ({ busy: window.__wh.busy, phase: window.__wh.state.phase, active: window.__wh.state.active, turn: window.__wh.state.turn, sheet: !document.getElementById('overlay').hidden && document.getElementById('sheet').textContent.slice(0, 80), last: window.__wh.log.slice(-4).map((x) => x.text), recoveries: window.__wh.recoveries }));
      problems.push(`${id}: stalled after ${acts} actions: ${JSON.stringify(dump)}`);
      break;
    }
    over = await page.evaluate(() => window.__wh.state.phase === 'over');
    if (over) break;
    const kind = await page.evaluate(async () => {
      const AI = await import('./js/ai.js');
      const a = AI.chooseAction(window.__wh.state, 0, { level: 'standard' });
      window.__wh.run(a);
      return a.type;
    });
    acts++; if (kind === 'end') turns++;
    await wait(60);
  }
  await page.waitForSelector('.result', { timeout: 30000 }).catch(() => problems.push(`${id}: no result sheet`));
  const out = await page.evaluate(() => ({ title: (document.querySelector('.result h2') || {}).textContent, turn: window.__wh.state.turn, winner: window.__wh.state.winner, deck: window.__wh.state.players[0].deckName,
    slip: window.__wh.log.filter((e) => /^Slipstream:/.test(e.text)).length, flot: window.__wh.log.filter((e) => /^Flotilla:/.test(e.text)).length, lines: window.__wh.log.length, stray: document.querySelectorAll('.pt, .slip-ribbon, .flot-flags').length, scroll: document.documentElement.scrollWidth > innerWidth + 1 }));
  check(over && ['Victory', 'Defeat', 'Draw'].includes(out.title), `${id}: the duel reaches a result: ${JSON.stringify(out)}`);
  check(/Cinder Regatta|Riptide Drill|Boarding Party|Shoal Lancers|Bellstorm|Rainwake Choir|Lantern Parade|Pennant Fleet|Anvil Chorus|Reedsong|Banked Fire|Still Water|Clinker Line|Saltback Wall|Struck Bell|Moored Fleet/.test(out.deck), `${id}: the recipe was the player's deck: ${out.deck}`);
  check(!out.scroll, `${id}: no sideways scroll`);
  notes[id] = { ...out, myTurns: turns, actions: acts };
  await page.close();
}
await browser.close();
console.log(JSON.stringify({ viewport: `${W}x${H}`, notes, problems }, null, 2));
process.exit(problems.length ? 1 : 0);
