# fable-hearth-1230
炉石类单人 AI 卡牌对战（Codex 写提示词，Claude Fable 5.2 多轮迭代）

## Status

Round 4 of 5 is in: a searching opponent (lethal pass plus bounded beam search), one original illustration per card, board scenery, the full motion table with a reduced-motion mode, and optional synthesized sound with a persistent mute toggle, on top of the deck editor and responsive table from earlier rounds. The two starter lists were adjusted for balance in this round; the measurements are in the progress log.

Serve the repository root with any static server (for example `python3 -m http.server 8765`) and open `index.html`. Rule, AI and storage tests: `npm test`. Seeded bot duels: `node tests/sim.mjs 200`. Details, browser checks and known limits: [docs/progress.md](docs/progress.md).
