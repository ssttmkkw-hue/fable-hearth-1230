// Presentation and input. Rules live in engine.js; this file only submits actions
// and replays the ordered events they produce. Correctness never waits on animation.
import { CARDS, KEEPERS, PRESETS, KEYWORDS } from './cards.js';
import * as E from './engine.js';
import { chooseAction, chooseMulligan } from './ai.js';
import { T, reasonText, describe } from './strings.js';
import { cardArt, keeperArt, ICON } from './art.js';

const $ = (id) => document.getElementById(id);
const h = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};
const params = new URLSearchParams(location.search);
const AUTO = params.get('auto') === '1';
const SPEED = Math.max(0.05, +params.get('speed') || 1);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const dur = (n) => (reduced.matches ? Math.min(n, 80) : n) / SPEED;
const sleep = (n) => new Promise((r) => setTimeout(r, dur(n)));
const EASE = 'cubic-bezier(.2,.8,.2,1)';
const SETTINGS_KEY = 'windharbor.settings.v1';

const G = {
  state: null, view: null, busy: true, sel: null, human: 0, matchId: 0,
  log: [], names: {}, actions: [], seed: 0, keeper: 'iva', resultShown: false,
};
window.__wh = { get state() { return G.state; }, get seed() { return G.seed; }, get actions() { return G.actions; }, get busy() { return G.busy; }, get log() { return G.log; },
  // development diagnostics: re-render after a test mutates the match directly
  refresh() { G.view = G.state; G.busy = false; G.sel = null; render(); } };

// ---------- settings ----------
function loadSettings() {
  try {
    const v = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    if (v && KEEPERS[v.keeper]) G.keeper = v.keeper;
  } catch { /* storage unavailable or corrupt: keep defaults */ }
}
function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ keeper: G.keeper })); } catch { /* session only */ }
}

// ---------- card rendering ----------
const rulesHtml = (def) => (def.text || '').replace(/\b(Guard|Surge|Shell|Arrival|Last Light)\b/g, '<b>$1</b>');
function cardInner(def, stats) {
  const a = stats ? stats.atk : def.atk, hp = stats ? stats.hp : def.hp;
  const cls = (now, base, hurt) => (hurt ? 'hurt' : now > base ? 'up' : '');
  return `<span class="c-art">${cardArt(def)}</span><span class="c-cost">${def.cost}</span>`
    + `<span class="c-name">${def.name}</span><span class="c-rules"><span>${rulesHtml(def)}</span></span>`
    + (def.type === 'minion'
      ? `<span class="c-atk ${cls(a, def.atk)}">${a}</span><span class="c-hp ${cls(hp, def.hp, stats && stats.hp < stats.maxHp)}">${hp}</span>`
      : '');
}
function makeCard(def, tag = 'div', stats) {
  const el = h(tag, `card crew-${def.crew} type-${def.type}`, cardInner(def, stats));
  if (tag === 'button') el.type = 'button';
  return el;
}
function cardLabel(def) {
  return `${def.name}, ${def.cost} mana ${def.type === 'minion' ? `${def.atk}/${def.hp} minion` : 'spell'}. ${def.text}`;
}
function glossary(def, m) {
  const keys = new Set(def.kw);
  if (m) for (const k of ['guard', 'shell', 'surge']) if (m[k]) keys.add(k); else keys.delete(k);
  if (def.arrival) keys.add('arrival');
  if (def.lastLight) keys.add('lastLight');
  if (/Wickling/.test(def.text)) keys.add('wick');
  return [...keys].map((k) => (k === 'wick'
    ? '<li><b>Wickling</b> A 1/1 minion with no abilities.</li>'
    : `<li><b>${KEYWORDS[k].name}</b> ${KEYWORDS[k].text}</li>`)).join('');
}

// ---------- sheets ----------
let sheetDismiss = null;
function openSheet(node, { dismiss = true, cls = '', label = '' } = {}) {
  const sheet = $('sheet');
  sheet.className = 'sheet ' + cls;
  sheet.replaceChildren(node);
  sheet.setAttribute('aria-label', label);
  $('overlay').hidden = false;
  sheetDismiss = dismiss ? closeSheet : null;
  const f = sheet.querySelector('[data-focus]') || sheet;
  f.focus({ preventScroll: true });
}
function closeSheet() { $('overlay').hidden = true; $('sheet').replaceChildren(); sheetDismiss = null; }
$('overlay').addEventListener('click', (e) => { if (e.target === $('overlay') && sheetDismiss) sheetDismiss(); });

function confirmSheet(text, yes, onYes) {
  const n = h('div', 'confirm', `<p>${text}</p><div class="btn-row"><button class="btn" data-no data-focus>${T.no}</button><button class="btn danger" data-yes>${yes}</button></div>`);
  n.querySelector('[data-no]').onclick = closeSheet;
  n.querySelector('[data-yes]').onclick = () => { closeSheet(); onYes(); };
  openSheet(n, { cls: 'narrow', label: text });
}

let toastTimer = 0;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

// ---------- home ----------
function renderHome() {
  $('home-title').textContent = T.title;
  $('home-tagline').textContent = T.tagline;
  $('pick-label').textContent = T.chooseKeeper;
  $('btn-play').textContent = T.play;
  const list = $('keeper-list');
  list.replaceChildren();
  for (const k of Object.values(KEEPERS)) {
    const deck = PRESETS['preset-' + k.id];
    const b = h('button', `keeper-card crew-${k.crew}`, `
      <span class="k-art">${keeperArt(k.id)}</span>
      <span class="k-body">
        <span class="k-name">${k.name}<small>${k.title} · ${k.crewName} crew</small></span>
        <span class="k-deck">${deck.name}</span>
        <span class="k-blurb">${deck.blurb}</span>
        <span class="k-power"><i class="pw-ico">${ICON[k.id === 'iva' ? 'rivet' : 'rain']}</i><b>${k.power.name}</b> (2): ${k.power.text}</span>
      </span>`);
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(k.id === G.keeper));
    b.onclick = () => { G.keeper = k.id; saveSettings(); renderHome(); };
    list.append(b);
  }
  const opp = KEEPERS[G.keeper === 'iva' ? 'oru' : 'iva'];
  $('home-matchup').textContent = `${KEEPERS[G.keeper].name} · ${PRESETS['preset-' + G.keeper].name} ${T.vs} ${opp.name} · ${PRESETS['preset-' + opp.id].name}`;
}
function goHome() {
  G.matchId++;
  G.state = null; G.sel = null;
  closeSheet();
  $('fx').replaceChildren();
  $('banner').className = '';
  $('battle').hidden = true;
  $('home').hidden = false;
  renderHome();
  $('btn-play').focus({ preventScroll: true });
}
$('btn-play').onclick = () => startMatch();

// ---------- match lifecycle ----------
function startMatch() {
  G.matchId++;
  const seedParam = params.get('seed');
  G.seed = seedParam && G.matchId === 1 ? +seedParam | 0 : (crypto.getRandomValues(new Uint32Array(1))[0] | 0);
  const oppKeeper = G.keeper === 'iva' ? 'oru' : 'iva';
  G.state = E.createMatch({ seed: G.seed, decks: [PRESETS['preset-' + G.keeper], PRESETS['preset-' + oppKeeper]] });
  Object.assign(G, { view: E.clone(G.state), busy: true, sel: null, log: [], names: {}, actions: [], resultShown: false });
  $('fx').replaceChildren();
  for (const id of ['row-0', 'row-1', 'hand']) { $(id).replaceChildren(); $(id)._m = null; }
  $('home').hidden = true;
  $('battle').hidden = false;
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
    closeSheet();
    const events = [];
    const mine = { type: 'mulligan', player: G.human, replace: [...marks] };
    const theirs = { type: 'mulligan', player: 1 - G.human, replace: chooseMulligan(G.state, 1 - G.human) };
    for (const a of [mine, theirs]) {
      const r = E.apply(G.state, a, { record: true });
      if (r.ok) { G.actions.push(a); events.push(...r.events); }
    }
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
    let a = n++ > 60 ? { type: 'end' } : chooseAction(s);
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
    await animate(ev);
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
  return entry;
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
    const want = prev ? prev.nextSibling : container.firstChild;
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
      const el = h('button', 'token', `<span class="t-frame"><span class="t-art">${cardArt(def)}</span><span class="t-shell"></span></span><span class="t-guard">${ICON.guard}</span><span class="t-zz">z<sup>z</sup></span><span class="t-atk"></span><span class="t-hp"></span>`);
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
      el.setAttribute('aria-label', `${mine ? 'Your' : 'Enemy'} ${def.name}, ${atk} attack, ${m.hp} health${m.guard ? ', Guard' : ''}${m.shell ? ', Shell' : ''}${ready ? ', ready to attack' : ''}${targets && targets.includes(m.iid) ? ', legal target' : ''}`);
    });
  }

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
  });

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
  else if (sel) setStatus('target', sel.mode === 'place' ? T.chooseSlot : sel.hint || T.chooseTarget);
  else if (!myTurn) { if ($('status').dataset.kind !== 'intent' || !G.busy) setStatus('think', T.thinking); }
  else if (G.busy) setStatus('resolve', T.resolving);
  else setStatus('your', `${T.yourTurn} · ${T.turnN(v.turn)}`);
  renderGaps();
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
function clearSel() { if (G.sel) { G.sel = null; render(); } }

function beginPlay(iid) {
  const s = G.state, info = E.playInfo(s, G.human, iid);
  if (!info.ok) { toast(reasonText(info.reason)); return; }
  const def = info.def;
  if (def.type === 'minion' && s.players[G.human].board.length > 0) {
    G.sel = { mode: 'place', card: iid };
    render();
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
      const hint = info.guarded ? 'Attack: a Guard must be hit first' : info.surgeOnly ? 'Surge: attack a minion' : 'Attack: choose a target';
      G.sel = { mode: 'target', kind: 'attack', source: id, targets: info.targets, hint };
      render();
      return;
    }
    inspectMinion(id, reasonText(info.reason));
    return;
  }
  inspectMinion(id);
}
function tapPower(pl) {
  if (pl !== G.human || G.busy) { inspectKeeper(pl); return; }
  if (G.sel && G.sel.kind === 'power') { clearSel(); return; }
  const info = E.powerInfo(G.state, G.human);
  if (!info.ok) { toast(reasonText(info.reason)); return; }
  const k = KEEPERS[G.state.players[G.human].keeper];
  G.sel = { mode: 'target', kind: 'power', source: 'pw' + pl, targets: info.targets, hint: `${k.power.name}: ${T.chooseTarget.toLowerCase()}` };
  render();
}

let suppressClick = false, pressTimer = 0;
$('battle').addEventListener('pointerdown', (e) => {
  const tok = e.target.closest('.token');
  clearTimeout(pressTimer);
  if (!tok) return;
  pressTimer = setTimeout(() => { suppressClick = true; inspectMinion(tok.dataset.id); }, 480);
});
for (const t of ['pointerup', 'pointercancel', 'pointerleave', 'pointermove']) {
  $('battle').addEventListener(t, (e) => { if (t !== 'pointermove' || Math.abs(e.movementX) + Math.abs(e.movementY) > 6) clearTimeout(pressTimer); });
}
$('battle').addEventListener('contextmenu', (e) => { if (e.target.closest('.token,.card')) e.preventDefault(); });

$('battle').addEventListener('click', (e) => {
  if (suppressClick) { suppressClick = false; return; }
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
  if (card) { if (sel) G.sel = null; inspectCard(card.dataset.iid); return; }
  if (sel && !e.target.closest('button')) clearSel();
});
$('btn-cancel').onclick = () => clearSel();
$('btn-end').onclick = () => { G.sel = null; run({ type: 'end' }); };
$('btn-menu').onclick = openMenu;
$('btn-ledger').onclick = () => openLedger();
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('overlay').hidden) { if (sheetDismiss) sheetDismiss(); } else if (G.sel) clearSel();
});
let resizeTimer = 0;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (G.sel && G.sel.mode === 'place') render(); }, 80);
});

// ---------- inspection ----------
function inspectCard(iid) {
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
    + `<div class="btn-row"><button class="btn" data-close>${T.close}</button><button class="btn primary" data-play ${info.ok ? 'data-focus' : 'disabled'}>${T.playCard} · ${def.cost}</button></div>`);
  n.append(side);
  side.querySelector('[data-close]').onclick = closeSheet;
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
  const tags = [];
  if (m.guard) tags.push('Guard');
  if (m.shell) tags.push('Shell');
  if (m.temp) tags.push(`+${m.temp} attack this turn`);
  if (m.hp < m.maxHp) tags.push(`Damaged ${m.hp}/${m.maxHp}`);
  if (def.kw.includes('shell') && !m.shell) tags.push('Shell broken');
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
    <p class="i-type">${pl === G.human ? 'Your keeper' : 'Enemy keeper'} · ${k.crewName} crew · ${q.deckName}</p>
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
    const tag = e.side == null ? 'Setup' : `${T.turnN(e.turn)} · ${e.side === G.human ? 'You' : 'Opponent'}`;
    if (tag !== last) { ol.append(h('li', 'l-head ' + (e.side === G.human ? 'mine' : e.side == null ? '' : 'theirs'), tag)); last = tag; }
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
    <p class="r-meta">${a.name} · ${s.players[me].deckName} vs ${b.name} · ${s.players[1 - me].deckName}<br>${s.turn} turns · health ${Math.max(s.players[me].hero.hp, 0)} to ${Math.max(s.players[1 - me].hero.hp, 0)}</p>
    <div class="btn-col"><button class="btn primary big" data-a="rematch" data-focus>${T.rematch}</button><button class="btn" data-a="review">${T.review}</button><button class="btn" data-a="home">${T.home}</button></div>`);
  n.onclick = (e) => {
    const act = e.target.dataset && e.target.dataset.a;
    if (act === 'rematch') { closeSheet(); startMatch(); }
    if (act === 'home') goHome();
    if (act === 'review') openLedger(() => showResult());
  };
  openSheet(n, { dismiss: false, cls: 'narrow', label: T.victory });
}

loadSettings();
renderHome();
if (AUTO) startMatch();
