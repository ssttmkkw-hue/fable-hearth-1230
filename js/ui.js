// Presentation and input. Rules live in engine.js; this file only submits actions
// and replays the ordered events they produce. Correctness never waits on animation.
import { CARDS, KEEPERS, KEYWORDS } from './cards.js';
import * as E from './engine.js';
import { chooseAction, chooseMulligan, levelOf } from './ai.js';
import { PUZZLES, puzzleById, puzzleState, judge } from './puzzles.js';
import { T, reasonText, describe } from './strings.js';
import { cardArt, keeperArt, ICON } from './art.js';
import * as D from './decks.js';
import { $, h, esc, makeCard, cardLabel, glossary, curveHtml, openSheet, closeSheet, dismissSheet, sheetOpen, confirmSheet, toast, showScreen } from './dom.js';
import { initDeckUi, openMatchup, openDecks, editSelected, renderNotice, deckEscape } from './deckui.js';
import * as SND from './audio.js';
import { sceneryHtml, soundIcon } from './scenery.js';
import { createParticles, familyOf } from './particles.js';


const params = new URLSearchParams(location.search);
const AUTO = params.get('auto') === '1';
const SPEED = Math.max(0.05, +params.get('speed') || 1);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
/** Player setting: quick playback shortens every beat, mostly felt on the opponent's turn. */
let quick = 1;
const dur = (n) => (reduced.matches ? Math.min(n, 80) : n) / (SPEED * quick);
// Pacing never depends on one clock. Every wait is armed on a timer and is also checked from
// animation frames, and whichever notices first releases it:
// browsers may delay chained timers by a minute on a long-lived or backgrounded page while frames
// still run, and frames stop on a hidden page while timers still run. While the page is hidden
// playback does not wait at all.
const pending = new Set();
let beat = performance.now(), pumping = false, lastPump = 0, frameQueued = false, frameAt = 0;
// One frame request at a time: the interval below also calls pump when frames are slow, and that
// must not start a second chain of frames beside the first.
function nextFrame() {
  if (frameQueued) return;
  frameQueued = true; frameAt = performance.now();
  requestAnimationFrame(() => { frameQueued = false; pump(); });
}
function pump() {
  const now = lastPump = performance.now();
  for (const e of [...pending]) {
    if (now < e.at) continue;
    pending.delete(e); clearTimeout(e.t);
    // A wait released late (a frozen page waking up) is still progress, not a lost wait.
    if (e.sleep) beat = now;
    try { e.fn(); } catch (err) { console.error('timer', err); }
  }
  watchdog(now);
  pumping = pending.size > 0 || tableLocked();
  if (pumping) nextFrame();
}
/** Run fn after ms on whichever clock gets there first. Returns a handle for cancelAfter. */
function after(fn, ms) {
  const e = { fn, at: performance.now() + Math.max(0, ms || 0), t: 0 };
  e.t = setTimeout(() => { if (pending.delete(e)) { if (e.sleep) beat = performance.now(); try { fn(); } catch (err) { console.error('timer', err); } } }, ms);
  pending.add(e);
  if (!pumping) { pumping = true; nextFrame(); }
  return e;
}
function cancelAfter(e) { if (e && pending.delete(e)) clearTimeout(e.t); }
function sleep(n) {
  beat = performance.now();
  if (document.hidden) return Promise.resolve();
  return new Promise((r) => { const e = after(r, dur(n)); e.sleep = true; });
}
function flushSleeps() {
  for (const e of [...pending]) if (e.sleep) { cancelAfter(e); e.fn(); }
}
/** Interaction particles: cosmetic, capped, on the same timers as everything else. */
const P = createParticles({ layer: $('fx'), after, dur, reduced });
const EASE = 'cubic-bezier(.2,.8,.2,1)';
const desktop = matchMedia('(min-width: 1100px) and (min-height: 620px)');
/** Last input family, so keyboard players get focus moved for them and pointer players do not. */
let lastInput = 'pointer';
/** Last pointer family: a mouse on the wide layout picks cards up directly instead of opening a sheet. */
let lastPointer = 'mouse';
let drag = null;

const G = {
  ai: {}, state: null, view: null, busy: true, sel: null, human: 0, matchId: 0,
  log: [], names: {}, actions: [], seed: 0, resultShown: false, recoveries: 0, away: false,
  stats: null, startedAt: 0, endedAt: 0, tip: null,
  // a challenge in progress: its definition, whether the turn was handed over, and the verdict
  puzzle: null, pzEnded: false, pzVerdict: null, level: 'standard',
};
const newStats = () => [0, 1].map(() => ({ face: 0, kills: 0, played: 0, mended: 0, best: 0 }));
window.__wh = { get ai() { return G.ai; }, get state() { return G.state; }, get seed() { return G.seed; }, get actions() { return G.actions; }, get busy() { return G.busy; }, get log() { return G.log; }, get recoveries() { return G.recoveries; }, get stats() { return G.stats; }, get tip() { return G.tip; }, get puzzle() { return G.puzzle && { id: G.puzzle.id, verdict: G.pzVerdict }; }, get level() { return G.level; }, startPuzzle(id) { return startPuzzle(id); }, get sel() { return G.sel && { mode: G.sel.mode, kind: G.sel.kind, card: G.sel.card }; }, get fx() { return { active: P.active, max: P.max }; }, get dbg() { return { waiting: pending.size, beatAge: Math.round(performance.now() - beat), pumping, sincePump: Math.round(performance.now() - lastPump), id: G.matchId, quick, hidden: document.hidden }; },
  // development diagnostics: lose every pending wait, as if their callbacks were never delivered
  dropWaits() { for (const e of pending) clearTimeout(e.t); pending.clear(); },
  // the match record: replaying these actions on a match created from this seed and these lists gives the same result
  record() { return G.state ? { seed: G.seed, first: G.state.first, decks: G.state.players.map((p) => ({ keeper: p.keeper, name: p.deckName })), actions: G.actions.slice() } : null; },
  // development diagnostics: re-render after a test mutates the match directly
  refresh() { G.view = G.state; G.busy = false; G.sel = null; render(); },
  // development diagnostics: submit an action through the same path as the table controls
  run(a) { return run(a); } };

// ---------- library (decks, selection, settings) ----------
function safeStorage() {
  try { return window.localStorage; } catch { return { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }; }
}
const LIB = D.createLibrary(safeStorage());
window.__wh.lib = LIB;

// ---------- sound ----------
// Audio starts on the first gesture. The mute preference persists with the other settings.
SND.setMuted(LIB.settings.muted);
quick = LIB.settings.quick ? 1.7 : 1;
window.__wh.audio = SND;
for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, () => SND.unlock(), { capture: true, passive: true });
function renderSound() {
  const m = SND.isMuted();
  for (const b of document.querySelectorAll('[data-sound]')) {
    b.setAttribute('aria-pressed', String(!m));
    b.setAttribute('aria-label', m ? T.soundOff : T.soundOn);
    b.title = m ? T.soundOff : T.soundOn;
    b.innerHTML = soundIcon(m) + (b.dataset.sound === 'text' ? `<span>${m ? T.soundOff : T.soundOn}</span>` : '');
  }
}
function toggleSound() {
  LIB.settings.muted = !SND.isMuted();
  SND.setMuted(LIB.settings.muted);
  LIB.saveSettings();
  renderSound();
  SND.unlock();
  SND.cue('brass');
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-sound]')) toggleSound(); });
function renderSpeed() {
  for (const b of document.querySelectorAll('[data-speed]')) {
    b.setAttribute('aria-pressed', String(!!LIB.settings.quick));
    b.textContent = LIB.settings.quick ? T.speedQuick : T.speedNormal;
  }
}
function toggleSpeed() {
  LIB.settings.quick = !LIB.settings.quick;
  quick = LIB.settings.quick ? 1.7 : 1;
  LIB.saveSettings();
  renderSpeed();
  SND.cue('tick');
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-speed]')) toggleSpeed(); });
/** A refused action: say why, with a distinct low cue when mana is the reason. */
function deny(reason, el) { toast(reasonText(reason)); SND.cue(reason === 'mana' ? 'lowmana' : 'deny'); rejectFx(el); }

// ---------- home ----------
function duelSide(deck, mine, auto) {
  const k = KEEPERS[deck.keeper];
  return `<button type="button" class="duel-side ${mine ? 'mine' : 'theirs'} crew-${k.crew}" data-side="${mine ? 'mine' : 'theirs'}">
    <span class="k-art">${keeperArt(k.id)}</span>
    <span class="k-body">
      <span class="duel-label">${mine ? T.yourDeck : T.against}${auto ? ` · ${T.autoOpp}` : ''}${mine ? '' : ` · ${T.skills[LIB.settings.level][0]}`}</span>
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
  $('btn-help').textContent = T.howTo;
  const solved = PUZZLES.filter((p) => LIB.settings.puzzles[p.id]).length;
  $('btn-puzzles').innerHTML = `${T.puzzles} <small>${solved}/${PUZZLES.length}</small>`;
  $('btn-puzzles').setAttribute('aria-label', `${T.puzzles}. ${T.puzzlesDone(solved, PUZZLES.length)}`);
  const rec = LIB.settings.record, played = rec.w + rec.l + rec.d;
  $('home-record').hidden = !played;
  $('home-record').textContent = played ? T.record(rec) : '';
  $('home-record').title = played ? T.recordLong(rec) : '';
  const mine = LIB.playerDeck(), opp = LIB.opponentDeck();
  $('home-duel').innerHTML = duelSide(mine, true) + '<span class="duel-vs" aria-hidden="true">vs</span>' + duelSide(opp, false, LIB.selection.opponent === D.AUTO);
  renderNotice($('home-notice'));
}
function goHome() {
  G.matchId++;
  cancelDrag();
  G.state = null; G.sel = null; G.puzzle = null;
  updateTether();
  closeSheet();
  clearFx();
  $('banner').className = '';
  showScreen('home');
  renderHome();
  $('btn-play').focus({ preventScroll: true });
}
$('btn-play').onclick = () => openMatchup();
$('btn-decks').onclick = () => openDecks();
$('btn-help').onclick = () => openHelp();
$('btn-puzzles').onclick = () => openPuzzles();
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
  G.puzzle = null; G.pzEnded = false; G.pzVerdict = null;
  G.level = D.SKILLS.includes(params.get('level')) ? params.get('level') : LIB.settings.level;
  G.state = E.createMatch({ seed: G.seed, decks: decks.map((d) => ({ keeper: d.keeper, name: d.name, cards: D.expand(d) })) });
  Object.assign(G, { view: E.clone(G.state), busy: true, sel: null, log: [], names: {}, actions: [], resultShown: false, stats: newStats(), startedAt: performance.now(), endedAt: 0, tip: null });
  resetTable();
  render();
  openMulligan();
}
/** Clear everything the last match left on the table and show the battle screen for the new one. */
function resetTable() {
  clearFx();
  // a table that starts with a keeper already in danger (a challenge) shows the beat but not the jolt
  G.low = G.state ? G.state.players.map(isLow) : null;
  $('banner').className = '';
  for (const id of ['row-0', 'row-1', 'hand']) { $(id).replaceChildren(); $(id)._m = null; }
  cancelDrag();
  $('sl-list').replaceChildren(); $('sl-list').dataset.last = '';
  railIdle();
  closeSheet();
  showScreen('battle');
  buildZones();
  const pz = !!G.puzzle;
  $('battle').classList.toggle('puzzle', pz);
  for (const id of ['btn-pz-reset', 'btn-pz-hint']) $(id).hidden = !pz;
  $('btn-pz-reset').textContent = T.reset; $('btn-pz-reset').setAttribute('aria-label', T.resetLong);
  $('btn-pz-hint').textContent = T.hint;
}

// ---------- challenges ----------
// A challenge is an ordinary match state built by puzzles.js: same engine, same table, same
// controls. Only the bookkeeping differs: no mulligan, no record, and a verdict instead of a result.
function startPuzzle(id) {
  const def = puzzleById(id);
  if (!def) return false;
  G.matchId++;
  G.puzzle = def; G.pzEnded = false; G.pzVerdict = null; G.level = 'standard';
  G.seed = 4242;
  G.state = puzzleState(def);
  Object.assign(G, { view: E.clone(G.state), busy: false, sel: null, log: [], names: {}, actions: [], resultShown: false, stats: newStats(), startedAt: performance.now(), endedAt: 0, tip: null });
  resetTable();
  remember(G.state);
  settle();
  return true;
}
const pzIndex = (def) => PUZZLES.indexOf(def);
function nextUnsolved(from) {
  const n = PUZZLES.length, i = from ? pzIndex(from) : -1;
  for (let k = 1; k <= n; k++) { const p = PUZZLES[(i + k) % n]; if (!LIB.settings.puzzles[p.id] && p !== from) return p; }
  return from ? PUZZLES[i + 1] || null : PUZZLES[0];
}
const stars = (n) => `<span class="pz-stars" role="img" aria-label="${T.levelStars(n)}">${'<i class="on"></i>'.repeat(n)}${'<i></i>'.repeat(3 - n)}</span>`;
function openPuzzles() {
  const done = LIB.settings.puzzles, solved = PUZZLES.filter((p) => done[p.id]).length;
  const n = h('div', 'pz-list', `<h2>${T.puzzles}</h2><p class="pz-intro">${T.puzzlesIntro} <b>${T.puzzlesDone(solved, PUZZLES.length)}</b></p><ol></ol>
    <div class="btn-row"><button type="button" class="btn primary" data-close>${T.close}</button></div>`);
  const ol = n.querySelector('ol'), next = nextUnsolved(null);
  PUZZLES.forEach((p, i) => {
    const k = KEEPERS[p.keepers[0]];
    const li = h('li', '');
    const b = h('button', `pz-item crew-${k.crew}${done[p.id] ? ' done' : ''}`, `<span class="k-art">${keeperArt(k.id)}</span>
      <span class="pz-body"><b>${i + 1}. ${p.title}</b><small>${T.goalKind[p.goal]} · ${k.name}</small></span>
      ${stars(p.level)}<span class="pz-check" aria-hidden="true">${done[p.id] ? '✓' : ''}</span>`);
    b.type = 'button';
    b.dataset.puzzle = p.id;
    b.setAttribute('aria-label', `${T.puzzleN(i + 1)}: ${p.title}. ${T.goalKind[p.goal]}. ${T.levelStars(p.level)}.${done[p.id] ? ' ' + T.solved + '.' : ''}`);
    if (p === next) b.dataset.focus = '';
    li.append(b); ol.append(li);
  });
  if (!n.querySelector('[data-focus]')) n.querySelector('[data-close]').dataset.focus = '';
  n.onclick = (e) => {
    const b = e.target.closest('[data-puzzle]');
    if (b) { closeSheet(); startPuzzle(b.dataset.puzzle); return; }
    if (e.target.closest('[data-close]')) closeSheet();
  };
  openSheet(n, { label: T.puzzles, cls: 'pz-sheet' });
}
function openHint() {
  if (!G.puzzle) return;
  const n = h('div', 'confirm pz-hint', `<h2>${T.hint}</h2><p></p><div class="btn-row"><button class="btn primary" data-close data-focus>${T.gotIt}</button></div>`);
  n.querySelector('p').textContent = G.puzzle.hint;
  n.querySelector('[data-close]').onclick = closeSheet;
  openSheet(n, { cls: 'narrow', label: T.hint });
}
/** Close a challenge with its verdict. A solved one is remembered with the other settings. */
function puzzleDone(verdict) {
  const def = G.puzzle;
  if (!def || G.pzVerdict) return;
  G.pzVerdict = verdict;
  G.busy = true; G.sel = null; G.resultShown = true;
  G.endedAt = performance.now();
  if (verdict === 'solved' && !LIB.settings.puzzles[def.id]) { LIB.settings.puzzles[def.id] = true; LIB.saveSettings(); }
  render();
  if (G.state.phase !== 'over') SND.cue(verdict === 'solved' ? 'win' : 'lose');
  showPuzzleResult();
}
function showPuzzleResult() {
  const def = G.puzzle, ok = G.pzVerdict === 'solved';
  const done = PUZZLES.filter((p) => LIB.settings.puzzles[p.id]).length, all = done === PUZZLES.length;
  const next = ok ? nextUnsolved(def) : null;
  const n = h('div', `result pz-result ${ok ? 'win' : 'lose'} fresh`, `
    <p class="pz-tag">${T.puzzleN(pzIndex(def) + 1)} · ${def.title} ${stars(def.level)}</p>
    <h2>${ok ? T.solved : T.notSolved}</h2>
    <p class="r-why">${ok ? (all ? T.allSolved : T.solvedLong) : T.failWhy[def.goal]}</p>
    <p class="r-meta"><b>${T.goal}</b> ${def.brief}<br>${T.puzzlesDone(done, PUZZLES.length)}</p>
    <div class="btn-col">${ok && next
    ? `<button class="btn primary big" data-a="next" data-focus>${T.nextPuzzle}</button><div class="btn-row3"><button class="btn" data-a="again">${T.replay}</button><button class="btn" data-a="list">${T.allPuzzles}</button><button class="btn" data-a="home">${T.home}</button></div>`
    : ok ? `<button class="btn primary big" data-a="list" data-focus>${T.allPuzzles}</button><div class="btn-row3"><button class="btn" data-a="again">${T.replay}</button><button class="btn" data-a="review">${T.review}</button><button class="btn" data-a="home">${T.home}</button></div>`
      : `<button class="btn primary big" data-a="again" data-focus>${T.tryAgain}</button><div class="btn-row3"><button class="btn" data-a="hint">${T.hint}</button><button class="btn" data-a="review">${T.review}</button><button class="btn" data-a="list">${T.allPuzzles}</button></div>`}</div>`);
  const deco = ok && resultFx('win', KEEPERS[G.state.players[G.human].keeper].crew);
  if (deco) n.prepend(deco);
  n.onclick = (e) => {
    const act = e.target.dataset && e.target.dataset.a;
    if (act === 'again') { closeSheet(); startPuzzle(def.id); }
    if (act === 'next') { closeSheet(); startPuzzle(next.id); }
    if (act === 'home') goHome();
    if (act === 'list') { goHome(); openPuzzles(); }
    if (act === 'review') openLedger(() => showPuzzleResult());
    if (act === 'hint') {
      const hn = h('div', 'confirm pz-hint', `<h2>${T.hint}</h2><p></p><div class="btn-row"><button class="btn" data-back>${T.back}</button><button class="btn primary" data-again data-focus>${T.tryAgain}</button></div>`);
      hn.querySelector('p').textContent = def.hint;
      hn.querySelector('[data-back]').onclick = () => showPuzzleResult();
      hn.querySelector('[data-again]').onclick = () => { closeSheet(); startPuzzle(def.id); };
      openSheet(hn, { cls: 'narrow', label: T.hint, dismiss: false });
    }
  };
  openSheet(n, { dismiss: false, cls: 'narrow', label: ok ? T.solved : T.notSolved });
}
$('btn-pz-reset').onclick = () => { if (G.puzzle) startPuzzle(G.puzzle.id); };
$('btn-pz-hint').onclick = () => openHint();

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
    G.startedAt = performance.now();
    await playEvents(events, id);
    if (id !== G.matchId) return;
    settle();
  };
  ok.onclick = confirm;
  openSheet(n, { dismiss: false, cls: 'wide', label: T.mulliganTitle });
  if (AUTO) after(confirm, 50);
}

/** Submit a human action. Rejected actions change nothing. */
async function run(action) {
  if (G.busy || !G.state) return false;
  if (G.puzzle && action.type === 'end') {
    // A challenge is judged as the turn is handed over; only a survive goal plays on.
    const verdict = judge(G.puzzle, G.state, 'end');
    if (verdict) { SND.cue('tick'); puzzleDone(verdict); return true; }
    G.pzEnded = true;
  }
  const r = E.apply(G.state, action, { record: true });
  if (!r.ok) { deny(r.error); return false; }
  G.actions.push(action);
  if (action.type === 'end') SND.cue('tick');
  learn(action);
  G.sel = null;
  G.busy = true;
  const id = G.matchId;
  try {
    await playEvents(r.events, id);
    if (id !== G.matchId) return true;
    settle();
  } catch (err) { if (id === G.matchId) recover('run', err); }
  return true;
}

// ---------- first-game guidance ----------
// One short line in the status ribbon, chosen from the position, until the player has done the
// thing once. Nothing is blocked and nothing waits on it.
const COACH = ['play', 'attack', 'rest', 'power', 'guard', 'end'];
function coachTip(v) {
  const c = LIB.settings.coach;
  if (c.done || AUTO || G.puzzle) return null;
  const me = G.human, p = v.players[me], o = v.players[1 - me];
  const ready = p.board.some((m) => E.attackInfo(v, m.iid).ok);
  const playable = p.hand.some((x) => E.playInfo(v, me, x.iid).ok);
  const power = E.powerInfo(v, me).ok;
  if (ready && !c.guard && o.board.some((m) => m.guard)) return 'guard';
  if (ready && !c.attack) return 'attack';
  if (playable && !c.play) return 'play';
  if (!c.rest && !ready && p.board.some((m) => m.sleeping)) return 'rest';
  if (!c.power && power && !playable) return 'power';
  if (!c.end && !ready && !playable && !power) return 'end';
  return null;
}
function learn(action) {
  const c = LIB.settings.coach;
  if (c.done || AUTO || G.puzzle) return;
  const before = COACH.filter((k) => c[k]).length;
  if (action.type === 'play') c.play = true;
  if (action.type === 'power') c.power = true;
  if (action.type === 'attack') { c.attack = true; if (G.tip === 'guard') c.guard = true; }
  if (action.type === 'end') { if (G.tip === 'rest') c.rest = true; if (G.tip === 'end') c.end = true; }
  const now = COACH.filter((k) => c[k]).length;
  if (now === COACH.length) c.done = true;
  if (now !== before) LIB.saveSettings();
}

/**
 * Bring the table back in line with the rules state. The match itself is never behind: every
 * action is resolved by the engine before anything is shown, so the worst a presentation
 * failure can do is leave the picture and the input lock stale. This drops whatever playback
 * was in flight, shows the current position and hands the turn to whoever holds it.
 */
function recover(why, err) {
  if (!G.state) return;
  console.warn('table recovered:', why, err || '');
  G.recoveries++;
  G.matchId++;
  flushSleeps();
  clearFx();
  $('banner').className = '';
  beat = performance.now();
  try { settle(); } catch (e) { console.error('recover', e); }
}
// Watchdog: playback marks time at every beat. Silence while the table is locked means the
// chain of waits was lost, so the table is resynchronised. It is checked from frames and from a
// plain interval, so one stalled clock cannot disable it.
function tableLocked() {
  const s = G.state;
  return !!s && G.busy && !document.hidden && s.phase !== 'mulligan' && !(s.phase === 'over' && G.resultShown);
}
function watchdog(now) {
  if (!tableLocked()) { beat = now; return; }
  if (now - beat > 4000 + 3000 / (SPEED * quick)) recover('watchdog');
}
// If frames have gone quiet while something is waiting, the interval does the pumping itself.
setInterval(() => {
  const now = performance.now();
  if (frameQueued && now - frameAt > 1000) frameQueued = false; // that frame is not coming soon; allow another request
  if ((pending.size || tableLocked()) && now - lastPump > 200) pump();
}, 250);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelDrag();
    // Finish the playback in flight without waiting; the ledger keeps the full account.
    if (G.state && G.busy && G.state.phase !== 'mulligan') G.away = true;
    flushSleeps();
  } else {
    beat = performance.now();
    clearFx();
    if (G.state) { render(); if (G.away && !G.resultShown) toast(T.whileAway); }
    G.away = false;
  }
});

// After any resolved batch: show the result, hand over to the bot, or unlock input.
function settle() {
  const s = G.state;
  G.view = s;
  if (G.puzzle) {
    if (G.pzVerdict) { G.busy = true; render(); return; }
    const verdict = s.phase === 'over' ? judge(G.puzzle, s, 'action') : s.active === G.human && G.pzEnded ? judge(G.puzzle, s, 'back') : null;
    if (verdict) { puzzleDone(verdict); return; }
    if (s.active !== G.human) { botLoop(); return; }
    G.busy = false; render(); keyFocus();
    return;
  }
  if (s.phase === 'over') { G.busy = true; render(); showResult(); return; }
  if (s.active !== G.human || AUTO) { botLoop(); return; }
  G.busy = false;
  render();
  keyFocus();
}

async function botLoop() {
  const id = G.matchId;
  try { await botTurns(id); } catch (err) { if (id === G.matchId) recover('bot', err); }
}
async function botTurns(id) {
  const s = G.state;
  G.busy = true;
  render();
  let n = 0;
  const cfg = levelOf(G.level);
  while (s.phase === 'main' && (s.active !== G.human || (AUTO && !G.puzzle))) {
    await sleep(400);
    if (id !== G.matchId) return;
    const seat = s.active;
    let a = { type: 'end' };
    // The search is bounded by node budgets and, here, by wall time; any failure falls back to End Turn.
    // (A challenge's reply is bounded by nodes alone, so it is the same on every device.)
    if (n++ <= 60) { try { a = chooseAction(s, seat, { level: G.level, timeMs: G.puzzle ? 0 : cfg.time, stats: G.ai }); } catch (err) { console.error('bot', err); } }
    if (a.type === 'attack') {
      setStatus('intent', T.intent(cap(nameOf(a.source)), nameOf(a.target)));
      await sleep(340);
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
    try {
      if (document.hidden) { logEvent(ev); G.view = ev.snap; } else await animate(ev);
    } catch (err) { console.error('playback', ev.t, err); G.view = ev.snap; }
  }
  if (id === G.matchId) clearMarks();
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
/** Match statistics, counted from the same rule events the ledger is written from. */
function tally(ev) {
  const st = G.stats;
  if (!st) return;
  switch (ev.t) {
    case 'play': if (!CARDS[ev.card].generated) st[ev.pl].played++; break;
    case 'damage':
      for (const x of ev.hits) {
        if (!x || x.shell) continue;
        const c = E.findChar(ev.snap, x.id);
        if (!c) continue;
        const by = st[1 - c.pl], n = x.n + (x.armor || 0);
        if (c.kind === 'hero') by.face += n;
        by.best = Math.max(by.best, n);
      }
      break;
    case 'deaths': ev.pls.forEach((pl) => { st[1 - pl].kills++; }); break;
    case 'heal': if (ev.n > 0) st[ev.pl].mended += ev.n; break;
    case 'armor': st[ev.pl].mended += ev.n; break;
    case 'over':
      G.endedAt = performance.now();
      if (!AUTO && !G.puzzle) {
        const r = LIB.settings.record;
        r[ev.winner === 'draw' ? 'd' : ev.winner === G.human ? 'w' : 'l']++;
        LIB.saveSettings();
      }
      break;
    default:
  }
}
function logEvent(ev) {
  remember(ev.snap);
  try { tally(ev); } catch (err) { console.error('tally', err); }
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
/** Apply a snapshot. Units and cards that keep their place in the DOM slide to their new spot (spread, close gaps, settle the fan). */
function show(v) {
  const before = reduced.matches ? null : [...document.querySelectorAll('#row-0 .token, #row-1 .token, #hand .card')].map((el) => [el, el.offsetLeft]);
  G.view = v;
  render();
  if (!before) return;
  // read every new position first, then start the slides: no layout thrash
  const moves = [];
  for (const [el, x] of before) {
    if (!el.isConnected) continue;
    const dx = x - el.offsetLeft;
    if (Math.abs(dx) > 1.5) moves.push([el, dx]);
  }
  for (const [el, dx] of moves) el.animate({ translate: [`${dx}px 0`, '0 0'] }, { duration: dur(150), easing: EASE });
}
const elFor = (id) => document.querySelector(`#battle [data-id="${id}"]`);
const handEl = (iid) => document.querySelector(`#hand .card[data-iid="${iid}"]`);
function center(el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
/** Where a character is, or was: units that just died leave a mark until their Last Light has fired. */
const marks = new Map();
function posOf(id) {
  const el = elFor(id);
  if (el) return center(el);
  const m = marks.get(id);
  return m ? { x: m.x, y: m.y } : null;
}
function clearMarks() { for (const m of marks.values()) m.el.remove(); marks.clear(); }
function clearFx() { marks.clear(); P.clear(); $('fx').replaceChildren(); }
// ---------- interaction feedback ----------
// What the hand does before the rules answer: a press, a charge, a refusal. All of it is decoration
// started and forgotten in the same call; nothing waits for it and reduced motion gets the static part only.
const crewOfEl = (el) => (/crew-(kiln|tide)/.exec(el.className) || [0, 'common'])[1];
const myCrew = () => KEEPERS[G.state.players[G.human].keeper].crew;
/** Restart a short class on any element. */
function pulse(el, cls, ms = 340) {
  if (!el) return;
  el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  after(() => el.classList.remove(cls), ms);
}
/** A playable card is pressed (or chosen from the keyboard): contact ripple, a few chips or drops, a rim of light. */
function pressFx(el, pt) {
  const crew = crewOfEl(el);
  P.ripple(pt, crew);
  P.emit(pt, crew, { count: 6, spread: 40, ms: 230 });
  pulse(el, 'rim', 320);
}
/** An attacker gathers inward, a power rises: the moment before a target is chosen. */
function chargeFx(el, crew, mode) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  P.emit({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, crew, { count: 6, spread: r.width * 0.72, ms: 270, mode });
  pulse(el, 'charging', 400);
}
/** Refused: a dull outline and a short jiggle on the thing that said no. Never a spark. */
function rejectFx(el) {
  if (!el || !el.isConnected) return;
  pulse(el, 'rejected', 440);
  P.ripple(center(el), 'common', { cls: 'nope', ms: 300 });
}
/** Sharp streaks thrown onward from a heavy hit, in the direction the blow travelled. */
let lastAtk = null;
function impactFx(hits, ev, crew) {
  let shown = 0;
  for (const x of hits) {
    if (x.shell || !(x.n >= 3) || shown >= 3) continue;
    const to = posOf(x.id);
    if (!to) continue;
    const fromId = ev.combat ? (lastAtk && (x.id === lastAtk.target ? lastAtk.src : lastAtk.src === x.id ? lastAtk.target : null)) : ev.src;
    const fromEl = fromId && fromId !== x.id ? elFor(fromId) : null, from = fromEl && center(fromEl);
    P.emit(to, ev.combat && fromEl && fromEl.classList.contains('token') ? crewOfEl(fromEl) : crew,
      { mode: 'cone', angle: from ? Math.atan2(to.y - from.y, to.x - from.x) : -Math.PI / 2, arc: from ? 1.5 : 6.3, count: x.n >= 5 ? 12 : 8, spread: 50, ms: 250, variant: shown % 2 ? undefined : 2 });
    shown++;
  }
}
/** A short-lived element in the effects layer, removed by a timer so nothing depends on animation callbacks. */
function fxNode(cls, x, y, ms, html) {
  const n = h('i', cls, html);
  n.style.left = x + 'px'; n.style.top = y + 'px';
  $('fx').append(n);
  after(() => n.remove(), ms);
  return n;
}
function ring(pt, cls, ms = 420) {
  if (!pt || reduced.matches) return;
  const n = fxNode('ring ' + cls, pt.x, pt.y, dur(ms) + 60);
  n.style.animationDuration = dur(ms) + 'ms';
}
/** Paper sparks, shell shards or droplets thrown outward from a point. */
function burst(pt, cls, count, spread = 44, ms = 260) {
  if (!pt || reduced.matches) return;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.9, d = spread * (0.45 + Math.random() * 0.7);
    const n = fxNode('spark ' + cls, pt.x, pt.y, dur(ms) + 80);
    n.animate([
      { transform: 'translate(-50%,-50%) rotate(0deg) scale(1)', opacity: 1 },
      { transform: `translate(calc(-50% + ${(Math.cos(a) * d).toFixed(1)}px), calc(-50% + ${(Math.sin(a) * d + 12).toFixed(1)}px)) rotate(${Math.round(Math.random() * 300 - 150)}deg) scale(.35)`, opacity: 0 },
    ], { duration: dur(ms), easing: EASE, fill: 'forwards' });
  }
}
/** Carry a fixed-position node onto a target element: travel, then compress into it. */
function carry(node, toEl, travel = 240, squash = 120) {
  const a = node.getBoundingClientRect(), b = toEl.getBoundingClientRect();
  const sc = Math.max(0.2, b.width / Math.max(a.width, 1));
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const total = travel + squash, at = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`;
  node.animate([
    { translate: '0 0', scale: '1', opacity: 1, easing: 'ease-in-out' },
    { translate: at, scale: String(sc * 1.06), opacity: 1, offset: travel / total, easing: 'ease-in' },
    { translate: at, scale: String(sc * 0.82), opacity: 0 },
  ], { duration: dur(total), fill: 'forwards' });
  after(() => node.remove(), dur(total) + 40);
}
/** A loose copy of a hand card at a screen point, used while it travels. */
function flyer(def, from) {
  const c = makeCard(def);
  c.classList.add('fly-card');
  c.style.fontSize = from.font;
  c.style.left = from.x + 'px'; c.style.top = from.y + 'px';
  $('fx').append(c);
  return c;
}
function handOrigin(iid) {
  const el = handEl(iid);
  if (G.drop && performance.now() - G.drop.t < 400 && G.drop.id === iid) return { x: G.drop.x, y: G.drop.y, font: G.drop.font };
  if (!el) return null;
  const c = center(el);
  return { x: c.x, y: c.y, font: getComputedStyle(el).fontSize };
}

function pop(id, text, cls, delay = 0, at = null) {
  const c = at || posOf(id);
  if (!c) return;
  const n = h('div', 'pop ' + cls, text);
  n.style.left = c.x + 'px'; n.style.top = c.y + 'px';
  n.style.animationDelay = dur(delay) + 'ms';
  n.style.animationDuration = Math.max(dur(620), 250) + 'ms';
  $('fx').append(n);
  n.addEventListener('animationend', () => n.remove());
  after(() => n.remove(), 2500);
}
/** Restart a short CSS flash on one or many elements with a single forced reflow. */
function flash(ids, cls, time = 420) {
  const els = (Array.isArray(ids) ? ids : [ids]).map(elFor).filter(Boolean);
  if (!els.length) return;
  for (const el of els) el.classList.remove(cls);
  void els[0].offsetWidth;
  for (const el of els) el.classList.add(cls);
  after(() => { for (const el of els) el.classList.remove(cls); }, time);
}
function popHits(hits) {
  let big = false;
  hits = hits.filter(Boolean);
  const pts = hits.map((x) => posOf(x.id)); // measure before anything is added
  hits.forEach((x, i) => {
    const pt = pts[i];
    if (x.shell) {
      pop(x.id, 'Shell breaks', 'shellbreak', i * 70, pt);
      burst(pt, 'shard', 7, 40, 300);
      { const tok = elFor(x.id); shellShatter(pt, tok ? tok.offsetWidth : 60); ring(pt, 'shellring', 380); }
      SND.cue('shell');
      return;
    }
    if (x.armor) { pop(x.id, `−${x.armor} armor`, 'armor', i * 70, pt); ring(pt, 'steel', 320); P.emit(pt, 'common', { mode: 'out', count: 3 + Math.min(x.armor, 4), spread: 50, ms: 280, variant: 2 }); SND.cue('armor'); }
    if (x.n) pop(x.id, '−' + x.n, 'dmg', i * 70 + (x.armor ? 140 : 0), pt);
    ring(pt, 'impact', 160);
    if (x.n >= 4) big = true;
  });
  flash(hits.filter((x) => x.shell).map((x) => x.id), 'crack');
  flash(hits.filter((x) => !x.shell).map((x) => x.id), 'hit');
  if (hits.some((x) => !x.shell)) SND.cue(big ? 'impact' : 'thud');
}
/** Single projectiles: a coal arc for Kiln, a water bead for Tide, from the source to each recipient. */
async function bolts(src, ids, cls) { return boltFrom(posOf(src), ids.filter((id) => id !== src), cls); }
async function boltFrom(a, ids, cls) {
  if (!a || reduced.matches) return;
  const list = [];
  for (const b of ids.map(posOf)) {
    if (!b) continue;
    const n = h('div', 'bolt ' + cls);
    $('fx').append(n);
    const mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.18, my = (a.y + b.y) / 2 - Math.abs(b.x - a.x) * 0.18 - 24;
    n.animate([
      { transform: `translate(${a.x}px,${a.y}px) scale(.6)`, opacity: 0.4 },
      { transform: `translate(${mx}px,${my}px) scale(1.15)`, opacity: 1 },
      { transform: `translate(${b.x}px,${b.y}px) scale(.9)`, opacity: 1 },
    ], { duration: dur(280), easing: 'ease-in-out', fill: 'forwards' });
    list.push(n);
  }
  // Timers, not animation callbacks, pace the sequence: a throttled or cancelled animation must never strand a turn.
  if (list.length) { if (cls !== 'ash') SND.cue(cls === 'coal' ? 'coal' : 'water'); await sleep(280); }
  for (const n of list) n.remove();
}
/** Area effects sweep each affected row once; the numbers land together when the front has passed. */
async function sweepRows(ids, cls) {
  if (reduced.matches) return;
  const rows = new Set();
  for (const id of ids) { const el = elFor(id); if (el && el.parentNode.classList.contains('row')) rows.add(el.parentNode); }
  if (!rows.size) return;
  for (const row of rows) {
    const toks = [...row.querySelectorAll('.token:not(.ghost)')];
    if (!toks.length) continue;
    const a = toks[0].getBoundingClientRect(), b = toks[toks.length - 1].getBoundingClientRect();
    const n = h('i', 'sweep ' + cls);
    const w = b.right - a.left + 40;
    Object.assign(n.style, { left: a.left - 20 + 'px', top: a.top - 6 + 'px', width: w + 'px', height: a.height + 12 + 'px' });
    n.innerHTML = '<b></b>';
    $('fx').append(n);
    n.firstChild.animate([{ transform: 'translateX(-100%)', opacity: 0.2 }, { opacity: 1, offset: 0.25 }, { opacity: 1, offset: 0.75 }, { transform: `translateX(${w}px)`, opacity: 0 }],
      { duration: dur(320), easing: 'ease-in-out', fill: 'forwards' });
    after(() => n.remove(), dur(320) + 60);
  }
  if (cls === 'coal' || cls === 'water') SND.cue(cls === 'coal' ? 'coal' : 'wave');
  await sleep(250);
}
async function lunge(src, target) {
  const a = elFor(src), b = elFor(target);
  if (!a || !b) return;
  SND.cue('swing');
  if (reduced.matches) { flash(src, 'hit'); return; }
  const p = center(a), q = center(b), dx = q.x - p.x, dy = q.y - p.y;
  a.classList.add('lunging');
  // pull back 65, lunge 105, hold contact 45, return 155
  const an = a.animate([
    { transform: 'translate(0,0)', easing: 'ease-out' },
    { transform: `translate(${-dx * 0.1}px,${-dy * 0.1}px) scale(1.04)`, offset: 65 / 370, easing: 'cubic-bezier(.5,0,.9,.5)' },
    { transform: `translate(${dx * 0.78}px,${dy * 0.78}px) scale(1.1)`, offset: 170 / 370 },
    { transform: `translate(${dx * 0.78}px,${dy * 0.78}px) scale(1.1)`, offset: 215 / 370, easing: EASE },
    { transform: 'translate(0,0)' },
  ], { duration: dur(370) });
  after(() => { an.cancel(); a.classList.remove('lunging'); }, dur(370) + 30);
  // the attacker leaves a short wake of its crew's motes along the line of the charge
  { const crew = crewOfEl(a); for (let i = 1; i <= 3; i++) after(() => P.emit({ x: p.x + dx * 0.2 * i, y: p.y + dy * 0.2 * i }, crew, { mode: 'trail', count: 2, ms: 300 }), dur(65 + i * 30)); }
  await sleep(170);
}
/** Opposing plays are shown face-up long enough to read; the full text is in the ledger. */
async function reveal(ev) {
  const def = CARDS[ev.card], c = makeCard(def);
  c.classList.add('full', 'reveal');
  $('fx').append(c);
  SND.cue('paper');
  await sleep(def.type === 'spell' ? 900 : 700);
  return c;
}
function dismiss(node) {
  if (!node) return;
  node.classList.add('out');
  after(() => node.remove(), 220);
}
let bannerTimer = 0;
function banner(text, mine) {
  const b = $('banner');
  b.textContent = text;
  b.className = 'show ' + (mine ? 'mine' : 'theirs');
  b.style.animationDuration = Math.max(dur(760), 200) + 'ms';
  cancelAfter(bannerTimer);
  bannerTimer = after(() => { b.className = ''; }, Math.max(dur(780), 200));
}
/** Local draw: the card leaves the deck face-down, turns over midway and settles into the fan. */
function flyDraw(iid) {
  const el = handEl(iid);
  if (!el || reduced.matches) return;
  const from = center($('my-deck')), to = center(el);
  const dx = from.x - to.x, dy = from.y - to.y;
  const back = h('span', 'c-back');
  el.append(back);
  el.classList.add('flying');
  const opt = { duration: dur(300), easing: 'ease-in-out' };
  el.animate([
    { translate: `${dx}px ${dy}px`, scale: '.42 .42' },
    { translate: `${dx * 0.42}px ${dy * 0.5 - 18}px`, scale: '.04 .8', offset: 0.5 },
    { translate: '0 0', scale: '1 1' },
  ], opt);
  back.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.51 }, { opacity: 0 }], opt);
  after(() => { back.remove(); el.classList.remove('flying'); }, dur(300) + 20);
}
/** Opposing draws stay face-down: a card back slides from their deck chip to their hand chip. */
function flyBack() {
  if (reduced.matches) return;
  const a = center($('opp-deck')), b = center($('opp-hand'));
  const n = fxNode('fly-back', a.x, a.y, dur(200) + 40);
  n.animate([{ transform: 'translate(-50%,-50%) scale(.7)', opacity: 0.2 }, { transform: `translate(calc(-50% + ${b.x - a.x}px), calc(-50% + ${b.y - a.y}px)) scale(1)`, opacity: 1 }], { duration: dur(200), easing: 'ease-in-out', fill: 'forwards' });
}
/** A card drawn into a full hand is shown, then burns with a short paper flare. */
async function burnCard(ev) {
  const def = CARDS[ev.card], c = makeCard(def);
  c.classList.add('full', 'reveal', 'burning');
  if (ev.pl !== G.human) c.classList.add('theirs');
  $('fx').append(c);
  SND.cue('burn');
  await sleep(430);
  burst(center(c), 'paper', 12, 70, 320);
  await sleep(240);
  c.remove();
}

/** For a Salvage card in hand: one line saying whether the bonus would happen if it were played now. */
function salvageNote(def) {
  if (def.type === 'spell' && G.view && !def.generated) {
    const n = G.view.phase === 'main' && G.view.active === G.human ? E.resounders(G.view, G.human).length : 0;
    if (n) return `<p class="res-note on">${T.resNote(n)}</p>`;
  }
  const c = condOf(def);
  if (!c || !G.view) return '';
  const on = c.ready(G.view, G.human);
  return `<p class="${c.cls}-note ${on ? 'on' : 'off'}">${on ? c.on : c.off}</p>`;
}
/** The two conditional keywords share their hand marker, label and inspection line; only the look differs. */
const COND = [
  { key: 'salvage', cls: 'salv', ready: E.salvageReady, label: T.salvageLabel, on: T.salvageOn, off: T.salvageOff },
  { key: 'slipstream', cls: 'slip', ready: E.slipReady, label: T.slipLabel, on: T.slipOn, off: T.slipOff },
  { key: 'flotilla', cls: 'flot', ready: E.flotillaReady, label: T.flotLabel, on: T.flotOn, off: T.flotOff },
];
function condOf(def) { return COND.find((c) => def[c.key]); }
/** Damage the pending choice would deal to the one character it is aimed at; 0 when it deals none. */
function blowOf(sel, v) {
  if (!sel || sel.mode !== 'target') return 0;
  if (sel.kind === 'attack') { const c = E.findChar(v, sel.source); return c && c.kind === 'minion' ? E.atkOf(c.obj) : 0; }
  let ops = [];
  if (sel.kind === 'power') ops = KEEPERS[v.players[G.human].keeper].power.ops;
  else { const c = v.players[G.human].hand.find((x) => x.iid === sel.card), d = c && CARDS[c.id]; if (d) ops = d.spell || d.arrival || []; }
  const op = ops.find((o) => o.op === 'damage' && o.who === 'target');
  return op ? op.n : 0;
}
/** A minion leaving play: the token is cut on a slant and its halves fall away while a wisp of its crew's light rises. */
function deathFx(el, pt, def, total) {
  if (reduced.matches) return;
  const fam = familyOf(def.crew);
  if (total <= 3) {
    const r = (el.querySelector('.t-frame') || el).getBoundingClientRect(), ms = dur(400);
    for (const side of [0, 1]) {
      const n = fxNode(`death-half s${side} crew-${def.crew}`, r.left, r.top, ms + 80, `<span>${cardArt(def)}</span>`);
      n.style.width = r.width + 'px'; n.style.height = r.height + 'px';
      const dx = (side ? 1 : -1) * r.width * (0.2 + Math.random() * 0.1), rot = (side ? 1 : -1) * (10 + Math.random() * 8);
      n.animate([
        { transform: 'translate(0,0) rotate(0deg)', opacity: 1, filter: 'grayscale(0) brightness(1.6)' },
        { transform: `translate(${(dx * 0.35).toFixed(1)}px, ${side ? 2 : -2}px) rotate(${(rot * 0.3).toFixed(1)}deg)`, opacity: 1, filter: 'grayscale(.6) brightness(1.1)', offset: 0.3, easing: 'ease-in' },
        { transform: `translate(${dx.toFixed(1)}px, ${(r.height * 0.34).toFixed(1)}px) rotate(${rot.toFixed(1)}deg)`, opacity: 0, filter: 'grayscale(1) brightness(.7)' },
      ], { duration: ms, fill: 'forwards' });
    }
    const cut = fxNode('death-cut', pt.x, pt.y, dur(260) + 60);
    cut.style.setProperty('--h', Math.round(r.height * 1.25) + 'px');
    cut.style.animationDuration = dur(260) + 'ms';
    el.classList.add('cleft');
  }
  if (total <= 5) {
    const w = fxNode('death-wisp ' + fam, pt.x, pt.y, dur(620) + 80);
    w.style.animationDuration = dur(620) + 'ms';
    w.style.setProperty('--sway', (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 8) + 'px');
  }
  P.emit(pt, fam, { mode: 'up', count: total > 3 ? 3 : 5, spread: 30, ms: 420 });
}
/** Decoration for the result sheet: lanterns rise behind a win, ash drifts down behind a loss. Built once, runs out by itself. */
function resultFx(key, crew) {
  if (reduced.matches || key === 'draw') return null;
  const box = h('div', `r-fx ${key} crew-${crew}`), n = key === 'win' ? 16 : 12;
  box.setAttribute('aria-hidden', 'true');
  if (key === 'win') box.append(h('b', 'r-rays'));
  for (let i = 0; i < n; i++) {
    const f = h('i', 'v' + (i % 3));
    f.style.left = ((i + 0.5) / n * 100 + Math.random() * 5 - 2.5).toFixed(1) + '%';
    f.style.animationDelay = (Math.random() * 1.8).toFixed(2) + 's';
    f.style.animationDuration = (2.6 + Math.random() * 2.2).toFixed(2) + 's';
    f.style.setProperty('--sway', (Math.random() * 30 - 15).toFixed(0) + 'px');
    box.append(f);
  }
  return box;
}
/** Slipstream's own shape: one curved ribbon of light that crosses the point and is gone. */
function ribbonPass(pt, width = 120, ms = 520) {
  if (!pt || reduced.matches) return;
  const n = fxNode('slip-ribbon', pt.x, pt.y, dur(ms) + 60);
  n.style.setProperty('--w', Math.round(width) + 'px');
  n.style.animationDuration = dur(ms) + 'ms';
}
/** Resound's own shape: paired sound arcs that open to the left and right of the point and are gone. */
function echoArcs(pt, width = 80, ms = 520) {
  if (!pt || reduced.matches) return;
  const n = fxNode('res-echo', pt.x, pt.y, dur(ms) + 220, '<b></b><b></b><b></b>');
  n.style.setProperty('--w', Math.round(width) + 'px');
  n.style.setProperty('--ms', dur(ms) + 'ms');
}
/** Vigil's own shape: a tall lantern glow that swells over the watcher with a beam rising from it. */
function lampGlow(pt, width = 70, ms = 560) {
  if (!pt || reduced.matches) return;
  const n = fxNode('vig-lamp', pt.x, pt.y, dur(ms) + 120, '<b></b><b></b>');
  n.style.setProperty('--w', Math.round(width) + 'px');
  n.style.setProperty('--ms', dur(ms) + 'ms');
}
/** Sortie's own shape: three pennant chevrons fly out from the minion along the line of the attack it came back from. */
function sortieFx(pt, ang, width = 60) {
  if (!pt || reduced.matches) return;
  ring(pt, 'sortiering', 400);
  const deg = Math.round(ang * 57.3), reach = width * 1.5;
  for (let i = 0; i < 3; i++) {
    const ms = dur(380), n = fxNode('sortie-chev', pt.x, pt.y, ms + dur(i * 70) + 80);
    n.style.setProperty('--w', Math.round(width * (0.62 - i * 0.1)) + 'px');
    const at = (d, s) => `translate(-50%,-50%) rotate(${deg}deg) translateX(${d.toFixed(1)}px) scale(${s})`;
    n.animate([
      { transform: at(width * 0.1, 0.5), opacity: 0 },
      { transform: at(width * 0.45, 1), opacity: 1, offset: 0.25, easing: 'ease-out' },
      { transform: at(reach, 0.85), opacity: 0 },
    ], { duration: ms, delay: dur(i * 70), fill: 'both' });
  }
}
/** Combat contact: a blade stroke across the character that was hit, crossed by a second for a heavy blow. */
function slashMark(pt, width = 60, heavy = false, crew = 'common') {
  if (!pt || reduced.matches) return;
  const tilt = -38 + Math.random() * 16;
  for (let i = 0; i < (heavy ? 2 : 1); i++) {
    const ms = dur(300), n = fxNode('slash crew-' + crew, pt.x, pt.y, ms + dur(i * 60) + 80);
    n.style.setProperty('--w', Math.round(width * (heavy ? 1.25 : 1)) + 'px');
    const r = i ? -tilt + 180 : tilt;
    n.animate([
      { transform: `translate(-50%,-50%) rotate(${r}deg) scaleX(0)`, opacity: 1 },
      { transform: `translate(-50%,-50%) rotate(${r}deg) scaleX(1)`, opacity: 1, offset: 0.35, easing: 'ease-out' },
      { transform: `translate(-50%,-50%) rotate(${r}deg) scaleX(1.06) scaleY(.3)`, opacity: 0 },
    ], { duration: ms, delay: dur(i * 60), fill: 'both' });
  }
}
/** Grit's own shape: a jagged spark-star struck off the minion that took the blow and stayed up. */
function gritStar(pt, width = 70, ms = 440) {
  if (!pt || reduced.matches) return;
  const n = fxNode('grit-star', pt.x, pt.y, dur(ms) + 100, '<b></b><b></b>');
  n.style.setProperty('--w', Math.round(width) + 'px');
  n.style.setProperty('--ms', dur(ms) + 'ms');
}
/** A Shell breaking: the dome flashes and widens, and its facets fly apart and fall. */
function shellShatter(pt, width = 60) {
  if (!pt || reduced.matches) return;
  const dome = fxNode('shell-dome', pt.x, pt.y, dur(420) + 80);
  dome.style.setProperty('--w', Math.round(width) + 'px');
  dome.style.animationDuration = dur(420) + 'ms';
  const count = 9;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.5, r0 = width * 0.42, d = width * (0.7 + Math.random() * 0.6);
    const x0 = Math.cos(a) * r0, y0 = Math.sin(a) * r0, x1 = Math.cos(a) * (r0 + d), y1 = Math.sin(a) * (r0 + d) * 0.8;
    const ms = dur(420 + Math.random() * 200), spin = Math.round(Math.random() * 500 - 250);
    const f = fxNode('shell-frag v' + (i % 3), pt.x, pt.y, ms + 80);
    f.animate([
      { transform: `translate(-50%,-50%) translate(${x0.toFixed(1)}px,${y0.toFixed(1)}px) rotate(${Math.round(a * 57.3)}deg) scale(1)`, opacity: 1 },
      { transform: `translate(-50%,-50%) translate(${x1.toFixed(1)}px,${y1.toFixed(1)}px) rotate(${Math.round(a * 57.3) + spin * 0.6}deg) scale(.9)`, opacity: 1, offset: 0.5, easing: 'ease-in' },
      { transform: `translate(-50%,-50%) translate(${(x1 * 1.08).toFixed(1)}px,${(y1 + width * 0.7).toFixed(1)}px) rotate(${Math.round(a * 57.3) + spin}deg) scale(.4)`, opacity: 0 },
    ], { duration: ms, easing: 'ease-out', fill: 'forwards' });
  }
  P.emit(pt, 'tide', { mode: 'out', count: 7, spread: width * 0.8, ms: 320, variant: 0 });
}
/** Fatigue: ash flakes drift down over the keeper, more of them the harder the empty deck hits. */
function ashFall(pt, n = 5, spread = 60) {
  if (!pt || reduced.matches) return;
  for (let i = 0; i < n; i++) {
    const x = pt.x + (Math.random() - 0.5) * spread * 1.8, y = pt.y - spread * (0.5 + Math.random() * 0.5);
    const ms = dur(620 + Math.random() * 320), sway = (Math.random() - 0.5) * 30;
    const f = fxNode('ash-flake', x, y, ms + dur(i * 45) + 80);
    f.animate([
      { transform: 'translate(-50%,-50%) rotate(0deg) scale(.5)', opacity: 0 },
      { transform: `translate(-50%,-50%) translate(${(sway * 0.5).toFixed(1)}px,${(spread * 0.5).toFixed(1)}px) rotate(120deg) scale(1)`, opacity: 0.95, offset: 0.3 },
      { transform: `translate(-50%,-50%) translate(${sway.toFixed(1)}px,${(spread * 1.5).toFixed(1)}px) rotate(300deg) scale(.6)`, opacity: 0 },
    ], { duration: ms, delay: dur(i * 45), easing: 'ease-in', fill: 'both' });
  }
}
/** Healing: small crosses float up from the mended character, more of them for a larger heal. */
function plusRise(pt, n = 3, spread = 30) {
  if (!pt || reduced.matches) return;
  for (let i = 0; i < n; i++) {
    const x = pt.x + (Math.random() - 0.5) * spread * 1.6, y = pt.y + (Math.random() - 0.3) * spread * 0.6;
    const ms = dur(520 + Math.random() * 200);
    const node = fxNode('heal-plus', x, y, ms + dur(i * 70) + 60);
    node.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-90%) scale(1.1)', opacity: 1, offset: 0.3 }, { transform: `translate(${((Math.random() - 0.5) * 16).toFixed(1)}px, ${(-spread * 1.5).toFixed(1)}px) translate(-50%,-50%) scale(.7)`, opacity: 0 }],
      { duration: ms, delay: dur(i * 70), easing: 'ease-out', fill: 'both' });
  }
}
/** A card leaving a deck: a glint on the deck chip and a few flecks thrown toward the hand. */
function deckGlint(chip, crew, up) {
  if (!chip || reduced.matches) return;
  const c = center(chip);
  pulse(chip, 'drawn', 360);
  P.emit(c, crew, { mode: 'cone', angle: up ? -Math.PI / 2 : Math.PI * 0.75, arc: 1.1, count: 4, spread: 30, ms: 300 });
}
/**
 * Every spell leaves a mark over the channel as it is cast: a turning copper triangle for Kiln, widening
 * water ovals for Tide, a brass ring for the commons, larger for dearer spells. Decoration only.
 */
function spellSigil(crew, cost) {
  if (reduced.matches) return;
  const c = center($('ribbon')), size = 64 + Math.min(cost, 7) * 9, ms = dur(560);
  const n = fxNode('sigil ' + crew, c.x, c.y, ms + 80, '<b></b><b></b>');
  n.style.setProperty('--z', size + 'px');
  n.style.setProperty('--ms', ms + 'ms');
  P.emit(c, crew, { mode: crew === 'kiln' ? 'up' : 'out', count: 5 + Math.min(cost, 6), spread: size * 0.5, ms: 380 });
}
/** A band of light crosses a row that is buffed together, and each minion in it lifts a few sparks as it passes. */
function buffWave(ids, cls, crew) {
  if (reduced.matches) return;
  const toks = ids.map(elFor).filter((el) => el && el.parentNode.classList.contains('row'));
  if (toks.length > 1) sweepRows(ids, cls);
  toks.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left).forEach((el, i) => {
    after(() => { if (!el.isConnected) return; const c = center(el); P.emit({ x: c.x, y: c.y + el.offsetHeight * 0.2 }, crew, { mode: 'up', count: toks.length > 3 ? 3 : 4, spread: el.offsetWidth * 0.5, ms: 360 }); }, dur(60 + i * 60));
  });
}
/** Flotilla's own shape: three small pennants that run up side by side and are gone. */
function pennants(pt, width = 90, ms = 560) {
  if (!pt || reduced.matches) return;
  const n = fxNode('flot-flags', pt.x, pt.y, dur(ms) + 160, '<b></b><b></b><b></b>');
  n.style.setProperty('--w', Math.round(width) + 'px');
  n.style.setProperty('--ms', dur(ms) + 'ms');
}
/** The row reaching three on my turn switches Flotilla on: the cards in hand that use it say so, once per change. */
let flotWokeAt = 0;
function flotWake(el) {
  const pt = center(el), now = performance.now();
  pennants(pt, el.offsetWidth * 1.5, 520);
  pulse(el, 'flot-wake', 700);
  if (now - flotWokeAt > 400) { flotWokeAt = now; pop(null, T.kwPop.flotReady, 'kw kw-flotilla', 0, { x: pt.x, y: pt.y - el.offsetHeight * 0.55 }); SND.cue('trigger'); }
}
/**
 * Chain: the third and every later card I play in one turn is counted aloud over the channel, and the
 * hand throws up more sparks each time. Purely a display of what already happened; no rule reads it.
 */
function chainCue(n, crew) {
  if (n < 3) return;
  const c = center($('ribbon')), at = { x: c.x, y: c.y - 26 };
  const tier = Math.min(n, 6);
  pop(null, T.chain(n), `kw chain chain-${tier}`, 0, at);
  SND.cue('stoke');
  if (reduced.matches) return;
  const hand = $('hand'), r = hand.getBoundingClientRect();
  const base = { x: r.left + r.width / 2, y: r.top + 6 };
  P.emit(base, crew, { mode: 'up', count: 4 + tier * 2, spread: Math.min(r.width * 0.45, 150), ms: 420 + tier * 30 });
  if (n >= 4) { ring(at, crew === 'tide' ? 'water' : 'brass', 480); P.emit(at, crew, { mode: 'out', count: 4 + tier, spread: 50 + tier * 6, ms: 380 }); }
  if (n >= 5) flare(crew === 'tide' ? 'tide' : 'kiln');
}
/** A keyword taking effect is named where it happens, so the rule is read off the board. */
function kwPop(id, key, at = null, delay = 0) { pop(id, T.kwPop[key], 'kw kw-' + key, delay, at); }
/** Guards step forward: shown when an attack is refused because of them, and when one takes a blow. */
function guardWall(ids) {
  const guards = ids.filter((id) => { const c = E.findChar(G.view, id); return c && c.kind === 'minion' && c.obj.guard; });
  if (!guards.length) return;
  const pts = guards.map(posOf);
  flash(guards, 'ward', 520);
  guards.forEach((id, i) => kwPop(id, 'guard', pts[i]));
  SND.cue('guard');
}
/** Surge: speed lines across the unit as it lands, so it reads as able to act at once. */
function surgeLines(pt) {
  if (!pt || reduced.matches) return;
  for (let i = 0; i < 4; i++) {
    const n = fxNode('streak', pt.x, pt.y + (i - 1.5) * 9, dur(300) + 60);
    n.animate([{ transform: 'translate(-150%,-50%) scaleX(.3)', opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: 'translate(60%,-50%) scaleX(1)', opacity: 0 }],
      { duration: dur(240), delay: dur(i * 28), easing: 'ease-out', fill: 'both' });
  }
}
/** A brief wash of crew light over the table for the big moments. Opacity only. */
function flare(crew) {
  if (reduced.matches) return;
  const f = $('flare');
  f.className = '';
  void f.offsetWidth;
  f.className = 'on ' + (crew === 'tide' ? 'tide' : crew === 'dark' ? 'dark' : 'kiln');
  f.style.animationDuration = dur(520) + 'ms';
}
/** My turn begins: each full crystal throws one mote upward, left to right, as the row refills. */
function manaSparks() {
  if (reduced.matches) return;
  const crew = myCrew();
  [...document.querySelectorAll('#mana .gem.full')].forEach((g, i) => after(() => { try { if (g.isConnected) P.emit(center(g), crew, { mode: 'up', count: 1, spread: 9, ms: 240, variant: 0 }); } catch { /* decoration only: a refused animation must not surface */ } }, dur(70 + i * 30)));
}
/**
 * A keeper at LOW_HP or less is in danger: render() keeps a slow red beat on the portrait, and the
 * blow that takes a keeper there is marked once with a cracked ring, embers and a label.
 */
const LOW_HP = 10;
const isLow = (q) => q.hero.hp > 0 && q.hero.hp <= LOW_HP;
function dangerCheck(snap) {
  if (!G.low) G.low = [false, false];
  for (const pl of [0, 1]) {
    const low = snap.phase !== 'over' && isLow(snap.players[pl]);
    if (low && !G.low[pl]) {
      const at = posOf('h' + pl), el = elFor('h' + pl);
      // the label rises from the portrait; near a screen edge it starts far enough in to stay whole
      if (at) pop(null, T.dangerPop, 'danger', 120, { x: Math.max(72, Math.min(innerWidth - 72, at.x)), y: Math.max(84, at.y) });
      if (at && el) { ring(at, 'dangerring', 620); P.emit(at, 'kiln', { mode: 'out', count: 10, spread: el.offsetWidth * 0.8, ms: 460 }); pulse(el, 'jolt', 520); }
    }
    G.low[pl] = low;
  }
}
/** Crystals that were just spent empty one by one, and the amount is named beside them. */
function spendMana(before, snap) {
  const p = snap.players[G.human], spent = before.mana + before.bonus - (p.mana + p.bonus);
  if (spent <= 0) return;
  const hit = [...document.querySelectorAll('#mana .gem:not(.bonus)')].slice(p.mana, before.mana);
  hit.forEach((g, i) => { g.style.animationDelay = dur(i * 35) + 'ms'; g.classList.add('drain'); });
  after(() => { for (const g of hit) { g.classList.remove('drain'); g.style.animationDelay = ''; } }, dur(420) + spent * 40);
  const box = $('mana').querySelector('.mana-num');
  if (box) pop(null, T.manaSpent(spent), 'manaspent', 0, center(box));
  SND.cue('spend');
}
/** The last beat of a duel: the word itself crosses the channel while the beacons change. */
function endCard(key) {
  const c = center($('ribbon'));
  const n = fxNode('endcard ' + key, c.x, c.y, Math.max(dur(1150), 300), `<b>${key === 'win' ? T.victory : key === 'lose' ? T.defeat : T.draw}</b>`);
  n.style.animationDuration = Math.max(dur(1150), 200) + 'ms';
}

async function animate(ev) {
  const me = G.human;
  const entry = logEvent(ev);
  switch (ev.t) {
    case 'turn':
      G.chain = 0;
      show(ev.snap);
      banner(ev.pl === me ? T.yourTurn : T.oppTurn, ev.pl === me);
      SND.cue(ev.pl === me ? 'myTurn' : 'oppTurn');
      if (ev.pl === me) { flash('mana-sweep', 'x', 400); manaSparks(); }
      await sleep(470);
      break;
    case 'draw':
      show(ev.snap);
      SND.cue('draw');
      if (ev.pl === me) {
        deckGlint($('my-deck'), KEEPERS[ev.snap.players[me].keeper].crew, false);
        flyDraw(ev.iid);
        // the card settles into the fan with a short glint of its own crew
        const iid = ev.iid;
        after(() => { const el = handEl(iid); if (el) { pulse(el, 'arrived', 420); const c = center(el); P.emit({ x: c.x, y: c.y - el.offsetHeight * 0.4 }, CARDS[ev.card].crew, { mode: 'up', count: 4, spread: el.offsetWidth * 0.4, ms: 320 }); } }, dur(290));
        await sleep(330);
      } else { deckGlint($('opp-deck'), KEEPERS[ev.snap.players[ev.pl].keeper].crew, true); flyBack(); await sleep(190); }
      break;
    case 'burn': show(ev.snap); toast(entry.text); await burnCard(ev); break;
    case 'fatigue': {
      // an empty deck answers the draw: a hollow knock from the deck to the keeper, named on the deck
      const chip = $(ev.pl === me ? 'my-deck' : 'opp-deck'), from = center(chip);
      pop(null, T.fatiguePop(ev.n), 'fatigue', 0, from);
      SND.cue('fatigue');
      // the empty deck shudders and coughs ash before the knock lands
      pulse(chip, 'hollow', 520);
      burst(from, 'ashf', 6, 30, 380);
      await boltFrom(from, ['h' + ev.pl], 'ash');
      show(ev.snap); popHits(ev.hits); flare('dark'); toast(entry.text); dangerCheck(ev.snap);
      { const at = posOf('h' + ev.pl); ring(at, 'ashring', 520); ashFall(at, 5 + Math.min(ev.n, 5) * 2, 64); }
      await sleep(650);
      break;
    }
    case 'play': {
      const def = CARDS[ev.card], mine = ev.pl === me;
      const purse = G.purse;
      let node = null;
      if (mine) { const from = handOrigin(ev.iid); if (from && !reduced.matches) node = flyer(def, from); SND.cue('paper'); }
      else node = await reveal(ev);
      G.drop = null;
      show(ev.snap);
      if (mine && purse) spendMana(purse, ev.snap);
      if (def.type === 'minion') {
        const tok = elFor(ev.iid);
        if (tok && node && !reduced.matches) {
          // spread 140 (in show), carry 240, compress into the token 120, then a brass or water ripple
          tok.style.animationDelay = dur(250) + 'ms';
          after(() => { tok.style.animationDelay = ''; }, dur(250) + 400);
          carry(node, tok);
          await sleep(300);
        } else { dismiss(node); await sleep(120); }
        const at = tok && center(tok);
        ring(at, def.crew === 'tide' ? 'water' : 'brass', 420);
        // dust, chips or spray thrown low to both sides as the base meets the table
        if (tok) P.emit({ x: at.x, y: at.y + tok.offsetHeight * 0.38 }, def.crew, { mode: 'skirt', count: 10, spread: tok.offsetWidth * 0.85, ms: 270 });
        SND.cue('land'); SND.cue(def.crew === 'tide' ? 'water' : 'brass');
        // keywords announce themselves as the unit lands
        if (def.kw.includes('surge')) { surgeLines(at); kwPop(ev.iid, 'surge', at); SND.cue('surge'); }
        else if (def.kw.includes('guard')) { flash(ev.iid, 'ward', 520); kwPop(ev.iid, 'guard', at); SND.cue('guard'); }
        else if (def.kw.includes('shell')) kwPop(ev.iid, 'shell', at);
        await sleep(170);
        if (def.arrival) { flash(ev.iid, 'calls', 460); kwPop(ev.iid, 'arrival', at); SND.cue('trigger'); await sleep(240); }
      } else if (mine && node) {
        // a spell rises to the channel and dissolves before its effect travels
        const c = center($('ribbon')), r = node.getBoundingClientRect();
        node.animate([{ translate: '0 0', scale: '1', opacity: 1 }, { translate: `${c.x - (r.left + r.width / 2)}px ${c.y - (r.top + r.height / 2) + 30}px`, scale: '1.25', opacity: 1, offset: 0.6 }, { translate: `${c.x - (r.left + r.width / 2)}px ${c.y - (r.top + r.height / 2)}px`, scale: '1.4', opacity: 0 }],
          { duration: dur(380), easing: 'ease-in-out', fill: 'forwards' });
        after(() => node.remove(), dur(380) + 40);
        await sleep(300);
      } else { dismiss(node); await sleep(120); }
      if (def.type === 'spell') spellSigil(def.crew, def.cost);
      if (def.type === 'spell' && def.cost >= 4) flare(def.crew === 'common' ? KEEPERS[ev.snap.players[ev.pl].keeper].crew : def.crew);
      // my first spell of the turn switches Slipstream on: a ribbon crosses each card in hand that uses it
      if (mine && def.type === 'spell' && ev.snap.phase === 'main' && ev.snap.players[me].spells === 1) {
        const ready = ev.snap.players[me].hand.filter((c) => CARDS[c.id].slipstream).map((c) => handEl(c.iid)).filter(Boolean);
        ready.forEach((el, i) => {
          const pt = center(el);
          ribbonPass(pt, el.offsetWidth * 1.9, 520);
          pulse(el, 'slip-wake', 700);
          if (!i) pop(null, T.kwPop.slipReady, 'kw kw-slipstream', 0, { x: pt.x, y: pt.y - el.offsetHeight * 0.55 });
        });
        if (ready.length) SND.cue('trigger');
      }
      if (mine && ev.snap.phase === 'main') { G.chain = (G.chain || 0) + 1; chainCue(G.chain, KEEPERS[ev.snap.players[me].keeper].crew); }
      break;
    }
    case 'power': {
      const purse = G.purse;
      show(ev.snap);
      if (ev.pl === me && purse) spendMana(purse, ev.snap);
      flash('pw' + ev.pl, 'cast', 500); SND.cue('tick');
      // the power draws its crew's motes in before it lets go
      { const pw = elFor('pw' + ev.pl); if (pw) { const at = center(pw), crew = KEEPERS[ev.snap.players[ev.pl].keeper].crew; P.emit(at, crew, { mode: 'in', count: 8, spread: pw.offsetWidth * 0.95, ms: 300 }); P.ripple(at, crew, { ms: 380 }); } }
      await sleep(120);
      break;
    }
    case 'attack': {
      show(ev.snap);
      lastAtk = { src: ev.src, target: ev.target };
      // a Vigil minion that attacks gives up its watch: the lantern goes out with a small puff
      { const a = E.findChar(ev.snap, ev.src), tok = elFor(ev.src); if (a && a.kind === 'minion' && CARDS[a.obj.id].vigil && tok) { const r = tok.getBoundingClientRect(); burst({ x: r.left + r.width / 2, y: r.top + 2 }, 'paper', 5, 20, 260); } }
      await lunge(ev.src, ev.target);
      // a Guard taking the blow for its side shows its plate at contact
      const c = E.findChar(ev.snap, ev.target);
      if (c && c.kind === 'minion' && c.obj.guard) { flash(ev.target, 'ward', 520); SND.cue('guard'); }
      break;
    }
    case 'damage': {
      const hits = ev.hits.filter(Boolean);
      // the projectile follows the card's crew; commons and powers follow the keeper who used them
      const crew = ev.card && CARDS[ev.card].crew !== 'common' ? CARDS[ev.card].crew : KEEPERS[ev.snap.players[ev.pl].keeper].crew;
      const cls = crew === 'tide' ? 'water' : 'coal';
      if (!ev.combat) {
        const ids = hits.map((x) => x.id);
        if (ids.filter((id) => id[0] !== 'h').length > 1) await sweepRows(ids, cls);
        else if (ev.src) await bolts(ev.src, ids, cls);
      }
      show(ev.snap);
      popHits(hits);
      impactFx(hits, ev, crew);
      // an attack leaves a blade stroke on each character it hurt, in the colour of the one who struck
      if (ev.combat) for (const x of hits) {
        if (x.shell || !x.n) continue;
        const el = elFor(x.id), by = lastAtk && elFor(x.id === lastAtk.target ? lastAtk.src : lastAtk.target);
        slashMark(posOf(x.id), el ? Math.min(el.offsetWidth, 110) : 60, x.n >= 4, by && by.classList.contains('token') ? crewOfEl(by) : crew);
      }
      dangerCheck(ev.snap);
      if (hits.some((x) => x.n >= 4 && x.id[0] === 'h') && !reduced.matches) { flare(cls === 'water' ? 'tide' : 'kiln'); const b = $('battle'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); after(() => b.classList.remove('shake'), 400); }
      await sleep(ev.combat ? 340 : 400);
      break;
    }
    case 'heal':
      if (ev.n && ev.src && ev.src !== ev.id) await bolts(ev.src, [ev.id], 'mend');
      show(ev.snap);
      if (ev.n) { const at = posOf(ev.id); pop(ev.id, '+' + ev.n, 'heal'); flash(ev.id, 'mend'); burst(at, 'drop', 6, 34, 420); ring(at, 'mendring', 460); plusRise(at, 2 + Math.min(ev.n, 4), ev.id[0] === 'h' ? 40 : 28); P.emit(at, 'tide', { mode: 'in', count: 4 + Math.min(ev.n, 4), spread: 54, ms: 380, variant: 0 }); SND.cue('heal'); }
      await sleep(380);
      break;
    case 'armor': show(ev.snap); pop(ev.id, `+${ev.n} armor`, 'armor'); ring(posOf(ev.id), 'steel', 380); P.emit(posOf(ev.id), 'common', { mode: 'in', count: 5 + Math.min(ev.n, 5), spread: 60, ms: 360 }); SND.cue('armor'); await sleep(380); break;
    case 'summon':
      show(ev.snap);
      ev.ids.forEach((id, i) => {
        const el = elFor(id);
        if (!el) return;
        el.style.animationDelay = dur(i * 70) + 'ms';
        const c = center(el);
        after(() => P.emit({ x: c.x, y: c.y + el.offsetHeight * 0.38 }, crewOfEl(el), { mode: 'skirt', count: 4, spread: el.offsetWidth * 0.6, ms: 220 }), dur(i * 70 + 120));
      });
      if (ev.ids.length) SND.cue('land');
      await sleep(260 + ev.ids.length * 40);
      break;
    case 'buff':
      show(ev.snap);
      // a lasting buff settles in gold; one that ends with the turn flares like a stoked coal and says so
      ev.ids.map(posOf).forEach((pt, i) => pop(ev.ids[i], ev.temp ? T.tempPop(ev.atk) : `+${ev.atk}${ev.hp ? '/+' + ev.hp : ''}`, ev.temp ? 'buff temp' : 'buff', i * 70, pt));
      flash(ev.ids, ev.temp ? 'stoke' : 'mend');
      buffWave(ev.ids, ev.temp ? 'ember' : 'gold', ev.temp ? 'kiln' : KEEPERS[ev.snap.players[ev.pl].keeper].crew);
      SND.cue(ev.temp ? 'stoke' : 'buff');
      await sleep(360);
      break;
    case 'grant': show(ev.snap); ev.ids.forEach((id) => { pop(id, ev.kw.map((k) => T.kwPop[k]).join(' + '), 'buff'); ring(posOf(id), 'water', 420); P.emit(posOf(id), 'tide', { mode: 'in', count: ev.ids.length > 2 ? 4 : 6, spread: 44, ms: 340 }); }); flash(ev.ids, 'ward', 520); SND.cue('water'); await sleep(360); break;
    case 'mana': show(ev.snap); flash('mana-sweep', 'x', 400); SND.cue('mana'); await sleep(240); break;
    case 'deaths': {
      // desaturate and split into paper sparks over 260, then close the gap over 150 (in show)
      const dead = ev.ids.map((id) => { const el = elFor(id); return el && { el, pt: center(el) }; });
      const sparks = Math.max(4, Math.min(9, Math.floor(36 / ev.ids.length)));
      ev.ids.forEach((id, i) => {
        if (!dead[i]) return;
        const { el, pt } = dead[i];
        el.classList.add('dying');
        burst(pt, 'paper', sparks, 46, 280);
        deathFx(el, pt, CARDS[ev.cards[i]], ev.ids.length);
        if (CARDS[ev.cards[i]].lastLight) {
          // the origin of a Last Light stays visible until its cue fires
          const m = h('i', 'll-mark crew-' + CARDS[ev.cards[i]].crew);
          m.style.left = pt.x + 'px'; m.style.top = pt.y + 'px';
          marks.set(id, { el: m, x: pt.x, y: pt.y });
        }
      });
      SND.cue('death');
      await sleep(270);
      show(ev.snap);
      for (const m of marks.values()) if (!m.el.isConnected) $('fx').append(m.el);
      // the first loss of my own turn switches Salvage on: the cards in hand that use it say so
      const own = ev.pls.filter((pl) => pl === me).length;
      if (own && ev.snap.active === me && ev.snap.phase === 'main' && ev.snap.players[me].fallen === own) {
        const ready = ev.snap.players[me].hand.filter((c) => CARDS[c.id].salvage).map((c) => handEl(c.iid)).filter(Boolean);
        ready.forEach((el, i) => {
          const pt = center(el);
          P.emit(pt, crewOfEl(el), { mode: 'in', count: 7, spread: 46, ms: 340 });
          pulse(el, 'salv-wake', 700);
          if (!i) pop(null, T.kwPop.salvageReady, 'kw kw-salvage', 0, { x: pt.x, y: pt.y - el.offsetHeight * 0.55 });
        });
        if (ready.length) SND.cue('trigger');
      }
      await sleep(160);
      break;
    }
    case 'salvage': {
      // fragments gather on the card that earned its bonus; the summon, buff or draw follows as its own event
      show(ev.snap);
      const def = CARDS[ev.card];
      const crew = def.crew === 'common' ? 'common' : def.crew;
      const at = (ev.minion && posOf(ev.src)) || center($('ribbon'));
      P.emit(at, crew, { mode: 'in', count: 12, spread: 78, ms: 380 });
      P.ripple(at, crew, { ms: 420 });
      if (ev.minion) flash(ev.src, 'calls', 460);
      kwPop(null, 'salvage', at);
      if (!ev.minion || reduced.matches) toast(entry.text);
      SND.cue('trigger');
      await sleep(360);
      break;
    }
    case 'slipstream': {
      // a ribbon of light runs through the card that earned its bonus; the Shell, damage or buff follows as its own event
      show(ev.snap);
      const at = (ev.minion && posOf(ev.src)) || center($('ribbon'));
      const tok = ev.minion && elFor(ev.src);
      ribbonPass(at, (tok ? tok.offsetWidth : 70) * 2.3, 460);
      P.emit(at, CARDS[ev.card].crew, { mode: 'cone', angle: -0.2, arc: 0.5, count: 7, spread: 70, ms: 300, variant: 2 });
      if (ev.minion) flash(ev.src, 'calls', 460);
      kwPop(null, 'slipstream', at);
      if (!ev.minion || reduced.matches) toast(entry.text);
      SND.cue('trigger');
      await sleep(320);
      break;
    }
    case 'resound': {
      // the minion that heard the spell rings: sound arcs open from it; the damage, buff or Wickling follows as its own event
      show(ev.snap);
      const at = posOf(ev.src), tok = elFor(ev.src);
      echoArcs(at, (tok ? tok.offsetWidth : 60) * 1.9, 480);
      if (at) P.emit(at, CARDS[ev.card].crew, { mode: 'out', count: 6, spread: 46, ms: 300 });
      if (tok) pulse(tok, 'ringing', 520);
      kwPop(null, 'resound', at);
      if (reduced.matches) toast(entry.text);
      SND.cue('trigger');
      await sleep(300);
      break;
    }
    case 'grit': {
      // the minion that took the blow and stayed up: it braces, a spark-star is struck off it; what it pays follows as its own event
      show(ev.snap);
      const at = posOf(ev.src), tok = elFor(ev.src), w = tok ? tok.offsetWidth : 60;
      gritStar(at, w * 1.7, 440);
      if (at) { P.emit(at, 'kiln', { mode: 'out', count: 7, spread: w * 0.8, ms: 300, variant: 2 }); P.emit({ x: at.x, y: at.y - w * 0.3 }, CARDS[ev.card].crew, { mode: 'up', count: 4, spread: w * 0.5, ms: 360 }); }
      if (tok) pulse(tok, 'bracing', 520);
      kwPop(null, 'grit', at);
      if (reduced.matches) toast(entry.text);
      SND.cue('trigger');
      await sleep(320);
      break;
    }
    case 'sortie': {
      // the attacker that came back: pennant chevrons fly out along the line of its attack; what it pays follows as its own event
      show(ev.snap);
      const at = posOf(ev.src), tok = elFor(ev.src), w = tok ? tok.offsetWidth : 60, to = posOf(ev.target);
      const ang = at && to ? Math.atan2(to.y - at.y, to.x - at.x) : (ev.pl === me ? -Math.PI / 2 : Math.PI / 2);
      sortieFx(at, ang, w);
      if (at) P.emit(at, CARDS[ev.card].crew, { mode: 'cone', angle: ang, arc: 0.9, count: 7, spread: w * 1.1, ms: 320, variant: 2 });
      if (tok) pulse(tok, 'sallying', 520);
      kwPop(null, 'sortie', at);
      if (reduced.matches) toast(entry.text);
      SND.cue('trigger');
      await sleep(320);
      break;
    }
    case 'vigil': {
      // the watcher that did not attack: its lantern swells and a beam rises; the armor, card or attack follows as its own event
      show(ev.snap);
      const at = posOf(ev.src), tok = elFor(ev.src);
      lampGlow(at, (tok ? tok.offsetWidth : 60) * 1.5, 540);
      if (at) P.emit({ x: at.x, y: at.y + (tok ? tok.offsetHeight * 0.25 : 0) }, CARDS[ev.card].crew, { mode: 'up', count: 7, spread: (tok ? tok.offsetWidth : 60) * 0.55, ms: 420 });
      if (tok) pulse(tok, 'watching', 560);
      kwPop(null, 'vigil', at);
      if (reduced.matches) toast(entry.text);
      SND.cue('trigger');
      await sleep(340);
      break;
    }
    case 'flotilla': {
      // three pennants run up over the card that earned its bonus; the draw, damage or Shells follow as their own event
      show(ev.snap);
      const at = (ev.minion && posOf(ev.src)) || center($('ribbon'));
      const tok = ev.minion && elFor(ev.src);
      const crew = CARDS[ev.card].crew;
      pennants(at, (tok ? tok.offsetWidth : 70) * 1.7, 520);
      // the rest of the row answers: a small lift of sparks from every other minion on that side
      if (!reduced.matches) for (const m of ev.snap.players[ev.pl].board) if (m.iid !== ev.src) { const p2 = posOf(m.iid); if (p2) P.emit(p2, crew, { mode: 'up', count: 3, spread: 22, ms: 320 }); }
      if (ev.minion) flash(ev.src, 'calls', 460);
      kwPop(null, 'flotilla', at);
      if (!ev.minion || reduced.matches) toast(entry.text);
      SND.cue('trigger');
      await sleep(340);
      break;
    }
    case 'trigger': {
      const m = marks.get(ev.src);
      if (m) {
        m.el.classList.add('fire'); kwPop(null, 'lastLight', { x: m.x, y: m.y }); SND.cue('trigger'); after(() => { m.el.remove(); }, dur(700));
        // the light that stayed behind opens: rays turn once, a ring widens and the crew's particles scatter
        if (!reduced.matches) {
          const at = { x: m.x, y: m.y }, crew = CARDS[ev.card].crew;
          const rays = fxNode('ll-rays crew-' + crew, at.x, at.y, dur(620) + 60);
          rays.style.animationDuration = dur(620) + 'ms';
          ring(at, crew === 'tide' ? 'water' : 'brass', 460);
          P.emit(at, crew, { mode: 'out', count: 10, spread: 58, ms: 420 });
        }
      }
      await sleep(m ? 320 : 140);
      break;
    }
    case 'over': {
      show(ev.snap);
      // the losing beacon goes dark and the winning one flares; 650 before the result sheet
      const lost = ev.winner === 'draw' ? [0, 1] : [1 - ev.winner];
      for (const pl of [0, 1]) { const el = elFor('h' + pl); if (el) el.classList.add(lost.includes(pl) ? 'dark' : 'lit'); }
      SND.cue(ev.winner === 'draw' ? 'drawn' : ev.winner === me ? 'win' : 'lose');
      if (ev.winner !== 'draw') ring(posOf('h' + ev.winner), 'beacon', 650);
      for (const pl of lost) burst(posOf('h' + pl), 'paper', 14, 80, 520);
      // the decisive blow: three widening rings from the fallen beacon and the winner's colours raining outward
      if (ev.winner !== 'draw' && !reduced.matches) {
        const fallen = posOf('h' + (1 - ev.winner)), wc = KEEPERS[ev.snap.players[ev.winner].keeper].crew;
        [0, 150, 300].forEach((d, i) => after(() => { ring(fallen, i === 1 ? 'beacon' : wc === 'tide' ? 'water' : 'brass', 520 + i * 90); P.emit(fallen, wc, { mode: 'out', count: 10, spread: 70 + i * 34, ms: 460 + i * 60 }); }, dur(d)));
        const b = $('battle'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); after(() => b.classList.remove('shake'), 400);
      }
      endCard(ev.winner === 'draw' ? 'draw' : ev.winner === me ? 'win' : 'lose');
      flare(ev.winner === me ? KEEPERS[ev.snap.players[me].keeper].crew : 'dark');
      await sleep(1150);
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
      </button>${sceneryHtml(k.crew)}`;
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

/** Write markup only when it changed, so idle renders do not rebuild subtrees. */
function setHtml(el, html) { if (el._html !== html) { el._html = html; el.innerHTML = html; } }
function setStatus(kind, text, tip = '', label = T.tip) {
  const s = $('status');
  if (s.dataset.kind === kind && s.dataset.text === text + tip) return;
  s.dataset.kind = kind; s.dataset.text = text + tip;
  const ico = { your: '◆', think: '…', resolve: '⟳', target: '◎', intent: '⚔', over: '■' }[kind] || '';
  s.classList.toggle('has-tip', !!tip);
  s.innerHTML = `<i aria-hidden="true">${ico}</i> ${text}${tip ? `<span class="coach"><b>${label}</b> ${tip}</span>` : ''}`;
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
  battle.classList.toggle('casting', !!sel && sel.mode === 'cast');
  battle.classList.toggle('my-turn', myTurn);
  battle.classList.toggle('dragging', !!drag);
  battle.classList.toggle('drop-ok', !!drag && drag.mode !== 'aim' && !!drag.over);

  // opponent strip
  setHtml($('opp-backs'), '<i></i>'.repeat(Math.min(o.hand.length, 6)));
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
    el.classList.toggle('low', v.phase !== 'over' && isLow(q));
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
  const blow = blowOf(sel, v);
  // a Sortie minion being aimed: the enemy minions whose blow back it would survive are tagged
  const sallier = (() => { if (!sel || sel.mode !== 'target' || sel.kind !== 'attack') return null; const c = E.findChar(v, sel.source); return c && c.kind === 'minion' && CARDS[c.obj.id].sortie ? c.obj : null; })();
  for (const pl of [0, 1]) {
    const mine = pl === me;
    sync($('row-' + (mine ? 0 : 1)), v.players[pl].board, (m) => m.iid, (m) => {
      const def = CARDS[m.id];
      const el = h('button', `token crew-${def.crew}`, `<span class="t-frame"><span class="t-art">${cardArt(def)}</span><span class="t-shell"></span></span><span class="t-guard">${ICON.guard}</span><span class="t-zz">z<sup>z</sup></span><span class="t-atk"></span><span class="t-hp"></span>`);
      el.type = 'button';
      el.dataset.id = m.iid;
      // a Resound minion wears two small sound arcs for as long as it is in play
      if (def.resound) { el.classList.add('resound'); el.append(h('span', 't-res', '<i></i>')); }
      // a Vigil minion carries a small lantern: lit while it has not attacked on its owner's turn, dark once it has
      if (def.vigil) { el.classList.add('vigil'); el.append(h('span', 't-vig', '<i></i>')); }
      // a Grit minion wears three scratch marks: it pays each time it is hurt and lives
      if (def.grit) { el.classList.add('grit'); el.append(h('span', 't-grit', '<i></i>')); }
      // a Sortie minion flies a small blue pennant: it pays each time it attacks and comes back
      if (def.sortie) { el.classList.add('sortie'); el.append(h('span', 't-sortie', '<i></i>')); }
      return el;
    }, (el, m) => {
      const def = CARDS[m.id], atk = E.atkOf(m);
      const ready = mine && canAct && E.attackInfo(v, m.iid).ok;
      const a = el.querySelector('.t-atk'), hp = el.querySelector('.t-hp');
      a.textContent = atk; hp.textContent = Math.max(0, m.hp);
      a.className = 't-atk' + (atk > def.atk ? ' up' : '');
      hp.className = 't-hp' + (m.hp < m.maxHp ? ' hurt' : m.maxHp > def.hp ? ' up' : '');
      const c = el.classList;
      c.toggle('guard', m.guard); c.toggle('shell', m.shell); c.toggle('stoked', m.temp > 0);
      c.toggle('ready', ready);
      if (def.vigil) { const turn = v.phase === 'main' && v.active === pl; c.toggle('vig-on', turn && !m.attacked); c.toggle('vig-off', turn && m.attacked); }
      c.toggle('sleep', mine && myTurn && !ready && (m.sleeping || m.attacked));
      c.toggle('legal', !!targets && targets.includes(m.iid));
      // a blow this enemy Grit minion would survive pays its owner: say so before the choice, not after
      c.toggle('grit-warn', !mine && !!def.grit && blow > 0 && !!targets && targets.includes(m.iid) && !m.shell && blow < m.hp);
      c.toggle('sortie-ok', !mine && !!sallier && !!targets && targets.includes(m.iid) && (sallier.shell || atk < sallier.hp));
      c.toggle('sortie-armed', !!sallier && sallier.iid === m.iid);
      c.toggle('dim', !!targets && !targets.includes(m.iid) && !(sel.source === m.iid));
      c.toggle('source', !!sel && sel.source === m.iid);
      if (!targets || !targets.includes(m.iid)) c.remove('aimed');
      el.setAttribute('aria-label', `${mine ? 'Your' : 'Enemy'} ${def.name}, ${atk} attack${m.temp > 0 ? ` (${m.temp} of it this turn only)` : ''}, ${m.hp} health${m.guard ? ', Guard' : ''}${m.shell ? ', Shell' : ''}${def.resound ? ', Resound' : ''}${def.grit ? ', Grit' : ''}${def.sortie ? ', Sortie' : ''}${def.vigil ? (v.phase === 'main' && v.active === pl ? (m.attacked ? ', Vigil dark' : ', Vigil lit') : ', Vigil') : ''}${ready ? ', ready to attack' : ''}${targets && targets.includes(m.iid) ? ', legal target' : ''}`);
    });
  }

  // ghost slot: where a dragged or half-played minion will land
  placeGhost(drag && drag.mode === 'place' && drag.over ? drag.slot
    : sel && sel.mode === 'target' && sel.kind === 'play' && sel.slot !== undefined ? sel.slot : null);

  // hand
  const hand = $('hand');
  const hearers = v.phase === 'main' && v.active === me ? E.resounders(v, me).length : 0;
  hand.style.setProperty('--n', Math.max(p.hand.length, 1));
  sync(hand, p.hand, (c) => c.iid, (c) => {
    const def = CARDS[c.id], el = makeCard(def, 'button');
    el.classList.add('in-hand');
    el.dataset.iid = c.iid;
    el.setAttribute('aria-label', cardLabel(def));
    // Salvage cards carry a marker that is hollow until one of your minions has died this turn
    const cond = condOf(def);
    if (cond) el.append(h('span', 'c-' + cond.cls, '<i></i>'));
    // a spell carries a mark that shows only while one of my Resound minions is in play to answer it
    if (def.type === 'spell') el.append(h('span', 'c-res', '<i></i>'));
    return el;
  }, (el, c) => {
    const ok = canAct && E.playInfo(v, me, c.iid).ok;
    const def = CARDS[c.id];
    const cond = condOf(def);
    if (cond) {
      const on = cond.ready(v, me);
      if (el.classList.contains(cond.cls + '-on') !== on || !el.dataset[cond.cls]) {
        const was = el.dataset[cond.cls];
        el.classList.toggle(cond.cls + '-on', on);
        el.dataset[cond.cls] = on ? 'on' : 'off';
        if (cond.key === 'flotilla' && on && was === 'off') flotWake(el);
        el.setAttribute('aria-label', `${cardLabel(def)} ${on ? cond.label.on : cond.label.off}`);
      }
    }
    if (def.type === 'spell') {
      const live = hearers > 0;
      if (el.classList.contains('res-live') !== live) {
        el.classList.toggle('res-live', live);
        if (!cond) el.setAttribute('aria-label', `${cardLabel(def)}${live ? ' ' + T.resLabel(hearers) : ''}`);
      }
    }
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
  setHtml($('rail-counts'), `<div><dt>${T.opp}</dt><dd>${T.deck} <b>${fat(o)}</b></dd><dd>${T.hand} <b>${o.hand.length}</b></dd></div>`
    + `<div><dt>${T.you}</dt><dd>${T.deck} <b>${fat(p)}</b></dd><dd>${T.hand} <b>${p.hand.length}</b></dd></div>`);

  // mana (the amount last shown is kept so spending can be animated from it)
  G.purse = { mana: p.mana, bonus: p.bonus, maxMana: p.maxMana };
  let html = '';
  for (let i = 0; i < p.maxMana; i++) html += `<i class="gem ${i < p.mana ? 'full' : ''}"></i>`;
  for (let i = 0; i < p.bonus; i++) html += '<i class="gem bonus full"></i>';
  setHtml($('mana'), `<span class="gems" data-id="mana-sweep">${html}</span><span class="mana-num"><b>${p.mana}</b>/${p.maxMana}${p.bonus ? ` <em>+${p.bonus}</em>` : ''}</span>`);
  $('mana').setAttribute('aria-label', `Mana ${p.mana} of ${p.maxMana}${p.bonus ? `, plus ${p.bonus} bonus` : ''}`);

  // controls and status
  const end = $('btn-end');
  end.disabled = !canAct;
  const endText = v.phase === 'main' && !myTurn ? T.enemyTurn : T.endTurn;
  if (end.textContent !== endText) end.textContent = endText;
  end.classList.toggle('nudge', canAct && E.legalActions(v).length <= 1);
  // a lantern on End Turn while one of my Vigil minions is still due to pay
  const watchers = canAct ? E.vigilants(v, me).length : 0;
  end.classList.toggle('vig', watchers > 0);
  if (watchers) { end.title = T.vigEnd(watchers); end.setAttribute('aria-label', `${endText}. ${T.vigEnd(watchers)}`); } else { end.removeAttribute('title'); end.removeAttribute('aria-label'); }
  // the tip in force is kept while a card or attacker is selected, so acting on it can retire it
  if (!canAct) G.tip = null; else if (!sel && !drag) G.tip = coachTip(v);
  $('btn-cancel').hidden = !sel;
  const pz = G.puzzle;
  if (pz && G.pzVerdict) setStatus('over', G.pzVerdict === 'solved' ? T.solved : T.notSolved);
  else if (v.phase === 'over') setStatus('over', v.winner === 'draw' ? T.draw : v.winner === me ? T.victory : T.defeat);
  else if (v.phase === 'mulligan') setStatus('resolve', T.mulliganTitle);
  else if (drag && drag.mode !== 'aim') setStatus('target', drag.over ? (drag.mode === 'place' ? T.dropSlot : T.dropPlay) : T.dropCancel);
  else if (sel) setStatus('target', sel.mode === 'place' ? T.chooseSlot : (sel.hint || T.chooseTarget) + ($('row-1').querySelector('.token.grit-warn') ? ' · ' + T.gritWarn : sallier ? ' · ' + ($('row-1').querySelector('.token.sortie-ok') ? T.sortWarn : T.sortFree) : ''));
  else if (!myTurn) { if ($('status').dataset.kind !== 'intent' || !G.busy) setStatus('think', pz ? T.enemyReplies : T.thinking); }
  else if (G.busy) setStatus('resolve', T.resolving);
  else if (pz) setStatus('your', pz.title, pz.brief, T.goal);
  else setStatus('your', `${T.yourTurn} · ${T.turnN(v.turn)}`, G.tip ? T.tips[G.tip] : '');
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
  if (!info.ok) { deny(info.reason, handEl(iid)); return; }
  const def = info.def;
  if (def.type === 'minion' && s.players[G.human].board.length > 0) {
    G.sel = { mode: 'place', card: iid };
    SND.cue('lift');
    render();
    selFocus();
    return;
  }
  afterSlot(iid, def.type === 'minion' ? 0 : undefined);
}
/**
 * Wide layout with a mouse: the rail already shows the full card on hover, so a click picks the
 * card up instead of opening a sheet. The next click on the board, a gap or a target plays it;
 * a click anywhere else, Cancel or Escape puts it back.
 */
function pickUp(iid) {
  if (G.busy) { deny('notYourTurn', handEl(iid)); return; }
  const s = G.state, info = E.playInfo(s, G.human, iid);
  if (!info.ok) { deny(info.reason, handEl(iid)); return; }
  const def = info.def, minion = def.type === 'minion';
  if (minion && s.players[G.human].board.length > 0) { beginPlay(iid); return; }
  if (info.needsTarget) { SND.cue('lift'); afterSlot(iid, minion ? 0 : undefined); return; }
  SND.cue('lift');
  G.sel = { mode: 'cast', card: iid, hint: (minion ? T.deployHint : T.castHint)(def.name) };
  render();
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
      deny(info.guarded ? 'guard' : info.surgeOnly ? 'surgeHero' : 'badTarget', elFor(id));
      if (info.guarded) guardWall(info.targets);
    } else deny('badTarget', elFor(id));
    return;
  }
  // the choice is confirmed: a short convergence on the target while the rules resolve
  const tEl = elFor(id);
  if (tEl) P.emit(center(tEl), myCrew(), { mode: 'in', count: 6, spread: 36, ms: 190 });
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
      SND.cue('lift');
      G.sel = { mode: 'target', kind: 'attack', source: id, targets: info.targets, hint: attackHint(info) };
      render();
      chargeFx(elFor(id), crewOfEl(elFor(id)), 'in');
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
  if (!info.ok) { deny(info.reason, elFor('pw' + pl)); return; }
  SND.cue('lift');
  G.sel = { mode: 'target', kind: 'power', source: 'pw' + pl, targets: info.targets, hint: powerHint() };
  render();
  chargeFx(elFor('pw' + pl), myCrew(), 'up');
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
  // a dragged card leaves a sparse trail: one particle per stretch of real movement, never per event
  if (kind === 'card') Object.assign(drag, { crew: info.def.crew, tx: e.clientX, ty: e.clientY, tt: performance.now() });
  SND.cue('lift');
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
  if (kind === 'attack') chargeFx(el, crewOfEl(el), 'in');
  else if (kind === 'power') chargeFx(el, myCrew(), 'up');
}
function moveDrag(e) {
  const d = drag;
  aim.x = e.clientX; aim.y = e.clientY;
  if (d.crew) {
    const now = performance.now();
    if (now - d.tt >= 45 && Math.hypot(e.clientX - d.tx, e.clientY - d.ty) >= 28) {
      d.tx = e.clientX; d.ty = e.clientY; d.tt = now;
      P.emit({ x: e.clientX, y: e.clientY }, d.crew, { mode: 'trail', count: 1, ms: 320 });
    }
  }
  if (d.mode === 'aim') { updateTether(); return; }
  const tilt = Math.max(-8, Math.min(8, (e.clientX - press.x0) * 0.03));
  d.card.style.transform = `translate(${e.clientX}px,${e.clientY}px) translate(-50%,-70%) rotate(${tilt.toFixed(1)}deg)`;
  const over = e.clientY < d.bottom;
  const slot = over && d.mode === 'place' ? d.centers.filter((x) => x < e.clientX).length : null;
  if (over !== d.over || slot !== d.slot) { d.over = over; d.slot = slot; render(); }
}
function endDragVisuals(d) {
  P.clear('.trail');
  if (d.card) d.card.remove();
  try { d.el.releasePointerCapture(d.pid); } catch { /* already released */ }
  if (d.touch) aim.x = aim.y = null;
}
function dropDrag(e) {
  const d = drag;
  drag = null; press = null;
  swallow = performance.now() + 350;
  if (d.card && d.over) { const r = d.card.getBoundingClientRect(); G.drop = { id: d.id, x: r.left + r.width / 2, y: r.top + r.height / 2, font: getComputedStyle(d.card).fontSize, t: performance.now() }; }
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
  cancelAfter(pressTimer);
  if (!drag) return;
  const d = drag;
  drag = null;
  swallow = performance.now() + 350;
  endDragVisuals(d);
  G.sel = null;
  if (G.state) render();
}
// Any button outside the table answers a press with a few ivory flecks, so menus and the deck editor feel as alive as the table.
document.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button > 0 || !(e.target instanceof Element) || e.target.closest('#battle')) return;
  const b = e.target.closest('button, [role="button"], summary');
  if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
  const pt = { x: e.clientX, y: e.clientY };
  P.ripple(pt, 'common', { top: true, ms: 260 });
  P.emit(pt, 'common', { count: 4, spread: 28, ms: 240, top: true });
}, { passive: true });
battleEl.addEventListener('pointerdown', (e) => {
  lastInput = 'pointer';
  lastPointer = e.pointerType || 'mouse';
  cancelAfter(pressTimer);
  longFired = false;
  if (!e.isPrimary || e.button > 0 || drag) return;
  const tok = e.target.closest('.token');
  if (tok) pressTimer = after(() => { longFired = true; press = null; inspectMinion(tok.dataset.id); }, 480);
  const src = dragSource(e);
  press = src ? { ...src, x0: e.clientX, y0: e.clientY, pid: e.pointerId } : null;
  if (src && src.kind === 'card') pressFx(src.el, { x: e.clientX, y: e.clientY });
});
battleEl.addEventListener('pointermove', (e) => {
  if (press && e.pointerId === press.pid) {
    if (!drag) {
      if (Math.hypot(e.clientX - press.x0, e.clientY - press.y0) < 9) return;
      cancelAfter(pressTimer);
      startDrag(e);
    }
    moveDrag(e);
    return;
  }
  if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) cancelAfter(pressTimer);
  if (e.pointerType === 'mouse' && G.sel && G.sel.mode === 'target') { aim.x = e.clientX; aim.y = e.clientY; aim.focusEl = null; updateTether(); }
});
battleEl.addEventListener('pointerup', (e) => {
  cancelAfter(pressTimer);
  if (longFired) { longFired = false; swallow = performance.now() + 350; }
  if (drag && e.pointerId === drag.pid) dropDrag(e);
  else if (press && e.pointerId === press.pid) press = null;
});
battleEl.addEventListener('pointercancel', () => cancelDrag());
// Touch pointers start captured by the pressed child; moving capture to the source fires this for the child, which is not a cancel.
battleEl.addEventListener('lostpointercapture', (e) => { if (drag && e.target === drag.el && e.pointerId === drag.pid) cancelDrag(); });
battleEl.addEventListener('pointerleave', () => cancelAfter(pressTimer));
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
  if (sel && sel.mode === 'cast' && !e.target.closest('.card.in-hand')) {
    if (e.target.closest('.row, .ribbon, .hero-zone') && !e.target.closest('#btn-cancel')) {
      const a = { type: 'play', card: sel.card };
      const c = G.state.players[G.human].hand.find((x) => x.iid === sel.card);
      if (c && CARDS[c.id].type === 'minion') a.slot = 0;
      run(a);
    } else if (!e.target.closest('#btn-cancel')) clearSel();
    return;
  }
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
    const again = sel && sel.card === card.dataset.iid;
    if (sel) G.sel = null;
    // the keyboard gets the same answer as a press, from the middle of the card
    if (e.detail === 0 && card.classList.contains('playable')) pressFx(card, center(card));
    // wide layout with a mouse: pick the card up; a second click on it puts it back
    if (desktop.matches && lastPointer === 'mouse' && e.detail > 0) { if (again) render(); else pickUp(card.dataset.iid); return; }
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
  if (G.sel && G.sel.mode === 'cast') return [q('#btn-cancel')];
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
  if (k === 'm') { toggleSound(); return; }
  if (k === 'i' && a && a.closest('#battle')) {
    if (a.classList.contains('token')) inspectMinion(a.dataset.id);
    else if (a.classList.contains('hero')) inspectKeeper(+a.dataset.id[1]);
    else if (a.classList.contains('in-hand')) inspectCard(a.dataset.iid);
  }
});
let resizeTimer = 0;
addEventListener('resize', () => {
  cancelDrag();
  cancelAfter(resizeTimer);
  resizeTimer = after(() => { if (G.state && document.body.dataset.screen === 'battle') render(); }, 80);
});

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
/** For a Vigil minion in play: one line saying whether its lantern is lit this turn. */
function vigilNote(c) {
  const m = c.obj, def = CARDS[m.id], v = G.view;
  if (def.grit) return `<p class="grit-note">${T.gritNote(m.hp)}</p>`;
  if (def.sortie) return `<p class="sortie-note">${T.sortNote}</p>`;
  if (!def.vigil || !v) return '';
  if (!(v.phase === 'main' && v.active === c.pl)) return c.pl === G.human ? '' : `<p class="vig-note">${T.vigFoe}</p>`;
  if (c.pl !== G.human) return `<p class="vig-note">${T.vigFoe}</p>`;
  return `<p class="vig-note ${m.attacked ? 'off' : 'on'}">${m.attacked ? T.vigOff : T.vigOn}</p>`;
}
const tagsHtml = (tags) => (tags.length ? `<p class="tags">${tags.map((t) => `<span>${t}</span>`).join('')}</p>` : '');
function railIdle() {
  const box = $('rail-inspect');
  box.dataset.key = '';
  box.innerHTML = `<p class="rail-hint">${T.railHintDirect}</p><p class="rail-hint">${T.keysHint}</p>`;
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
    sig = `${m.iid}:${stats.atk}:${m.hp}:${m.maxHp}:${m.guard}:${m.shell}:${m.sleeping}:${m.attacked}:${v.active}`;
    card = makeCard(def, 'div', stats);
    html = `<p class="i-type">${c.pl === G.human ? 'Your' : 'Enemy'} ${T.minion.toLowerCase()}</p>${tagsHtml(minionTags(m, def))}<ul class="gloss">${glossary(def, m)}</ul>${vigilNote(c)}`;
  } else {
    const c = v.players[G.human].hand.find((x) => x.iid === el.dataset.iid);
    if (!c) return;
    const def = CARDS[c.id], info = G.busy ? { ok: false, reason: 'notYourTurn' } : E.playInfo(G.state, G.human, c.iid);
    sig = `${c.iid}:${info.ok}:${info.reason}:${condOf(def) ? condOf(def).ready(v, G.human) : ''}`;
    card = makeCard(def);
    html = `<p class="i-type">${def.type === 'minion' ? T.minion : T.spell} · in hand</p><ul class="gloss">${glossary(def)}</ul>${salvageNote(def)}${info.ok ? '' : `<p class="why">${reasonText(info.reason)}</p>`}`;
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
    const cond = condOf(def);
    if (cond) {
      const on = cond.ready(G.view, G.human);
      b.classList.toggle(cond.cls + '-on', on);
      b.append(h('span', 'c-' + cond.cls, '<i></i>'));
      b.setAttribute('aria-label', `${cardLabel(def)} ${on ? cond.label.on : cond.label.off} Details.`);
    }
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
  const side = h('div', 'i-side', `<p class="i-type">${def.type === 'minion' ? T.minion : T.spell}${def.generated ? ' · ' + T.generated : ''}</p><ul class="gloss">${glossary(def)}</ul>${salvageNote(def)}`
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
    + `<ul class="gloss">${glossary(def, m)}</ul>${vigilNote(c)}${why ? `<p class="why">${why}</p>` : ''}<div class="btn-row"><button class="btn" data-close data-focus>${T.close}</button></div>`);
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
    <button class="btn sound-row" type="button" data-sound="text"></button>
    <button class="btn" type="button" data-speed></button>
    <button class="btn" data-a="help">${T.howTo}</button>
    ${G.puzzle ? `<button class="btn" data-a="pz-hint">${T.hint}</button><button class="btn" data-a="pz-reset">${T.resetLong}</button><button class="btn" data-a="pz-list">${T.allPuzzles}</button>` : `<button class="btn danger" data-a="concede">${T.concede}</button>`}
    <button class="btn" data-a="leave">${T.leave}</button>
    <button class="btn primary" data-a="close" data-focus>${T.close}</button>`);
  n.onclick = (e) => {
    const a = e.target.dataset && e.target.dataset.a;
    if (!a) return;
    closeSheet();
    if (a === 'ledger') openLedger();
    if (a === 'help') openHelp();
    if (a === 'pz-hint') openHint();
    if (a === 'pz-reset' && G.puzzle) startPuzzle(G.puzzle.id);
    if (a === 'pz-list') { goHome(); openPuzzles(); }
    if (a === 'concede') {
      if (!G.state || G.state.phase === 'over') return;
      confirmSheet(T.concedeAsk, T.concede, concede);
    }
    if (a === 'leave') {
      if (!G.state || G.state.phase === 'over' || G.puzzle) goHome();
      else confirmSheet(T.leaveAsk, T.leave, goHome);
    }
  };
  openSheet(n, { cls: 'narrow', label: T.menu });
  renderSound();
  renderSpeed();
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
const clock = (ms) => { const t = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
function showResult() {
  if (G.puzzle) { showPuzzleResult(); return; }
  const s = G.state, me = G.human;
  const first = !G.resultShown;
  G.resultShown = true;
  const key = s.winner === 'draw' ? 'draw' : s.winner === me ? 'win' : 'lose';
  const a = KEEPERS[s.players[me].keeper], b = KEEPERS[s.players[1 - me].keeper];
  const st = G.stats || newStats(), mine = st[me], theirs = st[1 - me];
  // each row: your number, what it counts, their number; the larger side is marked with more than colour
  const rows = ['face', 'kills', 'played', 'mended', 'best'].map((k) => {
    const x = mine[k], y = theirs[k];
    return `<tr><td class="${x > y ? 'lead' : ''}">${x}</td><th scope="row">${T.stat[k]}</th><td class="${y > x ? 'lead' : ''}">${y}</td></tr>`;
  }).join('');
  const rec = LIB.settings.record;
  const n = h('div', 'result ' + key + (first ? ' fresh' : ''), `
    <div class="r-vs"><span class="k-big crew-${a.crew} ${key === 'lose' || key === 'draw' ? 'out' : ''}">${keeperArt(a.id)}</span><span class="r-x">vs</span><span class="k-big crew-${b.crew} ${key === 'win' || key === 'draw' ? 'out' : ''}">${keeperArt(b.id)}</span></div>
    <h2>${key === 'win' ? T.victory : key === 'lose' ? T.defeat : T.draw}</h2>
    <p class="r-why">${T.resultReason[s.reason][key]}</p>
    <p class="r-meta">${a.name} · ${esc(s.players[me].deckName)} vs ${b.name} · ${esc(s.players[1 - me].deckName)}<br>${T.skillLine(T.skills[G.level][0])} · ${T.duration(s.turn, clock((G.endedAt || performance.now()) - G.startedAt))} · ${T.finalHealth(Math.max(s.players[me].hero.hp, 0), Math.max(s.players[1 - me].hero.hp, 0))}</p>
    <table class="r-stats"><caption>${T.statsTitle}</caption>
      <thead><tr><th scope="col">${T.you}</th><td></td><th scope="col">${T.opp}</th></tr></thead>
      <tbody>${rows}</tbody></table>
    ${AUTO ? '' : `<p class="r-record" title="${T.recordLong(rec)}">${T.record(rec)}</p>`}
    <details class="r-last" ${innerHeight >= 720 ? 'open' : ''}><summary>${T.finalExchange}</summary><ol></ol></details>
    <div class="btn-col"><button class="btn primary big" data-a="rematch" data-focus>${T.rematch}</button><div class="btn-row3"><button class="btn" data-a="review">${T.review}</button><button class="btn" data-a="edit">${T.editDeck}</button><button class="btn" data-a="home">${T.home}</button></div></div>`);
  const deco = first && resultFx(key, key === 'win' ? a.crew : b.crew);
  if (deco) n.prepend(deco);
  const last = n.querySelector('.r-last ol');
  for (const e of G.log.slice(-5)) { const li = h('li', ledgerCls(e)); li.textContent = e.text; last.append(li); }
  n.onclick = (e) => {
    const act = e.target.dataset && e.target.dataset.a;
    if (act === 'rematch') { closeSheet(); startMatch(); }
    if (act === 'home') goHome();
    if (act === 'edit') { goHome(); editSelected(); }
    if (act === 'review') openLedger(() => showResult());
  };
  openSheet(n, { dismiss: false, cls: 'narrow', label: key === 'win' ? T.victory : key === 'lose' ? T.defeat : T.draw });
}

// ---------- how to play ----------
function openHelp() {
  const kw = Object.values(KEYWORDS).map((k) => `<li><b>${k.name}</b> ${k.text}</li>`).join('');
  const n = h('div', 'help', `<h2>${T.howTo}</h2>
    <ol class="help-steps">${T.howToSections.map(([t, d], i) => `<li><span class="help-n" aria-hidden="true">${i + 1}</span><div><h3>${t}</h3><p>${d}</p></div></li>`).join('')}</ol>
    <h3 class="help-h">${T.howToKeywords}</h3><ul class="gloss">${kw}<li><b>Wickling</b> A 1/1 minion with no abilities.</li><li><b>Reserve Bell</b> Given to whoever goes second: a free spell worth 1 extra mana for one turn.</li></ul>
    <h3 class="help-h">${T.howToControls}</h3><dl class="help-keys">${T.controls.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl>
    <div class="btn-row"><button class="btn" data-tips type="button">${T.tipsAgain}</button><button class="btn primary" data-close data-focus>${T.gotIt}</button></div>`);
  n.querySelector('[data-close]').onclick = closeSheet;
  n.querySelector('[data-tips]').onclick = () => { LIB.settings.coach = {}; LIB.saveSettings(); toast(T.tipsReset); if (G.state) render(); };
  openSheet(n, { label: T.howTo });
}

railIdle();
renderSound();
initDeckUi({ lib: LIB, startMatch, goHome, renderHome, fx: P, pulse });
showScreen('home');
renderHome();
if (AUTO) startMatch();
else if (puzzleById(params.get('puzzle'))) startPuzzle(params.get('puzzle'));
