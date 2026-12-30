// Home matchup sheet, deck shelf and deck editor. All deck rules come from decks.js.
import { CARDS, KEEPERS } from './cards.js';
import * as D from './decks.js';
import { analyze, combos } from './insight.js';
import { T, ADD_REASONS, KW_LABEL } from './strings.js';
import { keeperArt, ICON } from './art.js';
import { $, h, esc, makeCard, cardLabel, glossary, curveHtml, openSheet, closeSheet, confirmSheet, toast, showScreen, sheetOpen } from './dom.js';

let ctx = null; // { lib, startMatch(), goHome() }
const lib = () => ctx.lib;
const powerIcon = (k) => ICON[k.id === 'iva' ? 'rivet' : 'rain'];
const otherKeeper = (id) => KEEPERS[id === 'iva' ? 'oru' : 'iva'];

// ---------- shared bits ----------
function badges(deck) {
  const p = D.deckProblems(deck), out = [];
  if (deck.recipe) out.push(`<span class="badge recipe">${T.recipe}</span>`);
  else if (deck.preset) out.push(`<span class="badge starter">${T.starter}</span>`);
  if (!p.valid) out.push(`<span class="badge draft">${T.draft} ${p.total}/24</span>`);
  if (lib().selection.deck === deck.id) out.push(`<span class="badge use">${T.inUse}</span>`);
  return out.join('');
}
const metaLine = (deck) => { const k = KEEPERS[deck.keeper]; return `${k.name} · ${k.crewName} crew`; };
/** The plan in two words: fixed for starters and recipes, read from the cards for everything else. */
function styleLabel(deck) {
  if (deck.style) return deck.style;
  const a = analyze(deck);
  return a.total >= 10 ? `${KEEPERS[deck.keeper].crewName} ${T.styleOf[a.style].toLowerCase()}` : '';
}
const styleBadge = (deck) => { const t = styleLabel(deck); return t ? `<span class="badge style">${t}</span>` : ''; };
function summary(deck) {
  const hi = D.histogram(deck);
  return deck.blurb || T.minionsSpells(hi.minions, hi.spells);
}
/** Text for the storage notice, or '' when all is well. */
export function noticeText() {
  const l = lib();
  if (!l.persistent) return T.storeBlocked;
  if (l.warning === 'corrupt') return T.storeCorrupt;
  if (l.warning === 'repaired') return T.storeRepaired;
  return '';
}
export function renderNotice(el) {
  const text = noticeText();
  el.hidden = !text;
  el.replaceChildren();
  if (!text) return;
  el.append(h('span', '', esc(text)));
  if (lib().persistent) {
    const b = h('button', 'btn small', T.dismiss);
    b.type = 'button';
    b.onclick = () => { lib().warning = null; renderNotice(el); };
    el.append(b);
  }
}
function afterWrite() {
  if (!lib().persistent) toast(T.storeBlocked);
  for (const id of ['home-notice', 'decks-notice']) renderNotice($(id));
}

// ---------- matchup sheet (Play) ----------
export function openMatchup() {
  const l = lib();
  l.fixSelection();
  const mine = l.playerDeck(), k = KEEPERS[mine.keeper];
  const n = h('div', 'matchup', `
    <h2>${T.matchup}</h2>
    <section class="mu-mine crew-${k.crew}">
      <span class="k-art">${keeperArt(k.id)}</span>
      <div class="mu-body">
        <p class="mu-label">${T.yourDeck}</p>
        <p class="mu-name">${esc(mine.name)} ${badges({ ...mine, id: '' })}</p>
        <p class="mu-meta">${metaLine(mine)}</p>
        ${curveHtml(D.histogram(mine), 'mini')}
      </div>
      <button type="button" class="btn" data-a="change">${T.changeDeck}</button>
      <p class="mu-blurb">${esc(summary(mine))}</p>
    </section>
    <h3 id="mu-opp-label">${T.opponent}</h3>
    <div class="mu-opps" role="radiogroup" aria-labelledby="mu-opp-label"></div>
    <h3 id="mu-skill-label">${T.skill}</h3>
    <div class="mu-skills" role="radiogroup" aria-labelledby="mu-skill-label">${D.SKILLS.map((id) => `<button type="button" class="mu-skill" role="radio" data-skill="${id}" aria-checked="${l.settings.level === id}">${T.skills[id][0]}</button>`).join('')}</div>
    <p class="mu-skill-note" id="mu-skill-note" aria-live="polite"></p>
    <p class="mu-rule">${T.firstRule}</p>
    <div class="btn-row"><button type="button" class="btn" data-a="close">${T.close}</button><button type="button" class="btn primary big" data-a="start" data-focus>${T.start}</button></div>`);
  const list = n.querySelector('.mu-opps');
  const auto = l.get(k.id === 'iva' ? 'preset-oru' : 'preset-iva');
  const options = [{ id: D.AUTO, deck: auto, title: T.autoOpp, sub: `${KEEPERS[auto.keeper].name} · ${auto.name}. ${T.autoOppHint}` },
    ...l.catalog().filter(D.isValid).map((d) => ({ id: d.id, deck: d, title: d.name, sub: [metaLine(d), styleLabel(d), d.recipe ? T.recipe : d.preset ? T.starter : ''].filter(Boolean).join(' · ') }))];
  for (const o of options) {
    const ok = KEEPERS[o.deck.keeper];
    const b = h('button', `mu-opp crew-${ok.crew}`, `<span class="k-art">${keeperArt(ok.id)}</span><span class="mu-o-body"><b>${esc(o.title)}</b><small>${esc(o.sub)}</small>${o.id !== D.AUTO && ok.id === k.id ? `<span class="badge">${T.mirror}</span>` : ''}</span><i class="radio" aria-hidden="true"></i>`);
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(l.selection.opponent === o.id));
    b.dataset.opp = o.id;
    list.append(b);
  }
  const note = n.querySelector('#mu-skill-note');
  const showSkill = () => { note.textContent = `${T.skills[l.settings.level][1]} ${T.skillFair}`; };
  showSkill();
  n.onclick = (e) => {
    const skill = e.target.closest('[data-skill]');
    if (skill) {
      l.settings.level = skill.dataset.skill; l.saveSettings(); afterWrite(); ctx.renderHome();
      for (const b of n.querySelectorAll('[data-skill]')) b.setAttribute('aria-checked', String(b === skill));
      showSkill();
      return;
    }
    const opp = e.target.closest('[data-opp]');
    if (opp) {
      l.select(null, opp.dataset.opp); afterWrite();
      for (const b of list.children) b.setAttribute('aria-checked', String(b === opp));
      ctx.renderHome();
      return;
    }
    const a = e.target.closest('[data-a]');
    if (!a) return;
    if (a.dataset.a === 'close') closeSheet();
    if (a.dataset.a === 'change') openDeckPicker();
    if (a.dataset.a === 'start') { closeSheet(); ctx.startMatch(); }
  };
  openSheet(n, { label: T.matchup, cls: 'mu-sheet' });
}

function openDeckPicker() {
  const l = lib();
  const n = h('div', 'picker', `<h2>${T.chooseDeck}</h2><div class="pick-list"></div><div class="btn-row"><button type="button" class="btn" data-a="shelf">${T.decks}</button><button type="button" class="btn primary" data-a="back" data-focus>${T.back}</button></div>`);
  const list = n.querySelector('.pick-list');
  for (const d of l.catalog()) {
    const k = KEEPERS[d.keeper], p = D.deckProblems(d);
    const b = h('button', `pick crew-${k.crew}`, `<span class="k-art">${keeperArt(k.id)}</span><span class="pick-body"><b>${esc(d.name)}</b><small>${[metaLine(d), styleLabel(d)].filter(Boolean).join(' · ')}</small><span class="badges">${badges(d)}</span></span>${curveHtml(D.histogram(d), 'mini')}`);
    b.type = 'button';
    b.dataset.deck = d.id;
    if (!p.valid) b.setAttribute('aria-disabled', 'true');
    list.append(b);
  }
  n.onclick = (e) => {
    const pick = e.target.closest('[data-deck]');
    if (pick) {
      const d = l.get(pick.dataset.deck), p = D.deckProblems(d);
      if (!p.valid) { toast(p.missing > 0 ? T.needMore(p.missing) : T.deckInvalid); return; }
      l.select(d.id); afterWrite(); ctx.renderHome(); openMatchup();
      return;
    }
    const a = e.target.closest('[data-a]');
    if (!a) return;
    if (a.dataset.a === 'back') openMatchup();
    if (a.dataset.a === 'shelf') { closeSheet(); openDecks(); }
  };
  openSheet(n, { label: T.chooseDeck, onDismiss: openMatchup });
}

// ---------- deck shelf ----------
export function openDecks() {
  closeSheet();
  showScreen('decks');
  renderShelf();
  $('decks-back').focus({ preventScroll: true });
}
function renderShelf() {
  const l = lib();
  l.fixSelection();
  $('decks-title').textContent = T.decks;
  $('decks-new').textContent = T.newDeck;
  renderNotice($('decks-notice'));
  $('recipes-title').textContent = T.recipes;
  $('recipes-hint').textContent = T.recipesHint;
  const shelf = $('shelf'), recipes = $('recipes');
  shelf.replaceChildren(); recipes.replaceChildren();
  for (const d of l.catalog()) {
    const k = KEEPERS[d.keeper], p = D.deckProblems(d), hi = D.histogram(d);
    const card = h('article', `${d.recipe ? 'recipe-card' : 'shelf-card'} crew-${k.crew}${l.selection.deck === d.id ? ' selected' : ''}`, `
      <span class="k-art">${keeperArt(k.id)}</span>
      <div class="s-body">
        <h2>${esc(d.name)}</h2>
        <p class="s-meta">${metaLine(d)} <span class="badges">${styleBadge(d)}${badges(d)}</span></p>
        <p class="s-sum">${esc(d.blurb || '')}${d.blurb ? '' : (p.valid ? T.deckLegal : p.missing > 0 ? T.needMore(p.missing) : T.deckInvalid)}</p>
      </div>
      <div class="s-curve">${curveHtml(hi)}<small>${T.minionsSpells(hi.minions, hi.spells)}</small></div>
      <div class="s-actions">
        <button type="button" class="btn primary" data-a="play" ${p.valid ? '' : 'aria-disabled="true"'}>${T.play}</button>
        <button type="button" class="btn" data-a="edit">${d.recipe ? T.copyEdit : d.preset ? T.editCopy : T.edit}</button>
        ${d.recipe ? '' : `<button type="button" class="btn quiet" data-a="dup">${T.duplicate}</button>`}
        ${d.preset ? '' : `<button type="button" class="btn quiet" data-a="rename">${T.rename}</button><button type="button" class="btn quiet danger-text" data-a="del">${T.del}</button>`}
      </div>`);
    card.dataset.deck = d.id;
    card.setAttribute('aria-label', d.name);
    (d.recipe ? recipes : shelf).append(card);
  }
}
function shelfAction(a, id) {
  const l = lib(), d = l.get(id);
  if (!d) return;
  if (a === 'play') {
    const p = D.deckProblems(d);
    if (!p.valid) { toast(p.missing > 0 ? T.needMore(p.missing) : T.deckInvalid); return; }
    l.select(d.id); afterWrite(); renderShelf(); ctx.renderHome(); openMatchup();
  }
  if (a === 'edit') openEditor(d);
  if (a === 'dup') {
    const c = l.duplicate(id);
    if (!c) { toast(T.deckLimit); return; }
    afterWrite(); renderShelf();
    const el = $('shelf').querySelector(`[data-deck="${c.id}"]`);
    if (el) { el.scrollIntoView({ block: 'nearest' }); el.classList.add('fresh'); el.querySelector('[data-a="edit"]').focus({ preventScroll: true }); }
  }
  if (a === 'rename') renameSheet(d.name, (name) => { l.rename(id, name); afterWrite(); renderShelf(); ctx.renderHome(); });
  if (a === 'del') {
    confirmSheet(T.deleteAsk(d.name), T.del, () => {
      const was = l.selection.deck === id;
      l.remove(id); afterWrite(); renderShelf(); ctx.renderHome();
      if (was) toast(T.deselected);
    }, { no: T.cancel });
  }
}
function renameSheet(current, onSave) {
  const n = h('form', 'rename', `<h2>${T.renameTitle}</h2><input type="text" name="name" maxlength="${D.NAME_MAX}" autocomplete="off" enterkeyhint="done" aria-label="${T.renameTitle}" data-focus><div class="btn-row"><button type="button" class="btn" data-no>${T.cancel}</button><button type="submit" class="btn primary">${T.save}</button></div>`);
  const input = n.querySelector('input');
  input.value = current;
  n.querySelector('[data-no]').onclick = closeSheet;
  n.onsubmit = (e) => { e.preventDefault(); const v = D.cleanName(input.value, current); closeSheet(); onSave(v); };
  openSheet(n, { cls: 'narrow', label: T.renameTitle });
  input.select();
}
function keeperSheet(title, current, onPick) {
  const n = h('div', 'kpick', `<h2>${title}</h2><div class="kpick-list"></div><div class="btn-row"><button type="button" class="btn" data-no data-focus>${T.cancel}</button></div>`);
  for (const k of Object.values(KEEPERS)) {
    const b = h('button', `keeper-card crew-${k.crew}`, `
      <span class="k-art">${keeperArt(k.id)}</span>
      <span class="k-body"><span class="k-name">${k.name}<small>${k.title} · ${k.crewName} crew</small></span>
      <span class="k-blurb">${T.crewRule(k)}</span>
      <span class="k-power"><i class="pw-ico">${powerIcon(k)}</i><b>${k.power.name}</b> (${k.power.cost}): ${k.power.text}</span></span>`);
    b.type = 'button';
    b.dataset.keeper = k.id;
    if (current) b.setAttribute('aria-checked', String(k.id === current));
    b.onclick = () => onPick(k.id);
    n.querySelector('.kpick-list').append(b);
  }
  n.querySelector('[data-no]').onclick = closeSheet;
  openSheet(n, { label: title });
}
function newDeck() {
  if (lib().saved.length >= D.MAX_DECKS) { toast(T.deckLimit); return; }
  keeperSheet(T.pickKeeper, null, (keeper) => { closeSheet(); openEditor({ keeper }); });
}

// ---------- editor ----------
const Ed = { deck: null, base: null, isNew: false, fromPreset: false, f: null, drawer: false, panel: false, shown: [] };
const emptyFilters = () => ({ q: '', mana: [], source: [], type: [], kw: [] });
const dirty = () => !!Ed.deck && !D.sameDeck(Ed.deck, Ed.base);
const edKeeper = () => KEEPERS[Ed.deck.keeper];

export function openEditor(src) {
  const l = lib();
  if (!src.id || src.preset) {
    if (l.saved.length >= D.MAX_DECKS) { toast(T.deckLimit); return; }
    const names = new Set(l.catalog().map((d) => d.name.toLowerCase()));
    let name = src.preset ? D.uniqueName(src.name, l.catalog()) : `${KEEPERS[src.keeper].name} deck`;
    for (let i = 2; !src.preset && names.has(name.toLowerCase()); i++) name = `${KEEPERS[src.keeper].name} deck ${i}`;
    Ed.deck = { id: '', name, keeper: src.keeper, cards: { ...(src.cards || {}) } };
    Ed.isNew = true; Ed.fromPreset = !!src.preset;
  } else {
    Ed.deck = D.copyDeck(src);
    Ed.isNew = false; Ed.fromPreset = false;
  }
  Ed.base = D.copyDeck(Ed.deck);
  Ed.wasValid = D.deckProblems(Ed.deck).valid;
  Ed.f = emptyFilters();
  Ed.drawer = false;
  Ed.panel = false;
  closeSheet();
  showScreen('editor');
  $('ed-search').value = '';
  renderEditor();
  $('ed-coll').scrollTop = 0;
  $('ed-back').focus({ preventScroll: true });
}
function renderEditor() { renderHead(); renderFilters(); renderGrid(); renderPanel(); }

function renderHead() {
  const p = D.deckProblems(Ed.deck), k = edKeeper();
  $('ed-title').textContent = Ed.deck.name;
  $('ed-sub').textContent = `${k.name} · ${k.crewName} crew`;
  $('ed-name').setAttribute('aria-label', `${T.rename}: ${Ed.deck.name}`);
  const state = Ed.isNew || dirty() ? `<span class="badge unsaved">${T.unsaved}</span>` : '';
  $('ed-badges').innerHTML = (p.valid ? `<span class="badge ready">${T.ready}</span>` : `<span class="badge draft">${T.draft}</span>`) + state;
  const save = $('ed-save');
  save.textContent = !Ed.isNew && !dirty() ? T.saved : p.valid ? T.save : T.saveDraft;
  save.disabled = !Ed.isNew && !dirty();
}

const GROUPS = [
  ['mana', T.groupMana, [1, 2, 3, 4, 5, 6, 7].map((n) => [n, n === 7 ? '7+' : String(n)])],
  ['source', T.groupSource, null],
  ['type', T.groupType, [['minion', T.minion], ['spell', T.spell]]],
  ['kw', T.groupKw, Object.entries(KW_LABEL)],
];
function sourceChoices() {
  const k = edKeeper(), o = otherKeeper(k.id);
  return [['common', T.common], [k.crew, k.crewName], [o.crew, `${o.crewName} (locked)`]];
}
const choicesOf = (g) => (g[0] === 'source' ? sourceChoices() : g[2]);
const activeCount = () => GROUPS.reduce((n, g) => n + Ed.f[g[0]].length, 0);

function renderFilters() {
  $('ed-search').placeholder = T.search;
  $('ed-search').setAttribute('aria-label', T.search);
  const panel = $('ed-chips');
  panel.replaceChildren();
  for (const g of GROUPS) {
    const row = h('div', 'chip-row', `<span class="chip-label" id="grp-${g[0]}">${g[1]}</span>`);
    row.setAttribute('role', 'group');
    row.setAttribute('aria-labelledby', 'grp-' + g[0]);
    for (const [val, label] of choicesOf(g)) {
      const b = h('button', 'fchip' + (g[0] === 'mana' ? ' gemchip' : ''), esc(label));
      b.type = 'button';
      b.dataset.group = g[0];
      b.dataset.val = val;
      b.setAttribute('aria-pressed', String(Ed.f[g[0]].includes(val)));
      if (g[0] === 'mana') b.setAttribute('aria-label', `${label} mana`);
      row.append(b);
    }
    panel.append(row);
  }
  syncFilterBar();
}
function syncFilterBar() {
  const n = activeCount(), t = $('ed-ftoggle');
  t.innerHTML = `${T.filters}${n ? ` <b>${n}</b>` : ''}`;
  t.setAttribute('aria-expanded', String(Ed.panel));
  $('ed-filter').classList.toggle('open', Ed.panel);
  for (const b of $('ed-chips').querySelectorAll('.fchip')) {
    const v = b.dataset.group === 'mana' ? +b.dataset.val : b.dataset.val;
    b.setAttribute('aria-pressed', String(Ed.f[b.dataset.group].includes(v)));
  }
}
function renderSummary() {
  const box = $('ed-active');
  box.replaceChildren();
  box.append(h('span', 'count', T.results(Ed.shown.length)));
  const q = Ed.f.q.trim();
  const add = (label, group, val) => {
    const b = h('button', 'achip', `${esc(label)} <i aria-hidden="true">×</i>`);
    b.type = 'button';
    b.dataset.clear = group; b.dataset.val = val;
    b.setAttribute('aria-label', `Remove filter ${label}`);
    box.append(b);
  };
  if (q) add(`“${q}”`, 'q', '');
  for (const g of GROUPS) for (const [val, label] of choicesOf(g)) if (Ed.f[g[0]].includes(val)) add(g[0] === 'mana' ? `${label} mana` : label, g[0], val);
  if (q || activeCount()) {
    const c = h('button', 'achip clear', T.clearAll);
    c.type = 'button'; c.dataset.clear = 'all';
    box.append(c);
  }
}

function renderGrid() {
  const grid = $('ed-grid'), k = edKeeper();
  Ed.shown = D.filterCards(Ed.f, k.id);
  grid.replaceChildren();
  for (const id of Ed.shown) {
    const def = CARDS[id];
    const tile = h('div', 'tile');
    tile.dataset.id = id;
    tile.setAttribute('role', 'listitem');
    const open = h('button', 'tile-card');
    open.type = 'button';
    open.dataset.open = id;
    const face = makeCard(def, 'span');
    face.classList.add('full');
    open.append(face);
    const foot = h('div', 'tile-foot', `<span class="pips"><i></i><i></i><b></b></span><button type="button" class="tile-add" data-add="${id}"><span aria-hidden="true">+</span></button>`);
    tile.append(open, foot);
    grid.append(tile);
  }
  if (!Ed.shown.length) {
    const o = otherKeeper(k.id);
    const all = D.filterCards({ ...Ed.f, source: ['common', 'kiln', 'tide'] }, k.id).length;
    const z = h('div', 'zero', `<p class="z-title">${T.noResults}</p><p>${all && !Ed.f.source.length ? T.noResultsLocked : T.noResultsHint}</p><button type="button" class="btn" data-clear="all">${T.clearAll}</button>`);
    z.dataset.other = o.crew;
    grid.append(z);
  }
  $('ed-rule').textContent = Ed.f.source.includes(otherKeeper(k.id).crew) ? T.crewLocked(k, otherKeeper(k.id).crewName) : T.crewRule(k);
  renderSummary();
  refreshTiles();
}
function refreshTiles() {
  for (const tile of $('ed-grid').querySelectorAll('.tile')) {
    const id = tile.dataset.id, def = CARDS[id], n = Ed.deck.cards[id] || 0, can = D.canAdd(Ed.deck, id);
    const locked = !D.allowedIn(id, Ed.deck.keeper);
    tile.classList.toggle('locked', locked);
    tile.classList.toggle('has', n > 0);
    const pips = tile.querySelector('.pips');
    pips.children[0].className = n >= 1 ? 'on' : '';
    pips.children[1].className = n >= 2 ? 'on' : '';
    pips.children[2].textContent = locked ? T.locked : `${n}/2`;
    pips.setAttribute('aria-label', locked ? T.locked : T.inDeck(n));
    const add = tile.querySelector('.tile-add');
    add.setAttribute('aria-disabled', String(!can.ok));
    add.setAttribute('aria-label', `${T.add} ${def.name}${can.ok ? '' : '. ' + ADD_REASONS[can.reason]}`);
    tile.querySelector('.tile-card').setAttribute('aria-label', `${cardLabel(def)} ${locked ? T.locked : T.inDeck(n)}`);
  }
}

function statusLine(p) {
  if (p.valid) return ['ok', T.deckLegal];
  if (p.missing > 0 && p.codes.length === 1) return ['need', T.needMore(p.missing)];
  if (p.missing < 0) return ['bad', T.tooMany(-p.missing)];
  return ['bad', T.deckInvalid];
}
function renderPanel() {
  const d = Ed.deck, p = D.deckProblems(d), hi = D.histogram(d), k = edKeeper();
  const handle = $('ed-handle');
  handle.innerHTML = `<span class="hd-count${p.valid ? ' ok' : ''}"><b>${T.deckCount(p.total)}</b><small>${p.valid ? T.ready : p.missing > 0 ? `${p.missing} to go` : T.draft}</small></span>${curveHtml(hi, 'mini')}<span class="hd-chev" aria-hidden="true"></span>`;
  handle.setAttribute('aria-expanded', String(Ed.drawer));
  handle.setAttribute('aria-label', `${T.deckCount(p.total)}. ${statusLine(p)[1]} ${Ed.drawer ? 'Close' : 'Open'} deck list.`);
  $('ed-deck').classList.toggle('open', Ed.drawer);
  $('ed-scrim').hidden = !Ed.drawer;
  const [kind, text] = statusLine(p);
  $('ed-stats').innerHTML = `${curveHtml(hi)}<div class="ed-sum"><p class="totals">${T.minionsSpells(hi.minions, hi.spells)}</p><p class="ed-status ${kind}" role="status">${text}</p></div>`;
  renderAdvice();
  const rows = $('ed-rows');
  const top = rows.scrollTop;
  rows.replaceChildren();
  for (const id of Object.keys(d.cards).sort((a, b) => D.SORTED.indexOf(a) - D.SORTED.indexOf(b))) {
    const def = CARDS[id], n = d.cards[id], can = D.canAdd(d, id);
    const li = h('li', `drow crew-${def.crew}`, `<button type="button" class="drow-main" data-open="${id}" aria-label="${def.name}, ${def.cost} mana, ${n} in deck. Inspect."><span class="d-cost">${def.cost}</span><span class="d-name">${def.name}</span><span class="d-n">×${n}</span></button><button type="button" class="d-btn" data-sub="${id}" aria-label="${T.remove} one ${def.name}">−</button><button type="button" class="d-btn" data-add="${id}" aria-disabled="${!can.ok}" aria-label="${T.add} one ${def.name}${can.ok ? '' : '. ' + ADD_REASONS[can.reason]}">+</button>`);
    li.dataset.id = id;
    rows.append(li);
  }
  if (!p.total) rows.append(h('li', 'drow-empty', T.emptyDeck));
  rows.scrollTop = top;
  $('ed-keeper').innerHTML = `<i class="pw-ico">${powerIcon(k)}</i>${T.changeKeeper}`;
  const play = $('ed-play');
  play.textContent = T.playDeck;
  play.setAttribute('aria-disabled', String(!p.valid));
}
/** Up to three concrete pairs: ones the list already holds, then one-card additions. Names open the card. */
function combosHtml() {
  const open = (id) => `<button type="button" data-open="${id}">${CARDS[id].name}</button>`;
  const list = combos(Ed.deck);
  return `<h4 class="adv-h">${T.combos}</h4>` + (list.length
    ? `<ul class="adv-combos">${list.map((c) => `<li class="${c.have ? 'have' : 'add'}" data-combo="${c.ids.join('+')}"><span class="cb-pair">${open(c.ids[0])}<i>+</i>${open(c.ids[1])}</span><span class="cb-text"><b>${c.mana}</b> ${c.text}</span>${c.add
      ? `<span class="adv-try">${T.comboAdd}: <button type="button" data-open="${c.add}" data-combo-add>${CARDS[c.add].name}</button></span>` : ''}</li>`).join('')}</ul>`
    : `<p class="adv-why">${T.comboNone}</p>`);
}
/** What the list is trying to do and what it lacks, recomputed on every change. */
function renderAdvice() {
  const a = analyze(Ed.deck), k = edKeeper();
  const warns = a.notes.filter((n) => n.kind === 'warn').length;
  const label = a.total >= 10 ? `${k.crewName} ${T.styleOf[a.style].toLowerCase()}` : '';
  $('ed-advice-sum').innerHTML = `<span>${T.advice}</span>${label ? `<span class="badge style">${label}</span>` : ''}${a.total >= 10 ? `<span class="adv-n${warns ? '' : ' ok'}" aria-label="${warns} warning${warns === 1 ? '' : 's'}">${warns || '✓'}</span>` : ''}`;
  const roles = Object.keys(T.roleName).map((r) => `<li class="${a.counts[r] ? '' : 'nil'}">${T.roleName[r]}<b>${a.counts[r]}</b></li>`).join('');
  const notes = a.notes.map((n) => `<li class="${n.kind}"><b>${T.adviceKind[n.kind]}</b>${T.adviceText[n.code](n)}${n.cards && n.cards.length
    ? `<span class="adv-try">${T.tryCards}: ${n.cards.slice(0, 3).map((id) => `<button type="button" data-open="${id}">${CARDS[id].name}</button>`).join('')}</span>` : ''}</li>`).join('');
  $('ed-advice-body').innerHTML = (a.total >= 10 ? `<p class="adv-why"><b>${T.styleOf[a.style]}.</b> ${T.styleWhy[a.style]} ${T.avgCost(a.avg)}.</p><ul class="adv-roles">${roles}</ul>` : '') + `<ul class="adv-notes">${notes}</ul>` + (a.total >= 10 ? combosHtml() : '');
}
/**
 * Redraw after the draft changed. `ids` are the cards whose count moved: their copy pips and deck
 * rows pulse, the deck count bumps, and `fx` ({ pt, crew, how, top }) throws a few crew-coloured
 * particles from where the player touched. The grid is not rebuilt, so scroll and filters stay.
 */
function deckChanged(ids, fx) {
  renderHead(); refreshTiles(); renderPanel();
  ids = ids ? [].concat(ids) : [];
  const done = D.deckProblems(Ed.deck).valid;
  if (!ids.length) { Ed.wasValid = done; return; }
  const hd = $('ed-handle').querySelector('.hd-count');
  hd.classList.remove('bump'); void hd.offsetWidth; hd.classList.add('bump');
  // the card that completes a legal list: the count is stamped gold and throws a fountain in the keeper's colours
  if (done && !Ed.wasValid) {
    ctx.pulse(hd, 'sealed', 900);
    const r = hd.getBoundingClientRect(), crew = KEEPERS[Ed.deck.keeper] ? KEEPERS[Ed.deck.keeper].crew : 'common';
    if (r.width) {
      const pt = { x: r.left + Math.min(r.width / 2, 60), y: r.top + r.height / 2 }, top = !!(fx && fx.top);
      ctx.fx.ripple(pt, crew, { ms: 420, top });
      ctx.fx.emit(pt, crew, { count: 12, spread: 46, ms: 420, mode: 'up', top });
      ctx.fx.emit(pt, 'common', { count: 6, spread: 34, ms: 360, top });
    }
  }
  Ed.wasValid = done;
  for (const id of ids) {
    const tile = $('ed-grid').querySelector(`.tile[data-id="${id}"] .pips`), row = $('ed-rows').querySelector(`li[data-id="${id}"] .d-n`);
    if (tile) ctx.pulse(tile, 'bump', 340);
    if (row) row.classList.add('bump');
  }
  if (!fx || !fx.pt) return;
  if (fx.how === 'sub') ctx.fx.emit(fx.pt, fx.crew, { count: 3, spread: 22, ms: 200, top: fx.top });
  else { ctx.fx.ripple(fx.pt, fx.crew, { top: fx.top }); ctx.fx.emit(fx.pt, fx.crew, { count: 6, spread: 26, ms: 240, mode: 'up', top: fx.top }); }
  // the count answers from its own place when it is on screen and not behind a sheet
  const r = hd.getBoundingClientRect();
  if (r.width && !fx.top) ctx.fx.ripple({ x: r.left + 18, y: r.top + r.height / 2 }, fx.crew, { ms: 300 });
}
const mid = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
function addReason(reason) {
  return reason === 'crew' ? T.crewLocked(edKeeper(), otherKeeper(Ed.deck.keeper).crewName) : ADD_REASONS[reason];
}
function tryAdd(id, from, top) {
  const pt = mid(from);
  const r = D.addCard(Ed.deck, id);
  if (!r.ok) { toast(addReason(r.reason)); if (from && !top) ctx.pulse(from, 'rejected', 440); return false; }
  deckChanged(id, { pt, crew: CARDS[id].crew, how: 'add', top });
  return true;
}
function tryRemove(id, from, top) {
  const pt = mid(from);
  if (!D.removeCard(Ed.deck, id)) return false;
  deckChanged(id, { pt, crew: CARDS[id].crew, how: 'sub', top });
  return true;
}
/**
 * A full deck: pick the copy that makes room. Both halves of the swap are applied together by
 * D.replaceCard, so the draft is never at 23 or 25 cards and Cancel leaves it exactly as it was.
 */
function replaceSheet(id) {
  const def = CARDS[id];
  const node = h('div', 'swap', `<h2>${T.replaceCard}<small>${T.replaceWith(def)}</small></h2><ul class="swap-list"></ul><div class="btn-row"><button type="button" class="btn" data-no data-focus>${T.cancel}</button></div>`);
  const list = node.querySelector('.swap-list');
  for (const out of Object.keys(Ed.deck.cards).sort((a, b) => D.SORTED.indexOf(a) - D.SORTED.indexOf(b))) {
    if (out === id) continue;
    const o = CARDS[out], n = Ed.deck.cards[out];
    const li = h('li', `drow crew-${o.crew}`, `<button type="button" class="drow-main" data-out="${out}" aria-label="${T.replaceOut} one ${o.name}, ${o.cost} mana, ${n} in deck"><span class="d-cost">${o.cost}</span><span class="d-name">${o.name}</span><span class="swap-out" aria-hidden="true">${T.replaceOut}</span><span class="d-n">×${n}</span></button>`);
    list.append(li);
  }
  node.querySelector('[data-no]').onclick = () => inspectCollection(id, 'add');
  list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-out]');
    if (!b) return;
    const out = b.dataset.out, r = D.replaceCard(Ed.deck, out, id);
    if (!r.ok) { toast(addReason(r.reason) || T.deckInvalid); inspectCollection(id, 'add'); return; }
    deckChanged([out, id]);
    toast(T.replaced(CARDS[out].name, def.name));
    inspectCollection(id, 'close');
    const pips = document.querySelector('#sheet .pips.big');
    if (pips) { ctx.pulse(pips, 'bump', 340); ctx.fx.ripple(mid(pips), def.crew, { top: true }); ctx.fx.emit(mid(pips), def.crew, { count: 8, spread: 30, ms: 260, mode: 'up', top: true }); }
  });
  openSheet(node, { cls: 'narrow', label: T.replaceCard });
}

function inspectCollection(id, focus = 'add') {
  const def = CARDS[id], n = Ed.deck.cards[id] || 0, can = D.canAdd(Ed.deck, id), k = edKeeper();
  const crew = def.crew === 'common' ? T.common : `${def.crew === 'kiln' ? 'Kiln' : 'Tide'} crew`;
  const node = h('div', 'inspect');
  const big = makeCard(def);
  big.classList.add('full', 'big');
  node.append(big);
  const swap = !can.ok && can.reason === 'full' && D.canReplace(Ed.deck, id).ok;
  const addFocus = (can.ok || swap) && focus === 'add', subFocus = !addFocus && n > 0 && focus !== 'close';
  const side = h('div', 'i-side', `<p class="i-type">${def.type === 'minion' ? T.minion : T.spell} · ${crew}</p>
    <ul class="gloss">${glossary(def)}</ul>
    <p class="copies"><span class="pips big"><i class="${n >= 1 ? 'on' : ''}"></i><i class="${n >= 2 ? 'on' : ''}"></i></span> ${T.inDeck(n)} <small>· ${T.deckCount(D.countCards(Ed.deck))}</small></p>
    ${can.ok ? '' : `<p class="why">${can.reason === 'crew' ? T.crewLocked(k, otherKeeper(k.id).crewName) : ADD_REASONS[can.reason]}</p>`}
    <div class="btn-row"><button type="button" class="btn" data-close ${addFocus || subFocus ? '' : 'data-focus'}>${T.close}</button><button type="button" class="btn" data-sub ${n ? '' : 'disabled'} ${subFocus ? 'data-focus' : ''}>− ${T.remove}</button>${swap ? `<button type="button" class="btn primary" data-swap ${addFocus ? 'data-focus' : ''}>⇄ ${T.replaceCard}</button>` : `<button type="button" class="btn primary" data-add ${can.ok ? '' : 'disabled'} ${addFocus ? 'data-focus' : ''}>+ ${T.add}</button>`}</div>`);
  node.append(side);
  side.querySelector('[data-close]').onclick = closeSheet;
  // the sheet is rebuilt after each change, so the particles start from where the button was
  const again = (how, ok) => { inspectCollection(id, how); if (!ok) return; const pips = document.querySelector('#sheet .pips.big'); if (pips) ctx.pulse(pips, 'bump', 340); };
  if (swap) side.querySelector('[data-swap]').onclick = () => replaceSheet(id);
  else side.querySelector('[data-add]').onclick = (e) => again('add', tryAdd(id, e.currentTarget, true));
  side.querySelector('[data-sub]').onclick = (e) => again('sub', tryRemove(id, e.currentTarget, true));
  openSheet(node, { label: def.name });
}

function saveDeck() {
  const l = lib();
  const wasSelected = !!Ed.deck.id && l.selection.deck === Ed.deck.id;
  const saved = l.put(Ed.deck);
  Ed.deck = D.copyDeck(saved);
  Ed.base = D.copyDeck(saved);
  Ed.isNew = false; Ed.fromPreset = false;
  const p = D.deckProblems(saved);
  toast(wasSelected && l.selection.deck !== saved.id ? T.deselected : p.valid ? T.savedToast(saved.name) : T.savedDraftToast(saved.name, p.missing));
  afterWrite();
  renderHead(); renderPanel();
  ctx.renderHome();
}
function leaveEditor(then) {
  if (!dirty()) { then(); return; }
  confirmSheet(T.discardAsk, T.discard, then, { no: T.keepEditing });
}
function changeKeeper() {
  keeperSheet(T.changeKeeper, Ed.deck.keeper, (keeper) => {
    if (keeper === Ed.deck.keeper) { closeSheet(); return; }
    const lost = D.invalidatedBy(Ed.deck, keeper), nk = KEEPERS[keeper];
    const apply = () => {
      for (const [id] of lost) delete Ed.deck.cards[id];
      Ed.deck.keeper = keeper;
      Ed.f.source = [];
      closeSheet();
      renderEditor();
    };
    if (!lost.length) { apply(); return; }
    const total = lost.reduce((n, [, c]) => n + c, 0);
    const n = h('div', 'confirm', `<h2>${T.changeKeeper}</h2><p>${T.keeperLoses(total, edKeeper().crewName)}</p><ul class="lost">${lost.map(([id, c]) => `<li><span class="d-cost">${CARDS[id].cost}</span>${CARDS[id].name} <b>×${c}</b></li>`).join('')}</ul><div class="btn-row"><button type="button" class="btn" data-no data-focus>${T.cancel}</button><button type="button" class="btn danger" data-yes>${T.keeperSwitch(nk.name)}</button></div>`);
    n.querySelector('[data-no]').onclick = closeSheet;
    n.querySelector('[data-yes]').onclick = apply;
    openSheet(n, { cls: 'narrow', label: T.changeKeeper });
  });
}
function setDrawer(open) {
  Ed.drawer = open;
  renderPanel();
}
/** Escape on the editor: close the deck drawer first. Returns true when handled. */
export function deckEscape() {
  if (document.body.dataset.screen === 'editor' && Ed.drawer && !sheetOpen()) { setDrawer(false); $('ed-handle').focus({ preventScroll: true }); return true; }
  return false;
}
/** Test hook and Edit Deck entry: is there unsaved work? */
export const editorDirty = dirty;

function clearFilter(group, val) {
  if (group === 'all') { Ed.f = emptyFilters(); $('ed-search').value = ''; } else if (group === 'q') { Ed.f.q = ''; $('ed-search').value = ''; } else {
    const v = group === 'mana' ? +val : val;
    Ed.f[group] = Ed.f[group].filter((x) => x !== v);
  }
  syncFilterBar(); renderGrid();
}

function wire() {
  $('decks-back').onclick = () => ctx.goHome();
  $('decks-new').onclick = newDeck;
  for (const id of ['shelf', 'recipes']) $(id).addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (b) shelfAction(b.dataset.a, b.closest('[data-deck]').dataset.deck);
  });
  $('ed-back').onclick = () => leaveEditor(openDecks);
  $('ed-name').onclick = () => renameSheet(Ed.deck.name, (name) => { Ed.deck.name = name; renderHead(); });
  $('ed-save').onclick = saveDeck;
  $('ed-search').addEventListener('input', (e) => { Ed.f.q = e.target.value; renderGrid(); });
  $('ed-ftoggle').onclick = () => { Ed.panel = !Ed.panel; syncFilterBar(); };
  $('ed-chips').addEventListener('click', (e) => {
    const b = e.target.closest('.fchip');
    if (!b) return;
    const g = b.dataset.group, v = g === 'mana' ? +b.dataset.val : b.dataset.val;
    Ed.f[g] = Ed.f[g].includes(v) ? Ed.f[g].filter((x) => x !== v) : [...Ed.f[g], v];
    syncFilterBar(); renderGrid();
  });
  $('ed-active').addEventListener('click', (e) => { const b = e.target.closest('[data-clear]'); if (b) clearFilter(b.dataset.clear, b.dataset.val); });
  $('ed-grid').addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    if (add) { tryAdd(add.dataset.add, add); return; }
    const clear = e.target.closest('[data-clear]');
    if (clear) { clearFilter('all'); return; }
    const open = e.target.closest('[data-open]');
    if (open) inspectCollection(open.dataset.open);
  });
  $('ed-rows').addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]'), sub = e.target.closest('[data-sub]'), open = e.target.closest('[data-open]');
    const id = (add || sub || open || {}).dataset;
    if (!id) return;
    const key = add ? 'add' : sub ? 'sub' : 'open';
    const card = add ? id.add : sub ? id.sub : id.open;
    if (key === 'open') { inspectCollection(card, 'close'); return; }
    if (key === 'add') tryAdd(card, add); else tryRemove(card, sub);
    // keep keyboard focus on the same control after the list is rebuilt
    const again = $('ed-rows').querySelector(`[data-${key}="${card}"]`) || $('ed-rows').querySelector('button') || $('ed-handle');
    again.focus({ preventScroll: true });
  });
  $('ed-advice-body').addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (b) inspectCollection(b.dataset.open); });
  $('ed-handle').onclick = () => setDrawer(!Ed.drawer);
  $('ed-scrim').onclick = () => setDrawer(false);
  $('ed-keeper').onclick = changeKeeper;
  $('ed-play').onclick = () => {
    const p = D.deckProblems(Ed.deck);
    if (!p.valid) { toast(statusLine(p)[1]); return; }
    if (Ed.isNew || dirty()) saveDeck();
    lib().select(Ed.deck.id); afterWrite(); ctx.renderHome();
    setDrawer(false);
    openMatchup();
  };
}

export function initDeckUi(c) { ctx = c; wire(); }
/** Open the editor for the deck in play (result sheet, Edit Deck). */
export function editSelected() { openEditor(lib().playerDeck()); }
