// Round 9 (review of 2026-12-31 02:12): the Salvage keyword, its three cards, the two lists built
// on it, what the opponent does with it and what the deck advice says about it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, clone, legalActions, salvageReady, atkOf } from '../js/engine.js';
import { CARDS, COLLECTIBLE, KEYWORDS, RECIPES, PRESETS } from '../js/cards.js';
import { chooseAction, viewFor } from '../js/ai.js';
import { analyze, rolesOf } from '../js/insight.js';
import * as D from '../js/decks.js';
import { T, describe } from '../js/strings.js';
import { fixture, act, hand, unit } from './helpers.mjs';
import { series } from './simlib.mjs';

const eq = assert.equal;
const types = (r) => r.events.map((e) => e.t);
const cardIn = (s, pl, id) => s.players[pl].hand.find((c) => c.id === id).iid;
const names = (s, pl) => s.players[pl].board.map((m) => m.id);

test('salvage: catalog holds the three Salvage cards, and the three cards carry declarative effects', () => {
  assert.ok(COLLECTIBLE.length >= 51);
  assert.match(KEYWORDS.salvage.text, /died earlier this turn/);
  for (const id of ['N25', 'K13', 'T13']) assert.ok(Array.isArray(CARDS[id].salvage) && CARDS[id].salvage.length, id);
  eq(CARDS.N25.crew, 'common'); eq(CARDS.K13.crew, 'kiln'); eq(CARDS.T13.crew, 'tide');
  assert.deepEqual(D.keywordsOf(CARDS.T13).sort(), ['guard', 'salvage']);
});

test('salvage: a friendly combat death switches it on, and Quay Scavenger then brings two Wicklings', () => {
  const s = fixture({ mana: 4, p0: { hand: ['N25'], board: ['N02'] }, p1: { board: ['N05'] } });
  eq(salvageReady(s, 0), false);
  assert.ok(act(s, { type: 'attack', source: unit(s, 0).iid, target: unit(s, 1).iid }).ok);
  eq(s.players[0].board.length, 0); eq(salvageReady(s, 0), true); eq(salvageReady(s, 1), false);
  const r = act(s, { type: 'play', card: hand(s, 0) });
  assert.deepEqual(types(r), ['play', 'salvage', 'summon']);
  eq(r.events[0].salvage, true);
  assert.deepEqual(names(s, 0), ['N25', 'WICK', 'WICK']);
  eq(r.events[1].snap.players[0].fallen, 1, 'the condition is in the recorded snapshot');
});

test('salvage: without a friendly death the card is still legal and gives no bonus', () => {
  const s = fixture({ mana: 3, p0: { hand: ['N25'], board: ['N15'] }, p1: { board: ['WICK'] } });
  // an enemy death alone does not count
  assert.ok(act(s, { type: 'attack', source: unit(s, 0).iid, target: unit(s, 1).iid }).ok);
  eq(s.players[1].board.length, 0); eq(salvageReady(s, 0), false);
  const r = act(s, { type: 'play', card: hand(s, 0) });
  assert.deepEqual(types(r), ['play']); eq(r.events[0].salvage, false);
  assert.deepEqual(names(s, 0), ['N15', 'N25']);
});

test('salvage: a broken Shell is not a death', () => {
  const s = fixture({ mana: 4, p0: { hand: ['N25'], board: ['N06'] }, p1: { board: ['N05'] } });
  act(s, { type: 'attack', source: unit(s, 0).iid, target: unit(s, 1).iid });
  eq(unit(s, 0).shell, false); eq(s.players[0].board.length, 1);
  eq(salvageReady(s, 0), false);
  eq(types(act(s, { type: 'play', card: hand(s, 0) })).includes('salvage'), false);
});

test('salvage: a friendly damage death (Kiln Spill) and a generated Wickling both count', () => {
  const s = fixture({ mana: 10, p0: { hand: ['K08', 'N25'], board: ['WICK'] }, p1: { board: ['N15'] } });
  act(s, { type: 'play', card: cardIn(s, 0, 'K08') });
  eq(s.players[0].board.length, 0); eq(salvageReady(s, 0), true);
  act(s, { type: 'play', card: cardIn(s, 0, 'N25') });
  assert.deepEqual(names(s, 0), ['N25', 'WICK', 'WICK']);
});

test('salvage: several deaths do not multiply it and it stays on for every later card that turn', () => {
  const s = fixture({ keepers: ['oru', 'iva'], mana: 10, p0: { hand: ['N25', 'T13', 'T08'], board: ['WICK', 'WICK'] }, p1: { board: ['N05', 'N05'] } });
  for (const i of [0, 0]) act(s, { type: 'attack', source: unit(s, 0, 0).iid, target: unit(s, 1, i).iid });
  eq(s.players[0].board.length, 0); eq(s.players[0].fallen, 2);
  act(s, { type: 'play', card: cardIn(s, 0, 'N25') });
  eq(s.players[0].board.filter((m) => m.id === 'WICK').length, 2, 'two Wicklings, not four');
  const r = act(s, { type: 'play', card: cardIn(s, 0, 'T13') });
  assert.deepEqual(types(r), ['play', 'salvage', 'buff']);
  const keeper = s.players[0].board.find((m) => m.id === 'T13');
  eq(keeper.atk, 5); eq(keeper.hp, 6); eq(keeper.maxHp, 6); eq(keeper.guard, true); eq(keeper.sleeping, true);
});

test('salvage: it resets when the next turn begins, for both seats', () => {
  const s = fixture({ mana: 10, p0: { hand: ['N25'], board: ['N02'], deck: ['N05', 'N05'] }, p1: { hand: ['N25'], board: ['N05'], deck: ['N05', 'N05'] } });
  act(s, { type: 'attack', source: unit(s, 0).iid, target: unit(s, 1).iid });
  eq(s.players[0].fallen, 1);
  act(s, { type: 'end' });
  eq(s.players[0].fallen, 0); eq(s.players[1].fallen, 0); eq(salvageReady(s, 1), false);
  // my minion dying on the other seat's turn does not carry over to mine either
  act(s, { type: 'end' });
  eq(salvageReady(s, 0), false);
  eq(types(act(s, { type: 'play', card: cardIn(s, 0, 'N25') })).includes('salvage'), false);
});

test('salvage: Cinder Net needs an enemy minion, settles its damage, then draws only if Salvage was already on', () => {
  const none = fixture({ mana: 5, p0: { hand: ['K13'], board: ['N05'] }, p1: {} });
  eq(apply(none, { type: 'play', card: hand(none, 0) }).error, 'noTarget');
  eq(none.players[0].mana, 5);
  const face = fixture({ mana: 5, p0: { hand: ['K13'] }, p1: { board: ['N05'] } });
  eq(apply(face, { type: 'play', card: hand(face, 0), target: 'h1' }).error, 'badTarget');

  const off = fixture({ mana: 5, p0: { hand: ['K13'], deck: ['N05', 'N10'] }, p1: { board: ['N05'] } });
  const r0 = act(off, { type: 'play', card: hand(off, 0), target: unit(off, 1).iid });
  assert.deepEqual(types(r0), ['play', 'damage']); eq(unit(off, 1).hp, 1); eq(off.players[0].hand.length, 0);

  const on = fixture({ mana: 5, p0: { hand: ['K13'], board: ['K01'], deck: ['N05', 'N10'] }, p1: { board: ['N05', 'N09'] } });
  act(on, { type: 'attack', source: unit(on, 0).iid, target: unit(on, 1, 0).iid });
  const r1 = act(on, { type: 'play', card: hand(on, 0), target: on.players[1].board.find((m) => m.id === 'N09').iid });
  // the Gull dies and its Last Light resolves before the Salvage draw
  assert.deepEqual(types(r1), ['play', 'damage', 'deaths', 'trigger', 'draw', 'salvage', 'draw']);
  eq(r1.events[4].pl, 1); eq(r1.events[6].pl, 0);
  eq(on.players[0].hand.length, 1); eq(on.players[0].hand[0].id, 'N10');
});

test('salvage: a card cannot switch on its own bonus, and enemy Last Lights that kill my minion count only afterwards', () => {
  // Cinder Net kills an enemy Ash Sail Barge whose Last Light kills my Wickling: no draw for this Net, but the next one draws
  const s = fixture({ mana: 10, p0: { hand: ['K13', 'K13'], board: ['WICK'], deck: ['N05', 'N10'] }, p1: { board: [['K11', { hp: 2 }]] } });
  s.players[1].board.push(Object.assign(clone(s).players[1].board[0], { iid: 'x1', id: 'N15', hp: 5, maxHp: 5, atk: 3 }));
  const r = act(s, { type: 'play', card: hand(s, 0), target: unit(s, 1, 0).iid });
  eq(types(r).includes('salvage'), false); eq(r.events[0].salvage, false);
  eq(s.players[0].board.length, 0); eq(s.players[0].hand.length, 1);
  eq(salvageReady(s, 0), true);
  const r2 = act(s, { type: 'play', card: hand(s, 0), target: unit(s, 1, 0).iid });
  assert.ok(types(r2).includes('salvage')); eq(s.players[0].hand.length, 1); eq(s.players[0].hand[0].id, 'N10');
});

test('salvage: chained Last Lights and simultaneous deaths count once each, in the usual order', () => {
  // my damaged Drake and their Kit trade; the Drake leaves two Wicklings and Salvage is on
  const s = fixture({ mana: 10, p0: { hand: ['N25'], board: [['N16', { hp: 1 }]] }, p1: { board: ['K01'] } });
  const r = act(s, { type: 'attack', source: unit(s, 0).iid, target: unit(s, 1).iid });
  assert.deepEqual(types(r).filter((t) => t === 'trigger').length, 2);
  eq(s.players[0].fallen, 1); eq(s.players[1].fallen, 1);
  assert.deepEqual(names(s, 0), ['WICK', 'WICK']);
  act(s, { type: 'play', card: hand(s, 0) });
  assert.deepEqual(names(s, 0), ['WICK', 'WICK', 'N25', 'WICK', 'WICK']);
});

test('salvage: the board limit, a full hand, fatigue and a finished duel follow the existing rules', () => {
  // board: only one slot is left after the Scavenger lands
  const full = fixture({ mana: 10, p0: { hand: ['N25'], board: ['N02', 'N10', 'N10', 'N10'] }, p1: { board: ['N05'] } });
  act(full, { type: 'attack', source: unit(full, 0).iid, target: unit(full, 1).iid });
  const r = act(full, { type: 'play', card: hand(full, 0) });
  eq(full.players[0].board.length, 5); eq(r.events.find((e) => e.t === 'summon').lost, 1);
  // full hand: the Salvage draw burns
  const burn = fixture({ mana: 10, p0: { hand: ['K13', ...Array(9).fill('N05')], board: ['K01'], deck: ['N10', 'N10'] }, p1: { board: ['N05', 'N05'] } });
  act(burn, { type: 'attack', source: unit(burn, 0).iid, target: unit(burn, 1).iid });
  for (let i = 0; i < 1; i++) burn.players[0].hand.push({ iid: 'pad' + i, id: 'N05' });
  const rb = act(burn, { type: 'play', card: cardIn(burn, 0, 'K13'), target: unit(burn, 1).iid });
  assert.ok(types(rb).includes('burn')); eq(burn.players[0].hand.length, 10);
  // fatigue: the Salvage draw from an empty deck can end the duel
  const tired = fixture({ mana: 10, p0: { hand: ['K13'], board: ['K01'], deck: [], hero: { hp: 1 } }, p1: { board: ['N05', 'N05'] } });
  act(tired, { type: 'attack', source: unit(tired, 0).iid, target: unit(tired, 1).iid });
  act(tired, { type: 'play', card: hand(tired, 0), target: unit(tired, 1).iid });
  eq(tired.phase, 'over'); eq(tired.winner, 1); eq(tired.reason, 'fatigue');
  // terminal: once the duel is over nothing more resolves
  eq(apply(tired, { type: 'end' }).error, 'gameOver');
});

test('salvage: illegal actions change nothing and do not switch it on', () => {
  const s = fixture({ mana: 1, p0: { hand: ['N25', 'K13'], board: ['N02'] }, p1: { board: ['N01', 'N05'] } });
  const before = JSON.stringify(s);
  eq(apply(s, { type: 'play', card: cardIn(s, 0, 'N25') }).error, 'mana');
  eq(apply(s, { type: 'attack', source: unit(s, 0).iid, target: unit(s, 1, 1).iid }).error, 'guard');
  eq(apply(s, { type: 'play', card: cardIn(s, 0, 'K13'), target: 'nope' }).error, 'mana');
  eq(JSON.stringify(s), before); eq(salvageReady(s, 0), false);
});

test('salvage: cloning and the hidden-information view keep the condition; old states without the field still play', () => {
  const s = fixture({ mana: 4, p0: { hand: ['N25'], board: ['N02'] }, p1: { board: ['N05'] } });
  act(s, { type: 'attack', source: unit(s, 0).iid, target: unit(s, 1).iid });
  eq(clone(s).players[0].fallen, 1); eq(viewFor(s, 0).players[0].fallen, 1);
  const old = fixture({ mana: 4, p0: { hand: ['N25'], board: ['N02'] }, p1: { board: ['N05'] } });
  for (const p of old.players) delete p.fallen;
  assert.ok(apply(old, { type: 'play', card: hand(old, 0) }).ok);
  assert.ok(apply(old, { type: 'attack', source: unit(old, 0).iid, target: unit(old, 1).iid }).ok);
  eq(old.players[0].fallen, 1);
});

test('salvage: the ledger names the bonus only when it happened', () => {
  const s = fixture({ mana: 4, p0: { hand: ['N25'], board: ['N02'] }, p1: { board: ['N05'] } });
  act(s, { type: 'attack', source: unit(s, 0).iid, target: unit(s, 1).iid });
  const r = act(s, { type: 'play', card: hand(s, 0) });
  const lines = r.events.map((e) => describe(e, 0, (id) => id)).filter(Boolean);
  assert.ok(lines.some((l) => /^Salvage: Quay Scavenger gets its bonus/.test(l)), lines.join(' | '));
  assert.match(describe(r.events.find((e) => e.t === 'salvage'), 1, (id) => id), /an enemy minion died/);
  assert.ok(T.salvageOn && T.salvageOff && T.kwPop.salvage);
});

// ---------- opponent ----------
function botTurn(s, level, cap = 30) {
  const seat = s.active, out = [];
  while (s.phase === 'main' && s.active === seat && out.length < cap) {
    const a = chooseAction(s, seat, { level });
    const id = a.type === 'play' ? s.players[seat].hand.find((c) => c.iid === a.card).id : null;
    assert.ok(apply(s, a).ok, 'bot action must be legal: ' + JSON.stringify(a));
    if (a.type === 'end') break;
    out.push({ ...a, id, salv: salvageReady(s, seat) });
  }
  return out;
}
for (const level of ['standard', 'expert']) {
  test(`salvage AI (${level}): trades the Finch first, then plays Quay Scavenger for its Wicklings`, () => {
    const s = fixture({ mana: 3, p0: { hand: ['N25'], board: ['N02'] }, p1: { board: ['N09'], hero: { hp: 30 } } });
    const acts = botTurn(s, level);
    const iAtk = acts.findIndex((a) => a.type === 'attack'), iPlay = acts.findIndex((a) => a.id === 'N25');
    assert.ok(iAtk >= 0 && iPlay > iAtk, JSON.stringify(acts));
    eq(s.players[0].board.filter((m) => m.id === 'WICK').length, 2);
  });
  test(`salvage AI (${level}): Breakwater Keeper lands as a 5/6 after the trade, not as a 3/4 before it`, () => {
    const s = fixture({ keepers: ['oru', 'iva'], mana: 4, p0: { hand: ['T13'], board: ['N02'] }, p1: { board: ['K03'] } });
    botTurn(s, level);
    const k = s.players[0].board.find((m) => m.id === 'T13');
    assert.ok(k, 'the Keeper was played'); eq(k.atk, 5); eq(k.hp, 6);
  });
}
test('salvage AI (standard): Cinder Net is cast after the Surge trade so that it draws', () => {
  const s = fixture({ mana: 5, p0: { hand: ['K06', 'K13'], deck: ['N05', 'N05', 'N05'] }, p1: { board: [['N15', { hp: 3 }], 'N05'] } });
  const acts = botTurn(s, 'standard');
  const net = acts.find((a) => a.id === 'K13');
  assert.ok(net, JSON.stringify(acts));
  assert.ok(s.players[0].hand.length >= 1, 'the Net drew: ' + JSON.stringify(acts));
});
test('salvage AI (casual): plays the new cards legally and reads nothing hidden', () => {
  const mk = (oppHand) => fixture({ mana: 6, p0: { hand: ['N25', 'K13'], board: ['N02', 'K01'] }, p1: { board: ['N05', 'N10'], hand: oppHand } });
  const a = mk(['N24', 'K12', 'N17']), b = mk(['N01', 'N01', 'N01']);
  assert.deepEqual(chooseAction(a, 0, { level: 'casual' }), chooseAction(b, 0, { level: 'casual' }));
  botTurn(a, 'casual');
});

// ---------- recipes and advice ----------
test('salvage recipes: Ash Exchange and Wrecklight Watch are legal 24-card lists with the printed cards', () => {
  const ash = RECIPES['recipe-iva-ash'], wreck = RECIPES['recipe-oru-wreck'];
  assert.deepEqual([...new Set(ash.cards)].sort(), 'K01 N09 N12 N16 N25 K03 K06 K07 K05 K10 K11 K13'.split(' ').sort());
  assert.deepEqual([...new Set(wreck.cards)].sort(), 'N02 N06 N09 N12 N16 N25 N22 T03 T07 T08 T11 T13'.split(' ').sort());
  for (const r of D.recipeDecks().filter((d) => /salvage/.test(d.style))) {
    assert.ok(D.isValid(r), r.name); eq(Object.values(r.cards).reduce((a, b) => a + b, 0), 24);
  }
  assert.ok(Object.keys(PRESETS).length + Object.keys(RECIPES).length >= 8);
  // Quick Hands as it stands since round 16 (Quick Temper became Slagline Raider)
  eq(RECIPES['recipe-iva-tempo'].cards.join(' '), 'K19 K19 K03 K03 N06 N06 K04 K04 N08 N08 N12 N12 K06 K06 K09 K09 N16 N16 N18 N18 N19 N19 K12 K12');
});
test('salvage recipes: both lists finish seeded duels against a starter without an illegal action', () => {
  const fails = [];
  const a = series(6, 9100, [RECIPES['recipe-iva-ash'], PRESETS['preset-oru']], [{ level: 'standard' }, { level: 'standard' }], fails);
  const b = series(6, 9200, [RECIPES['recipe-oru-wreck'], PRESETS['preset-iva']], [{ level: 'standard' }, { level: 'standard' }], fails);
  assert.deepEqual(fails, []); eq(a.games, 6); eq(b.games, 6);
});
test('salvage advice: payoffs without enablers get a tip with real suggestions; with enablers, the plan is named', () => {
  assert.ok(rolesOf(CARDS.N25).has('salvage') && rolesOf(CARDS.N02).has('trader') && rolesOf(CARDS.K06).has('trader') && !rolesOf(CARDS.N21).has('trader'));
  const slow = { keeper: 'oru', cards: { N25: 2, T13: 2, N15: 2, N21: 2, N23: 2, T10: 2, T12: 2, T08: 2, T11: 2, N17: 2, N10: 2, T06: 2 } };
  const a = analyze(slow), few = a.notes.find((n) => n.code === 'salvageFew');
  assert.ok(few, JSON.stringify(a.notes));
  assert.ok(few.cards.length && few.cards.every((id) => ['common', 'tide'].includes(CARDS[id].crew)));
  const text = T.adviceText.salvageFew(few);
  assert.match(text, /Quay Scavenger and Breakwater Keeper pay off only after one of your minions has died/);
  const plan = analyze(D.recipeDecks().find((d) => d.id === 'recipe-oru-wreck')).notes.find((n) => n.code === 'salvagePlan');
  assert.match(T.adviceText.salvagePlan(plan), /Brasswing Finch, Hookline Skater and Foam Fencer can attack a minion the turn they arrive/);
  assert.match(T.adviceText.salvagePlan(plan), /two slots free/);
  // a list with no Salvage card and few traders is told nothing about it
  assert.ok(!analyze(D.presetDecks()[1]).notes.some((n) => /^salvage/.test(n.code)));
});
