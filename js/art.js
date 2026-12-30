// Original procedural SVG illustrations. Every shape here is hand-authored for this project.
// Each card gets a dusk sky in its crew palette, a focal light and a silhouette with rim light.

const PAL = {
  common: { top: '#2a2357', mid: '#7a4f86', low: '#f0b27a', sun: '#ffe7b0', ink: '#171433', rim: '#ffd9a0', cloud: '#b98aa8' },
  kiln: { top: '#3a1220', mid: '#a8392c', low: '#ffb347', sun: '#fff0b8', ink: '#200a12', rim: '#ffb86b', cloud: '#d9663c' },
  tide: { top: '#0c2740', mid: '#1f7a8c', low: '#9be8d8', sun: '#eafff6', ink: '#06202e', rim: '#a8fff0', cloud: '#4fb3b0' },
};

// Silhouettes in a 100x100 box. fill/stroke use currentColor.
const S = 'stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round"';
const MOTIF = {
  mouse: `<ellipse cx="46" cy="68" rx="24" ry="15"/><circle cx="70" cy="58" r="11"/><circle cx="64" cy="46" r="7"/><circle cx="77" cy="48" r="6"/><path d="M82 60l8 3-8 3z"/><path ${S} stroke-width="3" d="M24 72Q6 70 10 50Q12 42 20 44"/>`,
  bird: `<ellipse cx="50" cy="60" rx="17" ry="11" transform="rotate(-12 50 60)"/><path d="M46 58Q32 26 8 30Q28 42 40 64z"/><path d="M54 56Q66 22 92 24Q74 40 62 62z"/><circle cx="66" cy="50" r="7"/><path d="M71 48l11 3-11 4z"/><path d="M36 62L16 74l20-4z"/>`,
  bug: `<ellipse cx="50" cy="62" rx="21" ry="17"/><circle cx="50" cy="40" r="9"/><path ${S} stroke-width="3" d="M30 56L16 48M29 66L13 68M33 76L20 86M70 56l14-8M71 66l16 2M67 76l13 10M46 32Q42 20 34 18M54 32q4-12 12-14M50 46V79"/>`,
  beast: `<rect x="20" y="46" width="52" height="24" rx="12"/><circle cx="76" cy="46" r="12"/><path d="M70 36l-4-14 12 9zM82 36l8-12 2 15z"/><rect x="24" y="64" width="9" height="22" rx="4"/><rect x="40" y="64" width="9" height="22" rx="4"/><rect x="58" y="64" width="9" height="22" rx="4"/><path ${S} stroke-width="4" d="M21 54Q10 52 10 40"/>`,
  whale: `<path d="M14 60Q30 30 62 36Q86 40 92 58Q72 80 40 76Q24 74 14 60z"/><path d="M16 60L2 46l6 16-6 14z"/><path ${S} stroke-width="3" d="M66 32Q64 20 56 16M68 32q4-12 14-14"/>`,
  figure: `<circle cx="48" cy="34" r="10"/><path d="M48 42Q30 50 26 88H70Q66 50 48 42z"/><path d="M36 30Q48 14 60 30z"/><path ${S} stroke-width="3" d="M62 56L76 52V66"/>`,
  drake: `<path d="M50 52L6 24Q20 54 38 64z"/><path d="M50 52L94 24Q80 54 62 64z"/><ellipse cx="50" cy="62" rx="10" ry="19"/><circle cx="50" cy="38" r="8"/><path d="M44 32l-5-10 9 5zM56 32l5-10-9 5z"/><path ${S} stroke-width="4" d="M50 80Q52 92 62 90"/>`,
  tower: `<path d="M41 36H59L63 78H37z"/><path d="M36 36H64L58 26H42z"/><path ${S} stroke-width="4" d="M40 78L30 92M60 78l10 14M50 78V90"/><path d="M44 18h12l-6-9z"/>`,
  ship: `<path d="M14 64H86L74 82H26z"/><path d="M52 24Q80 42 54 60z"/><path d="M47 30Q26 46 47 60z"/><path ${S} stroke-width="3" d="M50 64V20M50 20l10 3"/>`,
  cap: `<path d="M18 56Q50 8 82 56z"/><rect x="41" y="54" width="18" height="26" rx="7"/><path ${S} stroke-width="4" d="M44 80l-6 10M56 80l6 10"/>`,
  lantern: `<path d="M34 46H66L60 82H40z"/><path ${S} stroke-width="4" d="M36 46Q50 14 64 46"/><rect x="38" y="80" width="24" height="6" rx="3"/>`,
  wick: `<path d="M50 22Q74 54 50 84Q26 54 50 22z"/>`,
  bell: `<path d="M28 72Q30 32 50 28Q70 32 72 72z"/><circle cx="50" cy="78" r="6"/><path ${S} stroke-width="4" d="M44 26Q50 14 56 26"/>`,
  tool: `<rect x="14" y="46" width="72" height="9" rx="4" transform="rotate(-38 50 50)"/><rect x="14" y="46" width="72" height="9" rx="4" transform="rotate(38 50 50)"/><circle cx="50" cy="50" r="7"/>`,
  bolt: `<path d="M58 8L26 54H46L38 92L76 40H54z"/>`,
  flame: `<path d="M50 10Q84 48 68 76Q58 92 50 92Q42 92 32 76Q16 48 40 34Q40 50 48 50Q44 30 50 10z"/>`,
  wave: `<path d="M2 72Q26 24 58 40Q76 50 64 64Q82 54 98 70V100H2z"/>`,
  wind: `<path ${S} stroke-width="6" d="M10 38H60Q76 38 74 26Q72 16 62 20M10 56H78Q92 56 90 68Q88 78 78 74M10 74H48Q60 74 58 84"/>`,
  lens: `<circle cx="46" cy="44" r="24" ${S} stroke-width="7"/><path ${S} stroke-width="8" d="M64 62L84 84"/>`,
  banner: `<path d="M30 16Q52 26 78 16Q70 34 78 50Q52 42 30 50z"/><path ${S} stroke-width="5" d="M28 12V90"/>`,
};

const glowInside = {
  wick: (p) => `<circle cx="43" cy="52" r="3.5" fill="${p.sun}"/><circle cx="57" cy="52" r="3.5" fill="${p.sun}"/>`,
  lantern: (p) => `<path d="M42 52H58L55 76H45z" fill="${p.sun}" opacity=".9"/>`,
  tower: (p) => `<circle cx="50" cy="31" r="4" fill="${p.sun}"/>`,
  figure: (p) => `<circle cx="76" cy="68" r="5" fill="${p.sun}"/>`,
  flame: (p) => `<path d="M50 50Q62 66 54 80Q50 86 46 80Q38 66 50 50z" fill="${p.sun}"/>`,
  bell: (p) => `<path d="M38 60Q40 42 48 38" stroke="${p.sun}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  lens: (p) => `<circle cx="46" cy="44" r="20" fill="${p.sun}" opacity=".35"/>`,
  whale: (p) => `<circle cx="76" cy="52" r="2.5" fill="${p.sun}"/>`,
  ship: (p) => `<circle cx="50" cy="70" r="3" fill="${p.sun}"/><circle cx="36" cy="70" r="3" fill="${p.sun}"/><circle cx="64" cy="70" r="3" fill="${p.sun}"/>`,
};

export function sceneSvg(crew, motif, v = 0, cls = '') {
  const p = PAL[crew] || PAL.common;
  const sx = 18 + ((v * 37) % 64), sy = 20 + ((v * 13) % 20);
  const gid = `sky-${crew}`, hid = `halo-${crew}`;
  const shape = MOTIF[motif] || MOTIF.wick;
  return `<svg class="${cls}" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.top}"/><stop offset=".6" stop-color="${p.mid}"/><stop offset="1" stop-color="${p.low}"/></linearGradient>
<radialGradient id="${hid}"><stop offset="0" stop-color="${p.sun}"/><stop offset=".25" stop-color="${p.sun}" stop-opacity=".55"/><stop offset="1" stop-color="${p.sun}" stop-opacity="0"/></radialGradient></defs>
<rect width="100" height="100" fill="url(#${gid})"/>
<circle cx="${sx}" cy="${sy}" r="34" fill="url(#${hid})"/><circle cx="${sx}" cy="${sy}" r="6" fill="${p.sun}"/>
<g fill="${p.cloud}" opacity=".5"><ellipse cx="${(v * 23) % 100}" cy="${40 + (v % 3) * 6}" rx="34" ry="5"/><ellipse cx="${(v * 51 + 40) % 100}" cy="${24 + (v % 4) * 4}" rx="22" ry="3.5"/></g>
<path d="M0 ${86 - (v % 3) * 2}Q30 ${78 + (v % 5)} 55 86T100 82V100H0z" fill="${p.ink}" opacity=".55"/>
<g style="color:${p.rim}" fill="currentColor" transform="translate(-1.6 -1.4)" opacity=".9">${shape}</g>
<g style="color:${p.ink}" fill="currentColor">${shape}</g>
${glowInside[motif] ? glowInside[motif](p) : ''}
</svg>`;
}

export function cardArt(def, cls = '') {
  const [motif, v] = def.art || ['wick', 0];
  return sceneSvg(def.crew, motif, v, cls);
}

/** Keeper portraits: Iva has a forked brass crown and furnace visor, Oru a broad translucent rain hood. */
export function keeperArt(id) {
  if (id === 'iva') {
    return `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
<defs><linearGradient id="kp-iva" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a1220"/><stop offset=".65" stop-color="#b8442e"/><stop offset="1" stop-color="#ffb347"/></linearGradient>
<radialGradient id="kh-iva"><stop offset="0" stop-color="#fff0b8" stop-opacity=".9"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient></defs>
<rect width="100" height="100" fill="url(#kp-iva)"/><circle cx="50" cy="78" r="46" fill="url(#kh-iva)"/>
<path d="M12 100Q14 70 36 66H64Q86 70 88 100z" fill="#1c0a12"/>
<path d="M30 66Q24 30 50 28Q76 30 70 66Q60 76 50 76Q40 76 30 66z" fill="#2a0f18"/>
<path d="M28 34L22 4L36 22L42 14L50 26L58 14L64 22L78 4L72 34Q50 26 28 34z" fill="#e2a23c" stroke="#7a4a12" stroke-width="1.5"/>
<path d="M30 44H70Q72 54 68 58H32Q28 54 30 44z" fill="#ff9d2e"/><path d="M33 47H67" stroke="#fff3c4" stroke-width="2.5" stroke-linecap="round"/>
<path d="M30 44H70" stroke="#7a4a12" stroke-width="3"/>
</svg>`;
  }
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
<defs><linearGradient id="kp-oru" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c2740"/><stop offset=".65" stop-color="#1f7a8c"/><stop offset="1" stop-color="#9be8d8"/></linearGradient></defs>
<rect width="100" height="100" fill="url(#kp-oru)"/>
<g stroke="#c9fff4" stroke-width="1.6" stroke-linecap="round" opacity=".55"><path d="M14 8l-3 10M30 2l-3 10M84 6l-3 10M70 0l-3 9M92 28l-3 10M8 34l-3 10"/></g>
<path d="M16 100Q18 74 38 70H62Q82 74 84 100z" fill="#06202e"/>
<path d="M34 70Q30 44 50 42Q70 44 66 70Q58 78 50 78Q42 78 34 70z" fill="#0b2c3c"/>
<circle cx="43" cy="58" r="2.6" fill="#c9fff4"/><circle cx="57" cy="58" r="2.6" fill="#c9fff4"/>
<path d="M2 56Q8 16 50 14Q92 16 98 56Q74 44 50 46Q26 44 2 56z" fill="#bff5ea" fill-opacity=".5" stroke="#eafff8" stroke-width="2"/>
<path d="M18 40Q30 22 50 20" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".8"/>
</svg>`;
}

export const ICON = {
  guard: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 3v6c0 5-3.4 9-8 11-4.600-2-8-6-8-11V5z" fill="currentColor"/></svg>',
  shell: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="5 3"/></svg>',
  surge: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h11l-4-5h4l6 5-6 5h-4l4-5z" fill="currentColor"/></svg>',
  rivet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2q7 8 4 14-2 4-4 6-2-2-4-6-3-6 4-14z" fill="currentColor"/></svg>',
  rain: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3q7 9 7 13a7 7 0 01-14 0q0-4 7-13z" fill="currentColor"/></svg>',
};
