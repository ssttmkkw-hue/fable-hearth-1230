// Round 15: the two lists that join two keywords each, and the four lists whose cards changed for balance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, PRESETS, RECIPES } from '../js/cards.js';
import * as D from '../js/decks.js';
import { analyze } from '../js/insight.js';
import { series } from './simlib.mjs';
import { PUZZLES, puzzleById, puzzleState, runScript } from '../js/puzzles.js';
import { apply, clone, legalActions } from '../js/engine.js';

const kwCount = (list, key) => list.cards.filter((id) => CARDS[id][key]).length;

test('hybrid: twenty-four lists, two of them built on two keywords each', () => {
  assert.equal(Object.keys(PRESETS).length + Object.keys(RECIPES).length, 24);
  const struck = RECIPES['recipe-iva-struck'], moored = RECIPES['recipe-oru-moored'];
  assert.equal(struck.keeper, 'iva'); assert.equal(moored.keeper, 'oru');
  assert.ok(kwCount(struck, 'grit') >= 4 && kwCount(struck, 'resound') >= 4, 'Struck Bell holds four Grit and four Resound cards');
  assert.ok(struck.cards.includes('K08'), 'and the spell that sets both off');
  assert.ok(kwCount(moored, 'vigil') >= 4 && kwCount(moored, 'flotilla') >= 4, 'Moored Fleet holds four Vigil and four Flotilla cards');
  for (const d of D.recipeDecks().filter((r) => /struck|moored/.test(r.id))) {
    assert.ok(D.isValid(d), d.name);
    assert.equal(analyze(d).notes.filter((n) => n.kind === 'warn').length, 0, d.name + ' has no warnings');
  }
});

test('hybrid: the balance changes are in the lists and their blurbs name only cards they hold', () => {
  const has = (id, card) => RECIPES[id].cards.includes(card);
  assert.ok(has('recipe-iva-forge', 'N05') && !has('recipe-iva-forge', 'N15'));
  assert.ok(has('recipe-iva-bell', 'N08') && !has('recipe-iva-bell', 'K02'));
  assert.ok(has('recipe-iva-anvil', 'K12') && !has('recipe-iva-anvil', 'K02'));
  assert.ok(has('recipe-iva-parade', 'K06') && !has('recipe-iva-parade', 'N05'));
  const names = Object.values(CARDS).filter((c) => !c.generated).map((c) => c.name);
  for (const r of Object.values(RECIPES).filter((x) => /forge|bell|anvil|parade|struck|moored/.test(x.id))) {
    for (const n of names) if (r.blurb.includes(n)) assert.ok(r.cards.some((id) => CARDS[id].name === n), `${r.name} names ${n} without holding it`);
  }
});

test('hybrid: bot duels with the two new lists finish legally', () => {
  const fails = [];
  const a = series(8, 150500, [RECIPES['recipe-iva-struck'], RECIPES['recipe-oru-moored']], [{}, {}], fails);
  const b = series(6, 150700, [RECIPES['recipe-oru-moored'], PRESETS['preset-iva']], [{}, {}], fails);
  const c = series(6, 150900, [RECIPES['recipe-iva-struck'], PRESETS['preset-oru']], [{}, {}], fails);
  assert.deepEqual(fails, []);
  assert.equal(a.games + b.games + c.games, 20);
});

test('hybrid: Mind the Boar is won only when the first thing to touch the Boar is the Ram', () => {
  assert.equal(PUZZLES.length, 16);
  const p = puzzleById('mind-the-boar');
  assert.equal(runScript(p, p.solution), 'solved');
  assert.equal(runScript(p, p.trap), 'failed');
  // every line of the turn: a win never hurts the Boar with anything but the Ram, and every such blow loses at once
  let wins = 0, losses = 0, nodes = 0;
  const walk = (st, log) => {
    if (++nodes > 200000) throw new Error('too many lines');
    if (st.phase === 'over') { if (st.winner === 0) { wins++; assert.equal(log.find((x) => x.endsWith('>boar')), 'ram>boar', log.join(' ')); } else losses++; return; }
    if (st.active !== 0) return;
    for (const a of legalActions(st, { compact: true })) {
      if (a.type === 'end') continue;
      const c = clone(st), boar = st.players[1].board[0];
      const who = a.type === 'attack' ? (st.players[0].board.find((m) => m.iid === a.source).id === 'N19' ? 'ram' : 'beetle') : a.type;
      const tag = who + '>' + (boar && a.target === boar.iid ? 'boar' : 'other');
      if (apply(c, a).ok) walk(c, [...log, tag]);
    }
  };
  walk(puzzleState(p), []);
  assert.ok(wins >= 1 && losses >= 3, `${wins} wins, ${losses} losses`);
});
