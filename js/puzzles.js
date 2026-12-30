// Tactical challenges: fixed positions played on the standard rules engine. No DOM here.
// A puzzle is data: a position, a goal the engine state can be judged against, a hint and a
// scripted solution that the tests replay. There is no puzzle-specific rule anywhere.
import { CARDS } from './cards.js';
import { createMatch, makeMinion, apply } from './engine.js';

const FILL = Array(12).fill('N05');

/**
 * Goals.
 *  win      defeat the enemy keeper before ending the turn.
 *  end      end the turn with `test(state)` true (the position is judged as you press End Turn).
 *  survive  end the turn, let the opponent play theirs, and still stand when play returns.
 */
export const PUZZLES = Object.freeze([
  {
    id: 'first-spark', title: 'First Spark', level: 1, goal: 'win',
    brief: 'Defeat Oru this turn.',
    hint: 'A Guard only stops attacks. Spark Tongs can remove it, and your power still has mana left.',
    keepers: ['iva', 'oru'], mana: 4,
    me: { hand: ['K04'], board: ['N05', 'K06'] },
    foe: { hero: { hp: 6 }, board: ['N01'] },
    solution: [{ play: 'K04', target: 'e0' }, { attack: 'f0', target: 'eh' }, { attack: 'f1', target: 'eh' }, { power: 'eh' }],
    trap: [{ attack: 'f1', target: 'e0' }, { attack: 'f0', target: 'eh' }, { play: 'K04', target: 'eh' }],
  },
  {
    id: 'ring-the-bell', title: 'Ring the Bell', level: 1, goal: 'win',
    brief: 'Defeat Oru this turn. He has 17 health.',
    hint: 'Attack bonuses only help minions that have not attacked yet. Play both cards first.',
    keepers: ['iva', 'oru'], mana: 7,
    me: { hand: ['K07', 'K10'], board: ['WICK', 'WICK', 'WICK', 'K01'] },
    foe: { hero: { hp: 17 } },
    solution: [{ play: 'K07' }, { play: 'K10' }, { attack: 'f0', target: 'eh' }, { attack: 'f1', target: 'eh' }, { attack: 'f2', target: 'eh' }, { attack: 'f3', target: 'eh' }],
    trap: [{ attack: 'f3', target: 'eh' }, { play: 'K07' }, { play: 'K10' }, { attack: 'f0', target: 'eh' }, { attack: 'f1', target: 'eh' }, { attack: 'f2', target: 'eh' }],
  },
  {
    id: 'shell-game', title: 'Shell Game', level: 2, goal: 'end',
    brief: 'Destroy both enemy minions and end the turn with three minions of your own.',
    hint: 'A Shell swallows one whole hit, however large. Put one on the minion that has to face the Ram.',
    keepers: ['oru', 'iva'], mana: 5,
    me: { hand: ['T07', 'T04'], board: ['T01', 'N05'] },
    foe: { board: ['N19', 'K01'] },
    test: (s) => s.players[1].board.length === 0 && s.players[0].board.length === 3,
    solution: [{ attack: 'f0', target: 'e1' }, { play: 'T04', target: 'f1' }, { attack: 'f1', target: 'e0' }, { play: 'T07' }, { attack: 'f2', target: 'e0' }],
    trap: [{ play: 'T07' }, { attack: 'f2', target: 'e1' }, { play: 'T04', target: 'f1' }, { attack: 'f1', target: 'e0' }, { attack: 'f0', target: 'e0' }],
  },
  {
    id: 'thin-purse', title: 'Thin Purse', level: 2, goal: 'win',
    brief: 'Defeat Oru this turn with three crystals and a Reserve Bell.',
    hint: 'One minion clears the way and the other carries every bonus you can afford.',
    keepers: ['iva', 'oru'], mana: 3, maxMana: 3,
    me: { hand: ['BELL', 'K02', 'N14', 'K03'], board: ['N12', 'N02'] },
    foe: { hero: { hp: 8 }, board: ['N01'] },
    solution: [{ attack: 'f1', target: 'e0' }, { play: 'BELL' }, { play: 'N14', target: 'f0' }, { play: 'K02', target: 'f0' }, { attack: 'f0', target: 'eh' }],
    trap: [{ attack: 'f1', target: 'e0' }, { play: 'BELL' }, { play: 'K03' }, { play: 'K02', target: 'f0' }, { attack: 'f0', target: 'eh' }],
  },
  {
    id: 'hold-the-gate', title: 'Hold the Gate', level: 2, goal: 'survive',
    brief: 'Survive Iva\'s next turn. Her hand is empty, but her power still deals 1.',
    hint: 'Two Guards cannot soak up five attackers. Thin the row first, even though the Kits bite back as they go.',
    keepers: ['oru', 'iva'], mana: 6,
    me: { hero: { hp: 6 }, hand: ['T08', 'T03', 'N10', 'N15'], board: [] },
    foe: { board: ['K01', 'K01', 'K03', 'N12', 'N19'], maxMana: 9 },
    solution: [{ play: 'T08' }, { play: 'T03' }],
    trap: [{ play: 'N15' }, { play: 'T03' }],
  },
  {
    id: 'own-goal', title: 'Friendly Fire', level: 3, goal: 'win',
    brief: 'Defeat Oru this turn. Two Guards stand in the way.',
    hint: 'The Ash Sail Barge does its best work as it sinks. Something in your hand can sink it.',
    keepers: ['iva', 'oru'], mana: 7,
    me: { hand: ['K08', 'K09'], board: [['K11', { hp: 2 }], 'N16'] },
    foe: { hero: { hp: 6 }, board: ['N10', ['N15', { hp: 4 }]] },
    solution: [{ play: 'K08' }, { attack: 'f0', target: 'eh' }, { play: 'K09', target: 'eh' }],
    trap: [{ attack: 'f0', target: 'e0' }, { attack: 'f0', target: 'e0' }, { play: 'K09', target: 'eh' }, { power: 'eh' }],
  },
  {
    id: 'short-fuse', title: 'Short Fuse', level: 3, goal: 'win',
    brief: 'Defeat Oru this turn. Your Kits only just arrived and cannot attack.',
    hint: 'A Coalfoot Kit hurts the enemy keeper when it is destroyed, whoever destroys it.',
    keepers: ['iva', 'oru'], mana: 8,
    me: { hand: ['K01', 'K08', 'K04', 'K03'], board: [['K01', { sleeping: true }], ['K01', { sleeping: true }]] },
    foe: { hero: { hp: 6 }, board: ['N21'] },
    solution: [{ play: 'K01' }, { play: 'K08' }, { play: 'K04', target: 'eh' }, { power: 'eh' }],
    trap: [{ play: 'K08' }, { play: 'K01' }, { play: 'K04', target: 'eh' }, { power: 'eh' }],
  },
  {
    id: 'dry-well', title: 'Dry Well', level: 3, goal: 'survive',
    brief: 'Your deck is empty and your next draw deals 3. Survive Iva\'s turn and that draw.',
    hint: 'Every draw from an empty deck hurts more than the last, and one of your cards draws. Spend all five crystals elsewhere.',
    keepers: ['oru', 'iva'], mana: 5,
    me: { hero: { hp: 3 }, hand: ['T05', 'T02', 'T03', 'T06'], board: [], deck: [], fatigue: 2 },
    foe: { board: ['K03', 'K06', 'N05'], maxMana: 8 },
    solution: [{ play: 'T02', target: 'fh' }, { play: 'T03' }, { power: 'fh' }],
    trap: [{ play: 'T05' }, { play: 'T02', target: 'fh' }, { play: 'T03' }],
  },
  // Round 11: one position for each conditional keyword. The order of the same cards decides it.
  {
    id: 'wreck-and-rebuild', title: 'Wreck and Rebuild', level: 2, goal: 'end',
    brief: 'Clear the enemy row and end the turn with five minions of your own.',
    hint: 'Salvage only pays if one of your minions has already died this turn. One of your three is cheap enough to lose.',
    keepers: ['iva', 'oru'], mana: 3,
    me: { hand: ['N25'], board: ['N02', 'N05', 'N01'] },
    foe: { board: [['N05', { hp: 2 }]] },
    test: (s) => s.players[1].board.length === 0 && s.players[0].board.length === 5,
    solution: [{ attack: 'f0', target: 'e0' }, { play: 'N25' }],
    trap: [{ play: 'N25' }, { attack: 'f1', target: 'e0' }],
  },
  {
    id: 'second-voice', title: 'Second Voice', level: 2, goal: 'win',
    brief: 'Defeat Oru this turn. He has 7 health and a Guard.',
    hint: 'Furnace Soloist only sings after a spell. You hold two spells: play at least one of them before her.',
    keepers: ['iva', 'oru'], mana: 6,
    me: { hand: ['K14', 'K04', 'K02'], board: ['N05'] },
    foe: { hero: { hp: 7 }, board: ['N01'] },
    solution: [{ play: 'K04', target: 'e0' }, { play: 'K14' }, { play: 'K02', target: 'f0' }, { attack: 'f0', target: 'eh' }],
    trap: [{ play: 'K14' }, { play: 'K04', target: 'e0' }, { play: 'K02', target: 'f0' }, { attack: 'f0', target: 'eh' }],
  },
  {
    id: 'full-sail', title: 'Full Sail', level: 3, goal: 'win',
    brief: 'Defeat Oru this turn. Two wounded Guards stand in the way.',
    hint: 'Slag Drummer needs three minions already on your row before he arrives. You have two, and a basket.',
    keepers: ['iva', 'oru'], mana: 5,
    me: { hand: ['K15', 'N03'], board: ['K06', 'N05'] },
    foe: { hero: { hp: 5 }, board: [['N01', { hp: 1 }], ['N01', { hp: 1 }]] },
    solution: [{ play: 'N03' }, { play: 'K15' }, { attack: 'f0', target: 'eh' }, { attack: 'f1', target: 'eh' }],
    trap: [{ play: 'K15' }, { play: 'N03' }, { attack: 'f0', target: 'e0' }, { attack: 'f1', target: 'e0' }],
  },
  // Round 12: Resound. The reverse of Second Voice: here the minion has to come before the spells.
  {
    id: 'ring-twice', title: 'Ring Twice', level: 2, goal: 'win',
    brief: 'Defeat Oru this turn. He has 7 health and no Guard.',
    hint: 'Anvil Chorister answers every spell you play while she is in play, and only then. Your Beetle hits for 5 with Quick Temper; she has to supply the rest.',
    keepers: ['iva', 'oru'], mana: 5,
    me: { hand: ['K02', 'N03', 'K16'], board: ['N05'] },
    foe: { hero: { hp: 7 } },
    solution: [{ play: 'K16' }, { play: 'K02', target: 'f0' }, { play: 'N03' }, { attack: 'f0', target: 'eh' }],
    trap: [{ play: 'K02', target: 'f0' }, { play: 'N03' }, { play: 'K16' }, { attack: 'f0', target: 'eh' }],
  },
  // Round 13: Vigil. The reflex to attack with everything is the trap; the lanterns pay only if they stand still.
  {
    id: 'keep-the-lamps', title: 'Keep the Lamps', level: 2, goal: 'survive',
    brief: 'Survive Oru\'s next turn. You have 5 health and his row hits for 10.',
    hint: 'A Vigil minion pays at the end of your turn only if it did not attack, and that includes one played this turn. Count the armor three Herons give against the 10 that is coming.',
    keepers: ['iva', 'oru'], mana: 3,
    me: { hero: { hp: 5 }, hand: ['N29'], board: ['N29', 'N29'] },
    foe: { maxMana: 1, board: ['N21', 'N15', 'N10'] },
    solution: [{ play: 'N29' }],
    trap: [{ attack: 'f0', target: 'e2' }, { attack: 'f1', target: 'e2' }, { play: 'N29' }],
  },
  // Round 14: three keywords on one spell. Kiln Spill hurts the Boar (Grit), is heard by the Chorister (Resound)
  // and opens the way for the Soloist (Slipstream); the order of the two cards in hand is the whole puzzle.
  {
    id: 'struck-thrice', title: 'Struck Thrice', level: 3, goal: 'win',
    brief: 'Defeat Oru this turn. He has 10 health behind a Knotmouse.',
    hint: 'Kiln Spill hurts your own minions too. Clinker Boar pays when it is hurt and lives, Anvil Chorister answers every spell, and Furnace Soloist wants a spell played before her. One spell can do all three.',
    keepers: ['iva', 'oru'], mana: 6,
    me: { hand: ['K08', 'K14'], board: ['K18', 'K16'] },
    foe: { hero: { hp: 10 }, board: ['N01'] },
    solution: [{ play: 'K08' }, { play: 'K14' }, { attack: 'f0', target: 'eh' }, { attack: 'f1', target: 'eh' }],
    trap: [{ play: 'K14' }, { play: 'K08' }, { attack: 'f0', target: 'eh' }, { attack: 'f1', target: 'eh' }],
  },
  // Round 15: Grit from the other side of the table. Every blow the guarding Boar survives costs 2 health,
  // and the solver has 2. Only the Ram kills it outright; softening it first is the trap.
  {
    id: 'mind-the-boar', title: 'Mind the Boar', level: 2, goal: 'win',
    brief: 'Defeat the rival founder this turn. She has 5 health behind a guarding Clinker Boar, and you have 2.',
    hint: 'Clinker Boar deals 2 to you each time it is hurt and lives, and 2 is all you have. Aim at it and a red tag shows when a blow would leave it standing. One of your minions hits hard enough to leave no Boar at all.',
    keepers: ['iva', 'iva'], mana: 4,
    me: { hero: { hp: 2 }, hand: ['K04'], board: ['N19', 'N05'] },
    foe: { hero: { hp: 5 }, board: [['K18', { guard: true }]] },
    solution: [{ attack: 'f0', target: 'e0' }, { attack: 'f1', target: 'eh' }, { play: 'K04', target: 'eh' }, { power: 'eh' }],
    trap: [{ play: 'K04', target: 'e0' }],
  },
  // Round 16: Sortie. The Raider's sweep after its attack is the extra point of damage on both Guards,
  // but only if it attacks the larger one and the smaller one is still there to be swept.
  {
    id: 'out-and-back', title: 'Out and Back', level: 2, goal: 'win',
    brief: 'Defeat Oru this turn. He has 5 health behind two Guards.',
    hint: 'Slagline Raider deals 1 to every enemy minion after an attack it survives. Send it at the Guard that needs the most damage, and let the sweep and Hot Rivet finish both.',
    keepers: ['iva', 'oru'], mana: 2,
    me: { hand: [], board: ['K19', 'K06', 'N05'] },
    foe: { hero: { hp: 5 }, board: ['N10', 'N01'] },
    solution: [{ attack: 'f0', target: 'e0' }, { power: 'e0' }, { attack: 'f1', target: 'eh' }, { attack: 'f2', target: 'eh' }],
    trap: [{ attack: 'f0', target: 'e1' }, { attack: 'f1', target: 'e0' }, { attack: 'f2', target: 'eh' }, { power: 'eh' }],
  },
]);
export const PUZZLE_IDS = Object.freeze(PUZZLES.map((p) => p.id));
export const puzzleById = (id) => PUZZLES.find((p) => p.id === id) || null;

/** The opening position. Seat 0 is the solver and is always to move. */
export function puzzleState(def) {
  const s = createMatch({ seed: 4242, first: 0, decks: def.keepers.map((keeper, i) => ({ keeper, name: i ? 'Challenge' : def.title, cards: FILL })) });
  s.phase = 'main'; s.turn = 9; s.active = 0;
  [def.me, def.foe].forEach((cfg, i) => {
    const p = s.players[i];
    p.mulled = true;
    p.maxMana = cfg.maxMana ?? def.maxMana ?? def.mana;
    p.mana = i === 0 ? def.mana : p.maxMana;
    p.hand = (cfg.hand || []).map((id) => ({ iid: 'c' + s.nextId++, id }));
    p.deck = (cfg.deck || FILL).map((id) => ({ iid: 'c' + s.nextId++, id }));
    p.board = (cfg.board || []).map((b) => {
      const [id, props] = Array.isArray(b) ? b : [b, {}];
      return Object.assign(makeMinion(s, id), { sleeping: false }, props);
    });
    Object.assign(p.hero, cfg.hero || {});
    p.fatigue = cfg.fatigue || 0;
  });
  return s;
}

/**
 * Judge a position. `when` is 'action' (after any action of yours), 'end' (you are about to end
 * the turn; nothing has been applied) or 'back' (the opponent has finished and it is your turn).
 * Returns 'solved', 'failed' or null (keep playing).
 */
export function judge(def, s, when) {
  if (s.phase === 'over') return s.winner === 0 ? 'solved' : 'failed';
  if (when === 'end') {
    if (def.goal === 'win') return 'failed';
    if (def.goal === 'end') return def.test(s) ? 'solved' : 'failed';
    return null;
  }
  if (when === 'back') return def.goal === 'survive' ? 'solved' : 'failed';
  return null;
}

/** Turn one scripted step ({play|attack|power, target}) into an engine action for the current position. */
export function stepAction(s, step) {
  const me = s.players[0], foe = s.players[1];
  const at = (ref) => {
    if (ref === undefined) return undefined;
    if (ref === 'eh') return foe.hero.id;
    if (ref === 'fh') return me.hero.id;
    const m = (ref[0] === 'e' ? foe : me).board[+ref.slice(1)];
    return m ? m.iid : undefined;
  };
  if (step.play) {
    const card = me.hand.find((c) => c.id === step.play);
    const a = { type: 'play', card: card ? card.iid : '' };
    if (step.target !== undefined) a.target = at(step.target);
    return a;
  }
  if (step.attack) return { type: 'attack', source: at(step.attack), target: at(step.target) };
  if (step.power) return { type: 'power', target: at(step.power) };
  return { type: 'end' };
}

/**
 * Replay a script against a puzzle. `reply(state)` plays the opponent's whole turn for survive
 * goals. Returns 'solved', 'failed', or 'illegal:<reason>' when a step is refused.
 */
export function runScript(def, steps, reply) {
  const s = puzzleState(def);
  for (const step of steps) {
    const r = apply(s, stepAction(s, step));
    if (!r.ok) return 'illegal:' + r.error;
    const v = judge(def, s, 'action');
    if (v) return v;
  }
  const v = judge(def, s, 'end');
  if (v) return v;
  apply(s, { type: 'end' });
  if (s.phase === 'main' && s.active === 1 && reply) reply(s);
  return judge(def, s, s.phase === 'over' ? 'action' : 'back');
}

/** Card names a puzzle uses, for its list entry. */
export const puzzleCards = (def) => [...new Set([...(def.me.hand || [])])].map((id) => CARDS[id].name);
