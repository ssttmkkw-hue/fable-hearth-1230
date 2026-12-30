// Round 17: two more lists that join two keywords each, and the Deep Ledger change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, PRESETS, RECIPES } from '../js/cards.js';
import * as D from '../js/decks.js';
import { analyze, combos } from '../js/insight.js';
import { series } from './simlib.mjs';

const kwCount = (list, key) => list.cards.filter((id) => CARDS[id][key]).length;

test('final: twenty-four lists, four of them built on two keywords each', () => {
  assert.equal(Object.keys(PRESETS).length + Object.keys(RECIPES).length, 24);
  assert.equal(Object.values(RECIPES).filter((r) => / and /.test(r.style)).length, 4);
  const regatta = RECIPES['recipe-iva-regatta'], riptide = RECIPES['recipe-oru-riptide'];
  assert.equal(regatta.keeper, 'iva'); assert.equal(riptide.keeper, 'oru');
  assert.ok(kwCount(regatta, 'salvage') >= 4 && kwCount(regatta, 'flotilla') >= 4, 'Cinder Regatta holds four Salvage and four Flotilla cards');
  assert.ok(kwCount(riptide, 'grit') >= 4 && kwCount(riptide, 'sortie') >= 4, 'Riptide Drill holds four Grit and four Sortie cards');
  for (const d of D.recipeDecks().filter((r) => /regatta|riptide/.test(r.id))) {
    assert.ok(D.isValid(d), d.name);
    const a = analyze(d);
    assert.equal(a.notes.filter((n) => n.kind === 'warn').length, 0, d.name + ' has no warnings');
    assert.ok(combos(d).length >= 1, d.name + ' shows a combination');
  }
  const codes = (id) => analyze(D.recipeDecks().find((r) => r.id === id)).notes.map((n) => n.code);
  assert.ok(codes('recipe-iva-regatta').includes('salvagePlan') && codes('recipe-iva-regatta').includes('flotPlan'));
  assert.ok(codes('recipe-oru-riptide').includes('gritPlan') && codes('recipe-oru-riptide').includes('sortPlan'));
});

test('final: Deep Ledger holds the Marten, and the new blurbs name only cards they hold', () => {
  const ledger = RECIPES['recipe-oru-value'];
  assert.ok(ledger.cards.includes('N31') && !ledger.cards.includes('N09'));
  const names = Object.values(CARDS).filter((c) => !c.generated).map((c) => c.name);
  for (const r of Object.values(RECIPES).filter((x) => /value|regatta|riptide/.test(x.id))) {
    for (const n of names) if (r.blurb.includes(n)) assert.ok(r.cards.some((id) => CARDS[id].name === n), `${r.name} names ${n} without holding it`);
  }
});

test('final: bot duels with the two new lists and the changed one finish legally', () => {
  const fails = [];
  const a = series(8, 170500, [RECIPES['recipe-iva-regatta'], RECIPES['recipe-oru-riptide']], [{}, {}], fails);
  const b = series(6, 170700, [RECIPES['recipe-oru-riptide'], PRESETS['preset-iva']], [{}, {}], fails);
  const c = series(6, 170900, [RECIPES['recipe-iva-regatta'], RECIPES['recipe-oru-value']], [{}, {}], fails);
  assert.deepEqual(fails, []);
  assert.equal(a.games + b.games + c.games, 20);
});

test('final: every challenge goal is short enough for the status ribbon of a short landscape screen', async () => {
  const { PUZZLES } = await import('../js/puzzles.js');
  // Mind the Boar had 103 characters and overflowed the ribbon at 844x390; the longest that fits there has 84
  for (const p of PUZZLES) assert.ok(p.brief.length <= 90, `${p.id}: ${p.brief.length} characters`);
});
