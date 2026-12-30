// Round 10 (review of 2026-12-31 02:12): the Slipstream keyword, its three cards, the two lists
// built on it, the opponent's sequencing and the Combos section of the deck advice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, clone, slipReady, salvageReady } from '../js/engine.js';
import { CARDS, COLLECTIBLE, KEYWORDS, RECIPES, PRESETS } from '../js/cards.js';
import { chooseAction, viewFor } from '../js/ai.js';
import { analyze, combos, rolesOf } from '../js/insight.js';
import * as D from '../js/decks.js';
import { T, describe } from '../js/strings.js';
import { fixture, act, hand, unit } from './helpers.mjs';
import { series } from './simlib.mjs';

const eq = assert.equal;
const types = (r) => r.events.map((e) => e.t);
const cardIn = (s, pl, id) => s.players[pl].hand.find((c) => c.id === id).iid;
const play = (s, id, extra = {}) => act(s, { type: 'play', card: cardIn(s, s.active, id), ...extra });
const on = (s, pl, id) => s.players[pl].board.find((m) => m.id === id);

test('slipstream: three declarative cards in a catalog of 69 designs, twelve keywords, twenty-four lists', () => {
  eq(COLLECTIBLE.length, 69);
  eq(Object.keys(KEYWORDS).length, 12);
  assert.match(KEYWORDS.slipstream.text, /spell earlier this turn/);
  for (const id of ['N26', 'K14', 'T14']) assert.ok(Array.isArray(CARDS[id].slipstream) && CARDS[id].slipstream.length, id);
  eq(CARDS.N26.crew, 'common'); eq(CARDS.K14.crew, 'kiln'); eq(CARDS.T14.crew, 'tide');
  assert.deepEqual(D.keywordsOf(CARDS.N26), ['slipstream']);
  assert.ok(!CARDS.N26.kw.includes('shell'), 'the Skiff has no Shell of its own');
  eq(Object.keys(PRESETS).length + Object.keys(RECIPES).length, 24);
});

// ---------- rules ----------
test('slipstream: a spell switches it on and Squall Skiff gains Shell alone', () => {
  const s = fixture({ mana: 4, p0: { hand: ['N03', 'N26'] } });
  eq(slipReady(s, 0), false);
  assert.ok(play(s, 'N03').ok);
  eq(slipReady(s, 0), true); eq(slipReady(s, 1), false);
  const r = play(s, 'N26');
  assert.deepEqual(types(r), ['play', 'slipstream', 'grant']);
  eq(r.events[0].slipstream, true);
  assert.deepEqual(r.events[2].kw, ['shell']);
  const skiff = on(s, 0, 'N26');
  eq(skiff.shell, true); eq(skiff.guard, false);
  eq(r.events[1].snap.players[0].spells, 1, 'the condition is in the recorded snapshot');
  assert.match(describe(r.events[1], 0, () => 'x'), /^Slipstream: Squall Skiff gets its bonus/);
  assert.match(describe(r.events[2], 0, () => 'Squall Skiff'), /gains Shell\.$/);
});

test('slipstream: without a spell the card is legal and plain', () => {
  const s = fixture({ mana: 3, p0: { hand: ['N26'] } });
  const r = play(s, 'N26');
  assert.deepEqual(types(r), ['play']);
  eq(r.events[0].slipstream, false);
  eq(on(s, 0, 'N26').shell, false);
});

test('slipstream: Reserve Bell counts as a spell', () => {
  const s = fixture({ mana: 2, p0: { hand: ['BELL', 'K14'] }, p1: { hero: { hp: 30 } } });
  assert.ok(play(s, 'BELL').ok);
  eq(slipReady(s, 0), true);
  const r = play(s, 'K14');
  assert.ok(r.ok); assert.ok(types(r).includes('slipstream'));
  eq(s.players[1].hero.hp, 28);
});

test('slipstream: minions, Arrivals, Last Lights, powers, draws and burns do not switch it on', () => {
  // minion with an Arrival, a power, an attack that sets off a Last Light that draws a spell
  const s = fixture({ mana: 10, p0: { hand: ['N07', 'N11', 'K14'], board: ['N09'], deck: ['N03', 'N03', 'N03'] }, p1: { board: ['N05'] } });
  assert.ok(play(s, 'N07').ok);
  assert.ok(play(s, 'N11').ok); // Arrival draws a spell
  assert.ok(act(s, { type: 'power', target: s.players[1].hero.id }).ok);
  assert.ok(act(s, { type: 'attack', source: unit(s, 0).iid, target: unit(s, 1).iid }).ok); // Gull dies, draws
  eq(s.players[0].spells, 0); eq(slipReady(s, 0), false);
  const hp = s.players[1].hero.hp;
  const r = play(s, 'K14');
  eq(r.events[0].slipstream, false); eq(s.players[1].hero.hp, hp);
  // a burned spell
  const b = fixture({ mana: 3, p0: { hand: ['N11', ...Array(10).fill('N05')], deck: ['N03'] } });
  const rb = play(b, 'N11');
  assert.ok(types(rb).includes('burn')); eq(b.players[0].spells, 0);
});

test('slipstream: rejected plays leave the state byte for byte and do not count', () => {
  const s = fixture({ mana: 1, p0: { hand: ['N08', 'N17', 'N26'] } });
  const before = JSON.stringify(s);
  eq(act(s, { type: 'play', card: cardIn(s, 0, 'N08') }).ok, false); // no target
  eq(act(s, { type: 'play', card: cardIn(s, 0, 'N17') }).ok, false); // no mana
  eq(act(s, { type: 'play', card: 'nope' }).ok, false);
  eq(JSON.stringify(s), before); eq(slipReady(s, 0), false);
});

test('slipstream: one bonus per card however many spells; several cards in a turn each get theirs', () => {
  const s = fixture({ mana: 10, p0: { mana: 12, hand: ['N03', 'K04', 'K14', 'K14', 'N26'] }, p1: { hero: { hp: 30 } } });
  play(s, 'N03'); play(s, 'K04', { target: s.players[1].hero.id });
  eq(s.players[0].spells, 2); eq(s.players[1].hero.hp, 28);
  const r = play(s, 'K14');
  eq(types(r).filter((t) => t === 'slipstream').length, 1); eq(s.players[1].hero.hp, 26);
  play(s, 'K14'); eq(s.players[1].hero.hp, 24);
  play(s, 'N26'); eq(on(s, 0, 'N26').shell, true);
});

test('slipstream: resets at the start of each turn for both seats', () => {
  const s = fixture({ mana: 10, p0: { hand: ['N03', 'N26'], deck: ['N05', 'N05'] }, p1: { hand: ['N26'], deck: ['N05', 'N05'] } });
  play(s, 'N03');
  act(s, { type: 'end' });
  eq(s.players[0].spells, 0); eq(slipReady(s, 1), false);
  const r = play(s, 'N26'); eq(r.events[0].slipstream, false);
  act(s, { type: 'end' });
  eq(slipReady(s, 0), false);
  eq(play(s, 'N26').events[0].slipstream, false);
});

test('slipstream: Rainwake Conductor excludes itself and reaches only minions present', () => {
  const s = fixture({ keepers: ['oru', 'iva'], mana: 5, p0: { hand: ['N03', 'T14'], board: ['T01'] }, p1: { board: ['N05'] } });
  play(s, 'N03');
  const r = play(s, 'T14');
  assert.deepEqual(types(r), ['play', 'slipstream', 'buff']);
  eq(r.events[2].ids.length, 3);
  const c = on(s, 0, 'T14'); eq(c.atk, 3); eq(c.hp, 4);
  const dew = on(s, 0, 'T01'); eq(dew.atk, 2); eq(dew.hp, 4); eq(dew.maxHp, 4);
  assert.ok(s.players[0].board.filter((m) => m.id === 'WICK').every((m) => m.atk === 2 && m.hp === 2));
  const foe = unit(s, 1); eq(foe.atk, 2); eq(foe.hp, 3);
  // alone on the row: the bonus happens and changes nothing
  const lone = fixture({ keepers: ['oru', 'iva'], mana: 6, p0: { hand: ['T05', 'T14'], deck: ['N05'] } });
  play(lone, 'T05');
  const r2 = play(lone, 'T14');
  assert.deepEqual(types(r2), ['play', 'slipstream']);
});

test('slipstream: Furnace Soloist respects armor and ends the duel when lethal', () => {
  const s = fixture({ mana: 4, p0: { hand: ['N03', 'K14'] }, p1: { hero: { hp: 10, armor: 1 } } });
  play(s, 'N03');
  const r = play(s, 'K14');
  const hit = r.events.find((e) => e.t === 'damage').hits[0];
  eq(hit.armor, 1); eq(hit.n, 1); eq(s.players[1].hero.hp, 9); eq(s.players[1].hero.armor, 0);
  const k = fixture({ mana: 4, p0: { hand: ['N03', 'K14', 'N05'] }, p1: { hero: { hp: 2 } } });
  play(k, 'N03');
  const rk = play(k, 'K14');
  eq(k.phase, 'over'); eq(k.winner, 0); eq(types(rk).at(-1), 'over');
  eq(act(k, { type: 'play', card: hand(k, 0) }).ok, false);
});

test('slipstream and salvage coexist: one turn can satisfy both, and neither sets the other', () => {
  const s = fixture({ mana: 10, p0: { hand: ['K13', 'K14', 'N25'], board: ['N02'], deck: ['N05', 'N05'] }, p1: { board: ['N05', 'N05'], hero: { hp: 30 } } });
  act(s, { type: 'attack', source: unit(s, 0).iid, target: unit(s, 1).iid });
  eq(salvageReady(s, 0), true); eq(slipReady(s, 0), false);
  const net = play(s, 'K13', { target: unit(s, 1, 1).iid });
  assert.ok(types(net).includes('salvage') && !types(net).includes('slipstream'));
  eq(slipReady(s, 0), true);
  const solo = play(s, 'K14');
  assert.ok(types(solo).includes('slipstream') && !types(solo).includes('salvage'));
  const scav = play(s, 'N25');
  assert.ok(types(scav).includes('salvage') && !types(scav).includes('slipstream'));
  eq(s.players[1].hero.hp, 28);
  // a spell alone does not fake a death, a death alone does not fake a spell
  const t = fixture({ mana: 10, p0: { hand: ['N03', 'N25'] } });
  play(t, 'N03'); eq(play(t, 'N25').events[0].salvage, false);
});

test('slipstream: clone, the hidden-information view and old states without the field', () => {
  const s = fixture({ mana: 5, p0: { hand: ['N03', 'N26'] } });
  play(s, 'N03');
  eq(clone(s).players[0].spells, 1); eq(viewFor(s, 0).players[0].spells, 1);
  const old = fixture({ mana: 5, p0: { hand: ['N26', 'N03'] } });
  for (const p of old.players) delete p.spells;
  eq(slipReady(old, 0), false);
  eq(play(old, 'N26').events[0].slipstream, false);
  play(old, 'N03'); eq(old.players[0].spells, 1);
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
    out.push({ ...a, id, ev: r.events.map((e) => e.t).filter((t) => t === 'salvage' || t === 'slipstream') });
  }
  return out;
}
for (const level of ['standard', 'expert']) {
  test(`slipstream AI (${level}) 1: Reserve Bell, then Furnace Soloist, is lethal`, () => {
    const s = fixture({ mana: 3, p0: { hand: ['BELL', 'K14'] }, p1: { hero: { hp: 2 }, board: ['N15'] } });
    const acts = botTurn(s, level);
    eq(s.phase, 'over', JSON.stringify(acts)); eq(s.winner, 0);
  });
  test(`slipstream AI (${level}) 2: a cheap spell, then the Soloist, finishes through armor`, () => {
    const s = fixture({ mana: 5, p0: { hand: ['K04', 'K14', 'N05'] }, p1: { hero: { hp: 2, armor: 2 }, board: ['N21'] } });
    const acts = botTurn(s, level);
    eq(s.phase, 'over', JSON.stringify(acts)); eq(s.winner, 0);
  });
  test(`slipstream AI (${level}) 3: Wick Basket before Rainwake Conductor when a row is worth having`, () => {
    const s = fixture({ keepers: ['oru', 'iva'], mana: 5, p0: { hand: ['N03', 'T14'], board: ['T01'] }, p1: { board: ['N05'] } });
    const acts = botTurn(s, level);
    const iB = acts.findIndex((a) => a.id === 'N03'), iC = acts.findIndex((a) => a.id === 'T14');
    assert.ok(iB >= 0 && iC > iB, JSON.stringify(acts));
    eq(s.players[0].board.filter((m) => m.id === 'WICK' && m.atk === 2).length, 2);
  });
  test(`slipstream AI (${level}) 4: a defensive spell before Squall Skiff`, () => {
    const s = fixture({ keepers: ['oru', 'iva'], mana: 5, p0: { hand: ['T05', 'N26'], deck: ['N05', 'N05'] }, p1: { board: ['N05'] } });
    const acts = botTurn(s, level);
    const skiff = on(s, 0, 'N26');
    assert.ok(skiff && skiff.shell, JSON.stringify(acts));
    eq(s.players[0].hero.armor, 3);
  });
  test(`slipstream AI (${level}) 5: a trade for Salvage, then a spell for Slipstream, in one turn`, () => {
    // the Guard forces the Finch into a trade; the Net then draws (Salvage) and switches the Soloist on (Slipstream)
    const s = fixture({ mana: 5, p0: { hand: ['K13', 'K14'], board: ['N02'], deck: ['N05', 'N05'] }, p1: { board: ['N10'], hero: { hp: 20 } } });
    const acts = botTurn(s, level);
    const fired = acts.flatMap((a) => a.ev);
    assert.ok(fired.includes('slipstream'), 'the Soloist had its bonus: ' + JSON.stringify(acts));
    assert.ok(fired.includes('salvage'), 'the Net had its bonus: ' + JSON.stringify(acts));
    eq(s.players[1].hero.hp, 18); eq(s.players[0].hand.length, 1);
  });
  test(`slipstream AI (${level}) 6: with no spell to wait for, the payoff is played plain`, () => {
    const s = fixture({ mana: 3, p0: { hand: ['K14'] }, p1: { board: ['N05'] } });
    const acts = botTurn(s, level);
    assert.ok(on(s, 0, 'K14'), JSON.stringify(acts));
    const t = fixture({ keepers: ['oru', 'iva'], mana: 4, p0: { hand: ['T14', 'N22'] }, p1: { board: ['N05'] } });
    botTurn(t, level);
    assert.ok(on(t, 0, 'T14'), 'a six-mana spell it cannot afford is no reason to hold the Conductor');
  });
}
test('slipstream AI (casual): legal, and reads nothing hidden', () => {
  const mk = (oppHand) => fixture({ mana: 6, p0: { hand: ['N26', 'K04', 'K14'], board: ['N02'] }, p1: { board: ['N05', 'N10'], hand: oppHand } });
  const a = mk(['N24', 'K12', 'N17']), b = mk(['N01', 'N01', 'N01']);
  assert.deepEqual(chooseAction(a, 0, { level: 'casual' }), chooseAction(b, 0, { level: 'casual' }));
  botTurn(a, 'casual');
});

// ---------- recipes ----------
test('slipstream recipes: Bellstorm and Rainwake Choir are legal lists and finish seeded duels', () => {
  const bell = RECIPES['recipe-iva-bell'], choir = RECIPES['recipe-oru-choir'];
  for (const r of [bell, choir]) {
    eq(r.cards.length, 24);
    const d = D.recipeDecks().find((x) => x.id === r.id);
    assert.ok(D.isValid(d), r.name);
    assert.ok(Object.values(d.cards).every((n) => n === 2));
    assert.ok(r.cards.filter((id) => CARDS[id].slipstream).length >= 4, r.name);
  }
  eq(bell.keeper, 'iva'); eq(choir.keeper, 'oru');
  const fails = [];
  const a = series(6, 9300, [bell, PRESETS['preset-oru']], [{ level: 'standard' }, { level: 'standard' }], fails);
  const b = series(6, 9400, [choir, PRESETS['preset-iva']], [{ level: 'standard' }, { level: 'standard' }], fails);
  assert.deepEqual(fails, []); eq(a.games, 6); eq(b.games, 6);
  // earlier lists untouched
  eq(RECIPES['recipe-iva-ash'].cards.join(' '), 'K01 K01 N09 N09 N12 N12 N16 N16 N25 N25 K03 K03 K06 K06 K07 K07 K05 K05 K10 K10 K11 K11 K13 K13');
});

// ---------- advice and combos ----------
const deckOf = (keeper, ids) => ({ keeper, cards: Object.fromEntries(ids.split(' ').map((id) => [id, 2])) });
const choirDeck = () => D.recipeDecks().find((d) => d.id === 'recipe-oru-choir');
const bellDeck = () => D.recipeDecks().find((d) => d.id === 'recipe-iva-bell');

test('advice: Slipstream roles, plan, too few cheap spells, and the pointer for spell-heavy lists', () => {
  assert.ok(rolesOf(CARDS.K14).has('slipstream') && rolesOf(CARDS.K14).has('burn'));
  assert.ok(rolesOf(CARDS.K02).has('cheapSpell') && !rolesOf(CARDS.N13).has('cheapSpell'));
  assert.ok(analyze(bellDeck()).notes.some((n) => n.code === 'slipPlan'));
  const few = analyze(deckOf('iva', 'K14 N26 N05 N06 N07 K03 K06 N10 N12 N15 K09 K11'));
  const note = few.notes.find((n) => n.code === 'slipFew');
  assert.ok(note && note.cards.length && note.cards.every((id) => CARDS[id].type === 'spell' && CARDS[id].cost <= 2 && CARDS[id].crew !== 'tide'));
  assert.match(T.adviceText.slipFew(note), /Furnace Soloist and Squall Skiff pay off only after you have played a spell/);
  const add = analyze(deckOf('oru', 'N03 N04 T04 T05 T02 N08 N05 N06 N07 T01 T03 N10')).notes.find((n) => n.code === 'slipAdd');
  assert.deepEqual(add.cards, ['N26', 'T14']);
});

test('combos: pairs in the list come first, with the right mana and conditions', () => {
  const c = combos(choirDeck());
  eq(c.length, 3);
  assert.ok(c.every((x) => x.have && !x.add));
  const wick = c.find((x) => x.ids.join('+') === 'N03+T14');
  eq(wick.cost, 5); assert.match(wick.mana, /^Five mana\.$/); assert.match(wick.text, /\+1\/\+1/); assert.match(wick.text, /three free slots/);
  for (const d of [...D.presetDecks(), ...D.recipeDecks()]) {
    const list = combos(d);
    assert.ok(list.length <= 3, d.name);
    for (const x of list) {
      eq(x.cost, CARDS[x.ids[0]].cost + CARDS[x.ids[1]].cost, d.name);
      eq(x.have, x.ids.every((id) => d.cards[id] > 0), d.name);
      for (const id of [...x.ids, ...(x.add ? [x.add] : [])]) {
        assert.ok(!CARDS[id].generated, 'never a generated card');
        assert.ok(D.allowedIn(id, d.keeper), `${d.name}: ${id} fits the keeper`);
      }
      if (x.add) { assert.ok(!(d.cards[x.add] > 0)); assert.ok(x.ids.includes(x.add)); }
      eq(new Set(list.map((y) => y.ids.join('+'))).size, list.length, 'no pair twice');
    }
  }
  const bell = combos(bellDeck()).map((x) => x.ids.join('+'));
  assert.ok(bell.includes('K04+K14'), bell.join());
  const wreck = combos(D.recipeDecks().find((d) => d.id === 'recipe-oru-wreck'));
  assert.match(wreck.find((x) => x.ids.join('+') === 'N02+T13').text, /5\/6 Guard/);
});

test('combos: a payoff with no enabler asks for one, and the answer changes with the list', () => {
  const d = deckOf('iva', 'K14 N05 N06 N07 K03 K06 N10 N12 N15 K09 K11 K01');
  const first = combos(d);
  assert.ok(first[0].add && first[0].ids[1] === 'K14' && CARDS[first[0].add].type === 'spell', JSON.stringify(first[0]));
  d.cards.K02 = 1; // one copy is enough for the pair to exist
  const second = combos(d);
  assert.ok(second[0].have && second[0].ids.join('+') === 'K02+K14');
  delete d.cards.K14;
  assert.ok(!combos(d).some((x) => x.have && x.ids.includes('K14')));
  eq(combos({ keeper: 'oru', cards: {} }).filter((x) => x.have).length, 0);
});

test('strings: Slipstream wording is present for the table, the ledger and the filter', () => {
  assert.ok(T.slipOn && T.slipOff && T.kwPop.slipstream && T.kwPop.slipReady && T.slipLabel.on);
  assert.deepEqual(D.filterCards({ q: '', mana: [], source: [], type: [], kw: ['slipstream'] }, 'iva'), ['K14', 'N26']);
  assert.deepEqual(D.filterCards({ q: 'slipstream', mana: [], source: [], type: [], kw: [] }, 'oru'), ['N26', 'T14']);
});
