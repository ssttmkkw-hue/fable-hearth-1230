// Iteration 5 (review prompt 1, V0.4): extra tactical fixtures for the opponent and
// hardening checks for the rules. Run with `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, createMatch, legalActions, clone } from '../js/engine.js';
import { CARDS } from '../js/cards.js';
import { chooseAction, chooseMulligan, simulateReply, viewFor } from '../js/ai.js';
import { fixture, DECKS, duel } from './helpers.mjs';

const eq = assert.equal;
function botTurn(s, cap = 30) {
  const seat = s.active, out = [];
  while (s.phase === 'main' && s.active === seat && out.length < cap) {
    const a = chooseAction(s);
    const card = a.type === 'play' ? s.players[seat].hand.find((c) => c.iid === a.card).id : null;
    assert.ok(apply(s, a).ok, 'bot action must be legal: ' + JSON.stringify(a));
    if (a.type === 'end') break;
    out.push({ ...a, cardId: card });
  }
  return out;
}
const played = (acts) => acts.filter((a) => a.type === 'play').map((a) => a.cardId);

// ---------- lethal ----------
test('AI lethal: burns through armor with a spell and the power', () => {
  const s = fixture({ mana: 8, p0: { hand: ['K12'] }, p1: { hero: { hp: 4, armor: 3 } } });
  botTurn(s);
  eq(s.winner, 0);
});
test('AI lethal: Quick Temper on a ready minion, not on a resting one', () => {
  const s = fixture({ mana: 1, p0: { hand: ['K02'], board: ['N05', ['N19', { sleeping: true }]] }, p1: { hero: { hp: 5 } } });
  botTurn(s);
  eq(s.winner, 0);
});
test('AI lethal: Redshift Gong across a crowd of Wicklings', () => {
  const s = fixture({ mana: 4, p0: { hand: ['K10'], board: ['WICK', 'WICK', 'WICK'] }, p1: { hero: { hp: 9 } } });
  botTurn(s);
  eq(s.winner, 0);
});
test('AI lethal: the power pops a Shell on the Guard so the attacks get through', () => {
  // Rivet breaks the Shell, the 5/4 kills the Guard, the 3/3 finishes a keeper at 3.
  const s = fixture({ mana: 2, p0: { board: ['N19', 'K06'] }, p1: { hero: { hp: 3 }, board: [['N06', { guard: true }]] } });
  botTurn(s);
  eq(s.winner, 0);
});
test('AI lethal: Foundry Comet goes to the keeper when that wins, not to the biggest minion', () => {
  const s = fixture({ mana: 6, p0: { hand: ['K12'] }, p1: { hero: { hp: 6 }, board: ['N21', 'N24'] } });
  const acts = botTurn(s);
  eq(acts[0].target, 'h1');
  eq(s.winner, 0);
});
test('AI lethal: a Last Light is cashed in for the last point', () => {
  // Coalfoot Kit dies attacking the Guard and its Last Light deals the final damage.
  const s = fixture({ mana: 0, p0: { board: ['K01'] }, p1: { hero: { hp: 1 }, board: ['N15'] } });
  botTurn(s);
  eq(s.winner, 0);
});

// ---------- sequencing ----------
test('AI: Reserve Bell unlocks a play one crystal above the curve', () => {
  const s = fixture({ mana: 3, p0: { hand: ['BELL', 'N15'] } });
  assert.deepEqual(played(botTurn(s)), ['BELL', 'N15']);
  eq(s.players[0].board.length, 1);
});
test('AI: clears the row before developing into it', () => {
  const s = fixture({ mana: 5, p0: { hand: ['K08', 'N05'] }, p1: { board: ['K03', 'N02', 'N11'] } });
  const cards = played(botTurn(s));
  assert.ok(cards.includes('K08'), 'Kiln Spill is played');
  if (cards.includes('N05')) assert.ok(cards.indexOf('K08') < cards.indexOf('N05'), 'spill first, then the minion');
  eq(s.players[1].board.length, 0);
  assert.ok(s.players[0].board.every((m) => m.hp === m.maxHp), 'its own unit was not caught in the spill');
});
test('AI: a Surge minion is used on the turn it lands when it kills for free', () => {
  const s = fixture({ mana: 5, p0: { hand: ['N19'] }, p1: { board: ['N11'] } });
  const acts = botTurn(s);
  assert.ok(acts.some((a) => a.type === 'attack'));
  eq(s.players[1].board.length, 0);
  eq(s.players[0].board.length, 1);
});

// ---------- defence and the visible reply ----------
test('AI: under a lethal board it puts a Guard in the way instead of a bigger body', () => {
  const s = fixture({ keepers: ['oru', 'iva'], mana: 4, p0: { hand: ['N15', 'N16'], hero: { hp: 5 } }, p1: { board: ['K06', 'K06'] } });
  assert.deepEqual(played(botTurn(s)), ['N15']);
});
test('AI: under a lethal board it removes an attacker rather than racing', () => {
  const s = fixture({ mana: 2, p0: { hand: ['K04'], hero: { hp: 4 }, board: ['N05'] }, p1: { hero: { hp: 20 }, board: [['K03', { hp: 2 }], ['N02', { hp: 1 }]] } });
  botTurn(s);
  const left = s.players[1].board.reduce((n, m) => n + m.atk, 0);
  assert.ok(left + 1 < 4, 'what is left on the table (plus a Rivet) no longer kills: ' + left);
});
test('AI: Oru mends the keeper at low health instead of a scratched minion', () => {
  const s = fixture({ keepers: ['oru', 'iva'], mana: 2, p0: { hero: { hp: 6 }, board: [['N21', { hp: 5 }]] }, p1: { board: ['K06'] } });
  const acts = botTurn(s);
  const pw = acts.find((a) => a.type === 'power');
  assert.ok(pw, 'the power is used');
  eq(pw.target, 'h0');
});
test('AI: the simulated reply uses only what is on the table', () => {
  const s = fixture({ mana: 0, p0: { hero: { hp: 10 }, board: ['N05'] }, p1: { hand: ['K12', 'K12'], board: ['K06'] } });
  const v = viewFor(s, 0);
  const after = simulateReply(v, 0);
  eq(after.players[1].hand.length, v.players[1].hand.length + 1, 'they draw, and play nothing from a hand the bot cannot see');
  assert.ok(after.players[0].hero.hp >= 6, 'no hidden Comet was counted');
  eq(s.players[0].hero.hp, 10, 'the real match is untouched');
});
test('AI: does not walk a small unit into a free kill when holding it back costs nothing', () => {
  // The 2/1 would die to the 1/3 Guard for nothing; the reply is the same either way.
  const s = fixture({ mana: 0, p0: { board: ['N02'] }, p1: { board: ['T03'] } });
  const acts = botTurn(s);
  eq(acts.length, 0);
});
test('AI: a tiny time budget or no reply pass still gives a legal action', () => {
  const mk = () => fixture({ mana: 10, p0: { hand: ['K07', 'K04', 'K12', 'N16', 'K02', 'K10'], board: ['N05', 'K06', 'K01'] }, p1: { board: ['N15', 'N21', 'T03'] } });
  for (const opts of [{ timeMs: 0.01 }, { replies: 0 }, { timeMs: 5 }]) {
    const s = mk(), a = chooseAction(s, 0, opts);
    assert.ok(apply(s, a).ok, JSON.stringify(opts));
  }
});
test('AI: every decision in 40 seeded duels is legal, and the same seed gives the same game', () => {
  for (let i = 0; i < 40; i++) {
    const ks = i % 2 ? ['iva', 'oru'] : ['oru', 'iva'];
    const a = duel(300 + i, ks, i % 2);
    if (i < 4) assert.deepEqual(duel(300 + i, ks, i % 2), a);
    assert.ok(a.turns < 120);
  }
});

// ---------- rules hardening ----------
const snap = (s) => JSON.stringify(s);
/** Play a bot duel, keeping the action list. */
function recorded(seed, first) {
  const mk = () => createMatch({ seed, decks: [DECKS.iva, DECKS.oru], first });
  const s = mk(), actions = [];
  const push = (a) => { assert.ok(apply(s, a).ok); actions.push(a); };
  for (const pl of [0, 1]) push({ type: 'mulligan', player: pl, replace: chooseMulligan(s, pl) });
  let n = 0;
  while (s.phase !== 'over' && n++ < 4000) push(chooseAction(s));
  return { s, actions, mk };
}
test('replay: the seed and the action list reproduce the match exactly', () => {
  for (const seed of [21, 22]) {
    const { s, actions, mk } = recorded(seed, seed % 2);
    const r = mk();
    for (const a of actions) assert.ok(apply(r, a).ok);
    eq(snap(r), snap(s));
    eq(r.phase, 'over');
  }
});
test('illegal actions never change the match (fuzzed along two full games)', () => {
  let rejected = 0;
  for (const seed of [31, 32]) {
    const { actions, mk } = recorded(seed, seed % 2);
    const s = mk();
    let r = seed;
    const rnd = (n) => (r = (r * 1103515245 + 12345) & 0x7fffffff) % n;
    const ids = () => ['h0', 'h1', 'c1', 'c' + rnd(90), 'nope', undefined, null, 7][rnd(8)];
    for (const a of actions) {
      for (let k = 0; k < 12; k++) {
        const junk = [
          { type: 'play', card: ids(), target: ids(), slot: rnd(9) - 2 },
          { type: 'attack', source: ids(), target: ids() },
          { type: 'power', target: ids() },
          { type: 'mulligan', player: rnd(3), replace: [ids(), ids()] },
          { type: 'concede', player: 5 }, { type: 'warp' }, null, 'end',
        ][rnd(8)];
        const legal = legalActions(s).some((x) => JSON.stringify(x) === JSON.stringify(junk));
        if (legal) continue;
        const before = snap(s), res = apply(clone(s), junk);
        if (res.ok) continue; // e.g. a legal mulligan or a play whose default slot matches
        const res2 = apply(s, junk);
        eq(res2.ok, false);
        eq(snap(s), before, 'rejected action mutated the match: ' + JSON.stringify(junk));
        rejected++;
      }
      assert.ok(apply(s, a).ok);
    }
  }
  assert.ok(rejected > 500, 'rejections exercised: ' + rejected);
});
test('repeated input: the same play, attack, power or End submitted twice resolves once', () => {
  const s = fixture({ mana: 4, p0: { hand: ['N05'], board: ['N05'] }, p1: { board: [] } });
  const play = { type: 'play', card: s.players[0].hand[0].iid };
  assert.ok(apply(s, play).ok); let b = snap(s);
  eq(apply(s, play).ok, false); eq(snap(s), b);
  const atk = { type: 'attack', source: s.players[0].board[0].iid, target: 'h1' };
  assert.ok(apply(s, atk).ok); b = snap(s);
  eq(apply(s, atk).error, 'attacked'); eq(snap(s), b);
  const pw = { type: 'power', target: 'h1' };
  assert.ok(apply(s, pw).ok); b = snap(s);
  eq(apply(s, pw).error, 'powerUsed'); eq(snap(s), b);
  eq(s.players[1].hero.hp, 30 - 2 - 1);
  assert.ok(apply(s, { type: 'end' }).ok);
  eq(s.active, 1);
  eq(apply(s, atk).ok, false, 'a stale action from the previous turn is refused');
});
test('terminal: a Last Light that ends the match stops the rest of the queue', () => {
  // Kiln Spill kills two Coalfoot Kits and a Parcel Gull; the first Kit finishes the keeper at 1.
  const s = fixture({ mana: 3, p0: { hand: ['K08'], board: ['K01', 'K01', 'N09'], deck: ['N05', 'N05'] }, p1: { hero: { hp: 1 } } });
  const r = apply(s, { type: 'play', card: s.players[0].hand[0].iid }, { record: true });
  assert.ok(r.ok);
  eq(s.phase, 'over'); eq(s.winner, 0);
  eq(s.players[1].hero.hp, 0, 'the second Kit did not fire');
  eq(s.players[0].hand.length, 0, 'the Gull did not draw');
  eq(r.events.filter((e) => e.t === 'trigger').length, 1);
  eq(r.events.at(-1).t, 'over');
  eq(apply(s, { type: 'end' }).error, 'gameOver');
});
test('terminal: simultaneous deaths resolve Last Lights active side first, and the first lethal one decides', () => {
  // Both Kits die in the same combat. The attacker's Last Light is first in the queue and wins outright;
  // the defender's never fires, so this is a win and not a draw.
  const s = fixture({ mana: 0, p0: { hero: { hp: 1 }, board: ['K01'] }, p1: { hero: { hp: 1 }, board: [['K01', { guard: true }]] } });
  assert.ok(apply(s, { type: 'attack', source: s.players[0].board[0].iid, target: s.players[1].board[0].iid }).ok);
  eq(s.phase, 'over'); eq(s.winner, 0);
  eq(s.players[0].hero.hp, 1);
});
test('targets are checked before anything is paid', () => {
  const s = fixture({ mana: 6, p0: { hand: ['N08', 'T02', 'K12'] }, p1: { board: [] } });
  const before = snap(s);
  eq(apply(s, { type: 'play', card: s.players[0].hand[0].iid }).error, 'noTarget');
  eq(apply(s, { type: 'play', card: s.players[0].hand[2].iid, target: 'h0' }).error, 'badTarget');
  eq(apply(s, { type: 'play', card: s.players[0].hand[2].iid }).error, 'badTarget');
  eq(snap(s), before);
  eq(s.players[0].mana, 6);
});
test('damage events name the card that caused them', () => {
  const s = fixture({ keepers: ['iva', 'oru'], mana: 4, p0: { hand: ['T08'] }, p1: { board: ['N05'] } });
  const r = apply(s, { type: 'play', card: s.players[0].hand[0].iid }, { record: true });
  eq(r.events.find((e) => e.t === 'damage').card, 'T08');
  eq(CARDS.T08.crew, 'tide');
});
