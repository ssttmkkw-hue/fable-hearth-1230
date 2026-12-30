// Opponent. Plans on a determinized copy that hides the other hand, both deck orders and
// future draws, using the same legal actions as the human. Each decision runs a cheap
// lethal pass, then a bounded beam search over short sequences, and returns one action.
// The caller applies it and asks again, so the plan is recomputed after every resolved step.
import { CARDS, KEEPERS } from './cards.js';
import { apply, clone, legalActions, other, availableMana, atkOf } from './engine.js';

const UNKNOWN = 'N05'; // placeholder identity for hidden cards; never inspected by the evaluator

export const SEARCH = { width: 10, depth: 5, nodes: 2600, lethalNodes: 5000, lethalDepth: 12, replies: 6 };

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

/** Keep a 1–3 curve: replace 4+ cost cards, second copies of 3-cost cards and a third cheap copy. */
export function chooseMulligan(s, pl) {
  const seen = new Map(), out = [];
  const p = s.players[pl];
  const cheap = p.hand.filter((c) => CARDS[c.id].cost <= 2 && CARDS[c.id].type === 'minion').length;
  for (const c of p.hand) {
    const def = CARDS[c.id], n = seen.get(c.id) || 0;
    seen.set(c.id, n + 1);
    if (def.cost >= 4 || (def.cost >= 3 && n >= 1)) out.push(c.iid);
    // reactive spells are dead weight without an early body to play first
    else if (def.type === 'spell' && def.target && !cheap) out.push(c.iid);
  }
  return out;
}

// Iva leans on pressure, Oru on stabilising. `face` scales damage dealt to the enemy keeper,
// `life` own survival, `board`/`foeBoard` the two rows.
export const WEIGHTS = {
  iva: { life: 0.5, face: 1.0, board: 1.0, foeBoard: 1.05, card: 0.9, low: 12, finish: 12, clock: 0.35 },
  oru: { life: 0.85, face: 0.6, board: 1.1, foeBoard: 1.25, card: 1.1, low: 15, finish: 8, clock: 0.25 },
};

function minionValue(m) {
  const def = CARDS[m.id];
  let v = 0.7 + m.atk * 1.1 + m.hp * 0.9;
  if (m.guard) v += 0.6 + m.hp * 0.15;
  if (m.shell) v += 0.7 + m.atk * 0.3;
  if (def.lastLight) v += 0.8;
  return v;
}
const cardValue = (id) => (id === 'BELL' ? 0.3 : 0.6 + CARDS[id].cost * 0.22);

/** Damage the visible enemy row can push past my Guards next turn (plus a known power ping). */
export function incoming(s, me) {
  const p = s.players[me], o = s.players[other(me)];
  let atk = 0;
  for (const m of o.board) atk += Math.max(0, m.atk);
  let wall = 0;
  for (const m of p.board) if (m.guard) wall += m.hp + (m.shell ? 2 : 0);
  let n = Math.max(0, atk - wall);
  if (o.keeper === 'iva') n += 1;
  return n;
}

/**
 * Score a position at the end of `me`'s own actions. `root` carries what was known when
 * planning began, so cards drawn inside the simulation count as unknown cards.
 */
export function evaluate(s, me, root, replied = false) {
  if (s.phase === 'over') return s.winner === me ? 1e6 : s.winner === 'draw' ? -5e5 : -1e6;
  const p = s.players[me], o = s.players[other(me)];
  const w = WEIGHTS[p.keeper] || WEIGHTS.iva;
  const myLife = p.hero.hp + p.hero.armor, foeLife = o.hero.hp + o.hero.armor;
  let v = myLife * w.life - foeLife * w.face;
  // Life near zero is worth more than the linear count: low own life hurts, a low enemy invites the finish.
  v -= Math.max(0, w.low - myLife) * 0.45;
  v += Math.max(0, w.finish - foeLife) * 0.4;
  // Survival against the counterattack that is already on the table.
  // (Once the visible reply has been played out, that damage is already in the life totals.)
  if (!replied) {
    const inc = incoming(s, me);
    if (inc >= myLife) v -= 60;
    else if (inc + 3 >= myLife) v -= 7;
  } else {
    // What the row I keep can do on my next turn, and what the hidden hand might still add to theirs.
    v += clock(s, me) * w.clock;
    const burst = hiddenReach(o);
    if (burst >= myLife) v -= 9 * w.life;
  }
  // Fatigue that would finish me next turn is as good as lethal on board.
  if (!p.deck.length && p.fatigue + 1 >= myLife) v -= 25;
  for (const m of p.board) v += minionValue(m) * w.board;
  for (const m of o.board) v -= minionValue(m) * w.foeBoard;
  let fresh = 0;
  for (const c of p.hand) {
    if (!root || root.hand.has(c.iid)) v += cardValue(c.id) * w.card;
    else { fresh++; v += 1.15 * w.card; }
  }
  if (root) {
    const burned = root.deck - p.deck.length - fresh;
    if (burned > 0) v -= burned * 2.5;
  }
  v += availableMana(p) * 0.01;
  return v;
}

/** Keeper damage my surviving row threatens next turn: attack that gets past their Guards. */
function clock(s, me) {
  const p = s.players[me], o = s.players[other(me)];
  let atk = 0, wall = 0;
  for (const m of p.board) atk += Math.max(0, m.atk);
  for (const m of o.board) if (m.guard) wall += m.hp + (m.shell ? 2 : 0);
  const n = Math.max(0, atk - wall), life = o.hero.hp + o.hero.armor;
  return n >= life ? n + 6 : n;
}
/** A public-information guess at damage from cards I cannot see: hand size, crystals and crew only. */
function hiddenReach(o) {
  if (!o.hand.length) return o.keeper === 'iva' ? 1 : 0;
  const mana = Math.min(10, o.maxMana + 1);
  return o.keeper === 'iva' ? Math.min(mana, 2 + o.hand.length * 2) : Math.min(3, o.hand.length);
}

/**
 * The reply already visible on the table: the other side's attacks and power, chosen greedily
 * by their own evaluation. Cards in their hand are unknown and are not played.
 */
export function simulateReply(leaf, me) {
  const c = clone(leaf), foe = other(me);
  if (!apply(c, { type: 'end' }).ok) return c;
  for (let step = 0; step < 8 && c.phase === 'main' && c.active === foe; step++) {
    let best = null, bestV = evaluate(c, foe, null) + 0.01;
    for (const a of legalActions(c, { compact: true })) {
      if (a.type !== 'attack' && a.type !== 'power') continue;
      const n = clone(c);
      if (!apply(n, a).ok) continue;
      const v = evaluate(n, foe, null);
      if (v > bestV) { bestV = v; best = n; }
    }
    if (!best) break;
    Object.assign(c, best);
  }
  return c;
}

const snapshot = (s, pl) => ({ hand: new Set(s.players[pl].hand.map((c) => c.iid)), deck: s.players[pl].deck.length });

function stateKey(s, pl, root) {
  const p = s.players[pl], o = s.players[other(pl)];
  const mk = (m) => `${m.id}.${m.atk}.${m.temp}.${m.hp}.${m.maxHp}.${+m.guard}${+m.shell}${+m.sleeping}${+m.attacked}`;
  return [p.hero.hp, p.hero.armor, p.mana, p.bonus, +p.powerUsed, p.fatigue, p.deck.length, o.hero.hp, o.hero.armor,
    p.hand.map((c) => (root.hand.has(c.iid) ? c.id : '?')).sort().join(),
    p.board.map(mk).sort().join(), o.board.map(mk).join()].join('|');
}

/** Legal non-End actions using only cards known at the root; identical copies and equal targets collapse. */
function options(s, pl, root) {
  const p = s.players[pl], o = s.players[other(pl)], out = [], seen = new Set();
  const sig = (id) => {
    if (!id) return '';
    if (id[0] === 'h') return id;
    const m = p.board.find((x) => x.iid === id) || o.board.find((x) => x.iid === id);
    return m ? `${m.id}.${m.atk}.${m.temp}.${m.hp}.${+m.guard}${+m.shell}${+m.sleeping}${+m.attacked}` : id;
  };
  for (const a of legalActions(s, { compact: true })) {
    if (a.type === 'end') continue;
    let k;
    if (a.type === 'play') {
      if (!root.hand.has(a.card)) continue;
      k = 'p' + p.hand.find((c) => c.iid === a.card).id + '>' + sig(a.target);
    } else if (a.type === 'attack') k = 'a' + sig(a.source) + '>' + sig(a.target);
    else k = 'w>' + sig(a.target);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(a);
  }
  return out;
}

// ---------- lethal pass ----------
/** Generous upper bound on keeper damage still available this turn (ignores mana and Guards). */
function reach(s, pl, root) {
  const p = s.players[pl];
  let ready = 0, dmg = 0, each = 0, single = 0;
  for (const m of p.board) if (!m.attacked && !m.sleeping) { ready++; dmg += atkOf(m); }
  for (const c of p.hand) {
    if (!root.hand.has(c.iid)) continue;
    const def = CARDS[c.id];
    for (const op of [...(def.spell || []), ...(def.arrival || [])]) {
      if (op.op === 'damage' && (op.who === 'enemyHero' || (op.who === 'target' && def.target === 'enemyChar'))) dmg += op.n;
      else if (op.op === 'tempAtk' || op.op === 'buff') {
        const n = op.n || op.atk || 0;
        if (op.who === 'target') single += n; else each += n;
      }
    }
  }
  if (!p.powerUsed && KEEPERS[p.keeper].power.ops[0].op === 'damage') dmg += KEEPERS[p.keeper].power.ops[0].n;
  return dmg + (ready ? single + each * ready : 0);
}
const lethalUseful = (s, pl, a) => {
  if (a.type !== 'play') return true;
  const def = CARDS[s.players[pl].hand.find((c) => c.iid === a.card).id];
  if (def.type === 'spell') return !def.spell.every((op) => op.op === 'heal' || op.op === 'armor' || op.op === 'draw' || op.op === 'summon' || op.op === 'grant');
  return !!def.arrival || def.kw.includes('surge');
};

/** Depth-first search for a sequence that wins this turn. Returns its first action or null. */
export function findLethal(s, pl, root, budget = SEARCH.lethalNodes, deadline = Infinity) {
  const foe = s.players[other(pl)];
  if (reach(s, pl, root) < foe.hero.hp + foe.hero.armor) return null;
  const seen = new Set();
  let nodes = 0;
  const face = (st, a) => {
    if (a.target !== foe.hero.id) return 0;
    if (a.type === 'attack') return 10 + atkOf(st.players[pl].board.find((m) => m.iid === a.source));
    return 5;
  };
  const dfs = (st, depth) => {
    const f = st.players[other(pl)].hero;
    if (depth >= SEARCH.lethalDepth || reach(st, pl, root) < f.hp + f.armor) return false;
    const acts = options(st, pl, root).filter((a) => lethalUseful(st, pl, a));
    // buffs and removal first, then the biggest swings at the keeper last so they benefit
    acts.sort((a, b) => face(st, a) - face(st, b));
    // try direct finishing blows first when they alone are enough
    for (const a of acts.slice().reverse()) {
      if (++nodes > budget || (nodes % 64 === 0 && now() > deadline)) return false;
      const c = clone(st);
      if (!apply(c, a).ok) continue;
      if (c.phase === 'over') { if (c.winner === pl) return a; continue; }
      const k = stateKey(c, pl, root);
      if (seen.has(k)) continue;
      seen.add(k);
      if (dfs(c, depth + 1)) return a;
    }
    return false;
  };
  return dfs(s, 0) || null;
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// ---------- beam search ----------
/** Ranking inside the beam also credits what a line can still do this turn. */
function promise(s, pl) {
  const p = s.players[pl];
  let v = availableMana(p) * 0.3;
  for (const m of p.board) if (!m.attacked && (!m.sleeping || m.surge)) v += atkOf(m) * 0.55;
  return v;
}

/**
 * Pick the next action for the active seat. Always returns a legal action.
 * opts.timeMs caps wall time (the UI passes one); the node budgets keep tests deterministic.
 */
export function chooseAction(real, pl = real.active, opts = {}) {
  const s = viewFor(real, pl);
  const root = snapshot(s, pl);
  const deadline = opts.timeMs ? now() + opts.timeMs : Infinity;
  const stats = opts.stats || {};
  stats.nodes = 0; stats.lethal = false; stats.cut = false;

  const kill = findLethal(s, pl, root, SEARCH.lethalNodes, deadline);
  if (kill) { stats.lethal = true; return kill; }

  const noise = localRng((real.seed ^ (real.turn * 31337)) + real.players[pl].hand.length * 97 + real.players[pl].mana * 13);
  const pass = evaluate(s, pl, root);
  let best = { type: 'end' }, bestV = pass + 0.05;
  const leaves = [{ s, first: best, v: bestV }];
  let beam = [{ s, first: null }];
  const seen = new Set([stateKey(s, pl, root)]);
  search:
  for (let depth = 0; depth < SEARCH.depth && beam.length; depth++) {
    const next = [];
    for (const node of beam) {
      for (const a of options(node.s, pl, root)) {
        if (++stats.nodes > SEARCH.nodes || (stats.nodes % 32 === 0 && now() > deadline)) { stats.cut = true; break search; }
        const c = clone(node.s);
        if (!apply(c, a).ok) continue;
        const first = node.first || a;
        if (c.phase === 'over') {
          if (c.winner === pl) return first;
          continue;
        }
        const k = stateKey(c, pl, root);
        if (seen.has(k)) continue;
        seen.add(k);
        // seeded jitter far below any real difference: equal lines are chosen consistently per position
        const v = evaluate(c, pl, root) + noise() * 0.02 - depth * 0.004;
        if (v > bestV) { bestV = v; best = first; }
        leaves.push({ s: c, first, v });
        next.push({ s: c, first, rank: v + promise(c, pl) });
      }
    }
    next.sort((x, y) => y.rank - x.rank);
    beam = next.slice(0, SEARCH.width);
  }
  // Second opinion on the strongest lines: play out the reply that is already on the table
  // and keep the line that looks best afterwards.
  const k = opts.replies ?? SEARCH.replies;
  if (k > 0 && leaves.length > 1) {
    leaves.sort((x, y) => y.v - x.v);
    let top = -Infinity;
    for (const leaf of leaves.slice(0, k)) {
      if (now() > deadline) { stats.cut = true; break; }
      const after = simulateReply(leaf.s, pl);
      const v = evaluate(after, pl, root, true) + leaf.v * 0.25;
      if (v > top) { top = v; best = leaf.first; }
    }
  }
  return best;
}
