// Deck advice: what a list is trying to do and what it is missing. No DOM, no storage.
// Everything is derived from the card definitions, so a changed card changes the advice.
import { CARDS, KEEPERS } from './cards.js';

const ops = (def) => [...(def.spell || []), ...(def.arrival || []), ...(def.lastLight || []), ...(def.salvage || [])];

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
export const ROLE_KEYS = Object.freeze(['early', 'removal', 'sweep', 'draw', 'guard', 'sustain', 'burn', 'wide', 'rally', 'trick', 'surge', 'shell', 'lastLight', 'big', 'salvage', 'trader']);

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
  if (c('big') >= 4 && c('sustain') + c('guard') < 3) note('tip', 'reach', { cards: want(crew === 'tide' ? ['T03', 'T06', 'N15'] : ['N10', 'N15']) });
  if (!out.notes.some((n) => n.kind === 'warn')) note('good', 'sound');
  return out;
}
