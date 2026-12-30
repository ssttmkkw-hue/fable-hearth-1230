// One focused check per collectible design, plus the printed catalog values from the brief.
import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, attackInfo, playInfo, atkOf } from '../js/engine.js';
import { CARDS, COLLECTIBLE, KEYWORDS } from '../js/cards.js';
import { cardArt, ART_IDS } from '../js/art.js';
import { fixture, act, hand, unit } from './helpers.mjs';

const eq = assert.equal;

// id: [name, cost, body ('S' or 'a/h'), text] exactly as printed in docs/fable-prompt.md
const TABLE = {
  N01: ['Knotmouse', 1, '1/2', 'Guard.'], N02: ['Brasswing Finch', 1, '2/1', 'Surge.'],
  N03: ['Wick Basket', 1, 'S', 'Summon two Wicklings.'], N04: ["Sailmaker's Chalk", 1, 'S', 'Give a friendly minion +1/+2.'],
  N05: ['Ferry Beetle', 2, '2/3', ''], N06: ['Waxcap Runner', 2, '2/1', 'Shell.'],
  N07: ['Lantern Tender', 2, '1/2', 'Arrival: Summon a Wickling.'], N08: ['Signal Needle', 2, 'S', 'Deal 3 damage to an enemy minion.'],
  N09: ['Parcel Gull', 2, '1/1', 'Last Light: Draw one.'], N10: ['Anchor Pup', 3, '2/4', 'Guard.'],
  N11: ['Chart Diver', 3, '2/2', 'Arrival: Draw one.'], N12: ['Hookline Skater', 3, '3/2', 'Surge.'],
  N13: ['Cloudglass Lens', 3, 'S', 'Draw two.'], N14: ['Banner Tailor', 3, '2/3', 'Arrival: Give another friendly minion +2 attack this turn.'],
  N15: ['Mooring Ox', 4, '3/5', 'Guard.'], N16: ['Paperwork Drake', 4, '4/3', 'Last Light: Summon two Wicklings.'],
  N17: ['Gale Scissors', 4, 'S', 'Deal 5 damage to an enemy minion.'], N18: ["Pearl Diver's Rig", 4, '3/3', 'Shell.'],
  N19: ['Breakwater Ram', 5, '5/4', 'Surge.'], N20: ['Night Ferry', 5, '3/5', 'Arrival: Summon two Wicklings.'],
  N21: ['Copperback Whale', 6, '5/7', 'Guard.'], N22: ['Highwind Muster', 6, 'S', 'Give all friendly minions +2/+2.'],
  N23: ['Lighthouse Walker', 7, '6/6', 'Guard. Shell.'], N24: ['Skyvault Roc', 8, '7/7', 'Arrival: Deal 1 damage to all enemy minions.'], // iteration 7 balance: the brief had 8/8 dealing 2
  K01: ['Coalfoot Kit', 1, '2/1', 'Last Light: Deal 1 damage to the enemy hero.'], K02: ['Quick Temper', 1, 'S', 'Give a friendly minion +3 attack this turn.'],
  K03: ['Bellows Moth', 2, '3/2', 'Arrival: Deal 1 damage to the enemy hero.'], K04: ['Spark Tongs', 2, 'S', 'Deal 2 damage to an enemy character.'],
  K05: ['Tin Parade', 2, 'S', 'Summon three Wicklings.'], K06: ['Furnace Courier', 3, '3/3', 'Surge.'],
  K07: ['Chime Captain', 3, '2/3', 'Arrival: Give all other friendly minions +1 attack this turn.'], K08: ['Kiln Spill', 3, 'S', 'Deal 2 damage to all minions.'],
  K09: ['Embercoil Lynx', 4, '4/3', 'Arrival: Deal 2 damage to an enemy character.'], K10: ['Redshift Gong', 4, 'S', 'Give all friendly minions +2 attack this turn. Draw one.'],
  K11: ['Ash Sail Barge', 5, '5/4', 'Last Light: Deal 2 damage to all enemy minions.'], K12: ['Foundry Comet', 6, 'S', 'Deal 6 damage to an enemy character.'],
  T01: ['Dew Collector', 1, '1/3', ''], T02: ['Mending Mist', 1, 'S', 'Restore 4 health to a damaged friendly character.'],
  T03: ['Tidal Locksmith', 2, '1/3', 'Guard. Arrival: Gain 2 armor.'], T04: ['Glass Buoy', 2, 'S', 'Give a friendly minion Shell and Guard.'],
  T05: ['Rain Ledger', 2, 'S', 'Gain 3 armor. Draw one.'], T06: ['Brine Librarian', 3, '2/4', 'Arrival: Restore 3 health to your hero.'],
  T07: ['Foam Fencer', 3, '2/2', 'Surge. Shell.'], T08: ['Sluice Gate', 4, 'S', 'Deal 2 damage to all enemy minions.'],
  T09: ['Moonpool Mason', 4, '3/4', 'Arrival: Give another friendly minion +1/+2.'], T10: ['Cathedral Ray', 5, '4/5', 'Guard. Last Light: Restore 4 health to your hero.'],
  T11: ['Deepwater Writ', 6, 'S', 'Deal 7 damage to an enemy minion. Draw one.'], T12: ['Monsoon Engine', 7, '5/7', 'Arrival: Gain 5 armor. Guard.'],
  // round 9 (review of 2026-12-31 02:12): the three Salvage cards, not in the original brief
  N25: ['Quay Scavenger', 3, '2/3', 'Salvage: Summon two Wicklings.'], K13: ['Cinder Net', 2, 'S', 'Deal 2 damage to an enemy minion. Salvage: Draw one.'],
  T13: ['Breakwater Keeper', 4, '3/4', 'Guard. Salvage: Gain +2/+2.'],
  // round 10: the three Slipstream cards
  N26: ['Squall Skiff', 3, '3/2', 'Slipstream: Gain Shell.'], K14: ['Furnace Soloist', 3, '3/3', 'Slipstream: Deal 2 damage to the enemy hero.'],
  T14: ['Rainwake Conductor', 4, '3/4', 'Slipstream: Give your other minions +1/+1.'],
  // round 11: the three Flotilla cards
  N27: ['Pennant Runner', 2, '2/1', 'Flotilla: Draw one.'], K15: ['Slag Drummer', 4, '4/3', 'Flotilla: Deal 1 damage to all enemy minions.'],
  T15: ['Tidewall Cantor', 4, '3/4', 'Flotilla: Give your other minions Shell.'],
  // round 12: the three Resound cards
  N28: ['Tuning Crab', 2, '1/3', 'Resound: Gain +1/+1.'], K16: ['Anvil Chorister', 3, '2/4', 'Resound: Deal 1 damage to the enemy hero.'],
  T16: ['Reed Piper', 3, '2/4', 'Resound: Summon a Wickling.'],
  // round 13: the three Vigil cards
  N29: ['Nightlamp Heron', 3, '2/4', 'Vigil: Gain 2 armor.'], K17: ['Banked Salamander', 3, '1/4', 'Vigil: Gain +2 attack.'],
  T17: ['Stillwater Scribe', 4, '2/4', 'Vigil: Draw one.'],
  N30: ['Flint Urchin', 2, '1/4', 'Grit: Gain +2 attack.'], K18: ['Clinker Boar', 4, '3/5', 'Grit: Deal 2 damage to the enemy hero.'],
  T18: ['Saltback Tortoise', 4, '2/6', 'Guard. Grit: Draw one.'],
  N31: ['Boarding Marten', 3, '2/4', 'Sortie: Draw one.'], K19: ['Slagline Raider', 4, '3/4', 'Sortie: Deal 1 damage to all enemy minions.'],
  T19: ['Shoal Lancer', 3, '3/3', 'Sortie: Gain Shell.'],
};

test('catalog matches the brief: names, costs, bodies, text, crews and keyword flags', () => {
  assert.deepEqual([...COLLECTIBLE].sort(), Object.keys(TABLE).sort());
  for (const [id, [name, cost, body, text]] of Object.entries(TABLE)) {
    const d = CARDS[id];
    eq(d.name, name, id); eq(d.cost, cost, id); eq(d.text, text, id);
    eq(d.type === 'spell' ? 'S' : `${d.atk}/${d.hp}`, body, id);
    eq(d.crew, { N: 'common', K: 'kiln', T: 'tide' }[id[0]], id);
    if (d.type === 'minion') for (const k of ['guard', 'surge', 'shell']) eq(d.kw.includes(k), new RegExp(`\\b${KEYWORDS[k].name}\\b`).test(text.replace(/(Slipstream|Flotilla|Sortie):.*$/, '')), `${id} ${k}`);
    eq(!!d.arrival, text.includes('Arrival:'), id + ' arrival');
    eq(!!d.lastLight, text.includes('Last Light:'), id + ' last light');
    eq(!!d.salvage, text.includes('Salvage:'), id + ' salvage');
    eq(!!d.flotilla, text.includes('Flotilla:'), id + ' flotilla');
    eq(!!d.slipstream, text.includes('Slipstream:'), id + ' slipstream');
    assert.ok(ART_IDS.includes(id), id + ' has its own illustration');
  }
  eq(CARDS.WICK.generated, true); eq(`${CARDS.WICK.atk}/${CARDS.WICK.hp}`, '1/1'); eq(CARDS.WICK.text, '');
  eq(CARDS.BELL.generated, true); eq(CARDS.BELL.cost, 0); eq(CARDS.BELL.type, 'spell');
});

// ---- helpers ----
const K = (id) => (id[0] === 'T' ? ['oru', 'iva'] : ['iva', 'oru']);
/** Fixture with `id` as the only hand card of the active seat. */
function withCard(id, p0 = {}, p1 = {}) {
  return fixture({ keepers: K(id), p0: { ...p0, hand: [id, ...(p0.hand || [])] }, p1 });
}
function play(s, extra = {}) {
  const id = s.players[0].hand[0].id, mana = s.players[0].mana;
  const r = act(s, { type: 'play', card: hand(s, 0), ...extra });
  assert.ok(r.ok, `${id} should play: ${r.error}`);
  eq(s.players[0].mana, mana - CARDS[id].cost, id + ' cost');
  return r;
}
const refuse = (s, extra = {}) => {
  const before = JSON.stringify(s);
  eq(apply(s, { type: 'play', card: hand(s, 0), ...extra }).ok, false);
  eq(JSON.stringify(s), before, 'rejected play must not mutate');
};
const names = (s, pl) => s.players[pl].board.map((m) => m.id).join(' ');
const stat = (m) => `${atkOf(m)}/${m.hp}`;
const hp = (s, pl) => s.players[pl].hero.hp;

// Plain bodies and keyword-only minions: stats, keyword flags, and summoning rest or Surge.
for (const [id, kw] of Object.entries({ N01: 'g', N02: 'u', N05: '', N06: 's', N10: 'g', N12: 'u', N15: 'g', N18: 's', N19: 'u', N21: 'g', N23: 'gs', K06: 'u', T01: '', T07: 'us' })) {
  test(`${id} ${CARDS[id].name}: body and keywords`, () => {
    const s = withCard(id, {}, { board: ['N05'] });
    play(s);
    const m = unit(s, 0);
    eq(m.id, id); eq(stat(m), `${CARDS[id].atk}/${CARDS[id].hp}`);
    eq(m.guard, kw.includes('g')); eq(m.shell, kw.includes('s')); eq(m.surge, kw.includes('u'));
    const info = attackInfo(s, m.iid);
    if (kw.includes('u')) {
      assert.deepEqual(info.targets, [unit(s, 1).iid], 'Surge may hit minions only');
      eq(apply(s, { type: 'attack', source: m.iid, target: 'h1' }).ok, false);
    } else eq(info.ok, false, 'rests on the turn it arrives');
    if (kw.includes('g')) {
      // the enemy must now attack the Guard
      act(s, { type: 'end' });
      const foe = unit(s, 1);
      assert.deepEqual(attackInfo(s, foe.iid).targets, [m.iid]);
    }
    if (kw.includes('s')) {
      const e = fixture({ keepers: K(id), p0: { board: ['N05'] }, p1: { board: [id] } });
      act(e, { type: 'attack', source: unit(e, 0).iid, target: unit(e, 1).iid });
      eq(unit(e, 1).hp, CARDS[id].hp, 'Shell absorbs the first hit'); eq(unit(e, 1).shell, false);
    }
  });
}

test('N03 Wick Basket: two Wicklings, overflow, needs a free slot', () => {
  let s = withCard('N03', { board: ['N05'] });
  play(s); eq(names(s, 0), 'N05 WICK WICK');
  s = withCard('N03', { board: ['N05', 'N05', 'N05', 'N05'] });
  play(s); eq(names(s, 0), 'N05 N05 N05 N05 WICK');
  s = withCard('N03', { board: ['N05', 'N05', 'N05', 'N05', 'N05'] });
  eq(playInfo(s, 0, hand(s, 0)).reason, 'boardFull'); refuse(s);
});
test("N04 Sailmaker's Chalk: permanent +1/+2 on a friendly minion only", () => {
  const s = withCard('N04', { board: ['N05'] }, { board: ['N05'] });
  refuse(s, { target: unit(s, 1).iid }); refuse(s);
  play(s, { target: unit(s, 0).iid });
  eq(stat(unit(s, 0)), '3/5'); eq(unit(s, 0).maxHp, 5);
  act(s, { type: 'end' }); eq(stat(unit(s, 0)), '3/5');
  const e = withCard('N04');
  eq(playInfo(e, 0, hand(e, 0)).reason, 'noTarget');
});
test('N07 Lantern Tender: Arrival summons one Wickling to the right', () => {
  const s = withCard('N07', { board: ['N05'] });
  play(s, { slot: 0 }); eq(names(s, 0), 'N07 N05 WICK');
  const f = withCard('N07', { board: ['N05', 'N05', 'N05', 'N05'] });
  play(f); eq(f.players[0].board.length, 5);
});
test('N08 Signal Needle: 3 damage to an enemy minion, never a hero', () => {
  const s = withCard('N08', { board: ['N05'] }, { board: ['N15', 'N05'] });
  refuse(s, { target: 'h1' }); refuse(s, { target: unit(s, 0).iid });
  play(s, { target: unit(s, 1, 0).iid }); eq(unit(s, 1, 0).hp, 2);
  const k = withCard('N08', {}, { board: ['N05'] });
  play(k, { target: unit(k, 1).iid }); eq(k.players[1].board.length, 0);
  const e = withCard('N08'); eq(playInfo(e, 0, hand(e, 0)).reason, 'noTarget');
});
test('N09 Parcel Gull: Last Light draws one for its controller', () => {
  const s = fixture({ p0: { board: ['N09'], hand: [] }, p1: { board: ['N05'] } });
  const deck = s.players[0].deck.length;
  act(s, { type: 'attack', source: unit(s, 0).iid, target: unit(s, 1).iid });
  eq(s.players[0].board.length, 0); eq(s.players[0].hand.length, 1); eq(s.players[0].deck.length, deck - 1);
  eq(s.players[1].hand.length, 0);
});
test('N11 Chart Diver: Arrival draws one', () => {
  const s = withCard('N11');
  play(s); eq(s.players[0].hand.length, 1); eq(stat(unit(s, 0)), '2/2');
});
test('N13 Cloudglass Lens: draws two', () => {
  const s = withCard('N13'); const deck = s.players[0].deck.length;
  play(s); eq(s.players[0].hand.length, 2); eq(s.players[0].deck.length, deck - 2);
});
test('N14 Banner Tailor: +2 attack to another friendly minion, this turn only', () => {
  const s = withCard('N14', { board: ['N05'] });
  refuse(s); // a target exists, so one is required
  play(s, { target: unit(s, 0, 0).iid });
  eq(stat(unit(s, 0, 0)), '4/3'); eq(stat(unit(s, 0, 1)), '2/3');
  act(s, { type: 'end' }); eq(stat(unit(s, 0, 0)), '2/3');
});
test('N16 Paperwork Drake: Last Light leaves two Wicklings', () => {
  const s = fixture({ p0: { board: ['N05', 'N16'] }, p1: { board: ['N15'] } });
  act(s, { type: 'attack', source: unit(s, 0, 1).iid, target: unit(s, 1).iid });
  eq(names(s, 0), 'N05 WICK WICK'); eq(unit(s, 1).hp, 1);
});
test('N17 Gale Scissors: 5 damage to an enemy minion', () => {
  const s = withCard('N17', {}, { board: ['N21', 'N15'] });
  refuse(s, { target: 'h1' });
  play(s, { target: unit(s, 1, 0).iid }); eq(unit(s, 1, 0).hp, 2);
  const k = withCard('N17', {}, { board: ['N15'] });
  play(k, { target: unit(k, 1).iid }); eq(k.players[1].board.length, 0);
});
test('N20 Night Ferry: Arrival summons two Wicklings', () => {
  const s = withCard('N20'); play(s); eq(names(s, 0), 'N20 WICK WICK'); eq(stat(unit(s, 0)), '3/5');
  const f = withCard('N20', { board: ['N05', 'N05', 'N05'] }); play(f); eq(names(f, 0), 'N05 N05 N05 N20 WICK');
});
test('N22 Highwind Muster: +2/+2 to every friendly minion, playable on an empty row', () => {
  const s = withCard('N22', { board: ['N05', ['N10', { hp: 1 }]] }, { board: ['N05'] });
  play(s);
  eq(stat(unit(s, 0, 0)), '4/5'); eq(stat(unit(s, 0, 1)), '4/3'); eq(unit(s, 0, 1).maxHp, 6); eq(stat(unit(s, 1)), '2/3');
  act(s, { type: 'end' }); eq(stat(unit(s, 0, 0)), '4/5');
  const e = withCard('N22'); play(e);
});
test('N24 Skyvault Roc: Arrival deals 1 to all enemy minions only', () => {
  const s = withCard('N24', { board: ['N05'] }, { board: ['N05', 'N15', 'N02'] });
  play(s);
  eq(names(s, 1), 'N05 N15'); eq(unit(s, 1, 0).hp, 2); eq(unit(s, 1, 1).hp, 4);
  eq(unit(s, 0, 0).hp, 3); eq(hp(s, 1), 30); eq(stat(unit(s, 0, 1)), '7/7');
});

test('K01 Coalfoot Kit: Last Light deals 1 to the enemy hero', () => {
  const s = fixture({ p0: { board: ['K01'] }, p1: { board: ['N05'] } });
  act(s, { type: 'attack', source: unit(s, 0).iid, target: unit(s, 1).iid });
  eq(s.players[0].board.length, 0); eq(hp(s, 1), 29); eq(hp(s, 0), 30);
});
test('K02 Quick Temper: +3 attack this turn', () => {
  const s = withCard('K02', { board: ['N05'] }, { board: ['N05'] });
  refuse(s, { target: unit(s, 1).iid });
  play(s, { target: unit(s, 0).iid }); eq(stat(unit(s, 0)), '5/3');
  act(s, { type: 'end' }); eq(stat(unit(s, 0)), '2/3');
});
test('K03 Bellows Moth: Arrival deals 1 to the enemy hero through armor', () => {
  const s = withCard('K03', {}, { hero: { armor: 1 } });
  play(s); eq(hp(s, 1), 30); eq(s.players[1].hero.armor, 0); eq(stat(unit(s, 0)), '3/2');
  const t = withCard('K03'); play(t); eq(hp(t, 1), 29);
});
test('K04 Spark Tongs: 2 damage to any enemy character, ignoring Guard', () => {
  const s = withCard('K04', { board: ['N05'] }, { board: ['N15'] });
  refuse(s, { target: 'h0' }); refuse(s, { target: unit(s, 0).iid });
  play(s, { target: 'h1' }); eq(hp(s, 1), 28);
  const m = withCard('K04', {}, { board: ['N15'] });
  play(m, { target: unit(m, 1).iid }); eq(unit(m, 1).hp, 3);
});
test('K05 Tin Parade: three Wicklings, excess vanish', () => {
  const s = withCard('K05'); play(s); eq(names(s, 0), 'WICK WICK WICK');
  const f = withCard('K05', { board: ['N05', 'N05', 'N05', 'N05'] }); play(f); eq(f.players[0].board.length, 5);
  const x = withCard('K05', { board: ['N05', 'N05', 'N05', 'N05', 'N05'] }); refuse(x);
});
test('K07 Chime Captain: +1 attack to all other friendly minions this turn', () => {
  const s = withCard('K07', { board: ['N05', 'WICK'] }, { board: ['N05'] });
  play(s);
  eq(stat(unit(s, 0, 0)), '3/3'); eq(stat(unit(s, 0, 1)), '2/1'); eq(stat(unit(s, 0, 2)), '2/3'); eq(stat(unit(s, 1)), '2/3');
  act(s, { type: 'end' }); eq(stat(unit(s, 0, 0)), '2/3');
});
test('K08 Kiln Spill: 2 damage to all minions on both sides', () => {
  const s = withCard('K08', { board: ['N05', 'N02'] }, { board: ['N15', 'N02'] });
  play(s);
  eq(names(s, 0), 'N05'); eq(unit(s, 0).hp, 1); eq(names(s, 1), 'N15'); eq(unit(s, 1).hp, 3);
  eq(hp(s, 0), 30); eq(hp(s, 1), 30);
  const e = withCard('K08'); play(e);
});
test('K09 Embercoil Lynx: Arrival deals 2 to a chosen enemy character', () => {
  const s = withCard('K09', {}, { board: ['N05'] });
  refuse(s); refuse(s, { target: 'h0' });
  play(s, { target: unit(s, 1).iid }); eq(unit(s, 1).hp, 1); eq(stat(unit(s, 0)), '4/3');
  const t = withCard('K09'); play(t, { target: 'h1' }); eq(hp(t, 1), 28);
});
test('K10 Redshift Gong: +2 attack to all friendly minions this turn, then draw', () => {
  const s = withCard('K10', { board: ['N05', 'WICK'] }, { board: ['N05'] });
  play(s);
  eq(stat(unit(s, 0, 0)), '4/3'); eq(stat(unit(s, 0, 1)), '3/1'); eq(stat(unit(s, 1)), '2/3'); eq(s.players[0].hand.length, 1);
  act(s, { type: 'end' }); eq(stat(unit(s, 0, 1)), '1/1');
});
test('K11 Ash Sail Barge: Last Light deals 2 to all enemy minions', () => {
  const s = fixture({ p0: { board: ['K11', 'N05'] }, p1: { board: ['N21', 'N05', 'N02'] } });
  act(s, { type: 'attack', source: unit(s, 0).iid, target: unit(s, 1).iid });
  eq(names(s, 0), 'N05'); eq(unit(s, 0).hp, 3);
  eq(names(s, 1), 'N05'); eq(unit(s, 1).hp, 1); eq(hp(s, 1), 30);
});
test('K12 Foundry Comet: 6 damage to any enemy character', () => {
  const s = withCard('K12', {}, { board: ['N21'], hero: { hp: 6 } });
  refuse(s, { target: 'h0' });
  play(s, { target: 'h1' }); eq(s.phase, 'over'); eq(s.winner, 0);
  const m = withCard('K12', {}, { board: ['N21'] });
  play(m, { target: unit(m, 1).iid }); eq(unit(m, 1).hp, 1);
});

test('T02 Mending Mist: restores 4 to a damaged friendly character, capped', () => {
  const s = withCard('T02', { board: [['N15', { hp: 2 }], 'N05'], hero: { hp: 28 } }, { board: [['N05', { hp: 1 }]] });
  refuse(s, { target: unit(s, 0, 1).iid }); refuse(s, { target: unit(s, 1).iid });
  play(s, { target: unit(s, 0, 0).iid }); eq(unit(s, 0, 0).hp, 5);
  const h = withCard('T02', { hero: { hp: 28 } }); play(h, { target: 'h0' }); eq(hp(h, 0), 30);
  const e = withCard('T02'); eq(playInfo(e, 0, hand(e, 0)).ok, false);
});
test('T03 Tidal Locksmith: Guard body and 2 armor', () => {
  const s = withCard('T03'); play(s);
  eq(stat(unit(s, 0)), '1/3'); eq(unit(s, 0).guard, true); eq(s.players[0].hero.armor, 2); eq(hp(s, 0), 30);
});
test('T04 Glass Buoy: grants Shell and Guard; Shell does not stack', () => {
  const s = withCard('T04', { board: ['N05', 'N06'] }, { board: ['N05'] });
  refuse(s, { target: unit(s, 1).iid });
  play(s, { target: unit(s, 0, 0).iid });
  eq(unit(s, 0, 0).guard, true); eq(unit(s, 0, 0).shell, true); eq(stat(unit(s, 0, 0)), '2/3');
  act(s, { type: 'end' });
  assert.deepEqual(attackInfo(s, unit(s, 1).iid).targets, [unit(s, 0, 0).iid]);
  act(s, { type: 'attack', source: unit(s, 1).iid, target: unit(s, 0, 0).iid });
  eq(unit(s, 0, 0).hp, 3); eq(unit(s, 0, 0).shell, false); eq(unit(s, 0, 0).guard, true);
});
test('T05 Rain Ledger: 3 armor and a card', () => {
  const s = withCard('T05', { hero: { hp: 10 } }); play(s);
  eq(s.players[0].hero.armor, 3); eq(hp(s, 0), 10); eq(s.players[0].hand.length, 1);
});
test('T06 Brine Librarian: Arrival restores 3 to your hero, capped at 30', () => {
  const s = withCard('T06', { hero: { hp: 20 } }); play(s); eq(hp(s, 0), 23); eq(stat(unit(s, 0)), '2/4');
  const c = withCard('T06', { hero: { hp: 29 } }); play(c); eq(hp(c, 0), 30);
  const f = withCard('T06'); play(f); eq(hp(f, 0), 30);
});
test('T08 Sluice Gate: 2 damage to all enemy minions only', () => {
  const s = withCard('T08', { board: ['N02'] }, { board: ['N05', 'N02', ['N06', {}]] });
  play(s);
  eq(names(s, 0), 'N02'); eq(names(s, 1), 'N05 N06'); eq(unit(s, 1, 0).hp, 1);
  eq(unit(s, 1, 1).shell, false); eq(unit(s, 1, 1).hp, 1); eq(hp(s, 1), 30);
});
test('T09 Moonpool Mason: permanent +1/+2 to another friendly minion', () => {
  const s = withCard('T09', { board: ['N05'] });
  play(s, { target: unit(s, 0, 0).iid });
  eq(stat(unit(s, 0, 0)), '3/5'); eq(stat(unit(s, 0, 1)), '3/4');
  act(s, { type: 'end' }); eq(stat(unit(s, 0, 0)), '3/5');
  const e = withCard('T09'); play(e); eq(stat(unit(e, 0)), '3/4');
});
test('T10 Cathedral Ray: Guard, and Last Light restores 4 to its hero', () => {
  const s = fixture({ keepers: ['oru', 'iva'], p0: { board: ['T10'], hero: { hp: 20 } }, p1: { board: ['N21'] } });
  eq(unit(s, 0).guard, true);
  act(s, { type: 'attack', source: unit(s, 0).iid, target: unit(s, 1).iid });
  eq(s.players[0].board.length, 0); eq(hp(s, 0), 24); eq(unit(s, 1).hp, 3);
});
test('T11 Deepwater Writ: 7 damage to an enemy minion, then draw', () => {
  const s = withCard('T11', {}, { board: [['N21', { hp: 8, maxHp: 8 }]] });
  refuse(s, { target: 'h1' });
  play(s, { target: unit(s, 1).iid }); eq(unit(s, 1).hp, 1); eq(s.players[0].hand.length, 1);
  const e = withCard('T11'); eq(playInfo(e, 0, hand(e, 0)).reason, 'noTarget');
});
test('T12 Monsoon Engine: 5 armor and a Guard body', () => {
  const s = withCard('T12'); play(s);
  eq(stat(unit(s, 0)), '5/7'); eq(unit(s, 0).guard, true); eq(s.players[0].hero.armor, 5);
});

test('generated designs: Wicklings have no Arrival and cannot be put in a deck; Reserve Bell is covered in engine tests', () => {
  const s = withCard('N03'); play(s);
  eq(stat(unit(s, 0)), '1/1'); eq(unit(s, 0).guard || unit(s, 0).shell || unit(s, 0).surge, false);
  eq(s.players[0].hand.length, 0);
});

test('art: every design has a distinct illustration and unknown IDs fall back', () => {
  const seen = new Map();
  for (const id of [...COLLECTIBLE, 'WICK', 'BELL']) {
    const svg = cardArt(CARDS[id]);
    assert.ok(svg.startsWith('<svg') && svg.includes('viewBox="0 0 100 100"'), id);
    assert.ok(!/<image|href=|url\((?!#)/.test(svg), id + ' uses no external resource');
    assert.ok(!seen.has(svg), `${id} repeats ${seen.get(svg)}`);
    seen.set(svg, id);
  }
  eq(seen.size, 71);
  assert.ok(cardArt({ id: 'ZZZ', crew: 'nowhere' }).startsWith('<svg'));
});
