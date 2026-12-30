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
  minion('N01', 'Knotmouse', 1, 1, 2, 'Guard.', { kw: ['guard'], art: ['mouse', 0] }),
  minion('N02', 'Brasswing Finch', 1, 2, 1, 'Surge.', { kw: ['surge'], art: ['bird', 1] }),
  spell('N03', 'Wick Basket', 1, 'Summon two Wicklings.', [SUMMON(2)], { needsSlot: true, art: ['lantern', 2] }),
  spell('N04', "Sailmaker's Chalk", 1, 'Give a friendly minion +1/+2.', [{ op: 'buff', who: 'target', atk: 1, hp: 2 }], { target: 'friendlyMinion', art: ['tool', 3] }),
  minion('N05', 'Ferry Beetle', 2, 2, 3, '', { art: ['bug', 4] }),
  minion('N06', 'Waxcap Runner', 2, 2, 1, 'Shell.', { kw: ['shell'], art: ['cap', 5] }),
  minion('N07', 'Lantern Tender', 2, 1, 2, 'Arrival: Summon a Wickling.', { arrival: [SUMMON(1)], art: ['figure', 6] }),
  spell('N08', 'Signal Needle', 2, 'Deal 3 damage to an enemy minion.', [D(3)], { target: 'enemyMinion', art: ['bolt', 7] }),
  minion('N09', 'Parcel Gull', 2, 1, 1, 'Last Light: Draw one.', { lastLight: [DRAW(1)], art: ['bird', 8] }),
  minion('N10', 'Anchor Pup', 3, 2, 4, 'Guard.', { kw: ['guard'], art: ['beast', 9] }),
  minion('N11', 'Chart Diver', 3, 2, 2, 'Arrival: Draw one.', { arrival: [DRAW(1)], art: ['figure', 10] }),
  minion('N12', 'Hookline Skater', 3, 3, 2, 'Surge.', { kw: ['surge'], art: ['bug', 11] }),
  spell('N13', 'Cloudglass Lens', 3, 'Draw two.', [DRAW(2)], { art: ['lens', 12] }),
  minion('N14', 'Banner Tailor', 3, 2, 3, 'Arrival: Give another friendly minion +2 attack this turn.', { target: 'otherFriendlyMinion', arrival: [{ op: 'tempAtk', who: 'target', n: 2 }], art: ['banner', 13] }),
  minion('N15', 'Mooring Ox', 4, 3, 5, 'Guard.', { kw: ['guard'], art: ['beast', 14] }),
  minion('N16', 'Paperwork Drake', 4, 4, 3, 'Last Light: Summon two Wicklings.', { lastLight: [SUMMON(2)], art: ['drake', 15] }),
  spell('N17', 'Gale Scissors', 4, 'Deal 5 damage to an enemy minion.', [D(5)], { target: 'enemyMinion', art: ['wind', 16] }),
  minion('N18', "Pearl Diver's Rig", 4, 3, 3, 'Shell.', { kw: ['shell'], art: ['tower', 17] }),
  minion('N19', 'Breakwater Ram', 5, 5, 4, 'Surge.', { kw: ['surge'], art: ['beast', 18] }),
  minion('N20', 'Night Ferry', 5, 3, 5, 'Arrival: Summon two Wicklings.', { arrival: [SUMMON(2)], art: ['ship', 19] }),
  minion('N21', 'Copperback Whale', 6, 5, 7, 'Guard.', { kw: ['guard'], art: ['whale', 20] }),
  spell('N22', 'Highwind Muster', 6, 'Give all friendly minions +2/+2.', [{ op: 'buff', who: 'allFriendly', atk: 2, hp: 2 }], { art: ['banner', 21] }),
  minion('N23', 'Lighthouse Walker', 7, 6, 6, 'Guard. Shell.', { kw: ['guard', 'shell'], art: ['tower', 22] }),
  minion('N24', 'Skyvault Roc', 8, 8, 8, 'Arrival: Deal 2 damage to all enemy minions.', { arrival: [D(2, 'allEnemyMinions')], art: ['drake', 23] }),
];

const kiln = [
  minion('K01', 'Coalfoot Kit', 1, 2, 1, 'Last Light: Deal 1 damage to the enemy hero.', { lastLight: [D(1, 'enemyHero')], art: ['mouse', 1] }),
  spell('K02', 'Quick Temper', 1, 'Give a friendly minion +3 attack this turn.', [{ op: 'tempAtk', who: 'target', n: 3 }], { target: 'friendlyMinion', art: ['flame', 2] }),
  minion('K03', 'Bellows Moth', 2, 3, 2, 'Arrival: Deal 1 damage to the enemy hero.', { arrival: [D(1, 'enemyHero')], art: ['bug', 3] }),
  spell('K04', 'Spark Tongs', 2, 'Deal 2 damage to an enemy character.', [D(2)], { target: 'enemyChar', art: ['tool', 4] }),
  spell('K05', 'Tin Parade', 2, 'Summon three Wicklings.', [SUMMON(3)], { needsSlot: true, art: ['lantern', 5] }),
  minion('K06', 'Furnace Courier', 3, 3, 3, 'Surge.', { kw: ['surge'], art: ['figure', 6] }),
  minion('K07', 'Chime Captain', 3, 2, 3, 'Arrival: Give all other friendly minions +1 attack this turn.', { arrival: [{ op: 'tempAtk', who: 'otherFriendly', n: 1 }], art: ['banner', 7] }),
  spell('K08', 'Kiln Spill', 3, 'Deal 2 damage to all minions.', [D(2, 'allMinions')], { art: ['flame', 8] }),
  minion('K09', 'Embercoil Lynx', 4, 4, 3, 'Arrival: Deal 2 damage to an enemy character.', { target: 'enemyChar', arrival: [D(2)], art: ['beast', 9] }),
  spell('K10', 'Redshift Gong', 4, 'Give all friendly minions +2 attack this turn. Draw one.', [{ op: 'tempAtk', who: 'allFriendly', n: 2 }, DRAW(1)], { art: ['lens', 10] }),
  minion('K11', 'Ash Sail Barge', 5, 5, 4, 'Last Light: Deal 2 damage to all enemy minions.', { lastLight: [D(2, 'allEnemyMinions')], art: ['ship', 11] }),
  spell('K12', 'Foundry Comet', 6, 'Deal 6 damage to an enemy character.', [D(6)], { target: 'enemyChar', art: ['bolt', 12] }),
];

const tide = [
  minion('T01', 'Dew Collector', 1, 1, 3, '', { art: ['cap', 1] }),
  spell('T02', 'Mending Mist', 1, 'Restore 4 health to a damaged friendly character.', [{ op: 'heal', who: 'target', n: 4 }], { target: 'friendlyDamaged', art: ['wind', 2] }),
  minion('T03', 'Tidal Locksmith', 2, 1, 3, 'Guard. Arrival: Gain 2 armor.', { kw: ['guard'], arrival: [{ op: 'armor', n: 2 }], art: ['figure', 3] }),
  spell('T04', 'Glass Buoy', 2, 'Give a friendly minion Shell and Guard.', [{ op: 'grant', who: 'target', kw: ['shell', 'guard'] }], { target: 'friendlyMinion', art: ['lens', 4] }),
  spell('T05', 'Rain Ledger', 2, 'Gain 3 armor. Draw one.', [{ op: 'armor', n: 3 }, DRAW(1)], { art: ['wave', 5] }),
  minion('T06', 'Brine Librarian', 3, 2, 4, 'Arrival: Restore 3 health to your hero.', { arrival: [{ op: 'heal', who: 'hero', n: 3 }], art: ['figure', 6] }),
  minion('T07', 'Foam Fencer', 3, 2, 2, 'Surge. Shell.', { kw: ['surge', 'shell'], art: ['banner', 7] }),
  spell('T08', 'Sluice Gate', 4, 'Deal 2 damage to all enemy minions.', [D(2, 'allEnemyMinions')], { art: ['wave', 8] }),
  minion('T09', 'Moonpool Mason', 4, 3, 4, 'Arrival: Give another friendly minion +1/+2.', { target: 'otherFriendlyMinion', arrival: [{ op: 'buff', who: 'target', atk: 1, hp: 2 }], art: ['figure', 9] }),
  minion('T10', 'Cathedral Ray', 5, 4, 5, 'Guard. Last Light: Restore 4 health to your hero.', { kw: ['guard'], lastLight: [{ op: 'heal', who: 'hero', n: 4 }], art: ['whale', 10] }),
  spell('T11', 'Deepwater Writ', 6, 'Deal 7 damage to an enemy minion. Draw one.', [D(7), DRAW(1)], { target: 'enemyMinion', art: ['wave', 11] }),
  minion('T12', 'Monsoon Engine', 7, 5, 7, 'Arrival: Gain 5 armor. Guard.', { kw: ['guard'], arrival: [{ op: 'armor', n: 5 }], art: ['ship', 12] }),
];

// Generated designs: never collectible, never count toward the 48.
const generated = [
  minion('WICK', 'Wickling', 1, 1, 1, '', { generated: true, art: ['wick', 0] }),
  spell('BELL', 'Reserve Bell', 0, 'Gain 1 mana this turn only.', [{ op: 'mana', n: 1 }], { generated: true, art: ['bell', 0] }),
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
    blurb: 'Establish a crowd, use Chime Captain before attacking and save direct damage for the finish.',
    cards: twice('N02 N03 N05 N11 N16 K01 K03 K04 K06 K07 K09 K12'),
  },
  'preset-oru': {
    id: 'preset-oru', keeper: 'oru', name: 'Long Watch',
    blurb: 'Trade behind Guards, refill with Rain Ledger and stabilize with the Roc.',
    cards: twice('N01 N05 N08 N11 N15 N21 N24 T03 T05 T07 T08 T10'),
  },
});

export const KEYWORDS = Object.freeze({
  guard: { name: 'Guard', text: 'Enemy minions must attack a Guard first. Spells and powers ignore it.' },
  surge: { name: 'Surge', text: 'Can attack a minion on the turn it is played.' },
  shell: { name: 'Shell', text: 'Prevents the next damage this minion would take, then breaks.' },
  arrival: { name: 'Arrival', text: 'Happens once when you play this card from your hand.' },
  lastLight: { name: 'Last Light', text: 'Happens once when this minion is destroyed.' },
});
