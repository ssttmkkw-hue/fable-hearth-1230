// Matchup matrix for every sample list (two starters and the recipes).
// Seeds: the first six lists keep the cells they had when there were only six (i * 6 + j), so
// their numbers stay comparable; every cell that involves a later list gets its own block after
// those, numbered by a triangular index that does not move when more lists are added.
// `only=6` as a fifth argument limits the run to the first six lists.
// Usage: node tests/sim-archetypes.mjs [gamesPerCell] [firstSeed] [level]
// Every pair plays N games alternating who starts. Rows are the list in seat 0.
import { PRESETS, RECIPES, CARDS } from '../js/cards.js';
import { series } from './simlib.mjs';

const N = +process.argv[2] || 100, SEED = +process.argv[3] || 61000, level = process.argv[4] || 'standard';
const only = /^only=(\d+)$/.exec(process.argv[5] || '');
const lists = [...Object.values(PRESETS), ...Object.values(RECIPES)].slice(0, only ? +only[1] : undefined);
export const cellIndex = (i, j) => (j < 6 ? i * 6 + j : 36 + (j * (j + 1)) / 2 + i);
const fails = [], t0 = Date.now(), usage = {};
const wins = lists.map(() => 0), games = lists.map(() => 0);
const matrix = {}, turns = [], firstSeat = [], fatigue = [];
for (let i = 0; i < lists.length; i++) {
  matrix[lists[i].name] = {};
  for (let j = 0; j < lists.length; j++) {
    if (j < i) { matrix[lists[i].name][lists[j].name] = Math.round(10 * (100 - matrix[lists[j].name][lists[i].name])) / 10; continue; }
    const c = series(N, SEED + 1000 * cellIndex(i, j), [lists[i], lists[j]], [{ level }, { level }], fails, usage);
    matrix[lists[i].name][lists[j].name] = i === j ? `mirror, first seat ${c.firstSeatPct}` : c.seat0Pct;
    turns.push(c.medianTurns); firstSeat.push(c.firstSeatPct); fatigue.push(c.fatiguePct);
    matrix[lists[i].name]['turns vs ' + lists[j].name] = c.medianTurns;
    if (i !== j) {
      wins[i] += c.seat0Pct * c.games / 100; games[i] += c.games;
      wins[j] += c.seat1Pct * c.games / 100; games[j] += c.games;
    }
  }
}
const overall = Object.fromEntries(lists.map((l, i) => [l.name, Math.round((1000 * wins[i]) / games[i]) / 10]));
const avg = (a) => Math.round((10 * a.reduce((x, y) => x + y, 0)) / a.length) / 10;
console.log(JSON.stringify({ gamesPerCell: N, firstSeed: SEED, level, overallWinPct: overall, matrix, medianTurnsAcrossCells: avg(turns), firstSeatPctAcrossCells: avg(firstSeat), fatiguePctAcrossCells: avg(fatigue),
  playsPerGame: Object.fromEntries(Object.entries(usage).sort((a, b) => b[1] - a[1]).map(([id, n]) => [`${id} ${CARDS[id].name}`, n])), failures: fails, ms: Date.now() - t0 }, null, 1));
if (fails.length) process.exit(1);
