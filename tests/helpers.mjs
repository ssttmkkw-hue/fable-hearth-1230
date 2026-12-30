import { createMatch, apply, makeMinion } from '../js/engine.js';
import { PRESETS } from '../js/cards.js';
import { chooseAction, chooseMulligan } from '../js/ai.js';

export const DECKS = { iva: PRESETS['preset-iva'], oru: PRESETS['preset-oru'] };

/** Controlled main-phase position. Seat 0 is active unless stated. */
export function fixture({ keepers = ['iva', 'oru'], active = 0, mana = 10, p0 = {}, p1 = {} } = {}) {
  const s = createMatch({ seed: 7, decks: keepers.map((k) => DECKS[k]), first: active });
  s.phase = 'main'; s.turn = 5; s.active = active;
  [p0, p1].forEach((cfg, i) => {
    const p = s.players[i];
    p.mulled = true; p.maxMana = cfg.maxMana ?? mana; p.mana = cfg.mana ?? mana;
    p.hand = (cfg.hand || []).map((id) => ({ iid: 'c' + s.nextId++, id }));
    if (cfg.deck) p.deck = cfg.deck.map((id) => ({ iid: 'c' + s.nextId++, id }));
    p.board = (cfg.board || []).map((b) => {
      const [id, props] = Array.isArray(b) ? b : [b, {}];
      return Object.assign(makeMinion(s, id), { sleeping: false }, props);
    });
    Object.assign(p.hero, cfg.hero || {});
    if (cfg.fatigue) p.fatigue = cfg.fatigue;
  });
  return s;
}
export const act = (s, a) => apply(s, a, { record: true });
export const hand = (s, pl, i = 0) => s.players[pl].hand[i].iid;
export const unit = (s, pl, i = 0) => s.players[pl].board[i];

/** Bot vs bot duel. Returns summary; throws on illegal bot action or stall. */
export function duel(seed, keepers, first) {
  const s = createMatch({ seed, decks: keepers.map((k) => DECKS[k]), first });
  for (const pl of [0, 1]) {
    const r = apply(s, { type: 'mulligan', player: pl, replace: chooseMulligan(s, pl) });
    if (!r.ok) throw new Error('mulligan ' + r.error);
  }
  let steps = 0, perTurn = 0, turn = s.turn;
  while (s.phase !== 'over') {
    if (++steps > 4000) throw new Error('stall seed ' + seed);
    if (s.turn !== turn) { turn = s.turn; perTurn = 0; }
    const a = ++perTurn > 60 ? { type: 'end' } : chooseAction(s);
    const r = apply(s, a);
    if (!r.ok) throw new Error(`illegal ${JSON.stringify(a)}: ${r.error} seed ${seed}`);
  }
  return { winner: s.winner, turns: s.turn, reason: s.reason, first: s.first, steps };
}
