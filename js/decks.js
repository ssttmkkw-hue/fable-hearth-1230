// Deck model, validation and storage. No DOM: the storage object is injected so
// node tests can drive corrupt data and blocked writes.
import { CARDS, COLLECTIBLE, KEEPERS, PRESETS, RECIPES, STYLES } from './cards.js';

export const DECKS_KEY = 'windharbor.decks.v1';
export const SETTINGS_KEY = 'windharbor.settings.v1';
export const BACKUP_KEY = 'windharbor.decks.v1.unreadable';
export const DECK_SIZE = 24, MAX_COPIES = 2, NAME_MAX = 28, MAX_DECKS = 40;
export const BUCKETS = ['0', '1', '2', '3', '4', '5', '6', '7+'];
export const AUTO = 'auto';

const byCostName = (a, b) => CARDS[a].cost - CARDS[b].cost || CARDS[a].name.localeCompare(CARDS[b].name);
export const SORTED = Object.freeze([...COLLECTIBLE].sort(byCostName));
export const bucketOf = (cost) => Math.min(cost, 7);

function toCounts(list) {
  const c = {};
  for (const id of list) c[id] = (c[id] || 0) + 1;
  return c;
}
/** The two immutable starters in storage shape. Always rebuilt from card data, never read from disk. */
export function presetDecks() {
  return Object.values(PRESETS).map((p) => ({ id: p.id, name: p.name, keeper: p.keeper, cards: toCounts(p.cards), preset: true, blurb: p.blurb, style: STYLES[p.id] }));
}
/** The sample lists, in the same shape. Immutable like the starters: editing one opens a copy. */
export function recipeDecks() {
  return Object.values(RECIPES).map((p) => ({ id: p.id, name: p.name, keeper: p.keeper, cards: toCounts(p.cards), preset: true, recipe: true, blurb: p.blurb, style: p.style }));
}
export const isPresetId = (id) => Object.prototype.hasOwnProperty.call(PRESETS, id) || Object.prototype.hasOwnProperty.call(RECIPES, id);

export const countCards = (deck) => Object.values(deck.cards).reduce((n, c) => n + c, 0);
/** Card IDs with duplicates, cost then name. */
export function expand(deck) {
  return Object.keys(deck.cards).sort(byCostName).flatMap((id) => Array(deck.cards[id]).fill(id));
}
export function histogram(deck) {
  const buckets = Array(8).fill(0);
  let minions = 0, spells = 0;
  for (const [id, n] of Object.entries(deck.cards)) {
    const d = CARDS[id];
    if (!d) continue;
    buckets[bucketOf(d.cost)] += n;
    if (d.type === 'minion') minions += n; else spells += n;
  }
  return { buckets, minions, spells, total: minions + spells };
}
export const allowedIn = (cardId, keeperId) => {
  const d = CARDS[cardId], k = KEEPERS[keeperId];
  return !!d && !!k && !d.generated && (d.crew === 'common' || d.crew === k.crew);
};

/** Problems that stop a deck from starting a match. `codes` are stable for tests and copy. */
export function deckProblems(deck) {
  const codes = [];
  if (!deck || !KEEPERS[deck.keeper] || !deck.cards || typeof deck.cards !== 'object') return { valid: false, total: 0, missing: DECK_SIZE, codes: ['malformed'] };
  let total = 0;
  for (const [id, n] of Object.entries(deck.cards)) {
    if (!CARDS[id] || CARDS[id].generated) { codes.push('unknown'); continue; }
    if (!Number.isInteger(n) || n < 1) { codes.push('count'); continue; }
    if (n > MAX_COPIES) codes.push('copies');
    if (!allowedIn(id, deck.keeper)) codes.push('crew');
    total += n;
  }
  if (total < DECK_SIZE) codes.push('short');
  if (total > DECK_SIZE) codes.push('long');
  return { valid: codes.length === 0, total, missing: DECK_SIZE - total, codes: [...new Set(codes)] };
}
export const isValid = (deck) => deckProblems(deck).valid;

/** Can one more copy go in? Reason codes: full, copies, crew, generated. */
export function canAdd(deck, cardId) {
  const d = CARDS[cardId];
  if (!d || d.generated) return { ok: false, reason: 'generated' };
  if (!allowedIn(cardId, deck.keeper)) return { ok: false, reason: 'crew' };
  if ((deck.cards[cardId] || 0) >= MAX_COPIES) return { ok: false, reason: 'copies' };
  if (countCards(deck) >= DECK_SIZE) return { ok: false, reason: 'full' };
  return { ok: true };
}
export function addCard(deck, cardId) {
  const r = canAdd(deck, cardId);
  if (r.ok) deck.cards[cardId] = (deck.cards[cardId] || 0) + 1;
  return r;
}
/**
 * Could this card go in if one other card came out? True only for a deck that is already full:
 * every other rule (generated, crew, copies) is the same one canAdd applies.
 */
export function canReplace(deck, cardId) {
  const d = CARDS[cardId];
  if (!d || d.generated) return { ok: false, reason: 'generated' };
  if (!allowedIn(cardId, deck.keeper)) return { ok: false, reason: 'crew' };
  if ((deck.cards[cardId] || 0) >= MAX_COPIES) return { ok: false, reason: 'copies' };
  if (countCards(deck) < DECK_SIZE) return { ok: false, reason: 'room' };
  return { ok: true };
}
/** Take one copy of outId out and put one copy of inId in, or change nothing at all. */
export function replaceCard(deck, outId, inId) {
  const r = canReplace(deck, inId);
  if (!r.ok) return r;
  if (outId === inId || !Object.hasOwn(deck.cards, outId) || !(deck.cards[outId] > 0)) return { ok: false, reason: 'swap' };
  removeCard(deck, outId);
  deck.cards[inId] = (deck.cards[inId] || 0) + 1;
  return { ok: true };
}
export function removeCard(deck, cardId) {
  if (!deck.cards[cardId]) return false;
  if (--deck.cards[cardId] <= 0) delete deck.cards[cardId];
  return true;
}
/** Cards a keeper change would strip, as [id, count]. */
export function invalidatedBy(deck, keeperId) {
  return Object.entries(deck.cards).filter(([id]) => !allowedIn(id, keeperId)).sort((a, b) => byCostName(a[0], b[0]));
}

export function cleanName(raw, fallback = 'New deck') {
  if (typeof raw !== 'string') return fallback;
  const t = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
  return t || fallback;
}
export function uniqueName(base, decks) {
  const names = new Set(decks.map((d) => d.name.toLowerCase()));
  const stem = cleanName(base).replace(/ copy( \d+)?$/i, '').slice(0, NAME_MAX - 8).trim();
  let name = `${stem} copy`, n = 2;
  while (names.has(name.toLowerCase())) name = `${stem} copy ${n++}`;
  return name;
}
let idSalt = 0;
export function newId(taken = new Set()) {
  let id;
  do { id = 'd' + Date.now().toString(36) + (idSalt++).toString(36) + Math.floor(Math.random() * 1296).toString(36); } while (taken.has(id));
  return id;
}
export const copyDeck = (d) => ({ id: d.id, name: d.name, keeper: d.keeper, cards: { ...d.cards } });
export const sameDeck = (a, b) => a.name === b.name && a.keeper === b.keeper
  && Object.keys(a.cards).length === Object.keys(b.cards).length && Object.keys(a.cards).every((k) => a.cards[k] === b.cards[k]);

/** Repair one stored deck. Returns null when nothing recoverable is left. `fixed` reports any change. */
export function sanitizeDeck(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !KEEPERS[raw.keeper]) return null;
  if (!raw.cards || typeof raw.cards !== 'object' || Array.isArray(raw.cards)) return null;
  let fixed = false;
  const cards = {};
  for (const id of Object.keys(raw.cards).sort(byCostNameSafe)) {
    const n = raw.cards[id];
    if (!allowedIn(id, raw.keeper) || !Number.isInteger(n) || n < 1) { fixed = true; continue; }
    cards[id] = Math.min(n, MAX_COPIES);
    if (n > MAX_COPIES) fixed = true;
  }
  // Overflow can only come from edited storage: trim from the expensive end to a legal size.
  let over = Object.values(cards).reduce((a, b) => a + b, 0) - DECK_SIZE;
  for (const id of Object.keys(cards).reverse()) {
    while (over > 0 && cards[id]) { cards[id]--; over--; fixed = true; }
    if (!cards[id]) delete cards[id];
  }
  const name = cleanName(raw.name, 'Recovered deck');
  if (name !== raw.name) fixed = true;
  const id = typeof raw.id === 'string' && /^[\w-]{1,40}$/.test(raw.id) ? raw.id : '';
  if (!id) fixed = true;
  return { deck: { id, name, keeper: raw.keeper, cards }, fixed };
}
function byCostNameSafe(a, b) { return CARDS[a] && CARDS[b] ? byCostName(a, b) : 0; }

/**
 * Parse stored text into a usable library. Never throws.
 * warning: null | 'corrupt' (nothing usable) | 'repaired' (some decks fixed or dropped).
 */
export function parseLibrary(text) {
  const out = { decks: [], selection: { deck: 'preset-iva', opponent: AUTO }, warning: null };
  if (text == null || text === '') return out;
  let data;
  try { data = JSON.parse(text); } catch { out.warning = 'corrupt'; return out; }
  if (!data || typeof data !== 'object' || Array.isArray(data) || data.version !== 1 || !Array.isArray(data.decks)) { out.warning = 'corrupt'; return out; }
  const taken = new Set([...Object.keys(PRESETS), ...Object.keys(RECIPES)]);
  for (const raw of data.decks.slice(0, MAX_DECKS * 2)) {
    const r = sanitizeDeck(raw);
    if (!r || out.decks.length >= MAX_DECKS) { out.warning = 'repaired'; continue; }
    if (r.fixed) out.warning = 'repaired';
    if (!r.deck.id || taken.has(r.deck.id)) { r.deck.id = newId(taken); out.warning = 'repaired'; }
    taken.add(r.deck.id);
    out.decks.push(r.deck);
  }
  const sel = data.selection;
  if (sel && typeof sel === 'object') {
    if (typeof sel.deck === 'string') out.selection.deck = sel.deck;
    if (typeof sel.opponent === 'string') out.selection.opponent = sel.opponent;
  }
  return out;
}

/** Steps of the first-game guidance. `done` ends it for good. */
export const COACH_KEYS = Object.freeze(['play', 'attack', 'rest', 'power', 'guard', 'end', 'done']);
/** Opponent skill levels (the search settings live in ai.js). */
export const SKILLS = Object.freeze(['casual', 'standard', 'expert']);
export function parseSettings(text) {
  const out = { muted: false, quick: false, coach: {}, record: { w: 0, l: 0, d: 0 }, level: 'standard', puzzles: {} };
  try {
    const v = JSON.parse(text || '{}');
    if (v && typeof v === 'object') {
      out.muted = v.muted === true; out.quick = v.quick === true;
      if (KEEPERS[v.keeper]) out.legacyKeeper = v.keeper;
      // first-game tips already learned, and the running tally of finished duels
      if (v.coach && typeof v.coach === 'object') for (const k of COACH_KEYS) if (v.coach[k] === true) out.coach[k] = true;
      if (v.record && typeof v.record === 'object') for (const k of ['w', 'l', 'd']) { const n = v.record[k]; if (Number.isInteger(n) && n > 0) out.record[k] = Math.min(n, 99999); }
      if (SKILLS.includes(v.level)) out.level = v.level;
      // solved challenges, by id; unknown ids are harmless and simply never shown
      if (v.puzzles && typeof v.puzzles === 'object' && !Array.isArray(v.puzzles)) {
        for (const k of Object.keys(v.puzzles).slice(0, 64)) if (v.puzzles[k] === true && /^[a-z0-9-]{1,40}$/.test(k)) out.puzzles[k] = true;
      }
    }
  } catch { /* defaults */ }
  return out;
}

/**
 * The live library: presets plus saved decks, a validated selection, and persistence that
 * degrades to memory-only when the browser refuses reads or writes.
 */
export function createLibrary(storage) {
  const lib = { saved: [], selection: { deck: 'preset-iva', opponent: AUTO }, settings: { muted: false, quick: false, coach: {}, record: { w: 0, l: 0, d: 0 }, level: 'standard', puzzles: {} }, warning: null, persistent: true };
  const read = (key) => { try { return storage.getItem(key); } catch { lib.persistent = false; return null; } };
  const write = (key, value) => {
    try { storage.setItem(key, value); lib.persistent = true; return true; } catch { lib.persistent = false; return false; }
  };

  lib.all = () => [...presetDecks(), ...lib.saved];
  lib.recipes = recipeDecks;
  /** Everything that can be chosen for a duel: starters, recipes, then saved decks. */
  lib.catalog = () => [...presetDecks(), ...recipeDecks(), ...lib.saved];
  lib.get = (id) => lib.catalog().find((d) => d.id === id) || null;
  /** Resolve the selection to real, legal decks. A stale or illegal choice falls back to a starter. */
  lib.fixSelection = () => {
    const before = JSON.stringify(lib.selection);
    const mine = lib.get(lib.selection.deck);
    if (!mine || !isValid(mine)) lib.selection.deck = mine && KEEPERS[mine.keeper] ? 'preset-' + mine.keeper : 'preset-iva';
    if (lib.selection.opponent !== AUTO) {
      const opp = lib.get(lib.selection.opponent);
      if (!opp || !isValid(opp)) lib.selection.opponent = AUTO;
    }
    return before !== JSON.stringify(lib.selection);
  };
  lib.playerDeck = () => lib.get(lib.selection.deck);
  /** Automatic means the opposing crew's starter. */
  lib.opponentDeck = () => (lib.selection.opponent === AUTO
    ? lib.get(lib.playerDeck().keeper === 'iva' ? 'preset-oru' : 'preset-iva')
    : lib.get(lib.selection.opponent));

  lib.save = () => write(DECKS_KEY, JSON.stringify({ version: 1, decks: lib.saved.map(copyDeck), selection: { ...lib.selection } }));
  lib.saveSettings = () => write(SETTINGS_KEY, JSON.stringify({ muted: !!lib.settings.muted, quick: !!lib.settings.quick, coach: { ...lib.settings.coach }, record: { ...lib.settings.record }, level: SKILLS.includes(lib.settings.level) ? lib.settings.level : 'standard', puzzles: { ...lib.settings.puzzles } }));

  lib.select = (deckId, opponent) => {
    if (deckId) lib.selection.deck = deckId;
    if (opponent) lib.selection.opponent = opponent;
    lib.fixSelection();
    return lib.save();
  };
  /** Insert or replace a saved deck. Presets are never written. */
  lib.put = (deck) => {
    const d = copyDeck(deck);
    d.name = cleanName(d.name);
    if (!d.id || isPresetId(d.id)) d.id = newId(new Set(lib.catalog().map((x) => x.id)));
    const i = lib.saved.findIndex((x) => x.id === d.id);
    if (i >= 0) lib.saved[i] = d; else lib.saved.push(d);
    lib.fixSelection();
    lib.save();
    return d;
  };
  lib.remove = (id) => {
    const i = lib.saved.findIndex((x) => x.id === id);
    if (i < 0) return false;
    if (lib.selection.deck === id) lib.selection.deck = 'preset-' + lib.saved[i].keeper;
    lib.saved.splice(i, 1);
    lib.fixSelection();
    lib.save();
    return true;
  };
  lib.duplicate = (id) => {
    const src = lib.get(id);
    if (!src || lib.saved.length >= MAX_DECKS) return null;
    return lib.put({ id: '', name: uniqueName(src.name, lib.catalog()), keeper: src.keeper, cards: { ...src.cards } });
  };
  lib.rename = (id, name) => {
    const d = lib.saved.find((x) => x.id === id);
    if (!d) return false;
    d.name = cleanName(name, d.name);
    lib.save();
    return true;
  };

  // ---- load ----
  const text = read(DECKS_KEY);
  const parsed = parseLibrary(text);
  lib.saved = parsed.decks;
  lib.selection = parsed.selection;
  lib.warning = parsed.warning;
  const settings = parseSettings(read(SETTINGS_KEY));
  lib.settings.muted = settings.muted;
  lib.settings.quick = settings.quick;
  lib.settings.coach = settings.coach;
  lib.settings.record = settings.record;
  lib.settings.level = settings.level;
  lib.settings.puzzles = settings.puzzles;
  const legacy = text == null && !!settings.legacyKeeper; // round-one keeper choice
  if (legacy) lib.selection.deck = 'preset-' + settings.legacyKeeper;
  if (!lib.persistent) lib.warning = 'blocked';
  const moved = lib.fixSelection();
  if (parsed.warning === 'corrupt') write(BACKUP_KEY, String(text).slice(0, 20000)); // keep the unreadable text for manual rescue
  if (parsed.warning || moved || legacy) lib.save();
  return lib;
}

// ---------- collection search ----------
const KW_WORDS = { guard: 'guard', surge: 'surge', shell: 'shell', arrival: 'arrival', lastLight: 'last light', salvage: 'salvage', slipstream: 'slipstream', flotilla: 'flotilla', resound: 'resound', vigil: 'vigil', grit: 'grit', sortie: 'sortie' };
export function keywordsOf(def) {
  const k = [...def.kw];
  if (def.arrival) k.push('arrival');
  if (def.lastLight) k.push('lastLight');
  if (def.salvage) k.push('salvage');
  if (def.slipstream) k.push('slipstream');
  if (def.flotilla) k.push('flotilla');
  if (def.resound) k.push('resound');
  if (def.vigil) k.push('vigil');
  if (def.grit) k.push('grit');
  if (def.sortie) k.push('sortie');
  return k;
}
const hay = (def) => `${def.name} ${def.text} ${keywordsOf(def).map((k) => KW_WORDS[k]).join(' ')} ${def.type} ${def.crew === 'common' ? 'harbor common' : def.crew}`.toLowerCase();

/**
 * Filter the collection. Groups combine with AND; choices inside a group with OR.
 * f = { q, mana: number[] (bucket 1..7), source: ('common'|'kiln'|'tide')[], type: ('minion'|'spell')[], kw: string[] }
 * With no source chosen, only cards the keeper may use are listed.
 */
export function filterCards(f, keeperId) {
  const words = (f.q || '').toLowerCase().split(/\s+/).filter(Boolean);
  return SORTED.filter((id) => {
    const d = CARDS[id];
    if (f.source && f.source.length ? !f.source.includes(d.crew) : !allowedIn(id, keeperId)) return false;
    if (f.mana && f.mana.length && !f.mana.includes(bucketOf(d.cost))) return false;
    if (f.type && f.type.length && !f.type.includes(d.type)) return false;
    if (f.kw && f.kw.length && !keywordsOf(d).some((k) => f.kw.includes(k))) return false;
    const h = hay(d);
    return words.every((w) => h.includes(w));
  });
}
