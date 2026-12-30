// Deck advice: what a list is trying to do and what it is missing. No DOM, no storage.
// Everything is derived from the card definitions, so a changed card changes the advice.
import { CARDS, KEEPERS } from './cards.js';

const ops = (def) => [...(def.spell || []), ...(def.arrival || []), ...(def.lastLight || []), ...(def.salvage || []), ...(def.slipstream || []), ...(def.flotilla || []), ...(def.resound || []), ...(def.vigil || []), ...(def.grit || []), ...(def.sortie || [])];

/** Role tags for one design. A card can hold several. */
export function rolesOf(def) {
  const r = new Set(), all = ops(def);
  const dmg = all.filter((o) => o.op === 'damage');
  if (def.type === 'minion' && def.cost <= 2) r.add('early');
  if (def.type === 'minion' && def.cost >= 6) r.add('big');
  if (def.kw.includes('guard')) r.add('guard');
  if (def.kw.includes('surge')) r.add('surge');
  if (def.kw.includes('shell')) r.add('shell');
  if (def.lastLight) r.add('lastLight');
  if (def.salvage) r.add('salvage');
  if (def.slipstream) r.add('slipstream');
  if (def.flotilla) r.add('flotilla');
  if (def.resound) r.add('resound');
  if (def.vigil) r.add('vigil');
  if (def.grit) r.add('grit');
  if (def.sortie) r.add('sortie');
  // a spell cheap enough to play before a Slipstream card in the same turn
  if (def.type === 'spell' && def.cost <= 2) r.add('cheapSpell');
  // easy to lose on purpose the turn a Salvage card is played: attacks at once, costs little, or arrives in numbers
  if (def.type === 'minion' && (def.kw.includes('surge') || def.cost <= 2)) r.add('trader');
  if (dmg.some((o) => o.who === 'allEnemyMinions' || o.who === 'allMinions')) r.add('sweep');
  // a spell or Arrival that can pick off a minion of the player's choosing
  if (def.target && (def.target === 'enemyMinion' || def.target === 'enemyChar') && dmg.some((o) => o.who === 'target')) r.add('removal');
  if (dmg.some((o) => o.who === 'enemyHero') || (def.target === 'enemyChar' && dmg.some((o) => o.who === 'target'))) r.add('burn');
  if (all.some((o) => o.op === 'draw')) r.add('draw');
  if (all.some((o) => o.op === 'heal' || o.op === 'armor')) r.add('sustain');
  if (all.some((o) => o.op === 'summon')) r.add('wide');
  if (all.some((o) => (o.op === 'tempAtk' || o.op === 'buff') && o.who !== 'target')) r.add('rally');
  if (all.some((o) => (o.op === 'tempAtk' || o.op === 'buff' || o.op === 'grant') && o.who === 'target')) r.add('trick');
  return r;
}
export const ROLE_KEYS = Object.freeze(['early', 'removal', 'sweep', 'draw', 'guard', 'sustain', 'burn', 'wide', 'rally', 'trick', 'surge', 'shell', 'lastLight', 'big', 'salvage', 'trader', 'slipstream', 'cheapSpell', 'flotilla', 'resound', 'vigil', 'grit', 'sortie']);

export const STYLE_KEYS = Object.freeze(['aggro', 'tempo', 'control', 'value', 'mixed']);

/**
 * Read a deck (storage shape: {keeper, cards:{id:count}}). Works on drafts: counts are scaled to
 * a full list before they are compared with the thresholds, and advice waits for 10 cards.
 * Returns { total, avg, minions, spells, counts, style, scores, notes:[{kind, code, n?, cards?}] }.
 * `kind` is 'warn' (likely to lose games), 'tip' (a synergy or a gap) or 'good'.
 */
export function analyze(deck, size = 24) {
  const counts = Object.fromEntries(ROLE_KEYS.map((k) => [k, 0]));
  let total = 0, cost = 0, minions = 0, spells = 0, late = 0, cheap = 0;
  const has = (id) => (deck.cards && deck.cards[id]) || 0;
  for (const [id, n] of Object.entries(deck.cards || {})) {
    const def = CARDS[id];
    if (!def || def.generated || !Number.isInteger(n) || n < 1) continue;
    total += n; cost += def.cost * n;
    if (def.type === 'minion') minions += n; else spells += n;
    if (def.cost >= 5) late += n;
    if (def.cost <= 2) cheap += n;
    for (const r of rolesOf(def)) counts[r] += n;
  }
  const avg = total ? cost / total : 0;
  const out = { total, avg, minions, spells, counts, style: 'mixed', scores: {}, notes: [] };
  if (total < 10) { out.notes.push({ kind: 'tip', code: 'tooFew' }); return out; }
  // scale a draft up to a full list so half-built decks are judged by their proportions
  const k = size / total, c = (key) => counts[key] * k;

  const scores = {
    aggro: c('early') * 0.9 + c('burn') * 0.8 + c('wide') * 0.9 + c('rally') * 1.3 - c('big') * 1.2 - c('guard') * 0.5 + (3 - avg) * 5,
    tempo: c('surge') * 1.5 + c('removal') * 0.8 + c('shell') * 1.1 + c('trick') * 1.1 - c('big') * 0.4 - c('wide') * 0.5 + (3 - avg) * 1.5,
    control: c('guard') * 1.0 + c('sweep') * 1.6 + c('removal') * 0.7 + c('big') * 1.4 + c('sustain') * 0.5 + (avg - 3) * 5,
    value: c('draw') * 1.3 + c('lastLight') * 1.0 + c('sustain') * 0.9 + c('wide') * 0.4 - c('surge') * 0.5 - c('burn') * 0.4,
  };
  out.scores = scores;
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  out.style = ranked[0][1] - ranked[1][1] >= 1.5 ? ranked[0][0] : 'mixed';
  out.second = ranked[1][0];

  const note = (kind, code, extra = {}) => out.notes.push({ kind, code, ...extra });
  const crew = KEEPERS[deck.keeper] ? KEEPERS[deck.keeper].crew : 'kiln';
  const want = (ids) => ids.filter((id) => CARDS[id] && (CARDS[id].crew === 'common' || CARDS[id].crew === crew) && has(id) < 2);
  // --- warnings: the list is likely to stumble ---
  if (c('early') < 4) note('warn', 'early', { n: counts.early, cards: want(['N05', 'N06', 'N07', crew === 'kiln' ? 'K03' : 'T03']) });
  if (late * k > 9) note('warn', 'heavy', { n: late });
  if (minions * k < 11) note('warn', 'bodies', { n: minions });
  if (c('removal') + c('sweep') < 2) note('warn', 'answers', { n: counts.removal + counts.sweep, cards: want(['N08', 'N17', crew === 'kiln' ? 'K04' : 'T11']) });
  // --- gaps and synergies ---
  if (c('draw') < 1 && avg < 2.7) note('tip', 'fuel', { cards: want(['N11', 'N13', crew === 'kiln' ? 'K10' : 'T05']) });
  if (c('guard') < 1 && out.style !== 'aggro') note('tip', 'guards', { cards: want(['N10', 'N15', crew === 'tide' ? 'T03' : 'N01']) });
  if (c('wide') >= 4 && c('rally') < 2) note('tip', 'rally', { cards: want(crew === 'kiln' ? ['K07', 'K10', 'N22'] : ['N22']) });
  if (c('rally') >= 3 && c('wide') + c('early') < 7) note('tip', 'crowd', { cards: want(['N03', 'N07', crew === 'kiln' ? 'K05' : 'N20']) });
  if (c('trick') >= 4 && minions * k < 13) note('tip', 'tricks');
  if (c('shell') >= 5 && c('trick') < 2) note('tip', 'shells', { cards: want(crew === 'tide' ? ['T09', 'N04', 'T04'] : ['N04', 'K02']) });
  if (crew === 'kiln' && has('K08') && c('lastLight') >= 4) {
    // the Spill deals 2: only Last Lights that die to it fire, so say which ones do at full health
    const mine = Object.keys(deck.cards).filter((id) => has(id) && CARDS[id] && CARDS[id].lastLight).sort();
    note('good', 'spill', { small: mine.filter((id) => CARDS[id].hp <= 2).map((id) => CARDS[id].name), sturdy: mine.filter((id) => CARDS[id].hp > 2).map((id) => CARDS[id].name) });
  }
  if (crew === 'kiln' && has('K08') && c('early') + c('wide') >= 10) note('warn', 'spillSelf');
  // --- Salvage: the bonus needs a friendly death earlier in the same turn ---
  const names = (ids) => ids.map((id) => CARDS[id].name);
  const mine = Object.keys(deck.cards).filter((id) => has(id) && CARDS[id] && !CARDS[id].generated).sort();
  const payoffs = mine.filter((id) => CARDS[id].salvage);
  if (payoffs.length) {
    // summoners that are not themselves waiting on Salvage also supply bodies to trade
    const makers = mine.filter((id) => !CARDS[id].salvage && !rolesOf(CARDS[id]).has('trader') && rolesOf(CARDS[id]).has('wide')).reduce((n, id) => n + has(id), 0);
    const enablers = counts.trader + makers;
    if (enablers * k < 7) note('tip', 'salvageFew', { n: enablers, names: names(payoffs), cards: want(['N02', 'N12', crew === 'kiln' ? 'K06' : 'T07', 'N09']) });
    else note('good', 'salvagePlan', { names: names(payoffs), surge: names(mine.filter((id) => CARDS[id].kw.includes('surge'))), room: payoffs.includes('N25') });
  } else if (c('surge') >= 4 && c('trader') >= 9) note('tip', 'salvageAdd', { cards: want(['N25', crew === 'kiln' ? 'K13' : 'T13']) });
  // --- Slipstream: the bonus needs a spell played earlier in the same turn ---
  const slips = mine.filter((id) => CARDS[id].slipstream);
  if (slips.length) {
    const cheap = mine.filter((id) => rolesOf(CARDS[id]).has('cheapSpell'));
    if (counts.cheapSpell * k < 6) note('tip', 'slipFew', { n: counts.cheapSpell, names: names(slips), cards: want(crew === 'kiln' ? ['K02', 'K04', 'N03', 'K13'] : ['N03', 'T05', 'N04', 'T04']) });
    else note('good', 'slipPlan', { names: names(slips), spells: names(cheap) });
  } else if (c('cheapSpell') >= 6) note('tip', 'slipAdd', { cards: want(['N26', crew === 'kiln' ? 'K14' : 'T14']) });
  // --- Flotilla: the bonus needs three minions already in play ---
  const flots = mine.filter((id) => CARDS[id].flotilla);
  // cards that put two or more bodies down by themselves (a Last Light that summons does not count: it replaces a body)
  const fills = (id) => [...(CARDS[id].spell || []), ...(CARDS[id].arrival || [])].some((o) => o.op === 'summon');
  const makers = mine.filter((id) => !CARDS[id].flotilla && fills(id));
  const makerN = makers.reduce((n, id) => n + has(id), 0);
  if (flots.length) {
    if (makerN * k < 5) note('tip', 'flotFew', { n: makerN, names: names(flots), cards: want(['N03', 'N07', crew === 'kiln' ? 'K05' : 'N20']) });
    else note('good', 'flotPlan', { names: names(flots), makers: names(makers) });
  } else if (makerN * k >= 7) note('tip', 'flotAdd', { cards: want(['N27', crew === 'kiln' ? 'K15' : 'T15']) });
  // --- Resound: the minion answers every spell played while it is in play ---
  const res = mine.filter((id) => CARDS[id].resound);
  if (res.length) {
    const cheapSp = mine.filter((id) => rolesOf(CARDS[id]).has('cheapSpell'));
    if (spells * k < 8) note('tip', 'resFew', { n: spells, names: names(res), cards: want(crew === 'kiln' ? ['K02', 'K04', 'N03', 'K05'] : ['N03', 'T05', 'N04', 'T02']) });
    else note('good', 'resPlan', { names: names(res), spells: names(cheapSp) });
  } else if (spells * k >= 10) note('tip', 'resAdd', { cards: want(['N28', crew === 'kiln' ? 'K16' : 'T16']) });
  // --- Vigil: pays at the end of each turn the minion spends not attacking, so it wants Guards in front ---
  const vig = mine.filter((id) => CARDS[id].vigil);
  if (vig.length) {
    const guards = mine.filter((id) => CARDS[id].kw.includes('guard'));
    if (c('guard') < 5) note('tip', 'vigThin', { n: counts.guard, names: names(vig), cards: want(crew === 'tide' ? ['T03', 'N10', 'N15'] : ['N01', 'N10', 'N15']) });
    else note('good', 'vigPlan', { names: names(vig), guards: names(guards.slice(0, 3)) });
  } else if (c('guard') >= 8) note('tip', 'vigAdd', { cards: want(['N29', crew === 'kiln' ? 'K17' : 'T17']) });
  // --- Grit: pays each time the minion is hurt and lives, so it wants health put back or a blow you choose yourself ---
  const grits = mine.filter((id) => CARDS[id].grit);
  const tends = mine.filter((id) => (CARDS[id].spell || CARDS[id].arrival || []).some((o) => (o.op === 'damage' && o.who === 'allMinions') || (o.op === 'heal' && o.who === 'target') || (o.op === 'buff' && o.who === 'target' && o.hp > 0)));
  const tending = tends.reduce((n, id) => n + has(id), 0);
  if (grits.length) {
    if (tending * k < 2) note('tip', 'gritThin', { n: tending, names: names(grits), cards: want(crew === 'tide' ? ['T02', 'N04', 'T09'] : ['K08', 'N04']) });
    else note('good', 'gritPlan', { names: names(grits), tends: names(tends), spill: tends.includes('K08') });
  } else if (tending * k >= 4) note('tip', 'gritAdd', { cards: want(['N30', crew === 'kiln' ? 'K18' : 'T18']) });
  // --- Sortie: pays each time the minion attacks and comes back, so it wants a Shell, more health or a cleared path ---
  const sorts = mine.filter((id) => CARDS[id].sortie);
  const escorts = mine.filter((id) => !CARDS[id].sortie && (CARDS[id].spell || CARDS[id].arrival || []).some((o) => o.who === 'target' && ((o.op === 'grant' && o.kw.includes('shell')) || (o.op === 'buff' && o.hp > 0) || o.op === 'heal' || (o.op === 'damage' && CARDS[id].type === 'spell' && CARDS[id].cost <= 2))));
  const escorting = escorts.reduce((n, id) => n + has(id), 0);
  if (sorts.length) {
    if (escorting * k < 4) note('tip', 'sortThin', { n: escorting, names: names(sorts), cards: want(crew === 'tide' ? ['T04', 'N04', 'T09'] : ['N04', 'K04', 'N08']) });
    else note('good', 'sortPlan', { names: names(sorts), escorts: names(escorts) });
  } else if (c('surge') >= 6 && escorting * k >= 4) note('tip', 'sortAdd', { cards: want(['N31', crew === 'kiln' ? 'K19' : 'T19']) });
  if (c('big') >= 4 && c('sustain') + c('guard') < 3) note('tip', 'reach', { cards: want(crew === 'tide' ? ['T03', 'T06', 'N15'] : ['N10', 'N15']) });
  if (!out.notes.some((n) => n.kind === 'warn')) note('good', 'sound');
  return out;
}

// ---------- combos ----------
// Pairs worth pointing out, first card played first. `text` says what happens and under which
// condition; the mana total is added from the definitions. Pairs not listed here are still found
// from the definitions (any cheap spell before a Slipstream card, any Surge minion before a Salvage
// card) and get a plainer sentence.
const COMBOS = Object.freeze([
  { a: 'N03', b: 'T14', text: 'Summon two Wicklings, then the Conductor gives them and the rest of your row +1/+1. Needs three free slots.' },
  { a: 'K02', b: 'K14', text: 'Buff a friendly attacker by 3 for the turn, and the Soloist then deals 2 to the enemy keeper. Needs a minion already on your row.' },
  { a: 'K13', b: 'K14', text: 'Remove a small enemy minion, then the Soloist deals 2 to the enemy keeper. If one of your minions died earlier this turn, the Net also draws.' },
  { a: 'K04', b: 'K14', text: 'Tongs for 2 and the Soloist for 2 more: 4 damage to the enemy keeper from hand, or clear a blocker first.' },
  { a: 'K04', b: 'N26', text: 'Clear a small blocker or hit the keeper for 2, then the Skiff lands with a Shell.' },
  { a: 'T05', b: 'N26', text: 'Gain 3 armor and draw a card, then the Skiff lands with a Shell.' },
  { a: 'T04', b: 'T14', text: 'Shell and Guard on a key minion, then the Conductor gives your other minions +1/+1. Needs a minion already on your row.' },
  { a: 'N04', b: 'T14', text: 'Chalk a survivor to +1/+2, then the Conductor adds +1/+1 to it and every other minion you have.' },
  { a: 'T05', b: 'T14', text: 'Armor and a card first, then the Conductor gives your other minions +1/+1. Worth it with two or more minions out.' },
  { a: 'N03', b: 'K14', text: 'Two Wicklings, then the Soloist deals 2 to the enemy keeper.' },
  { a: 'N03', b: 'N26', text: 'Two Wicklings, then the Skiff lands with a Shell.' },
  { a: 'N02', b: 'T13', text: 'If the Finch dies in a trade (Surge lets it attack a minion at once), the Keeper arrives as a 5/6 Guard.' },
  { a: 'N02', b: 'N25', text: 'If the Finch dies in a trade, the Scavenger brings two Wicklings. Keep three slots free.' },
  { a: 'N02', b: 'K13', text: 'If the Finch dies in a trade, Cinder Net deals its 2 damage and draws a card.' },
  { a: 'N12', b: 'T13', text: 'If the Skater dies attacking a minion the turn it arrives, the Keeper lands as a 5/6 Guard.' },
  { a: 'N12', b: 'N25', text: 'If the Skater dies attacking a minion the turn it arrives, the Scavenger brings two Wicklings.' },
  { a: 'K05', b: 'K15', text: 'Three Wicklings on any row make a Flotilla: the Drummer then deals 1 to every enemy minion. Needs four free slots.' },
  { a: 'K05', b: 'N27', text: 'Three Wicklings, then the Runner draws a card. Needs four free slots.' },
  { a: 'N03', b: 'N27', text: 'Two Wicklings beside a minion you already have make three: the Runner then draws a card.' },
  { a: 'N03', b: 'T15', text: 'Two Wicklings beside a minion you already have make three: the Cantor then gives all of them a Shell.' },
  { a: 'N03', b: 'K15', text: 'Two Wicklings beside a minion you already have make three: the Drummer then deals 1 to every enemy minion.' },
  { a: 'N20', b: 'T15', text: 'Night Ferry and its two Wicklings one turn, the Cantor the next: every one of them gains a Shell.', turns: 2 },
  { a: 'T15', b: 'N22', text: 'Shell the row with the Cantor, then the Muster makes the shelled minions +2/+2 for good.', turns: 2 },
  { a: 'K16', b: 'K04', text: 'Chorister first, then Tongs: 2 from the spell and 1 from her answer. Every later spell adds 1 more.' },
  { a: 'K16', b: 'K02', text: 'Chorister first, then Quick Temper on an attacker: +3 attack for the turn and 1 damage to the enemy keeper from her answer.' },
  { a: 'N28', b: 'N04', text: 'Crab first, then Chalk on it: +1/+2 from the spell and +1/+1 from its own answer, a 3/6 for three mana.' },
  { a: 'T16', b: 'N03', text: 'Piper first, then the Basket: two Wicklings from the spell and a third from her answer. Needs three free slots.' },
  { a: 'T16', b: 'T05', text: 'Piper first, then Rain Ledger: 3 armor, a card and a Wickling.' },
  { a: 'N28', b: 'T05', text: 'Crab first, then Rain Ledger: 3 armor, a card and +1/+1 on the Crab for good.' },
  { a: 'T16', b: 'T15', text: 'Each spell after the Piper adds a Wickling; once three minions are down the Cantor gives them all a Shell.', turns: 2 },
  { a: 'K17', b: 'K02', text: 'Let the Salamander bank two turns of +2 attack, then Quick Temper: an 8-attack swing from a three-mana minion.', turns: 3 },
  { a: 'N10', b: 'K17', text: 'Anchor Pup one turn, the Salamander behind it the next: attacks must go through the Guard while it grows.', turns: 2 },
  { a: 'N10', b: 'N29', text: 'Anchor Pup in front, the Heron behind: 2 armor at the end of every turn the Heron is left alone.', turns: 2 },
  { a: 'T03', b: 'T17', text: 'Locksmith first, then the Scribe behind the Guard: it draws the turn it lands and again every turn it does not attack.', turns: 2 },
  { a: 'T17', b: 'T04', text: 'Glass Buoy on the Scribe: a shelled Guard that never needs to attack and draws every turn.', turns: 2 },
  { a: 'K18', b: 'K08', text: 'Boar one turn, Kiln Spill the next: the Spill clears the small minions and the Boar, hurt but standing, deals 2 to the enemy hero.', turns: 2 },
  { a: 'N30', b: 'K08', text: 'Urchin first, then Kiln Spill: it lives on 2 health and comes out with 3 attack while the small minions die.', turns: 2 },
  { a: 'N30', b: 'N04', text: 'Chalk on the Urchin: a 2/6 that gains +2 attack from every blow it lives through.', turns: 2 },
  { a: 'T18', b: 'T02', text: 'The Tortoise draws each time it is hurt and lives; Mending Mist puts 4 health back so it can be hurt again.', turns: 2 },
  { a: 'T18', b: 'T09', text: 'Mason gives the Tortoise +1/+2: a 3/8 Guard that draws whenever something attacks into it.', turns: 2 },
  { a: 'T19', b: 'T04', text: 'Lancer one turn, Glass Buoy on it the next: it attacks behind the Shell, survives, and its Sortie puts the Shell straight back on.', turns: 2 },
  { a: 'T19', b: 'N04', text: 'Chalk on the Lancer: a 4/5 that comes back from most trades, and each time it does it has a Shell for the next one.', turns: 2 },
  { a: 'T19', b: 'T09', text: 'Mason gives the Lancer +1/+2: it survives the trade, and its Sortie hands it a Shell for the one after.', turns: 2 },
  { a: 'N31', b: 'T04', text: 'Glass Buoy on the Marten: it attacks behind the Shell, comes back unhurt and draws a card.', turns: 2 },
  { a: 'N31', b: 'N04', text: 'Chalk on the Marten: a 3/6 that survives most trades and draws a card each time it does.', turns: 2 },
  { a: 'K04', b: 'K19', text: 'Tongs clear a small Guard so the Raider can attack the keeper next turn: nothing hits back, and its Sortie deals 1 to every enemy minion.', turns: 2 },
  { a: 'K19', b: 'N04', text: 'Chalk on the Raider: a 4/6 that wins its trade, comes back and deals 1 to every enemy minion.', turns: 2 },
  { a: 'K05', b: 'K10', text: 'Three Wicklings one turn, the Gong the next: +2 attack each and a card. They cannot attack the turn they arrive, so this takes two turns.', turns: 2 },
  { a: 'N03', b: 'N22', text: 'Two Wicklings, then the Muster makes every minion you have +2/+2 for good.' },
  { a: 'N04', b: 'N06', text: 'Play the Runner one turn and Chalk it the next: a 3/3 that still has its Shell.', turns: 2 },
]);
const NUM = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const bonusText = (def, key) => { const m = new RegExp(key + ': ([^.]*\\.)').exec(def.text); return m ? m[1] : ''; };

/**
 * Concrete pairs for the editor's Combos section. Returns up to `max` entries
 * { have, ids: [first, second], cost, mana, text, add? }: `have` pairs are both in the list;
 * otherwise `add` is the one card to bring in (allowed for the keeper, under two copies, never generated).
 */
export function combos(deck, max = 3) {
  const has = (id) => (deck.cards && deck.cards[id]) || 0;
  const crew = KEEPERS[deck.keeper] ? KEEPERS[deck.keeper].crew : 'kiln';
  const ok = (id) => CARDS[id] && !CARDS[id].generated && (CARDS[id].crew === 'common' || CARDS[id].crew === crew);
  const all = Object.keys(CARDS).filter(ok).sort();
  const pairs = COMBOS.filter((c) => ok(c.a) && ok(c.b)).map((c) => ({ ...c }));
  const listed = new Set(pairs.map((c) => c.a + c.b));
  // derived from the definitions: every cheap spell enables every Slipstream card, every Surge minion every Salvage card
  for (const b of all) {
    const d = CARDS[b];
    for (const a of all) {
      if (a === b || listed.has(a + b)) continue;
      const e = CARDS[a];
      if (d.slipstream && e.type === 'spell' && e.cost <= 2) pairs.push({ a, b, text: `Play ${e.name} first and ${d.name} gets its Slipstream bonus: ${bonusText(d, 'Slipstream')}${e.target ? ` ${e.name} needs a legal target.` : ''}` });
      else if (e.resound && d.type === 'spell' && d.cost <= 2) pairs.push({ a, b, text: `${e.name} first, then ${d.name}: the spell is answered by its Resound: ${bonusText(e, 'Resound')}${d.target ? ` ${d.name} needs a legal target.` : ''}` });
      else if (d.flotilla && e.type === 'spell' && (e.spell || []).some((o) => o.op === 'summon')) pairs.push({ a, b, text: `${e.name} fills the row first and ${d.name} gets its Flotilla bonus: ${bonusText(d, 'Flotilla')}` });
      else if (d.salvage && e.type === 'minion' && e.kw.includes('surge')) pairs.push({ a, b, text: `If ${e.name} dies attacking a minion the turn it arrives, ${d.name} gets its Salvage bonus: ${bonusText(d, 'Salvage')}` });
    }
  }
  const out = [], used = new Map();
  const push = (c, have, add) => {
    const cost = CARDS[c.a].cost + CARDS[c.b].cost;
    out.push({ have, ids: [c.a, c.b], cost, mana: `${NUM[cost] || cost} mana${c.turns ? ' over two turns' : ''}.`, text: c.text, ...(add ? { add } : {}) });
    for (const id of [c.a, c.b]) used.set(id, (used.get(id) || 0) + 1);
  };
  const present = pairs.filter((c) => has(c.a) && has(c.b));
  // first pass: a different payoff in every line; second pass fills what is left
  for (const fresh of [true, false]) for (const c of present) {
    if (out.length >= max) break;
    if (out.some((o) => o.ids[0] === c.a && o.ids[1] === c.b)) continue;
    if (fresh && (used.has(c.b) || used.has(c.a))) continue;
    push(c, true);
  }
  // a conditional card with nothing in the list to switch it on comes first among the suggestions
  const lonely = (c) => (has(c.b) && !present.some((x) => x.b === c.b) ? 0 : has(c.b) ? 1 : 2);
  const missing = pairs.filter((c) => !!has(c.a) !== !!has(c.b)).sort((x, y) => lonely(x) - lonely(y));
  const suggested = new Set();
  for (const c of missing) {
    if (out.length >= max) break;
    const add = has(c.a) ? c.b : c.a, kept = has(c.a) ? c.a : c.b;
    if (suggested.has(add) || suggested.has(kept) || (lonely(c) > 0 && used.has(kept))) continue;
    suggested.add(add); suggested.add(kept);
    push(c, false, add);
  }
  return out;
}
