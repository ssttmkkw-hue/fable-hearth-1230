// Shared DOM helpers, card rendering, sheets and toasts for every screen.
import { KEYWORDS } from './cards.js';
import { BUCKETS } from './decks.js';
import { T } from './strings.js';
import { cardArt } from './art.js';

export const $ = (id) => document.getElementById(id);
export const h = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};
/** Escape player-authored text (deck names) before it goes into markup. */
export const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- card rendering ----------
export const rulesHtml = (def) => (def.text || '').replace(/\b(Guard|Surge|Shell|Arrival|Last Light|Salvage|Slipstream|Flotilla|Resound|Vigil|Grit|Sortie)\b/g, '<b>$1</b>');
export function cardInner(def, stats) {
  const a = stats ? stats.atk : def.atk, hp = stats ? stats.hp : def.hp;
  const cls = (now, base, hurt) => (hurt ? 'hurt' : now > base ? 'up' : '');
  return `<span class="c-art">${cardArt(def)}</span><span class="c-cost">${def.cost}</span>`
    + `<span class="c-name">${def.name}</span><span class="c-rules"><span>${rulesHtml(def)}</span></span>`
    + (def.type === 'minion'
      ? `<span class="c-atk ${cls(a, def.atk)}">${a}</span><span class="c-hp ${cls(hp, def.hp, stats && stats.hp < stats.maxHp)}">${hp}</span>`
      : '');
}
export function makeCard(def, tag = 'div', stats) {
  const el = h(tag, `card crew-${def.crew} type-${def.type}`, cardInner(def, stats));
  if (tag === 'button') el.type = 'button';
  return el;
}
export function cardLabel(def) {
  return `${def.name}, ${def.cost} mana ${def.type === 'minion' ? `${def.atk}/${def.hp} minion` : 'spell'}. ${def.text}`;
}
export function glossary(def, m) {
  const keys = new Set(def.kw);
  if (m) for (const k of ['guard', 'shell', 'surge']) if (m[k]) keys.add(k); else keys.delete(k);
  if (def.arrival) keys.add('arrival');
  if (def.lastLight) keys.add('lastLight');
  if (def.salvage) keys.add('salvage');
  if (def.slipstream) keys.add('slipstream');
  if (def.flotilla) keys.add('flotilla');
  if (def.resound) keys.add('resound');
  if (def.vigil) keys.add('vigil');
  if (def.grit) keys.add('grit');
  if (def.sortie) keys.add('sortie');
  if (/Wickling/.test(def.text)) keys.add('wick');
  return [...keys].map((k) => (k === 'wick'
    ? '<li><b>Wickling</b> A 1/1 minion with no abilities.</li>'
    : `<li><b>${KEYWORDS[k].name}</b> ${KEYWORDS[k].text}</li>`)).join('');
}

/** Mana histogram in the eight buckets 0..7+. `hist` comes from decks.histogram(). */
export function curveHtml(hist, cls = '') {
  const max = Math.max(4, ...hist.buckets);
  const label = `${T.curve}: ` + hist.buckets.map((n, i) => `${n} at ${BUCKETS[i]}`).join(', ');
  return `<span class="curve ${cls}" role="img" aria-label="${label}">`
    + hist.buckets.map((n, i) => `<span class="cbar${n ? '' : ' nil'}" style="--v:${(n / max).toFixed(3)}"><b>${n}</b><i></i><em>${BUCKETS[i]}</em></span>`).join('')
    + '</span>';
}

// ---------- sheets ----------
let sheetDismiss = null, returnFocus = null;
export function openSheet(node, { dismiss = true, cls = '', label = '', onDismiss = null } = {}) {
  const sheet = $('sheet');
  // Remember where focus was so keyboard players land back on the same control.
  if ($('overlay').hidden) returnFocus = document.activeElement;
  sheet.className = 'sheet ' + cls;
  sheet.replaceChildren(node);
  sheet.setAttribute('aria-label', label);
  sheet.scrollTop = 0;
  $('overlay').hidden = false;
  sheetDismiss = dismiss ? (onDismiss || closeSheet) : null;
  const f = sheet.querySelector('[data-focus]') || sheet;
  f.focus({ preventScroll: true });
}
export function closeSheet() {
  const was = !$('overlay').hidden;
  $('overlay').hidden = true; $('sheet').replaceChildren(); sheetDismiss = null;
  if (was && returnFocus && returnFocus.isConnected && returnFocus !== document.body) returnFocus.focus({ preventScroll: true });
  returnFocus = null;
}
export const sheetOpen = () => !$('overlay').hidden;
/** Escape or a tap on the backdrop. Returns true when a sheet was showing. */
export function dismissSheet() {
  if (!sheetOpen()) return false;
  if (sheetDismiss) sheetDismiss();
  return true;
}
$('overlay').addEventListener('click', (e) => { if (e.target === $('overlay')) dismissSheet(); });

export function confirmSheet(text, yes, onYes, { no = T.no, onNo = null } = {}) {
  const n = h('div', 'confirm', `<p></p><div class="btn-row"><button class="btn" data-no data-focus></button><button class="btn danger" data-yes></button></div>`);
  n.querySelector('p').textContent = text;
  n.querySelector('[data-no]').textContent = no;
  n.querySelector('[data-yes]').textContent = yes;
  const back = () => { closeSheet(); if (onNo) onNo(); };
  n.querySelector('[data-no]').onclick = back;
  n.querySelector('[data-yes]').onclick = () => { closeSheet(); onYes(); };
  openSheet(n, { cls: 'narrow', label: text, onDismiss: back });
}

let toastTimer = 0;
export function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

/** One screen at a time: home, decks, editor or battle. */
export function showScreen(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  document.body.dataset.screen = id;
}
