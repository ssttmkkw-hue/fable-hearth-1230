// Presentation and input. Rules live in engine.js; this file only submits actions
// and replays the ordered events they produce. Correctness never waits on animation.
import { CARDS, KEEPERS } from './cards.js';
import * as E from './engine.js';
import { chooseAction, chooseMulligan } from './ai.js';
import { T, reasonText, describe } from './strings.js';
import { cardArt, keeperArt, ICON } from './art.js';
import * as D from './decks.js';
import { $, h, esc, makeCard, cardLabel, glossary, curveHtml, openSheet, closeSheet, dismissSheet, sheetOpen, confirmSheet, toast, showScreen } from './dom.js';
import { initDeckUi, openMatchup, openDecks, editSelected, renderNotice, deckEscape } from './deckui.js';


const params = new URLSearchParams(location.search);
const AUTO = params.get('auto') === '1';
const SPEED = Math.max(0.05, +params.get('speed') || 1);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const dur = (n) => (reduced.matches ? Math.min(n, 80) : n) / SPEED;
const sleep = (n) => new Promise((r) => setTimeout(r, dur(n)));
const EASE = 'cubic-bezier(.2,.8,.2,1)';
const desktop = matchMedia('(min-width: 1100px) and (min-height: 620px)');
/** Last input family, so keyboard players get focus moved for them and pointer players do not. */
let lastInput = 'pointer';
let drag = null;

const G = {
  state: null, view: null, busy: true, sel: null, human: 0, matchId: 0,
  log: [], names: {}, actions: [], seed: 0, resultShown: false,
};
window.__wh = { get state() { return G.state; }, get seed() { return G.seed; }, get actions() { return G.actions; }, get busy() { return G.busy; }, get log() { return G.log; },
  // development diagnostics: re-render after a test mutates the match directly
  refresh() { G.view = G.state; G.busy = false; G.sel = null; render(); } };

// ---------- library (decks, selection, settings) ----------
function safeStorage() {
  try { return window.localStorage; } catch { return { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }; }
}
const LIB = D.createLibrary(safeStorage());
window.__wh.lib = LIB;

// ---------- home ----------
function duelSide(deck, mine, auto) {
  const k = KEEPERS[deck.keeper];
  return `<button type="button" class="duel-side ${mine ? 'mine' : 'theirs'} crew-${k.crew}" data-side="${mine ? 'mine' : 'theirs'}">
    <span class="k-art">${keeperArt(k.id)}</span>
    <span class="k-body">
      <span class="duel-label">${mine ? T.yourDeck : T.against}${auto ? ` · ${T.autoOpp}` : ''}</span>
      <span class="k-name">${k.name}<small>${k.title} · ${k.crewName} crew</small></span>
      <span class="k-deck">${esc(deck.name)}${deck.preset ? '' : ' <span class="badge">Custom</span>'}</span>
      ${mine ? `${curveHtml(D.histogram(deck), 'mini')}<span class="k-blurb">${esc(deck.blurb || T.minionsSpells(D.histogram(deck).minions, D.histogram(deck).spells))}</span>` : ''}
      <span class="k-power"><i class="pw-ico">${ICON[k.id === 'iva' ? 'rivet' : 'rain']}</i><b>${k.power.name}</b> (2): ${k.power.text}</span>
    </span></button>`;
}
function renderHome() {
  LIB.fixSelection();
  $('home-title').textContent = T.title;
  $('home-tagline').textContent = T.tagline;
  $('btn-play').textContent = T.play;
  $('btn-decks').textContent = T.decks;
  const mine = LIB.playerDeck(), opp = LIB.opponentDeck();
  $('home-duel').innerHTML = duelSide(mine, true) + '<span class="duel-vs" aria-hidden="true">vs</span>' + duelSide(opp, false, LIB.selection.opponent === D.AUTO);
  renderNotice($('home-notice'));
}
function goHome() {
  G.matchId++;
  cancelDrag();
  G.state = null; G.sel = null;
  updateTether();
  closeSheet();
  $('fx').replaceChildren();
  $('banner').className = '';
  showScreen('home');
  renderHome();
  $('btn-play').focus({ preventScroll: true });
}
$('btn-play').onclick = () => openMatchup();
$('btn-decks').onclick = () => openDecks();
$('home-duel').addEventListener('click', (e) => { if (e.target.closest('.duel-side')) openMatchup(); });

// ---------- match lifecycle ----------
function startMatch() {
  G.matchId++;
  const seedParam = params.get('seed');
  G.seed = seedParam && G.matchId === 1 ? +seedParam | 0 : (crypto.getRandomValues(new Uint32Array(1))[0] | 0);
  // Validate again right before every match: a stale or illegal selection falls back to a starter.
  LIB.fixSelection();
  const decks = [LIB.playerDeck(), LIB.opponentDeck()];
  if (!decks.every(D.isValid)) { toast(T.deckInvalid); goHome(); return; }
  G.state = E.createMatch({ seed: G.seed, decks: decks.map((d) => ({ keeper: d.keeper, name: d.name, cards: D.expand(d) })) });
  Object.assign(G, { view: E.clone(G.state), busy: true, sel: null, log: [], names: {}, actions: [], resultShown: false });
  $('fx').replaceChildren();
  for (const id of ['row-0', 'row-1', 'hand']) { $(id).replaceChildren(); $(id)._m = null; }
  cancelDrag();
  $('sl-list').replaceChildren(); $('sl-list').dataset.last = '';
  railIdle();
  closeSheet();
  showScreen('battle');
  buildZones();
  render();
  openMulligan();
}

function openMulligan() {
  const id = G.matchId, p = G.state.players[G.human];
  const marks = new Set();
  const n = h('div', 'mull', `<h2>${T.mulliganTitle}</h2><p class="seat">${G.state.first === G.human ? T.first : T.second}</p><p class="hint">${T.mulliganHint}</p><div class="mull-cards"></div><button class="btn primary big" data-ok data-focus></button>`);
  const wrap = n.querySelector('.mull-cards'), ok = n.querySelector('[data-ok]');
  const label = () => { ok.textContent = marks.size ? T.replaceN(marks.size) : T.keepAll; };
  for (const c of p.hand) {
    const def = CARDS[c.id], b = makeCard(def, 'button');
    b.classList.add('full');
    b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', cardLabel(def));
    b.append(h('span', 'stamp', T.replaceMark));
    b.onclick = () => {
      marks.has(c.iid) ? marks.delete(c.iid) : marks.add(c.iid);
      b.setAttribute('aria-pressed', String(marks.has(c.iid)));
      label();
    };
    wrap.append(b);
  }
  label();
  let done = false;
  const confirm = async () => {
    if (done || id !== G.matchId) return;
    done = true;
    ok.disabled = true;
    const events = [];
    const before = p.hand.map((c) => c.iid);
    const mine = { type: 'mulligan', player: G.human, replace: [...marks] };
    const theirs = { type: 'mulligan', player: 1 - G.human, replace: chooseMulligan(G.state, 1 - G.human) };
    let after = null;
    for (const a of [mine, theirs]) {
      const r = E.apply(G.state, a, { record: true });
      if (r.ok) { G.actions.push(a); events.push(...r.events); }
      if (a === mine) after = G.state.players[G.human].hand.slice(0, before.length);
    }
    // Only the marked cards leave; replacements are revealed in the same places before the opening draw.
    if (marks.size && after) {
      ok.textContent = T.replacing;
      const btns = [...wrap.children];
      btns.forEach((b, i) => { b.disabled = true; if (marks.has(before[i])) b.classList.add('away'); });
      await sleep(320);
      if (id !== G.matchId) return;
      btns.forEach((b, i) => {
        if (!marks.has(before[i]) || !after[i]) return;
        const def = CARDS[after[i].id], nb = makeCard(def);
        nb.classList.add('full', 'fresh');
        nb.setAttribute('aria-label', cardLabel(def));
        nb.append(h('span', 'stamp new', T.newCard));
        b.replaceWith(nb);
      });
      await sleep(1100);
      if (id !== G.matchId) return;
    }
    closeSheet();
    await playEvents(events, id);
    if (id !== G.matchId) return;
    settle();
  };
  ok.onclick = confirm;
  openSheet(n, { dismiss: false, cls: 'wide', label: T.mulliganTitle });
  if (AUTO) setTimeout(confirm, 50);
}

/** Submit a human action. Rejected actions change nothing. */
async function run(action) {
  if (G.busy || !G.state) return false;
  const r = E.apply(G.state, action, { record: true });
  if (!r.ok) { toast(reasonText(r.error)); return false; }
  G.actions.push(action);
  G.sel = null;
  G.busy = true;
  const id = G.matchId;
  await playEvents(r.events, id);
  if (id !== G.matchId) return true;
  settle();
  return true;
}

// After any resolved batch: show the result, hand over to the bot, or unlock input.
function settle() {
  const s = G.state;
  G.view = s;
  if (s.phase === 'over') { G.busy = true; render(); showResult(); return; }
  if (s.active !== G.human || AUTO) { botLoop(); return; }
  G.busy = false;
  render();
  keyFocus();
}

async function botLoop() {
  const id = G.matchId, s = G.state;
  G.busy = true;
  render();
  let n = 0;
  while (s.phase === 'main' && (s.active !== G.human || AUTO)) {
    await sleep(480);
    if (id !== G.matchId) return;
    const seat = s.active;
    let a = { type: 'end' };
    if (n++ <= 60) { try { a = chooseAction(s); } catch (err) { console.error('bot', err); } }
    if (a.type === 'attack') {
      setStatus('intent', T.intent(cap(nameOf(a.source)), nameOf(a.target)));
      await sleep(380);
      if (id !== G.matchId) return;
    }
    let r = E.apply(s, a, { record: true });
    if (!r.ok) { a = { type: 'end' }; r = E.apply(s, a, { record: true }); }
    G.actions.push(a);
    await playEvents(r.events, id);
    if (id !== G.matchId) return;
    $('status').dataset.kind = '';
    render();
    if (s.active !== seat) n = 0;
  }
  settle();
}

// ---------- event playback ----------
async function playEvents(events, id) {
  for (const ev of events) {
    if (id !== G.matchId) return;
    // The rules state is already final. A failed cue is reported and skipped; it must never strand the turn.
    try { await animate(ev); } catch (err) { console.error('playback', ev.t, err); G.view = ev.snap; }
  }
}
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
function nameOf(id) {
  if (id === 'h' + G.human) return 'your keeper';
  if (id === 'h' + (1 - G.human)) return 'the enemy keeper';
  return G.names[id] || 'a minion';
}
function remember(v) {
  v.players.forEach((p, pl) => {
    for (const m of p.board) G.names[m.iid] = `${pl === G.human ? 'your' : 'enemy'} ${CARDS[m.id].name}`;
  });
}
function logEvent(ev) {
  remember(ev.snap);
  const text = describe(ev, G.human, nameOf);
  if (!text) return null;
  const entry = { turn: ev.snap.turn, side: ev.snap.phase === 'mulligan' ? null : ev.snap.active, text: cap(text) };
  if (ev.t === 'endTurn') entry.side = ev.pl;
  G.log.push(entry);
  appendSide(entry);
  return entry;
}
const ledgerTag = (e) => (e.side == null ? 'Setup' : `${T.turnN(e.turn)} · ${e.side === G.human ? T.you : T.opp}`);
const ledgerCls = (e) => (e.side === G.human ? 'mine' : e.side == null ? '' : 'theirs');
function appendSide(e) {
  const ol = $('sl-list'), tag = ledgerTag(e);
  if (ol.dataset.last !== tag) { ol.append(h('li', 'l-head ' + ledgerCls(e), tag)); ol.dataset.last = tag; }
  const li = h('li', 'l-line');
  li.textContent = e.text;
  ol.append(li);
  ol.scrollTop = ol.scrollHeight;
}
function show(v) { G.view = v; render(); }
const elFor = (id) => document.querySelector(`#battle [data-id="${id}"]`);
function center(el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }

function pop(id, text, cls, delay = 0) {
  const el = elFor(id);
  if (!el) return;
  const c = center(el), n = h('div', 'pop ' + cls, text);
  n.style.left = c.x + 'px'; n.style.top = c.y + 'px';
  n.style.animationDelay = dur(delay) + 'ms';
  n.style.animationDuration = Math.max(dur(700), 250) + 'ms';
  $('fx').append(n);
  n.addEventListener('animationend', () => n.remove());
  setTimeout(() => n.remove(), 2500);
}
function flash(id, cls, time = 420) {
  const el = elFor(id);
  if (!el) return;
  el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), time);
}
function popHits(hits) {
  hits.filter(Boolean).forEach((x, i) => {
    if (x.shell) { pop(x.id, 'Shell breaks', 'shellbreak', i * 70); flash(x.id, 'crack'); return; }
    if (x.armor) pop(x.id, `−${x.armor} armor`, 'armor', i * 70);
    if (x.n) pop(x.id, '−' + x.n, 'dmg', i * 70 + (x.armor ? 140 : 0));
    flash(x.id, 'hit');
  });
}
async function bolts(src, hits, cls) {
  const from = elFor(src);
  if (!from || reduced.matches) return;
  const a = center(from), list = [];
  for (const x of hits) {
    const to = elFor(x.id);
    if (!to || to === from) continue;
    const b = center(to), n = h('div', 'bolt ' + cls);
    $('fx').append(n);
    const mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.18, my = (a.y + b.y) / 2 - Math.abs(b.x - a.x) * 0.18 - 24;
    n.animate([
      { transform: `translate(${a.x}px,${a.y}px) scale(.6)`, opacity: 0.4 },
      { transform: `translate(${mx}px,${my}px) scale(1.15)`, opacity: 1 },
      { transform: `translate(${b.x}px,${b.y}px) scale(.9)`, opacity: 1 },
    ], { duration: dur(300), easing: 'ease-in-out', fill: 'forwards' });
    list.push(n);
  }
  // Timers, not animation callbacks, pace the sequence: a throttled or cancelled animation must never strand a turn.
  if (list.length) await sleep(300);
  for (const n of list) n.remove();

}
async function lunge(src, target) {
  const a = elFor(src), b = elFor(target);
  if (!a || !b) return;
  if (reduced.matches) { flash(src, 'hit'); return; }
  const p = center(a), q = center(b), dx = q.x - p.x, dy = q.y - p.y;
  a.classList.add('lunging');
  const an = a.animate([
    { transform: 'translate(0,0)' },
    { transform: `translate(${-dx * 0.1}px,${-dy * 0.1}px) scale(1.04)`, offset: 0.17 },
    { transform: `translate(${dx * 0.78}px,${dy * 0.78}px) scale(1.1)`, offset: 0.46, easing: EASE },
    { transform: `translate(${dx * 0.78}px,${dy * 0.78}px) scale(1.1)`, offset: 0.58 },
    { transform: 'translate(0,0)' },
  ], { duration: dur(370), easing: 'ease-in-out' });
  setTimeout(() => { an.cancel(); a.classList.remove('lunging'); }, dur(370) + 30);
  await sleep(175);
}
async function reveal(ev) {
  const def = CARDS[ev.card], c = makeCard(def);
  c.classList.add('full', 'reveal');
  $('fx').append(c);
  await sleep(def.type === 'spell' ? 1050 : 850);
  c.classList.add('out');
  setTimeout(() => c.remove(), 220);
}
let bannerTimer = 0;
function banner(text, mine) {
  const b = $('banner');
  b.textContent = text;
  b.className = 'show ' + (mine ? 'mine' : 'theirs');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { b.className = ''; }, Math.max(dur(900), 200));
}

async function animate(ev) {
  const me = G.human;
  const entry = logEvent(ev);
  switch (ev.t) {
    case 'turn':
      show(ev.snap);
      banner(ev.pl === me ? T.yourTurn : T.oppTurn, ev.pl === me);
      flash('mana-sweep', 'x');
      await sleep(480);
      break;
    case 'draw': show(ev.snap); await sleep(ev.pl === me ? 300 : 160); break;
    case 'burn': show(ev.snap); toast(entry.text); await sleep(600); break;
    case 'fatigue': show(ev.snap); popHits(ev.hits); toast(entry.text); await sleep(650); break;
    case 'play':
      if (ev.pl !== me) await reveal(ev);
      show(ev.snap);
      await sleep(CARDS[ev.card].type === 'minion' ? 300 : 120);
      break;
    case 'power': show(ev.snap); flash('pw' + ev.pl, 'cast', 500); await sleep(120); break;
    case 'attack': show(ev.snap); await lunge(ev.src, ev.target); break;
    case 'damage':
      if (!ev.combat && ev.src) await bolts(ev.src, ev.hits.filter(Boolean), ev.snap.players[ev.pl].keeper === 'iva' ? 'coal' : 'water');
      show(ev.snap);
      popHits(ev.hits);
      if (ev.hits.some((x) => x && x.n >= 4 && x.id[0] === 'h') && !reduced.matches) { const b = $('battle'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 400); }
      await sleep(ev.combat ? 360 : 420);
      break;
    case 'heal': show(ev.snap); if (ev.n) { pop(ev.id, '+' + ev.n, 'heal'); flash(ev.id, 'mend'); } await sleep(380); break;
    case 'armor': show(ev.snap); pop(ev.id, `+${ev.n} armor`, 'armor'); await sleep(380); break;
    case 'summon': show(ev.snap); await sleep(280); break;
    case 'buff':
      show(ev.snap);
      ev.ids.forEach((id, i) => { pop(id, `+${ev.atk}${ev.hp ? '/+' + ev.hp : ''}`, 'buff', i * 70); flash(id, 'mend'); });
      await sleep(360);
      break;
    case 'grant': show(ev.snap); ev.ids.forEach((id) => pop(id, 'Shell + Guard', 'buff')); await sleep(360); break;
    case 'mana': show(ev.snap); await sleep(220); break;
    case 'deaths':
      for (const id of ev.ids) { const el = elFor(id); if (el) el.classList.add('dying'); }
      await sleep(300);
      show(ev.snap);
      await sleep(160);
      break;
    case 'trigger': await sleep(140); break;
    case 'over': {
      show(ev.snap);
      const lost = ev.winner === 'draw' ? [0, 1] : [1 - ev.winner];
      for (const pl of lost) { const el = elFor('h' + pl); if (el) el.classList.add('dark'); }
      await sleep(800);
      break;
    }
    default: show(ev.snap);
  }
}

// ---------- static battle furniture ----------
function buildZones() {
  for (const pl of [0, 1]) {
    const k = KEEPERS[G.state.players[pl].keeper], mine = pl === G.human;
    const zone = $('zone-' + (mine ? 0 : 1));
    zone.innerHTML = `
      <button type="button" class="hero crew-${k.crew}" data-id="h${pl}">
        <span class="h-art">${keeperArt(k.id)}</span>
        <span class="h-name">${k.name}</span>
        <span class="h-armor" hidden></span><span class="h-hp"></span>
      </button>
      <button type="button" class="power crew-${k.crew}" data-id="pw${pl}" data-power="${pl}">
        <span class="p-ico">${ICON[k.id === 'iva' ? 'rivet' : 'rain']}</span><span class="p-cost">${k.power.cost}</span>
        <span class="p-name">${k.power.name}</span>
      </button>`;
  }
  $('btn-end').textContent = T.endTurn;
  $('btn-cancel').textContent = T.cancel;
  $('sl-title').textContent = T.ledger;
}

function sync(container, items, key, make, update) {
  const map = container._m || (container._m = new Map());
  const seen = new Set();
  let prev = null;
  for (const it of items) {
    const k = key(it);
    let el = map.get(k);
    if (!el) {
      el = make(it);
      map.set(k, el);
      el.classList.add('enter');
      el.addEventListener('animationend', () => el.classList.remove('enter'), { once: true });
    }
    update(el, it);
    seen.add(k);
    let want = prev ? prev.nextSibling : container.firstChild;
    while (want && want.classList.contains('ghost')) want = want.nextSibling;
    if (el !== want) container.insertBefore(el, want);
    prev = el;
  }
  for (const [k, el] of map) if (!seen.has(k)) { el.remove(); map.delete(k); }
}

function setStatus(kind, text) {
  const s = $('status');
  if (s.dataset.kind === kind && s.dataset.text === text) return;
  s.dataset.kind = kind; s.dataset.text = text;
  const ico = { your: '◆', think: '…', resolve: '⟳', target: '◎', intent: '⚔', over: '■' }[kind] || '';
  s.innerHTML = `<i aria-hidden="true">${ico}</i> ${text}`;
  const rp = $('rail-phase');
  rp.dataset.kind = kind;
  rp.innerHTML = `<i aria-hidden="true">${ico}</i><b>${T.phase[kind] || ''}</b><span>${text}</span>`;
}

// ---------- render ----------
function render() {
  const v = G.view;
  if (!v) return;
  const me = G.human, p = v.players[me], o = v.players[1 - me];
  const myTurn = v.phase === 'main' && v.active === me, canAct = myTurn && !G.busy && !AUTO;
  const sel = canAct ? G.sel : (G.sel = null);
  const targets = sel && sel.mode === 'target' ? sel.targets : null;
  const battle = $('battle');
  battle.classList.toggle('targeting', !!targets);
  battle.classList.toggle('placing', !!sel && sel.mode === 'place');
  battle.classList.toggle('my-turn', myTurn);
  battle.classList.toggle('dragging', !!drag);
  battle.classList.toggle('drop-ok', !!drag && drag.mode !== 'aim' && !!drag.over);

  // opponent strip
  $('opp-backs').innerHTML = '<i></i>'.repeat(Math.min(o.hand.length, 6));
  $('opp-hand').textContent = `${T.hand} ${o.hand.length}`;
  $('opp-deck').textContent = o.deck.length ? `${T.deck} ${o.deck.length}` : T.fatigueNext(o.fatigue + 1);
  $('opp-deck').classList.toggle('warn', !o.deck.length);
  $('opp-deck').title = o.deck.length ? '' : T.fatigueLong(o.fatigue + 1);
  $('opp-mana').textContent = `${o.mana + o.bonus}/${o.maxMana}`;
  $('opp-mana').setAttribute('aria-label', `Opponent mana ${o.mana + o.bonus} of ${o.maxMana}`);
  $('my-deck').textContent = p.deck.length ? `${T.deck} ${p.deck.length}` : T.fatigueNext(p.fatigue + 1);
  $('my-deck').classList.toggle('warn', !p.deck.length);
  $('my-deck').title = p.deck.length ? '' : T.fatigueLong(p.fatigue + 1);

  // heroes and powers
  for (const pl of [0, 1]) {
    const q = v.players[pl], k = KEEPERS[q.keeper], el = elFor('h' + pl);
    if (!el) continue;
    el.querySelector('.h-hp').textContent = Math.max(q.hero.hp, 0);
    el.querySelector('.h-hp').classList.toggle('hurt', q.hero.hp < q.hero.maxHp);
    const ar = el.querySelector('.h-armor');
    ar.hidden = !q.hero.armor; ar.textContent = q.hero.armor;
    el.setAttribute('aria-label', `${pl === me ? 'Your keeper' : 'Enemy keeper'} ${k.name}, ${q.hero.hp} health${q.hero.armor ? `, ${q.hero.armor} armor` : ''}`);
    el.classList.toggle('legal', !!targets && targets.includes('h' + pl));
    el.classList.toggle('dim', !!targets && !targets.includes('h' + pl));
    const pw = elFor('pw' + pl);
    const usable = pl === me && canAct && E.powerInfo(v, me).ok;
    pw.classList.toggle('spent', q.powerUsed);
    pw.classList.toggle('usable', usable);
    pw.classList.toggle('source', !!sel && sel.kind === 'power' && pl === me);
    pw.setAttribute('aria-label', `${pl === me ? 'Your' : 'Enemy'} power ${k.power.name}, costs ${k.power.cost}. ${k.power.text}${q.powerUsed ? ' Used this turn.' : ''}`);
  }

  // rows
  for (const pl of [0, 1]) {
    const mine = pl === me;
    sync($('row-' + (mine ? 0 : 1)), v.players[pl].board, (m) => m.iid, (m) => {
      const def = CARDS[m.id];
      const el = h('button', `token crew-${def.crew}`, `<span class="t-frame"><span class="t-art">${cardArt(def)}</span><span class="t-shell"></span></span><span class="t-guard">${ICON.guard}</span><span class="t-zz">z<sup>z</sup></span><span class="t-atk"></span><span class="t-hp"></span>`);
      el.type = 'button';
      el.dataset.id = m.iid;
      return el;
    }, (el, m) => {
      const def = CARDS[m.id], atk = E.atkOf(m);
      const ready = mine && canAct && E.attackInfo(v, m.iid).ok;
      const a = el.querySelector('.t-atk'), hp = el.querySelector('.t-hp');
      a.textContent = atk; hp.textContent = m.hp;
      a.className = 't-atk' + (atk > def.atk ? ' up' : '');
      hp.className = 't-hp' + (m.hp < m.maxHp ? ' hurt' : m.maxHp > def.hp ? ' up' : '');
      const c = el.classList;
      c.toggle('guard', m.guard); c.toggle('shell', m.shell);
      c.toggle('ready', ready);
      c.toggle('sleep', mine && myTurn && !ready && (m.sleeping || m.attacked));
      c.toggle('legal', !!targets && targets.includes(m.iid));
      c.toggle('dim', !!targets && !targets.includes(m.iid) && !(sel.source === m.iid));
      c.toggle('source', !!sel && sel.source === m.iid);
      if (!targets || !targets.includes(m.iid)) c.remove('aimed');
      el.setAttribute('aria-label', `${mine ? 'Your' : 'Enemy'} ${def.name}, ${atk} attack, ${m.hp} health${m.guard ? ', Guard' : ''}${m.shell ? ', Shell' : ''}${ready ? ', ready to attack' : ''}${targets && targets.includes(m.iid) ? ', legal target' : ''}`);
    });
  }

  // ghost slot: where a dragged or half-played minion will land
  placeGhost(drag && drag.mode === 'place' && drag.over ? drag.slot
    : sel && sel.mode === 'target' && sel.kind === 'play' && sel.slot !== undefined ? sel.slot : null);

  // hand
  const hand = $('hand');
  hand.style.setProperty('--n', Math.max(p.hand.length, 1));
  sync(hand, p.hand, (c) => c.iid, (c) => {
    const def = CARDS[c.id], el = makeCard(def, 'button');
    el.classList.add('in-hand');
    el.dataset.iid = c.iid;
    el.setAttribute('aria-label', cardLabel(def));
    return el;
  }, (el, c) => {
    const ok = canAct && E.playInfo(v, me, c.iid).ok;
    el.classList.toggle('playable', ok);
    el.classList.toggle('chosen', !!sel && sel.card === c.iid);
    el.classList.toggle('lifted', !!drag && drag.id === c.iid && drag.mode !== 'aim');
    el.style.setProperty('--i', (p.hand.indexOf(c) - (p.hand.length - 1) / 2).toFixed(1));
  });
  // Overlapping cards that show less than a 44 px sliver open the expanded picker instead.
  const kids = hand.children;
  G.crowded = kids.length > 1 && kids[1].offsetLeft - kids[0].offsetLeft < 44;
  hand.classList.toggle('crowded', G.crowded);

  // desktop rail counts
  const fat = (q) => (q.deck.length ? q.deck.length : `0 · ${T.fatigueNext(q.fatigue + 1)}`);
  $('rail-counts').innerHTML = `<div><dt>${T.opp}</dt><dd>${T.deck} <b>${fat(o)}</b></dd><dd>${T.hand} <b>${o.hand.length}</b></dd></div>`
    + `<div><dt>${T.you}</dt><dd>${T.deck} <b>${fat(p)}</b></dd><dd>${T.hand} <b>${p.hand.length}</b></dd></div>`;

  // mana
  let html = '';
  for (let i = 0; i < p.maxMana; i++) html += `<i class="gem ${i < p.mana ? 'full' : ''}"></i>`;
  for (let i = 0; i < p.bonus; i++) html += '<i class="gem bonus full"></i>';
  $('mana').innerHTML = `<span class="gems" data-id="mana-sweep">${html}</span><span class="mana-num"><b>${p.mana}</b>/${p.maxMana}${p.bonus ? ` <em>+${p.bonus}</em>` : ''}</span>`;
  $('mana').setAttribute('aria-label', `Mana ${p.mana} of ${p.maxMana}${p.bonus ? `, plus ${p.bonus} bonus` : ''}`);

  // controls and status
  const end = $('btn-end');
  end.disabled = !canAct;
  end.classList.toggle('nudge', canAct && E.legalActions(v).length <= 1);
  $('btn-cancel').hidden = !sel;
  if (v.phase === 'over') setStatus('over', v.winner === 'draw' ? T.draw : v.winner === me ? T.victory : T.defeat);
  else if (v.phase === 'mulligan') setStatus('resolve', T.mulliganTitle);
  else if (drag && drag.mode !== 'aim') setStatus('target', drag.over ? (drag.mode === 'place' ? T.dropSlot : T.dropPlay) : T.dropCancel);
  else if (sel) setStatus('target', sel.mode === 'place' ? T.chooseSlot : sel.hint || T.chooseTarget);
  else if (!myTurn) { if ($('status').dataset.kind !== 'intent' || !G.busy) setStatus('think', T.thinking); }
  else if (G.busy) setStatus('resolve', T.resolving);
  else setStatus('your', `${T.yourTurn} · ${T.turnN(v.turn)}`);
  renderGaps();
  if (!sel || sel.mode !== 'target') aim.focusEl = null;
  updateTether();
  if (railEl && railEl.isConnected) railShow(railEl);
}

const ghostEl = h('div', 'token ghost', '<span class="t-frame"></span>');
function placeGhost(idx) {
  const row = $('row-0');
  if (idx == null) { ghostEl.remove(); return; }
  const toks = [...row.children].filter((t) => t !== ghostEl);
  const before = toks[idx] || null;
  if (ghostEl.parentNode !== row || ghostEl.nextSibling !== before) row.insertBefore(ghostEl, before);
}

function renderGaps() {
  const box = $('gaps'), sel = G.sel;
  if (!sel || sel.mode !== 'place') { box.hidden = true; box.replaceChildren(); return; }
  const row = $('row-0'), host = $('battle').getBoundingClientRect(), rr = row.getBoundingClientRect();
  const toks = [...row.querySelectorAll('.token')].map((t) => t.getBoundingClientRect());
  box.hidden = false;
  box.replaceChildren();
  const xs = [];
  for (let i = 0; i <= toks.length; i++) {
    xs.push(i === 0 ? toks[0].left - 6 : i === toks.length ? toks[i - 1].right + 6 : (toks[i - 1].right + toks[i].left) / 2);
  }
  sel.xs = xs;
  xs.forEach((x, i) => {
    const b = h('button', 'gap' + (i === xs.length - 1 ? ' default' : ''), '<i></i>');
    b.type = 'button';
    b.dataset.gap = i;
    b.style.left = x - host.left + 'px';
    b.style.top = rr.top - host.top + 'px';
    b.style.height = rr.height + 'px';
    b.setAttribute('aria-label', i === 0 ? 'Deploy at the far left' : i === xs.length - 1 ? 'Deploy at the far right' : `Deploy in gap ${i}`);
    box.append(b);
  });
}

// ---------- selection and input ----------
function clearSel() {
  if (!G.sel) return;
  const sel = G.sel;
  G.sel = null;
  render();
  // keyboard: return to the thing that was being played or aimed
  if (lastInput === 'key') {
    const back = sel.card ? document.querySelector(`.card.in-hand[data-iid="${sel.card}"]`) : sel.source ? elFor(sel.source) : null;
    if (back) back.focus({ preventScroll: true });
  }
}
/** After a selection opens from the keyboard, move focus to the first sensible choice. */
function selFocus() {
  if (lastInput !== 'key' || !G.sel) return;
  const el = G.sel.mode === 'place' ? document.querySelector('.gap.default') : legalEls()[0];
  if (el) el.focus({ preventScroll: true });
}
function legalEls() {
  const sel = G.sel;
  if (!sel || sel.mode !== 'target') return [];
  return sel.targets.map(elFor).filter(Boolean).sort((a, b) => {
    const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
    return p.top - q.top || p.left - q.left;
  });
}
/** When a turn unlocks for a keyboard player, put focus somewhere useful. */
function keyFocus() {
  if (lastInput !== 'key' || sheetOpen() || G.busy) return;
  const a = document.activeElement;
  if (a && a !== document.body && a.isConnected && a.closest('#battle') && !a.disabled) return;
  const el = document.querySelector('.card.in-hand.playable') || document.querySelector('.token.ready') || $('btn-end');
  if (el) el.focus({ preventScroll: true });
}

function beginPlay(iid) {
  const s = G.state, info = E.playInfo(s, G.human, iid);
  if (!info.ok) { toast(reasonText(info.reason)); return; }
  const def = info.def;
  if (def.type === 'minion' && s.players[G.human].board.length > 0) {
    G.sel = { mode: 'place', card: iid };
    render();
    selFocus();
    return;
  }
  afterSlot(iid, def.type === 'minion' ? 0 : undefined);
}
function afterSlot(iid, slot) {
  const info = E.playInfo(G.state, G.human, iid);
  if (!info.ok) { clearSel(); return; }
  if (info.needsTarget) {
    G.sel = { mode: 'target', kind: 'play', card: iid, slot, targets: info.targets, hint: `${info.def.name}: ${T.chooseTarget.toLowerCase()}` };
    render();
    selFocus();
    return;
  }
  const a = { type: 'play', card: iid };
  if (slot !== undefined) a.slot = slot;
  run(a);
}
function chooseTarget(id) {
  const sel = G.sel;
  if (!sel.targets.includes(id)) {
    if (sel.source === id) { clearSel(); return; }
    if (sel.kind === 'attack') {
      const info = E.attackInfo(G.state, sel.source);
      toast(reasonText(info.guarded ? 'guard' : info.surgeOnly ? 'surgeHero' : 'badTarget'));
    } else toast(reasonText('badTarget'));
    return;
  }
  if (sel.kind === 'attack') run({ type: 'attack', source: sel.source, target: id });
  else if (sel.kind === 'power') run({ type: 'power', target: id });
  else {
    const a = { type: 'play', card: sel.card, target: id };
    if (sel.slot !== undefined) a.slot = sel.slot;
    run(a);
  }
}
function tapChar(id) {
  const s = G.state, v = G.view;
  if (G.sel && G.sel.mode === 'target') { chooseTarget(id); return; }
  if (id[0] === 'h') { inspectKeeper(+id[1]); return; }
  const c = E.findChar(v, id);
  if (!c) return;
  if (!G.busy && c.pl === G.human && s.active === G.human && s.phase === 'main') {
    const info = E.attackInfo(s, id);
    if (info.ok) {
      G.sel = { mode: 'target', kind: 'attack', source: id, targets: info.targets, hint: attackHint(info) };
      render();
      selFocus();
      return;
    }
    inspectMinion(id, reasonText(info.reason));
    return;
  }
  inspectMinion(id);
}
const attackHint = (info) => T.attackHint[info.guarded ? 'guard' : info.surgeOnly ? 'surge' : 'any'];
const powerHint = () => `${KEEPERS[G.state.players[G.human].keeper].power.name}: ${T.chooseTarget.toLowerCase()}`;
function tapPower(pl) {
  if (pl !== G.human || G.busy) { inspectKeeper(pl); return; }
  if (G.sel && G.sel.kind === 'power') { clearSel(); return; }
  const info = E.powerInfo(G.state, G.human);
  if (!info.ok) { toast(reasonText(info.reason)); return; }
  G.sel = { mode: 'target', kind: 'power', source: 'pw' + pl, targets: info.targets, hint: powerHint() };
  render();
  selFocus();
}

// ---------- aiming tether ----------
// A curved line from the source to the pointer (or the focused target for keyboard play).
const aim = { x: null, y: null, focusEl: null };
let aimedEl = null;
function charAt(x, y) {
  const el = document.elementFromPoint(x, y);
  const c = el && el.closest('#battle .token, #battle .hero');
  return c ? c.dataset.id : null;
}
function tetherFrom() {
  const sel = G.sel;
  if (!sel || sel.mode !== 'target') return null;
  if (sel.kind !== 'play') { const el = elFor(sel.source); return el ? center(el) : null; }
  if (sel.slot !== undefined && ghostEl.isConnected) return center(ghostEl);
  const card = document.querySelector(`.card.in-hand[data-iid="${sel.card}"]`);
  if (!card) return null;
  const r = card.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height * 0.2 };
}
function updateTether() {
  const svg = $('tether'), sel = G.sel, from = G.state ? tetherFrom() : null;
  let to = null, state = 'free', hit = null;
  if (from) {
    if (aim.focusEl && aim.focusEl.isConnected) hit = aim.focusEl.dataset.id;
    else if (aim.x != null) { to = { x: aim.x, y: aim.y }; hit = charAt(aim.x, aim.y); }
    const hitEl = hit && elFor(hit);
    if (hitEl && sel.targets.includes(hit)) { state = 'ok'; to = center(hitEl); }
    else if (hitEl && hit !== sel.source) { state = 'blocked'; to = to || center(hitEl); }
  }
  if (aimedEl && (state !== 'ok' || aimedEl.dataset.id !== hit)) { aimedEl.classList.remove('aimed'); aimedEl = null; }
  if (!from || !to || Math.hypot(to.x - from.x, to.y - from.y) < 16) { svg.setAttribute('class', ''); return; }
  if (state === 'ok') { aimedEl = elFor(hit); aimedEl.classList.add('aimed'); }
  const dx = to.x - from.x, dy = to.y - from.y;
  const cx = (from.x + to.x) / 2 + dy * 0.22, cy = (from.y + to.y) / 2 - Math.abs(dx) * 0.22;
  let ux = to.x - cx, uy = to.y - cy;
  const ul = Math.hypot(ux, uy) || 1;
  ux /= ul; uy /= ul;
  const bx = to.x - ux * 20, by = to.y - uy * 20, nx = -uy, ny = ux;
  const f = (n) => n.toFixed(1);
  const line = `M${f(from.x)} ${f(from.y)}Q${f(cx)} ${f(cy)} ${f(to.x - ux * 14)} ${f(to.y - uy * 14)}`;
  svg.querySelector('.tw-shadow').setAttribute('d', line);
  svg.querySelector('.tw-line').setAttribute('d', line);
  svg.querySelector('.tw-head').setAttribute('d', state === 'blocked' ? '' : `M${f(to.x)} ${f(to.y)}L${f(bx + nx * 11)} ${f(by + ny * 11)}L${f(bx - ux * -5)} ${f(by - uy * -5)}L${f(bx - nx * 11)} ${f(by - ny * 11)}Z`);
  svg.querySelector('.tw-block').setAttribute('d', state === 'blocked' ? `M${f(to.x - 11)} ${f(to.y - 11)}l22 22M${f(to.x + 11)} ${f(to.y - 11)}l-22 22` : '');
  svg.setAttribute('class', 'on ' + state);
}

// ---------- drag with pointer capture ----------
// A press becomes a drag after 9 px. Cards drop on the board, attackers and powers aim with the tether.
// Releasing anywhere else, pointercancel, Escape or a resize restores the prior state and spends nothing.
let press = null, swallow = 0, longFired = false, pressTimer = 0;
const battleEl = $('battle');
function dragSource(e) {
  const s = G.state;
  if (G.busy || !s || AUTO || s.phase !== 'main' || s.active !== G.human || sheetOpen()) return null;
  const sel = G.sel;
  if (sel && sel.mode === 'place') return null;
  const ch = e.target.closest('.token, .hero');
  if (sel && sel.mode === 'target' && ch && sel.targets.includes(ch.dataset.id)) return null;
  const card = e.target.closest('.card.in-hand');
  if (card) { const info = E.playInfo(s, G.human, card.dataset.iid); return info.ok ? { kind: 'card', id: card.dataset.iid, el: card, info } : null; }
  const tok = e.target.closest('#row-0 .token');
  if (tok) { const info = E.attackInfo(s, tok.dataset.id); return info.ok ? { kind: 'attack', id: tok.dataset.id, el: tok, info } : null; }
  const pw = e.target.closest('[data-power]');
  if (pw && +pw.dataset.power === G.human) { const info = E.powerInfo(s, G.human); return info.ok ? { kind: 'power', id: 'pw' + G.human, el: pw, info } : null; }
  return null;
}
function startDrag(e) {
  const { kind, id, el, info, pid } = press;
  try { el.setPointerCapture(pid); } catch { /* capture is a nicety */ }
  drag = { kind, id, el, pid, mode: 'aim', over: false, slot: null, touch: e.pointerType !== 'mouse' };
  aim.focusEl = null; aim.x = e.clientX; aim.y = e.clientY;
  if (kind === 'card') {
    const def = info.def;
    if (info.needsTarget && def.type !== 'minion') {
      G.sel = { mode: 'target', kind: 'play', card: id, targets: info.targets, hint: `${def.name}: ${T.dragAim.toLowerCase()}` };
    } else {
      G.sel = null;
      drag.mode = def.type === 'minion' ? 'place' : 'cast';
      drag.centers = [...$('row-0').querySelectorAll('.token:not(.ghost)')].map((t) => center(t).x);
      drag.bottom = $('hand').getBoundingClientRect().top - 4;
      drag.card = makeCard(def);
      drag.card.classList.add('drag-card');
      $('fx').append(drag.card);
    }
  } else if (kind === 'attack') G.sel = { mode: 'target', kind: 'attack', source: id, targets: info.targets, hint: attackHint(info) };
  else G.sel = { mode: 'target', kind: 'power', source: id, targets: info.targets, hint: powerHint() };
  render();
}
function moveDrag(e) {
  const d = drag;
  aim.x = e.clientX; aim.y = e.clientY;
  if (d.mode === 'aim') { updateTether(); return; }
  const tilt = Math.max(-8, Math.min(8, (e.clientX - press.x0) * 0.03));
  d.card.style.transform = `translate(${e.clientX}px,${e.clientY}px) translate(-50%,-70%) rotate(${tilt.toFixed(1)}deg)`;
  const over = e.clientY < d.bottom;
  const slot = over && d.mode === 'place' ? d.centers.filter((x) => x < e.clientX).length : null;
  if (over !== d.over || slot !== d.slot) { d.over = over; d.slot = slot; render(); }
}
function endDragVisuals(d) {
  if (d.card) d.card.remove();
  try { d.el.releasePointerCapture(d.pid); } catch { /* already released */ }
  if (d.touch) aim.x = aim.y = null;
}
function dropDrag(e) {
  const d = drag;
  drag = null; press = null;
  swallow = performance.now() + 350;
  endDragVisuals(d);
  if (d.mode === 'place') { if (d.over) afterSlot(d.id, d.slot); }
  else if (d.mode === 'cast') { if (d.over) run({ type: 'play', card: d.id }); }
  else {
    const hit = charAt(e.clientX, e.clientY);
    if (hit && G.sel) chooseTarget(hit);
    G.sel = null;
  }
  render();
}
function cancelDrag() {
  press = null;
  clearTimeout(pressTimer);
  if (!drag) return;
  const d = drag;
  drag = null;
  swallow = performance.now() + 350;
  endDragVisuals(d);
  G.sel = null;
  if (G.state) render();
}
battleEl.addEventListener('pointerdown', (e) => {
  lastInput = 'pointer';
  clearTimeout(pressTimer);
  longFired = false;
  if (!e.isPrimary || e.button > 0 || drag) return;
  const tok = e.target.closest('.token');
  if (tok) pressTimer = setTimeout(() => { longFired = true; press = null; inspectMinion(tok.dataset.id); }, 480);
  const src = dragSource(e);
  press = src ? { ...src, x0: e.clientX, y0: e.clientY, pid: e.pointerId } : null;
});
battleEl.addEventListener('pointermove', (e) => {
  if (press && e.pointerId === press.pid) {
    if (!drag) {
      if (Math.hypot(e.clientX - press.x0, e.clientY - press.y0) < 9) return;
      clearTimeout(pressTimer);
      startDrag(e);
    }
    moveDrag(e);
    return;
  }
  if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) clearTimeout(pressTimer);
  if (e.pointerType === 'mouse' && G.sel && G.sel.mode === 'target') { aim.x = e.clientX; aim.y = e.clientY; aim.focusEl = null; updateTether(); }
});
battleEl.addEventListener('pointerup', (e) => {
  clearTimeout(pressTimer);
  if (longFired) { longFired = false; swallow = performance.now() + 350; }
  if (drag && e.pointerId === drag.pid) dropDrag(e);
  else if (press && e.pointerId === press.pid) press = null;
});
battleEl.addEventListener('pointercancel', () => cancelDrag());
// Touch pointers start captured by the pressed child; moving capture to the source fires this for the child, which is not a cancel.
battleEl.addEventListener('lostpointercapture', (e) => { if (drag && e.target === drag.el && e.pointerId === drag.pid) cancelDrag(); });
battleEl.addEventListener('pointerleave', () => clearTimeout(pressTimer));
battleEl.addEventListener('contextmenu', (e) => { if (e.target.closest('.token,.card')) e.preventDefault(); });
// passive inspection in the desktop rail
battleEl.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse' && !drag) railShow(e.target.closest('.token, .card.in-hand, .hero')); });
battleEl.addEventListener('focusin', (e) => {
  if (lastInput !== 'key') return;
  const t = e.target;
  if (G.sel && G.sel.mode === 'target' && t.matches('.token, .hero')) { aim.focusEl = t; updateTether(); }
  railShow(t.closest('.token, .card.in-hand, .hero'));
});

battleEl.addEventListener('click', (e) => {
  if (performance.now() < swallow) { swallow = 0; return; }
  if (!G.state) return;
  const sel = G.sel;
  const gap = e.target.closest('.gap');
  if (gap && sel && sel.mode === 'place') { afterSlot(sel.card, +gap.dataset.gap); return; }
  if (sel && sel.mode === 'place') {
    if (e.target.closest('#row-0') && sel.xs) {
      let best = 0;
      sel.xs.forEach((x, i) => { if (Math.abs(x - e.clientX) < Math.abs(sel.xs[best] - e.clientX)) best = i; });
      afterSlot(sel.card, best);
    } else if (!e.target.closest('#btn-cancel')) clearSel();
    return;
  }
  const pw = e.target.closest('[data-power]');
  if (pw) { tapPower(+pw.dataset.power); return; }
  const ch = e.target.closest('[data-id]');
  if (ch && (ch.classList.contains('token') || ch.classList.contains('hero'))) { tapChar(ch.dataset.id); return; }
  const card = e.target.closest('.card.in-hand');
  if (card) {
    if (sel) G.sel = null;
    // keyboard and mouse users can reach every card directly; touch on a crowded fan gets the picker
    if (G.crowded && e.detail > 0) openPicker(card.dataset.iid); else inspectCard(card.dataset.iid);
    return;
  }
  if (sel && !e.target.closest('button')) clearSel();
});
$('btn-cancel').onclick = () => clearSel();
$('btn-end').onclick = () => { G.sel = null; run({ type: 'end' }); };
$('btn-menu').onclick = openMenu;
function toggleSide() {
  const closed = battleEl.classList.toggle('ledger-closed');
  $('btn-ledger').setAttribute('aria-expanded', String(!closed));
  if (G.state) render();
}
$('btn-ledger').onclick = () => (desktop.matches ? toggleSide() : openLedger());
$('sl-close').onclick = toggleSide;

// ---------- keyboard ----------
// Arrows move between the zones of the table, Enter/Space activate, Escape cancels.
function zones() {
  const q = (s) => [...battleEl.querySelectorAll(s)].filter((el) => !el.disabled && el.getClientRects().length);
  if (G.sel && G.sel.mode === 'place') return [q('.gap'), q('#btn-cancel')].filter((z) => z.length);
  return [q('#btn-menu, #btn-ledger'), q('#zone-1 .hero, #zone-1 .power'), q('#row-1 .token'), q('#row-0 .token:not(.ghost)'),
    q('#zone-0 .hero, #zone-0 .power, #btn-end'), q('#hand .card')].filter((z) => z.length);
}
function moveFocus(dir) {
  const fwd = dir === 'Right' || dir === 'Down', a = document.activeElement;
  if (G.sel && G.sel.mode === 'target') {
    const list = legalEls();
    if (!list.length) return false;
    const i = list.indexOf(a);
    list[i < 0 ? 0 : (i + (fwd ? 1 : -1) + list.length) % list.length].focus({ preventScroll: true });
    return true;
  }
  const zs = zones(), zi = zs.findIndex((z) => z.includes(a));
  if (!zs.length) return false;
  if (zi < 0) { zs[zs.length - 1][0].focus({ preventScroll: true }); return true; }
  const z = zs[zi], i = z.indexOf(a);
  if (dir === 'Left' || dir === 'Right') { const n = z[i + (fwd ? 1 : -1)]; if (n) n.focus({ preventScroll: true }); return true; }
  const nz = zs[zi + (fwd ? 1 : -1)];
  if (!nz) return true;
  const x = center(a).x;
  nz.reduce((best, el) => (Math.abs(center(el).x - x) < Math.abs(center(best).x - x) ? el : best)).focus({ preventScroll: true });
  return true;
}
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Shift' && e.key !== 'Control' && e.key !== 'Alt' && e.key !== 'Meta') lastInput = 'key';
  if (e.key === 'Escape') {
    if (drag) { cancelDrag(); return; }
    if (dismissSheet() || deckEscape()) return;
    if (G.sel) clearSel();
    return;
  }
  if (document.body.dataset.screen !== 'battle' || sheetOpen() || !G.state || drag || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key.startsWith('Arrow')) { if (moveFocus(e.key.slice(5))) e.preventDefault(); return; }
  const k = e.key.toLowerCase(), a = document.activeElement;
  if (k === 'e') { if (!$('btn-end').disabled) $('btn-end').click(); return; }
  if (k === 'l') { openLedger(); return; }
  if (k === 'i' && a && a.closest('#battle')) {
    if (a.classList.contains('token')) inspectMinion(a.dataset.id);
    else if (a.classList.contains('hero')) inspectKeeper(+a.dataset.id[1]);
    else if (a.classList.contains('in-hand')) inspectCard(a.dataset.iid);
  }
});
let resizeTimer = 0;
addEventListener('resize', () => {
  cancelDrag();
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (G.state && document.body.dataset.screen === 'battle') render(); }, 80);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) cancelDrag(); });

// ---------- desktop rail inspection ----------
function minionTags(m, def) {
  const tags = [];
  if (m.guard) tags.push('Guard');
  if (m.shell) tags.push('Shell');
  if (m.temp) tags.push(`+${m.temp} attack this turn`);
  if (m.hp < m.maxHp) tags.push(`Damaged ${m.hp}/${m.maxHp}`);
  if (def.kw.includes('shell') && !m.shell) tags.push('Shell broken');
  if (m.sleeping) tags.push('Resting');
  return tags;
}
const tagsHtml = (tags) => (tags.length ? `<p class="tags">${tags.map((t) => `<span>${t}</span>`).join('')}</p>` : '');
function railIdle() {
  const box = $('rail-inspect');
  box.dataset.key = '';
  box.innerHTML = `<p class="rail-hint">${T.railHint}</p><p class="rail-hint">${T.keysHint}</p>`;
}
let railEl = null;
function railShow(el) {
  if (!el || !desktop.matches || !G.view) return;
  railEl = el;
  const box = $('rail-inspect'), v = G.view;
  let html = '', card = null, sig = '';
  if (el.classList.contains('hero')) {
    const pl = +el.dataset.id[1], q = v.players[pl], k = KEEPERS[q.keeper];
    sig = `h${pl}:${q.hero.hp}:${q.hero.armor}`;
    html = `<span class="k-big crew-${k.crew}">${keeperArt(k.id)}</span><h3>${k.name}<small>${pl === G.human ? 'Your keeper' : 'Enemy keeper'} · ${k.crewName} crew</small></h3>`
      + tagsHtml([`Health ${Math.max(q.hero.hp, 0)}/${q.hero.maxHp}`, ...(q.hero.armor ? [`Armor ${q.hero.armor}`] : [])])
      + `<ul class="gloss"><li><b>${k.power.name}</b> (${k.power.cost}) ${k.power.text}</li></ul>`;
  } else if (el.classList.contains('token')) {
    const c = E.findChar(v, el.dataset.id);
    if (!c || c.kind !== 'minion') return;
    const m = c.obj, def = CARDS[m.id], stats = { atk: E.atkOf(m), hp: m.hp, maxHp: m.maxHp };
    sig = `${m.iid}:${stats.atk}:${m.hp}:${m.maxHp}:${m.guard}:${m.shell}:${m.sleeping}`;
    card = makeCard(def, 'div', stats);
    html = `<p class="i-type">${c.pl === G.human ? 'Your' : 'Enemy'} ${T.minion.toLowerCase()}</p>${tagsHtml(minionTags(m, def))}<ul class="gloss">${glossary(def, m)}</ul>`;
  } else {
    const c = v.players[G.human].hand.find((x) => x.iid === el.dataset.iid);
    if (!c) return;
    const def = CARDS[c.id], info = G.busy ? { ok: false, reason: 'notYourTurn' } : E.playInfo(G.state, G.human, c.iid);
    sig = `${c.iid}:${info.ok}:${info.reason}`;
    card = makeCard(def);
    html = `<p class="i-type">${def.type === 'minion' ? T.minion : T.spell} · in hand</p><ul class="gloss">${glossary(def)}</ul>${info.ok ? '' : `<p class="why">${reasonText(info.reason)}</p>`}`;
  }
  if (box.dataset.key === sig) return;
  box.dataset.key = sig;
  box.innerHTML = html;
  if (card) { card.classList.add('full'); box.prepend(card); }
}

// ---------- expanded hand picker ----------
function openPicker(focusIid) {
  const p = G.view.players[G.human];
  const n = h('div', 'picker', `<h2>${T.yourHand}<small>${T.handMeta(p.hand.length, p.mana + p.bonus)} · ${T.pickerHint}</small></h2><div class="pk-strip" role="list"></div><div class="btn-row"><button class="btn" data-close>${T.close}</button></div>`);
  const strip = n.querySelector('.pk-strip');
  let focusItem = null;
  for (const c of p.hand) {
    const def = CARDS[c.id], info = G.busy ? { ok: false, reason: 'notYourTurn' } : E.playInfo(G.state, G.human, c.iid);
    const item = h('div', 'pk-item' + (info.ok ? ' ok' : ''));
    item.setAttribute('role', 'listitem');
    item.dataset.iid = c.iid;
    const b = makeCard(def, 'button');
    b.classList.add('full');
    b.setAttribute('aria-label', cardLabel(def) + ' Details.');
    b.onclick = () => inspectCard(c.iid, () => openPicker(c.iid));
    const play = h('button', 'btn primary', `${T.playCard} · ${def.cost}`);
    play.type = 'button';
    play.dataset.play = '';
    play.disabled = !info.ok;
    play.setAttribute('aria-label', `${T.playCard} ${def.name}`);
    play.onclick = () => { closeSheet(); beginPlay(c.iid); };
    item.append(b, play);
    if (!info.ok) { const why = h('small', 'pk-why'); why.textContent = reasonText(info.reason); item.append(why); }
    strip.append(item);
    if (c.iid === focusIid) { focusItem = item; (info.ok ? play : b).dataset.focus = ''; }
  }
  n.querySelector('[data-close]').onclick = closeSheet;
  openSheet(n, { cls: 'wide bottom', label: T.yourHand });
  if (focusItem) strip.scrollLeft = focusItem.offsetLeft - (strip.clientWidth - focusItem.offsetWidth) / 2;
}

// ---------- inspection ----------
function inspectCard(iid, back) {
  const s = G.view, c = s.players[G.human].hand.find((x) => x.iid === iid);
  if (!c) return;
  const def = CARDS[c.id];
  const info = G.busy ? { ok: false, reason: 'notYourTurn' } : E.playInfo(G.state, G.human, iid);
  const n = h('div', 'inspect');
  const big = makeCard(def);
  big.classList.add('full', 'big');
  n.append(big);
  const side = h('div', 'i-side', `<p class="i-type">${def.type === 'minion' ? T.minion : T.spell}${def.generated ? ' · ' + T.generated : ''}</p><ul class="gloss">${glossary(def)}</ul>`
    + (info.ok ? '' : `<p class="why">${reasonText(info.reason)}</p>`)
    + `<div class="btn-row"><button class="btn" data-close ${info.ok ? '' : 'data-focus'}>${back ? T.back : T.close}</button><button class="btn primary" data-play ${info.ok ? 'data-focus' : 'disabled'}>${T.playCard} · ${def.cost}</button></div>`);
  n.append(side);
  side.querySelector('[data-close]').onclick = back || closeSheet;
  side.querySelector('[data-play]').onclick = () => { closeSheet(); beginPlay(iid); };
  openSheet(n, { label: def.name });
}
function inspectMinion(id, why) {
  const c = E.findChar(G.view, id);
  if (!c || c.kind !== 'minion') return;
  const m = c.obj, def = CARDS[m.id];
  const n = h('div', 'inspect');
  const big = makeCard(def, 'div', { atk: E.atkOf(m), hp: m.hp, maxHp: m.maxHp });
  big.classList.add('full', 'big');
  n.append(big);
  const tags = minionTags(m, def);
  const side = h('div', 'i-side', `<p class="i-type">${c.pl === G.human ? 'Your' : 'Enemy'} ${T.minion.toLowerCase()}${def.generated ? ' · ' + T.generated : ''}</p>`
    + (tags.length ? `<p class="tags">${tags.map((t) => `<span>${t}</span>`).join('')}</p>` : '')
    + `<ul class="gloss">${glossary(def, m)}</ul>${why ? `<p class="why">${why}</p>` : ''}<div class="btn-row"><button class="btn" data-close data-focus>${T.close}</button></div>`);
  n.append(side);
  side.querySelector('[data-close]').onclick = closeSheet;
  openSheet(n, { label: def.name });
}
function inspectKeeper(pl) {
  const q = G.view.players[pl], k = KEEPERS[q.keeper];
  const n = h('div', 'inspect keeper', `<span class="k-big crew-${k.crew}">${keeperArt(k.id)}</span><div class="i-side">
    <h2>${k.name}<small>${k.title}</small></h2>
    <p class="i-type">${pl === G.human ? 'Your keeper' : 'Enemy keeper'} · ${k.crewName} crew · ${esc(q.deckName)}</p>
    <p class="tags"><span>Health ${Math.max(q.hero.hp, 0)}/${q.hero.maxHp}</span>${q.hero.armor ? `<span>Armor ${q.hero.armor}</span>` : ''}<span>${T.deck} ${q.deck.length}</span><span>${T.hand} ${q.hand.length}</span></p>
    ${q.deck.length ? '' : `<p class="why">${T.fatigueLong(q.fatigue + 1)}</p>`}
    <ul class="gloss"><li><b>${k.power.name}</b> (${k.power.cost} mana, once per turn) ${k.power.text}</li></ul>
    <div class="btn-row"><button class="btn" data-close data-focus>${T.close}</button></div></div>`);
  n.querySelector('[data-close]').onclick = closeSheet;
  openSheet(n, { label: k.name });
}

// ---------- menu, ledger, result ----------
function openMenu() {
  const n = h('div', 'menu', `<h2>${T.menu}</h2>
    <button class="btn" data-a="ledger">${T.ledger}</button>
    <button class="btn danger" data-a="concede">${T.concede}</button>
    <button class="btn" data-a="leave">${T.leave}</button>
    <button class="btn primary" data-a="close" data-focus>${T.close}</button>`);
  n.onclick = (e) => {
    const a = e.target.dataset && e.target.dataset.a;
    if (!a) return;
    closeSheet();
    if (a === 'ledger') openLedger();
    if (a === 'concede') {
      if (!G.state || G.state.phase === 'over') return;
      confirmSheet(T.concedeAsk, T.concede, concede);
    }
    if (a === 'leave') {
      if (!G.state || G.state.phase === 'over') goHome();
      else confirmSheet(T.leaveAsk, T.leave, goHome);
    }
  };
  openSheet(n, { cls: 'narrow', label: T.menu });
}
async function concede() {
  const s = G.state;
  if (!s || s.phase === 'over') return;
  // A concession ends the match at once, even mid-resolution: restart playback from the terminal event.
  const r = E.apply(s, { type: 'concede', player: G.human }, { record: true });
  if (!r.ok) return;
  G.actions.push({ type: 'concede', player: G.human });
  const id = ++G.matchId;
  G.busy = true; G.sel = null;
  await playEvents(r.events, id);
  if (id === G.matchId) settle();
}
function openLedger(back) {
  const n = h('div', 'ledger', `<h2>${T.ledger}</h2><ol></ol><div class="btn-row"><button class="btn primary" data-close data-focus>${back ? 'Back' : T.close}</button></div>`);
  const ol = n.querySelector('ol');
  let last = null;
  for (const e of G.log) {
    const tag = ledgerTag(e);
    if (tag !== last) { ol.append(h('li', 'l-head ' + ledgerCls(e), tag)); last = tag; }
    const li = h('li', 'l-line'); li.textContent = e.text; ol.append(li);
  }
  if (!G.log.length) ol.append(h('li', 'l-line', T.emptyLedger));
  n.querySelector('[data-close]').onclick = back || closeSheet;
  openSheet(n, { cls: 'tall', label: T.ledger, dismiss: !back });
  ol.scrollTop = ol.scrollHeight;
}
function showResult() {
  const s = G.state, me = G.human;
  G.resultShown = true;
  const key = s.winner === 'draw' ? 'draw' : s.winner === me ? 'win' : 'lose';
  const a = KEEPERS[s.players[me].keeper], b = KEEPERS[s.players[1 - me].keeper];
  const n = h('div', 'result ' + key, `
    <div class="r-vs"><span class="k-big crew-${a.crew} ${key === 'lose' || key === 'draw' ? 'out' : ''}">${keeperArt(a.id)}</span><span class="r-x">vs</span><span class="k-big crew-${b.crew} ${key === 'win' || key === 'draw' ? 'out' : ''}">${keeperArt(b.id)}</span></div>
    <h2>${key === 'win' ? T.victory : key === 'lose' ? T.defeat : T.draw}</h2>
    <p class="r-why">${T.resultReason[s.reason][key]}</p>
    <p class="r-meta">${a.name} · ${esc(s.players[me].deckName)} vs ${b.name} · ${esc(s.players[1 - me].deckName)}<br>${s.turn} turns · health ${Math.max(s.players[me].hero.hp, 0)} to ${Math.max(s.players[1 - me].hero.hp, 0)}</p>
    <div class="r-last"><h3>${T.finalExchange}</h3><ol></ol></div>
    <div class="btn-col"><button class="btn primary big" data-a="rematch" data-focus>${T.rematch}</button><button class="btn" data-a="review">${T.review}</button><button class="btn" data-a="edit">${T.editDeck}</button><button class="btn" data-a="home">${T.home}</button></div>`);
  const last = n.querySelector('.r-last ol');
  for (const e of G.log.slice(-5)) { const li = h('li', ledgerCls(e)); li.textContent = e.text; last.append(li); }
  n.onclick = (e) => {
    const act = e.target.dataset && e.target.dataset.a;
    if (act === 'rematch') { closeSheet(); startMatch(); }
    if (act === 'home') goHome();
    if (act === 'edit') { goHome(); editSelected(); }
    if (act === 'review') openLedger(() => showResult());
  };
  openSheet(n, { dismiss: false, cls: 'narrow', label: T.victory });
}

railIdle();
initDeckUi({ lib: LIB, startMatch, goHome, renderHome });
showScreen('home');
renderHome();
if (AUTO) startMatch();
