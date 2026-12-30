// Iteration 7 (review prompt 3, V0.6): opponent levels, challenges, recipes and deck advice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, clone, legalActions, createMatch } from '../js/engine.js';
import { CARDS, PRESETS, RECIPES, KEEPERS } from '../js/cards.js';
import { chooseAction, chooseMulligan, LEVELS, LEVEL_IDS, levelOf, sweepRisk } from '../js/ai.js';
import { PUZZLES, PUZZLE_IDS, puzzleState, judge, runScript, stepAction, puzzleById } from '../js/puzzles.js';
import { analyze, rolesOf } from '../js/insight.js';
import * as D from '../js/decks.js';
import { T } from '../js/strings.js';
import { fixture } from './helpers.mjs';
import { play } from './simlib.mjs';

const eq = assert.equal;
const counts = (list) => { const c = {}; for (const id of list) c[id] = (c[id] || 0) + 1; return c; };
const memory = (init = {}) => ({ data: { ...init }, getItem(k) { return k in this.data ? this.data[k] : null; }, setItem(k, v) { this.data[k] = String(v); } });
/** The opponent's whole turn at a level, through the public entry point. */
function reply(s, level = 'standard') {
  let n = 0;
  while (s.phase === 'main' && s.active === 1 && n++ < 40) {
    const a = chooseAction(s, 1, { level });
    assert.ok(apply(s, a).ok, 'reply must be legal');
  }
}

// ---------- opponent levels ----------
test('levels: three named levels, standard is the documented search, unknown names fall back to it', () => {
  assert.deepEqual([...LEVEL_IDS], ['casual', 'standard', 'expert']);
  assert.deepEqual([...D.SKILLS], [...LEVEL_IDS]);
  eq(levelOf('nonsense'), LEVELS.standard);
  eq(LEVELS.standard.width, 10); eq(LEVELS.standard.depth, 5); eq(LEVELS.standard.slip, 0);
  assert.ok(LEVELS.casual.depth < LEVELS.standard.depth && LEVELS.casual.replies === 0 && LEVELS.casual.slip > 0);
  assert.ok(LEVELS.expert.width > LEVELS.standard.width && LEVELS.expert.lines > 1);
  for (const id of LEVEL_IDS) assert.ok(T.skills[id] && T.skills[id][1].length > 10, 'copy for ' + id);
});
test('levels: every level plays whole seeded duels with legal actions only, and the same seed replays the same game', () => {
  const decks = [PRESETS['preset-iva'], PRESETS['preset-oru']];
  for (const level of LEVEL_IDS) {
    const a = play(4100, decks, 0, [{ level }, { level }]);
    const b = play(4100, decks, 0, [{ level }, { level }]);
    eq(a.phase, 'over');
    eq(a.turn, b.turn, level + ' is deterministic'); eq(a.winner, b.winner);
    eq(a.players[0].hero.hp, b.players[0].hero.hp); eq(a.players[1].hero.hp, b.players[1].hero.hp);
  }
});
test('levels: no level reads the hidden hand (the choice is the same whatever the opponent holds)', () => {
  for (const level of LEVEL_IDS) {
    const base = fixture({ mana: 6, p0: { hand: ['K09', 'K04', 'N05'], board: ['K06', 'WICK'] }, p1: { hand: ['N24', 'T08', 'T12'], board: ['N10', 'N05'], hero: { hp: 22 } } });
    const other = clone(base);
    other.players[1].hand.forEach((c, i) => { c.id = ['T01', 'N01', 'T02'][i]; });
    other.players[1].deck.forEach((c) => { c.id = 'N09'; });
    assert.deepEqual(chooseAction(base, 0, { level }), chooseAction(other, 0, { level }), level);
  }
});
test('levels: none of them is given mana, cards or health (the match state is only changed through apply)', () => {
  const s = fixture({ mana: 5, p0: { hand: ['K09', 'K04'], board: ['K06'] }, p1: { board: ['N10'] } });
  for (const level of LEVEL_IDS) {
    const before = JSON.stringify(s);
    chooseAction(s, 0, { level });
    eq(JSON.stringify(s), before, level + ' must not touch the real state while thinking');
  }
});
test('levels: every level takes a one-step lethal; only casual misses a long one', () => {
  for (const level of LEVEL_IDS) {
    const s = fixture({ mana: 2, p0: { board: ['K06'] }, p1: { hero: { hp: 4 } } });
    let n = 0;
    while (s.phase === 'main' && s.active === 0 && n++ < 10) apply(s, chooseAction(s, 0, { level }));
    eq(s.winner, 0, level + ' finishes with an attack and the power');
  }
  // Rivet pops the Shell, the Wickling kills the Guard, the Ram and the Courier end it: four steps.
  const long = () => fixture({ mana: 2, p0: { board: ['N19', 'K06', 'WICK'] }, p1: { hero: { hp: 8 }, board: [['N06', { guard: true }]] } });
  for (const level of ['standard', 'expert']) {
    const s = long(); let n = 0;
    while (s.phase === 'main' && s.active === 0 && n++ < 10) apply(s, chooseAction(s, 0, { level }));
    eq(s.winner, 0, level);
  }
  const stats = {};
  chooseAction(long(), 0, { level: 'casual', stats });
  eq(stats.lethal, false, 'the casual lethal pass stops after three steps');
});
test('levels: casual sometimes takes its second idea, seeded; standard and expert never do', () => {
  const decks = [PRESETS['preset-iva'], PRESETS['preset-oru']].map((d) => ({ keeper: d.keeper, name: d.name, cards: d.cards }));
  const tally = { casual: 0, standard: 0, expert: 0 };
  let decisions = 0;
  for (const seed of [11, 12, 13]) {
    const s = createMatch({ seed, decks, first: 0 });
    for (const pl of [0, 1]) apply(s, { type: 'mulligan', player: pl, replace: chooseMulligan(s, pl) });
    for (let i = 0; i < 60 && s.phase === 'main'; i++) {
      for (const level of LEVEL_IDS) {
        const stats = {};
        const a = chooseAction(s, s.active, { level, stats });
        if (stats.slip) tally[level]++;
        if (level === 'casual') {
          const again = {};
          assert.deepEqual(chooseAction(s, s.active, { level, stats: again }), a, 'the same position gives the same slip');
        }
      }
      decisions++;
      apply(s, chooseAction(s, s.active, { level: 'standard' }));
    }
  }
  assert.ok(tally.casual > 0 && tally.casual < decisions * 0.5, `casual slipped ${tally.casual} of ${decisions}`);
  eq(tally.standard, 0); eq(tally.expert, 0);
});
test('levels: expert discounts a row of small minions when the other crew can afford its sweep', () => {
  const mk = (p1) => fixture({ mana: 2, keepers: ['iva', 'oru'], p0: { board: ['WICK', 'WICK', 'WICK', 'N05'] }, p1 });
  assert.ok(sweepRisk(mk({ hand: ['N05', 'N05'], maxMana: 3, mana: 3 }), 0) > 0, 'Oru with cards and 4 crystals next turn');
  eq(sweepRisk(mk({ hand: [], maxMana: 3, mana: 3 }), 0), 0, 'an empty hand cannot sweep');
  eq(sweepRisk(mk({ hand: ['N05'], maxMana: 2, mana: 2 }), 0), 0, 'Sluice Gate costs 4');
  const sturdy = fixture({ mana: 2, keepers: ['iva', 'oru'], p0: { board: ['N05', 'N10', 'WICK'] }, p1: { hand: ['N05'], maxMana: 5, mana: 5 } });
  eq(sweepRisk(sturdy, 0), 0, 'one small minion is not a row');
  // against Iva the sweep is Kiln Spill at 3
  const vsIva = fixture({ mana: 2, keepers: ['oru', 'iva'], p0: { board: ['WICK', 'WICK', 'WICK'] }, p1: { hand: ['N05'], maxMana: 2, mana: 2 } });
  assert.ok(sweepRisk(vsIva, 0) > 0);
});
test('levels: expert compares its lines by playout; the other levels do not', () => {
  const mk = () => fixture({ mana: 2, keepers: ['iva', 'oru'], p0: { hand: ['K05'], board: ['WICK', 'WICK'] }, p1: { hand: ['N05', 'N05', 'N05', 'N05'], maxMana: 3, mana: 3 } });
  for (const level of ['casual', 'standard']) { const st = {}; chooseAction(mk(), 0, { level, stats: st }); eq(st.playouts, 0, level); }
  const stats = {};
  const a = chooseAction(mk(), 0, { level: 'expert', stats });
  assert.ok(stats.playouts > 0, 'expert compared its lines by playout');
  const s = mk();
  assert.ok(apply(s, a).ok, 'and its choice is legal');
});

// ---------- challenges ----------
test('challenges: at least six, unique ids, both crews, all three goals, copy present', () => {
  assert.ok(PUZZLES.length >= 6);
  eq(new Set(PUZZLE_IDS).size, PUZZLES.length);
  for (const goal of ['win', 'end', 'survive']) assert.ok(PUZZLES.some((p) => p.goal === goal), goal);
  for (const k of ['iva', 'oru']) assert.ok(PUZZLES.some((p) => p.keepers[0] === k), k);
  for (const p of PUZZLES) {
    assert.ok(/^[a-z0-9-]{1,40}$/.test(p.id), p.id);
    assert.ok(p.title && p.brief.length > 10 && p.hint.length > 20 && [1, 2, 3].includes(p.level), p.id);
    assert.ok(T.goalKind[p.goal] && T.failWhy[p.goal]);
    eq(puzzleById(p.id), p);
  }
  eq(puzzleById('nope'), null);
});
test('challenges: every position is an ordinary legal engine state with the solver to move', () => {
  for (const p of PUZZLES) {
    const s = puzzleState(p);
    eq(s.phase, 'main'); eq(s.active, 0); eq(s.winner, null);
    eq(s.players[0].keeper, p.keepers[0]); eq(s.players[1].keeper, p.keepers[1]);
    eq(s.players[0].mana, p.mana);
    assert.ok(s.players[0].board.length <= 5 && s.players[1].board.length <= 5);
    assert.ok(s.players[0].hand.length <= 10);
    const ids = [...s.players[0].board, ...s.players[1].board, ...s.players[0].hand, ...s.players[1].hand, ...s.players[0].deck, ...s.players[1].deck].map((c) => c.iid);
    eq(new Set(ids).size, ids.length, 'instance ids are unique in ' + p.id);
    for (const c of s.players[0].hand) assert.ok(c.id === 'BELL' || D.allowedIn(c.id, p.keepers[0]), `${c.id} is legal for ${p.keepers[0]} in ${p.id}`);
    assert.ok(legalActions(s).length > 1, p.id + ' has something to do');
    assert.deepEqual(JSON.parse(JSON.stringify(puzzleState(p))), JSON.parse(JSON.stringify(s)), 'reset gives the same position');
  }
});
test('challenges: the scripted solution solves each one through the engine, and it is not already solved', () => {
  for (const p of PUZZLES) {
    eq(runScript(p, p.solution, reply), 'solved', p.id);
    eq(runScript(p, [], reply), 'failed', p.id + ': ending the turn at once must fail');
    eq(runScript(p, p.trap, reply), 'failed', p.id + ': the tempting line must fail');
  }
});
test('challenges: survive goals hold against every opponent level, not just the one the table uses', () => {
  for (const p of PUZZLES.filter((x) => x.goal === 'survive')) {
    for (const level of LEVEL_IDS) {
      eq(runScript(p, p.solution, (s) => reply(s, level)), 'solved', `${p.id} vs ${level}`);
    }
    eq(runScript(p, p.trap, (s) => reply(s, 'standard')), 'failed', p.id);
    eq(runScript(p, p.trap, (s) => reply(s, 'expert')), 'failed', p.id);
  }
});
test('challenges: an exhaustive search of the solver\'s turn finds few winning lines', () => {
  const key = (s) => JSON.stringify(s.players.map((q) => [q.hero.hp, q.hero.armor, q.mana, q.bonus, q.powerUsed, q.fatigue, q.hand.map((c) => c.id).sort(), q.board.map((m) => [m.id, m.atk, m.temp, m.hp, m.guard, m.shell, m.sleeping, m.attacked])]));
  for (const p of PUZZLES) {
    const seen = new Set();
    let ends = 0, wins = 0;
    const dfs = (s) => {
      const k = key(s);
      if (seen.has(k)) return;
      seen.add(k);
      let v = judge(p, s, 'end');
      if (!v) { const c = clone(s); apply(c, { type: 'end' }); if (c.phase === 'main') reply(c); v = judge(p, c, c.phase === 'over' ? 'action' : 'back'); }
      ends++; if (v === 'solved') wins++;
      for (const a of legalActions(s, { compact: true })) {
        if (a.type === 'end') continue;
        const c = clone(s);
        if (!apply(c, a).ok) continue;
        const j = judge(p, c, 'action');
        if (j) { ends++; if (j === 'solved') wins++; continue; }
        dfs(c);
      }
    };
    dfs(puzzleState(p));
    assert.ok(wins >= 1, p.id + ' is solvable');
    assert.ok(wins / ends <= 0.15, `${p.id}: ${wins} of ${ends} end positions win, so it is not a real question`);
  }
});
test('challenges: judging follows the goal, and scripted steps that are illegal are reported', () => {
  const win = PUZZLES.find((p) => p.goal === 'win'), end = PUZZLES.find((p) => p.goal === 'end'), sur = PUZZLES.find((p) => p.goal === 'survive');
  eq(judge(win, puzzleState(win), 'action'), null);
  eq(judge(win, puzzleState(win), 'end'), 'failed');
  eq(judge(end, puzzleState(end), 'end'), 'failed');
  eq(judge(sur, puzzleState(sur), 'end'), null, 'a survive goal plays on');
  eq(judge(sur, puzzleState(sur), 'back'), 'solved');
  eq(judge(win, puzzleState(win), 'back'), 'failed');
  const dead = puzzleState(sur); dead.phase = 'over'; dead.winner = 1;
  eq(judge(sur, dead, 'action'), 'failed');
  const s = puzzleState(win);
  eq(stepAction(s, { power: 'eh' }).target, s.players[1].hero.id);
  assert.ok(runScript(win, [{ play: 'N24' }], reply).startsWith('illegal:'));
});

// ---------- recipes ----------
test('recipes: twenty-two more legal lists, immutable, playable and selectable like a starter', () => {
  const recipes = D.recipeDecks();
  eq(recipes.length, 22);
  for (const r of recipes) {
    assert.ok(D.isValid(r), r.name);
    assert.ok(r.preset && r.recipe && r.style && r.blurb.length > 30);
    assert.ok(D.isPresetId(r.id));
    eq(RECIPES[r.id].cards.length, 24);
  }
  assert.ok(recipes.some((r) => r.keeper === 'iva') && recipes.some((r) => r.keeper === 'oru'));
  const names = [...D.presetDecks(), ...recipes].map((d) => d.name);
  eq(new Set(names).size, 24, 'twenty-four different sample lists');
  const m = memory();
  const lib = D.createLibrary(m);
  eq(lib.all().length, 2, 'the shelf of owned decks is unchanged');
  eq(lib.catalog().length, 24);
  lib.select('recipe-oru-value', 'recipe-iva-forge');
  eq(lib.playerDeck().name, 'Deep Ledger'); eq(lib.opponentDeck().name, 'Slow Forge');
  const again = D.createLibrary(m);
  eq(again.selection.deck, 'recipe-oru-value'); eq(again.selection.opponent, 'recipe-iva-forge');
  eq(lib.remove('recipe-oru-value'), false); eq(lib.rename('recipe-oru-value', 'x'), false);
  const copy = lib.duplicate('recipe-oru-value');
  eq(copy.name, 'Deep Ledger copy'); assert.ok(!D.isPresetId(copy.id));
  const put = lib.put({ id: 'recipe-iva-tempo', name: 'Sneaky', keeper: 'iva', cards: {} });
  assert.notEqual(put.id, 'recipe-iva-tempo'); eq(lib.get('recipe-iva-tempo').name, 'Quick Hands');
  // a stored deck cannot shadow a recipe id either
  const m2 = memory({ [D.DECKS_KEY]: JSON.stringify({ version: 1, decks: [{ id: 'recipe-iva-tempo', name: 'Hacked', keeper: 'iva', cards: { N05: 2 } }], selection: { deck: 'recipe-iva-tempo', opponent: 'auto' } }) });
  const lib2 = D.createLibrary(m2);
  eq(lib2.get('recipe-iva-tempo').name, 'Quick Hands'); assert.notEqual(lib2.saved[0].id, 'recipe-iva-tempo');
});
test('recipes: each of the sample lists reads as the archetype it is sold as', () => {
  const want = { 'preset-iva': 'aggro', 'preset-oru': 'control', 'recipe-iva-tempo': 'tempo', 'recipe-iva-forge': 'control', 'recipe-oru-value': 'value', 'recipe-oru-glass': 'tempo' };
  const styles = new Set();
  for (const d of [...D.presetDecks(), ...D.recipeDecks()]) {
    const a = analyze(d);
    if (/ and /.test(d.style)) {
      // the two round 15 lists join two keywords: four cards of each, and the advice speaks to both
      // (a plan note, or the honest tip that the list is thin for that keyword)
      const pairs = { grit: /^grit/, resound: /^res/, vigil: /^vig/, flotilla: /^flot/, salvage: /^salvage/, sortie: /^sort/ };
      const keys = Object.keys(pairs).filter((k) => d.style.includes(k));
      eq(keys.length, 2, d.name);
      for (const k of keys) {
        assert.ok(a.counts[k] >= 4, d.name + ' ' + k);
        assert.ok(a.notes.some((n) => pairs[k].test(n.code)), d.name + ' advice mentions ' + k + ': ' + JSON.stringify(a.notes.map((n) => n.code)));
      }
    } else if (/salvage/.test(d.style)) {
      // the two round 9 lists are sold on their mechanic, and the advice must find it
      assert.ok(a.notes.some((n) => n.code === 'salvagePlan'), d.name + ' reads as a Salvage list');
      assert.ok(a.counts.salvage >= 4, d.name);
    } else if (/spells/.test(d.style)) {
      // the two round 10 lists likewise: sold on Slipstream
      assert.ok(a.notes.some((n) => n.code === 'slipPlan'), d.name + ' reads as a Slipstream list: ' + JSON.stringify(a.notes));
      assert.ok(a.counts.slipstream >= 4, d.name);
    } else if (/sortie/.test(d.style)) {
      // the two round 16 lists: sold on Sortie
      assert.ok(a.notes.some((n) => n.code === 'sortPlan'), d.name + ' reads as a Sortie list: ' + JSON.stringify(a.notes));
      assert.ok(a.counts.sortie >= 4, d.name);
    } else if (/grit/.test(d.style)) {
      // the two round 14 lists: sold on Grit
      assert.ok(a.notes.some((n) => n.code === 'gritPlan'), d.name + ' reads as a Grit list: ' + JSON.stringify(a.notes));
      assert.ok(a.counts.grit >= 4, d.name);
    } else if (/vigil/.test(d.style)) {
      // the two round 13 lists: sold on Vigil
      assert.ok(a.notes.some((n) => n.code === 'vigPlan'), d.name + ' reads as a Vigil list: ' + JSON.stringify(a.notes));
      assert.ok(a.counts.vigil >= 4, d.name);
    } else if (/resound/.test(d.style)) {
      // the two round 12 lists: sold on Resound
      assert.ok(a.notes.some((n) => n.code === 'resPlan'), d.name + ' reads as a Resound list: ' + JSON.stringify(a.notes));
      assert.ok(a.counts.resound >= 4, d.name);
    } else if (/flotilla/.test(d.style)) {
      // the two round 11 lists: sold on Flotilla
      assert.ok(a.notes.some((n) => n.code === 'flotPlan'), d.name + ' reads as a Flotilla list: ' + JSON.stringify(a.notes));
      assert.ok(a.counts.flotilla >= 4, d.name);
    } else {
      eq(a.style, want[d.id], `${d.name}: ${JSON.stringify(a.scores)}`);
      assert.ok(d.style.toLowerCase().includes(T.styleOf[a.style].toLowerCase()), d.name + ' label matches the reading');
    }
    eq(a.notes.filter((n) => n.kind === 'warn').length, 0, d.name + ' has no warnings: ' + JSON.stringify(a.notes));
    styles.add(`${d.keeper} ${a.style}`);
  }
  assert.ok(styles.size >= 5, 'the lists cover different plans');
});

// ---------- deck advice ----------
test('advice: roles come from the card definitions', () => {
  const has = (id, ...roles) => { const r = rolesOf(CARDS[id]); for (const x of roles) assert.ok(r.has(x), `${id} ${CARDS[id].name} should be ${x}`); };
  const not = (id, ...roles) => { const r = rolesOf(CARDS[id]); for (const x of roles) assert.ok(!r.has(x), `${id} ${CARDS[id].name} should not be ${x}`); };
  has('N08', 'removal'); not('N08', 'burn');
  has('K04', 'removal', 'burn'); has('K12', 'removal', 'burn'); has('K03', 'burn', 'early'); not('K03', 'removal');
  has('K08', 'sweep'); has('T08', 'sweep'); has('N24', 'sweep', 'big');
  has('N13', 'draw'); has('T05', 'draw', 'sustain'); has('N09', 'draw', 'lastLight', 'early');
  has('N15', 'guard'); has('T12', 'guard', 'sustain', 'big');
  has('K05', 'wide'); has('N20', 'wide'); has('K07', 'rally'); has('N22', 'rally'); has('K02', 'trick'); has('T04', 'trick');
  has('T07', 'surge', 'shell'); not('N05', 'removal', 'draw', 'guard');
  for (const id of D.SORTED) assert.ok(rolesOf(CARDS[id]) instanceof Set);
});
test('advice: an empty or tiny draft asks for more cards and makes no claims', () => {
  for (const cards of [{}, { N05: 2, N01: 2 }]) {
    const a = analyze({ keeper: 'iva', cards });
    eq(a.style, 'mixed'); eq(a.notes.length, 1); eq(a.notes[0].code, 'tooFew');
    assert.ok(T.adviceText.tooFew(a.notes[0]).length > 10);
  }
  eq(analyze({ keeper: 'iva', cards: { BOGUS: 2, WICK: 2, N05: 'x' } }).total, 0, 'unknown, generated and malformed entries are ignored');
});
test('advice: warnings fire on the lists they describe, for full decks and for drafts', () => {
  const codes = (cards, keeper = 'iva') => analyze({ keeper, cards }).notes.map((n) => n.code);
  // all expensive: no early plays, top-heavy
  const heavy = counts(['N19', 'N19', 'N20', 'N20', 'N21', 'N21', 'N23', 'N23', 'N24', 'N24', 'K11', 'K11', 'K12', 'K12', 'N22', 'N22', 'N15', 'N15', 'N16', 'N16', 'N17', 'N17', 'N18', 'N18']);
  assert.ok(codes(heavy).includes('early') && codes(heavy).includes('heavy'));
  // the same shape as a 12-card draft is judged by proportion
  const half = Object.fromEntries(Object.keys(heavy).map((id) => [id, 1]));
  assert.ok(codes(half).includes('early') && codes(half).includes('heavy'));
  // all spells: no bodies
  const spells = counts(['N03', 'N03', 'N04', 'N04', 'N08', 'N08', 'N13', 'N13', 'N17', 'N17', 'N22', 'N22', 'K02', 'K02', 'K04', 'K04', 'K05', 'K05', 'K08', 'K08', 'K10', 'K10', 'K12', 'K12']);
  assert.ok(codes(spells).includes('bodies'));
  // vanilla minions only: no answers, no guards, and the note names cards the keeper may add
  const plain = counts(['N02', 'N02', 'N05', 'N05', 'N06', 'N06', 'N07', 'N07', 'N09', 'N09', 'N11', 'N11', 'N12', 'N12', 'N16', 'N16', 'N18', 'N18', 'N19', 'N19', 'T01', 'T01', 'T06', 'T06']);
  const a = analyze({ keeper: 'oru', cards: plain });
  const ans = a.notes.find((n) => n.code === 'answers');
  assert.ok(ans && ans.kind === 'warn' && ans.cards.length > 0);
  for (const id of ans.cards) assert.ok(D.allowedIn(id, 'oru'), id + ' must be addable by Oru');
  // a wide Kiln list with no row bonus is pointed at one; with Kiln Spill it is warned about its own sweep
  const wide = counts(['N03', 'N03', 'K05', 'K05', 'N07', 'N07', 'N20', 'N20', 'K01', 'K01', 'N02', 'N02', 'N05', 'N05', 'K03', 'K03', 'N06', 'N06', 'K04', 'K04', 'K08', 'K08', 'N09', 'N09']);
  assert.ok(codes(wide).includes('rally') && codes(wide).includes('spillSelf'));
  // Kiln Spill with Last Lights: the note says which die to its 2 damage and which survive it
  const lights = counts(['K08', 'K08', 'K01', 'K01', 'N09', 'N09', 'N16', 'N16', 'K11', 'K11', 'N05', 'N05', 'N06', 'N06', 'N12', 'N12', 'N18', 'N18', 'N19', 'N19', 'N10', 'N10', 'N15', 'N15']);
  const spill = analyze({ keeper: 'iva', cards: lights }).notes.find((n) => n.code === 'spill');
  assert.ok(spill, 'the spill note fires');
  assert.deepEqual(spill.small, ['Coalfoot Kit', 'Parcel Gull']);
  assert.deepEqual(spill.sturdy, ['Ash Sail Barge', 'Paperwork Drake']);
  const said = T.adviceText.spill(spill);
  assert.ok(/destroyed/.test(said) && /2 health or less/.test(said) && /Paperwork Drake survive/.test(said), said);
  // every note has copy, and a sound list says so
  for (const cards of [heavy, half, spells, plain, wide]) for (const n of analyze({ keeper: 'iva', cards }).notes) assert.ok(T.adviceText[n.code](n).length > 20 && T.adviceKind[n.kind], n.code);
  assert.ok(codes(counts(PRESETS['preset-iva'].cards)).includes('sound'));
});
test('advice: a card that is already at two copies is not suggested again', () => {
  const plain = counts(['N02', 'N02', 'N05', 'N05', 'N06', 'N06', 'N07', 'N07', 'N09', 'N09', 'N11', 'N11', 'N12', 'N12', 'N16', 'N16', 'N18', 'N18', 'N19', 'N19', 'N08', 'N08', 'K06', 'K06']);
  const a = analyze({ keeper: 'iva', cards: plain });
  for (const n of a.notes) for (const id of n.cards || []) assert.ok((plain[id] || 0) < 2, id);
});

// ---------- settings ----------
test('settings: opponent level and solved challenges are validated, stored and restored', () => {
  const m = memory();
  let lib = D.createLibrary(m);
  eq(lib.settings.level, 'standard'); assert.deepEqual(lib.settings.puzzles, {});
  lib.settings.level = 'expert'; lib.settings.puzzles['first-spark'] = true; lib.saveSettings();
  lib = D.createLibrary(m);
  eq(lib.settings.level, 'expert'); assert.deepEqual(lib.settings.puzzles, { 'first-spark': true });
  const bad = D.parseSettings(JSON.stringify({ level: 'godlike', puzzles: { 'ok-1': true, 'no': 'yes', '<img>': true, x: false } }));
  eq(bad.level, 'standard'); assert.deepEqual(bad.puzzles, { 'ok-1': true });
  assert.deepEqual(D.parseSettings(JSON.stringify({ puzzles: [true] })).puzzles, {});
  lib.settings.level = 'weird'; lib.saveSettings();
  eq(JSON.parse(m.data[D.SETTINGS_KEY]).level, 'standard', 'a bad level is never written');
  // blocked writes: the session keeps the choice
  const blocked = D.createLibrary({ getItem() { return null; }, setItem() { throw new Error('full'); } });
  blocked.settings.level = 'casual'; blocked.settings.puzzles.x = true;
  eq(blocked.saveSettings(), false); eq(blocked.settings.level, 'casual');
});
test('keepers: both powers are unchanged by the levels', () => {
  eq(KEEPERS.iva.power.cost, 2); eq(KEEPERS.oru.power.cost, 2);
});
