// Round 14 (player feedback of 2026-12-31): the Grit keyword, its three cards, the two lists built
// on it, the three-keyword challenge, the opponent and the deck advice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { legalActions, apply, clone } from '../js/engine.js';
import { CARDS, COLLECTIBLE, KEYWORDS, RECIPES, PRESETS } from '../js/cards.js';
import { chooseAction } from '../js/ai.js';
import { analyze, combos, rolesOf } from '../js/insight.js';
import { PUZZLES, puzzleById, puzzleState, runScript } from '../js/puzzles.js';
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

test('grit: 69 designs, twelve keywords, twenty-four lists, sixteen challenges, three declarative cards', () => {
  eq(COLLECTIBLE.length, 69);
  eq(Object.keys(KEYWORDS).length, 12);
  for (const id of ['N30', 'K18', 'T18']) {
    assert.ok(Array.isArray(CARDS[id].grit) && CARDS[id].grit.length, id);
    assert.match(CARDS[id].text, /Grit: /);
    assert.ok(D.keywordsOf(CARDS[id]).includes('grit'));
  }
  eq(Object.keys(PRESETS).length + Object.keys(RECIPES).length, 24);
  eq(PUZZLES.length, 16);
  eq(D.filterCards({ q: 'grit', source: ['common', 'kiln', 'tide'] }).length, 3);
  eq(D.filterCards({ kw: ['grit'] }, 'iva').length, 2);
});

// ---------- rules ----------
test('grit: a minion that is attacked and lives pays once, after the blow', () => {
  const s = fixture({ p0: { board: ['N05'] }, p1: { board: ['K18'] } });
  const r = act(s, { type: 'attack', source: s.players[0].board[0].iid, target: s.players[1].board[0].iid });
  assert.deepEqual(types(r), ['attack', 'damage', 'deaths', 'grit', 'damage']);
  eq(on(s, 1, 'K18').hp, 3);
  eq(s.players[0].hero.hp, 28, 'the Boar belongs to seat 1, so seat 0 is its enemy hero');
  assert.match(describe(r.events.find((e) => e.t === 'grit'), 0, (id) => CARDS[id].name), /Grit: .*Clinker Boar.* took damage/);
});
test('grit: it pays when it attacks into a minion too, and the Urchin keeps the attack', () => {
  const s = fixture({ p0: { board: ['N30'] }, p1: { board: ['N01'] } });
  const u = s.players[0].board[0];
  const r = act(s, { type: 'attack', source: u.iid, target: s.players[1].board[0].iid });
  eq(types(r).filter((t) => t === 'grit').length, 1);
  eq(u.atk, 3); eq(u.hp, 3);
  act(s, { type: 'end' }); act(s, { type: 'end' });
  eq(on(s, 0, 'N30').atk, 3, 'a lasting buff');
});
test('grit: a minion that dies pays nothing, and a blow of 0 or a broken Shell is not damage', () => {
  const s = fixture({ p0: { board: ['N21'] }, p1: { board: [['K18', { hp: 4 }]] } });
  const r = act(s, { type: 'attack', source: s.players[0].board[0].iid, target: s.players[1].board[0].iid });
  eq(types(r).includes('grit'), false);
  eq(s.players[0].hero.hp, 30);
  // Shell: Glass Buoy on a Tortoise takes the first blow whole
  const t = fixture({ keepers: ['oru', 'iva'], p0: { board: [['T18', { shell: true }]] }, p1: { board: ['N05'] }, active: 1 });
  const hand = t.players[0].hand.length;
  const r2 = act(t, { type: 'attack', source: t.players[1].board[0].iid, target: t.players[0].board[0].iid });
  eq(types(r2).includes('grit'), false);
  eq(t.players[0].hand.length, hand);
  eq(on(t, 0, 'T18').hp, 6);
});
test('grit: Kiln Spill sets off every Grit minion that lives through it, mine first, left to right', () => {
  const s = fixture({ p0: { hand: ['K08'], board: ['N30', 'K18', ['N30', { hp: 2 }]] }, p1: { board: ['K18', 'N01'] } });
  const r = play(s, 'K08');
  const grits = r.events.filter((e) => e.t === 'grit');
  assert.deepEqual(grits.map((e) => [e.pl, e.card]), [[0, 'N30'], [0, 'K18'], [1, 'K18']]);
  eq(s.players[0].board.length, 2, 'the Urchin on 2 health died and paid nothing');
  eq(s.players[1].board.length, 1);
  eq(s.players[1].hero.hp, 28); eq(s.players[0].hero.hp, 28);
  eq(s.players[0].board[0].atk, 3);
  assert.ok(types(r).indexOf('deaths') < types(r).indexOf('grit'), 'the dead are cleared before Grit answers');
});
test('grit: each blow counts, healing lets it be hurt again, and the Tortoise draws', () => {
  const s = fixture({ keepers: ['oru', 'iva'], p0: { hand: ['T02'], board: ['T18'] }, p1: { board: ['N05', 'N05'] }, active: 1 });
  const hand = s.players[0].hand.length;
  for (const m of [...s.players[1].board]) act(s, { type: 'attack', source: m.iid, target: s.players[0].board[0].iid });
  eq(s.players[0].hand.length, hand + 2);
  eq(on(s, 0, 'T18').hp, 2);
  act(s, { type: 'end' });
  play(s, 'T02', { target: s.players[0].board[0].iid });
  eq(on(s, 0, 'T18').hp, 6);
});
test('grit: a Boar whose Grit ends the duel stops everything after it', () => {
  const s = fixture({ p0: { hand: ['K08'], board: ['K18', 'K18'] }, p1: { hero: { hp: 2 } } });
  const r = play(s, 'K08');
  eq(s.phase, 'over'); eq(s.winner, 0);
  eq(r.events.filter((e) => e.t === 'grit').length, 1);
});
test('grit: a Tortoise drawing from an empty deck takes fatigue, and a refused action changes nothing', () => {
  const s = fixture({ keepers: ['oru', 'iva'], p0: { board: ['T18'] }, p1: { board: ['N05'] }, active: 1 });
  s.players[0].deck = [];
  const r = act(s, { type: 'attack', source: s.players[1].board[0].iid, target: s.players[0].board[0].iid });
  assert.ok(types(r).includes('fatigue'));
  eq(s.players[0].hero.hp, 29);
  const before = JSON.stringify(s);
  eq(apply(s, { type: 'attack', source: s.players[1].board[0].iid, target: 'h0' }).ok, false);
  eq(JSON.stringify(s), before);
  assert.ok(!('hurt' in s.players[0].board[0]), 'the marker does not outlive the blow');
});

// ---------- opponent ----------
test('grit: the bot does not feed a Boar a blow it survives when that costs the game', () => {
  // attacking the Boar with the 2/3 Beetle would deal 2 to my own hero, who has 2 health left
  for (const level of ['standard', 'expert']) {
    const s = fixture({ mana: 0, p0: { hero: { hp: 2 }, board: ['N05'] }, p1: { board: [['K18', { guard: true }]] } });
    eq(chooseAction(s, 0, { level }).type, 'end', level);
  }
});
test('grit: the bot pours Kiln Spill over its own Boars for lethal', () => {
  const s = fixture({ mana: 3, p0: { hand: ['K08'], board: [['K18', { attacked: true }], ['K18', { attacked: true }]] }, p1: { hero: { hp: 4 } } });
  eq(chooseAction(s, 0, {}).type, 'play');
});

// ---------- challenge, lists, advice ----------
test('grit: Struck Thrice is won only by casting the Spill before the Soloist', () => {
  const p = puzzleById('struck-thrice');
  eq(runScript(p, p.solution), 'solved');
  eq(runScript(p, p.trap), 'failed');
  // every line of the turn: all winning ones play Kiln Spill before Furnace Soloist
  let wins = 0, nodes = 0;
  const walk = (st, log) => {
    if (++nodes > 400000) throw new Error('too many lines');
    if (st.phase === 'over') { if (st.winner === 0) { wins++; assert.ok(log.includes('K08') && log.indexOf('K08') < log.indexOf('K14'), log.join(' ')); } return; }
    if (st.active !== 0) return;
    for (const a of legalActions(st, { compact: true })) {
      if (a.type === 'end') continue;
      const c = clone(st), id = a.type === 'play' ? st.players[0].hand.find((x) => x.iid === a.card).id : a.type;
      if (apply(c, a).ok) walk(c, [...log, id]);
    }
  };
  walk(puzzleState(p), []);
  assert.ok(wins >= 1);
});
test('grit: both lists are legal, hold the keyword and read as a Grit plan', () => {
  for (const [id, keeper] of [['recipe-iva-clinker', 'iva'], ['recipe-oru-saltback', 'oru']]) {
    const r = RECIPES[id], deck = { keeper, cards: counts(r.cards) };
    eq(r.keeper, keeper); eq(D.isValid({ id, name: r.name, ...deck }), true, id);
    eq(r.cards.filter((c) => CARDS[c].grit).length, 4);
    assert.match(r.blurb, /each time/);
    const a = analyze(deck);
    assert.ok(a.notes.some((n) => n.code === 'gritPlan'), id + ' ' + a.notes.map((n) => n.code));
    assert.ok(!a.notes.some((n) => n.kind === 'warn'), id + ' ' + a.notes.map((n) => n.code));
    assert.ok(combos(deck).some((c) => c.ids.some((x) => CARDS[x].grit)), id);
  }
});
test('grit: advice warns a Grit list with nothing to tend it and offers the keyword to a list that mends', () => {
  assert.ok(rolesOf(CARDS.T18).has('grit') && rolesOf(CARDS.T18).has('guard'));
  const thin = analyze({ keeper: 'iva', cards: counts(['K18', 'K18', 'N30', 'N30', 'N05', 'N05', 'K01', 'K01', 'K03', 'K03', 'K06', 'K06', 'K04', 'K04', 'N08', 'N08', 'N11', 'N11', 'K09', 'K09', 'N16', 'N16', 'K12', 'K12']) });
  const n = thin.notes.find((x) => x.code === 'gritThin');
  assert.deepEqual(n.cards, ['K08', 'N04']);
  const mend = analyze({ keeper: 'oru', cards: counts(['T02', 'T02', 'N04', 'N04', 'T09', 'T09', 'N05', 'N05', 'T01', 'T01', 'T03', 'T03', 'N10', 'N10', 'N08', 'N08', 'N11', 'N11', 'T08', 'T08', 'T10', 'T10', 'T11', 'T11']) });
  assert.deepEqual(mend.notes.find((x) => x.code === 'gritAdd').cards, ['N30', 'T18']);
});
test('grit: twenty bot duels with the new lists finish without an illegal move', () => {
  const fails = [];
  const a = series(10, 140500, [RECIPES['recipe-iva-clinker'], RECIPES['recipe-oru-saltback']], [{}, {}], fails);
  const b = series(10, 140700, [RECIPES['recipe-oru-saltback'], PRESETS['preset-iva']], [{}, {}], fails);
  eq(fails.length, 0, fails.join('; '));
  eq(a.games + b.games, 20);
});
