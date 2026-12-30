// Round 16 (player feedback of 2026-12-31): the Sortie keyword, its three cards, the two lists built
// on it, the Out and Back challenge, the opponent and the deck advice.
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
const on = (s, pl, id) => s.players[pl].board.find((m) => m.id === id);
const hit = (s, src, target) => act(s, { type: 'attack', source: src.iid, target: typeof target === 'string' ? target : target.iid });

test('sortie: 69 designs, twelve keywords, twenty-four lists, sixteen challenges, three declarative cards', () => {
  eq(COLLECTIBLE.length, 69);
  eq(Object.keys(KEYWORDS).length, 12);
  for (const id of ['N31', 'K19', 'T19']) {
    assert.ok(Array.isArray(CARDS[id].sortie) && CARDS[id].sortie.length, id);
    assert.match(CARDS[id].text, /Sortie: /);
    assert.ok(D.keywordsOf(CARDS[id]).includes('sortie'));
    assert.ok(rolesOf(CARDS[id]).has('sortie'));
  }
  eq(Object.keys(PRESETS).length + Object.keys(RECIPES).length, 24);
  eq(PUZZLES.length, 16);
  eq(D.filterCards({ q: 'sortie', source: ['common', 'kiln', 'tide'] }).length, 3);
  eq(D.filterCards({ kw: ['sortie'] }, 'iva').length, 2);
});

// ---------- rules ----------
test('sortie: attacking a keeper always pays, after the damage', () => {
  const s = fixture({ p0: { board: ['N31'] }, p1: {} });
  const m = s.players[0].board[0], hand = s.players[0].hand.length;
  const r = hit(s, m, s.players[1].hero.id);
  assert.deepEqual(types(r), ['attack', 'damage', 'sortie', 'draw']);
  eq(s.players[0].hand.length, hand + 1);
  eq(r.events.find((e) => e.t === 'sortie').target, s.players[1].hero.id);
  assert.match(describe(r.events.find((e) => e.t === 'sortie'), 0, (id) => CARDS[id].name), /Sortie: .*Boarding Marten.* attacked/);
});
test('sortie: a minion that dies in the attack pays nothing; one that lives pays after the deaths', () => {
  const s = fixture({ p0: { board: ['K19'] }, p1: { board: ['N21', 'N05'] } });
  const r = hit(s, s.players[0].board[0], s.players[1].board[0]);
  eq(types(r).includes('sortie'), false, 'the Whale hits back for 5 and the Raider is gone');
  eq(on(s, 1, 'N05').hp, 3);
  const t = fixture({ p0: { board: ['K19'] }, p1: { board: ['N05', 'T01', 'N24'] } });
  const r2 = hit(t, t.players[0].board[0], t.players[1].board[0]);
  assert.deepEqual(types(r2), ['attack', 'damage', 'deaths', 'sortie', 'damage']);
  eq(on(t, 0, 'K19').hp, 2);
  eq(on(t, 1, 'T01').hp, 2); eq(on(t, 1, 'N24').hp, 6, 'the sweep reaches every enemy minion still in play');
});
test('sortie: the sweep can kill, and the dead leave before the next action', () => {
  const s = fixture({ p0: { board: ['K19'] }, p1: { board: [['N10', { hp: 4 }], ['N01', { hp: 1 }]] } });
  const r = hit(s, s.players[0].board[0], s.players[1].board[0]);
  assert.deepEqual(types(r), ['attack', 'damage', 'sortie', 'damage', 'deaths'], 'the Pup on 1 and the Mouse both die to the sweep');
  eq(s.players[1].board.length, 0);
});
test('sortie: Shoal Lancer comes back with a Shell and keeps it for the next blow', () => {
  const s = fixture({ keepers: ['oru', 'iva'], p0: { board: ['T19'] }, p1: { board: ['N01', 'N05'] } });
  const l = s.players[0].board[0];
  const r = hit(s, l, s.players[1].board[0]);
  assert.deepEqual(types(r), ['attack', 'damage', 'deaths', 'sortie', 'grant']);
  eq(l.hp, 2); eq(l.shell, true);
  act(s, { type: 'end' });
  // the Beetle attacks into the Shell: no damage
  hit(s, s.players[1].board[0], l);
  eq(l.hp, 2); eq(l.shell, false);
  act(s, { type: 'end' });
  // it attacks the keeper, pays again and has its Shell back
  hit(s, l, s.players[1].hero.id);
  eq(l.shell, true);
});
test('sortie: a Shell on the way out means it comes back unhurt and still pays; it attacks once a turn', () => {
  const s = fixture({ keepers: ['oru', 'iva'], p0: { board: [['N31', { shell: true }]] }, p1: { board: ['N21'] } });
  const m = s.players[0].board[0], hand = s.players[0].hand.length;
  const r = hit(s, m, s.players[1].board[0]);
  eq(m.hp, 4); eq(types(r).filter((x) => x === 'sortie').length, 1); eq(s.players[0].hand.length, hand + 1);
  eq(legalActions(s, 0).some((a) => a.type === 'attack' && a.source === m.iid), false);
});
test('sortie: no payment once the attack has won the game; Grit on the other side answers first', () => {
  const s = fixture({ p0: { board: ['N31'] }, p1: { hero: { hp: 2 } } });
  const r = hit(s, s.players[0].board[0], s.players[1].hero.id);
  eq(s.phase, 'over'); eq(types(r).includes('sortie'), false);
  // the Raider attacks an enemy Boar: the Boar lives, its Grit pays, then the Raider's Sortie
  const t = fixture({ p0: { board: [['K19', { hp: 6, maxHp: 6 }]] }, p1: { board: ['K18'] } });
  const r2 = hit(t, t.players[0].board[0], t.players[1].board[0]);
  const order = types(r2).filter((x) => x === 'grit' || x === 'sortie');
  assert.deepEqual(order.slice(0, 2), ['grit', 'sortie']);
});

// ---------- lists, advice, combos ----------
test('sortie lists: Boarding Party and Shoal Lancers are legal, read as Sortie lists and have their combos', () => {
  for (const id of ['recipe-iva-boarding', 'recipe-oru-shoal']) {
    const d = D.recipeDecks().find((x) => x.id === id);
    assert.ok(D.isValid(d), id);
    const a = analyze(d);
    assert.ok(a.counts.sortie >= 4, id);
    assert.ok(a.notes.some((n) => n.code === 'sortPlan'), id + ' ' + JSON.stringify(a.notes.map((n) => n.code)));
    eq(a.notes.filter((n) => n.kind === 'warn').length, 0, id);
    assert.ok(combos(d, 12).some((c) => c.ids.some((x) => CARDS[x].sortie)), id + ' shows a Sortie combo');
    // the blurb names only cards the list holds
    for (const c of COLLECTIBLE) if (RECIPES[id].blurb.includes(CARDS[c].name)) assert.ok(d.cards[c], `${id} blurb names ${CARDS[c].name}`);
  }
  // a Sortie minion with nothing to bring it back gets the honest tip
  const thin = analyze({ keeper: 'iva', cards: { N31: 2, K19: 2, N05: 2, N01: 2, N10: 2, K03: 2, K06: 2, N12: 2, N15: 2, N21: 2, K11: 2, N19: 2 } });
  assert.ok(thin.notes.some((n) => n.code === 'sortThin'));
  // Quick Hands took the Raider this round
  assert.ok(RECIPES['recipe-iva-tempo'].cards.includes('K19') && !RECIPES['recipe-iva-tempo'].cards.includes('K02'));
});
test('sortie: the opponent attacks the keeper with a Marten rather than leaving it at home', () => {
  const s = fixture({ p0: { board: ['N31'] }, p1: { board: [] } });
  const a = chooseAction(s, 0, { level: 'standard' });
  eq(a.type, 'attack');
});
test('sortie: twenty bot duels with the new lists finish without an illegal move', () => {
  const fails = [];
  const a = series(10, 16100, [RECIPES['recipe-iva-boarding'], PRESETS['preset-oru']], [{ level: 'standard' }, { level: 'standard' }], fails);
  const b = series(10, 16200, [RECIPES['recipe-oru-shoal'], PRESETS['preset-iva']], [{ level: 'standard' }, { level: 'standard' }], fails);
  assert.deepEqual(fails, []);
  eq(a.games + b.games, 20);
});

// ---------- challenge ----------
test('sortie: Out and Back is won only by sending the Raider at the Anchor Pup', () => {
  const pz = puzzleById('out-and-back');
  eq(runScript(pz, pz.solution), 'solved');
  eq(runScript(pz, pz.trap), 'failed');
  const s0 = puzzleState(pz);
  const raider = s0.players[0].board[0].iid, pup = s0.players[1].board[0].iid;
  let wins = 0, lines = 0;
  (function walk(s, first) {
    if (s.phase === 'over') { lines++; if (s.winner === 0) { wins++; eq(first, pup, 'every win starts the Raider on the Pup'); } return; }
    for (const a of legalActions(s, 0)) {
      if (a.type !== 'attack' && a.type !== 'power') { lines++; continue; }
      const c = clone(s); apply(c, a);
      walk(c, a.type === 'attack' && a.source === raider ? a.target : first);
    }
  })(s0, null);
  assert.ok(wins >= 1 && lines > 100, `${wins} wins in ${lines} lines`);
});
