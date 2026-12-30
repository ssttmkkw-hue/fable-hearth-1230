// Card audit: how does each design fare across random legal lists?
// Usage: node tests/sim-audit.mjs [games] [firstSeed] [level] [--md]
// Every game pairs two random legal decks (keepers rotate through all four pairings). For each
// card the report gives the win rate of lists holding it (per copy), the same for lists without
// it, and how often it was actually played. A card far above the field is carrying its lists;
// one far below is dead weight. Random lists are crude, so this ranks cards, it does not price them.
import { CARDS } from '../js/cards.js';
import * as D from '../js/decks.js';
import { play, rng } from './simlib.mjs';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const N = +args[0] || 400, SEED = +args[1] || 77000, level = args[2] || 'standard';
function randomDeck(keeper, r) {
  const d = { id: '', name: 'Random ' + keeper, keeper, cards: {} };
  const pool = D.SORTED.filter((id) => D.allowedIn(id, keeper));
  while (D.countCards(d) < D.DECK_SIZE) D.addCard(d, pool[Math.floor(r() * pool.length)]);
  return d;
}
const stat = {};
for (const id of D.SORTED) stat[id] = { inW: 0, inG: 0, outW: 0, outG: 0, plays: 0 };
const fails = [], turns = [], t0 = Date.now();
let firstWins = 0, done = 0;
for (let i = 0; i < N; i++) {
  const r = rng(SEED + i), keepers = [['iva', 'oru'], ['oru', 'iva'], ['iva', 'iva'], ['oru', 'oru']][i % 4];
  const decks = keepers.map((k) => randomDeck(k, r));
  const usage = {};
  let s;
  try { s = play(SEED + i, decks.map((d) => ({ keeper: d.keeper, name: d.name, cards: D.expand(d) })), (i >> 2) % 2, [{ level }, { level }], usage); } catch (e) { fails.push(e.message); continue; }
  done++; turns.push(s.turn);
  if (s.winner === s.first) firstWins++;
  for (const [id, n] of Object.entries(usage)) if (stat[id]) stat[id].plays += n;
  decks.forEach((d, seat) => {
    const w = s.winner === seat ? 1 : s.winner === 'draw' ? 0.5 : 0;
    for (const id of D.SORTED) {
      if (!D.allowedIn(id, d.keeper)) continue;
      const n = d.cards[id] || 0;
      if (n) { stat[id].inW += w * n; stat[id].inG += n; } else { stat[id].outW += w; stat[id].outG++; }
    }
  });
}
turns.sort((a, b) => a - b);
const rows = D.SORTED.map((id) => {
  const x = stat[id], inP = 100 * x.inW / Math.max(1, x.inG), outP = 100 * x.outW / Math.max(1, x.outG);
  return { id, name: CARDS[id].name, cost: CARDS[id].cost, crew: CARDS[id].crew, with: Math.round(inP * 10) / 10, without: Math.round(outP * 10) / 10, lift: Math.round((inP - outP) * 10) / 10, copies: x.inG, playsPerCopy: Math.round((100 * x.plays) / Math.max(1, x.inG)) / 100 };
}).sort((a, b) => b.lift - a.lift);
if (process.argv.includes('--md')) {
  console.log('| Card | Cost | Win % with (per copy) | Win % without | Lift | Played per copy |\n|---|---:|---:|---:|---:|---:|');
  for (const r of rows) console.log(`| ${r.id} ${r.name} | ${r.cost} | ${r.with} | ${r.without} | ${r.lift > 0 ? '+' : ''}${r.lift} | ${r.playsPerCopy} |`);
} else console.log(JSON.stringify({ games: done, firstSeed: SEED, level, medianTurns: turns[turns.length >> 1], firstSeatPct: Math.round((1000 * firstWins) / done) / 10, rows: rows.map((r) => `${r.lift > 0 ? '+' : ''}${r.lift}  ${r.id} ${r.name} (${r.cost})  with ${r.with} / without ${r.without}, n=${r.copies}, played ${r.playsPerCopy}`), failures: fails, ms: Date.now() - t0 }, null, 1));
if (fails.length) process.exit(1);
