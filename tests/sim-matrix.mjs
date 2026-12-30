// Balance matrix for the two starters. Usage: node tests/sim-matrix.mjs [gamesPerCell] [firstSeed]
// Reports the cross matchup, both mirrors, the reply-checking search against the same search
// without the reply pass (same lists, both seats), and how often each starter card was played.
import { createMatch, apply } from '../js/engine.js';
import { chooseAction, chooseMulligan } from '../js/ai.js';
import { CARDS } from '../js/cards.js';
import { DECKS } from './helpers.mjs';

const N = +process.argv[2] || 200, SEED = +process.argv[3] || 9000;
const fails = [];

function play(seed, keepers, first, opts = [{}, {}], usage = null) {
  const s = createMatch({ seed, decks: keepers.map((k) => DECKS[k]), first });
  for (const pl of [0, 1]) apply(s, { type: 'mulligan', player: pl, replace: chooseMulligan(s, pl) });
  let steps = 0, per = 0, turn = s.turn;
  while (s.phase !== 'over') {
    if (++steps > 4000) throw new Error('stall seed ' + seed);
    if (s.turn !== turn) { turn = s.turn; per = 0; }
    const a = ++per > 60 ? { type: 'end' } : chooseAction(s, s.active, opts[s.active]);
    if (usage && a.type === 'play') {
      const id = s.players[s.active].hand.find((c) => c.iid === a.card).id;
      usage[id] = (usage[id] || 0) + 1;
    }
    const r = apply(s, a);
    if (!r.ok) throw new Error(`illegal ${JSON.stringify(a)}: ${r.error} seed ${seed}`);
  }
  return s;
}

function cell(keepers, opts, usage) {
  const out = { games: 0, seat0: 0, seat1: 0, draw: 0, firstWins: 0, fatigue: 0, turns: [] };
  for (let i = 0; i < N; i++) {
    try {
      const s = play(SEED + i, keepers, i % 2, opts, usage);
      out.games++;
      if (s.winner === 'draw') out.draw++;
      else { out['seat' + s.winner]++; if (s.winner === s.first) out.firstWins++; }
      if (s.reason === 'fatigue') out.fatigue++;
      out.turns.push(s.turn);
    } catch (e) { fails.push(e.message); }
  }
  out.turns.sort((a, b) => a - b);
  const pct = (n) => Math.round((1000 * n) / Math.max(1, out.games)) / 10;
  return { games: out.games, seat0Pct: pct(out.seat0), seat1Pct: pct(out.seat1), draws: out.draw, firstSeatPct: pct(out.firstWins), fatiguePct: pct(out.fatigue), medianTurns: out.turns[out.turns.length >> 1], p10: out.turns[Math.floor(out.turns.length * 0.1)], p90: out.turns[Math.floor(out.turns.length * 0.9)] };
}

const t0 = Date.now(), usage = {};
const NOW = {}, BEFORE = { replies: 0 };
const report = {
  gamesPerCell: N, firstSeed: SEED,
  'iva (seat0) vs oru': cell(['iva', 'oru'], [NOW, NOW], usage),
  'iva mirror': cell(['iva', 'iva'], [NOW, NOW]),
  'oru mirror': cell(['oru', 'oru'], [NOW, NOW]),
  'reply pass (seat0) vs none, iva mirror': cell(['iva', 'iva'], [NOW, BEFORE]),
  'reply pass (seat0) vs none, oru mirror': cell(['oru', 'oru'], [NOW, BEFORE]),
  'reply pass as iva vs none as oru': cell(['iva', 'oru'], [NOW, BEFORE]),
  'none as iva vs reply pass as oru': cell(['iva', 'oru'], [BEFORE, NOW]),
  'no reply pass on either side, iva vs oru': cell(['iva', 'oru'], [BEFORE, BEFORE]),
  playsPerGame: Object.fromEntries(Object.entries(usage).sort((a, b) => b[1] - a[1]).map(([id, n]) => [`${id} ${CARDS[id].name}`, Math.round((100 * n) / N) / 100])),
  failures: fails, ms: Date.now() - t0,
};
console.log(JSON.stringify(report, null, 1));
if (fails.length) process.exit(1);
