// Seeded starter duels, swapping seats. Usage: node tests/sim.mjs [games]
import { duel } from './helpers.mjs';
const N = +process.argv[2] || 100;
const tally = { iva: 0, oru: 0, draw: 0, firstWins: 0 }, turns = [], reasons = {}, fails = [];
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const first = i % 2;                       // seat 0 is always Iva; alternate who starts
  try {
    const r = duel(1000 + i, ['iva', 'oru'], first);
    if (r.winner === 'draw') tally.draw++; else { tally[r.winner === 0 ? 'iva' : 'oru']++; if (r.winner === r.first) tally.firstWins++; }
    turns.push(r.turns); reasons[r.reason] = (reasons[r.reason] || 0) + 1;
  } catch (e) { fails.push(e.message); }
}
turns.sort((a, b) => a - b);
console.log(JSON.stringify({ games: N, ...tally, medianTurns: turns[turns.length >> 1], minTurns: turns[0], maxTurns: turns.at(-1), reasons, failures: fails, ms: Date.now() - t0 }, null, 1));
