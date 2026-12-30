// Baseline opponent. Uses only legal actions and a determinized view that hides
// the other hand, both deck orders and future draws. Short two-step lookahead.
import { CARDS } from './cards.js';
import { apply, clone, legalActions, other, availableMana } from './engine.js';

const UNKNOWN = 'N05'; // placeholder identity for hidden cards; never inspected by the evaluator

function localRng(seed) {
  let a = seed | 0;
  return () => {
    let t = (a = (a + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A copy of the match as seen from seat `pl`: hidden cards are anonymised and own deck order is scrambled. */
export function viewFor(s, pl) {
  const v = clone(s);
  const opp = v.players[other(pl)];
  for (const c of opp.hand) c.id = UNKNOWN;
  for (const c of opp.deck) c.id = UNKNOWN;
  const r = localRng((s.seed ^ (s.turn * 7919) ^ (pl * 104729)) + v.players[pl].hand.length);
  const d = v.players[pl].deck;
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return v;
}

export function chooseMulligan(s, pl) {
  const seen = new Set(), out = [];
  for (const c of s.players[pl].hand) {
    const cost = CARDS[c.id].cost;
    if (cost >= 4 || (cost >= 3 && seen.has(c.id))) out.push(c.iid);
    seen.add(c.id);
  }
  return out;
}

export const WEIGHTS = {
  iva: { own: 0.45, foe: 1.0, board: 1.0, foeBoard: 1.1 },
  oru: { own: 0.8, foe: 0.65, board: 1.1, foeBoard: 1.1 },
};

function minionValue(m) {
  return 0.6 + m.atk * 1.15 + m.hp * 0.9 + (m.guard ? 0.5 + m.hp * 0.1 : 0) + (m.shell ? 0.8 + m.atk * 0.25 : 0);
}

export function evaluate(s, me) {
  if (s.phase === 'over') return s.winner === me ? 1e6 : s.winner === 'draw' ? -5e5 : -1e6;
  const p = s.players[me], o = s.players[other(me)];
  const w = WEIGHTS[p.keeper] || WEIGHTS.iva;
  const myLife = p.hero.hp + p.hero.armor, foeLife = o.hero.hp + o.hero.armor;
  let v = myLife * w.own - foeLife * w.foe;
  // Being close to death matters more than the linear count suggests.
  const threat = o.board.reduce((n, m) => n + Math.max(0, m.atk), 0);
  if (myLife <= threat + 2) v -= 6;
  if (foeLife <= 6) v += (7 - foeLife) * 0.6;
  for (const m of p.board) v += minionValue(m) * w.board;
  for (const m of o.board) v -= minionValue(m) * w.foeBoard * w.board;
  v += p.hand.length * 0.55;
  v += availableMana(p) * 0.01;
  return v;
}

function simulate(s, a) {
  const c = clone(s);
  return apply(c, a).ok ? c : null;
}

/** Pick the next action for the active seat. Always returns a legal action. */
export function chooseAction(real, pl = real.active) {
  const s = viewFor(real, pl);
  const acts = legalActions(s, { compact: true }).filter((a) => a.type !== 'end');
  const base = evaluate(s, pl);
  let best = null, bestV = base + 0.05;
  const p = s.players[pl];
  for (const a of acts) {
    // Reserve Bell is only worth a card when it unlocks something this turn.
    if (a.type === 'play' && p.hand.find((c) => c.iid === a.card).id === 'BELL') {
      const avail = availableMana(p);
      const unlocks = p.hand.some((c) => CARDS[c.id].cost === avail + 1) || (!p.powerUsed && avail === 1);
      if (!unlocks) continue;
      if (bestV < base + 0.06) { best = a; bestV = base + 0.06; }
      continue;
    }
    const s1 = simulate(s, a);
    if (!s1) continue;
    let v = evaluate(s1, pl);
    if (s1.phase !== 'over') {
      for (const b of legalActions(s1, { compact: true })) {
        if (b.type === 'end') continue;
        const s2 = simulate(s1, b);
        if (s2) v = Math.max(v, evaluate(s2, pl) - 0.02);
      }
    }
    if (v > bestV) { bestV = v; best = a; }
  }
  return best || { type: 'end' };
}
