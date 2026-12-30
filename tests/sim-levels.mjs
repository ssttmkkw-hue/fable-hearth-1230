// Do the three opponents differ in strength? Usage: node tests/sim-levels.mjs [gamesPerCell] [firstSeed]
// Each pairing plays the starter matchup from both sides and both mirrors, alternating who starts,
// so the lists and the seats cancel out and only the level differs.
import { PRESETS } from '../js/cards.js';
import { series } from './simlib.mjs';

const N = +process.argv[2] || 100, SEED = +process.argv[3] || 31000;
const only = process.argv[4];
// development: JSON of search settings laid over the first level of each pairing
const tune = process.argv[5] ? JSON.parse(process.argv[5]) : undefined;
const I = PRESETS['preset-iva'], O = PRESETS['preset-oru'];
const fails = [], report = { gamesPerCell: N, firstSeed: SEED };
const t0 = Date.now();
for (const [a, b] of [['standard', 'casual'], ['expert', 'standard'], ['expert', 'casual']]) {
  if (only && only !== `${a}-${b}`) continue;
  const cells = {
    [`${a} Iva vs ${b} Oru`]: series(N, SEED, [I, O], [{ level: a, tune }, { level: b }], fails),
    [`${a} Oru vs ${b} Iva`]: series(N, SEED + 5000, [O, I], [{ level: a, tune }, { level: b }], fails),
    [`${a} vs ${b}, Iva mirror`]: series(N, SEED + 10000, [I, I], [{ level: a, tune }, { level: b }], fails),
    [`${a} vs ${b}, Oru mirror`]: series(N, SEED + 15000, [O, O], [{ level: a, tune }, { level: b }], fails),
  };
  const all = Object.values(cells);
  const games = all.reduce((n, c) => n + c.games, 0);
  const wins = all.reduce((n, c) => n + c.seat0Pct * c.games / 100, 0);
  report[`${a} over ${b}`] = { winPct: Math.round((1000 * wins) / games) / 10, games, cells };
}
report.failures = fails; report.ms = Date.now() - t0;
console.log(JSON.stringify(report, null, 1));
if (fails.length) process.exit(1);
