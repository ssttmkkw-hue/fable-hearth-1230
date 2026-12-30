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
};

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
    case 'endTurn': return `${who(ev.pl)} end${ev.pl === me ? '' : 's'} the turn.`;
    case 'over': return ev.winner === 'draw' ? 'The duel ends in a draw.' : `${who(ev.winner)} win${ev.winner === me ? '' : 's'} the duel.`;
    default: return null;
  }
}
