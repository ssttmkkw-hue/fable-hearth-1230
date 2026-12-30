// Round 13 (player feedback of 2026-12-31): the Vigil keyword, its three cards, the two lists built
// on it, its challenge, the opponent and the deck advice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { vigilants, legalActions, apply, clone } from '../js/engine.js';
import { CARDS, COLLECTIBLE, KEYWORDS, RECIPES, PRESETS } from '../js/cards.js';
import { chooseAction, evaluate } from '../js/ai.js';
import { analyze, combos, rolesOf } from '../js/insight.js';
import { PUZZLES, puzzleById, puzzleState, runScript, stepAction } from '../js/puzzles.js';
import * as D from '../js/decks.js';
import { describe } from '../js/strings.js';
import { fixture, act } from './helpers.mjs';
import { series } from './simlib.mjs';

const eq = assert.equal;
const types = (r) => r.events.map((e) => e.t);
const cardIn = (s, pl, id) => s.players[pl].hand.find((c) => c.id === id).iid;
const play = (s, id, extra = {}) => act(s, { type: 'play', card: cardIn(s, s.active, id), ...extra });
const on = (s, pl, id) => s.players[pl].board.find((m) => m.id === id);
const counts = (list) => { const c = {}; for (const id of list) c[id] = (c[id] || 0) + 1; return c; };
const end = (s) => act(s, { type: 'end' });

test('vigil: 69 designs, twelve keywords, twenty-four lists, sixteen challenges, three declarative cards', () => {
  eq(COLLECTIBLE.length, 69);
  eq(Object.keys(KEYWORDS).length, 12);
  for (const id of ['N29', 'K17', 'T17']) {
    assert.ok(Array.isArray(CARDS[id].vigil) && CARDS[id].vigil.length, id);
    assert.match(CARDS[id].text, /^Vigil: /);
    assert.deepEqual(D.keywordsOf(CARDS[id]), ['vigil']);
  }
  eq(Object.keys(PRESETS).length + Object.keys(RECIPES).length, 24);
  eq(PUZZLES.length, 16);
  eq(D.filterCards({ q: 'vigil', source: ['common', 'kiln', 'tide'] }).length, 3);
  eq(D.filterCards({ kw: ['vigil'] }, 'iva').length, 2);
});

// ---------- rules ----------
test('vigil: a minion that did not attack pays at the end of its owner\'s turn, before the other turn starts', () => {
  const s = fixture({ p0: { board: ['N29', 'K17'] } });
  eq(vigilants(s, 0).length, 2);
  const r = end(s);
  assert.deepEqual(types(r).slice(0, 5), ['endTurn', 'vigil', 'armor', 'vigil', 'buff']);
  assert.ok(types(r).indexOf('turn') > types(r).lastIndexOf('vigil'));
  eq(s.players[0].hero.armor, 2);
  eq(on(s, 0, 'K17').atk, 3);
  eq(s.active, 1);
  assert.match(describe(r.events.find((e) => e.t === 'vigil'), 0, (id) => CARDS[id].name), /Vigil: .*Nightlamp Heron.* did not attack/);
});
test('vigil: attacking gives it up for that turn only', () => {
  const s = fixture({ p0: { board: ['K17', 'N29'] } });
  act(s, { type: 'attack', source: s.players[0].board[0].iid, target: 'h1' });
  eq(vigilants(s, 0).length, 1);
  const r = end(s);
  eq(types(r).filter((t) => t === 'vigil').length, 1);
  eq(on(s, 0, 'K17').atk, 1);
  eq(s.players[0].hero.armor, 2);
  // the other seat's turn does not ring it; the turn after, having not attacked, it pays again
  const r2 = end(s);
  eq(types(r2).filter((t) => t === 'vigil').length, 0);
  end(s);
  eq(on(s, 0, 'K17').atk, 3);
  eq(s.players[0].hero.armor, 4);
});
test('vigil: it counts the turn the minion is played, and the Scribe draws', () => {
  const s = fixture({ keepers: ['oru', 'iva'], p0: { hand: ['T17'] } });
  play(s, 'T17');
  const hand = s.players[0].hand.length, deck = s.players[0].deck.length;
  const r = end(s);
  assert.deepEqual(types(r).slice(0, 3), ['endTurn', 'vigil', 'draw']);
  eq(s.players[0].hand.length, hand + 1);
  eq(s.players[0].deck.length, deck - 1);
});
test('vigil: the enemy row does not pay on my turn, and a dead watcher pays nothing', () => {
  const s = fixture({ p0: { hand: ['K08'], board: [['N29', { hp: 2 }], 'N15'] }, p1: { board: ['N29'] } });
  play(s, 'K08');
  eq(s.players[0].board.length, 1);
  const r = end(s);
  eq(types(r).filter((t) => t === 'vigil').length, 0);
  eq(s.players[0].hero.armor, 0); eq(s.players[1].hero.armor, 0);
  const r2 = end(s);
  eq(types(r2).filter((t) => t === 'vigil').length, 1);
  eq(s.players[1].hero.armor, 2);
});
test('vigil: a Scribe drawing from an empty deck can lose the duel at end of turn, and the next turn never starts', () => {
  const s = fixture({ keepers: ['oru', 'iva'], p0: { board: ['T17'], deck: [], hero: { hp: 1 } } });
  s.players[0].deck = [];
  const turn = s.turn;
  const r = end(s);
  eq(s.phase, 'over'); eq(s.winner, 1); eq(s.reason, 'fatigue');
  eq(s.turn, turn);
  assert.ok(!types(r).includes('turn'));
});
test('vigil: temporary attack still ends with the turn and a refused action changes nothing', () => {
  const s = fixture({ p0: { hand: ['K02'], board: ['K17'] } });
  play(s, 'K02', { target: s.players[0].board[0].iid });
  end(s);
  const m = on(s, 0, 'K17');
  eq(m.atk, 3); eq(m.temp, 0);
  const before = JSON.stringify(s);
  eq(apply(s, { type: 'attack', source: m.iid, target: 'h1' }).ok, false);
  eq(JSON.stringify(s), before);
});

// ---------- opponent ----------
test('vigil: the evaluation credits a watcher that has not attacked, and stops once it has', () => {
  const a = fixture({ p0: { board: ['N29'] } }), b = fixture({ p0: { board: [['N29', { attacked: true }]] } });
  const root = { hand: new Set(), deck: a.players[0].deck.length };
  assert.ok(evaluate(a, 0, root) > evaluate(b, 0, root));
});
test('vigil: the bot does not throw a Salamander into a Guard for nothing', () => {
  for (const level of ['standard', 'expert']) {
    const s = fixture({ mana: 0, p0: { board: ['K17'] }, p1: { board: ['N21'] } });
    eq(chooseAction(s, 0, { level }).type, 'end', level);
  }
});
test('vigil: the bot still takes lethal with a watcher', () => {
  const s = fixture({ mana: 0, p0: { board: [['K17', { atk: 5 }]] }, p1: { hero: { hp: 5 } } });
  eq(chooseAction(s, 0, {}).type, 'attack');
});

// ---------- challenge, lists, advice ----------
test('vigil: Keep the Lamps is solved by standing still and failed by attacking, against every reply', () => {
  const p = puzzleById('keep-the-lamps');
  const reply = (level) => (s) => { let n = 0; while (s.phase === 'main' && s.active === 1 && n++ < 40) act(s, chooseAction(s, 1, { level })); };
  for (const level of ['casual', 'standard', 'expert']) eq(runScript(p, p.solution, reply(level)), 'solved', level);
  for (const level of ['standard', 'expert']) eq(runScript(p, p.trap, reply(level)), 'failed', level);
  // the solution holds against every legal sequence of the opponent's turn, not only the bot's
  const s = puzzleState(p);
  for (const step of p.solution) assert.ok(apply(s, stepAction(s, step)).ok);
  apply(s, { type: 'end' });
  eq(s.players[0].hero.armor, 6);
  let worst = Infinity, nodes = 0;
  const walk = (st) => {
    if (++nodes > 200000) throw new Error('too many lines');
    if (st.phase === 'over') { worst = -1; return; }
    if (st.active !== 1) { worst = Math.min(worst, st.players[0].hero.hp); return; }
    for (const a of legalActions(st, { compact: true })) { const c = clone(st); if (apply(c, a).ok) walk(c); }
  };
  walk(s);
  assert.ok(worst >= 1, 'worst case ' + worst);
});
test('vigil: both lists are legal, hold the keyword and read as a Vigil plan', () => {
  for (const [id, keeper] of [['recipe-iva-banked', 'iva'], ['recipe-oru-still', 'oru']]) {
    const r = RECIPES[id], deck = { keeper, cards: counts(r.cards) };
    eq(r.keeper, keeper); eq(D.isValid({ id, name: r.name, ...deck }), true, id);
    eq(r.cards.filter((c) => CARDS[c].vigil).length, 4);
    assert.match(r.blurb, /at the end of every turn/);
    const a = analyze(deck);
    assert.ok(a.notes.some((n) => n.code === 'vigPlan'), id + ' ' + a.notes.map((n) => n.code));
    assert.ok(combos(deck).some((c) => c.ids.some((x) => CARDS[x].vigil)), id);
  }
});
test('vigil: advice warns a Vigil list without Guards and offers the keyword to a wall of Guards', () => {
  assert.ok(rolesOf(CARDS.N29).has('vigil') && rolesOf(CARDS.N29).has('sustain'));
  const thin = analyze({ keeper: 'iva', cards: counts(['K17', 'K17', 'N29', 'N29', 'N05', 'N05', 'K01', 'K01', 'K03', 'K03', 'K06', 'K06', 'K04', 'K04', 'N08', 'N08', 'N11', 'N11', 'K09', 'K09', 'N16', 'N16', 'K12', 'K12']) });
  const n = thin.notes.find((x) => x.code === 'vigThin');
  assert.ok(n && n.cards.length && n.cards.every((id) => CARDS[id].kw.includes('guard')));
  const wall = analyze({ keeper: 'oru', cards: counts(PRESETS['preset-oru'].cards) });
  const add = wall.notes.find((x) => x.code === 'vigAdd');
  assert.deepEqual(add.cards, ['N29', 'T17']);
});
test('vigil: twenty bot duels with the new lists finish without an illegal move', () => {
  const fails = [];
  const a = series(10, 130500, [RECIPES['recipe-iva-banked'], RECIPES['recipe-oru-still']], [{}, {}], fails);
  const b = series(10, 130700, [RECIPES['recipe-oru-still'], PRESETS['preset-iva']], [{}, {}], fails);
  eq(fails.length, 0, fails.join('; '));
  eq(a.games + b.games, 20);
});
