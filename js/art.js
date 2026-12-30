// Original procedural SVG illustrations. Every shape here is hand-authored for this project.
// Each card has its own subject (keyed by card ID) over a dusk backdrop in its crew palette:
// sky and focal light, a mid plane (cloud sea, harbor, kiln stacks, rain, deep water, stars)
// and a rim-lit foreground silhouette with lit details.

const PAL = {
  common: { top: '#2a2357', mid: '#7a4f86', low: '#f0b27a', sun: '#ffe7b0', ink: '#171433', rim: '#ffd9a0', cloud: '#b98aa8', hi: '#5d4a8c', acc: '#f08a5d' },
  kiln: { top: '#3a1220', mid: '#a8392c', low: '#ffb347', sun: '#fff0b8', ink: '#200a12', rim: '#ffb86b', cloud: '#d9663c', hi: '#7c2b26', acc: '#ff6a2e' },
  tide: { top: '#0c2740', mid: '#1f7a8c', low: '#9be8d8', sun: '#eafff6', ink: '#06202e', rim: '#a8fff0', cloud: '#4fb3b0', hi: '#1c6278', acc: '#4fd8cc' },
};

// Mid planes behind the subject. p = palette.
const PLANE = {
  sea: (p) => `<g fill="${p.cloud}" opacity=".5"><ellipse cx="22" cy="46" rx="34" ry="5"/><ellipse cx="78" cy="30" rx="24" ry="3.5"/><ellipse cx="70" cy="62" rx="40" ry="6"/></g><path d="M0 84Q30 76 55 84T100 80V100H0z" fill="${p.ink}" opacity=".55"/>`,
  harbor: (p) => `<g fill="${p.ink}" opacity=".45"><path d="M0 70H8V56H14V70H26V60L32 52L38 60V70H58V62H66V48H70V70H84V58H92V70H100V100H0z"/></g><g fill="${p.sun}" opacity=".8"><rect x="9" y="60" width="3" height="3"/><rect x="30" y="62" width="3" height="3"/><rect x="87" y="62" width="3" height="3"/></g><path d="M0 86Q40 80 100 86V100H0z" fill="${p.ink}" opacity=".6"/>`,
  stacks: (p) => `<g fill="${p.ink}" opacity=".5"><path d="M4 100L8 44H18L22 100zM76 100L80 36H92L96 100zM30 100L33 62H41L44 100z"/></g><g fill="${p.sun}" opacity=".85"><ellipse cx="13" cy="44" rx="5" ry="1.8"/><ellipse cx="86" cy="36" rx="6" ry="2"/><ellipse cx="37" cy="62" rx="4" ry="1.5"/></g><g fill="${p.cloud}" opacity=".45"><ellipse cx="18" cy="30" rx="14" ry="6"/><ellipse cx="80" cy="20" rx="16" ry="6"/></g><path d="M0 88Q50 82 100 88V100H0z" fill="${p.ink}" opacity=".65"/>`,
  rain: (p) => `<g stroke="${p.sun}" stroke-width="1.2" stroke-linecap="round" opacity=".4"><path d="M10 6l-4 14M26 16l-4 14M44 4l-4 14M62 14l-4 14M80 6l-4 14M94 22l-4 14M16 40l-4 14M88 46l-4 14M70 36l-3 10M34 34l-3 10"/></g><g fill="${p.cloud}" opacity=".45"><ellipse cx="30" cy="10" rx="36" ry="7"/><ellipse cx="80" cy="6" rx="30" ry="6"/></g><path d="M0 84Q25 78 50 84T100 82V100H0z" fill="${p.ink}" opacity=".55"/>`,
  deep: (p) => `<g fill="${p.sun}" opacity=".13"><path d="M20 0H36L18 100H-6zM54 0H64L70 100H44zM80 0H92L110 100H86z"/></g><g fill="none" stroke="${p.sun}" stroke-width="1" opacity=".55"><circle cx="12" cy="58" r="2.5"/><circle cx="17" cy="46" r="1.6"/><circle cx="88" cy="40" r="2.2"/><circle cx="84" cy="66" r="1.5"/></g><path d="M0 88Q20 80 36 88Q60 94 78 86Q90 82 100 88V100H0z" fill="${p.ink}" opacity=".7"/>`,
  stars: (p) => `<g fill="${p.sun}"><circle cx="12" cy="14" r="1.2"/><circle cx="30" cy="8" r=".9"/><circle cx="86" cy="12" r="1.3"/><circle cx="70" cy="6" r=".8"/><circle cx="92" cy="34" r="1"/><circle cx="6" cy="40" r=".9"/><circle cx="46" cy="5" r=".7"/></g><g fill="${p.cloud}" opacity=".5"><ellipse cx="20" cy="70" rx="36" ry="6"/><ellipse cx="80" cy="76" rx="34" ry="6"/></g><path d="M0 86Q50 78 100 86V100H0z" fill="${p.ink}" opacity=".6"/>`,
};

// Each entry: [plane, sunX, sunY, silhouette, lit details].
// Tokens: @S silhouette stroke, @K detail stroke caps, @s sun, @r rim, @h surface, @a accent, @i ink.
const ART = {
  N01: ['harbor', 22, 26,
    `<ellipse cx="46" cy="66" rx="22" ry="16"/><circle cx="64" cy="50" r="13"/><circle cx="55" cy="36" r="9"/><circle cx="74" cy="37" r="8"/><path d="M74 49l13 6-12 5z"/><ellipse cx="38" cy="82" rx="8" ry="3.5"/><ellipse cx="58" cy="82" rx="8" ry="3.5"/><path @S stroke-width="4" d="M27 72Q8 76 11 58Q14 44 25 51Q32 58 21 63Q8 62 9 44"/>`,
    `<circle cx="55" cy="36" r="5" fill="@a"/><circle cx="74" cy="37" r="4.5" fill="@a"/><circle cx="68" cy="48" r="2.3" fill="@s"/><circle cx="86" cy="55" r="1.8" fill="@a"/><path d="M32 70Q46 82 60 70Q48 76 32 70z" fill="@h"/><path @K stroke="@r" stroke-width="1" d="M76 56l10 5M76 58l8 8"/>`],
  N02: ['sea', 24, 70,
    `<path d="M26 60Q40 42 62 44Q72 37 81 43L94 48L81 52Q74 62 56 66Q40 70 26 60z"/><path d="M38 52Q28 22 52 4Q50 19 63 27Q56 30 65 40L60 50z"/><path d="M30 57L4 48L12 59L2 68L28 66z"/><path @S stroke-width="2.5" d="M50 66L46 76M58 65L58 75"/>`,
    `<path d="M42 48Q35 26 50 12Q50 24 59 31Q53 33 60 41z" fill="@a"/><path @K stroke="@s" stroke-width="1.5" d="M45 44Q41 30 49 20M51 43Q49 34 55 33"/><circle cx="78" cy="45.5" r="2.3" fill="@s"/><path d="M83 45L94 48L83 51z" fill="@a"/><path d="M34 60Q48 66 66 56Q52 62 34 60z" fill="@h"/><path @K stroke="@s" stroke-width="1.2" opacity=".7" d="M2 34H20M6 42H18M0 80H16"/>`],
  N03: ['harbor', 50, 30,
    `<path d="M22 54H78L69 90H31z"/><path @S stroke-width="4" d="M27 54Q50 8 73 54"/><path d="M39 28Q52 44 39 58Q26 44 39 28z"/><path d="M61 24Q75 42 61 58Q47 42 61 24z"/>`,
    `<path d="M39 33Q48 45 39 55Q30 45 39 33z" fill="@a"/><path d="M61 29Q71 43 61 55Q51 43 61 29z" fill="@a"/><path d="M39 42Q43 48 39 53Q35 48 39 42z" fill="@s"/><path d="M61 39Q66 46 61 53Q56 46 61 39z" fill="@s"/><g fill="@i"><circle cx="36" cy="44" r="1.3"/><circle cx="42" cy="44" r="1.3"/><circle cx="58" cy="42" r="1.3"/><circle cx="64" cy="42" r="1.3"/></g><path d="M25 57H75L73 64H27z" fill="@h"/><path @K stroke="@r" stroke-width="1.3" opacity=".8" d="M30 70H70M32 78H68M40 58L44 88M50 58V88M60 58L56 88"/>`],
  N04: ['sea', 76, 22,
    `<path d="M12 84Q40 52 50 8Q62 52 88 84z"/><path @S stroke-width="3" d="M50 6V94"/>`,
    `<path d="M18 80Q40 54 49 20V80z" fill="@h"/><path @K stroke="@s" stroke-width="2.4" stroke-dasharray="5 4" d="M26 74Q44 60 49 30M54 30Q60 58 78 76"/><g transform="rotate(-38 70 50)"><rect x="54" y="45" width="32" height="10" rx="2" fill="@s"/><rect x="54" y="45" width="9" height="10" rx="2" fill="@a"/></g><path d="M56 60l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="@s"/>`],
  N05: ['sea', 78, 28,
    `<path d="M14 68Q16 36 48 34Q78 36 82 68z"/><circle cx="82" cy="62" r="10"/><path d="M84 54Q96 42 88 30Q90 44 78 52z"/><path @S stroke-width="4" d="M26 68L18 86M42 68L38 88M58 68l4 20M72 68l8 16"/><rect x="36" y="20" width="22" height="16" rx="2"/><path d="M32 22L47 9L62 22z"/>`,
    `<rect x="42" y="24" width="10" height="8" fill="@s"/><path d="M20 62Q24 42 44 39Q28 48 26 62z" fill="@h"/><path @K stroke="@h" stroke-width="2" d="M48 37V66M62 40Q70 52 68 66"/><circle cx="85" cy="60" r="2.2" fill="@s"/><path @K stroke="@r" stroke-width="1.2" d="M18 68H80"/>`],
  N06: ['stars', 80, 60,
    `<path d="M16 50Q20 12 52 12Q84 14 86 50Q70 43 50 45Q30 43 16 50z"/><path d="M23 46v11a3.5 3.5 0 007 0V45zM70 45v8a3 3 0 006 0V46z"/><path d="M41 44H61L63 70Q52 77 39 70z"/><path @S stroke-width="5" d="M46 70L34 80L22 76M56 70L66 82L80 84"/><path @S stroke-width="4" d="M42 54L28 62M60 54l14-8"/>`,
    `<path d="M24 40Q28 20 50 17Q34 26 32 40z" fill="@h"/><circle cx="62" cy="26" r="4" fill="@a"/><circle cx="46" cy="30" r="2.6" fill="@a"/><circle cx="74" cy="36" r="2.4" fill="@a"/><circle cx="47" cy="54" r="2.4" fill="@s"/><circle cx="57" cy="54" r="2.4" fill="@s"/><path @K stroke="@s" stroke-width="1.2" opacity=".7" d="M6 66H18M4 74H14"/>`],
  N07: ['harbor', 77, 30,
    `<circle cx="38" cy="38" r="10"/><path d="M38 46Q20 54 18 92H58Q56 54 38 46z"/><path d="M18 34H58L47 16H31z"/><path @S stroke-width="3" d="M56 92L72 12"/><path d="M66 20H86L82 42H70z"/><path @S stroke-width="2.5" d="M72 13Q80 6 84 20"/>`,
    `<circle cx="76" cy="31" r="15" fill="@s" opacity=".3"/><path d="M70 24H82L80 39H72z" fill="@s"/><circle cx="35" cy="39" r="1.6" fill="@s"/><circle cx="42" cy="39" r="1.6" fill="@s"/><path d="M22 33H54L52 29H25z" fill="@a"/><path d="M80 58Q89 70 80 79Q71 70 80 58z" fill="@a"/><path d="M80 66Q84 72 80 77Q76 72 80 66z" fill="@s"/><path d="M26 88Q28 62 38 52Q34 66 36 88z" fill="@h"/>`],
  N08: ['stars', 80, 16,
    `<path d="M12 90L22 70L86 10L32 80z"/><circle cx="21" cy="80" r="9" @S stroke-width="5"/><path @S stroke-width="3" d="M15 88Q30 100 46 84Q60 70 76 86Q84 92 92 84"/>`,
    `<path d="M84 -2l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="@s"/><path @K stroke="@s" stroke-width="1.6" d="M30 72L78 20"/><path @K stroke="@a" stroke-width="2" d="M60 14Q68 20 70 30M48 22Q60 30 62 44" opacity=".8"/><path @K stroke="@a" stroke-width="2" d="M15 88Q30 100 46 84Q60 70 76 86"/>`],
  N09: ['sea', 22, 24,
    `<path d="M50 40Q36 16 6 22Q28 28 40 48zM54 40Q68 12 96 20Q74 28 62 48z"/><ellipse cx="52" cy="46" rx="14" ry="9"/><circle cx="66" cy="38" r="7"/><path d="M71 36l12 3-11 4z"/><path @S stroke-width="2" d="M47 54L43 68M57 54l4 14"/><rect x="36" y="66" width="30" height="22" rx="2"/>`,
    `<rect x="38" y="68" width="26" height="18" rx="1" fill="@h"/><path @K stroke="@s" stroke-width="2" d="M51 68V86M38 77H64"/><circle cx="51" cy="77" r="3.2" fill="@a"/><circle cx="68" cy="37" r="1.6" fill="@s"/><path d="M72 37l10 2-9 3z" fill="@a"/><path @K stroke="@r" stroke-width="1.3" d="M44 42Q32 26 16 24M60 42Q70 24 86 22"/>`],
  N10: ['harbor', 50, 18,
    `<path d="M28 30Q50 12 72 30Q78 52 64 60H36Q22 52 28 30z"/><path d="M30 26Q12 28 14 54Q24 56 31 42zM70 26Q88 28 86 54Q76 56 69 42z"/><path d="M30 58H70Q82 76 76 92H24Q18 76 30 58z"/>`,
    `<ellipse cx="50" cy="48" rx="11" ry="8" fill="@h"/><ellipse cx="50" cy="44.5" rx="3.6" ry="2.8" fill="@i"/><circle cx="40" cy="36" r="2.6" fill="@s"/><circle cx="60" cy="36" r="2.6" fill="@s"/><path d="M32 59H68L66 65H34z" fill="@a"/><circle cx="50" cy="68" r="2.6" fill="none" stroke="@s" stroke-width="2"/><path @K stroke="@s" stroke-width="2.6" d="M50 71V86M44 75H56M39 79Q41 87 50 87Q59 87 61 79"/>`],
  N11: ['deep', 50, 12,
    `<circle cx="50" cy="38" r="16"/><path d="M38 50H62L66 70H34z"/><path d="M12 60Q50 52 88 60V88Q50 80 12 88z"/><path @S stroke-width="5" d="M36 56L20 62M64 56l16 6"/><rect x="44" y="18" width="12" height="6" rx="2"/>`,
    `<circle cx="50" cy="38" r="10" fill="@s"/><path stroke="@i" stroke-width="1.8" d="M50 28V48M40 38H60"/><circle cx="50" cy="38" r="10" fill="none" stroke="@a" stroke-width="2"/><path d="M15 63Q50 55 85 63V84Q50 76 15 84z" fill="@r"/><path @K stroke="@i" stroke-width="1.6" stroke-dasharray="3 3" d="M22 76Q36 62 50 72Q62 80 74 68"/><path stroke="@i" stroke-width="2" d="M72 65l5 5M77 65l-5 5"/><circle cx="72" cy="20" r="2.5" fill="none" stroke="@s"/><circle cx="78" cy="10" r="1.6" fill="none" stroke="@s"/>`],
  N12: ['sea', 80, 20,
    `<ellipse cx="50" cy="48" rx="17" ry="7" transform="rotate(-10 50 48)"/><circle cx="68" cy="43" r="6.5"/><path @S stroke-width="3" d="M42 48L20 28L8 74M48 50L30 80M56 46L74 22L92 70M60 50L72 80M70 38Q74 28 82 28"/><path @S stroke-width="2.5" d="M34 51Q12 54 15 84Q18 94 26 88"/>`,
    `<g fill="none" stroke="@s" stroke-width="1.3" opacity=".85"><ellipse cx="8" cy="75" rx="7" ry="2"/><ellipse cx="92" cy="71" rx="7" ry="2"/><ellipse cx="30" cy="81" rx="6" ry="1.8"/><ellipse cx="72" cy="81" rx="6" ry="1.8"/></g><circle cx="70" cy="42" r="2" fill="@s"/><path d="M36 50Q50 44 64 44Q52 50 36 50z" fill="@a"/><path @K stroke="@s" stroke-width="2" d="M15 84Q18 94 26 88"/>`],
  N13: ['sea', 50, 44,
    `<circle cx="50" cy="44" r="29"/><path d="M44 70H56L64 94H36z"/>`,
    `<circle cx="50" cy="44" r="23" fill="@h"/><g fill="@s" opacity=".9"><ellipse cx="42" cy="56" rx="14" ry="4"/><ellipse cx="60" cy="50" rx="10" ry="3"/></g><rect x="37" y="26" width="12" height="17" rx="1.5" fill="@r" transform="rotate(-12 43 34)"/><rect x="51" y="25" width="12" height="17" rx="1.5" fill="@s" transform="rotate(10 57 33)"/><path @K stroke="@s" stroke-width="2.5" d="M30 36Q34 26 44 23"/><circle cx="50" cy="44" r="26" fill="none" stroke="@a" stroke-width="2"/>`],
  N14: ['harbor', 62, 34,
    `<circle cx="32" cy="40" r="9"/><circle cx="25" cy="31" r="5"/><path d="M32 48Q18 56 16 92H50Q48 58 32 48z"/><path @S stroke-width="4" d="M84 8V94"/><path d="M84 12Q62 24 44 14Q54 34 42 54Q64 46 84 56z"/>`,
    `<path d="M82 22Q64 30 54 26Q58 36 53 45Q66 40 82 47z" fill="@a"/><path d="M68 30l2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1z" fill="@s"/><circle cx="35" cy="40" r="1.7" fill="@s"/><path @K stroke="@s" stroke-width="1.8" d="M40 66L56 52M40 66Q32 76 44 80"/><path d="M22 88Q24 66 32 54Q30 70 32 88z" fill="@h"/>`],
  N15: ['harbor', 50, 16,
    `<path d="M32 36Q50 26 68 36L64 70Q50 84 36 70z"/><path d="M34 38Q8 38 6 12Q18 30 36 29zM66 38Q92 38 94 12Q82 30 64 29z"/><path d="M30 42L15 46L30 51zM70 42l15 4-15 5z"/><path d="M12 94Q16 62 36 62H64Q84 62 88 94z"/>`,
    `<ellipse cx="50" cy="66" rx="11" ry="8" fill="@h"/><circle cx="46" cy="65" r="1.6" fill="@i"/><circle cx="54" cy="65" r="1.6" fill="@i"/><circle cx="50" cy="75" r="6" fill="none" stroke="@s" stroke-width="2.6"/><circle cx="41" cy="47" r="2.6" fill="@s"/><circle cx="59" cy="47" r="2.6" fill="@s"/><path @K stroke="@r" stroke-width="2.4" d="M12 26L20 22M15 32L24 27M88 26L80 22M85 32L76 27"/><path @K stroke="@r" stroke-width="2" d="M22 30Q30 60 44 74"/>`],
  N16: ['sea', 50, 24,
    `<path d="M50 30L62 50L55 84H45L38 50z"/><path d="M50 32L40 14L51 20L62 10L59 30z"/><path d="M40 48L4 24L18 50L6 58L38 62zM60 48L96 24L82 50L94 58L62 62z"/><path d="M48 82L62 96L66 84z"/>`,
    `<path d="M40 48L4 24L18 50z" fill="@h"/><path d="M60 48L96 24L82 50z" fill="@h"/><path d="M50 30L62 50L50 58z" fill="@h"/><path @K stroke="@r" stroke-width="1.2" d="M38 62L18 50M62 62L82 50M50 30V84M38 50H62"/><circle cx="46" cy="24" r="1.8" fill="@s"/><circle cx="55" cy="23" r="1.8" fill="@s"/><rect x="10" y="70" width="10" height="13" fill="@r" transform="rotate(-20 15 76)"/><rect x="80" y="68" width="9" height="12" fill="@s" transform="rotate(24 84 74)"/>`],
  N17: ['sea', 50, 16,
    `<path d="M50 54L18 6Q14 26 40 60zM50 54L82 6Q86 26 60 60z"/><circle cx="33" cy="78" r="11" @S stroke-width="6"/><circle cx="67" cy="78" r="11" @S stroke-width="6"/><path @S stroke-width="6" d="M39 68L50 54L61 68"/>`,
    `<circle cx="50" cy="55" r="3.4" fill="@s"/><path @K stroke="@s" stroke-width="1.6" d="M22 14L44 52M78 14L56 52"/><path @K stroke="@s" stroke-width="2.6" opacity=".85" d="M2 40H22Q31 40 29 32Q27 27 22 30M98 46H78Q69 46 71 38Q73 33 78 36M4 56H16M96 30H86"/>`],
  N18: ['deep', 26, 16,
    `<circle cx="48" cy="50" r="25"/><rect x="39" y="19" width="18" height="9" rx="2"/><path @S stroke-width="3" stroke-dasharray="5 3" d="M48 19V0"/><path @S stroke-width="4" d="M31 68L22 88M48 75V90M65 68l9 20M72 44L86 38L90 50"/>`,
    `<circle cx="48" cy="50" r="12" fill="@s"/><circle cx="48" cy="50" r="12" fill="none" stroke="@a" stroke-width="3"/><path d="M40 50a8 8 0 0116 0z" fill="@h" opacity=".6"/><circle cx="90" cy="58" r="5.5" fill="@s"/><g fill="@r"><circle cx="30" cy="38" r="1.5"/><circle cx="66" cy="38" r="1.5"/><circle cx="28" cy="58" r="1.5"/><circle cx="68" cy="60" r="1.5"/><circle cx="48" cy="70" r="1.5"/></g><path @K stroke="@r" stroke-width="1.6" d="M30 40Q34 30 44 27"/>`],
  N19: ['sea', 16, 26,
    `<path d="M8 50Q18 32 48 38L62 44L60 70H16Q6 64 8 50z"/><path d="M58 40Q80 38 90 60L80 68L62 60z"/><circle cx="62" cy="42" r="15"/><path @S stroke-width="5" d="M20 68L12 88M32 68L36 88M48 68L44 86M58 66L70 82"/>`,
    `<circle cx="62" cy="42" r="11" fill="none" stroke="@r" stroke-width="2.6"/><circle cx="62" cy="42" r="5.5" fill="none" stroke="@r" stroke-width="2.4"/><circle cx="62" cy="42" r="1.8" fill="@s"/><circle cx="82" cy="56" r="2" fill="@s"/><g fill="@h"><circle cx="18" cy="48" r="6"/><circle cx="29" cy="44" r="6"/><circle cx="40" cy="45" r="5"/><circle cx="24" cy="56" r="5"/></g><path @K stroke="@s" stroke-width="1.6" opacity=".8" d="M92 70Q98 76 94 84M86 76Q90 82 86 88"/>`],
  N20: ['stars', 84, 22,
    `<path d="M6 62H94L82 84H18z"/><rect x="22" y="44" width="50" height="18"/><rect x="32" y="31" width="26" height="13"/><path d="M61 44V18H72V44z"/><path @S stroke-width="2.5" d="M14 62V40"/>`,
    `<g fill="@s"><rect x="27" y="49" width="7" height="7"/><rect x="38" y="49" width="7" height="7"/><rect x="49" y="49" width="7" height="7"/><rect x="60" y="49" width="7" height="7"/><rect x="37" y="35" width="6" height="5"/><rect x="47" y="35" width="6" height="5"/></g><rect x="61" y="22" width="11" height="4" fill="@a"/><g fill="@h" opacity=".85"><circle cx="70" cy="10" r="6"/><circle cx="80" cy="5" r="5"/></g><circle cx="14" cy="38" r="3.4" fill="@s"/><path d="M12 68H88" stroke="@a" stroke-width="2"/><path @K stroke="@s" stroke-width="1.2" opacity=".6" d="M24 90H44M56 92H80"/>`],
  N21: ['sea', 22, 20,
    `<path d="M12 58Q24 26 58 28Q90 32 96 58Q86 80 50 80Q26 80 12 58z"/><path d="M16 58L0 38Q4 54 0 72z"/><path d="M50 76L42 94L62 80z"/>`,
    `<path d="M20 48Q32 30 58 31Q82 34 90 48Q60 38 20 48z" fill="@a"/><path stroke="@i" stroke-width="1.4" d="M40 33V43M60 31V41M76 35V44"/><g fill="@i"><circle cx="32" cy="41" r="1.3"/><circle cx="50" cy="37" r="1.3"/><circle cx="68" cy="37" r="1.3"/><circle cx="83" cy="43" r="1.3"/></g><circle cx="80" cy="56" r="2.6" fill="@s"/><path @K stroke="@h" stroke-width="2" d="M40 72Q60 76 82 66M46 66Q62 70 78 62"/><path @K stroke="@s" stroke-width="2.4" d="M62 26Q60 12 50 10M64 26q4-12 14-12"/>`],
  N22: ['sea', 84, 40,
    `<path d="M16 60Q32 58 50 50L76 26Q94 36 90 64Q76 62 56 63Q34 66 18 69z"/><rect x="6" y="58" width="12" height="12" rx="3"/><path @S stroke-width="3" d="M40 56Q44 76 60 80"/>`,
    `<ellipse cx="84" cy="45" rx="7" ry="19" transform="rotate(-18 84 45)" fill="@a"/><ellipse cx="85" cy="46" rx="3.5" ry="12" transform="rotate(-18 85 46)" fill="@s"/><path @K stroke="@s" stroke-width="2" d="M30 60V67M52 51L55 62"/><path @K stroke="@s" stroke-width="2.6" opacity=".9" d="M70 20Q62 6 48 12Q40 18 48 24M52 34Q36 26 26 36Q22 44 30 44M94 18Q96 8 88 6"/><path d="M60 80L74 76L70 86z" fill="@a"/>`],
  N23: ['stars', 50, 24,
    `<path d="M40 30H60L64 66H36z"/><rect x="38" y="17" width="24" height="13"/><path d="M34 18L50 4L66 18z"/><rect x="33" y="29" width="34" height="4"/><path @S stroke-width="5" d="M40 66L24 78L26 94M60 66L76 78L74 94M50 66V82"/><path d="M18 92H32V97H18zM68 92H82V97H68z"/>`,
    `<path d="M41 24L-4 8V38z" fill="@s" opacity=".32"/><path d="M59 24L104 10V40z" fill="@s" opacity=".32"/><rect x="41" y="20" width="18" height="8" fill="@s"/><path d="M39 40H61L62 49H38z" fill="@a"/><path d="M37.5 56H62.500L63 62H37z" fill="@a"/><rect x="47" y="51" width="6" height="5" fill="@s"/><circle cx="24" cy="78" r="2.4" fill="@r"/><circle cx="76" cy="78" r="2.4" fill="@r"/>`],
  N24: ['stars', 50, 14,
    `<path d="M50 44Q30 6 0 20Q14 26 11 38Q22 36 24 48Q34 44 40 56zM50 44Q70 6 100 20Q86 26 89 38Q78 36 76 48Q66 44 60 56z"/><path d="M40 46Q50 36 60 46L56 76Q50 82 44 76z"/><path d="M41 42Q50 22 59 42L50 56z"/><path d="M44 74L36 94L50 86L64 94L56 74z"/>`,
    `<path d="M42.5 41Q50 25 57.5 41L50 47z" fill="@r"/><path d="M46.5 42H53.500L50 55z" fill="@a"/><circle cx="46" cy="38" r="1.8" fill="@i"/><circle cx="54" cy="38" r="1.8" fill="@i"/><path d="M11 38Q22 36 24 48L18 40zM89 38Q78 36 76 48L82 40z" fill="@h"/><path d="M36 94L50 86L64 94L50 90z" fill="@r"/><path @K stroke="@r" stroke-width="1.4" d="M42 48Q30 22 10 22M58 48Q70 22 90 22M40 52Q32 38 22 40M60 52Q68 38 78 40"/><path d="M44 58Q50 64 56 58L55 70Q50 74 45 70z" fill="@h"/><path @K stroke="@s" stroke-width="1.5" opacity=".8" d="M20 66L16 78L22 76L18 90M82 62L78 74L84 72L80 86"/>`],

  K01: ['stacks', 60, 16,
    `<path d="M34 54Q52 46 60 62L62 86H34Q28 70 34 54z"/><path d="M44 30L48 10L58 24L70 12L72 34Q74 48 60 52Q46 50 44 30z"/><path d="M68 36L84 44L68 49z"/><path d="M36 82Q6 86 8 56Q10 40 24 38Q18 58 38 64z"/>`,
    `<path d="M24 38Q12 42 10 58Q20 50 24 38z" fill="@s"/><path d="M10 58Q12 74 28 80Q16 70 20 54z" fill="@a"/><ellipse cx="42" cy="86" rx="7" ry="3.5" fill="@a"/><ellipse cx="58" cy="86" rx="7" ry="3.5" fill="@a"/><ellipse cx="42" cy="86" rx="3" ry="1.5" fill="@s"/><ellipse cx="58" cy="86" rx="3" ry="1.5" fill="@s"/><circle cx="62" cy="34" r="2.4" fill="@s"/><path d="M50 16L55 25L49 27z" fill="@a"/><path d="M68 17L69 27L63 26z" fill="@a"/><circle cx="83" cy="44" r="1.8" fill="@a"/><path d="M46 60Q52 56 58 64L58 78Q50 70 46 60z" fill="@h"/>`],
  K02: ['stacks', 50, 30,
    `<path d="M40 70L43 13L50 3L57 13L60 70z"/><rect x="28" y="69" width="44" height="8" rx="3"/><rect x="45" y="76" width="10" height="20" rx="3"/>`,
    `<path d="M33 68Q20 50 33 32Q33 50 41 56zM67 68Q80 50 67 32Q67 50 59 56z" fill="@a" opacity=".85"/><path d="M42 69L44.5 14L50 6L55.5 14L58 69z" fill="@a"/><path d="M47 69L48.5 18L50 12L51.5 18L53 69z" fill="@s"/><path d="M22 22l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM80 14l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.500z" fill="@s"/><rect x="31" y="71" width="38" height="3" fill="@r"/><path stroke="@r" stroke-width="1.5" d="M46 82H54M46 87H54"/>`],
  K03: ['stacks', 50, 20,
    `<path d="M48 46L8 18L4 48L22 54L10 78L46 62zM52 46L92 18L96 48L78 54L90 78L54 62z"/><ellipse cx="50" cy="54" rx="6.5" ry="19"/><circle cx="50" cy="33" r="6.5"/><path @S stroke-width="2.5" d="M48 29Q42 14 32 16M52 29q6-15 16-13"/>`,
    `<path @K stroke="@r" stroke-width="1.5" d="M45 50L12 26M45 54L8 42M45 58L18 68M55 50L88 26M55 54L92 42M55 58L82 68"/><circle cx="24" cy="40" r="6" fill="@a"/><circle cx="76" cy="40" r="6" fill="@a"/><circle cx="24" cy="40" r="2.6" fill="@s"/><circle cx="76" cy="40" r="2.6" fill="@s"/><circle cx="47.5" cy="32" r="1.6" fill="@s"/><circle cx="52.5" cy="32" r="1.6" fill="@s"/><path stroke="@a" stroke-width="2" d="M44.5 48H55.500M44 56H56M45 64H55"/><g fill="@s"><circle cx="50" cy="82" r="1.6"/><circle cx="44" cy="90" r="1.2"/><circle cx="57" cy="92" r="1.2"/></g>`],
  K04: ['stacks', 50, 18,
    `<path d="M20 96L44 52L39 24L48 20L54 54L29 98zM80 96L56 52L61 24L52 20L46 54L71 98z"/><circle cx="50" cy="16" r="11"/>`,
    `<circle cx="50" cy="16" r="9" fill="@a"/><circle cx="50" cy="16" r="5" fill="@s"/><circle cx="50" cy="56" r="3" fill="@r"/><path @K stroke="@s" stroke-width="2" d="M32 8L24 2M68 8l8-6M30 20H18M70 20h12M36 30L28 38M64 30l8 8"/><path @K stroke="@r" stroke-width="1.4" d="M27 88L44 56M73 88L56 56"/>`],
  K05: ['stacks', 50, 12,
    `<path d="M22 46Q35 64 22 80Q9 64 22 46z"/><path d="M13 48L22 30L31 48z"/><path d="M50 36Q66 58 50 78Q34 58 50 36z"/><path d="M39 40L50 18L61 40z"/><path d="M78 46Q91 64 78 80Q65 64 78 46z"/><path d="M69 48L78 30L87 48z"/><path @S stroke-width="3.5" d="M18 78L14 90M26 78L30 88M45 76L40 92M55 76L60 90M74 78L70 90M82 78L86 88M62 58L72 14"/><path d="M72 14L90 18L74 26z"/>`,
    `<path d="M22 53Q30 65 22 76Q14 65 22 53z" fill="@a"/><path d="M50 45Q61 60 50 74Q39 60 50 45z" fill="@a"/><path d="M78 53Q86 65 78 76Q70 65 78 53z" fill="@a"/><path d="M50 62Q55 67 50 73Q45 67 50 62z" fill="@s"/><g fill="@i"><circle cx="19" cy="63" r="1.8"/><circle cx="25" cy="63" r="1.8"/><circle cx="46" cy="56" r="2"/><circle cx="54" cy="56" r="2"/><circle cx="75" cy="63" r="1.8"/><circle cx="81" cy="63" r="1.8"/></g><path @K stroke="@s" stroke-width="1.6" d="M17 45L22 34M43 37L50 23M73 45L78 34"/><path d="M73 16L86 18.500L75 23z" fill="@a"/>`],
  K06: ['stacks', 16, 40,
    `<circle cx="64" cy="26" r="8.5"/><path d="M44 38L62 33L67 44L55 62L40 58z"/><rect x="25" y="31" width="19" height="25" rx="4" transform="rotate(-14 35 44)"/><path @S stroke-width="6" d="M50 60L65 72L60 92M44 58L30 73L13 70"/><path @S stroke-width="5" d="M60 42L77 50L86 41M46 42L53 53"/>`,
    `<path d="M27 36Q8 28 0 40Q11 40 6 52Q18 46 26 52z" fill="@a"/><path d="M26 40Q14 37 8 43Q16 43 14 49Q20 46 26 48z" fill="@s"/><circle cx="34" cy="44" r="5" fill="@s"/><path d="M60 24H72V28H61z" fill="@s"/><path d="M56 32Q48 36 40 30Q46 40 58 38z" fill="@a"/><path @K stroke="@s" stroke-width="1.3" opacity=".7" d="M2 62H16M6 80H22M0 72H10"/>`],
  K07: ['stacks', 74, 24,
    `<circle cx="38" cy="42" r="9"/><path d="M16 36Q38 14 60 36Q38 29 16 36z"/><path d="M38 22Q44 6 58 8Q50 14 48 26z"/><path d="M38 50Q20 58 18 94H58Q56 58 38 50z"/><path @S stroke-width="5" d="M50 62L70 48"/><path @S stroke-width="3" d="M70 94V10M56 13H92"/>`,
    `<rect x="59" y="16" width="5" height="18" fill="@s"/><rect x="74" y="16" width="5" height="26" fill="@s"/><rect x="85" y="16" width="5" height="13" fill="@s"/><path @K stroke="@s" stroke-width="1.4" opacity=".8" d="M54 40Q58 44 62 40M80 48Q84 52 88 48M84 34Q88 38 92 34"/><path d="M40 21Q46 10 55 9Q49 15 48 24z" fill="@a"/><path d="M24 62H36V67H23z" fill="@a"/><circle cx="35" cy="43" r="1.6" fill="@s"/><circle cx="42" cy="43" r="1.6" fill="@s"/><g fill="@r"><circle cx="38" cy="64" r="1.5"/><circle cx="38" cy="72" r="1.5"/><circle cx="38" cy="80" r="1.5"/></g>`],
  K08: ['stacks', 34, 24,
    `<path d="M14 22L58 10L57 46Q40 58 24 50z"/><path @S stroke-width="4" d="M16 24Q2 30 10 44"/><path d="M52 38Q68 42 66 62Q64 76 94 77V96H6V80Q44 84 49 64Q51 50 44 46z"/>`,
    `<path d="M53 41Q65 45 63 62Q61 79 92 80V93H9V83Q46 87 52 65Q54 52 47 47z" fill="@a"/><path d="M55 48Q60 56 58 66Q54 84 80 86H30Q52 84 55 66Q56 56 52 50z" fill="@s"/><path d="M20 25L54 15L54 22L21 31z" fill="@h"/><ellipse cx="55" cy="28" rx="3" ry="16" fill="@s" opacity=".85" transform="rotate(8 55 28)"/><g fill="@s"><circle cx="76" cy="66" r="2"/><circle cx="84" cy="58" r="1.4"/><circle cx="22" cy="72" r="1.6"/></g>`],
  K09: ['stacks', 50, 12,
    `<path d="M30 34L22 4L40 22Q50 18 60 22L78 4L70 34Q76 52 62 60Q50 66 38 60Q24 52 30 34z"/><path d="M30 44L12 54L32 57zM70 44l18 10-20 3z"/><path d="M30 62Q50 54 70 62Q86 76 72 94H28Q14 76 30 62z"/>`,
    `<path @K stroke="@a" stroke-width="6" d="M22 86Q50 98 76 84Q86 74 73 68"/><path @K stroke="@s" stroke-width="2" d="M22 86Q50 98 76 84Q86 74 73 68"/><path d="M35 37L46 40L39 45z" fill="@s"/><path d="M65 37L54 40L61 45z" fill="@s"/><path d="M47 49H53L50 53z" fill="@a"/><path d="M27 12L36 23L31 28zM73 12L64 23L69 28z" fill="@a"/><path @K stroke="@h" stroke-width="2" d="M44 26L46 32M56 26L54 32M50 24V31"/>`],
  K10: ['stacks', 50, 52,
    `<path @S stroke-width="5" d="M16 96V12H84V96"/><circle cx="50" cy="52" r="27"/><path @S stroke-width="2" d="M38 12V28M62 12V28"/>`,
    `<circle cx="50" cy="52" r="23" fill="@h"/><circle cx="50" cy="52" r="23" fill="none" stroke="@a" stroke-width="3"/><circle cx="50" cy="52" r="13" fill="none" stroke="@a" stroke-width="1.5"/><circle cx="50" cy="52" r="6.5" fill="@s"/><path @K stroke="@s" stroke-width="2" opacity=".85" d="M24 30Q14 52 24 74M76 30Q86 52 76 74"/><path stroke="@r" stroke-width="4" stroke-linecap="round" d="M94 88L72 66"/><circle cx="70" cy="64" r="6" fill="@r"/>`],
  K11: ['stacks', 84, 18,
    `<path d="M4 66H96L80 88H20z"/><path @S stroke-width="4" d="M48 66V6"/><path d="M20 12H78L75 40L80 57L67 52L58 59L50 52L40 59L31 52L18 57L23 38z"/><path @S stroke-width="2" d="M48 8L90 64M48 8L8 64"/>`,
    `<path d="M24 16H74L72 28H25z" fill="@h"/><g fill="@a"><circle cx="34" cy="40" r="3"/><circle cx="62" cy="36" r="2.4"/><circle cx="54" cy="46" r="1.8"/><circle cx="28" cy="30" r="1.6"/></g><path d="M12 72H88" stroke="@a" stroke-width="3"/><g fill="@s"><circle cx="30" cy="79" r="2"/><circle cx="50" cy="79" r="2"/><circle cx="70" cy="79" r="2"/><circle cx="34" cy="40" r="1.2"/></g><g fill="@s" opacity=".8"><circle cx="84" cy="44" r="1.2"/><circle cx="90" cy="34" r="1"/><circle cx="12" cy="38" r="1.2"/><circle cx="8" cy="24" r="1"/></g>`],
  K12: ['stars', 68, 66,
    `<path d="M0 2Q42 14 68 44L44 68Q30 28 0 2z"/><circle cx="64" cy="64" r="21"/>`,
    `<path d="M4 6Q40 18 62 48L46 62Q30 30 4 6z" fill="@a"/><path d="M14 14Q40 28 56 50L50 56Q36 32 14 14z" fill="@s"/><circle cx="64" cy="64" r="17" fill="@a"/><circle cx="68" cy="68" r="9" fill="@s"/><path @K stroke="@i" stroke-width="1.8" d="M52 58L60 62L58 72M66 50L64 58"/><path @K stroke="@s" stroke-width="2" d="M88 78L96 84M84 88L88 96M92 66H99"/>`],

  T01: ['rain', 20, 22,
    `<path d="M12 82Q14 66 34 66H68Q80 66 82 52L84 34L91 36L91 60Q91 84 70 86H16z"/><path @S stroke-width="3" d="M85 38L80 22M89 38L95 24"/><circle cx="44" cy="46" r="25"/>`,
    `<circle cx="44" cy="46" r="21" fill="@h"/><path d="M23.5 50A21 21 0 0064.5 50Q54 46 44 50Q34 54 23.5 50z" fill="@a"/><path @K stroke="@s" stroke-width="2.6" d="M28 38Q32 28 42 26"/><circle cx="80" cy="21" r="2.4" fill="@s"/><circle cx="95" cy="23" r="2.4" fill="@s"/><path d="M44 6q4 6 4 9a4 4 0 01-8 0q0-3 4-9z" fill="@s"/><path d="M62 10q3 4.5 3 7a3 3 0 01-6 0q0-2.5 3-7z" fill="@s" opacity=".8"/><path @K stroke="@h" stroke-width="2" d="M20 78H72"/>`],
  T02: ['rain', 50, 44,
    `<path d="M50 8Q84 52 71 73Q63 90 50 90Q37 90 29 73Q16 52 50 8z"/>`,
    `<path d="M50 16Q78 53 67 71Q60 85 50 85Q40 85 33 71Q22 53 50 16z" fill="@a"/><path d="M38 64Q34 52 44 38Q40 54 44 66z" fill="@s"/><path @K stroke="@i" stroke-width="2.6" d="M52 34V78M46 42L58 46M46 54L58 58M46 66L58 70"/><path @K stroke="@s" stroke-width="3" opacity=".8" d="M4 62Q20 50 28 62Q32 74 20 74M96 42Q80 32 72 44Q70 56 82 54M10 28Q20 22 26 30M90 76Q82 84 74 78"/>`],
  T03: ['deep', 50, 14,
    `<ellipse cx="50" cy="62" rx="25" ry="15"/><path @S stroke-width="3.5" d="M29 70L14 82M33 74L22 92M71 70l15 12M67 74l11 18M42 50V36M58 50V36"/><path d="M72 54Q90 50 85 28Q95 34 94 47Q91 60 76 63z"/><path d="M81 33Q74 38 79 47z"/><path @S stroke-width="4.5" d="M30 56L16 30"/><circle cx="13" cy="22" r="8" @S stroke-width="4.5"/><path @S stroke-width="3.5" d="M25 47l-8 4M21 40l-8 4"/>`,
    `<circle cx="42" cy="34" r="3" fill="@s"/><circle cx="58" cy="34" r="3" fill="@s"/><path d="M30 58Q36 50 50 49Q40 54 36 62z" fill="@h"/><circle cx="50" cy="60" r="4.2" fill="@s"/><path d="M48 62h4l2 9h-8z" fill="@s"/><path @K stroke="@a" stroke-width="2" d="M30 56L16 30"/><circle cx="13" cy="22" r="8" fill="none" stroke="@a" stroke-width="2"/>`],
  T04: ['sea', 50, 50,
    `<circle cx="50" cy="50" r="29"/><circle cx="50" cy="15" r="6" @S stroke-width="4"/>`,
    `<circle cx="50" cy="50" r="25" fill="@h"/><circle cx="50" cy="54" r="12" fill="@s" opacity=".85"/><path @K stroke="@r" stroke-width="1.8" d="M50 22Q30 36 25 50Q30 66 50 78Q70 66 75 50Q70 36 50 22M25 50H75M50 22V78M36 28Q50 40 64 28M36 72Q50 60 64 72"/><path @K stroke="@s" stroke-width="2.6" d="M31 40Q35 30 44 27"/><path d="M0 80Q25 70 50 80T100 78V100H0z" fill="@i" opacity=".85"/><path @K stroke="@s" stroke-width="1.4" opacity=".7" d="M10 84Q25 78 40 84M60 84Q75 78 92 84"/>`],
  T05: ['rain', 50, 20,
    `<path d="M6 44Q30 32 50 46Q70 32 94 44V84Q70 72 50 86Q30 72 6 84z"/>`,
    `<path d="M10 47Q30 38 48 49V80Q30 69 10 78z" fill="@r"/><path d="M52 49Q70 38 90 47V78Q70 69 52 80z" fill="@s"/><path @K stroke="@h" stroke-width="1.5" d="M16 54Q30 48 43 56M16 62Q30 56 43 64M16 70Q30 64 43 72M57 56Q70 48 84 54M57 64Q70 56 84 62"/><path @K stroke="@i" stroke-width="1.8" d="M60 70v-6M64 70v-6M68 70v-6M72 70v-6M58 62L74 72"/><path d="M50 46V86" stroke="@i" stroke-width="2"/><path d="M48 80h4v14l-2-3-2 3z" fill="@a"/><g fill="@s"><path d="M28 12q3.5 5 3.5 8a3.5 3.5 0 01-7 0q0-3 3.5-8z"/><path d="M52 6q3 4.5 3 7a3 3 0 01-6 0q0-2.5 3-7z"/><path d="M74 14q3.5 5 3.5 8a3.5 3.5 0 01-7 0q0-3 3.5-8z"/></g>`],
  T06: ['deep', 50, 10,
    `<path d="M28 50Q26 12 50 12Q74 12 72 50Q72 60 50 60Q28 60 28 50z"/><path @S stroke-width="6" d="M34 56Q20 66 12 60M40 58Q34 78 20 86M50 60V88M60 58Q66 78 80 86M66 56Q80 66 88 60"/>`,
    `<circle cx="41" cy="40" r="6.5" fill="@h"/><circle cx="59" cy="40" r="6.5" fill="@h"/><circle cx="41" cy="40" r="6.5" fill="none" stroke="@s" stroke-width="2"/><circle cx="59" cy="40" r="6.5" fill="none" stroke="@s" stroke-width="2"/><path d="M47.5 40H52.5" stroke="@s" stroke-width="2"/><circle cx="41" cy="41" r="2" fill="@s"/><circle cx="59" cy="41" r="2" fill="@s"/><rect x="2" y="50" width="15" height="11" rx="1" fill="@a" transform="rotate(-12 9 55)"/><rect x="83" y="50" width="15" height="11" rx="1" fill="@r" transform="rotate(12 90 55)"/><rect x="43" y="84" width="14" height="10" rx="1" fill="@s"/><path stroke="@i" stroke-width="1.2" d="M50 84V94"/><g fill="@a" opacity=".8"><circle cx="40" cy="22" r="2.4"/><circle cx="56" cy="19" r="1.8"/><circle cx="62" cy="26" r="1.4"/></g>`],
  T07: ['sea', 20, 26,
    `<path d="M46 18Q63 12 64 29L80 36L64 41Q66 56 56 66Q48 76 56 84Q63 91 54 94Q39 91 41 76Q43 66 39 56Q31 37 46 18z"/><path d="M44 20L32 12L39 27L28 28L37 39z"/><path @S stroke-width="2.5" d="M52 52L96 28"/><circle cx="55" cy="50" r="5.5"/>`,
    `<circle cx="54" cy="27" r="2.6" fill="@s"/><path @K stroke="@h" stroke-width="2" d="M44 44H56M44 52H50M45 60H54M46 70H52"/><path stroke="@s" stroke-width="1.3" d="M60 47.500L95 28.5"/><circle cx="55" cy="50" r="2.4" fill="@a"/><path d="M40 22L34 16L38 26z" fill="@a"/><g fill="none" stroke="@s" stroke-width="1.4"><circle cx="24" cy="80" r="5"/><circle cx="14" cy="72" r="3"/><circle cx="76" cy="84" r="4"/><circle cx="84" cy="76" r="2.4"/><circle cx="32" cy="90" r="2.6"/></g>`],
  T08: ['rain', 50, 30,
    `<rect x="4" y="12" width="22" height="88"/><rect x="74" y="12" width="22" height="88"/><rect x="24" y="14" width="52" height="24"/><circle cx="50" cy="10" r="8" @S stroke-width="4"/><path d="M2 12L15 2L28 12zM72 12L85 2L98 12z"/>`,
    `<path d="M26 38H74V58Q90 70 104 92V104H-4V92Q10 70 26 58z" fill="@a"/><path @K stroke="@s" stroke-width="2.4" d="M34 40V62Q30 76 14 90M50 40V70Q50 82 50 94M66 40V62Q70 76 86 90M42 44V58M58 44V58"/><path @K stroke="@h" stroke-width="2" d="M32 16V36M41 16V36M50 20V36M59 16V36M68 16V36"/><rect x="11" y="24" width="6" height="8" fill="@s"/><rect x="83" y="24" width="6" height="8" fill="@s"/><g fill="@s"><circle cx="20" cy="76" r="2.4"/><circle cx="82" cy="72" r="2"/><circle cx="50" cy="60" r="1.8"/></g>`],
  T09: ['stars', 22, 20,
    `<path d="M18 66Q20 30 48 30Q76 32 76 66z"/><path d="M72 52Q84 38 94 46Q98 58 88 64Q80 68 72 66z"/><path d="M24 64H40V82H26zM56 64H72V82H58z"/><path d="M20 60L6 66L20 70z"/><path @S stroke-width="4" d="M62 46L74 22"/><path d="M70 26L86 6L84 28z"/>`,
    `<path @K stroke="@r" stroke-width="1.4" opacity=".85" d="M22 56H74M26 46H70M34 37H62M40 30V37M54 30V37M32 37V46M48 37V46M62 37V46M40 46V56M56 46V56M30 56V65M48 56V65M64 56V65"/><path d="M24 54Q28 38 44 34Q32 42 30 56z" fill="@h"/><circle cx="87" cy="51" r="2.4" fill="@s"/><path d="M72 25L84 10L83 26z" fill="@s"/><ellipse cx="48" cy="90" rx="34" ry="5" fill="@a" opacity=".85"/><path d="M40 90a6 3 0 1012 0a8 3 0 01-12 0z" fill="@s"/>`],
  T10: ['deep', 50, 6,
    `<path d="M50 14Q60 30 98 40Q76 56 62 62Q56 70 52 80L50 98L48 80Q44 70 38 62Q24 56 2 40Q40 30 50 14z"/><path d="M44 20L39 6L49 16zM56 20L61 6L51 16z"/>`,
    `<path d="M24 43Q29 33 34 43V53H24z" fill="@a"/><path d="M37 39Q42.5 27 48 39V58H37z" fill="@s"/><path d="M52 39Q57.5 27 63 39V58H52z" fill="@s"/><path d="M66 43Q71 33 76 43V53H66z" fill="@a"/><path stroke="@i" stroke-width="1.3" d="M42.5 30V58M57.5 30V58M37 46H48M52 46H63M29 36V53M71 36V53"/><circle cx="12" cy="41" r="2" fill="@a"/><circle cx="88" cy="41" r="2" fill="@a"/><circle cx="46" cy="22" r="1.6" fill="@s"/><circle cx="54" cy="22" r="1.6" fill="@s"/><path @K stroke="@r" stroke-width="1.3" d="M50 64V94"/>`],
  T11: ['deep', 50, 50,
    `<path d="M26 14H74V86H26z"/><rect x="18" y="8" width="64" height="11" rx="5.5"/><rect x="18" y="81" width="64" height="11" rx="5.5"/>`,
    `<rect x="29" y="19" width="42" height="62" fill="@r"/><path @K stroke="@i" stroke-width="4" d="M50 30V68M36 34Q36 50 50 50Q64 50 64 34"/><path d="M50 22l5 9H45zM36 26l4 8h-8zM64 26l4 8h-8z" fill="@i"/><path d="M58 66l4 14 4-5 5 4-5-13z" fill="@a"/><circle cx="62" cy="64" r="7" fill="@a"/><circle cx="62" cy="64" r="3" fill="@s"/><rect x="21" y="10" width="58" height="3" rx="1.5" fill="@h"/><rect x="21" y="83" width="58" height="3" rx="1.5" fill="@h"/><path @K stroke="@h" stroke-width="1.5" d="M34 74H50M34 60H42"/>`],
  T12: ['rain', 84, 44,
    `<rect x="16" y="44" width="68" height="31" rx="8"/><circle cx="30" cy="82" r="10"/><circle cx="50" cy="82" r="10"/><circle cx="70" cy="82" r="10"/><rect x="43" y="28" width="14" height="18"/><path d="M20 30Q18 15 33 15Q38 2 52 7Q67 1 71 15Q86 15 82 30z"/>`,
    `<circle cx="50" cy="59" r="10" fill="@s"/><circle cx="50" cy="59" r="10" fill="none" stroke="@a" stroke-width="2.6"/><path stroke="@i" stroke-width="2.2" stroke-linecap="round" d="M50 59L56 53"/><g fill="@a"><circle cx="30" cy="82" r="3.6"/><circle cx="50" cy="82" r="3.6"/><circle cx="70" cy="82" r="3.6"/></g><g fill="@r"><circle cx="24" cy="50" r="1.5"/><circle cx="76" cy="50" r="1.5"/><circle cx="24" cy="68" r="1.5"/><circle cx="76" cy="68" r="1.5"/></g><path d="M26 27Q26 20 34 20Q40 12 50 14Q38 18 36 27z" fill="@h"/><path @K stroke="@s" stroke-width="1.8" d="M24 33l-3 9M34 33l-3 9M66 33l-3 9M76 33l-3 9M14 36l-2 6M88 34l-2 6"/><path @K stroke="@h" stroke-width="3" d="M22 58H36M64 58H78"/>`],

  // Round 9: the Salvage cards.
  N25: ['sea', 22, 20,
    `<path d="M10 60H70L61 78H20z"/><rect x="24" y="44" width="18" height="17" rx="2"/><path d="M22 45L33 36L44 45z"/><path @S stroke-width="3.6" d="M48 61V24L86 38"/><path @S stroke-width="1.6" d="M86 38V52M48 30L62 60"/><path d="M79 52H93L90 70H82z"/><path d="M62 80H76L73 96H65z"/><path d="M0 88L20 82L22 86L2 93zM84 90L99 84L100 88L86 95z"/>`,
    `<circle cx="86" cy="61" r="13" fill="@s" opacity=".3"/><path d="M82 55H90L88.500 67H83.500z" fill="@s"/><circle cx="69" cy="88" r="11" fill="@s" opacity=".25"/><path d="M65 83H73L71.500 93H66.500z" fill="@a"/><rect x="28" y="49" width="10" height="6" fill="@s"/><path d="M14 62H67L65 67H17z" fill="@h"/><path @K stroke="@r" stroke-width="1.3" d="M50 26L84 38.500"/><circle cx="86" cy="38" r="2.2" fill="@r"/><path @K stroke="@s" stroke-width="1.2" opacity=".75" d="M4 98H22M34 92H54M80 78H96"/>`],
  K13: ['stacks', 50, 46,
    `<path d="M50 8L90 44L50 80L10 44z" opacity=".5"/><circle cx="50" cy="8" r="4.500"/><circle cx="90" cy="44" r="4.500"/><circle cx="10" cy="44" r="4.500"/><path @S stroke-width="3.2" d="M50 80Q46 92 28 97"/>`,
    `<g @K stroke="@a" stroke-width="1.7"><path d="M50 8L90 44L50 80L10 44zM30 26L70 62M70 26L30 62M40 17L80 53M60 17L20 53M20 35L60 71M80 35L40 71"/></g><circle cx="50" cy="44" r="15" fill="@s" opacity=".35"/><path d="M41 44L47 35L57 37L60 46L52 53L43 51z" fill="@s"/><path d="M46 44L49 39.500L54.500 41L55.500 46L51 49z" fill="@a"/><g fill="@s"><circle cx="68" cy="28" r="1.5"/><circle cx="32" cy="60" r="1.3"/><circle cx="74" cy="58" r="1.1"/><circle cx="26" cy="30" r="1"/></g><g fill="@r"><circle cx="50" cy="8" r="2"/><circle cx="90" cy="44" r="2"/><circle cx="10" cy="44" r="2"/></g>`],
  T13: ['rain', 16, 30,
    `<path d="M26 42Q26 24 43 24Q60 24 60 42V60Q68 72 66 94H18Q16 72 26 60z"/><rect x="32" y="8" width="22" height="17" rx="6"/><path @S stroke-width="8" d="M56 46L70 52"/><path d="M64 28L96 34V62Q92 82 79 90Q66 82 64 62z"/><path d="M82 6L99 11L94 25L80 20z"/>`,
    `<rect x="36" y="14" width="14" height="4" rx="2" fill="@s"/><path d="M31 42Q31 30 42 29Q36 38 36 58z" fill="@h"/><circle cx="43" cy="50" r="4.200" fill="@a"/><path d="M68 32L92 37V61Q89 77 79 84Q69 77 68 61z" fill="@h"/><path @K stroke="@s" stroke-width="1.7" d="M68 46L92 51M80 34.500V62M71 68L89 72"/><path @K stroke="@i" stroke-width="1.3" d="M86 40l-3 5 4 3M73 54l3 4"/><path d="M84.500 9.500L95.500 13L92.500 21.500L83 18z" fill="@a"/><g fill="@s"><circle cx="71.500" cy="36" r="1.3"/><circle cx="89" cy="41" r="1.3"/><circle cx="79" cy="79" r="1.3"/></g><path @K stroke="@s" stroke-width="1.2" stroke-dasharray="2 3" opacity=".8" d="M88 24L86 32"/>`],

  // Round 10: the Slipstream cards.
  N26: ['stars', 80, 24,
    `<path d="M14 62Q46 74 88 56L78 70Q48 82 24 72z"/><path @S stroke-width="3" d="M50 68V26"/><path d="M52 28Q74 40 54 60z"/><path d="M48 32Q34 44 46 60z" opacity=".8"/><path d="M4 90Q30 84 52 90T100 86V100H4z" opacity=".7"/>`,
    `<g @K stroke="@s" opacity=".55"><ellipse cx="50" cy="50" rx="46" ry="30" stroke-width="1.4"/><ellipse cx="50" cy="50" rx="36" ry="22" stroke-width="1.1" stroke-dasharray="14 7"/><ellipse cx="50" cy="50" rx="26" ry="14" stroke-width=".9" stroke-dasharray="6 9"/></g><path d="M54 31Q69 41 56 57z" fill="@s"/><path d="M47 36Q38 45 45 57z" fill="@a"/><path d="M18 64Q46 74 84 59L82 62Q48 77 22 68z" fill="@r"/><path @K stroke="@r" stroke-width="1.8" d="M2 44H20M6 54H16M80 76H98M86 68H96M0 34H10"/><path @K stroke="@a" stroke-width="2.4" d="M8 70Q30 60 44 78"/><g fill="@s"><circle cx="24" cy="30" r="1.3"/><circle cx="76" cy="78" r="1.2"/><circle cx="90" cy="46" r="1"/></g>`],
  K14: ['stacks', 22, 22,
    `<path d="M30 46Q30 30 44 30Q58 30 58 46V58Q68 70 66 96H22Q20 70 30 58z"/><circle cx="44" cy="20" r="12"/><path @S stroke-width="7" d="M56 48L74 34"/><path d="M68 16Q70 8 78 8Q86 8 88 16L92 34H64z"/><circle cx="78" cy="38" r="3.4"/>`,
    `<path d="M35 16Q44 10 53 16L51 27Q44 31 37 27z" fill="@a"/><path d="M38 19h5v3h-5zM46 19h5v3h-5z" fill="@i"/><path @K stroke="@i" stroke-width="1.2" d="M41 26Q44 28 47 26"/><path d="M70 17Q72 11 78 11Q84 11 86 17L89 31H67z" fill="@r"/><path @K stroke="@s" stroke-width="2" d="M73 27Q73 18 78 15"/><path @K stroke="@s" stroke-width="5" d="M78 42Q80 62 62 70T40 92" opacity=".45"/><path @K stroke="@s" stroke-width="2.4" d="M78 42Q80 62 62 70T40 92"/><path @K stroke="@a" stroke-width="1.4" d="M82 46Q88 60 74 72"/><path d="M33 46Q33 36 43 35Q38 44 38 58z" fill="@h"/><g fill="@s"><circle cx="86" cy="52" r="1.5"/><circle cx="70" cy="80" r="1.4"/><circle cx="52" cy="84" r="1.1"/><circle cx="90" cy="66" r="1"/><circle cx="30" cy="88" r="1.6"/></g><path @K stroke="@r" stroke-width="1.6" d="M94 12q5 8 0 18M60 12q-5 8 0 18"/>`],
  T14: ['harbor', 78, 18,
    `<path d="M34 40Q34 24 48 24Q62 24 62 40L72 92H22z"/><path d="M30 26Q48 2 66 26Q48 18 30 26z"/><path @S stroke-width="5" d="M60 44L80 26"/><path @S stroke-width="2" d="M80 26L90 12"/><path d="M0 84H30V92H0zM70 86H100V94H70z"/>`,
    `<path d="M40 30Q48 24 56 30L54 38Q48 41 42 38z" fill="@h"/><circle cx="45" cy="33" r="1.4" fill="@s"/><circle cx="51" cy="33" r="1.4" fill="@s"/><path d="M38 44Q38 36 46 35Q42 46 40 86H30z" fill="@h"/><circle cx="90" cy="12" r="3" fill="@s"/><circle cx="90" cy="12" r="7" fill="@s" opacity=".3"/><g @K stroke="@s" stroke-width="2"><path d="M90 12Q70 0 46 8T8 30"/><path d="M90 12Q98 40 84 58T78 84" opacity=".85"/><path d="M90 12Q60 22 30 52T6 80" opacity=".7"/></g><g @K stroke="@a" stroke-width="1.2"><path d="M86 16Q66 8 46 14"/><path d="M92 20Q96 40 86 54"/></g><g fill="@s"><circle cx="8" cy="30" r="2"/><circle cx="78" cy="84" r="2"/><circle cx="6" cy="80" r="2"/></g><path d="M2 85H28V87H2zM72 87H98V89H72z" fill="@r"/><path @K stroke="@s" stroke-width="1.1" opacity=".7" d="M14 40l-2 7M24 16l-2 6M64 66l-2 7M90 70l-2 6"/>`],

  // Round 11: the Flotilla cards.
  N27: ['sea', 80, 20,
    `<circle cx="40" cy="30" r="9"/><path d="M32 40Q40 36 50 42L58 62L46 66L40 54L34 70L22 90H12L24 64z"/><path d="M46 64L62 78L74 92H62L44 74z"/><path @S stroke-width="4" d="M48 44L66 32"/><path @S stroke-width="2.5" d="M66 36V6"/><path d="M66 6L96 14L66 24z"/><path @S stroke-width="4" d="M34 44L18 52"/>`,
    `<path d="M68 9L90 14.500L68 21z" fill="@a"/><path d="M68 12L80 14.500L68 18z" fill="@s"/><path d="M34 26Q40 20 47 26Q41 27 34 26z" fill="@a"/><path d="M36 44Q42 40 48 45L52 58L46 60z" fill="@h"/><path @K stroke="@r" stroke-width="1.5" d="M26 66L16 88M50 70L66 88"/><path @K stroke="@s" stroke-width="1.4" opacity=".75" d="M2 34H16M0 44H12M4 60H14M78 50H96M84 60H98"/><g fill="@a"><path d="M6 16l10 3-10 3zM22 8l8 2.500-8 2.500z"/></g><g fill="@s"><circle cx="90" cy="40" r="1.2"/><circle cx="10" cy="76" r="1.2"/></g>`],
  K15: ['stacks', 78, 22,
    `<circle cx="46" cy="22" r="11"/><path d="M30 44Q30 32 46 32Q62 32 62 44V58H30z"/><ellipse cx="46" cy="68" rx="30" ry="9"/><path d="M16 68V86Q46 100 76 86V68z"/><path @S stroke-width="5" d="M32 42L14 30M60 42L82 34"/><path @S stroke-width="3" d="M14 30L26 58M82 34L64 60"/>`,
    `<ellipse cx="46" cy="68" rx="26" ry="6.500" fill="@a"/><ellipse cx="46" cy="68" rx="15" ry="3.500" fill="@s"/><path @K stroke="@r" stroke-width="1.6" d="M18 74Q46 86 74 74M22 82l8-8 8 11 8-10 8 10 8-11 8 8"/><path d="M38 18Q46 12 54 18L52 26Q46 29 40 26z" fill="@h"/><path d="M41 20h4v2.500h-4zM47 20h4v2.500h-4z" fill="@s"/><circle cx="26" cy="58" r="3" fill="@s"/><circle cx="64" cy="60" r="3" fill="@s"/><g @K stroke="@s" stroke-width="1.6" opacity=".8"><path d="M6 60Q2 68 6 76M86 60q5 8 0 16M-2 54Q-8 68-2 82M94 54q8 14 0 28"/></g><g fill="@s"><circle cx="30" cy="50" r="1.3"/><circle cx="60" cy="50" r="1.2"/><circle cx="46" cy="56" r="1.5"/><circle cx="72" cy="48" r="1"/><circle cx="18" cy="46" r="1"/></g>`],
  T15: ['deep', 50, 16,
    `<path d="M36 40Q36 22 50 22Q64 22 64 40L72 94H28z"/><path d="M34 24Q50 4 66 24Q50 16 34 24z"/><path @S stroke-width="5" d="M38 46L24 34M62 46L76 34"/><path d="M2 96Q6 70 16 70Q26 70 30 96zM70 96Q74 70 84 70Q94 70 98 96z" opacity=".85"/>`,
    `<path d="M42 30Q50 24 58 30L56 38Q50 41 44 38z" fill="@h"/><ellipse cx="50" cy="35" rx="2.600" ry="3.200" fill="@s"/><path d="M41 46Q41 38 49 37Q45 48 44 88H34z" fill="@h"/><g @K stroke="@s" stroke-width="1.8"><path d="M4 66Q16 40 28 66"/><path d="M72 66Q84 40 96 66"/><path d="M30 20Q50 -8 70 20"/></g><g @K stroke="@a" stroke-width="1.2" opacity=".9"><path d="M8 60Q16 46 24 60"/><path d="M76 60Q84 46 92 60"/><path d="M36 14Q50 -2 64 14"/></g><g @K stroke="@s" stroke-width="1.3" opacity=".7"><path d="M24 34Q18 26 20 16M76 34Q82 26 80 16"/></g><g fill="@s"><circle cx="20" cy="14" r="1.8"/><circle cx="80" cy="14" r="1.8"/><circle cx="16" cy="80" r="1.5"/><circle cx="84" cy="80" r="1.5"/><circle cx="50" cy="58" r="2.200"/></g><path d="M10 84h12v2H10zM78 84h12v2H78z" fill="@r"/>`],

  // Round 12: the Resound cards.
  N28: ['sea', 50, 30,
    `<ellipse cx="50" cy="66" rx="26" ry="15"/><path @S stroke-width="5" d="M30 60L14 40M70 60L86 40"/><path @S stroke-width="4" d="M14 40V12M6 14V30Q14 38 22 30V14M86 40V12M78 14V30Q86 38 94 30V14"/><path @S stroke-width="4" d="M28 74L10 84M32 80L18 94M72 74L90 84M68 80L82 94"/><path @S stroke-width="3" d="M42 52V40M58 52V40"/><circle cx="42" cy="38" r="4"/><circle cx="58" cy="38" r="4"/>`,
    `<ellipse cx="50" cy="65" rx="21" ry="10.500" fill="@a"/><path d="M32 64Q50 52 68 64Q50 58 32 64z" fill="@s"/><circle cx="42" cy="38" r="2" fill="@s"/><circle cx="58" cy="38" r="2" fill="@s"/><path @K stroke="@i" stroke-width="1.6" d="M42 70Q50 75 58 70"/><g @K stroke="@s" stroke-width="1.6" opacity=".85"><path d="M2 8Q-2 20 2 32M26 8Q30 20 26 32M74 8Q70 20 74 32M98 8Q102 20 98 32"/></g><g @K stroke="@a" stroke-width="1.1" opacity=".8"><path d="M30 6Q34 20 30 34M70 6Q66 20 70 34"/></g><g fill="@s"><circle cx="50" cy="16" r="1.6"/><circle cx="44" cy="24" r="1.1"/><circle cx="57" cy="8" r="1.2"/></g><path @K stroke="@r" stroke-width="1.4" d="M36 80Q50 86 64 80"/>`],
  K16: ['stacks', 30, 22,
    `<circle cx="34" cy="22" r="10"/><path d="M20 44Q20 32 34 32Q48 32 50 44L54 92H14z"/><path @S stroke-width="5" d="M44 40L62 22"/><path d="M56 8H78V22H56z"/><path d="M52 62H98V72H88Q84 80 88 88H96V96H56V88H64Q68 80 62 72H52z"/><path d="M52 62L42 66L52 70z"/>`,
    `<path d="M27 18Q34 12 41 18L39 26Q34 29 29 26z" fill="@h"/><ellipse cx="34" cy="25" rx="2.400" ry="2.800" fill="@s"/><path d="M24 46Q24 38 32 37Q28 50 27 88H19z" fill="@h"/><path d="M58 10H76V20H58z" fill="@a"/><path d="M60 12H68V15H60z" fill="@s"/><path d="M54 64H96V67H54z" fill="@s"/><path d="M66 74Q70 80 66 86M86 74Q82 80 86 86" @K stroke="@r" stroke-width="1.5"/><g @K stroke="@s" stroke-width="1.7" opacity=".85"><path d="M46 14Q52 20 48 28M4 14Q-2 24 4 34M-4 8Q-12 24-4 40"/><path d="M74 44Q82 50 90 44M70 52Q82 60 94 52"/></g><g fill="@s"><circle cx="76" cy="58" r="1.6"/><circle cx="84" cy="36" r="1.2"/><circle cx="68" cy="34" r="1.4"/><circle cx="92" cy="30" r="1"/><circle cx="60" cy="46" r="1.1"/></g>`],
  T16: ['deep', 76, 22,
    `<path d="M22 44Q22 26 36 26Q50 26 50 44L58 94H14z"/><path d="M18 28Q36 6 54 28Q36 20 18 28z"/><path @S stroke-width="4" d="M40 40L92 20"/><path @S stroke-width="5" d="M44 50L60 34M30 52L52 38"/><path d="M0 96Q4 78 12 78Q20 78 22 96zM62 96Q68 74 78 74Q90 74 96 96z" opacity=".85"/><path @S stroke-width="2.5" d="M74 76V56M84 76V50"/>`,
    `<path d="M28 34Q36 28 44 34L42 42Q36 45 30 42z" fill="@h"/><ellipse cx="38" cy="38" rx="2.200" ry="2.600" fill="@s"/><path d="M26 50Q26 42 34 41Q30 52 29 90H20z" fill="@h"/><path @K stroke="@a" stroke-width="1.6" d="M44 38.500L90 20.800"/><g fill="@s"><circle cx="56" cy="33" r="1.3"/><circle cx="66" cy="29" r="1.3"/><circle cx="76" cy="25" r="1.3"/></g><g @K stroke="@s" stroke-width="1.7"><path d="M92 14Q98 20 94 28"/><path d="M98 8Q106 20 100 34" opacity=".8"/></g><g fill="@s"><path d="M80 6q3 4 0 6q-3-2 0-6zM66 10q2.500 3.500 0 5q-2.500-1.500 0-5zM90 40q2.500 3.500 0 5q-2.500-1.500 0-5z"/></g><circle cx="74" cy="54" r="2.600" fill="@a"/><circle cx="84" cy="48" r="2.600" fill="@a"/><path d="M4 86h12v2H4zM70 84h18v2H70z" fill="@r"/><path @K stroke="@s" stroke-width="1.100" opacity=".7" d="M60 60l-2 7M96 56l-2 6M8 60l-2 7"/>`],

  // Round 13: the Vigil cards.
  N29: ['sea', 22, 20,
    `<ellipse cx="52" cy="50" rx="17" ry="13"/><path d="M40 46Q30 30 40 18Q46 10 54 16L74 22L54 24Q46 26 50 40z"/><path d="M62 54Q78 58 86 70L68 62z"/><path @S stroke-width="3" d="M50 62V94M56 62L60 74L52 80"/><path @S stroke-width="2" d="M72 23V34"/><path d="M66 34H78L80 50H64z"/><path d="M42 94H60V97H42z"/>`,
    `<path d="M67 37H77L78 48H66z" fill="@s"/><path d="M70 40Q72 36 74 40Q75 45 72 46Q69 45 70 40z" fill="@a"/><circle cx="46" cy="18" r="1.8" fill="@s"/><path d="M40 50Q52 42 66 52Q52 50 40 50z" fill="@h"/><path d="M38 20Q30 14 26 4" @K stroke="@a" stroke-width="1.6"/><g @K stroke="@s" stroke-width="1.3" opacity=".8"><path d="M58 30Q72 24 86 30M56 56Q72 64 88 54"/></g><g @K stroke="@r" stroke-width="1.4" opacity=".8"><path d="M20 96Q36 90 50 96M54 96Q68 91 84 96M8 88Q18 85 28 88"/></g><g fill="@s"><circle cx="88" cy="40" r="1.2"/><circle cx="60" cy="44" r="1"/><circle cx="84" cy="12" r="1.3"/><circle cx="10" cy="40" r="1"/></g>`],
  K17: ['stacks', 74, 20,
    `<path d="M14 70Q10 48 34 46Q60 44 70 56Q80 66 70 74Q62 80 52 74Q60 70 58 64Q50 56 34 58Q24 60 26 70Q28 80 44 82L78 84Q90 84 94 76Q92 92 78 92L40 92Q16 90 14 70z"/><path d="M62 50Q70 36 84 40Q94 44 90 54Q84 62 70 58z"/><path @S stroke-width="4" d="M30 50L22 38M46 46L44 32M34 88L28 98M62 90L66 99"/><path d="M0 100Q10 86 24 92Q40 84 56 94Q72 86 100 96V100z" opacity=".9"/>`,
    `<circle cx="82" cy="47" r="2.4" fill="@s"/><path d="M68 54Q78 58 88 52" @K stroke="@i" stroke-width="1.3"/><g fill="@a"><circle cx="30" cy="54" r="2.6"/><circle cx="42" cy="51" r="2.6"/><circle cx="54" cy="54" r="2.4"/><circle cx="22" cy="64" r="2.4"/><circle cx="26" cy="78" r="2.4"/><circle cx="42" cy="86" r="2.4"/><circle cx="60" cy="88" r="2.4"/><circle cx="78" cy="88" r="2.2"/></g><g fill="@s"><circle cx="36" cy="52" r="1.2"/><circle cx="48" cy="52" r="1.2"/><circle cx="24" cy="71" r="1.1"/><circle cx="34" cy="83" r="1.1"/><circle cx="51" cy="87" r="1.1"/><circle cx="69" cy="88" r="1.1"/></g><g fill="@s" opacity=".9"><path d="M40 30q3-7 0-12q7 6 3 13zM58 34q2-5 0-9q5 5 2 10zM20 34q2-5 0-8q5 4 2 9z"/></g><g @K stroke="@a" stroke-width="1.3" opacity=".8"><path d="M6 96Q14 90 22 96M30 96Q40 89 52 97M62 96Q74 90 90 97"/></g>`],
  T17: ['deep', 24, 16,
    `<path d="M30 46Q30 26 46 26Q62 26 62 46L70 78H22z"/><path d="M26 30Q46 6 66 30Q46 22 26 30z"/><path d="M56 56L92 50L94 72L58 76z"/><path @S stroke-width="4" d="M52 50L74 58"/><path @S stroke-width="2" d="M74 58L84 36"/><path d="M0 80H100V84H0z"/><path d="M26 86H66L60 98H32z" opacity=".5"/>`,
    `<path d="M38 36Q46 30 54 36L52 44Q46 47 40 44z" fill="@h"/><ellipse cx="48" cy="40" rx="2.300" ry="2.700" fill="@s"/><path d="M34 52Q34 44 42 43Q38 54 37 76H27z" fill="@h"/><path d="M60 58L90 53L91 69L61 73z" fill="@s"/><g @K stroke="@i" stroke-width="1.2" opacity=".75"><path d="M64 61L80 58.500M64 65L86 62M65 69L78 67"/></g><path d="M84 36q4-6 2-12q-6 4-4 12z" fill="@a"/><g @K stroke="@s" stroke-width="1.3" opacity=".75"><path d="M4 88H24M70 88H96M14 93H34M62 93H88M40 96H58"/></g><g fill="@s"><circle cx="10" cy="30" r="1.3"/><circle cx="82" cy="14" r="1.5"/><circle cx="72" cy="26" r="1"/><circle cx="14" cy="56" r="1.1"/><circle cx="90" cy="40" r="1"/></g><path d="M2 80H98" @K stroke="@a" stroke-width="1.2"/>`],

  // Round 14: the Grit cards.
  N30: ['harbor', 76, 18,
    `<circle cx="50" cy="60" r="20"/><path @S stroke-width="4" d="M50 38V16M36 44L22 26M64 44L78 26M30 58L8 54M70 58L92 54M34 74L18 88M66 74L82 88"/><path d="M6 92Q30 82 50 86Q72 82 96 92V100H6z" opacity=".9"/>`,
    `<circle cx="50" cy="60" r="12" fill="@h"/><circle cx="44" cy="58" r="2.4" fill="@s"/><circle cx="56" cy="58" r="2.4" fill="@s"/><path @K stroke="@i" stroke-width="1.5" d="M45 66Q50 69 55 66"/><g fill="@a"><path d="M50 8l2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1z"/><path d="M20 18l1.5 4 4 .5-3 2.5 1 4-3.5-2-3.5 2 1-4-3-2.5 4-.5z"/><path d="M80 18l1.5 4 4 .5-3 2.5 1 4-3.5-2-3.5 2 1-4-3-2.5 4-.5z"/></g><g @K stroke="@s" stroke-width="1.3" opacity=".8"><path d="M50 38V22M36 44L25 30M64 44L75 30"/></g><g @K stroke="@r" stroke-width="1.3" opacity=".8"><path d="M10 95Q24 90 38 95M58 95Q72 90 90 95"/></g>`],
  K18: ['stacks', 24, 18,
    `<ellipse cx="46" cy="58" rx="28" ry="18"/><path d="M66 46Q84 42 92 56Q94 66 84 68L68 70z"/><path d="M22 44L28 30L34 42L40 28L46 40L52 28L58 42z"/><path @S stroke-width="6" d="M28 72V90M42 76V92M56 76V92M68 70V88"/><path d="M84 62Q92 54 90 46Q96 54 90 66z"/><path d="M18 56Q8 52 6 44Q10 48 20 50z"/>`,
    `<circle cx="80" cy="53" r="2.2" fill="@s"/><g @K stroke="@a" stroke-width="2"><path d="M30 52L38 58L34 66M48 48L54 56L50 64L56 70M64 54L60 62"/></g><g @K stroke="@s" stroke-width="1"><path d="M31 53L37 58M49 50L53 56"/></g><path d="M86 62Q91 56 90 50" @K stroke="@s" stroke-width="1.6"/><g fill="@a"><circle cx="14" cy="30" r="1.6"/><circle cx="70" cy="26" r="1.4"/><circle cx="90" cy="34" r="1.2"/></g><g fill="@s" opacity=".9"><path d="M40 22q3-6 0-11q6 5 3 12zM56 20q2-5 0-9q5 5 2 10z"/></g><g @K stroke="@r" stroke-width="1.4" opacity=".8"><path d="M8 96Q26 91 44 96M52 96Q70 91 92 96"/></g>`],
  T18: ['deep', 78, 16,
    `<path d="M14 66Q16 30 50 28Q84 30 86 66z"/><path d="M82 58Q96 52 98 62Q96 70 84 68z"/><path d="M20 66H34L32 82H18zM64 66H80L82 82H68z"/><path d="M12 62Q4 62 2 68L14 68z"/><path d="M36 30L40 18L46 28zM54 27L60 14L66 30z"/><path d="M0 84H100V88H0z" opacity=".8"/>`,
    `<path d="M22 60Q26 38 50 35Q74 38 78 60z" fill="@h"/><g @K stroke="@i" stroke-width="1.4" opacity=".8"><path d="M50 35V60M36 39L32 60M64 39L68 60M26 50H74"/></g><circle cx="91" cy="60" r="1.8" fill="@s"/><g fill="@s"><path d="M40 20l2 5h-4zM60 17l2.5 7h-5z"/><circle cx="30" cy="44" r="1.4"/><circle cx="70" cy="46" r="1.4"/><circle cx="50" cy="31" r="1.6"/></g><g fill="@a"><circle cx="43" cy="44" r="2.6"/><circle cx="57" cy="52" r="2.2"/></g><g @K stroke="@s" stroke-width="1.3" opacity=".75"><path d="M4 93H26M40 95H62M72 93H96"/></g><g fill="@s"><circle cx="12" cy="20" r="1.3"/><circle cx="86" cy="26" r="1.1"/><circle cx="24" cy="12" r="1"/></g>`],

  // Round 16: the Sortie cards.
  N31: ['harbor', 20, 20,
    `<path d="M18 70Q30 44 56 42Q70 40 78 30Q88 28 92 38Q90 48 78 50Q72 62 56 66Q40 70 30 80z"/><path d="M22 68Q6 62 4 44Q12 54 26 58z"/><path d="M80 31L78 20L86 28zM88 31L92 22L93 34z"/><path @S stroke-width="4" d="M40 68L34 88M58 64L62 84M70 54L82 66"/><path @S stroke-width="2.5" d="M82 66Q90 70 88 78Q84 82 80 76"/><path d="M0 90H100V94H0z" opacity=".8"/>`,
    `<circle cx="85" cy="36" r="2" fill="@s"/><path d="M90 40L95 41L90 43z" fill="@a"/><path d="M34 62Q46 50 62 48Q48 56 40 68z" fill="@h"/><path d="M52 40L60 30L66 42z" fill="@a"/><path @K stroke="@s" stroke-width="1.4" d="M56 38L60 33"/><path @K stroke="@r" stroke-width="1.5" d="M8 48Q12 56 22 60"/><g @K stroke="@s" stroke-width="1.3" opacity=".8"><path d="M82 66Q89 70 87 77"/></g><g fill="@s"><circle cx="14" cy="14" r="1.2"/><circle cx="46" cy="16" r="1"/><circle cx="66" cy="10" r="1.3"/></g><g @K stroke="@r" stroke-width="1.3" opacity=".7"><path d="M6 97H30M44 97H70M80 97H96"/></g>`],
  K19: ['stacks', 74, 20,
    `<path d="M8 72H78L92 62L84 84Q50 92 16 84z"/><path d="M40 72V40Q40 30 48 30Q56 30 56 40V72z"/><circle cx="48" cy="24" r="8"/><path @S stroke-width="3.5" d="M30 66L96 22"/><path d="M96 22L84 22L90 32z"/><path d="M62 44L80 40L76 52L64 54z"/><path d="M0 90Q26 82 50 88Q76 82 100 90V100H0z" opacity=".85"/>`,
    `<path d="M43 22H53V26H43z" fill="@s"/><path d="M42 40Q42 34 48 34Q44 44 44 68H42z" fill="@h"/><path d="M64 45L78 42L75 50L66 52z" fill="@a"/><path @K stroke="@s" stroke-width="1.2" d="M67 47L74 45.500"/><path d="M96 22L87 23L91 30z" fill="@s"/><path @K stroke="@r" stroke-width="1.4" d="M14 76H74M34 64L90 26"/><g fill="@a"><circle cx="20" cy="56" r="1.6"/><circle cx="28" cy="46" r="1.2"/><circle cx="14" cy="40" r="1.4"/></g><g fill="@s" opacity=".9"><path d="M22 34q3-6 0-11q6 5 3 12z"/></g><g @K stroke="@r" stroke-width="1.4" opacity=".8"><path d="M8 96Q26 91 44 96M56 96Q74 91 94 96"/></g>`],
  T19: ['deep', 24, 16,
    `<path d="M10 56Q30 34 58 40Q72 42 80 50Q72 62 56 66Q30 70 10 56z"/><path d="M78 48L100 30L82 54z"/><path d="M14 56L0 42L4 58L0 72z"/><path d="M40 40Q44 24 58 22Q52 32 56 42z"/><path d="M42 66Q46 78 56 80Q52 72 54 64z"/><path d="M22 84Q28 80 34 84Q28 88 22 84zM62 88Q68 84 74 88Q68 92 62 88zM80 74Q85 71 90 74Q85 77 80 74z" opacity=".8"/>`,
    `<path d="M20 54Q36 42 58 44Q40 50 28 60z" fill="@h"/><circle cx="68" cy="50" r="2.4" fill="@s"/><path d="M80 48L98 32" @K stroke="@s" stroke-width="1.8"/><path d="M44 38Q47 28 55 25Q51 32 53 40z" fill="@a"/><g @K stroke="@i" stroke-width="1.2" opacity=".7"><path d="M34 50Q36 56 34 62M44 48Q46 55 44 63"/></g><path d="M52 44Q66 40 78 50" @K stroke="@r" stroke-width="1.4" fill="none"/><g fill="@s"><circle cx="90" cy="18" r="1.3"/><circle cx="12" cy="24" r="1.1"/><circle cx="70" cy="14" r="1"/></g><g fill="@a"><circle cx="28" cy="84" r="1"/><circle cx="68" cy="88" r="1"/><circle cx="85" cy="74" r=".9"/></g>`],

  WICK: ['harbor', 50, 34,
    `<path d="M50 12Q78 50 63 73Q57 83 50 83Q43 83 37 73Q22 50 50 12z"/><path @S stroke-width="4" d="M43 80L37 94M57 80l6 14M34 60L22 54M66 60l12-6"/>`,
    `<path d="M50 24Q70 52 59 70Q55 77 50 77Q45 77 41 70Q30 52 50 24z" fill="@a"/><path d="M50 44Q60 58 54 70Q50 75 46 70Q40 58 50 44z" fill="@s"/><circle cx="44" cy="56" r="2.6" fill="@i"/><circle cx="56" cy="56" r="2.6" fill="@i"/><path @K stroke="@i" stroke-width="1.6" d="M46 64Q50 67 54 64"/>`],
  BELL: ['harbor', 50, 48,
    `<path d="M27 70Q29 28 50 24Q71 28 73 70L80 78H20z"/><circle cx="50" cy="84" r="6.5"/><rect x="16" y="8" width="68" height="8" rx="3"/><path @S stroke-width="5" d="M50 15V26"/>`,
    `<path d="M31 69Q33 32 50 28Q67 32 69 69z" fill="@a"/><path d="M26 71H74L77 75H23z" fill="@r"/><path @K stroke="@s" stroke-width="3.4" d="M38 62Q38 42 48 35"/><path stroke="@i" stroke-width="1.6" d="M33 56H67"/><circle cx="50" cy="84" r="3" fill="@s"/><path @K stroke="@s" stroke-width="2.2" opacity=".8" d="M14 46Q7 60 14 76M86 46q7 14 0 30M6 40Q-3 60 6 82M94 40q9 20 0 42"/>`],
};

const STROKE = 'stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round"';
const CAPS = 'fill="none" stroke-linecap="round" stroke-linejoin="round"';
const CACHE = new Map();

function build(crew, id) {
  const p = PAL[crew] || PAL.common;
  const [plane, sx, sy, sil, lit] = ART[id] || ART.WICK;
  const shape = sil.replace(/@S/g, STROKE);
  const tok = { s: p.sun, r: p.rim, h: p.hi, a: p.acc, i: p.ink };
  const detail = lit.replace(/@K/g, CAPS).replace(/@([srhai])/g, (_, k) => tok[k]);
  return `viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
<defs><linearGradient id="sky-${crew}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.top}"/><stop offset=".6" stop-color="${p.mid}"/><stop offset="1" stop-color="${p.low}"/></linearGradient>
<radialGradient id="halo-${crew}"><stop offset="0" stop-color="${p.sun}"/><stop offset=".25" stop-color="${p.sun}" stop-opacity=".55"/><stop offset="1" stop-color="${p.sun}" stop-opacity="0"/></radialGradient></defs>
<rect width="100" height="100" fill="url(#sky-${crew})"/>
<circle cx="${sx}" cy="${sy}" r="36" fill="url(#halo-${crew})"/><circle cx="${sx}" cy="${sy}" r="5" fill="${p.sun}" opacity=".9"/>
${(PLANE[plane] || PLANE.sea)(p)}
<g transform="translate(5 5.5) scale(.9)"><g style="color:${p.rim}" fill="currentColor" transform="translate(-1.8 -1.6)" opacity=".92">${shape}</g>
<g style="color:${p.ink}" fill="currentColor">${shape}</g>
${detail}</g>
</svg>`;
}

/** One scene per card ID in the given crew palette. */
export function sceneSvg(crew, id, cls = '') {
  const c = PAL[crew] ? crew : 'common';
  const key = c + ':' + (ART[id] ? id : 'WICK');
  let body = CACHE.get(key);
  if (!body) CACHE.set(key, (body = build(c, ART[id] ? id : 'WICK')));
  return `<svg class="${cls}" ${body}`;
}

export function cardArt(def, cls = '') {
  return sceneSvg(def && def.crew, def && def.id, cls);
}

/** IDs that have their own illustration (used by tests and the contact sheet). */
export const ART_IDS = Object.freeze(Object.keys(ART));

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
