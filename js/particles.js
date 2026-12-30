// Cosmetic interaction particles: copper chips for Kiln, droplets and pale arcs for Tide, ivory
// flecks and brass glints for the commons. Nothing here decides or delays a rule: every particle
// is a pointer-transparent element in the effects layer, removed by a timer, and the whole set is
// capped so a busy moment degrades to fewer sparks instead of slower frames.
// Randomness is Math.random on purpose: the engine's seeded stream is never touched.

const FAMILIES = ['kiln', 'tide', 'common'];
export const familyOf = (crew) => (FAMILIES.includes(crew) ? crew : 'common');

/**
 * How each family moves. speed scales the duration, reach the distance, lift is added to the end
 * point (negative is up), curve bends the path. A particle covers most of its path by `mid`, has
 * arrived by `hold`, and only then fades while it drifts on: fast out, readable, gone.
 */
const MOTION = {
  kiln: { speed: 0.85, reach: 1.1, lift: -14, curve: 0, spin: 220, mid: 0.2, hold: 0.62 },
  tide: { speed: 1.2, reach: 0.95, lift: 16, curve: 0.42, spin: 40, mid: 0.34, hold: 0.72 },
  common: { speed: 1, reach: 0.65, lift: 6, curve: 0.12, spin: 120, mid: 0.28, hold: 0.68 },
};

/**
 * @param {{ layer: HTMLElement, after: (fn: () => void, ms: number) => unknown, dur: (ms: number) => number, reduced: { matches: boolean }, max?: number }} env
 */
export function createParticles({ layer, after, dur, reduced, max = 56 }) {
  const live = new Set();
  let topLayer = null;
  const rnd = Math.random;
  const px = (n) => n.toFixed(1) + 'px';
  /** Sheets sit above the effects layer; effects that start inside one use a second layer above them. */
  function hostFor(top) {
    if (!top) return layer;
    if (!topLayer || !topLayer.isConnected) {
      topLayer = document.createElement('div');
      topLayer.id = 'fx-top';
      topLayer.setAttribute('aria-hidden', 'true');
      document.body.append(topLayer);
    }
    return topLayer;
  }
  /** Other short-lived decorations (the older bursts) count against the same cap. */
  function track(node, ms) {
    live.add(node);
    after(() => { live.delete(node); node.remove(); }, ms);
    return node;
  }
  const room = () => Math.max(0, max - live.size);

  /**
   * Throw particles from a point.
   * mode: 'out' all round · 'cone' along `angle` within `arc` · 'skirt' low to both sides ·
   *       'in' converge on the point · 'up' rise from around the point · 'trail' one or two that drift
   */
  function emit(pt, family, o = {}) {
    if (!pt || reduced.matches) return 0;
    const fam = familyOf(family), m = MOTION[fam];
    const mode = o.mode || 'out', spread = (o.spread || 30) * m.reach, base = dur((o.ms || 220) * m.speed);
    const count = Math.min(o.count || 5, room());
    const host = hostFor(o.top);
    for (let i = 0; i < count; i++) {
      let a, d = spread * (0.5 + rnd() * 0.6), sx = 0, sy = 0, ex, ey;
      if (mode === 'cone') a = (o.angle || 0) + (rnd() - 0.5) * (o.arc || 1.4);
      else if (mode === 'skirt') a = (i % 2 ? Math.PI : 0) + (rnd() - 0.5) * 0.5 * (i % 2 ? -1 : 1) - (i % 2 ? -0.12 : 0.12);
      else a = (i / count) * Math.PI * 2 + rnd() * 0.9;
      if (mode === 'in') { sx = Math.cos(a) * d; sy = Math.sin(a) * d - (fam === 'kiln' ? 0 : 4); ex = 0; ey = 0; }
      else if (mode === 'up') { sx = (rnd() - 0.5) * spread * 1.3; sy = spread * (0.2 + rnd() * 0.3); ex = sx * 0.55; ey = sy - d * 1.5; }
      else if (mode === 'trail') { sx = (rnd() - 0.5) * 10; sy = (rnd() - 0.5) * 10; ex = sx + (rnd() - 0.5) * 12; ey = sy + m.lift * (0.8 + rnd() * 0.5); }
      else { ex = Math.cos(a) * d; ey = Math.sin(a) * d + (mode === 'skirt' ? m.lift * 0.35 : m.lift * (0.6 + rnd() * 0.6)); }
      // the bend: Tide travels on a curve, Kiln in a straight line
      const dx = ex - sx, dy = ey - sy, bend = m.curve * (i % 2 ? 1 : -1) * (mode === 'trail' ? 0 : 1);
      const mx = sx + dx * 0.58 - dy * bend, my = sy + dy * 0.58 + dx * bend - (fam === 'tide' && mode !== 'in' && mode !== 'trail' ? 5 : 0);
      const v = o.variant != null ? o.variant : i % 3;
      const n = document.createElement('i');
      n.className = `pt ${fam} v${v}${mode === 'trail' ? ' trail' : ''}`;
      n.style.left = px(pt.x); n.style.top = px(pt.y);
      host.append(n);
      // streaks and arcs point along their travel; the rest tumble
      const face = v === 2 || (fam === 'tide' && v === 1) ? Math.atan2(dy, dx) * 180 / Math.PI + 90 : rnd() * 360;
      const turn = v === 2 || (fam === 'tide' && v === 1) ? 0 : (rnd() - 0.5) * 2 * m.spin;
      const at = (x, y, r, s) => `translate(-50%,-50%) translate(${px(x)},${px(y)}) rotate(${Math.round(r)}deg) scale(${s})`;
      const grow = fam === 'tide' && v === 1 ? 1.5 : 0.4;
      const ms = base * (0.8 + rnd() * 0.4);
      const drift = mode === 'in' ? 0 : m.lift * 0.45;
      n.animate(mode === 'in'
        ? [{ transform: at(sx, sy, face, 0.6), opacity: 0 }, { transform: at(sx * 0.8 + mx * 0.2, sy * 0.8 + my * 0.2, face + turn * 0.3, 1), opacity: 1, offset: 0.25, easing: 'ease-in' }, { transform: at(ex, ey, face + turn, 0.55), opacity: 0.9, offset: 0.9 }, { transform: at(ex, ey, face + turn, 0.3), opacity: 0 }]
        : [{ transform: at(sx, sy, face, 1), opacity: 1 }, { transform: at(mx, my, face + turn * 0.5, 1), opacity: 1, offset: m.mid, easing: 'ease-out' }, { transform: at(ex, ey, face + turn * 0.9, (1 + grow) / 2 + 0.2), opacity: 0.95, offset: m.hold }, { transform: at(ex + (ex - mx) * 0.15, ey + drift, face + turn, grow), opacity: 0 }],
      { duration: ms, fill: 'forwards' });
      track(n, ms + 40);
    }
    return count;
  }
  /** A contact ripple: one expanding outline in the family's shape. Does not travel, so it is cheap. */
  function ripple(pt, family, o = {}) {
    if (!pt || reduced.matches || !room()) return;
    const n = document.createElement('i');
    n.className = `pt-ripple ${familyOf(family)}${o.cls ? ' ' + o.cls : ''}`;
    n.style.left = px(pt.x); n.style.top = px(pt.y);
    const ms = dur(o.ms || 240);
    n.style.animationDuration = ms + 'ms';
    hostFor(o.top).append(n);
    track(n, ms + 40);
  }
  /** Drop particles at once: a released drag takes its trail with it, a new table starts clean. */
  function clear(sel) {
    for (const n of [...live]) if (!sel || n.matches(sel)) { live.delete(n); n.remove(); }
  }
  return { emit, ripple, track, clear, get active() { return live.size; }, max };
}
