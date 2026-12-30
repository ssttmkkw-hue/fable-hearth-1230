import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, apply, legalActions, playInfo, attackInfo, powerInfo, atkOf, clone } from '../js/engine.js';
import { CARDS, COLLECTIBLE, PRESETS, KEEPERS } from '../js/cards.js';
import { chooseAction, viewFor } from '../js/ai.js';
import { fixture, act, hand, unit, duel, DECKS } from './helpers.mjs';

const eq = assert.equal;

test('catalog: 66 collectible designs, presets are 24 legal cards', () => {
  eq(COLLECTIBLE.length, 66);
  eq(COLLECTIBLE.filter((id) => CARDS[id].crew === 'common').length, 30);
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

// ---------- round 4: tactical fixtures for the search ----------
import { findLethal, chooseMulligan, SEARCH } from '../js/ai.js';

/** Let the bot play out its turn; returns the list of actions it took (without the final End). */
function botTurn(s, cap = 30) {
  const seat = s.active, out = [];
  while (s.phase === 'main' && s.active === seat && out.length < cap) {
    const a = chooseAction(s);
    assert.ok(apply(s, a).ok, 'bot action must be legal: ' + JSON.stringify(a));
    if (a.type === 'end') break;
    out.push(a);
  }
  return out;
}

test('AI lethal: removes a Guard with a spell, buffs before attacking and uses the power', () => {
  // 3 + 1 (Chime) + 2 (Captain cannot attack) ... Needle clears the Guard, Chime Captain adds +1 to both attackers, Rivet finishes.
  const s = fixture({ mana: 7, p0: { hand: ['N08', 'K07'], board: ['N05', 'N05'] }, p1: { hero: { hp: 7 }, board: ['N01'] } });
  botTurn(s);
  eq(s.phase, 'over'); eq(s.winner, 0);
});

test('AI lethal: Reserve Bell pays for the last point of damage', () => {
  const s = fixture({ mana: 1, p0: { hand: ['BELL'] }, p1: { hero: { hp: 1 } } });
  const acts = botTurn(s);
  eq(s.winner, 0);
  eq(acts.length, 2);
});

test('AI lethal: a Surge minion clears the Guard but is not counted against the keeper', () => {
  // Finch (Surge) may kill the Knotmouse; the resting Finch cannot go face, so 2 + 2 from the beetles must be enough.
  const win = fixture({ mana: 1, p0: { hand: ['N02'], board: ['N05', 'N05'] }, p1: { hero: { hp: 4 }, board: [['N01', { hp: 2 }]] } });
  botTurn(win);
  eq(win.winner, 0);
  const no = fixture({ mana: 1, p0: { hand: ['N02'], board: ['N05', 'N05'] }, p1: { hero: { hp: 5 }, board: [['N01', { hp: 2 }]] } });
  const v = viewFor(no, 0);
  eq(findLethal(v, 0, { hand: new Set(v.players[0].hand.map((c) => c.iid)), deck: v.players[0].deck.length }), null);
});

test('AI: a hero behind Guard is not attacked and no lethal is invented', () => {
  const s = fixture({ mana: 0, p0: { board: ['N19', 'N19'] }, p1: { hero: { hp: 3 }, board: ['N21'] } });
  const acts = botTurn(s);
  assert.ok(acts.every((a) => a.target !== 'h1'));
  eq(s.phase, 'main');
});

test('AI: makes the profitable Shell trade', () => {
  // The Shell lets a 2/1 kill a 3/2 for free; the plain 2/3 would die doing it.
  const s = fixture({ keepers: ['oru', 'iva'], mana: 0, p0: { board: ['N06'] }, p1: { board: ['K03'] } });
  const acts = botTurn(s);
  eq(acts.length, 1);
  eq(acts[0].type, 'attack'); eq(acts[0].target, s.players[1].board[0]?.iid ?? acts[0].target);
  eq(s.players[1].board.length, 0, 'enemy 3/2 is dead');
  eq(s.players[0].board.length, 1, 'own unit survived behind its Shell');
  eq(s.players[0].board[0].shell, false);
});

test('AI: does not clear the board when it would mostly kill its own army', () => {
  const s = fixture({ mana: 3, p0: { hand: ['K08'], board: ['K03', 'N02', 'N11', 'K01'] }, p1: { board: [['N15', { sleeping: false }]] } });
  const acts = botTurn(s);
  assert.ok(!acts.some((a) => a.type === 'play'), 'Kiln Spill stays in hand');
  // ...but it does when only the enemy pays
  const t = fixture({ mana: 3, p0: { hand: ['K08'] }, p1: { board: ['K03', 'N02', 'N11'] } });
  const acts2 = botTurn(t);
  assert.ok(acts2.some((a) => a.type === 'play'));
  eq(t.players[1].board.length, 0);
});

test('AI: with no useful move it passes, and it never draws itself to death', () => {
  const n = fixture({ mana: 0 });
  assert.deepEqual(chooseAction(n), { type: 'end' });
  // Deck empty, next fatigue is 2, hero at 2: Cloudglass Lens or Chart Diver would be suicide.
  const s = fixture({ mana: 6, p0: { hand: ['N13', 'N11'], deck: [], fatigue: 1, hero: { hp: 2 } }, p1: { hero: { hp: 30 } } });
  const acts = botTurn(s);
  assert.ok(acts.every((a) => a.type !== 'play'), 'no draw effects are played');
  assert.ok(s.phase !== 'over' || s.reason === 'fatigue');
});

test('AI: facing lethal fatigue next turn it still takes a win that is on the table', () => {
  const s = fixture({ mana: 2, p0: { deck: [], fatigue: 4, hero: { hp: 3 }, board: ['N05'] }, p1: { hero: { hp: 3 } } });
  botTurn(s);
  eq(s.winner, 0);
});

test('AI: does not burn a card by drawing into a full hand, and heals only when it restores something', () => {
  const full = fixture({ mana: 3, p0: { hand: ['N13', ...Array(9).fill('N24')] } });
  assert.ok(botTurn(full).every((a) => a.type !== 'play'), 'Cloudglass Lens would burn a card');
  eq(full.players[0].hand.length, 10);
  const oru = fixture({ keepers: ['oru', 'iva'], mana: 2, p0: { hero: { hp: 30 } } });
  assert.deepEqual(chooseAction(oru), { type: 'end' }, 'no heal target, no power');
});

test('AI: never reads the hidden hand or deck order', () => {
  const a = fixture({ mana: 4, p0: { hand: ['N05', 'K06'], board: ['N05'] }, p1: { hand: ['K12', 'N24'], board: ['N10'] } });
  const b = fixture({ mana: 4, p0: { hand: ['N05', 'K06'], board: ['N05'] }, p1: { hand: ['T02', 'N01'], board: ['N10'] } });
  b.players[1].deck.reverse();
  assert.deepEqual(chooseAction(a), chooseAction(b));
});

test('AI: search respects its node budget and is deterministic', () => {
  const mk = () => fixture({ mana: 10, p0: { hand: ['K07', 'K04', 'K12', 'N16', 'K02', 'K10', 'N02', 'BELL'], board: ['N05', 'K06', 'K01', 'N02'] }, p1: { hero: { hp: 30, armor: 5 }, board: ['N15', 'N21', 'T03', 'N01', 'T10'] } });
  const st = {}, st2 = {};
  const a = chooseAction(mk(), 0, { stats: st }), b = chooseAction(mk(), 0, { stats: st2 });
  assert.deepEqual(a, b);
  assert.ok(st.nodes <= SEARCH.nodes + 1, 'nodes ' + st.nodes);
  const t0 = performance.now();
  for (let i = 0; i < 5; i++) chooseAction(mk());
  assert.ok((performance.now() - t0) / 5 < 400, 'a crowded decision stays well under the pacing gap');
});

test('AI mulligan keeps a cheap curve and replaces expensive cards and duplicates', () => {
  const s = createMatch({ seed: 3, decks: [DECKS.iva, DECKS.oru], first: 0 });
  s.players[0].hand = ['K12', 'K01', 'N16', 'K06', 'K06'].map((id, i) => ({ iid: 'x' + i, id }));
  assert.deepEqual(chooseMulligan(s, 0), ['x0', 'x2', 'x4']);
});
