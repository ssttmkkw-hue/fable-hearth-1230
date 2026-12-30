// Seeded starter duels, swapping seats. Usage: node tests/sim.mjs [games] [firstSeed]
// Seat 0 is always Iva (Festival Rush); who starts alternates. Reports outcomes by deck and seat.
import { duel } from './helpers.mjs';
const N = +process.argv[2] || 100, SEED = +process.argv[3] || 1000;
const tally = { iva: 0, oru: 0, draw: 0, firstWins: 0 }, turns = [], reasons = {}, fails = [];
const bySeat = { ivaFirst: { games: 0, ivaWins: 0 }, oruFirst: { games: 0, ivaWins: 0 } };
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const first = i % 2;
  try {
    const r = duel(SEED + i, ['iva', 'oru'], first);
    const seat = bySeat[r.first === 0 ? 'ivaFirst' : 'oruFirst'];
    seat.games++;
    if (r.winner === 'draw') tally.draw++;
    else { tally[r.winner === 0 ? 'iva' : 'oru']++; if (r.winner === r.first) tally.firstWins++; if (r.winner === 0) seat.ivaWins++; }
    turns.push(r.turns); reasons[r.reason] = (reasons[r.reason] || 0) + 1;
  } catch (e) { fails.push(e.message); }
}
turns.sort((a, b) => a - b);
console.log(JSON.stringify({ games: N, firstSeed: SEED, ...tally, bySeat, medianTurns: turns[turns.length >> 1], minTurns: turns[0], maxTurns: turns.at(-1), reasons, failures: fails, ms: Date.now() - t0 }, null, 1));
if (fails.length) process.exit(1);
