// Immutable card and keeper definitions. Stable IDs are used by rules, storage and tests.
// Effects are small declarative op lists interpreted by engine.js.

const D = (n, who = 'target') => ({ op: 'damage', who, n });
const SUMMON = (n) => ({ op: 'summon', n });
const DRAW = (n) => ({ op: 'draw', n });

function minion(id, name, cost, atk, hp, text, extra = {}) {
  return { id, name, cost, type: 'minion', atk, hp, text, kw: [], ...extra };
}
function spell(id, name, cost, text, ops, extra = {}) {
  return { id, name, cost, type: 'spell', text, kw: [], spell: ops, ...extra };
}

const common = [
  minion('N01', 'Knotmouse', 1, 1, 2, 'Guard.', { kw: ['guard'] }),
  minion('N02', 'Brasswing Finch', 1, 2, 1, 'Surge.', { kw: ['surge'] }),
  spell('N03', 'Wick Basket', 1, 'Summon two Wicklings.', [SUMMON(2)], { needsSlot: true }),
  spell('N04', "Sailmaker's Chalk", 1, 'Give a friendly minion +1/+2.', [{ op: 'buff', who: 'target', atk: 1, hp: 2 }], { target: 'friendlyMinion' }),
  minion('N05', 'Ferry Beetle', 2, 2, 3, ''),
  minion('N06', 'Waxcap Runner', 2, 2, 1, 'Shell.', { kw: ['shell'] }),
  minion('N07', 'Lantern Tender', 2, 1, 2, 'Arrival: Summon a Wickling.', { arrival: [SUMMON(1)] }),
  spell('N08', 'Signal Needle', 2, 'Deal 3 damage to an enemy minion.', [D(3)], { target: 'enemyMinion' }),
  minion('N09', 'Parcel Gull', 2, 1, 1, 'Last Light: Draw one.', { lastLight: [DRAW(1)] }),
  minion('N10', 'Anchor Pup', 3, 2, 4, 'Guard.', { kw: ['guard'] }),
  minion('N11', 'Chart Diver', 3, 2, 2, 'Arrival: Draw one.', { arrival: [DRAW(1)] }),
  minion('N12', 'Hookline Skater', 3, 3, 2, 'Surge.', { kw: ['surge'] }),
  spell('N13', 'Cloudglass Lens', 3, 'Draw two.', [DRAW(2)]),
  minion('N14', 'Banner Tailor', 3, 2, 3, 'Arrival: Give another friendly minion +2 attack this turn.', { target: 'otherFriendlyMinion', arrival: [{ op: 'tempAtk', who: 'target', n: 2 }] }),
  minion('N15', 'Mooring Ox', 4, 3, 5, 'Guard.', { kw: ['guard'] }),
  minion('N16', 'Paperwork Drake', 4, 4, 3, 'Last Light: Summon two Wicklings.', { lastLight: [SUMMON(2)] }),
  spell('N17', 'Gale Scissors', 4, 'Deal 5 damage to an enemy minion.', [D(5)], { target: 'enemyMinion' }),
  minion('N18', "Pearl Diver's Rig", 4, 3, 3, 'Shell.', { kw: ['shell'] }),
  minion('N19', 'Breakwater Ram', 5, 5, 4, 'Surge.', { kw: ['surge'] }),
  minion('N20', 'Night Ferry', 5, 3, 5, 'Arrival: Summon two Wicklings.', { arrival: [SUMMON(2)] }),
  minion('N21', 'Copperback Whale', 6, 5, 7, 'Guard.', { kw: ['guard'] }),
  spell('N22', 'Highwind Muster', 6, 'Give all friendly minions +2/+2.', [{ op: 'buff', who: 'allFriendly', atk: 2, hp: 2 }]),
  minion('N23', 'Lighthouse Walker', 7, 6, 6, 'Guard. Shell.', { kw: ['guard', 'shell'] }),
  // Iteration 7 balance: was 8/8 dealing 2 (see docs/progress.md for the measurements).
  minion('N24', 'Skyvault Roc', 8, 7, 7, 'Arrival: Deal 1 damage to all enemy minions.', { arrival: [D(1, 'allEnemyMinions')] }),
  // Round 9: Salvage. `salvage` ops run after the card's own effect when a friendly minion died earlier this turn.
  minion('N25', 'Quay Scavenger', 3, 2, 3, 'Salvage: Summon two Wicklings.', { salvage: [SUMMON(2)] }),
  // Round 10: Slipstream. `slipstream` ops run after the card's own effect when its owner played a spell earlier this turn.
  minion('N26', 'Squall Skiff', 3, 3, 2, 'Slipstream: Gain Shell.', { slipstream: [{ op: 'grant', who: 'self', kw: ['shell'] }] }),
  // Round 11: Flotilla. `flotilla` ops run after the card's own effect when its owner already had three or more minions in play.
  minion('N27', 'Pennant Runner', 2, 2, 1, 'Flotilla: Draw one.', { flotilla: [DRAW(1)] }),
  // Round 12: Resound. `resound` ops run each time the minion's owner plays a spell while it is in play.
  minion('N28', 'Tuning Crab', 2, 1, 3, 'Resound: Gain +1/+1.', { resound: [{ op: 'buff', who: 'self', atk: 1, hp: 1 }] }),
  // Round 13: Vigil. `vigil` ops run at the end of the owner's turn if the minion did not attack that turn.
  minion('N29', 'Nightlamp Heron', 3, 2, 4, 'Vigil: Gain 2 armor.', { vigil: [{ op: 'armor', n: 2 }] }),
  // Round 14: Grit. `grit` ops run each time the minion takes damage and survives.
  minion('N30', 'Flint Urchin', 2, 1, 4, 'Grit: Gain +2 attack.', { grit: [{ op: 'buff', who: 'self', atk: 2, hp: 0 }] }),
  // Round 16: Sortie. `sortie` ops run each time the minion attacks and is still in play once the attack has settled.
  minion('N31', 'Boarding Marten', 3, 2, 4, 'Sortie: Draw one.', { sortie: [DRAW(1)] }),
];

const kiln = [
  minion('K01', 'Coalfoot Kit', 1, 2, 1, 'Last Light: Deal 1 damage to the enemy hero.', { lastLight: [D(1, 'enemyHero')] }),
  spell('K02', 'Quick Temper', 1, 'Give a friendly minion +3 attack this turn.', [{ op: 'tempAtk', who: 'target', n: 3 }], { target: 'friendlyMinion' }),
  minion('K03', 'Bellows Moth', 2, 3, 2, 'Arrival: Deal 1 damage to the enemy hero.', { arrival: [D(1, 'enemyHero')] }),
  spell('K04', 'Spark Tongs', 2, 'Deal 2 damage to an enemy character.', [D(2)], { target: 'enemyChar' }),
  spell('K05', 'Tin Parade', 2, 'Summon three Wicklings.', [SUMMON(3)], { needsSlot: true }),
  minion('K06', 'Furnace Courier', 3, 3, 3, 'Surge.', { kw: ['surge'] }),
  minion('K07', 'Chime Captain', 3, 2, 3, 'Arrival: Give all other friendly minions +1 attack this turn.', { arrival: [{ op: 'tempAtk', who: 'otherFriendly', n: 1 }] }),
  spell('K08', 'Kiln Spill', 3, 'Deal 2 damage to all minions.', [D(2, 'allMinions')]),
  minion('K09', 'Embercoil Lynx', 4, 4, 3, 'Arrival: Deal 2 damage to an enemy character.', { target: 'enemyChar', arrival: [D(2)] }),
  spell('K10', 'Redshift Gong', 4, 'Give all friendly minions +2 attack this turn. Draw one.', [{ op: 'tempAtk', who: 'allFriendly', n: 2 }, DRAW(1)]),
  minion('K11', 'Ash Sail Barge', 5, 5, 4, 'Last Light: Deal 2 damage to all enemy minions.', { lastLight: [D(2, 'allEnemyMinions')] }),
  spell('K12', 'Foundry Comet', 6, 'Deal 6 damage to an enemy character.', [D(6)], { target: 'enemyChar' }),
  spell('K13', 'Cinder Net', 2, 'Deal 2 damage to an enemy minion. Salvage: Draw one.', [D(2)], { target: 'enemyMinion', salvage: [DRAW(1)] }),
  minion('K14', 'Furnace Soloist', 3, 3, 3, 'Slipstream: Deal 2 damage to the enemy hero.', { slipstream: [D(2, 'enemyHero')] }),
  minion('K15', 'Slag Drummer', 4, 4, 3, 'Flotilla: Deal 1 damage to all enemy minions.', { flotilla: [D(1, 'allEnemyMinions')] }),
  minion('K16', 'Anvil Chorister', 3, 2, 4, 'Resound: Deal 1 damage to the enemy hero.', { resound: [D(1, 'enemyHero')] }),
  minion('K17', 'Banked Salamander', 3, 1, 4, 'Vigil: Gain +2 attack.', { vigil: [{ op: 'buff', who: 'self', atk: 2, hp: 0 }] }),
  minion('K18', 'Clinker Boar', 4, 3, 5, 'Grit: Deal 2 damage to the enemy hero.', { grit: [D(2, 'enemyHero')] }),
  minion('K19', 'Slagline Raider', 4, 3, 4, 'Sortie: Deal 1 damage to all enemy minions.', { sortie: [D(1, 'allEnemyMinions')] }),
];

const tide = [
  minion('T01', 'Dew Collector', 1, 1, 3, ''),
  spell('T02', 'Mending Mist', 1, 'Restore 4 health to a damaged friendly character.', [{ op: 'heal', who: 'target', n: 4 }], { target: 'friendlyDamaged' }),
  minion('T03', 'Tidal Locksmith', 2, 1, 3, 'Guard. Arrival: Gain 2 armor.', { kw: ['guard'], arrival: [{ op: 'armor', n: 2 }] }),
  spell('T04', 'Glass Buoy', 2, 'Give a friendly minion Shell and Guard.', [{ op: 'grant', who: 'target', kw: ['shell', 'guard'] }], { target: 'friendlyMinion' }),
  spell('T05', 'Rain Ledger', 2, 'Gain 3 armor. Draw one.', [{ op: 'armor', n: 3 }, DRAW(1)]),
  minion('T06', 'Brine Librarian', 3, 2, 4, 'Arrival: Restore 3 health to your hero.', { arrival: [{ op: 'heal', who: 'hero', n: 3 }] }),
  minion('T07', 'Foam Fencer', 3, 2, 2, 'Surge. Shell.', { kw: ['surge', 'shell'] }),
  spell('T08', 'Sluice Gate', 4, 'Deal 2 damage to all enemy minions.', [D(2, 'allEnemyMinions')]),
  minion('T09', 'Moonpool Mason', 4, 3, 4, 'Arrival: Give another friendly minion +1/+2.', { target: 'otherFriendlyMinion', arrival: [{ op: 'buff', who: 'target', atk: 1, hp: 2 }] }),
  minion('T10', 'Cathedral Ray', 5, 4, 5, 'Guard. Last Light: Restore 4 health to your hero.', { kw: ['guard'], lastLight: [{ op: 'heal', who: 'hero', n: 4 }] }),
  spell('T11', 'Deepwater Writ', 6, 'Deal 7 damage to an enemy minion. Draw one.', [D(7), DRAW(1)], { target: 'enemyMinion' }),
  minion('T12', 'Monsoon Engine', 7, 5, 7, 'Arrival: Gain 5 armor. Guard.', { kw: ['guard'], arrival: [{ op: 'armor', n: 5 }] }),
  minion('T13', 'Breakwater Keeper', 4, 3, 4, 'Guard. Salvage: Gain +2/+2.', { kw: ['guard'], salvage: [{ op: 'buff', who: 'self', atk: 2, hp: 2 }] }),
  minion('T14', 'Rainwake Conductor', 4, 3, 4, 'Slipstream: Give your other minions +1/+1.', { slipstream: [{ op: 'buff', who: 'otherFriendly', atk: 1, hp: 1 }] }),
  minion('T15', 'Tidewall Cantor', 4, 3, 4, 'Flotilla: Give your other minions Shell.', { flotilla: [{ op: 'grant', who: 'otherFriendly', kw: ['shell'] }] }),
  minion('T16', 'Reed Piper', 3, 2, 4, 'Resound: Summon a Wickling.', { resound: [SUMMON(1)] }),
  minion('T17', 'Stillwater Scribe', 4, 2, 4, 'Vigil: Draw one.', { vigil: [DRAW(1)] }),
  minion('T18', 'Saltback Tortoise', 4, 2, 6, 'Guard. Grit: Draw one.', { kw: ['guard'], grit: [DRAW(1)] }),
  minion('T19', 'Shoal Lancer', 3, 3, 3, 'Sortie: Gain Shell.', { sortie: [{ op: 'grant', who: 'self', kw: ['shell'] }] }),
];

// Generated designs: never collectible, never count toward the collectible total.
const generated = [
  minion('WICK', 'Wickling', 1, 1, 1, '', { generated: true }),
  spell('BELL', 'Reserve Bell', 0, 'Gain 1 mana this turn only.', [{ op: 'mana', n: 1 }], { generated: true }),
];

export const CARDS = Object.freeze(Object.fromEntries(
  [
    ...common.map((c) => ({ ...c, crew: 'common' })),
    ...kiln.map((c) => ({ ...c, crew: 'kiln' })),
    ...tide.map((c) => ({ ...c, crew: 'tide' })),
    ...generated.map((c) => ({ ...c, crew: 'common' })),
  ].map((c) => [c.id, Object.freeze(c)]),
));

export const COLLECTIBLE = Object.freeze(Object.values(CARDS).filter((c) => !c.generated).map((c) => c.id));

export const KEEPERS = Object.freeze({
  iva: {
    id: 'iva', name: 'Iva', title: 'Bell Founder', crew: 'kiln', crewName: 'Kiln',
    power: { name: 'Hot Rivet', cost: 2, text: 'Deal 1 damage to any enemy character.', target: 'enemyChar', ops: [D(1)] },
  },
  oru: {
    id: 'oru', name: 'Oru', title: 'Rain Archivist', crew: 'tide', crewName: 'Tide',
    power: { name: 'Catch Rain', cost: 2, text: 'Restore 2 health to a damaged friendly character.', target: 'friendlyDamaged', ops: [{ op: 'heal', who: 'target', n: 2 }] },
  },
});

const twice = (ids) => ids.split(' ').flatMap((id) => [id, id]);

export const PRESETS = Object.freeze({
  'preset-iva': {
    id: 'preset-iva', keeper: 'iva', name: 'Festival Rush',
    blurb: 'Establish a crowd, ring Chime Captain or Redshift Gong before attacking and save direct damage for the finish.',
    // Round 4 balance: N03, N05, N11 became K05, K10, K11 (see docs/progress.md for the measurements).
    cards: twice('N02 N16 K01 K03 K04 K05 K06 K07 K09 K10 K11 K12'),
  },
  'preset-oru': {
    id: 'preset-oru', keeper: 'oru', name: 'Long Watch',
    blurb: 'Trade behind Guards, refill with Rain Ledger and stabilize with the Lighthouse Walker.',
    // Round 4 balance: N24 became N23.
    cards: twice('N01 N05 N08 N11 N15 N21 N23 T03 T05 T07 T08 T10'),
  },
});

// Sample lists: one more way to play each crew beside its starter. Immutable like the starters,
// playable as they are, and the editor opens a copy. `style` is the plan in two words.
export const RECIPES = Object.freeze({
  'recipe-iva-tempo': {
    id: 'recipe-iva-tempo', keeper: 'iva', name: 'Quick Hands', style: 'Kiln tempo',
    blurb: 'Surge minions and cheap removal take every good trade the moment it appears. Keep the board, then turn the survivors on the keeper.',
    // Round 16 balance: Quick Temper became Slagline Raider (41% in the round 15 matrix).
    cards: twice('K19 K03 N06 K04 N08 N12 K06 K09 N16 N18 N19 K12'),
  },
  'recipe-iva-forge': {
    id: 'recipe-iva-forge', keeper: 'iva', name: 'Slow Forge', style: 'Kiln control',
    blurb: 'Sweep small boards with Kiln Spill, sit behind Guards, keep drawing and finish with the Roc and the Comet. Hard on rows of small minions, short of answers against a list that out-draws it.',
    // Round 15 balance: Mooring Ox became Ferry Beetle (62% in the round 14 matrix).
    cards: twice('N01 N09 K08 N10 N11 N13 N05 N17 K11 K12 N21 N24'),
  },
  'recipe-oru-value': {
    id: 'recipe-oru-value', keeper: 'oru', name: 'Deep Ledger', style: 'Tide value',
    blurb: 'Every card replaces itself or leaves something behind. Trade patiently, heal back up and win with the last cards standing.',
    // Round 17 balance: Parcel Gull became Boarding Marten (41% in the round 16 matrix, the weakest list then).
    cards: twice('T01 N07 N31 T05 N11 T06 T09 N16 N20 T10 T11 N22'),
  },
  'recipe-oru-glass': {
    id: 'recipe-oru-glass', keeper: 'oru', name: 'Glass Tide', style: 'Tide tempo',
    blurb: 'Shells win fights that the numbers say you lose. Buff a shelled minion, make it a Guard with Glass Buoy and attack into anything.',
    cards: twice('N02 N04 N06 T04 T03 T07 N12 T09 N18 T08 N19 N23'),
  },
  // Round 9: the two Salvage lists.
  'recipe-iva-ash': {
    id: 'recipe-iva-ash', keeper: 'iva', name: 'Ash Exchange', style: 'Kiln salvage',
    blurb: 'Spend a small minion first, then play the Salvage card: Quay Scavenger brings two Wicklings, Cinder Net draws. Ring Chime Captain or the Gong on what is left. Trade badly and the row empties.',
    // The review's first list ran Kiln Spill and Spark Tongs where Tin Parade and Bellows Moth are now:
    // it won 29% against the six earlier lists, this one 54% (docs/progress.md, round 9).
    cards: twice('K01 N09 N12 N16 N25 K03 K06 K07 K05 K10 K11 K13'),
  },
  'recipe-oru-wreck': {
    id: 'recipe-oru-wreck', keeper: 'oru', name: 'Wrecklight Watch', style: 'Tide salvage',
    blurb: 'Trade a Finch or a Gull, then land Breakwater Keeper as a 5/6 Guard or refill with Quay Scavenger. Highwind Muster turns the survivors into the finish. Needs minions to trade: slow against a board it cannot reach.',
    cards: twice('N02 N06 N09 N12 N16 N25 N22 T03 T07 T08 T11 T13'),
  },
  // Round 10: the two Slipstream lists. Both differ from the review's first lists, which won 22% and 3%
  // against the eight earlier lists; these won 48% and 51% on the same test (docs/progress.md, round 10).
  'recipe-iva-bell': {
    id: 'recipe-iva-bell', keeper: 'iva', name: 'Bellstorm', style: 'Kiln spells',
    blurb: 'Spell first, Slipstream minion second: Signal Needle, Spark Tongs or Tin Parade, then Furnace Soloist for 2 at the keeper or Squall Skiff with a Shell. Spend every cheap spell early and the payoffs arrive plain. A wall of Guards outlasts it.',
    // Round 15 balance: Quick Temper became Signal Needle (36% in the round 14 matrix).
    cards: twice('K01 N08 K03 K04 K05 K06 K09 K10 K11 K14 N16 N26'),
  },
  'recipe-oru-choir': {
    id: 'recipe-oru-choir', keeper: 'oru', name: 'Rainwake Choir', style: 'Tide spells',
    blurb: 'Build a row with Lantern Tender, Wick Basket and Night Ferry, then play a cheap spell and Rainwake Conductor in one turn: every other minion keeps +1/+1. Highwind Muster finishes. A sweep before the payoff hurts.',
    cards: twice('N03 N06 N07 N08 N16 N20 N22 N26 T05 T07 T08 T14'),
  },
  // Round 11: the two Flotilla lists. Measured 55% and 52% against the ten earlier lists (docs/progress.md, round 11).
  'recipe-iva-parade': {
    id: 'recipe-iva-parade', keeper: 'iva', name: 'Lantern Parade', style: 'Kiln flotilla',
    blurb: 'Fill the row with Wick Basket, Tin Parade and Lantern Tender, then play the Flotilla cards onto three minions: Pennant Runner draws and Slag Drummer deals 1 to every enemy minion. Chime Captain and the Gong finish. A sweep empties the row and the bonuses with it.',
    // Round 15 balance: Ferry Beetle became Furnace Courier (42% in the round 14 matrix).
    cards: twice('N03 K06 N07 N16 N20 N27 K01 K04 K05 K07 K10 K15'),
  },
  'recipe-oru-fleet': {
    id: 'recipe-oru-fleet', keeper: 'oru', name: 'Pennant Fleet', style: 'Tide flotilla',
    blurb: 'Lantern Tender, Wick Basket and Night Ferry put three minions down; Tidewall Cantor then gives every one of them a Shell and Pennant Runner draws. Highwind Muster makes the shelled row permanent. Slow to start and short of answers to one large minion.',
    cards: twice('N03 N07 N16 N20 N22 N27 T01 T03 T05 T07 T08 T15'),
  },
  // Round 12: the two Resound lists. Measured 47% and 55% against the twelve earlier lists (docs/progress.md, round 12).
  'recipe-iva-anvil': {
    id: 'recipe-iva-anvil', keeper: 'iva', name: 'Anvil Chorus', style: 'Kiln resound',
    blurb: 'Minion first, spells second: land Anvil Chorister or Tuning Crab, then every Spark Tongs, Tin Parade, Gong and Foundry Comet is answered with 1 damage to the keeper or +1/+1 on the Crab. Lose the Resound minions early and the spells are only spells.',
    // Round 15 balance: Quick Temper became Foundry Comet (42% in the round 14 matrix).
    cards: twice('K16 N28 K01 K03 K06 K09 N16 K11 K04 K05 K12 K10'),
  },
  'recipe-oru-reed': {
    id: 'recipe-oru-reed', keeper: 'oru', name: 'Reedsong', style: 'Tide resound',
    blurb: 'Reed Piper adds a Wickling for every spell and Tuning Crab grows with each one. Protect them behind Tidal Locksmith, feed them Chalk, Rain Ledger and Sluice Gate, and let Highwind Muster lift the whole row. Few spells: spend each one while a Resound minion is watching.',
    cards: twice('T16 N28 T03 T07 N06 N16 T09 T10 N04 T05 T08 N22'),
  },
  // Round 13: the two Vigil lists. Measured 52% and 50% against the fourteen earlier lists (docs/progress.md, round 13).
  'recipe-iva-banked': {
    id: 'recipe-iva-banked', keeper: 'iva', name: 'Banked Fire', style: 'Kiln vigil',
    blurb: 'Banked Salamander gains +2 attack and Nightlamp Heron 2 armor at the end of every turn they do not attack. Keep them behind Knotmouse, Anchor Pup and Mooring Ox, clear the row with Kiln Spill and the Needle, then swing the grown Salamanders. Attack too early and the fire never builds.',
    cards: twice('K17 N29 N01 N10 N15 K04 N08 K09 K11 K12 K03 K08'),
  },
  'recipe-oru-still': {
    id: 'recipe-oru-still', keeper: 'oru', name: 'Still Water', style: 'Tide vigil',
    blurb: 'Stillwater Scribe draws and Nightlamp Heron adds 2 armor at the end of every turn they stand still. Put Tidal Locksmith, Anchor Pup and Mooring Ox in front, answer with Sluice Gate and the Writ, and let the Whale and Cathedral Ray close. The watchers do nothing if they are the ones who must fight.',
    cards: twice('T17 N29 T03 N10 N15 T05 T08 T10 N08 N05 N21 T11'),
  },
  // Round 14: the two Grit lists. Measured 54% each in the eighteen-list matrix (docs/progress.md, round 14).
  'recipe-iva-clinker': {
    id: 'recipe-iva-clinker', keeper: 'iva', name: 'Clinker Line', style: 'Kiln grit',
    blurb: 'Clinker Boar deals 2 to the enemy hero and Flint Urchin gains +2 attack each time they are hurt and live. Stand them behind Knotmouse, Anchor Pup and Mooring Ox, then pour Kiln Spill over the whole table: their small minions die, yours pay. Count health first; a Grit minion that dies pays nothing.',
    cards: twice('K18 N30 K08 N01 N10 K03 K04 K09 N08 K12 N15 N21'),
  },
  'recipe-oru-saltback': {
    id: 'recipe-oru-saltback', keeper: 'oru', name: 'Saltback Wall', style: 'Tide grit',
    blurb: 'Saltback Tortoise is a Guard that draws each time it is hurt and lives, and Flint Urchin grows with every blow. Add health with Sailmaker\'s Chalk and Moonpool Mason, put it back with Mending Mist and Catch Rain, and they can be hit again and again. Sluice Gate and the Writ answer what will not attack into the wall.',
    cards: twice('T18 N30 T02 N04 T03 T09 T08 T05 T11 T10 N10 N05'),
  },
  // Round 15: two lists that join two keywords each. Measured 52% and 47% against the eighteen lists above
  // (docs/progress.md, round 15).
  'recipe-iva-struck': {
    id: 'recipe-iva-struck', keeper: 'iva', name: 'Struck Bell', style: 'Kiln grit and resound',
    blurb: 'One Kiln Spill does three jobs: Clinker Boar and Flint Urchin are hurt and pay their Grit, Anvil Chorister and Tuning Crab hear the spell and pay their Resound, and the small enemy minions are gone. Land the minions first, behind Anchor Pup and Mooring Ox, then the spells. Thin on cards: it runs out against a list that heals through it.',
    cards: twice('K16 K18 N30 K08 K04 K03 N28 K09 N10 N15 K12 K11'),
  },
  'recipe-oru-moored': {
    id: 'recipe-oru-moored', keeper: 'oru', name: 'Moored Fleet', style: 'Tide vigil and flotilla',
    blurb: 'Fill the row with Lantern Tender, Wick Basket and Night Ferry, then let it sit: Stillwater Scribe draws and Nightlamp Heron adds armor each turn they do not attack, Pennant Runner draws on arrival, and Tidewall Cantor puts a Shell on every watcher. Sluice Gate clears small attackers and Highwind Muster turns the moored row into the finish. Nothing here removes one large minion, and few Guards stand in front of the watchers.',
    cards: twice('T17 N29 T15 N27 N07 N03 N20 T03 T05 T08 N22 N05'),
  },
  // Round 16: the two Sortie lists (docs/progress.md, round 16, has the measurements).
  'recipe-iva-boarding': {
    id: 'recipe-iva-boarding', keeper: 'iva', name: 'Boarding Party', style: 'Kiln sortie',
    blurb: 'Slagline Raider deals 1 to every enemy minion and Boarding Marten draws each time they attack and come back. Clear the Guard with Spark Tongs, Signal Needle or a Surge minion, send them at the keeper, where nothing hits back, and use Sailmaker\'s Chalk when they must fight. Hot Rivet finishes what the Raider\'s sweep leaves on 1 health. Light on Guards of its own.',
    cards: twice('K19 N31 N04 K04 N08 K06 N02 K09 K03 K12 N01 K11'),
  },
  'recipe-oru-shoal': {
    id: 'recipe-oru-shoal', keeper: 'oru', name: 'Shoal Lancers', style: 'Tide sortie',
    blurb: 'Shoal Lancer puts its Shell back on after every attack it survives, and Boarding Marten draws. Give the Lancer its first Shell with Glass Buoy, or health with Sailmaker\'s Chalk and Moonpool Mason, and it trades into a minion each turn without a scratch. Foam Fencer fights the same way, Tidal Locksmith and Ferry Beetle hold the early turns, and Sluice Gate and the Writ answer what the lances cannot.',
    cards: twice('T19 N31 T04 N04 T09 T07 T03 N10 T08 T11 T10 N05'),
  },
  // Round 17: two more lists that join two keywords each (docs/progress.md, round 17, has the measurements).
  'recipe-iva-regatta': {
    id: 'recipe-iva-regatta', keeper: 'iva', name: 'Cinder Regatta', style: 'Kiln salvage and flotilla',
    blurb: 'Wick Basket, Tin Parade and Lantern Tender fill the row. Trade a Wickling or a Coalfoot Kit away first, then play Quay Scavenger for two more and Cinder Net for a card; with three minions down, Pennant Runner draws and Slag Drummer deals 1 to every enemy minion. Chime Captain and Redshift Gong finish. One sweep takes the row, the trades and the bonuses together.',
    cards: twice('K01 N25 K13 N27 K15 K05 N07 N16 K07 K10 K06 N03'),
  },
  'recipe-oru-riptide': {
    id: 'recipe-oru-riptide', keeper: 'oru', name: 'Riptide Drill', style: 'Tide grit and sortie',
    blurb: 'Two keywords that want the same help. Shoal Lancer and Boarding Marten pay when they attack and come back; Saltback Tortoise and Flint Urchin pay when they are hurt and live. Sailmaker\'s Chalk and Moonpool Mason add the health that serves both, Mending Mist and Catch Rain put it back, and Sluice Gate clears what is small. No single large answer: one big minion has to be worn down by trades.',
    cards: twice('T19 N31 T18 N30 N04 T09 T02 T03 T08 T05 T01 N05'),
  },
});
export const STYLES = Object.freeze({ 'preset-iva': 'Kiln aggro', 'preset-oru': 'Tide control' });

export const KEYWORDS = Object.freeze({
  guard: { name: 'Guard', text: 'Enemy minions must attack a Guard first. Spells and powers ignore it.' },
  surge: { name: 'Surge', text: 'Can attack a minion on the turn it is played.' },
  shell: { name: 'Shell', text: 'Prevents the next damage this minion would take, then breaks.' },
  arrival: { name: 'Arrival', text: 'Happens once when you play this card from your hand.' },
  lastLight: { name: 'Last Light', text: 'Happens once when this minion is destroyed.' },
  salvage: { name: 'Salvage', text: 'A bonus you get if one of your minions died earlier this turn. Trade first, then play the card.' },
  slipstream: { name: 'Slipstream', text: 'A bonus you get if you played a spell earlier this turn. Spell first, then this card.' },
  resound: { name: 'Resound', text: 'Happens each time you play a spell while this minion is in play. Minion first, then your spells.' },
  grit: { name: 'Grit', text: 'Happens each time this minion takes damage and survives. A broken Shell is not damage. Heal it and it can be hurt again.' },
  sortie: { name: 'Sortie', text: 'Happens each time this minion attacks and survives. A Shell, extra health or a weak target brings it back. The opposite of Vigil.' },
  vigil: { name: 'Vigil', text: 'Happens at the end of your turn if this minion did not attack this turn. That includes the turn it is played. Attack, or keep the watch.' },
  flotilla: { name: 'Flotilla', text: 'A bonus you get if you already have three or more minions in play. Build the row first, then this card.' },
});
