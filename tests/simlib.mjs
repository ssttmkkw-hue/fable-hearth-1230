// Shared bot-versus-bot harness for the simulation scripts. Lists are {keeper, name, cards: id[]}.
import { createMatch, apply } from '../js/engine.js';
import { chooseAction, chooseMulligan } from '../js/ai.js';

/** Play one seeded duel. opts[seat] goes to chooseAction (level, replies). usage collects plays per card id. */
export function play(seed, decks, first, opts = [{}, {}], usage = null) {
  const s = createMatch({ seed, decks, first });
  for (const pl of [0, 1]) apply(s, { type: 'mulligan', player: pl, replace: chooseMulligan(s, pl) });
  let steps = 0, per = 0, turn = s.turn;
  while (s.phase !== 'over') {
    if (++steps > 5000) throw new Error('stall seed ' + seed);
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

/** N duels between two lists, alternating who starts. Percentages are of finished games. */
export function series(n, seed, decks, opts = [{}, {}], fails = [], usage = null) {
  const out = { games: 0, seat0: 0, seat1: 0, draw: 0, firstWins: 0, fatigue: 0, turns: [] };
  for (let i = 0; i < n; i++) {
    try {
      const s = play(seed + i, decks, i % 2, opts, usage);
      out.games++;
      if (s.winner === 'draw') out.draw++;
      else { out['seat' + s.winner]++; if (s.winner === s.first) out.firstWins++; }
      if (s.reason === 'fatigue') out.fatigue++;
      out.turns.push(s.turn);
    } catch (e) { fails.push(e.message); }
  }
  out.turns.sort((a, b) => a - b);
  const pct = (x) => Math.round((1000 * x) / Math.max(1, out.games)) / 10;
  return { games: out.games, seat0Pct: pct(out.seat0), seat1Pct: pct(out.seat1), draws: out.draw, firstSeatPct: pct(out.firstWins), fatiguePct: pct(out.fatigue), medianTurns: out.turns[out.turns.length >> 1], p10: out.turns[Math.floor(out.turns.length * 0.1)], p90: out.turns[Math.floor(out.turns.length * 0.9)] };
}
export function rng(seed) { let a = seed | 0; return () => { let t = (a = (a + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
