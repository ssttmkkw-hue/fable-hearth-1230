// Real-browser check of deck ownership: build, filter, inspect, limits, draft, save, reload, play, rename,
// duplicate, delete, keeper change, corrupt storage and blocked writes.
//   NODE_PATH=/path/to/node_modules node tests/decks-browser.mjs [baseUrl] [width] [height] [shotDir]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const [, , base = 'http://127.0.0.1:8765/', W = '390', H = '844', shots = ''] = process.argv;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [], notes = {};
const check = (ok, msg) => { if (!ok) problems.push(msg); };
const wide = +W >= 900;

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
async function newPage(prep) {
  const page = await browser.newPage();
  await page.setViewport({ width: +W, height: +H, deviceScaleFactor: 1, hasTouch: !wide, isMobile: !wide });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('data:')) problems.push('external request: ' + r.url()); });
  if (prep) await page.evaluateOnNewDocument(prep);
  return page;
}
let page = await newPage();
const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${W}x${H}-decks-${name}.png` }); };
/** Real pointer click at the element centre; fails the run if something else covers it. */
async function tap(sel, { within } = {}) {
  const pt = await page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return { err: 'missing' };
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const top = document.elementFromPoint(x, y);
    if (!top || !(top === el || el.contains(top))) return { err: 'covered by ' + (top ? top.outerHTML.slice(0, 90) : 'nothing'), w: r.width, h: r.height };
    return { x, y, w: r.width, h: r.height };
  }, sel);
  if (pt.err) { problems.push(`tap ${sel}: ${pt.err}${within ? ' in ' + within : ''}`); if (pt.err !== 'missing') await page.$eval(sel, (el) => el.click()); return pt; }
  await page.mouse.click(pt.x, pt.y);
  await wait(30);
  return pt;
}
const text = (sel) => page.$eval(sel, (el) => el.textContent.trim()).catch(() => null);
const count = (sel) => page.$$eval(sel, (n) => n.length);
const toastText = () => page.$eval('#toast', (t) => (t.classList.contains('show') ? t.textContent : ''));
const deck = () => page.evaluate(() => window.__wh.lib.saved.map((d) => ({ id: d.id, name: d.name, keeper: d.keeper, n: Object.values(d.cards).reduce((a, b) => a + b, 0) })));
const noScroll = async (where) => check(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth && scrollY === 0), 'page scrolls at ' + where);
const fits = async (sel, where, min = 44) => check(await page.evaluate((s, m) => {
  const el = document.querySelector(s); if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width >= m && r.height >= m && r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5;
}, sel, min), `${sel} not fully visible or under ${min}px at ${where}`);
const drawer = async (open) => { if (wide) return; const is = await page.$eval('#ed-deck', (d) => d.classList.contains('open')); if (is !== open) await tap('#ed-handle'); };
const total = () => page.evaluate(() => +document.querySelector('#ed-handle b').textContent.match(/(\d+)\/24/)[1]);

await page.goto(base, { waitUntil: 'load' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'load' });
await noScroll('home');
await fits('#btn-play', 'home'); await fits('#btn-decks', 'home');
check(await count('#home-notice:not([hidden])') === 0, 'no storage notice on a clean first run');
await shot('home');

// ---- shelf ----
await tap('#btn-decks');
check(await count('.shelf-card') === 2, 'shelf starts with both presets');
check(await count('.shelf-card [data-a="del"]') === 0, 'presets cannot be deleted');
await noScroll('shelf'); await shot('shelf');

// ---- new deck: keeper pick and crew restriction ----
await tap('#decks-new');
check((await text('.kpick')).includes('Harbor commons and Tide cards'), 'keeper pick explains the crew restriction');
await shot('new-keeper');
await tap('.kpick [data-keeper="oru"]');
check(await count('.tile') === 48, 'Oru sees 30 commons + 18 Tide cards');
check(await count('.tile[data-id^="K"]') === 0, 'Kiln cards hidden for Oru by default');
check((await text('#ed-rule')).includes('Tide'), 'editor explains the crew rule');
const order = await page.$$eval('.tile', (t) => t.map((x) => x.dataset.id));
notes.firstTiles = order.slice(0, 4);
await fits('#ed-save', 'editor'); await fits('#ed-handle', 'editor', 44); await fits('#ed-search', 'editor');
await noScroll('editor');
const tile = await page.evaluate(() => { const c = document.querySelector('.tile .card'), r = c.getBoundingClientRect(), rules = getComputedStyle(c.querySelector('.c-rules')).fontSize, add = document.querySelector('.tile-add').getBoundingClientRect(); return { w: Math.round(r.width), cols: getComputedStyle(document.getElementById('ed-grid')).gridTemplateColumns.split(' ').length, rules, add: [add.width, add.height] }; });
notes.tile = tile;
check(wide || +W >= 560 || tile.cols === 2, 'phone grid must be two columns, got ' + tile.cols);
check(parseFloat(tile.rules) >= 10.5, 'rules text too small on tiles: ' + tile.rules);
check(tile.add[0] >= 44 && tile.add[1] >= 44, 'quick add under 44px');
await shot('editor-empty');

// ---- search and filters ----
await page.type('#ed-search', 'GUARD');
const guardIds = await page.$$eval('.tile', (t) => t.map((x) => x.dataset.id).sort().join(' '));
check(guardIds === 'N01 N10 N15 N21 N23 T03 T04 T10 T12 T13 T18', 'search by keyword/rules text: ' + guardIds);
check((await text('#ed-active .count')) === '11 cards', 'result count');
if (!wide) await tap('#ed-ftoggle');
await tap('.fchip[data-group="mana"][data-val="7"]');
check((await page.$$eval('.tile', (t) => t.map((x) => x.dataset.id).join(' '))) === 'N23 T12', '7+ and guard');
await tap('.fchip[data-group="type"][data-val="spell"]');
check(await count('.tile') === 0 && (await text('.zero .z-title')) === 'No cards match.', 'helpful zero-results state');
check(await count('#ed-active .achip') === 4, 'active filters listed with clear-all');
await shot('filters-zero');
await tap('#ed-active [data-clear="type"]');
check(await count('.tile') === 2, 'removing one filter');
await tap('#ed-active [data-clear="all"]');
check(await count('.tile') === 48 && (await page.$eval('#ed-search', (i) => i.value)) === '', 'clear all');
await tap('.fchip[data-group="source"][data-val="kiln"]');
check(await count('.tile.locked') === 18, 'other crew can be browsed but is locked');
await tap('.tile[data-id="K01"] .tile-add');
check((await toastText()).includes('other keeper'), 'locked card explains why: ' + await toastText());
check(await total() === 0, 'locked card not added');
await tap('#ed-active [data-clear="all"]');
await tap('.fchip[data-group="kw"][data-val="shell"]');
if (!wide) await tap('#ed-ftoggle');

// ---- inspect keeps scroll and filters; copy limit ----
await page.$eval('#ed-coll', (c) => { c.scrollTop = 120; });
await tap('.tile[data-id="T07"] .tile-card');
const before = await page.evaluate(() => ({ top: document.getElementById('ed-coll').scrollTop, n: document.querySelectorAll('.tile').length }));
check((await text('.inspect .copies')).startsWith('In deck: 0 of 2'), 'inspect shows copies');
await tap('.inspect [data-add]'); await tap('.inspect [data-add]');
check((await text('.inspect .copies')).startsWith('In deck: 2 of 2'), 'two copies via inspect');
check(await page.$eval('.inspect [data-add]', (b) => b.disabled) && (await text('.inspect .why')).includes('2 copies'), 'third copy disabled with reason');
await shot('inspect');
await tap('.inspect [data-sub]');
check((await text('.inspect .copies')).startsWith('In deck: 1 of 2'), 'remove via inspect');
await tap('.inspect [data-add]');
await page.keyboard.press('Escape');
const after = await page.evaluate(() => ({ top: document.getElementById('ed-coll').scrollTop, n: document.querySelectorAll('.tile').length, open: !document.getElementById('overlay').hidden }));
check(!after.open && after.top === before.top && after.n === before.n, `inspect must preserve scroll and filters: ${JSON.stringify([before, after])}`);
check((await text('.tile[data-id="T07"] .pips b')) === '2/2', 'tile shows copies');
await tap('.tile[data-id="T07"] .tile-add');
check((await toastText()).includes('2 copies') && await total() === 2, 'quick + refuses a third copy');
await tap('#ed-active [data-clear="all"]');

// ---- save an incomplete draft ----
check((await text('#ed-save')) === 'Save draft' && (await text('#ed-badges')).includes('Draft'), 'draft state visible');
await tap('#ed-save');
check((await toastText()).includes('draft') && (await deck())[0].n === 2, 'draft saved');
await tap('#ed-back');
check(await count('.shelf-card') === 3 && (await text('.shelf-card:nth-child(3) .badge.draft')).includes('2/24'), 'shelf shows the draft badge');
await tap('.shelf-card:nth-child(3) [data-a="play"]');
check((await toastText()).includes('22 more') && await count('.matchup') === 0, 'draft cannot start a match and says why');
await shot('shelf-draft');
await tap('.shelf-card:nth-child(3) [data-a="edit"]');

// ---- fill to 24 with quick adds, then try the 25th ----
const want = ['N01', 'N05', 'N08', 'N10', 'N15', 'N21', 'T03', 'T05', 'T08', 'T10', 'T12'];
for (const id of want) { await tap(`.tile[data-id="${id}"] .tile-add`); await tap(`.tile[data-id="${id}"] .tile-add`); }
check(await total() === 24, 'deck at 24, got ' + await total());
check((await text('#ed-badges')).includes('Ready'), 'ready badge at 24');
await tap('.tile[data-id="N24"] .tile-add');
check((await toastText()).includes('24 cards') && await total() === 24, '25th card blocked with a reason');
check(await page.$eval('.tile[data-id="N24"] .tile-add', (b) => b.getAttribute('aria-disabled')) === 'true', 'add control marked disabled at 24');

// ---- deck list: rows, −/+, totals, histogram ----
await drawer(true);
check(await count('.drow') === 12, 'duplicates combined into one row each');
check((await text('#ed-stats .totals')) === '18 minions · 6 spells', 'minion and spell totals: ' + await text('#ed-stats .totals'));
check((await text('#ed-stats .ed-status')).includes('Legal deck'), 'legal status');
await fits('#ed-play', 'deck list'); await fits('.drow .d-btn', 'deck list');
await shot('deck-list');
await tap('.drow[data-id="N01"] [data-sub]');
check(await total() === 23 && (await text('.drow[data-id="N01"] .d-n')) === '×1', 'row minus');
check((await text('#ed-stats .ed-status')).includes('Add 1 more card'), 'remaining count explained');
check(await page.$eval('#ed-play', (b) => b.getAttribute('aria-disabled')) === 'true', 'play disabled until legal');
await tap('.drow[data-id="N01"] [data-add]');
check(await total() === 24, 'row plus');
const curve = await page.$$eval('#ed-stats .curve .cbar b', (b) => b.map((x) => x.textContent).join(' '));
check(curve === '0 2 8 4 4 2 2 2', 'cost histogram in eight buckets: ' + curve);
if (!wide) { await page.keyboard.press('Escape'); check(!(await page.$eval('#ed-deck', (d) => d.classList.contains('open'))), 'Escape closes the drawer'); }
await tap('#ed-name');
await page.$eval('.rename input', (i) => { i.value = ''; });
await page.type('.rename input', '<img src=x onerror="window.__xss=1"> Storm Wall');
await page.keyboard.press('Enter');
await tap('#ed-save');
const savedName = (await deck())[0].name;
check(savedName.startsWith('<img src=x') && savedName.length <= 28, 'name stored as plain text, capped: ' + savedName);

// ---- reload restores the deck; start a match with it ----
await page.reload({ waitUntil: 'load' });
check((await deck())[0].n === 24 && (await deck())[0].name === savedName, 'reload restores the saved deck');
await tap('#btn-decks');
check((await text('.shelf-card:nth-child(3) h2')) === savedName && await page.evaluate(() => window.__xss === undefined && !document.querySelector('.shelf img')), 'deck name rendered as text');
await tap('.shelf-card:nth-child(3) [data-a="play"]');
check((await text('.mu-name')).includes('Storm Wall') || (await text('.mu-name')).includes('<img'), 'matchup shows the custom deck');
check(await page.$eval('.mu-opp[data-opp="auto"]', (b) => b.getAttribute('aria-checked')) === 'true' && (await text('.mu-opp[data-opp="auto"]')).includes('Iva'), 'automatic opponent is the opposing crew');
await tap('.mu-opp[data-opp="preset-oru"]');
check((await text('.mu-opp[data-opp="preset-oru"]')).includes('Mirror match'), 'mirror match is labelled');
await shot('matchup-custom');
await fits('[data-a="start"]', 'matchup');
await tap('[data-a="start"]');
await page.waitForSelector('.mull');
const m = await page.evaluate(() => { const s = window.__wh.state, d = window.__wh.lib.playerDeck(); const ids = [...s.players[0].deck, ...s.players[0].hand].map((c) => c.id).sort().join(); const exp = Object.entries(d.cards).flatMap(([id, n]) => Array(n).fill(id)).sort().join(); return { same: ids === exp, k: s.players.map((p) => p.keeper).join(), name: s.players[0].deckName, xss: window.__xss }; });
check(m.same && m.k === 'oru,oru' && m.name === savedName && m.xss === undefined, 'match uses the custom list against the chosen mirror opponent: ' + JSON.stringify(m));
await tap('[data-ok]');
await page.waitForFunction(() => !window.__wh.busy && window.__wh.state.active === 0, { timeout: 40000 });
await tap('#btn-menu'); await tap('[data-a="leave"]'); await tap('[data-yes]');
check((await text('.duel-side.mine')).includes('Storm Wall') || (await text('.duel-side.mine')).includes('<img'), 'home shows the custom deck');
await shot('home-custom');
await page.reload({ waitUntil: 'load' });
const sel = await page.evaluate(() => window.__wh.lib.selection);
check(sel.opponent === 'preset-oru' && sel.deck === (await deck())[0].id, 'reload restores selection: ' + JSON.stringify(sel));

// ---- duplicate, edit a preset copy, dirty discard, keeper change ----
await tap('#btn-decks');
await tap('.shelf-card:nth-child(1) [data-a="dup"]');
check(await count('.shelf-card') === 4 && (await text('.shelf-card:nth-child(4) h2')) === 'Festival Rush copy', 'duplicate a preset');
await tap('.shelf-card:nth-child(2) [data-a="edit"]');
check((await text('#ed-title')) === 'Long Watch copy' && await total() === 24, 'editing a preset opens a copy');
await tap('#ed-back');
check(await count('.shelf-card') === 4, 'an untouched copy is not saved and needs no confirmation');
await tap('.shelf-card:nth-child(4) [data-a="edit"]');
await tap('.tile[data-id="K12"] .tile-card'); await tap('.inspect [data-sub]'); await page.keyboard.press('Escape');
await tap('#ed-back');
check((await text('.confirm p')) === 'Discard your unsaved changes to this deck?', 'dirty edits ask before leaving');
await tap('[data-no]');
check(await total() === 23 && await page.evaluate(() => document.body.dataset.screen) === 'editor', 'keep editing keeps the change');
await drawer(true);
await tap('#ed-keeper');
await tap('.kpick [data-keeper="oru"]');
const lostText = await text('.confirm');
check(lostText.includes('removes 19 Kiln cards') && lostText.includes('Coalfoot Kit') && await total() === 23, 'keeper change lists invalidated cards first: ' + lostText.slice(0, 80));
await shot('keeper-change');
await tap('.confirm [data-no]');
check(await total() === 23 && (await text('#ed-sub')).includes('Iva'), 'cancel keeps the keeper and cards');
await tap('#ed-keeper'); await tap('.kpick [data-keeper="oru"]'); await tap('.confirm [data-yes]');
check(await total() === 4 && (await text('#ed-sub')).includes('Oru') && await count('.tile[data-id^="T"]') === 18, 'confirmed keeper change removes only crew cards');
await drawer(false);
await tap('#ed-back'); await tap('[data-yes]');
check((await deck())[1].n === 24 && (await deck())[1].keeper === 'iva', 'discard leaves the stored deck untouched');

// ---- delete with confirmation, selection falls back, reload ----
await tap('.shelf-card:nth-child(4) [data-a="del"]');
check((await text('.confirm p')).includes('Festival Rush copy'), 'delete asks first');
await tap('[data-no]');
check(await count('.shelf-card') === 4, 'cancel keeps the deck');
await tap('.shelf-card:nth-child(3) [data-a="del"]'); await tap('[data-yes]');
check(await count('.shelf-card') === 3 && (await toastText()).includes('starter'), 'deleting the selected deck is announced');
await page.reload({ waitUntil: 'load' });
const afterDel = await page.evaluate(() => ({ n: window.__wh.lib.saved.length, sel: window.__wh.lib.selection.deck }));
check(afterDel.n === 1 && afterDel.sel === 'preset-oru', 'deletion and fallback selection survive reload: ' + JSON.stringify(afterDel));
check(await page.evaluate(() => window.__wh.lib.all().filter((d) => d.preset).every((d) => Object.values(d.cards).reduce((a, b) => a + b, 0) === 24)), 'presets intact');

// ---- corrupt storage ----
await page.evaluate(() => localStorage.setItem('windharbor.decks.v1', '{"version":1,"decks":[{"id":"a","name":"Ok draft","keeper":"oru","cards":{"T01":2}},{"id":"b","keeper":"iva","cards":{"T01":9,"N05":2,"XX":1}},"junk"],"selection":{"deck":"zzz"}}'));
await page.reload({ waitUntil: 'load' });
check((await text('#home-notice')).includes('repaired'), 'repaired storage warns: ' + await text('#home-notice'));
check((await deck()).map((d) => d.n).join() === '2,2', 'recoverable drafts kept, bad cards dropped');
await page.evaluate(() => localStorage.setItem('windharbor.decks.v1', '{{{{'));
await page.reload({ waitUntil: 'load' });
check((await text('#home-notice')).includes('could not be read') && (await deck()).length === 0, 'corrupt storage restores presets with a warning');
await shot('corrupt-notice');
await tap('#btn-play'); await tap('[data-a="start"]'); await page.waitForSelector('.mull');
check(await page.evaluate(() => window.__wh.state.players[0].keeper) === 'iva', 'playable right after recovery');
await page.close();

// ---- blocked writes ----
page = await newPage(() => { Storage.prototype.setItem = function () { throw new DOMException('blocked', 'QuotaExceededError'); }; });
await page.goto(base, { waitUntil: 'load' });
await tap('#btn-decks');
await tap('.shelf-card:nth-child(2) [data-a="dup"]');
check((await text('#decks-notice')).includes('only until you close'), 'blocked writes are announced: ' + await text('#decks-notice'));
check(await count('.shelf-card') >= 3, 'session keeps the new deck in memory');
await shot('blocked-notice');
await tap('.shelf-card:last-child [data-a="play"]'); await tap('[data-a="start"]'); await page.waitForSelector('.mull');
check(await page.evaluate(() => window.__wh.state.players[0].deckName) === 'Long Watch copy', 'session-only deck can be played');
await page.close();

console.log(JSON.stringify({ viewport: `${W}x${H}`, problems, notes }, null, 1));
await browser.close();
process.exit(problems.length ? 1 : 0);
