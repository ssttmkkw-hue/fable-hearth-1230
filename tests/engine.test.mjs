import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, apply, legalActions, playInfo, attackInfo, powerInfo, atkOf, clone } from '../js/engine.js';
import { CARDS, COLLECTIBLE, PRESETS, KEEPERS } from '../js/cards.js';
import { chooseAction, viewFor } from '../js/ai.js';
import { fixture, act, hand, unit, duel, DECKS } from './helpers.mjs';

const eq = assert.equal;

test('catalog: 48 collectible designs, presets are 24 legal cards', () => {
  eq(COLLECTIBLE.length, 48);
  eq(COLLECTIBLE.filter((id) => CARDS[id].crew === 'common').length, 24);
  for (const d of Object.values(PRESETS)) {
    eq(d.cards.length, 24);
    const crew = KEEPERS[d.keeper].crew;
    const counts = {};
    for (const id of d.cards) {
      counts[id] = (counts[id] || 0) + 1;
      assert.ok(['common', crew].includes(CARDS[id].crew), id);
    }
    assert.ok(Object.values(counts).every((n) => n === 2));
  }
});

test('setup: seats, opening hands, deterministic by seed', () => {
  for (const first of [0, 1]) {
    const s = createMatch({ seed: 42, decks: [DECKS.iva, DECKS.oru], first });
    eq(s.players[first].hand.length, 3);
    eq(s.players[1 - first].hand.length, 4);
    eq(s.players[0].deck.length + s.players[0].hand.length, 24);
  }
  const a = createMatch({ seed: 9, decks: [DECKS.iva, DECKS.oru] });
  const b = createMatch({ seed: 9, decks: [DECKS.iva, DECKS.oru] });
  assert.deepEqual(a, b);
  const firsts = new Set();
  for (let seed = 1; seed < 40; seed++) firsts.add(createMatch({ seed, decks: [DECKS.iva, DECKS.oru] }).first);
  eq(firsts.size, 2);
});

test('mulligan: isolated per seat, keeps positions, Reserve Bell to second seat, first draw', () => {
  const s = createMatch({ seed: 5, decks: [DECKS.iva, DECKS.oru], first: 0 });
  const before1 = JSON.stringify(s.players[1]);
  const keep = s.players[0].hand[1].iid, toss = [s.players[0].hand[0].iid, s.players[0].hand[2].iid];
  eq(apply(s, { type: 'play', card: keep }).ok, false);
  assert.ok(act(s, { type: 'mulligan', player: 0, replace: toss }).ok);
  eq(JSON.stringify(s.players[1]), before1);
  eq(s.players[0].hand.length, 3);
  eq(s.players[0].hand[1].iid, keep);
  assert.ok(!s.players[0].hand.some((c) => toss.includes(c.iid)));
  eq(s.players[0].deck.length, 21);
  assert.ok(toss.every((id) => s.players[0].deck.some((c) => c.iid === id)));
  eq(apply(s, { type: 'mulligan', player: 0, replace: [] }).ok, false);
  eq(s.phase, 'mulligan');
  assert.ok(act(s, { type: 'mulligan', player: 1, replace: [] }).ok);
  eq(s.phase, 'main'); eq(s.active, 0); eq(s.turn, 1);
  eq(s.players[0].hand.length, 4); eq(s.players[0].maxMana, 1); eq(s.players[0].mana, 1);
  eq(s.players[1].hand.length, 5);
  eq(s.players[1].hand.at(-1).id, 'BELL');
  eq(s.players[1].maxMana, 0);
});

test('Reserve Bell: bonus mana is separate and expires at end of turn', () => {
  const s = fixture({ mana: 1, p0: { hand: ['BELL', 'N05'] } });
  assert.ok(act(s, { type: 'play', card: hand(s, 0, 0) }).ok);
  eq(s.players[0].bonus, 1); eq(s.players[0].maxMana, 1);
  assert.ok(act(s, { type: 'play', card: hand(s, 0, 0) }).ok);
  eq(s.players[0].mana + s.players[0].bonus, 0);
  const t = fixture({ mana: 10, p0: { hand: ['BELL'] } });
  act(t, { type: 'play', card: hand(t, 0) });
  eq(t.players[0].mana + t.players[0].bonus, 11);
  act(t, { type: 'end' }); eq(t.players[0].bonus, 0);
  act(t, { type: 'end' });
  eq(t.players[0].mana, 10); eq(t.players[0].bonus, 0); eq(t.players[0].maxMana, 10);
});

test('crystal cap at 10 and refill', () => {
  const s = fixture({ mana: 9 });
  s.players[0].mana = 0;
  act(s, { type: 'end' }); act(s, { type: 'end' });
  eq(s.players[0].maxMana, 10); eq(s.players[0].mana, 10);
  act(s, { type: 'end' }); act(s, { type: 'end' });
  eq(s.players[0].maxMana, 10);
});

test('hand limit: overdraw burns and reveals without triggering', () => {
  const s = fixture({ p0: { hand: Array(10).fill('N05'), deck: ['N13', 'K12'] } });
  act(s, { type: 'end' });
  const r = act(s, { type: 'end' });
  eq(s.players[0].hand.length, 10);
  eq(s.players[0].deck.length, 1);
  const burn = r.events.find((e) => e.t === 'burn');
  eq(burn.card, 'K12');
  eq(s.players[1].hero.hp, 30);
});

test('fatigue escalates per player through armor and can end the game', () => {
  const s = fixture({ p0: { deck: [], hero: { armor: 2 } }, p1: { deck: [] } });
  act(s, { type: 'end' }); // p1 draws: fatigue 1
  eq(s.players[1].hero.hp, 29);
  act(s, { type: 'end' }); // p0 fatigue 1 into armor
  eq(s.players[0].hero.armor, 1); eq(s.players[0].hero.hp, 30);
  act(s, { type: 'end' }); eq(s.players[1].hero.hp, 27);
  act(s, { type: 'end' }); eq(s.players[0].hero.armor, 0); eq(s.players[0].hero.hp, 29);
  const t = fixture({ p0: { deck: [], hand: ['N13'], hero: { hp: 2 } } });
  const r = act(t, { type: 'play', card: hand(t, 0) }); // draw two: 1 then 2
  eq(t.phase, 'over'); eq(t.winner, 1); eq(t.reason, 'fatigue');
  eq(r.events.filter((e) => e.t === 'fatigue').length, 2);
  const u = fixture({ p0: { deck: [], hand: ['N13'], hero: { hp: 1 } } });
  const r2 = act(u, { type: 'play', card: hand(u, 0) });
  eq(r2.events.filter((e) => e.t === 'fatigue').length, 1, 'stops on game over');
  eq(apply(u, { type: 'end' }).error, 'gameOver');
});

test('combat: Shell example from the brief, Guard makes other targets illegal', () => {
  const s = fixture({ p0: { board: [['N05', { atk: 3, hp: 2, maxHp: 2 }]] }, p1: { board: [['N05', { shell: true }]] } });
  const a = unit(s, 0), d = unit(s, 1);
  assert.ok(act(s, { type: 'attack', source: a.iid, target: d.iid }).ok);
  eq(s.players[0].board.length, 0);
  eq(d.shell, false); eq(d.hp, 3); eq(d.atk, 2);
  const g = fixture({ p0: { board: ['N05'] }, p1: { board: [['N05', { shell: true }], ['N05', { guard: true, hp: 2, maxHp: 2, atk: 2 }]] } });
  const before = JSON.stringify(g);
  eq(apply(g, { type: 'attack', source: unit(g, 0).iid, target: unit(g, 1, 0).iid }).error, 'guard');
  eq(apply(g, { type: 'attack', source: unit(g, 0).iid, target: 'h1' }).error, 'guard');
  eq(JSON.stringify(g), before, 'rejected without mutation');
  assert.ok(act(g, { type: 'attack', source: unit(g, 0).iid, target: unit(g, 1, 1).iid }).ok);
});

test('combat: simultaneous lethal retaliation, heroes do not retaliate, attack spent once', () => {
  const s = fixture({ p0: { board: ['N05', 'N05'] }, p1: { board: [['N05', { atk: 3 }]] } });
  act(s, { type: 'attack', source: unit(s, 0).iid, target: unit(s, 1).iid });
  eq(s.players[0].board.length, 1); eq(s.players[1].board.length, 1); eq(unit(s, 1).hp, 1);
  const m = unit(s, 0);
  act(s, { type: 'attack', source: m.iid, target: 'h1' });
  eq(s.players[1].hero.hp, 28); eq(m.hp, 3);
  eq(apply(s, { type: 'attack', source: m.iid, target: 'h1' }).error, 'attacked');
});

test('summoning sickness, Surge hits minions only on the turn played', () => {
  const s = fixture({ p0: { hand: ['N05', 'N02'] }, p1: { board: ['N05'] } });
  act(s, { type: 'play', card: hand(s, 0, 0) });
  eq(attackInfo(s, unit(s, 0).iid).reason, 'sleeping');
  act(s, { type: 'play', card: hand(s, 0, 0) });
  const finch = unit(s, 0, 1);
  eq(apply(s, { type: 'attack', source: finch.iid, target: 'h1' }).error, 'surgeHero');
  assert.ok(act(s, { type: 'attack', source: finch.iid, target: unit(s, 1).iid }).ok);
  const t = fixture({ p0: { hand: ['N02'] } });
  act(t, { type: 'play', card: hand(t, 0) });
  eq(attackInfo(t, unit(t, 0).iid).reason, 'surgeNoMinion');
  act(t, { type: 'end' }); act(t, { type: 'end' });
  assert.ok(act(t, { type: 'attack', source: unit(t, 0).iid, target: 'h1' }).ok);
});

test('spells and powers ignore Guard; power once per turn, costs 2, refreshes', () => {
  const s = fixture({ mana: 5, p0: { hand: ['K04'] }, p1: { board: ['N01'] } });
  assert.ok(act(s, { type: 'play', card: hand(s, 0), target: 'h1' }).ok);
  eq(s.players[1].hero.hp, 28);
  assert.ok(act(s, { type: 'power', target: 'h1' }).ok);
  eq(s.players[1].hero.hp, 27); eq(s.players[0].mana, 1);
  eq(apply(s, { type: 'power', target: 'h1' }).error, 'powerUsed');
  act(s, { type: 'end' }); act(s, { type: 'end' });
  eq(powerInfo(s, 0).ok, true);
  const t = fixture({ mana: 1 });
  eq(powerInfo(t, 0).reason, 'mana');
});

test('Catch Rain needs a damaged friendly character and healing caps at max', () => {
  const s = fixture({ keepers: ['oru', 'iva'], p0: { board: [['N05', { hp: 2 }]], hand: ['T02', 'T02'] } });
  eq(apply(s, { type: 'power', target: 'h0' }).error, 'badTarget');
  act(s, { type: 'power', target: unit(s, 0).iid });
  eq(unit(s, 0).hp, 3);
  eq(playInfo(s, 0, hand(s, 0)).reason, 'noTarget');
  s.players[0].hero.hp = 29; s.players[0].hero.armor = 0;
  act(s, { type: 'play', card: hand(s, 0), target: 'h0' });
  eq(s.players[0].hero.hp, 30); eq(s.players[0].hero.armor, 0);
});

test('armor absorbs first and persists', () => {
  const s = fixture({ p0: { hand: ['K12'] }, p1: { hero: { armor: 4 } } });
  act(s, { type: 'play', card: hand(s, 0), target: 'h1' });
  eq(s.players[1].hero.armor, 0); eq(s.players[1].hero.hp, 28);
});

test('full board blocks minions and pure summons; summon overflow vanishes', () => {
  const s = fixture({ p0: { board: ['N05', 'N05', 'N05', 'N05', 'N05'], hand: ['N05', 'N03'] } });
  eq(playInfo(s, 0, hand(s, 0, 0)).reason, 'boardFull');
  eq(playInfo(s, 0, hand(s, 0, 1)).reason, 'boardFull');
  const t = fixture({ p0: { board: ['N05', 'N05', 'N05'], hand: ['K05', 'N20'] } });
  act(t, { type: 'play', card: hand(t, 0, 0) });
  eq(t.players[0].board.length, 5);
  const u = fixture({ p0: { board: ['N05', 'N05', 'N05'], hand: ['N20'] } });
  act(u, { type: 'play', card: hand(u, 0), slot: 0 });
  eq(u.players[0].board.length, 5);
  eq(u.players[0].board[0].id, 'N20'); eq(u.players[0].board[4].id, 'WICK');
  eq(u.players[0].board[4].sleeping, true);
});

test('slot insertion and bad slot rejection', () => {
  const s = fixture({ p0: { board: ['N05', 'N10'], hand: ['N01', 'N01'] } });
  eq(apply(s, { type: 'play', card: hand(s, 0), slot: 3 }).error, 'badSlot');
  act(s, { type: 'play', card: hand(s, 0), slot: 1 });
  assert.deepEqual(s.players[0].board.map((m) => m.id), ['N05', 'N01', 'N10']);
});

test('temporary attack expires at end turn; permanent buffs raise max health', () => {
  const s = fixture({ p0: { board: ['N05'], hand: ['K02', 'N04', 'K07'] } });
  const m = unit(s, 0);
  act(s, { type: 'play', card: hand(s, 0), target: m.iid });
  eq(atkOf(m), 5);
  act(s, { type: 'play', card: hand(s, 0), target: m.iid });
  eq(atkOf(m), 6); eq(m.hp, 5); eq(m.maxHp, 5);
  act(s, { type: 'play', card: hand(s, 0) });
  eq(atkOf(m), 7); eq(atkOf(unit(s, 0, 1)), 2, 'Chime Captain excludes itself');
  act(s, { type: 'end' });
  eq(atkOf(m), 3); eq(m.hp, 5);
});

test('targeted Arrival: cannot target itself, optional when board empty, required otherwise', () => {
  const s = fixture({ p0: { hand: ['N14', 'N14'] } });
  assert.ok(act(s, { type: 'play', card: hand(s, 0) }).ok);
  const first = unit(s, 0);
  eq(apply(s, { type: 'play', card: hand(s, 0) }).error, 'badTarget');
  eq(apply(s, { type: 'play', card: hand(s, 0), target: hand(s, 0) }).error, 'badTarget');
  act(s, { type: 'play', card: hand(s, 0), target: first.iid });
  eq(atkOf(first), 4);
});

test('area damage: simultaneous deaths, Last Light order active side first then FIFO', () => {
  // Active seat 0 casts Kiln Spill. Own Drake (LL summon 2) and Kit (LL 1 to enemy hero), enemy Gull (LL draw).
  const s = fixture({
    p0: { hand: ['K08'], board: [['N16', { hp: 2 }], 'K01', 'N15'] },
    p1: { board: ['N09', ['T10', { hp: 2 }]], deck: ['N05', 'N05'] },
  });
  const r = act(s, { type: 'play', card: hand(s, 0) });
  const order = r.events.filter((e) => e.t === 'trigger').map((e) => e.card);
  assert.deepEqual(order, ['N16', 'K01', 'N09', 'T10']);
  eq(r.events.filter((e) => e.t === 'deaths').length, 1, 'all removed together');
  assert.deepEqual(s.players[0].board.map((m) => m.id), ['N15', 'WICK', 'WICK']);
  eq(unit(s, 0, 1).hp, 1, 'new Wicklings miss the original batch');
  eq(s.players[1].hero.hp, 30, 'Kit hit for 1, then Ray healed back, capped at max');
  eq(s.players[1].hand.length, 1);
});

test('chained deaths join the same queue', () => {
  // Barge dies in combat -> 2 to all enemy minions -> kills enemy Gull -> draw.
  const s = fixture({
    p0: { board: [['K11', { hp: 1 }]] },
    p1: { board: [['N05', { guard: true }], 'N09'], deck: ['N05'] },
  });
  const r = act(s, { type: 'attack', source: unit(s, 0).iid, target: unit(s, 1).iid });
  assert.deepEqual(r.events.filter((e) => e.t === 'trigger').map((e) => e.card), ['K11', 'N09']);
  eq(s.players[1].board.length, 0); eq(s.players[1].hand.length, 1);
});

test('terminal: lethal freezes play, Last Light cannot reverse it, concede is a loss', () => {
  const s = fixture({ p0: { hand: ['K12'], board: ['N05'] }, p1: { hero: { hp: 6 } } });
  act(s, { type: 'play', card: hand(s, 0), target: 'h1' });
  eq(s.phase, 'over'); eq(s.winner, 0);
  eq(legalActions(s).length, 0);
  eq(apply(s, { type: 'attack', source: unit(s, 0).iid, target: 'h1' }).error, 'gameOver');
  // Kit's Last Light kills the enemy hero before Ray's heal could matter.
  const t = fixture({ p0: { hand: ['K08'], board: ['K01'] }, p1: { hero: { hp: 1 }, board: [['T10', { hp: 2 }]] } });
  act(t, { type: 'play', card: hand(t, 0) });
  eq(t.winner, 0); eq(t.players[1].hero.hp, 0);
  const c = fixture();
  act(c, { type: 'concede', player: 0 });
  eq(c.winner, 1); eq(c.reason, 'concede');
});

test('unaffordable and off-turn plays rejected without mutation', () => {
  const s = fixture({ mana: 2, p0: { hand: ['N24'] }, p1: { hand: ['N05'] } });
  const before = JSON.stringify(s);
  eq(apply(s, { type: 'play', card: hand(s, 0) }).error, 'mana');
  eq(apply(s, { type: 'play', card: hand(s, 1) }).error, 'notInHand');
  eq(apply(s, { type: 'bogus' }).error, 'badAction');
  eq(JSON.stringify(s), before);
});

test('every card resolves from a generic position without throwing', () => {
  for (const id of [...COLLECTIBLE, 'BELL']) {
    const def = CARDS[id];
    const keepers = def.crew === 'tide' ? ['oru', 'iva'] : ['iva', 'oru'];
    const s = fixture({ keepers, p0: { hand: [id], board: [['N05', { hp: 1 }], 'N10'], hero: { hp: 20 } }, p1: { board: ['N05', 'N15'] } });
    const acts = legalActions(s).filter((a) => a.type === 'play');
    assert.ok(acts.length > 0, id + ' playable');
    for (const a of acts) {
      const c = clone(s);
      const r = apply(c, a, { record: true });
      assert.ok(r.ok, id);
      eq(c.players[0].mana, 10 - def.cost, id + ' cost');
      eq(c.players[0].hand.some((x) => x.id === id), false);
    }
  }
});

test('AI view hides the opposing hand and deck order', () => {
  const s = fixture({ p0: { hand: ['N05'] }, p1: { hand: ['K12', 'N24'] } });
  const v = viewFor(s, 0);
  assert.ok(v.players[1].hand.every((c) => c.id === 'N05'));
  assert.ok(v.players[1].deck.every((c) => c.id === 'N05'));
  eq(s.players[1].hand[0].id, 'K12', 'real state untouched');
});

test('AI: takes lethal with power alone, respects Guard, passes with no moves', () => {
  const s = fixture({ mana: 2, p1: { hero: { hp: 1 }, board: ['N15'] } });
  assert.deepEqual(chooseAction(s), { type: 'power', target: 'h1' });
  const g = fixture({ mana: 0, p0: { board: ['N05'] }, p1: { hero: { hp: 1 }, board: ['N21'] } });
  const a = chooseAction(g);
  assert.ok(a.type === 'end' || a.target !== 'h1');
  assert.ok(apply(g, a).ok);
  const n = fixture({ mana: 0 });
  assert.deepEqual(chooseAction(n), { type: 'end' });
});

test('complete seeded bot duels from each seat finish legally and reproducibly', () => {
  for (const first of [0, 1]) {
    for (const keepers of [['iva', 'oru'], ['oru', 'iva']]) {
      const a = duel(11 + first, keepers, first), b = duel(11 + first, keepers, first);
      assert.deepEqual(a, b);
      assert.ok(a.winner === 0 || a.winner === 1 || a.winner === 'draw');
      assert.ok(a.turns >= 6 && a.turns < 120, 'turns ' + a.turns);
    }
  }
});
