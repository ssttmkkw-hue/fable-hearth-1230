// Centralised UI copy.
import { CARDS, KEEPERS } from './cards.js';

export const T = {
  title: 'Windharbor Keepers',
  tagline: 'A duel at the storm gates',
  chooseKeeper: 'Choose your keeper',
  play: 'Play',
  vs: 'against',
  yourTurn: 'Your turn',
  oppTurn: "Opponent's turn",
  thinking: 'Opponent thinking',
  resolving: 'Resolving',
  chooseTarget: 'Choose a target',
  chooseSlot: 'Choose where to deploy',
  cancel: 'Cancel',
  endTurn: 'End Turn',
  close: 'Close',
  playCard: 'Play',
  ledger: 'Ledger',
  menu: 'Menu',
  soundOn: 'Sound on',
  soundOff: 'Sound off',
  speedNormal: 'Pace: normal',
  speedQuick: 'Pace: quick',
  whileAway: 'The match carried on while you were away. The ledger has the details.',
  concede: 'Concede',
  concedeAsk: 'Concede this duel? It counts as a loss.',
  leave: 'Leave to Home',
  leaveAsk: 'Leave this duel? Progress will be lost.',
  yes: 'Yes',
  no: 'Keep playing',
  rematch: 'Rematch',
  home: 'Home',
  review: 'Review ledger',
  victory: 'Victory',
  defeat: 'Defeat',
  draw: 'Draw',
  mulliganTitle: 'Opening hand',
  mulliganHint: 'Tap any cards you want to replace.',
  first: 'You go first.',
  second: 'You go second and receive a Reserve Bell: a free spell worth 1 extra mana for one turn.',
  keepAll: 'Keep all',
  replaceN: (n) => `Replace ${n}`,
  replaceMark: 'Replace',
  deck: 'Deck',
  hand: 'Hand',
  power: 'Power',
  spent: 'Used',
  minion: 'Minion',
  spell: 'Spell',
  generated: 'Generated',
  emptyLedger: 'Nothing has happened yet.',
  fatigueNext: (n) => `Fatigue ${n}`,
  fatigueLong: (n) => `Deck empty. The next draw deals ${n} damage.`,
  turnN: (n) => `Turn ${n}`,
  intent: (a, b) => `${a} attacks ${b}`,
  resultReason: {
    damage: { win: 'The enemy beacon went dark.', lose: 'Your beacon went dark.', draw: 'Both beacons went dark together.' },
    fatigue: { win: 'The enemy ran out of cards.', lose: 'Your deck ran dry.', draw: 'Both decks ran dry.' },
    concede: { win: 'The enemy conceded.', lose: 'You conceded.', draw: '' },
  },
  status: { ready: 'Ready to attack', sleeping: 'Resting until your next turn', attacked: 'Already attacked this turn' },

  // ---- table ----
  phase: { your: 'Your Turn', think: 'Opponent Thinking', resolve: 'Resolving', target: 'Choose Target', intent: 'Opponent Attacking', over: 'Duel Over' },
  yourHand: 'Your hand',
  handMeta: (n, mana) => `${n} ${n === 1 ? 'card' : 'cards'} · ${mana} mana`,
  pickerHint: 'Swipe to browse. Tap a card for details.',
  dropPlay: 'Release on the board to play',
  dropSlot: 'Release to deploy here',
  dropCancel: 'Release here to cancel',
  dragAim: 'Drag to a target',
  railHint: 'Hover or focus a card, minion or keeper to inspect it. Drag cards onto the board, or click for details.',
  keysHint: 'Keys: arrows move, Enter selects, Esc cancels, E ends the turn, I inspects, M mutes.',
  you: 'You',
  opp: 'Opponent',
  finalExchange: 'Final exchange',
  replacing: 'Replacing…',
  newCard: 'New',
  attackHint: { guard: 'Attack: a Guard must be hit first', surge: 'Surge: attack a minion', any: 'Attack: choose a target' },

  enemyTurn: 'Enemy turn',
  castHint: (name) => `${name}: click the board to play it`,
  deployHint: (name) => `${name}: click the board to deploy`,
  railHintDirect: 'Hover a card, minion or keeper to read it here. Click a glowing card to pick it up, then click the board or a target. Dragging works too.',
  manaSpent: (n) => `−${n} mana`,
  fatiguePop: (n) => `Fatigue ${n}`,
  dangerPop: 'In danger',
  deckFull: 'Deck complete',
  kwPop: { guard: 'Guard', surge: 'Surge', arrival: 'Arrival', lastLight: 'Last Light', shell: 'Shell', salvage: 'Salvage', salvageReady: 'Salvage ready', slipstream: 'Slipstream', slipReady: 'Slipstream ready', flotilla: 'Flotilla', flotReady: 'Flotilla ready', resound: 'Resound', vigil: 'Vigil', grit: 'Grit', sortie: 'Sortie' },
  flotOn: 'Flotilla is active: you have three or more minions in play, so this card gets its bonus.',
  flotOff: 'Flotilla is not active: you have fewer than three minions in play. The card still works without its bonus.',
  resNote: (n) => `Resound: ${n === 1 ? 'one of your minions' : n + ' of your minions'} will answer this spell when you play it.`,
  gritWarn: 'red tag: Grit pays',
  sortWarn: 'blue tag: Sortie pays',
  sortFree: 'Sortie pays',
  sortNote: 'Sortie: it pays each time it attacks and is still standing afterwards. A keeper does not hit back; a minion does.',
  gritNote: (hp) => `Grit: it pays each time it takes damage and lives. With ${hp} health, a blow of ${hp > 1 ? hp - 1 + ' or less' : 'any size is too much and nothing'} sets it off.`,
  vigOn: 'Vigil is lit: this minion has not attacked this turn. End the turn without attacking and it pays.',
  vigOff: 'Vigil is dark: this minion attacked this turn, so it pays nothing when the turn ends.',
  vigFoe: 'Vigil: it pays at the end of each enemy turn in which it does not attack.',
  vigEnd: (n) => `${n === 1 ? 'One Vigil minion' : n + ' Vigil minions'} will pay when you end the turn.`,
  resLabel: (n) => `${n === 1 ? 'One Resound minion' : n + ' Resound minions'} will answer it.`,
  flotLabel: { on: 'Flotilla active.', off: 'Flotilla not active.' },
  chain: (n) => `Chain \u00d7${n}`,
  slipOn: 'Slipstream is active: you played a spell this turn, so this card gets its bonus.',
  slipOff: 'Slipstream is not active: you have not played a spell this turn. The card still works without its bonus.',
  slipLabel: { on: 'Slipstream active.', off: 'Slipstream not active.' },
  combos: 'Combos',
  comboAdd: 'Add',
  comboNone: 'No two-card combinations found yet. Salvage, Slipstream, Flotilla, Resound, Vigil, Grit and Sortie cards are a good place to start.',
  salvageOn: 'Salvage is active: one of your minions died this turn, so this card gets its bonus.',
  salvageOff: 'Salvage is not active: none of your minions has died this turn. The card still works without its bonus.',
  salvageLabel: { on: 'Salvage active.', off: 'Salvage not active.' },
  tempPop: (n) => `+${n} this turn`,
  guardBlocks: 'Guard',

  // ---- first-game guidance ----
  tip: 'Tip',
  tips: {
    play: 'Glowing cards are affordable. Tap one to play it.',
    attack: 'Tap a glowing minion, then an enemy, to attack.',
    rest: 'New minions rest a turn before they can attack.',
    power: 'Your power costs 2 mana. Tap it, then a target.',
    guard: 'Guards (shield) must be attacked first.',
    end: 'Nothing left to do. End Turn passes play.',
  },
  howTo: 'How to play',
  howToShort: 'New here? How to play',
  howToSections: [
    ['Win the duel', 'Each keeper starts with 30 health. Bring the enemy keeper to zero and their beacon goes dark.'],
    ['Mana and cards', 'You gain one more mana crystal each turn, up to 10, and they refill every turn. Cards cost mana: the number in the top corner. Cards you can afford glow.'],
    ['Minions fight', 'Minions stay on the board. A new minion rests on the turn it arrives. From then on it may attack once per turn: an enemy minion (both deal their attack as damage) or the enemy keeper.'],
    ['Spells and your power', 'Spells happen once and are gone. Your keeper power costs 2 mana and can be used once on each of your turns.'],
    ['Running out', 'Your hand holds 10 cards. When your deck is empty, every draw hurts your keeper a little more than the last.'],
  ],
  howToKeywords: 'Keywords',
  howToControls: 'Controls',
  controls: [
    ['Touch', 'Tap a card to read it and play it, or drag it onto the board. Tap or drag a minion onto an enemy to attack. Hold a finger on any minion to inspect it.'],
    ['Mouse', 'On a wide screen, hover to read and click a glowing card to pick it up, then click the board or a target. Dragging works everywhere.'],
    ['Keys', 'Arrows move, Enter selects, Esc cancels, E ends the turn, I inspects, L opens the ledger, M mutes.'],
  ],
  tipsAgain: 'Show the tips again',
  tipsReset: 'Tips will show in your next duel.',
  gotIt: 'Got it',

  // ---- deck advice ----
  advice: 'Deck advice',
  styleOf: { aggro: 'Aggro', tempo: 'Tempo', control: 'Control', value: 'Value', mixed: 'Midrange' },
  styleWhy: {
    aggro: 'Cheap minions, wide boards and damage to the keeper. Win before the big cards matter.',
    tempo: 'Surge, Shell and cheap removal. Take good trades every turn and stay ahead on the board.',
    control: 'Guards, sweeps and big finishers. Survive first, win late.',
    value: 'Card draw, healing and minions that leave something behind. Outlast the other hand.',
    mixed: 'A bit of everything. Flexible, with no single plan to lean on.',
  },
  roleName: { early: 'Early minions', removal: 'Removal', sweep: 'Sweeps', draw: 'Card draw', guard: 'Guards', sustain: 'Healing and armor', burn: 'Keeper damage', wide: 'Summoners', salvage: 'Salvage cards', slipstream: 'Slipstream cards', cheapSpell: 'Cheap spells', flotilla: 'Flotilla cards', resound: 'Resound minions', vigil: 'Vigil minions', grit: 'Grit minions', sortie: 'Sortie minions' },
  avgCost: (n) => `Average cost ${n.toFixed(1)}`,
  adviceText: {
    tooFew: () => 'Add at least 10 cards and advice will appear here.',
    early: (n) => `Only ${n.n} minion${n.n === 1 ? '' : 's'} costing 2 or less. Your first turns may pass with nothing to play.`,
    heavy: (n) => `${n.n} cards cost 5 or more. They can clog your hand while the board is lost.`,
    bodies: (n) => `Only ${n.n} minions. Buffs, Guards and trades all need bodies on the board.`,
    answers: (n) => (n.n ? 'Only one card can remove an enemy minion. A big Guard will be hard to shift.' : 'Nothing here removes an enemy minion. A big Guard will be hard to shift.'),
    fuel: () => 'A cheap deck with no card draw empties its hand quickly.',
    guards: () => 'No Guards. Nothing stops the enemy row from hitting your keeper.',
    rally: () => 'Lots of small minions. A card that lifts the whole row turns them into a threat.',
    crowd: () => 'Row-wide bonuses need a crowd. Add minions that arrive in numbers.',
    tricks: () => 'Several cards need a friendly minion to target. Keep enough minions to use them.',
    shells: () => 'Shelled minions are the best place for permanent bonuses: the Shell protects the investment.',
    spill: (n) => `Kiln Spill deals 2 to every minion, yours included. A Last Light fires only when its minion is destroyed, so the Spill sets off your own ones that have 2 health or less left${n.small && n.small.length ? ` (${n.small.join(', ')})` : ''}. ${n.sturdy && n.sturdy.length ? `${n.sturdy.join(', ')} ${n.sturdy.length > 1 ? 'survive' : 'survives'} it at full health and must be damaged first.` : ''}`,
    spillSelf: () => 'Kiln Spill hits your own row too, and this list is full of small minions.',
    salvageFew: (n) => `${listAnd(n.names)} ${n.names.length > 1 ? 'pay' : 'pays'} off only after one of your minions has died in the same turn, and this list has few ways to arrange that (${n.n} card${n.n === 1 ? '' : 's'}). A Surge minion can attack a minion the turn it arrives; cheap minions and Wicklings are easy to trade away.`,
    salvagePlan: (n) => `Salvage plan: trade a minion first, then play ${listAnd(n.names, 'or')}.${n.surge.length ? ` ${listAnd(n.surge)} can attack a minion the turn ${n.surge.length > 1 ? 'they arrive' : 'it arrives'}, so the trade and the Salvage card fit in one turn.` : ''}${n.room ? ' Keep two slots free for the Wicklings from Quay Scavenger.' : ''}`,
    salvageAdd: () => 'This list trades small and Surge minions away most turns. Salvage cards pay you for that: play them after one of your minions has died this turn.',
    slipFew: (n) => `${listAnd(n.names)} ${n.names.length > 1 ? 'pay' : 'pays'} off only after you have played a spell in the same turn, and this list has few spells costing 2 or less (${n.n}). A cheap spell and the Slipstream card should fit in one turn.`,
    slipPlan: (n) => `Slipstream plan: play a spell first, then ${listAnd(n.names, 'or')}. ${listAnd(n.spells)} ${n.spells.length > 1 ? 'are' : 'is'} cheap enough to do both in one turn. Holding a cheap spell for that turn is often better than spending it early.`,
    slipAdd: () => 'This list plays many cheap spells. Slipstream cards pay you for that: play them after a spell in the same turn.',
    flotFew: (n) => `${listAnd(n.names)} ${n.names.length > 1 ? 'pay' : 'pays'} off only when you already have three minions in play, and this list has few cards that put several on the row at once (${n.n}). Summoners and cheap minions fill the row fastest.`,
    flotPlan: (n) => `Flotilla plan: get three minions down, then play ${listAnd(n.names, 'or')}. ${listAnd(n.makers)} ${n.makers.length > 1 ? 'fill' : 'fills'} the row quickly. Keep one slot free: a full row of five has no room for a Flotilla minion.`,
    resFew: (n) => `${listAnd(n.names)} ${n.names.length > 1 ? 'answer' : 'answers'} every spell you play while in play, and this list has few spells (${n.n}). Ten or more spells, most of them cheap, keep a Resound minion busy.`,
    resPlan: (n) => `Resound plan: get ${listAnd(n.names, 'or')} down first, then play spells; each one is answered. ${listAnd(n.spells)} ${n.spells.length > 1 ? 'are' : 'is'} cheap enough to chain two in a turn. This is the reverse of Slipstream, where the spell comes first.`,
    resAdd: () => 'This list plays many spells. A Resound minion answers every one of them: play it first and protect it.',
    vigThin: (n) => `${listAnd(n.names)} ${n.names.length > 1 ? 'pay' : 'pays'} only while standing still, and this list has few Guards (${n.n}) to stand behind. Without them the other side simply attacks the watchers.`,
    vigPlan: (n) => `Vigil plan: ${listAnd(n.names)} ${n.names.length > 1 ? 'pay' : 'pays'} at the end of every turn spent not attacking. Keep ${n.names.length > 1 ? 'them' : 'it'} behind ${listAnd(n.guards, 'or')} and let the other minions do the fighting.`,
    vigAdd: () => 'This list sits behind many Guards. Vigil minions pay you for waiting: every turn they do not attack, they give armor, cards or attack.',
    gritThin: (n) => `${listAnd(n.names)} ${n.names.length > 1 ? 'pay' : 'pays'} each time ${n.names.length > 1 ? 'they are' : 'it is'} hurt and ${n.names.length > 1 ? 'live' : 'lives'}, and this list has little (${n.n}) to add health, put it back or deal the blow yourself.`,
    gritPlan: (n) => `Grit plan: ${listAnd(n.names)} ${n.names.length > 1 ? 'pay' : 'pays'} for every blow survived. ${listAnd(n.tends)} ${n.tends.length > 1 ? 'keep' : 'keeps'} that going${n.spill ? '; Kiln Spill hurts your own row on purpose, so count health before you cast it' : ''}.`,
    gritAdd: () => 'This list already mends, toughens or hurts its own minions. Grit minions pay each time they take damage and live.',
    sortThin: (n) => `${listAnd(n.names)} ${n.names.length > 1 ? 'pay' : 'pays'} only when ${n.names.length > 1 ? 'they attack and come' : 'it attacks and comes'} back, and this list has little (${n.n}) to help with that: a Shell, extra health or a cheap spell to clear the way.`,
    sortPlan: (n) => `Sortie plan: ${listAnd(n.names)} ${n.names.length > 1 ? 'pay' : 'pays'} after every attack survived. ${listAnd(n.escorts)} ${n.escorts.length > 1 ? 'bring' : 'brings'} ${n.names.length > 1 ? 'them' : 'it'} back; attacking the keeper is always safe.`,
    sortAdd: () => 'This list attacks at once and protects its attackers. Sortie minions pay each time they attack and survive.',
    flotAdd: () => 'This list fills its row with summoned minions. Flotilla cards pay you for that: play them when three minions are already down.',
    reach: () => 'Expensive finishers need time. Add Guards or healing to reach them.',
    sound: () => 'No obvious gaps. Play a few duels and adjust from what you see.',
  },
  adviceKind: { warn: 'Watch out', tip: 'Idea', good: 'Good' },
  tryCards: 'Try',
  recipes: 'Recipes',
  recipesHint: 'Sample lists for other ways to play. Play one as it is, or copy it and make it yours.',
  recipe: 'Recipe',
  copyEdit: 'Copy and edit',

  // ---- opponent skill ----
  skill: 'Opponent skill',
  skills: {
    casual: ['Casual', 'Looks one step ahead and sometimes takes its second idea. A good first opponent.'],
    standard: ['Standard', 'Plans the whole turn and checks your reply on the board.'],
    expert: ['Expert', 'Plans deeper and plays each strong line forward against hands you might hold.'],
  },
  skillFair: 'Every level plays by your rules: same mana, same cards, no peeking at your hand.',
  skillLine: (name) => `${name} opponent`,

  // ---- challenges ----
  puzzles: 'Challenges',
  puzzlesIntro: 'Fixed positions, one turn, one goal. Same rules as a duel.',
  puzzlesDone: (n, of) => `${n} of ${of} solved`,
  puzzleN: (n) => `Challenge ${n}`,
  goal: 'Goal',
  goalKind: { win: 'Win this turn', end: 'Clear the board', survive: 'Survive' },
  levelStars: (n) => `Difficulty ${n} of 3`,
  solved: 'Solved',
  solvedLong: 'Well played.',
  notSolved: 'Not this time',
  failWhy: {
    win: 'The turn ended and the enemy keeper still stands.',
    end: 'The turn ended, but the goal was not met.',
    survive: 'Your beacon went dark.',
  },
  reset: 'Reset',
  resetLong: 'Reset challenge',
  hint: 'Hint',
  tryAgain: 'Try again',
  nextPuzzle: 'Next challenge',
  allPuzzles: 'All challenges',
  allSolved: 'Every challenge solved.',
  replay: 'Play again',
  puzzleEnd: 'End Turn',
  enemyReplies: 'The enemy replies',

  // ---- result ----
  record: (r) => `Record ${r.w}–${r.l}${r.d ? `–${r.d}` : ''}`,
  recordLong: (r) => `${r.w} won, ${r.l} lost${r.d ? `, ${r.d} drawn` : ''}`,
  statsTitle: 'The duel in numbers',
  stat: { face: 'Damage to keeper', kills: 'Minions destroyed', played: 'Cards played', mended: 'Health and armor gained', best: 'Biggest hit' },
  duration: (turns, time) => `${turns} turns · ${time}`,
  finalHealth: (a, b) => `Health ${a} to ${b}`,

  // ---- home, matchup, decks ----
  decks: 'Decks',
  yourDeck: 'Your deck',
  opponent: 'Opponent',
  against: 'Against',
  autoOpp: 'Automatic',
  autoOppHint: 'The opposing crew with its starter deck.',
  mirror: 'Mirror match',
  changeDeck: 'Change Deck',
  chooseDeck: 'Choose your deck',
  matchup: 'Matchup',
  start: 'Start duel',
  firstRule: 'A fair coin toss decides who goes first. The second keeper draws an extra card and gets a Reserve Bell, worth 1 extra mana for one turn.',
  starter: 'Starter',
  draft: 'Draft',
  ready: 'Ready',
  inUse: 'Selected',
  editDeck: 'Edit Deck',
  edit: 'Edit',
  editCopy: 'Edit a copy',
  duplicate: 'Duplicate',
  rename: 'Rename',
  del: 'Delete',
  newDeck: 'New Deck',
  back: 'Back',
  save: 'Save',
  saved: 'Saved',
  saveDraft: 'Save draft',
  playDeck: 'Play this deck',
  discard: 'Discard changes',
  keepEditing: 'Keep editing',
  discardAsk: 'Discard your unsaved changes to this deck?',
  deleteAsk: (name) => `Delete "${name}"? This cannot be undone.`,
  pickKeeper: 'Pick a keeper for the new deck',
  crewRule: (k) => `${k.name} decks use Harbor commons and ${k.crewName} cards. A deck is exactly 24 cards with at most 2 copies of each.`,
  crewLocked: (k, other) => `${other} cards belong to the other keeper and cannot join a ${k.name} deck.`,
  changeKeeper: 'Change keeper',
  keeperLoses: (n, crew) => `Switching keeper removes ${n} ${crew} card${n === 1 ? '' : 's'} from this deck:`,
  keeperSwitch: (name) => `Switch to ${name}`,
  renameTitle: 'Deck name',
  search: 'Search name, keyword or text',
  filters: 'Filters',
  clearAll: 'Clear all',
  results: (n) => `${n} card${n === 1 ? '' : 's'}`,
  noResults: 'No cards match.',
  noResultsHint: 'Try fewer filters or a shorter search.',
  noResultsLocked: 'The other crew is hidden by default. Use the crew filter to browse it.',
  groupMana: 'Mana', groupSource: 'Crew', groupType: 'Type', groupKw: 'Keyword',
  common: 'Harbor commons',
  locked: 'Other crew',
  inDeck: (n) => `In deck: ${n} of 2`,
  add: 'Add',
  replaceCard: 'Replace a card',
  replaceWith: (def) => `Choose one copy to take out. ${def.name} (${def.cost}) goes in and the deck stays at 24.`,
  replaceOut: 'take out',
  replaced: (out, into) => `${out} out, ${into} in.`,
  remove: 'Remove',
  deckCount: (n) => `Deck ${n}/24`,
  minionsSpells: (m, s) => `${m} minion${m === 1 ? '' : 's'} · ${s} spell${s === 1 ? '' : 's'}`,
  needMore: (n) => `Add ${n} more card${n === 1 ? '' : 's'} to play this deck.`,
  tooMany: (n) => `Remove ${n} card${n === 1 ? '' : 's'}: a deck is exactly 24.`,
  deckLegal: 'Legal deck. Ready to play.',
  deckInvalid: 'This deck has cards it cannot use. Open it in the editor to fix it.',
  emptyDeck: 'No cards yet. Tap + on a card to add it.',
  curve: 'Mana curve',
  savedToast: (name) => `Saved "${name}".`,
  savedDraftToast: (name, n) => `Saved "${name}" as a draft. ${n} more to play.`,
  deselected: 'That deck is no longer playable, so a starter is selected instead.',
  deckLimit: 'The shelf is full. Delete a deck first.',
  storeCorrupt: 'Saved decks could not be read. Both starters were restored.',
  storeRepaired: 'Some saved decks were damaged and have been repaired.',
  storeBlocked: 'This browser is blocking storage. Changes will last only until you close this page.',
  dismiss: 'Dismiss',
  unsaved: 'Unsaved',
  copyOf: 'A copy of a starter. Starters themselves never change.',
};

/** "A", "A and B", "A, B and C". */
function listAnd(a, word = 'and') { return a.length < 3 ? a.join(` ${word} `) : `${a.slice(0, -1).join(', ')} ${word} ${a[a.length - 1]}`; }
export const ADD_REASONS = {
  full: 'The deck already has 24 cards.',
  copies: 'You already have 2 copies. That is the limit.',
  crew: 'This card belongs to the other crew.',
  generated: 'Generated cards cannot be collected.',
};
export const KW_LABEL = { guard: 'Guard', surge: 'Surge', shell: 'Shell', arrival: 'Arrival', lastLight: 'Last Light', salvage: 'Salvage', slipstream: 'Slipstream', flotilla: 'Flotilla', resound: 'Resound', vigil: 'Vigil', grit: 'Grit', sortie: 'Sortie' };

const REASONS = {
  mana: 'Not enough mana.',
  boardFull: 'Your row is full (5 minions).',
  noTarget: 'No legal target right now.',
  noDamaged: 'Nothing friendly is damaged.',
  notYourTurn: 'Wait for your turn.',
  attacked: 'This minion already attacked.',
  sleeping: 'Minions rest on the turn they arrive.',
  noAttack: 'This minion has no attack.',
  surgeNoMinion: 'Surge can only attack minions this turn, and there are none.',
  surgeHero: 'Surge can only attack minions on the turn it is played.',
  guard: 'A Guard is in the way. Attack a Guard first.',
  badTarget: 'Not a legal target.',
  powerUsed: 'Your power is already used this turn.',
  gameOver: 'The duel is over.',
  badSlot: 'Not a valid slot.',
};
export const reasonText = (code) => REASONS[code] || 'That is not possible right now.';

/** Turn a rule event into a public ledger line, or null. `me` is the local seat. */
export function describe(ev, me, nameOf) {
  const who = (pl) => (pl === me ? 'You' : 'Opponent');
  const whose = (pl) => (pl === me ? 'your' : 'enemy');
  const card = (id) => CARDS[id].name;
  const hitText = (h) => {
    const n = nameOf(h.id);
    if (h.shell) return `${n}'s Shell breaks`;
    if (h.armor && h.n) return `${n} takes ${h.n} (${h.armor} absorbed by armor)`;
    if (h.armor) return `${n}'s armor absorbs ${h.armor}`;
    return `${n} takes ${h.n}`;
  };
  switch (ev.t) {
    case 'begin': return `${who(ev.first)} ${ev.first === me ? 'go' : 'goes'} first.`;
    case 'mulligan': return `${who(ev.pl)} replaced ${ev.count} card${ev.count === 1 ? '' : 's'}.`;
    case 'turn': return null;
    case 'draw': return ev.pl === me ? `You draw ${card(ev.card)}.` : 'Opponent draws a card.';
    case 'burn': return `${who(ev.pl)} overdraw${ev.pl === me ? '' : 's'}: ${card(ev.card)} burns.`;
    case 'fatigue': return `${who(ev.pl)} ${ev.pl === me ? 'have' : 'has'} no cards: fatigue deals ${ev.n}. ${ev.hits.filter(Boolean).map(hitText).join('. ')}.`;
    case 'play': {
      const d = CARDS[ev.card];
      const t = ev.target ? ` on ${nameOf(ev.target)}` : '';
      return `${who(ev.pl)} play${ev.pl === me ? '' : 's'} ${d.name}${t}.${d.text && ev.pl !== me ? ' (' + d.text + ')' : ''}`;
    }
    case 'power': return `${who(ev.pl)} use${ev.pl === me ? '' : 's'} ${KEEPERS[ev.snap.players[ev.pl].keeper].power.name} on ${nameOf(ev.target)}.`;
    case 'attack': return `${nameOf(ev.src)} attacks ${nameOf(ev.target)}.`;
    case 'damage': return ev.hits.map(hitText).join('. ') + '.';
    case 'heal': return ev.n > 0 ? `${nameOf(ev.id)} restores ${ev.n} health.` : `${nameOf(ev.id)} is already at full health.`;
    case 'armor': return `${who(ev.pl)} gain${ev.pl === me ? '' : 's'} ${ev.n} armor.`;
    case 'summon': return ev.ids.length
      ? `${who(ev.pl)} summon${ev.pl === me ? '' : 's'} ${ev.ids.length} Wickling${ev.ids.length === 1 ? '' : 's'}${ev.lost ? ` (${ev.lost} lost: row full)` : ''}.`
      : 'No room: the Wicklings vanish.';
    case 'buff': return `${ev.ids.map(nameOf).join(', ')} get${ev.ids.length === 1 ? 's' : ''} +${ev.atk}${ev.hp ? '/+' + ev.hp : ' attack'}${ev.temp ? ' this turn' : ''}.`;
    case 'grant': return `${ev.ids.map(nameOf).join(', ')} gain${ev.ids.length === 1 ? 's' : ''} ${ev.kw.map((k) => k[0].toUpperCase() + k.slice(1)).join(' and ')}.`;
    case 'mana': return `${who(ev.pl)} gain${ev.pl === me ? '' : 's'} ${ev.n} bonus mana this turn.`;
    case 'deaths': return `${ev.cards.map((c, i) => `${whose(ev.pls[i])} ${card(c)}`).join(', ')} destroyed.`.replace(/^./, (c) => c.toUpperCase());
    case 'trigger': return `Last Light: ${card(ev.card)}.`;
    case 'salvage': return `Salvage: ${card(ev.card)} gets its bonus (${whose(ev.pl) === 'your' ? 'one of your minions' : 'an enemy minion'} died this turn).`;
    case 'slipstream': return `Slipstream: ${card(ev.card)} gets its bonus (${ev.pl === me ? 'you' : 'the opponent'} played a spell earlier this turn).`;
    case 'resound': return `Resound: ${card(ev.card)} answers ${card(ev.by)}.`;
    case 'grit': return `Grit: ${card(ev.card)} took damage and is still standing.`;
    case 'sortie': return `Sortie: ${card(ev.card)} attacked and is still standing.`;
    case 'vigil': return `Vigil: ${card(ev.card)} did not attack this turn and keeps its watch.`;
    case 'flotilla': return `Flotilla: ${card(ev.card)} gets its bonus (${ev.pl === me ? 'you' : 'the opponent'} already had three or more minions in play).`;
    case 'endTurn': return `${who(ev.pl)} end${ev.pl === me ? '' : 's'} the turn.`;
    case 'over': return ev.winner === 'draw' ? 'The duel ends in a draw.' : `${who(ev.winner)} win${ev.winner === me ? '' : 's'} the duel.`;
    default: return null;
  }
}
