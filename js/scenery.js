// Board scenery: original inline SVG ornaments for the weather-station deck.
// Each keeper's corner carries their crew's instrument: a breathing kiln vent for Kiln,
// a rain gauge that slowly fills for Tide. A glass inset on the other side shows the cloud sea.
// Purely decorative: aria-hidden, no pointer events, kept clear of stats.

// Moving parts are plain elements animated with opacity and transform only, so the ambient
// motion runs on the compositor; the SVG on top is static.
const vent = `<i class="scn-coal"></i><i class="scn-glow"></i><i class="scn-ember e1"></i><i class="scn-ember e2"></i>
<svg class="scn-svg" viewBox="0 0 60 80" focusable="false">
<defs><linearGradient id="scn-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe2a0"/><stop offset=".5" stop-color="#c98f2e"/><stop offset="1" stop-color="#6b4a14"/></linearGradient></defs>
<path d="M22 10h16v10H22z" fill="#3a2410" stroke="url(#scn-brass)" stroke-width="2"/>
<path d="M8 22Q30 12 52 22V70Q30 78 8 70z" fill="none" stroke="url(#scn-brass)" stroke-width="3" stroke-linejoin="round"/>
<g stroke="#2a1608" stroke-width="5" stroke-linecap="round"><path d="M12 33Q30 27 48 33M12 43Q30 37 48 43M12 53Q30 47 48 53M12 63Q30 57 48 63"/></g>
<g stroke="url(#scn-brass)" stroke-width="1.400" stroke-linecap="round" opacity=".9"><path d="M12 30.500Q30 24.500 48 30.500M12 40.500Q30 34.500 48 40.500M12 50.500Q30 44.500 48 50.500M12 60.500Q30 54.500 48 60.500"/></g>
<g fill="url(#scn-brass)"><circle cx="11" cy="24" r="2.200"/><circle cx="49" cy="24" r="2.200"/><circle cx="11" cy="69" r="2.200"/><circle cx="49" cy="69" r="2.200"/></g>
</svg>`;

const gauge = `<i class="scn-tube"><i class="scn-level"></i></i><i class="scn-drip"></i>
<svg class="scn-svg" viewBox="0 0 60 80" focusable="false">
<defs><linearGradient id="scn-brass-t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe2a0"/><stop offset=".5" stop-color="#c98f2e"/><stop offset="1" stop-color="#6b4a14"/></linearGradient></defs>
<path d="M12 6Q30 -2 48 6L40 13H20z" fill="url(#scn-brass-t)" stroke="#6b4a14" stroke-width="1"/>
<rect x="21" y="14" width="18" height="54" rx="9" fill="none" stroke="url(#scn-brass-t)" stroke-width="2.600"/>
<path d="M25 20V60" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".35"/>
<g stroke="#ffe2a0" stroke-width="1.500" stroke-linecap="round"><path d="M43 22h7M43 32h4M43 42h7M43 52h4M43 62h7"/></g>
<rect x="15" y="68" width="30" height="7" rx="3" fill="url(#scn-brass-t)" stroke="#6b4a14" stroke-width="1"/>
</svg>`;

const inset = `<span class="scn-glass"><i class="scn-cloud a"></i><i class="scn-cloud b"></i><i class="scn-cloud c"></i><i class="scn-star"></i></span>`;

/** Ornaments for one keeper's zone. */
export function sceneryHtml(crew) {
  const tool = crew === 'tide' ? gauge : vent;
  return `<span class="scn scn-tool scn-${crew === 'tide' ? 'gauge' : 'vent'}" aria-hidden="true">${tool}</span><span class="scn scn-inset" aria-hidden="true">${inset}</span>`;
}

export function soundIcon(muted) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z" fill="currentColor"/>${muted
    ? '<path d="M15.500 9.500l5 5M20.500 9.500l-5 5" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>'
    : '<path d="M15.200 9a4.200 4.200 0 010 6M17.800 6.500a7.800 7.800 0 010 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'}</svg>`;
}
