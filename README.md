# fable-hearth-1230
炉石类单人 AI 卡牌对战（Codex 写提示词，Claude Fable 5.2 多轮迭代）

每轮做了什么：[每轮进展](docs/每轮进展.md)

## Windharbor Keepers

An original single-player card battler for phones and desktop browsers. Two keepers, 48 cards, 24-card decks, five board slots, a local AI opponent. Static files only: no build step, no server code, no external requests, no accounts.

### Run

Serve the repository root with any static server and open `index.html`:

```
python3 -m http.server 8765
```

It also works from a nested path (for example GitHub Pages under `/fable-hearth-1230/`).

### Play

- **Home → Play** opens the matchup sheet (your deck, the opponent, Start). **Decks** opens the shelf and the editor.
- Tap a card to read it and play it, or drag it onto the board. Tap or drag one of your minions onto an enemy to attack. Tap your power, then a target. Long-press (or `I`) inspects any unit.
- On a wide screen with a mouse, hover reads a card in the side rail and a click picks it up: click the board (or a gap, or a target) to play it, click it again or press Esc to put it back.
- **How to play** (home screen and battle menu) explains the rules, keywords and controls. Short tips appear in the status ribbon during your first duel and retire as you do each thing once.
- Keyboard: arrows move, Enter selects, Esc cancels, `E` ends the turn, `L` opens the ledger, `M` mutes.
- Menu (top left in a match): ledger, sound, **pace** (normal or quick playback), concede, leave.
- Keywords: **Guard** must be attacked first. **Shell** blocks the next damage. **Surge** may attack minions the turn it is played. **Arrival** triggers when played from hand. **Last Light** triggers on death.

### Tests

- `npm test`: rules, cards, decks, storage and opponent fixtures (Node, no browser).
- `node tests/sim.mjs 1000`: seeded starter duels between two bots, by deck and seat. `node tests/sim-custom.mjs 300`: random legal decks. `node tests/sim-matrix.mjs 400`: cross matchup, mirrors, search with and without the reply pass, plays per card.
- Browser checks need Chrome and `puppeteer-core` somewhere on `NODE_PATH`, with the site served locally:
  `node tests/<name>.mjs http://127.0.0.1:8765/ 390 844` for `browser`, `table-browser`, `decks-browser`, `presentation-browser`, `lifecycle-browser` and `feel-browser`.

### Status and limits

Iteration 6 is in (review prompt 2, presentation): keyword cues on the board (Guard, Surge, Arrival, Last Light, temporary buffs, mana spent, fatigue), a closing banner with match statistics and a stored win/loss record, first-game tips and a How to Play sheet, an End Turn button that says whose turn it is, and pick-up play with a mouse on wide screens. The full log, measurements and known limits are in [docs/progress.md](docs/progress.md). The two starter lists differ from the original brief (changed for balance in round 4; details in the log).

Known limits in short: no person has play-tested or listened to this build (all checks are automated, touch is emulated); matches against the Tide starter run long; no screen-reader pass.

All art is generated SVG written for this project and all sound is synthesized at run time; there are no third-party assets.
