// Seeded bot duels with random legal custom decks, so all 48 designs see play. Usage: node tests/sim-custom.mjs [games]
import { createMatch, apply } from '../js/engine.js';
import { chooseAction, chooseMulligan } from '../js/ai.js';
import * as D from '../js/decks.js';

const N = +process.argv[2] || 100;
function rng(seed) { let a = seed | 0; return () => { let t = (a = (a + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function randomDeck(keeper, r) {
  const d = { id: '', name: 'Random ' + keeper, keeper, cards: {} };
  const pool = D.SORTED.filter((id) => D.allowedIn(id, keeper));
  while (D.countCards(d) < D.DECK_SIZE) D.addCard(d, pool[Math.floor(r() * pool.length)]);
  if (!D.isValid(d)) throw new Error('builder produced an illegal deck');
  return d;
}
const played = new Set(), fails = [], turns = [], wins = { iva: 0, oru: 0, draw: 0 }, reasons = {};
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const r = rng(5000 + i), keepers = [['iva', 'oru'], ['oru', 'iva'], ['iva', 'iva'], ['oru', 'oru']][i % 4];
  const decks = keepers.map((k) => randomDeck(k, r));
  try {
    const s = createMatch({ seed: 5000 + i, decks: decks.map((d) => ({ keeper: d.keeper, name: d.name, cards: D.expand(d) })) });
    for (const pl of [0, 1]) apply(s, { type: 'mulligan', player: pl, replace: chooseMulligan(s, pl) });
    let steps = 0, per = 0, turn = 0;
    while (s.phase !== 'over') {
      if (++steps > 5000) throw new Error('stall');
      if (s.turn !== turn) { turn = s.turn; per = 0; }
      const a = ++per > 60 ? { type: 'end' } : chooseAction(s);
      if (a.type === 'play') played.add(s.players[s.active].hand.find((c) => c.iid === a.card).id);
      const res = apply(s, a);
      if (!res.ok) throw new Error(`illegal ${JSON.stringify(a)}: ${res.error}`);
    }
    turns.push(s.turn); reasons[s.reason] = (reasons[s.reason] || 0) + 1;
    wins[s.winner === 'draw' ? 'draw' : s.players[s.winner].keeper]++;
  } catch (e) { fails.push(`seed ${5000 + i}: ${e.message}`); }
}
turns.sort((a, b) => a - b);
const unplayed = D.SORTED.filter((id) => !played.has(id));
console.log(JSON.stringify({ games: N, winsByKeeper: wins, medianTurns: turns[turns.length >> 1], maxTurns: turns.at(-1), reasons, designsPlayed: played.size - (played.has('BELL') ? 1 : 0), unplayed, failures: fails, ms: Date.now() - t0 }, null, 1));
process.exit(fails.length ? 1 : 0);
