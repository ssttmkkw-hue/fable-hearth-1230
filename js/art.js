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
<defs><linearGradient id="kp-iva" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a0d1c"/><stop offset=".55" stop-color="#8f2f26"/><stop offset="1" stop-color="#ffab45"/></linearGradient>
<radialGradient id="kh-iva"><stop offset="0" stop-color="#fff0b8" stop-opacity=".95"/><stop offset=".45" stop-color="#ff9d2e" stop-opacity=".5"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
<linearGradient id="kc-iva" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset=".5" stop-color="#e2a23c"/><stop offset="1" stop-color="#9a6216"/></linearGradient>
<linearGradient id="kv-iva" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6c9"/><stop offset=".5" stop-color="#ffb02e"/><stop offset="1" stop-color="#e2541c"/></linearGradient></defs>
<rect width="100" height="100" fill="url(#kp-iva)"/>
<path d="M0 70Q14 52 22 70V100H0zM78 70Q88 50 100 68V100H78z" fill="#1c0812" opacity=".7"/>
<rect x="6" y="46" width="7" height="30" rx="2" fill="#1c0812" opacity=".8"/><rect x="87" y="42" width="7" height="34" rx="2" fill="#1c0812" opacity=".8"/>
<circle cx="50" cy="84" r="50" fill="url(#kh-iva)"/>
<g fill="#fff0b8"><circle cx="16" cy="30" r="1.3"/><circle cx="84" cy="24" r="1.1"/><circle cx="90" cy="38" r=".9"/><circle cx="9" cy="42" r=".9"/></g>
<path d="M8 100Q10 76 34 70L50 78L66 70Q90 76 92 100z" fill="#21101c"/>
<path d="M30 71Q50 86 70 71L72 79Q50 94 28 79z" fill="url(#kc-iva)" stroke="#6a4010" stroke-width="1"/>
<circle cx="50" cy="86" r="3" fill="#fff0b8"/>
<path d="M31 62Q26 32 50 30Q74 32 69 62Q62 76 50 76Q38 76 31 62z" fill="#3a1820"/>
<path d="M27 36L16 2L27 15L31 6L37 22L44 12L50 26L56 12L63 22L69 6L73 15L84 2L73 36Q50 27 27 36z" fill="url(#kc-iva)" stroke="#6a4010" stroke-width="1.4" stroke-linejoin="round"/>
<path d="M27 36Q50 27 73 36L72 41Q50 33 28 41z" fill="#8a5614"/>
<circle cx="50" cy="33" r="2.6" fill="#ff5a2e" stroke="#fff0b8" stroke-width=".8"/>
<path d="M28 44H72Q75 55 69 60H31Q25 55 28 44z" fill="#1a0a10" stroke="#e2a23c" stroke-width="1.6"/>
<path d="M32 47.500H68Q70 53 66.500 56.500H33.500Q30 53 32 47.500z" fill="url(#kv-iva)"/>
<path d="M35 50H65" stroke="#fffbe0" stroke-width="1.8" stroke-linecap="round"/>
<circle cx="27" cy="52" r="3" fill="#e2a23c" stroke="#6a4010"/><circle cx="73" cy="52" r="3" fill="#e2a23c" stroke="#6a4010"/>
</svg>`;
  }
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
<defs><linearGradient id="kp-oru" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#081c33"/><stop offset=".6" stop-color="#1a6b80"/><stop offset="1" stop-color="#9be8d8"/></linearGradient>
<radialGradient id="kh-oru"><stop offset="0" stop-color="#eafff6" stop-opacity=".8"/><stop offset="1" stop-color="#9be8d8" stop-opacity="0"/></radialGradient>
<linearGradient id="kd-oru" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2fffb" stop-opacity=".78"/><stop offset=".6" stop-color="#9fe9dc" stop-opacity=".42"/><stop offset="1" stop-color="#5fc9c0" stop-opacity=".3"/></linearGradient></defs>
<rect width="100" height="100" fill="url(#kp-oru)"/>
<circle cx="50" cy="92" r="46" fill="url(#kh-oru)"/>
<path d="M0 78Q20 66 40 76T100 72V100H0z" fill="#06202e" opacity=".5"/>
<g stroke="#d6fff6" stroke-width="1.5" stroke-linecap="round" opacity=".6"><path d="M12 4l-3 11M27 0l-3 9M86 3l-3 11M71 0l-2 7M94 26l-3 10M5 30l-3 10M90 52l-2 8M8 58l-2 8"/></g>
<path d="M12 100Q14 76 36 71L50 80L64 71Q86 76 88 100z" fill="#06202e"/>
<path d="M36 71L50 80L64 71L62 78L50 88L38 78z" fill="#2f9d98"/>
<path d="M50 84q4 5 4 8a4 4 0 01-8 0q0-3 4-8z" fill="#c9fff4"/>
<path d="M33 70Q28 42 50 40Q72 42 67 70Q59 79 50 79Q41 79 33 70z" fill="#0d3040"/>
<ellipse cx="42.500" cy="58" rx="3.200" ry="2.400" fill="#d6fff6"/><ellipse cx="57.500" cy="58" rx="3.200" ry="2.400" fill="#d6fff6"/>
<path d="M1 60Q4 14 50 11Q96 14 99 60Q76 45 50 47Q24 45 1 60z" fill="url(#kd-oru)" stroke="#f2fffb" stroke-width="2" stroke-linejoin="round"/>
<path d="M50 11V47M28 16Q22 34 20 50M72 16Q78 34 80 50" stroke="#f2fffb" stroke-width="1" opacity=".55" fill="none"/>
<path d="M14 42Q24 22 46 17" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" opacity=".85"/>
<g fill="#eafff6"><path d="M3 60q2.500 4 2.500 6a2.500 2.500 0 01-5 0q0-2 2.500-6z"/><path d="M97 60q2.500 4 2.500 6a2.500 2.500 0 01-5 0q0-2 2.500-6z"/><path d="M22 52q2 3.500 2 5a2 2 0 01-4 0q0-1.500 2-5z"/><path d="M79 52q2 3.500 2 5a2 2 0 01-4 0q0-1.500 2-5z"/></g>
</svg>`;
}

export const ICON = {
  guard: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 3v6c0 5-3.4 9-8 11-4.600-2-8-6-8-11V5z" fill="currentColor"/></svg>',
  shell: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="5 3"/></svg>',
  surge: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h11l-4-5h4l6 5-6 5h-4l4-5z" fill="currentColor"/></svg>',
  rivet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2q7 8 4 14-2 4-4 6-2-2-4-6-3-6 4-14z" fill="currentColor"/></svg>',
  rain: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3q7 9 7 13a7 7 0 01-14 0q0-4 7-13z" fill="currentColor"/></svg>',
};
