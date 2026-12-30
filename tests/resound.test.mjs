// Round 12 (player feedback of 2026-12-31): the Resound keyword, its three cards, the two lists built
// on it, its challenge, the opponent and the deck advice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resounders } from '../js/engine.js';
import { CARDS, COLLECTIBLE, KEYWORDS, RECIPES, PRESETS } from '../js/cards.js';
import { chooseAction } from '../js/ai.js';
import { analyze, combos, rolesOf } from '../js/insight.js';
import { PUZZLES, puzzleById, runScript } from '../js/puzzles.js';
import * as D from '../js/decks.js';
import { T, describe } from '../js/strings.js';
import { fixture, act, unit } from './helpers.mjs';
import { series } from './simlib.mjs';

const eq = assert.equal;
const types = (r) => r.events.map((e) => e.t);
const cardIn = (s, pl, id) => s.players[pl].hand.find((c) => c.id === id).iid;
const play = (s, id, extra = {}) => act(s, { type: 'play', card: cardIn(s, s.active, id), ...extra });
const on = (s, pl, id) => s.players[pl].board.find((m) => m.id === id);
const counts = (list) => { const c = {}; for (const id of list) c[id] = (c[id] || 0) + 1; return c; };

test('resound: 69 designs, twelve keywords, twenty-four lists, sixteen challenges, three declarative cards', () => {
  eq(COLLECTIBLE.length, 69);
  eq(Object.keys(KEYWORDS).length, 12);
  assert.match(KEYWORDS.resound.text, /each time you play a spell/);
  for (const id of ['N28', 'K16', 'T16']) assert.ok(Array.isArray(CARDS[id].resound) && CARDS[id].resound.length, id);
  eq(CARDS.N28.crew, 'common'); eq(CARDS.K16.crew, 'kiln'); eq(CARDS.T16.crew, 'tide');
  assert.deepEqual(D.keywordsOf(CARDS.K16), ['resound']);
  eq(Object.keys(PRESETS).length + Object.keys(RECIPES).length, 24);
  eq(PUZZLES.length, 16);
  assert.ok(T.kwPop.resound && T.resNote(1).includes('one of your minions') && T.resNote(2).includes('2'));
  assert.match(CARDS.T16.text, /^Resound: /);
});

// ---------- rules ----------
test('resound: a spell is answered once by each Resound minion in play, left to right, after the spell', () => {
  const s = fixture({ mana: 10, p0: { hand: ['K04', 'K04'], board: ['K16', 'N28', 'N05'] } });
  eq(resounders(s, 0).length, 2); eq(resounders(s, 1).length, 0);
  const r = play(s, 'K04', { target: 'h1' });
  assert.deepEqual(types(r), ['play', 'damage', 'resound', 'damage', 'resound', 'buff']);
  assert.deepEqual(r.events.filter((e) => e.t === 'resound').map((e) => e.card), ['K16', 'N28']);
  eq(r.events.find((e) => e.t === 'resound').by, 'K04');
  eq(s.players[1].hero.hp, 27);
  eq(on(s, 0, 'N28').atk, 2); eq(on(s, 0, 'N28').hp, 4); eq(on(s, 0, 'N28').maxHp, 4);
  play(s, 'K04', { target: 'h1' });
  eq(s.players[1].hero.hp, 24); eq(on(s, 0, 'N28').atk, 3);
});
test('resound: the minion must be in play first; minions, attacks, powers and enemy spells do not ring it', () => {
  const s = fixture({ mana: 10, p0: { hand: ['K04', 'K16', 'N05'], board: ['N05'] }, p1: { hand: ['T05'], deck: ['N01', 'N01'] } });
  assert.deepEqual(types(play(s, 'K04', { target: 'h1' })), ['play', 'damage']);
  assert.deepEqual(types(play(s, 'K16')), ['play']);
  assert.deepEqual(types(play(s, 'N05')), ['play']);
  assert.ok(!types(act(s, { type: 'attack', source: unit(s, 0).iid, target: 'h1' })).includes('resound'));
  assert.ok(!types(act(s, { type: 'power', target: 'h1' })).includes('resound'));
  const hp = s.players[1].hero.hp;
  act(s, { type: 'end' });
  assert.ok(!types(play(s, 'T05')).includes('resound'));
  eq(s.players[1].hero.hp, hp);
});
test('resound: Reserve Bell is a spell; a Piper adds a Wickling and stops at a full row', () => {
  const s = fixture({ mana: 10, p0: { hand: ['BELL', 'N03', 'T05'], board: ['T16', 'N05'], deck: ['N01', 'N01'] }, keepers: ['oru', 'iva'] });
  assert.deepEqual(types(play(s, 'BELL')), ['play', 'mana', 'resound', 'summon']);
  eq(s.players[0].board.length, 3);
  play(s, 'N03');
  eq(s.players[0].board.length, 5);
  const r = play(s, 'T05');
  const sm = r.events.find((e) => e.t === 'summon');
  eq(sm.ids.length, 0); eq(sm.lost, 1); eq(s.players[0].board.length, 5);
});
test('resound: a minion the spell kills does not answer, and the game stops at lethal', () => {
  const s = fixture({ mana: 10, p0: { hand: ['K08'], board: [['K16', { hp: 2 }], 'N28'] } });
  const r = play(s, 'K08');
  assert.deepEqual(r.events.filter((e) => e.t === 'resound').map((e) => e.card), ['N28']);
  eq(on(s, 0, 'N28').atk, 2); eq(on(s, 0, 'N28').hp, 2);
  const t = fixture({ mana: 10, p0: { hand: ['K04'], board: ['K16', 'K16'] }, p1: { hero: { hp: 3 } } });
  const r2 = play(t, 'K04', { target: 'h1' });
  eq(t.phase, 'over'); eq(t.winner, 0);
  eq(r2.events.filter((e) => e.t === 'resound').length, 1);
});
test('resound: it stacks with Slipstream and feeds Flotilla; the ledger names both cards', () => {
  const s = fixture({ mana: 10, p0: { hand: ['N03', 'K14', 'K15'], board: ['K16'] }, p1: { board: [['N05', { hp: 1 }]] } });
  const r = play(s, 'N03');
  eq(s.players[1].hero.hp, 29);
  eq(play(s, 'K14').events[0].slipstream, true);
  eq(play(s, 'K15').events[0].flotilla, true);
  eq(s.players[1].board.length, 0);
  const line = describe(r.events.find((e) => e.t === 'resound'), 0);
  assert.match(line, /Resound: Anvil Chorister answers Wick Basket/);
});

// ---------- opponent ----------
test('resound: the bot finds lethal through the Chorister and plays her before the spells', () => {
  for (const level of ['standard', 'expert']) {
    const st = fixture({ mana: 5, p0: { hand: ['K02', 'N03', 'K16'], board: ['N05'] }, p1: { hero: { hp: 7 } } });
    let n = 0;
    while (st.phase !== 'over' && st.active === 0 && n++ < 12) { const a = chooseAction(st, 0, { level }); if (n === 1) eq(CARDS[st.players[0].hand.find((c) => c.iid === a.card).id].id, 'K16', level); act(st, a); }
    eq(st.winner, 0, level);
  }
});
test('resound: with a Chorister in play the bot counts spells as reach', () => {
  const s = fixture({ mana: 3, p0: { hand: ['K02', 'N03', 'N03'], board: [['K16', { attacked: true }]] }, p1: { hero: { hp: 3 } } });
  let n = 0;
  while (s.phase !== 'over' && s.active === 0 && n++ < 10) act(s, chooseAction(s, 0, {}));
  eq(s.winner, 0);
});

// ---------- challenge, lists, advice ----------
test('resound: Ring Twice is solved by minion-then-spells and failed by the reverse', () => {
  const p = puzzleById('ring-twice');
  eq(runScript(p, p.solution), 'solved');
  eq(runScript(p, p.trap), 'failed');
  assert.deepEqual([...p.solution.map((x) => x.play)].sort(), [...p.trap.map((x) => x.play)].sort());
});
test('resound: both lists are legal, hold the keyword and read as a Resound plan', () => {
  for (const [id, keeper] of [['recipe-iva-anvil', 'iva'], ['recipe-oru-reed', 'oru']]) {
    const r = RECIPES[id], deck = { keeper, cards: counts(r.cards) };
    eq(r.keeper, keeper); eq(D.isValid({ id, name: r.name, ...deck }), true, id);
    assert.ok(r.cards.some((c) => CARDS[c].resound));
    assert.match(r.blurb, /Resound|answered|every spell/);
    const a = analyze(deck);
    assert.ok(a.notes.some((n) => n.code === 'resPlan'), id + ' ' + a.notes.map((n) => n.code));
    const cb = combos(deck);
    eq(cb.length, 3);
    assert.ok(cb.some((c) => CARDS[c.ids[0]].resound && CARDS[c.ids[1]].type === 'spell'), id);
  }
});
test('resound: advice warns a Resound list with few spells and offers the keyword to a spell list', () => {
  assert.ok(rolesOf(CARDS.T16).has('resound') && rolesOf(CARDS.T16).has('wide'));
  const few = analyze({ keeper: 'oru', cards: counts(['T16', 'T16', 'N28', 'N28', 'N05', 'N05', 'N01', 'N01', 'N10', 'N10', 'N15', 'N15', 'T03', 'T03', 'T06', 'T06', 'N11', 'N11', 'T10', 'T10', 'N21', 'N21', 'T05', 'T05']) });
  const n = few.notes.find((x) => x.code === 'resFew');
  assert.ok(n && n.cards.length && n.cards.every((id) => CARDS[id].type === 'spell'));
  const many = analyze({ keeper: 'iva', cards: counts(['K02', 'K02', 'K04', 'K04', 'K05', 'K05', 'N03', 'N03', 'K10', 'K10', 'K12', 'K12', 'K01', 'K01', 'K03', 'K03', 'K06', 'K06', 'N05', 'N05', 'K09', 'K09', 'N16', 'N16']) });
  const add = many.notes.find((x) => x.code === 'resAdd');
  assert.deepEqual(add.cards, ['N28', 'K16']);
  const half = combos({ keeper: 'iva', cards: counts(['K16', 'K16', 'N05', 'N05', 'K06', 'K06', 'K01', 'K01', 'K03', 'K03']) });
  assert.ok(half.some((c) => !c.have && c.ids[0] === 'K16' && CARDS[c.add].type === 'spell'));
});
test('resound: twenty bot duels with the new lists finish without an illegal move', () => {
  const fails = [];
  const a = series(10, 120500, [RECIPES['recipe-iva-anvil'], RECIPES['recipe-oru-reed']], [{}, {}], fails);
  const b = series(10, 120700, [RECIPES['recipe-oru-reed'], PRESETS['preset-iva']], [{}, {}], fails);
  eq(fails.length, 0, fails.join('; '));
  eq(a.games + b.games, 20);
});
