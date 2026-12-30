// Round 11 (player feedback of 2026-12-31): the Flotilla keyword, its three cards, the two lists
// built on it, the three challenges for the conditional keywords, the opponent and the deck advice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, clone, flotillaReady, slipReady, salvageReady, FLOTILLA_SIZE } from '../js/engine.js';
import { CARDS, COLLECTIBLE, KEYWORDS, RECIPES, PRESETS } from '../js/cards.js';
import { chooseAction, viewFor } from '../js/ai.js';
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

test('flotilla: 69 designs, twelve keywords, twenty-four lists, three declarative cards', () => {
  eq(COLLECTIBLE.length, 69);
  eq(Object.keys(KEYWORDS).length, 12);
  eq(FLOTILLA_SIZE, 3);
  assert.match(KEYWORDS.flotilla.text, /three or more minions/);
  for (const id of ['N27', 'K15', 'T15']) assert.ok(Array.isArray(CARDS[id].flotilla) && CARDS[id].flotilla.length, id);
  eq(CARDS.N27.crew, 'common'); eq(CARDS.K15.crew, 'kiln'); eq(CARDS.T15.crew, 'tide');
  assert.deepEqual(D.keywordsOf(CARDS.N27), ['flotilla']);
  eq(Object.keys(PRESETS).length + Object.keys(RECIPES).length, 24);
  assert.ok(T.kwPop.flotilla && T.kwPop.flotReady && T.flotOn && T.flotOff && T.chain(3).includes('3'));
});

// ---------- rules ----------
test('flotilla: three minions already in play switch it on; two do not', () => {
  const s = fixture({ mana: 2, p0: { hand: ['N27'], board: ['N05', 'N05', 'WICK'], deck: ['N01', 'N01'] } });
  eq(flotillaReady(s, 0), true); eq(flotillaReady(s, 1), false);
  const r = play(s, 'N27');
  eq(r.events[0].flotilla, true);
  assert.deepEqual(types(r), ['play', 'flotilla', 'draw']);
  eq(s.players[0].hand.length, 1);
  const t = fixture({ mana: 2, p0: { hand: ['N27'], board: ['N05', 'N05'], deck: ['N01'] } });
  eq(flotillaReady(t, 0), false);
  const r2 = play(t, 'N27');
  eq(r2.events[0].flotilla, false); assert.deepEqual(types(r2), ['play']);
  eq(t.players[0].hand.length, 0);
  // the Runner is now the third minion: the next Flotilla card is on
  eq(flotillaReady(t, 0), true);
});
test('flotilla: the card never counts itself, and a spell counts as soon as its Wicklings stand', () => {
  const s = fixture({ mana: 10, p0: { hand: ['K05', 'K15', 'N27'], deck: ['N01', 'N01'] }, p1: { board: [['N05', { hp: 1 }], 'N15'] } });
  eq(flotillaReady(s, 0), false);
  play(s, 'K05');
  eq(flotillaReady(s, 0), true);
  const r = play(s, 'K15');
  assert.deepEqual(types(r), ['play', 'flotilla', 'damage', 'deaths']);
  eq(s.players[1].board.length, 1); eq(unit(s, 1).hp, 4);
  eq(s.players[0].board.length, 4);
  eq(play(s, 'N27').events[0].flotilla, true);
  eq(s.players[0].board.length, 5);
});
test('flotilla: enemy minions never count, and it is read only on the owner\'s turn', () => {
  const s = fixture({ mana: 4, p0: { hand: ['K15'], board: ['N05'] }, p1: { board: ['N05', 'N05', 'N05', 'N05'] } });
  eq(flotillaReady(s, 0), false);
  eq(play(s, 'K15').events[0].flotilla, false);
  eq(s.players[1].board.every((m) => m.hp === 3), true);
});
test('flotilla: Tidewall Cantor shells every other friendly minion and not herself', () => {
  const s = fixture({ keepers: ['oru', 'iva'], mana: 4, p0: { hand: ['T15'], board: ['T01', 'WICK', 'N06'] }, p1: { board: ['N05'] } });
  const r = play(s, 'T15');
  assert.deepEqual(types(r), ['play', 'flotilla', 'grant']);
  const g = r.events.find((e) => e.t === 'grant');
  assert.deepEqual(g.kw, ['shell']); eq(g.ids.length, 3);
  eq(on(s, 0, 'T15').shell, false);
  eq(s.players[0].board.filter((m) => m.shell).length, 3);
  assert.match(describe(r.events.find((e) => e.t === 'flotilla'), 0, s), /Flotilla: Tidewall Cantor gets its bonus/);
});
test('flotilla: a death earlier in the turn can switch it off again', () => {
  const s = fixture({ mana: 4, p0: { hand: ['K15'], board: ['N02', 'N05', 'N05'] }, p1: { board: ['N05'] } });
  eq(flotillaReady(s, 0), true);
  act(s, { type: 'attack', source: unit(s, 0).iid, target: unit(s, 1).iid });
  eq(s.players[0].board.length, 2); eq(flotillaReady(s, 0), false);
  eq(play(s, 'K15').events[0].flotilla, false);
});
test('flotilla sits beside Salvage and Slipstream without touching them', () => {
  const s = fixture({ mana: 10, p0: { hand: ['N03', 'N27'], board: ['N05'], deck: ['N01'] } });
  play(s, 'N03');
  eq(slipReady(s, 0), true); eq(salvageReady(s, 0), false); eq(flotillaReady(s, 0), true);
  const r = play(s, 'N27');
  assert.ok(types(r).includes('flotilla') && !types(r).includes('slipstream') && !types(r).includes('salvage'));
  eq(clone(s).players[0].board.length, 4);
  assert.ok(viewFor(s, 0).players[0].board.length === 4);
});
test('flotilla: with no enemy minions the Drummer still earns the bonus and no damage event follows', () => {
  const s = fixture({ mana: 4, p0: { hand: ['K15'], board: ['N05', 'N05', 'N05'] }, p1: { board: [] } });
  const r = play(s, 'K15');
  assert.deepEqual(types(r), ['play', 'flotilla']);
  eq(s.phase, 'main');
});

// ---------- opponent ----------
function botTurn(s, level, cap = 30) {
  const seat = s.active, out = [];
  while (s.phase === 'main' && s.active === seat && out.length < cap) {
    const a = chooseAction(s, seat, { level });
    const id = a.type === 'play' ? s.players[seat].hand.find((c) => c.iid === a.card).id : null;
    const r = apply(s, a, { record: true });
    assert.ok(r.ok, 'bot action must be legal: ' + JSON.stringify(a));
    if (a.type === 'end') break;
    out.push({ ...a, id, ev: r.events.map((e) => e.t).filter((t) => t === 'flotilla') });
  }
  return out;
}
for (const level of ['standard', 'expert']) {
  test(`flotilla AI (${level}) 1: Wick Basket before Slag Drummer opens the way to a lethal attack`, () => {
    const p = puzzleById('full-sail');
    eq(runScript(p, p.solution), 'solved');
    const s = fixture({ mana: 5, p0: { hand: ['K15', 'N03'], board: ['K06', 'N05'] }, p1: { hero: { hp: 5 }, board: [['N01', { hp: 1 }], ['N01', { hp: 1 }]] } });
    const acts = botTurn(s, level);
    eq(s.phase, 'over', JSON.stringify(acts)); eq(s.winner, 0);
  });
  test(`flotilla AI (${level}) 2: Tin Parade first, then the Drummer sweeps a row of small minions`, () => {
    const s = fixture({ mana: 6, p0: { hand: ['K05', 'K15'], deck: ['N05', 'N05'] }, p1: { board: [['N02', {}], ['N02', {}], ['K01', {}]], hero: { hp: 30 } } });
    const acts = botTurn(s, level);
    const iP = acts.findIndex((a) => a.id === 'K05'), iD = acts.findIndex((a) => a.id === 'K15');
    assert.ok(iP >= 0 && iD > iP && acts[iD].ev.includes('flotilla'), JSON.stringify(acts));
    eq(s.players[1].board.length, 0);
  });
}

// ---------- challenges ----------
test('challenges: sixteen, and the three new ones turn on the order of the same cards', () => {
  eq(PUZZLES.length, 16);
  for (const id of ['wreck-and-rebuild', 'second-voice', 'full-sail']) {
    const p = puzzleById(id);
    assert.ok(p, id);
    eq(runScript(p, p.solution), 'solved', id);
    eq(runScript(p, p.trap), 'failed', id);
    // the trap plays the same cards as the solution
    const cards = (steps) => steps.filter((x) => x.play).map((x) => x.play).sort().join();
    eq(cards(p.trap), cards(p.solution), id);
  }
});

// ---------- lists and advice ----------
test('flotilla lists: legal, sold on the keyword, and the advice finds the plan', () => {
  for (const id of ['recipe-iva-parade', 'recipe-oru-fleet']) {
    const d = D.recipeDecks().find((r) => r.id === id);
    assert.ok(d && D.isValid(d), id);
    assert.match(d.style, /flotilla/);
    const a = analyze(d);
    assert.ok(a.notes.some((n) => n.code === 'flotPlan'), JSON.stringify(a.notes));
    eq(a.notes.filter((n) => n.kind === 'warn').length, 0, JSON.stringify(a.notes));
    assert.ok(a.counts.flotilla >= 4);
    const c = combos(d);
    assert.ok(c.length >= 2 && c.some((x) => x.have && x.ids.some((i) => CARDS[i].flotilla)), JSON.stringify(c));
    for (const x of c) assert.ok(x.text.length > 20 && /mana/.test(x.mana));
  }
});
test('flotilla advice: few summoners is a tip with cards to add, and a summoner list is pointed at the keyword', () => {
  assert.ok(rolesOf(CARDS.K15).has('flotilla') && rolesOf(CARDS.K15).has('sweep'));
  const lonely = { keeper: 'iva', cards: { N27: 2, K15: 2, N05: 2, N10: 2, N15: 2, K06: 2, K09: 2, K12: 2, N08: 2, N17: 2, N21: 2, N11: 2 } };
  const a = analyze(lonely);
  const tip = a.notes.find((n) => n.code === 'flotFew');
  assert.ok(tip && tip.cards.length, JSON.stringify(a.notes));
  assert.ok(T.adviceText.flotFew(tip.n ? tip : { ...tip }).includes('three minions'));
  const wide = { keeper: 'iva', cards: { N03: 2, N07: 2, K05: 2, N20: 2, K01: 2, K03: 2, K06: 2, K07: 2, K10: 2, N16: 2, K04: 2, N05: 2 } };
  const b = analyze(wide);
  const add = b.notes.find((n) => n.code === 'flotAdd');
  assert.ok(add && add.cards.includes('N27'), JSON.stringify(b.notes));
  for (const n of [...a.notes, ...b.notes]) assert.ok(typeof T.adviceText[n.code](n) === 'string', n.code);
});
test('flotilla lists: twenty bot duels each against a starter finish without an illegal move', () => {
  const fails = [];
  for (const id of ['recipe-iva-parade', 'recipe-oru-fleet']) {
    const c = series(10, 5100, [RECIPES[id], PRESETS['preset-oru']], [{}, {}], fails);
    const d = series(10, 5200, [RECIPES[id], PRESETS['preset-iva']], [{}, {}], fails);
    eq(c.games + d.games, 20, id);
  }
  assert.deepEqual(fails, []);
});
