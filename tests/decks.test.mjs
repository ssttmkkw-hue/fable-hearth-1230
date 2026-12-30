// Deck rules, collection filters and storage recovery. Storage is a plain in-memory stand-in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, PRESETS } from '../js/cards.js';
import { createMatch } from '../js/engine.js';
import * as D from '../js/decks.js';

const eq = assert.equal;
function memory(initial = {}, { failWrites = false, failReads = false } = {}) {
  const m = { data: { ...initial }, writes: 0, failWrites, failReads };
  m.getItem = (k) => { if (m.failReads) throw new Error('blocked'); return k in m.data ? m.data[k] : null; };
  m.setItem = (k, v) => { if (m.failWrites) throw new Error('quota'); m.writes++; m.data[k] = String(v); };
  return m;
}
const stored = (m) => JSON.parse(m.data[D.DECKS_KEY]);
const blank = (keeper = 'iva') => ({ id: '', name: 'Test', keeper, cards: {} });

test('presets: 24 cards, two of each, legal, with the expected curves', () => {
  const [iva, oru] = D.presetDecks();
  for (const d of [iva, oru]) {
    assert.deepEqual(D.deckProblems(d), { valid: true, total: 24, missing: 0, codes: [] });
    assert.ok(Object.values(d.cards).every((n) => n === 2));
    eq(D.expand(d).length, 24);
  }
  assert.deepEqual(D.histogram(iva), { buckets: [0, 4, 6, 4, 6, 2, 2, 0], minions: 16, spells: 8, total: 24 });
  assert.deepEqual(D.histogram(oru), { buckets: [0, 2, 8, 4, 4, 2, 2, 2], minions: 18, spells: 6, total: 24 });
  // expand is sorted by cost then name and feeds the engine directly
  const costs = D.expand(iva).map((id) => CARDS[id].cost);
  assert.deepEqual(costs, [...costs].sort((a, b) => a - b));
  const s = createMatch({ seed: 3, decks: [iva, oru].map((d) => ({ keeper: d.keeper, name: d.name, cards: D.expand(d) })) });
  eq(s.players[0].deck.length + s.players[0].hand.length, 24);
});

test('building: copy limit, 24-card limit, crew restriction, generated cards', () => {
  const d = blank('iva');
  assert.ok(D.addCard(d, 'N05').ok); assert.ok(D.addCard(d, 'N05').ok);
  assert.deepEqual(D.addCard(d, 'N05'), { ok: false, reason: 'copies' });
  eq(d.cards.N05, 2);
  assert.deepEqual(D.canAdd(d, 'T01'), { ok: false, reason: 'crew' });
  assert.deepEqual(D.canAdd(d, 'WICK'), { ok: false, reason: 'generated' });
  assert.deepEqual(D.canAdd(d, 'BELL'), { ok: false, reason: 'generated' });
  assert.deepEqual(D.canAdd(d, 'nope'), { ok: false, reason: 'generated' });
  assert.ok(D.canAdd(d, 'K01').ok);
  for (const id of D.SORTED) { if (D.countCards(d) >= 24) break; D.addCard(d, id); D.addCard(d, id); }
  eq(D.countCards(d), 24);
  assert.ok(D.isValid(d));
  const next = D.SORTED.find((id) => !d.cards[id] && D.allowedIn(id, 'iva'));
  assert.deepEqual(D.canAdd(d, next), { ok: false, reason: 'full' });
  eq(D.countCards(d), 24);
  assert.ok(D.removeCard(d, 'N05')); eq(d.cards.N05, 1);
  assert.ok(D.removeCard(d, 'N05')); eq('N05' in d.cards, false);
  eq(D.removeCard(d, 'N05'), false);
  assert.deepEqual(D.deckProblems(d).codes, ['short']); eq(D.deckProblems(d).missing, 2);
});

test('validation reports every kind of illegal list', () => {
  const codes = (cards, keeper = 'iva') => D.deckProblems({ keeper, cards }).codes;
  assert.deepEqual(codes({ N05: 3 }), ['copies', 'short']);
  assert.deepEqual(codes({ T01: 1 }), ['crew', 'short']);
  assert.deepEqual(codes({ ZZZ: 2 }), ['unknown', 'short']);
  assert.deepEqual(codes({ WICK: 2 }), ['unknown', 'short']);
  assert.deepEqual(codes({ N05: 1.5 }), ['count', 'short']);
  assert.deepEqual(codes({ N05: -1 }), ['count', 'short']);
  const long = Object.fromEntries(D.SORTED.filter((id) => D.allowedIn(id, 'oru')).slice(0, 13).map((id) => [id, 2]));
  assert.deepEqual(codes(long, 'oru'), ['long']);
  eq(D.deckProblems(null).valid, false);
  eq(D.deckProblems({ keeper: 'zed', cards: {} }).codes[0], 'malformed');
});

test('keeper change lists exactly the crew cards that would be removed', () => {
  const iva = D.presetDecks()[0];
  const lost = D.invalidatedBy(iva, 'oru');
  assert.deepEqual(lost.map(([id]) => id).sort(), ['K01', 'K03', 'K04', 'K05', 'K06', 'K07', 'K09', 'K10', 'K11', 'K12']);
  assert.ok(lost.every(([, n]) => n === 2));
  eq(D.invalidatedBy(iva, 'iva').length, 0);
});

test('names: trimmed, control characters removed, length capped, markup kept as plain text', () => {
  eq(D.cleanName('  My\n deck\t '), 'My deck');
  eq(D.cleanName(''), 'New deck'); eq(D.cleanName(42), 'New deck'); eq(D.cleanName('   ', 'X'), 'X');
  eq(D.cleanName('x'.repeat(80)).length, D.NAME_MAX);
  eq(D.cleanName('<img src=x onerror=1>'), '<img src=x onerror=1>');
  const decks = [{ name: 'Festival Rush' }, { name: 'Festival Rush copy' }];
  eq(D.uniqueName('Festival Rush', decks), 'Festival Rush copy 2');
  eq(D.uniqueName('Festival Rush copy', decks), 'Festival Rush copy 2');
  assert.ok(D.uniqueName('A very long deck name that is long', []).length <= D.NAME_MAX);
});

test('filters: search covers name, keyword and rules text; groups AND, choices OR; sorted by cost then name', () => {
  const f = (o, k = 'iva') => D.filterCards({ q: '', mana: [], source: [], type: [], kw: [], ...o }, k);
  eq(f({}).length, 46); eq(f({}, 'oru').length, 46);
  assert.ok(f({}).every((id) => CARDS[id].crew !== 'tide'));
  const costs = f({}).map((id) => CARDS[id].cost);
  assert.deepEqual(costs, [...costs].sort((a, b) => a - b));
  assert.deepEqual(f({ mana: [1] }).map((id) => CARDS[id].name), ['Brasswing Finch', 'Coalfoot Kit', 'Knotmouse', 'Quick Temper', "Sailmaker's Chalk", 'Wick Basket']);
  assert.deepEqual(f({ q: 'KNOT' }), ['N01']);
  assert.deepEqual(f({ q: 'last light' }).sort(), ['K01', 'K11', 'N09', 'N16']);
  assert.deepEqual(f({ q: 'wickling' }).sort(), ['K05', 'N03', 'N07', 'N16', 'N20', 'N25']);
  assert.deepEqual(f({ q: 'draw one', type: ['spell'] }), ['K13', 'K10']);
  assert.deepEqual(f({ kw: ['guard'], mana: [7] }), ['N23']);
  assert.deepEqual(f({ kw: ['guard', 'shell'], mana: [2] }), ['N06']);
  assert.deepEqual(f({ source: ['kiln'], type: ['spell'] }), ['K02', 'K13', 'K04', 'K05', 'K08', 'K10', 'K12']);
  eq(f({ source: ['tide'] }).length, 17);            // other crew can be browsed when asked for
  eq(f({ source: ['common', 'kiln'] }).length, 46);
  assert.deepEqual(f({ kw: ['salvage'] }), ['K13', 'N25']); assert.deepEqual(f({ q: 'salvage' }, 'oru'), ['N25', 'T13']);
  eq(f({ mana: [7], type: ['spell'] }).length, 0);
  eq(f({ q: 'zzz' }).length, 0);
  eq(f({ mana: [7] }).length, 2);                      // 7+ bucket holds the 7 and the 8
});

test('storage: first run has both presets, selection defaults, nothing written until needed', () => {
  const m = memory();
  const lib = D.createLibrary(m);
  eq(lib.all().length, 2); eq(lib.warning, null); eq(lib.persistent, true);
  assert.deepEqual(lib.selection, { deck: 'preset-iva', opponent: 'auto' });
  eq(lib.opponentDeck().id, 'preset-oru');
  eq(m.writes, 0);
  lib.select('preset-oru');
  eq(lib.opponentDeck().id, 'preset-iva');
  eq(D.createLibrary(m).selection.deck, 'preset-oru');
});

test('storage: save, edit, rename, duplicate, delete and selection survive a reload', () => {
  const m = memory();
  let lib = D.createLibrary(m);
  const draft = lib.put({ id: '', name: 'Half built', keeper: 'oru', cards: { T01: 2, N05: 1 } });
  assert.ok(draft.id && !D.isPresetId(draft.id));
  const full = lib.put({ id: '', name: 'Mine', keeper: 'iva', cards: { ...D.presetDecks()[0].cards } });
  lib.select(full.id, 'preset-iva');                      // explicit mirror opponent
  lib = D.createLibrary(m);
  eq(lib.saved.length, 2); eq(lib.selection.deck, full.id); eq(lib.selection.opponent, 'preset-iva');
  eq(lib.playerDeck().name, 'Mine'); eq(lib.opponentDeck().keeper, 'iva');
  eq(D.isValid(lib.get(draft.id)), false); eq(D.deckProblems(lib.get(draft.id)).missing, 21);
  // selecting a draft is refused: selection falls back to that keeper's starter
  lib.select(draft.id); eq(lib.selection.deck, 'preset-oru');
  lib.select(full.id);
  // edit in place
  const edit = D.copyDeck(lib.get(full.id)); D.removeCard(edit, 'K12'); lib.put(edit);
  eq(lib.saved.length, 2); eq(lib.selection.deck, 'preset-iva', 'a selected deck that becomes a draft is deselected');
  lib.rename(draft.id, '  Renamed  ');
  const dup = lib.duplicate('preset-oru');
  eq(dup.name, 'Long Watch copy'); assert.deepEqual(dup.cards, D.presetDecks()[1].cards);
  lib.select(dup.id);
  lib.remove(full.id);
  lib = D.createLibrary(m);
  assert.deepEqual(lib.saved.map((d) => d.name), ['Renamed', 'Long Watch copy']);
  eq(lib.selection.deck, dup.id);
  lib.remove(dup.id);
  eq(lib.selection.deck, 'preset-oru');
  eq(D.createLibrary(m).selection.deck, 'preset-oru');
  eq(lib.remove('preset-iva'), false); eq(lib.rename('preset-iva', 'x'), false);
  eq(lib.all().filter((d) => d.preset).length, 2);
});

test('storage: presets are never read from disk and cannot be overwritten', () => {
  const m = memory({ [D.DECKS_KEY]: JSON.stringify({ version: 1, decks: [{ id: 'preset-iva', name: 'Hacked', keeper: 'iva', cards: { N05: 2 } }], selection: { deck: 'preset-iva', opponent: 'auto' } }) });
  const lib = D.createLibrary(m);
  eq(lib.get('preset-iva').name, PRESETS['preset-iva'].name);
  eq(D.countCards(lib.get('preset-iva')), 24);
  eq(lib.saved.length, 1); assert.notEqual(lib.saved[0].id, 'preset-iva'); eq(lib.warning, 'repaired');
  const put = lib.put({ id: 'preset-oru', name: 'Sneaky', keeper: 'oru', cards: {} });
  assert.notEqual(put.id, 'preset-oru'); eq(lib.get('preset-oru').name, 'Long Watch');
});

test('storage: corrupt text recovers presets, keeps a backup and warns', () => {
  for (const bad of ['{not json', '[]', '"x"', 'null', '{"version":2,"decks":[]}', '{"version":1,"decks":{}}']) {
    const m = memory({ [D.DECKS_KEY]: bad });
    const lib = D.createLibrary(m);
    eq(lib.warning, 'corrupt', bad); eq(lib.all().length, 2); eq(lib.selection.deck, 'preset-iva');
    eq(m.data[D.BACKUP_KEY], bad);
    assert.deepEqual(stored(m).decks, []);
    eq(D.createLibrary(m).warning, null, 'warning shows once');
  }
});

test('storage: malformed decks are repaired or dropped, good drafts are preserved, stale selection resets', () => {
  const good = { id: 'dgood', name: 'Good draft', keeper: 'oru', cards: { T01: 2, N01: 1 } };
  const raw = {
    version: 1,
    selection: { deck: 'gone', opponent: 'dbad' },
    decks: [
      good,
      { id: 'dbad', name: 'Mixed', keeper: 'iva', cards: { K01: 5, T01: 2, ZZZ: 1, N05: 'two', N02: 0, WICK: 2, N03: 1 } },
      { id: 'dgood', name: 'Same id', keeper: 'iva', cards: { N05: 2 } },
      { id: 'x y', name: '<b>bold</b>\n', keeper: 'iva', cards: {} },
      { id: 'nokeeper', name: 'Lost', keeper: 'zed', cards: { N05: 2 } },
      { id: 'nocards', name: 'Lost', keeper: 'iva' },
      'junk', null, 7,
    ],
  };
  const m = memory({ [D.DECKS_KEY]: JSON.stringify(raw) });
  const lib = D.createLibrary(m);
  eq(lib.warning, 'repaired');
  eq(lib.saved.length, 4);
  assert.deepEqual(lib.get('dgood'), good);
  assert.deepEqual(lib.get('dbad').cards, { K01: 2, N03: 1 });
  eq(new Set(lib.saved.map((d) => d.id)).size, 4);
  eq(lib.saved[3].name, '<b>bold</b>');
  assert.deepEqual(lib.selection, { deck: 'preset-iva', opponent: 'auto' });
  assert.ok(lib.saved.every((d) => !D.deckProblems(d).codes.some((c) => c !== 'short')));
  eq(stored(m).decks.length, 4);
  eq(D.createLibrary(m).warning, null);
  // an over-full stored list is trimmed to 24 from the expensive end
  const over = Object.fromEntries(D.SORTED.filter((id) => D.allowedIn(id, 'iva')).slice(0, 14).map((id) => [id, 2]));
  const lib2 = D.createLibrary(memory({ [D.DECKS_KEY]: JSON.stringify({ version: 1, decks: [{ id: 'dover', name: 'Over', keeper: 'iva', cards: over }] }) }));
  eq(D.countCards(lib2.get('dover')), 24); assert.ok(D.isValid(lib2.get('dover'))); eq(lib2.warning, 'repaired');
});

test('storage: blocked writes keep the session in memory and say so', () => {
  const m = memory({}, { failWrites: true });
  const lib = D.createLibrary(m);
  eq(lib.persistent, true, 'nothing attempted yet');
  const d = lib.put({ id: '', name: 'Session only', keeper: 'iva', cards: { ...D.presetDecks()[0].cards } });
  eq(lib.persistent, false);
  eq(lib.select(d.id), false);
  eq(lib.playerDeck().name, 'Session only'); eq(lib.saved.length, 1);
  eq(D.createLibrary(m).saved.length, 0, 'a reload would lose it, which the UI must announce');
  m.failWrites = false;
  assert.ok(lib.save()); eq(lib.persistent, true);
  eq(D.createLibrary(m).saved.length, 1);
  // reads blocked entirely
  const lib3 = D.createLibrary(memory({}, { failReads: true, failWrites: true }));
  eq(lib3.warning, 'blocked'); eq(lib3.persistent, false); eq(lib3.all().length, 2);
});

test('settings: mute is stored separately, survives reload, and round-one keeper choice migrates', () => {
  const m = memory({ [D.SETTINGS_KEY]: JSON.stringify({ keeper: 'oru' }) });
  let lib = D.createLibrary(m);
  eq(lib.selection.deck, 'preset-oru'); eq(lib.settings.muted, false);
  lib.settings.muted = true; lib.settings.quick = true; lib.saveSettings();
  assert.deepEqual(JSON.parse(m.data[D.SETTINGS_KEY]), { muted: true, quick: true, coach: {}, record: { w: 0, l: 0, d: 0 }, level: 'standard', puzzles: {} });
  lib = D.createLibrary(m);
  eq(lib.settings.muted, true); eq(lib.settings.quick, true); eq(lib.selection.deck, 'preset-oru');
  eq(D.parseSettings('{"quick":1}').quick, false);
  eq(D.createLibrary(memory({ [D.SETTINGS_KEY]: '{{{' })).settings.muted, false);
  eq(D.parseSettings('{"muted":"yes"}').muted, false);
});

test('settings: first-game tips and the duel record are validated, stored and restored', () => {
  const m = memory({});
  let lib = D.createLibrary(m);
  assert.deepEqual(lib.settings.coach, {}); assert.deepEqual(lib.settings.record, { w: 0, l: 0, d: 0 });
  lib.settings.coach.play = true; lib.settings.record.w = 3; lib.settings.record.l = 1; lib.saveSettings();
  lib = D.createLibrary(m);
  assert.deepEqual(lib.settings.coach, { play: true }); assert.deepEqual(lib.settings.record, { w: 3, l: 1, d: 0 });
  // damaged or hostile values fall back to defaults instead of reaching the page
  const bad = D.parseSettings(JSON.stringify({ coach: { play: 'yes', attack: true, other: true, done: 1 }, record: { w: -2, l: 1.5, d: '<b>', x: 9 } }));
  assert.deepEqual(bad.coach, { attack: true }); assert.deepEqual(bad.record, { w: 0, l: 0, d: 0 });
  assert.deepEqual(D.parseSettings('{"coach":[1],"record":"7"}').record, { w: 0, l: 0, d: 0 });
  eq(D.parseSettings('{"record":{"w":1e12}}').record.w, 99999); // an absurd count is capped
  // a blocked store keeps the numbers for the session
  const blocked = D.createLibrary(memory({}, { failWrites: true }));
  blocked.settings.record.w++; blocked.saveSettings();
  eq(blocked.settings.record.w, 1); eq(blocked.persistent, false);
});

test('replacing: one out and one in together on a full deck, or nothing changes', () => {
  const [iva] = D.presetDecks();
  const full = D.copyDeck(iva); full.id = ''; // an editable copy, as the editor makes from a starter
  const inId = D.SORTED.find((id) => D.allowedIn(id, 'iva') && !full.cards[id]);
  const outId = Object.keys(full.cards)[0];
  // adding alone is refused, replacing is offered
  eq(D.canAdd(full, inId).reason, 'full');
  assert.deepEqual(D.canReplace(full, inId), { ok: true });
  const before = JSON.stringify(full);
  // every refusal leaves the draft byte for byte as it was
  const tide = D.SORTED.find((id) => CARDS[id].crew === 'tide');
  const gen = Object.keys(CARDS).find((id) => CARDS[id].generated);
  eq(D.replaceCard(full, outId, tide).reason, 'crew');
  eq(D.replaceCard(full, outId, gen).reason, 'generated');
  eq(D.replaceCard(full, Object.keys(full.cards)[1], outId).reason, 'copies'); // would be a third copy
  eq(D.replaceCard(full, inId, inId).reason, 'swap');
  eq(D.replaceCard(full, 'N99', inId).reason, 'swap');
  eq(D.replaceCard(full, tide, inId).reason, 'swap'); // not in the deck
  eq(D.replaceCard(full, '__proto__', inId).reason, 'swap');
  eq(JSON.stringify(full), before);
  // the swap itself: still 24, still legal, counts moved by one each
  assert.deepEqual(D.replaceCard(full, outId, inId), { ok: true });
  eq(D.countCards(full), 24); eq(full.cards[outId], 1); eq(full.cards[inId], 1);
  assert.ok(D.deckProblems(full).valid);
  D.replaceCard(full, outId, inId);
  eq(outId in full.cards, false); eq(full.cards[inId], 2);
  eq(D.replaceCard(full, Object.keys(full.cards)[0], inId).reason, 'copies');
  assert.ok(D.deckProblems(full).valid);
  // a deck with room is told to add instead, and the starter itself was never touched
  const draft = blank(); D.addCard(draft, outId);
  eq(D.canReplace(draft, inId).reason, 'room');
  eq(D.replaceCard(draft, outId, inId).reason, 'room');
  assert.deepEqual(draft.cards, { [outId]: 1 });
  eq(JSON.stringify(D.presetDecks()[0]), JSON.stringify(iva));
});
