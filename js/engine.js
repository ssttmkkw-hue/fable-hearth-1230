// Deterministic rules engine. No DOM. All mutation goes through apply().
import { CARDS, KEEPERS } from './cards.js';

export const MAX_HAND = 10, BOARD_SIZE = 5, MAX_MANA = 10, HERO_HP = 30, DECK_SIZE = 24;

// ---------- seeded randomness (mulberry32, state kept on the match) ----------
export function rand(s) {
  let t = (s.rng = (s.rng + 0x6D2B79F5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function shuffle(s, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function clone(s) {
  return {
    ...s,
    players: s.players.map((p) => ({
      ...p,
      hero: { ...p.hero },
      deck: p.deck.map((c) => ({ ...c })),
      hand: p.hand.map((c) => ({ ...c })),
      board: p.board.map((m) => ({ ...m })),
    })),
  };
}

// ---------- event recording ----------
let REC = null;
function emit(s, e) { if (REC) REC.push({ ...e, snap: clone(s) }); }

// ---------- setup ----------
export function createMatch({ seed = 1, decks, first }) {
  const s = { seed, rng: seed | 0, turn: 0, active: 0, first: 0, phase: 'mulligan', winner: null, reason: null, nextId: 1, players: [] };
  for (let i = 0; i < 2; i++) {
    const d = decks[i];
    const cards = d.cards.map((id) => {
      if (!CARDS[id] || CARDS[id].generated) throw new Error('Unknown card ' + id);
      return { iid: 'c' + s.nextId++, id };
    });
    s.players.push({
      keeper: d.keeper, deckName: d.name || '',
      hero: { id: 'h' + i, hp: HERO_HP, maxHp: HERO_HP, armor: 0 },
      deck: cards, hand: [], board: [],
      maxMana: 0, mana: 0, bonus: 0, powerUsed: false, fatigue: 0, mulled: false, fallen: 0, spells: 0,
    });
  }
  s.first = first === 0 || first === 1 ? first : (rand(s) < 0.5 ? 0 : 1);
  s.active = s.first;
  for (const p of s.players) shuffle(s, p.deck);
  for (let i = 0; i < 2; i++) {
    const n = i === s.first ? 3 : 4;
    for (let k = 0; k < n; k++) s.players[i].hand.push(s.players[i].deck.pop());
  }
  return s;
}

// ---------- queries ----------
export const other = (pl) => 1 - pl;
export const atkOf = (m) => Math.max(0, m.atk + (m.temp || 0));
export const availableMana = (p) => p.mana + p.bonus;
/** Salvage: has one of this seat's minions died since the current turn began? */
export const salvageReady = (s, pl) => s.active === pl && s.phase === 'main' && !!s.players[pl].fallen;

/** Slipstream: has this seat already played a spell since the current turn began? */
export const slipReady = (s, pl) => s.active === pl && s.phase === 'main' && !!s.players[pl].spells;

/** Flotilla: does this seat have three or more minions in play right now? */
export const FLOTILLA_SIZE = 3;
export const flotillaReady = (s, pl) => s.active === pl && s.phase === 'main' && s.players[pl].board.length >= FLOTILLA_SIZE;

/** Resound: the minions of this seat that answer each spell it plays. */
export const resounders = (s, pl) => s.players[pl].board.filter((m) => CARDS[m.id].resound);

/** Vigil: the minions of this seat that have not attacked this turn and so will keep their watch when it ends. */
export const vigilants = (s, pl) => (s.active === pl && s.phase === 'main' ? s.players[pl].board.filter((m) => CARDS[m.id].vigil && !m.attacked) : []);

export function findChar(s, id) {
  for (let pl = 0; pl < 2; pl++) {
    const p = s.players[pl];
    if (p.hero.id === id) return { kind: 'hero', pl, obj: p.hero };
    const idx = p.board.findIndex((m) => m.iid === id);
    if (idx >= 0) return { kind: 'minion', pl, obj: p.board[idx], idx };
  }
  return null;
}

export function targetsFor(s, pl, kind) {
  const me = s.players[pl], en = s.players[other(pl)];
  switch (kind) {
    case 'enemyMinion': return en.board.map((m) => m.iid);
    case 'enemyChar': return [en.hero.id, ...en.board.map((m) => m.iid)];
    case 'friendlyMinion':
    case 'otherFriendlyMinion': return me.board.map((m) => m.iid);
    case 'friendlyDamaged': return [
      ...(me.hero.hp < me.hero.maxHp ? [me.hero.id] : []),
      ...me.board.filter((m) => m.hp < m.maxHp).map((m) => m.iid),
    ];
    default: return [];
  }
}

/** Can this hand card be played now? Returns {ok, reason, targets, needsTarget, def}. */
export function playInfo(s, pl, iid) {
  const p = s.players[pl];
  const card = p.hand.find((c) => c.iid === iid);
  if (!card) return { ok: false, reason: 'notInHand' };
  const def = CARDS[card.id];
  const base = { def, targets: [], needsTarget: false };
  if (s.phase !== 'main' || s.active !== pl) return { ...base, ok: false, reason: 'notYourTurn' };
  if (def.cost > availableMana(p)) return { ...base, ok: false, reason: 'mana' };
  if (def.type === 'minion' && p.board.length >= BOARD_SIZE) return { ...base, ok: false, reason: 'boardFull' };
  if (def.needsSlot && p.board.length >= BOARD_SIZE) return { ...base, ok: false, reason: 'boardFull' };
  if (def.target) {
    const targets = targetsFor(s, pl, def.target);
    // Spells require a target. A minion with a targeted Arrival may still be
    // played when nothing is targetable; its Arrival then has no effect.
    if (!targets.length && def.type === 'spell') return { ...base, ok: false, reason: 'noTarget' };
    return { ...base, ok: true, targets, needsTarget: targets.length > 0 };
  }
  return { ...base, ok: true };
}

/** Attack options for a friendly minion: {ok, reason, targets, guarded}. */
export function attackInfo(s, iid) {
  const pl = s.active;
  const m = s.players[pl].board.find((x) => x.iid === iid);
  if (!m || s.phase !== 'main') return { ok: false, reason: 'notYourTurn', targets: [] };
  if (m.attacked) return { ok: false, reason: 'attacked', targets: [] };
  if (atkOf(m) <= 0) return { ok: false, reason: 'noAttack', targets: [] };
  if (m.sleeping && !m.surge) return { ok: false, reason: 'sleeping', targets: [] };
  const en = s.players[other(pl)];
  const guards = en.board.filter((x) => x.guard);
  let targets;
  if (guards.length) targets = guards.map((x) => x.iid);
  else targets = [...en.board.map((x) => x.iid), ...(m.sleeping ? [] : [en.hero.id])];
  if (!targets.length) return { ok: false, reason: 'surgeNoMinion', targets: [] };
  return { ok: true, targets, guarded: guards.length > 0, surgeOnly: !!m.sleeping };
}

export function powerInfo(s, pl) {
  const p = s.players[pl], pw = KEEPERS[p.keeper].power;
  if (s.phase !== 'main' || s.active !== pl) return { ok: false, reason: 'notYourTurn', targets: [] };
  if (p.powerUsed) return { ok: false, reason: 'powerUsed', targets: [] };
  if (pw.cost > availableMana(p)) return { ok: false, reason: 'mana', targets: [] };
  const targets = targetsFor(s, pl, pw.target);
  if (!targets.length) return { ok: false, reason: pw.target === 'friendlyDamaged' ? 'noDamaged' : 'noTarget', targets: [] };
  return { ok: true, targets };
}

/** All legal actions for the active player. compact=true keeps only the rightmost slot. */
export function legalActions(s, { compact = false } = {}) {
  if (s.phase !== 'main') return [];
  const pl = s.active, p = s.players[pl], out = [];
  for (const c of p.hand) {
    const info = playInfo(s, pl, c.iid);
    if (!info.ok) continue;
    const slots = info.def.type === 'minion'
      ? (compact ? [p.board.length] : p.board.map((_, i) => i).concat(p.board.length))
      : [undefined];
    const tgts = info.needsTarget ? info.targets : [undefined];
    for (const slot of slots) for (const target of tgts) {
      const a = { type: 'play', card: c.iid };
      if (slot !== undefined) a.slot = slot;
      if (target !== undefined) a.target = target;
      out.push(a);
    }
  }
  for (const m of p.board) {
    const info = attackInfo(s, m.iid);
    if (info.ok) for (const target of info.targets) out.push({ type: 'attack', source: m.iid, target });
  }
  const pw = powerInfo(s, pl);
  if (pw.ok) for (const target of pw.targets) out.push({ type: 'power', target });
  out.push({ type: 'end' });
  return out;
}

// ---------- resolution primitives ----------
function checkOver(s, why = 'damage') {
  if (s.phase === 'over') return true;
  const d0 = s.players[0].hero.hp <= 0, d1 = s.players[1].hero.hp <= 0;
  if (!d0 && !d1) return false;
  s.phase = 'over';
  s.winner = d0 && d1 ? 'draw' : d0 ? 1 : 0;
  s.reason = why;
  emit(s, { t: 'over', winner: s.winner, reason: why });
  return true;
}

function hit(s, id, n) {
  const c = findChar(s, id);
  if (!c || n <= 0) return null;
  const o = c.obj;
  if (c.kind === 'minion') {
    if (o.shell) { o.shell = false; return { id, n: 0, shell: true }; }
    o.hp -= n;
    // Grit: a minion that is hurt and lives answers once the blow has been settled
    if (CARDS[o.id].grit) o.hurt = true;
    return { id, n };
  }
  const absorbed = Math.min(o.armor, n);
  o.armor -= absorbed;
  o.hp -= n - absorbed;
  return { id, n: n - absorbed, armor: absorbed };
}

export function makeMinion(s, id, iid) {
  const d = CARDS[id];
  return {
    iid: iid || 'c' + s.nextId++, id, atk: d.atk, hp: d.hp, maxHp: d.hp, temp: 0,
    guard: d.kw.includes('guard'), shell: d.kw.includes('shell'), surge: d.kw.includes('surge'),
    sleeping: true, attacked: false,
  };
}

function drawCard(s, pl) {
  const p = s.players[pl];
  if (!p.deck.length) {
    p.fatigue++;
    const h = hit(s, p.hero.id, p.fatigue);
    emit(s, { t: 'fatigue', pl, n: p.fatigue, hits: [h] });
    return checkOver(s, 'fatigue');
  }
  const card = p.deck.pop();
  if (p.hand.length >= MAX_HAND) emit(s, { t: 'burn', pl, card: card.id });
  else { p.hand.push(card); emit(s, { t: 'draw', pl, iid: card.iid, card: card.id }); }
  return false;
}

function doOp(s, op, ctx) {
  const pl = ctx.pl, me = s.players[pl], en = s.players[other(pl)];
  const pick = (who) => {
    switch (who) {
      case 'target': return ctx.target && findChar(s, ctx.target) ? [ctx.target] : [];
      case 'enemyHero': return [en.hero.id];
      case 'hero': return [me.hero.id];
      case 'allEnemyMinions': return en.board.map((m) => m.iid);
      case 'allMinions': return [...me.board, ...en.board].map((m) => m.iid);
      case 'allFriendly': return me.board.map((m) => m.iid);
      case 'otherFriendly': return me.board.filter((m) => m.iid !== ctx.src).map((m) => m.iid);
      case 'self': return me.board.some((m) => m.iid === ctx.src) ? [ctx.src] : [];
      default: return [];
    }
  };
  switch (op.op) {
    case 'damage': {
      const hits = pick(op.who).map((id) => hit(s, id, op.n)).filter(Boolean);
      if (hits.length) emit(s, { t: 'damage', hits, src: ctx.src, pl, fx: ctx.fx, card: ctx.card });
      break;
    }
    case 'heal': {
      for (const id of pick(op.who)) {
        const o = findChar(s, id).obj, n = Math.min(op.n, o.maxHp - o.hp);
        if (n > 0) o.hp += n;
        emit(s, { t: 'heal', id, n, src: ctx.src, pl });
      }
      break;
    }
    case 'armor': me.hero.armor += op.n; emit(s, { t: 'armor', pl, id: me.hero.id, n: op.n }); break;
    case 'summon': {
      const ids = [];
      for (let i = 0; i < op.n && me.board.length < BOARD_SIZE; i++) {
        const m = makeMinion(s, 'WICK');
        me.board.push(m); ids.push(m.iid);
      }
      emit(s, { t: 'summon', pl, ids, lost: op.n - ids.length });
      break;
    }
    case 'draw':
      for (let i = 0; i < op.n; i++) if (drawCard(s, pl)) break;
      break;
    case 'buff': {
      const ids = pick(op.who);
      for (const id of ids) { const m = findChar(s, id).obj; m.atk += op.atk; m.hp += op.hp; m.maxHp += op.hp; }
      if (ids.length) emit(s, { t: 'buff', ids, atk: op.atk, hp: op.hp, pl });
      break;
    }
    case 'tempAtk': {
      const ids = pick(op.who);
      for (const id of ids) findChar(s, id).obj.temp += op.n;
      if (ids.length) emit(s, { t: 'buff', ids, atk: op.n, hp: 0, temp: true, pl });
      break;
    }
    case 'grant': {
      const ids = pick(op.who);
      for (const id of ids) { const m = findChar(s, id).obj; for (const k of op.kw) m[k] = true; }
      if (ids.length) emit(s, { t: 'grant', ids, kw: op.kw, pl });
      break;
    }
    case 'mana': me.bonus += op.n; emit(s, { t: 'mana', pl, n: op.n }); break;
    default: throw new Error('Unknown op ' + op.op);
  }
}

// Remove every dead minion together, queueing Last Lights active side first, left to right,
// then the Grit of the hurt survivors.
function sweep(s, q) {
  const dead = [];
  for (const pl of [s.active, other(s.active)]) {
    for (const m of s.players[pl].board) if (m.hp <= 0) dead.push({ pl, m });
  }
  // Grit: every minion that took damage and is still standing answers once for that blow, active side
  // first, left to right, after the Last Lights of the minions that fell with it.
  const gritty = [];
  for (const pl of [s.active, other(s.active)]) {
    for (const m of s.players[pl].board) if (m.hurt) { delete m.hurt; if (m.hp > 0) gritty.push({ pl, m }); }
  }
  if (dead.length) sweepDead(s, q, dead);
  for (const { pl, m } of gritty) q.push({ kind: 'grit', ops: CARDS[m.id].grit, ctx: { pl, src: m.iid, card: m.id, fx: 'grit' } });
}
function sweepDead(s, q, dead) {
  for (const p of s.players) p.board = p.board.filter((m) => m.hp > 0);
  // Salvage counts a seat's own losses this turn; a broken Shell is not a death and never gets here.
  for (const d of dead) s.players[d.pl].fallen = (s.players[d.pl].fallen || 0) + 1;
  emit(s, { t: 'deaths', ids: dead.map((d) => d.m.iid), cards: dead.map((d) => d.m.id), pls: dead.map((d) => d.pl) });
  for (const { pl, m } of dead) {
    const ll = CARDS[m.id].lastLight;
    if (ll) q.push({ kind: 'lastLight', ops: ll, ctx: { pl, src: m.iid, card: m.id, fx: 'lastLight' } });
  }
}

// Check heroes, clear the dead, then drain the FIFO Last Light queue.
function settle(s) {
  const q = [];
  for (;;) {
    if (checkOver(s)) return;
    sweep(s, q);
    if (!q.length) return;
    const e = q.shift();
    if (e.kind === 'grit') {
      // a Grit minion that has left play since the blow does nothing
      if (!s.players[e.ctx.pl].board.some((m) => m.iid === e.ctx.src)) continue;
      emit(s, { t: 'grit', card: e.ctx.card, pl: e.ctx.pl, src: e.ctx.src });
    } else emit(s, { t: 'trigger', kind: 'lastLight', card: e.ctx.card, pl: e.ctx.pl, src: e.ctx.src });
    for (const op of e.ops) {
      doOp(s, op, e.ctx);
      if (checkOver(s)) return;
      sweep(s, q);
    }
  }
}

function runOps(s, ops, ctx) {
  for (const op of ops) {
    if (s.phase === 'over') return;
    doOp(s, op, ctx);
    settle(s);
  }
}

function pay(p, cost) {
  const fromBonus = Math.min(p.bonus, cost);
  p.bonus -= fromBonus;
  p.mana -= cost - fromBonus;
}

function startTurn(s) {
  const p = s.players[s.active];
  s.turn++;
  p.maxMana = Math.min(MAX_MANA, p.maxMana + 1);
  p.mana = p.maxMana;
  p.bonus = 0;
  p.powerUsed = false;
  for (const q of s.players) { q.fallen = 0; q.spells = 0; }
  for (const m of p.board) { m.sleeping = false; m.attacked = false; }
  emit(s, { t: 'turn', pl: s.active, turn: s.turn });
  drawCard(s, s.active);
}

// ---------- validation ----------
function validate(s, a) {
  if (!a || typeof a !== 'object') return 'badAction';
  if (s.phase === 'over') return 'gameOver';
  if (a.type === 'concede') return a.player === 0 || a.player === 1 ? null : 'badAction';
  if (a.type === 'mulligan') {
    if (s.phase !== 'mulligan') return 'notMulligan';
    const p = s.players[a.player];
    if (!p || p.mulled) return 'badAction';
    const ids = a.replace || [];
    if (new Set(ids).size !== ids.length) return 'badAction';
    return ids.every((id) => p.hand.some((c) => c.iid === id)) ? null : 'notInHand';
  }
  if (s.phase !== 'main') return 'notYourTurn';
  const pl = s.active, p = s.players[pl];
  switch (a.type) {
    case 'end': return null;
    case 'play': {
      const info = playInfo(s, pl, a.card);
      if (!info.ok) return info.reason;
      if (info.def.type === 'minion') {
        if (a.slot !== undefined && !(Number.isInteger(a.slot) && a.slot >= 0 && a.slot <= p.board.length)) return 'badSlot';
      } else if (a.slot !== undefined) return 'badSlot';
      if (info.needsTarget) return info.targets.includes(a.target) ? null : 'badTarget';
      return a.target === undefined || a.target === null ? null : 'badTarget';
    }
    case 'attack': {
      const info = attackInfo(s, a.source);
      if (!info.ok) return info.reason;
      if (info.targets.includes(a.target)) return null;
      return info.guarded ? 'guard' : info.surgeOnly ? 'surgeHero' : 'badTarget';
    }
    case 'power': {
      const info = powerInfo(s, pl);
      if (!info.ok) return info.reason;
      return info.targets.includes(a.target) ? null : 'badTarget';
    }
    default: return 'badAction';
  }
}

// ---------- the single entry point ----------
/** Validate and resolve an action. Returns {ok:false,error} without mutation, or {ok:true,events}. */
export function apply(s, a, { record = false } = {}) {
  const error = validate(s, a);
  if (error) return { ok: false, error };
  const prev = REC;
  REC = record ? [] : null;
  try {
    resolve(s, a);
    return { ok: true, events: REC || [] };
  } finally { REC = prev; }
}

function resolve(s, a) {
  const pl = s.active, p = s.players[pl];
  switch (a.type) {
    case 'concede':
      s.phase = 'over'; s.winner = other(a.player); s.reason = 'concede';
      emit(s, { t: 'over', winner: s.winner, reason: 'concede' });
      return;
    case 'mulligan': {
      const q = s.players[a.player], aside = [];
      const ids = a.replace || [];
      // Replacements come from the remaining deck before the set-aside cards return.
      q.hand = q.hand.map((c) => {
        if (!ids.includes(c.iid)) return c;
        aside.push(c);
        return q.deck.pop();
      });
      q.deck.push(...aside);
      if (aside.length) shuffle(s, q.deck);
      q.mulled = true;
      emit(s, { t: 'mulligan', pl: a.player, count: aside.length });
      if (s.players.every((x) => x.mulled)) {
        const second = other(s.first);
        s.players[second].hand.push({ iid: 'c' + s.nextId++, id: 'BELL' });
        s.phase = 'main';
        s.active = s.first;
        emit(s, { t: 'begin', first: s.first });
        startTurn(s);
      }
      return;
    }
    case 'end': {
      emit(s, { t: 'endTurn', pl });
      // Vigil: each minion of the seat ending its turn that did not attack keeps its watch, left to right.
      // The watchers are fixed as the turn ends; one that is gone by its own moment does nothing.
      for (const iid of p.board.filter((m) => CARDS[m.id].vigil && !m.attacked).map((m) => m.iid)) {
        const m = p.board.find((x) => x.iid === iid);
        if (!m) continue;
        emit(s, { t: 'vigil', pl, card: m.id, src: iid });
        runOps(s, CARDS[m.id].vigil, { pl, src: iid, card: m.id, fx: 'vigil' });
        if (s.phase === 'over') return;
      }
      for (const q of s.players) for (const m of q.board) m.temp = 0;
      p.bonus = 0;
      s.active = other(pl);
      startTurn(s);
      return;
    }
    case 'play': {
      const i = p.hand.findIndex((c) => c.iid === a.card);
      const card = p.hand[i], def = CARDS[card.id];
      pay(p, def.cost);
      p.hand.splice(i, 1);
      const ctx = { pl, src: card.iid, target: a.target, card: card.id };
      // Salvage is read before anything resolves: a death this card causes cannot switch on its own bonus.
      const salvage = !!def.salvage && !!p.fallen;
      // Slipstream likewise: only a spell played before this card counts, so a spell never enables itself.
      const slipstream = !!def.slipstream && !!p.spells;
      if (def.type === 'spell') p.spells = (p.spells || 0) + 1;
      // Flotilla counts the row before this card lands, so a minion never counts itself and a
      // summoning spell never counts its own Wicklings.
      const flotilla = !!def.flotilla && p.board.length >= FLOTILLA_SIZE;
      // Resound: the minions that hear a spell are the ones in play when it is cast, left to right.
      const hearers = def.type === 'spell' ? p.board.filter((m) => CARDS[m.id].resound).map((m) => m.iid) : [];
      if (def.type === 'minion') {
        const slot = a.slot === undefined ? p.board.length : a.slot;
        p.board.splice(slot, 0, makeMinion(s, card.id, card.iid));
        emit(s, { t: 'play', pl, card: card.id, iid: card.iid, slot, target: a.target, salvage, slipstream, flotilla });
        if (def.arrival) runOps(s, def.arrival, ctx);
      } else {
        emit(s, { t: 'play', pl, card: card.id, iid: card.iid, target: a.target, salvage, slipstream, flotilla });
        ctx.src = p.hero.id;
        runOps(s, def.spell, ctx);
      }
      if (salvage && s.phase !== 'over') {
        emit(s, { t: 'salvage', pl, card: card.id, src: card.iid, minion: def.type === 'minion' });
        runOps(s, def.salvage, { ...ctx, fx: 'salvage' });
      }
      if (slipstream && s.phase !== 'over') {
        emit(s, { t: 'slipstream', pl, card: card.id, src: card.iid, minion: def.type === 'minion' });
        runOps(s, def.slipstream, { ...ctx, fx: 'slipstream' });
      }
      if (flotilla && s.phase !== 'over') {
        emit(s, { t: 'flotilla', pl, card: card.id, src: card.iid, minion: def.type === 'minion' });
        runOps(s, def.flotilla, { ...ctx, fx: 'flotilla' });
      }
      // The spell and its bonuses are finished; now each hearer that is still in play answers once.
      for (const iid of hearers) {
        if (s.phase === 'over') break;
        const m = p.board.find((x) => x.iid === iid);
        if (!m) continue;
        emit(s, { t: 'resound', pl, card: m.id, src: iid, by: card.id });
        runOps(s, CARDS[m.id].resound, { pl, src: iid, card: m.id, fx: 'resound' });
      }
      return;
    }
    case 'attack': {
      const m = findChar(s, a.source).obj, t = findChar(s, a.target);
      m.attacked = true;
      emit(s, { t: 'attack', pl, src: a.source, target: a.target });
      const out = atkOf(m), back = t.kind === 'minion' ? atkOf(t.obj) : 0;
      const hits = [hit(s, a.target, out), hit(s, a.source, back)].filter(Boolean);
      if (hits.length) emit(s, { t: 'damage', hits, pl, combat: true });
      settle(s);
      // Sortie: the attacker pays once the whole attack has settled (deaths, Last Lights, Grit), if it is still in play.
      if (s.phase !== 'over' && CARDS[m.id].sortie && p.board.some((x) => x.iid === a.source)) {
        emit(s, { t: 'sortie', pl, card: m.id, src: a.source, target: a.target });
        runOps(s, CARDS[m.id].sortie, { pl, src: a.source, card: m.id, fx: 'sortie' });
      }
      return;
    }
    case 'power': {
      const pw = KEEPERS[p.keeper].power;
      pay(p, pw.cost);
      p.powerUsed = true;
      emit(s, { t: 'power', pl, target: a.target });
      runOps(s, pw.ops, { pl, src: p.hero.id, target: a.target, fx: 'power' });
      return;
    }
  }
}
