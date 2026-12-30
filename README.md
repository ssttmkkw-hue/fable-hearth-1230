# fable-hearth-1230
炉石类单人 AI 卡牌对战（Codex 写提示词，Claude Fable 5.2 多轮迭代）

每轮做了什么：[每轮进展](docs/每轮进展.md)

## Windharbor Keepers

An original single-player card battler for phones and desktop browsers. Two keepers, 51 cards, 24-card decks, five board slots, a local AI opponent. Static files only: no build step, no server code, no external requests, no accounts.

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
- **Opponent skill** (matchup sheet): Casual, Standard or Expert. All three play by the same rules with the same information; they differ in how far they look ahead.
- **Challenges** (home screen): eight one-turn puzzles on the normal rules: win this turn, clear the board, or survive the reply. Reset and Hint are on the table.
- **Recipes** (Decks): eight sample lists beside the two starters, four more ways to play each crew, including the two Salvage lists (Ash Exchange, Wrecklight Watch) and the two Slipstream lists (Bellstorm, Rainwake Choir). Play one as it is or copy it. The editor's **Deck advice** names a list's plan, points out gaps and, under **Combos**, shows up to three concrete two-card plays in the list or one card away from it; tap a name to open the card.
- **How to play** (home screen and battle menu) explains the rules, keywords and controls. Short tips appear in the status ribbon during your first duel and retire as you do each thing once.
- Keyboard: arrows move, Enter selects, Esc cancels, `E` ends the turn, `L` opens the ledger, `M` mutes.
- Menu (top left in a match): ledger, sound, **pace** (normal or quick playback), concede, leave.
- Keywords: **Guard** must be attacked first. **Shell** blocks the next damage. **Surge** may attack minions the turn it is played. **Arrival** triggers when played from hand. **Last Light** triggers on death. **Salvage** gives a bonus if one of your minions died earlier this turn: the round marker on the card in your hand lights up when it is on. **Slipstream** gives a bonus if you played a spell earlier this turn: a diamond marker, and a ribbon of light when it switches on.

### Tests

- `npm test`: rules, cards, decks, storage, opponent fixtures, opponent levels, challenges, deck advice, Salvage, Slipstream and combos (Node, no browser).
- `node tests/sim.mjs 1000`: seeded starter duels between two bots, by deck and seat. `node tests/sim-custom.mjs 300`: random legal decks. `node tests/sim-matrix.mjs 400`: cross matchup, mirrors, search with and without the reply pass, plays per card. `node tests/sim-levels.mjs 150`: the three opponent levels against each other. `node tests/sim-archetypes.mjs 100`: the ten sample lists against each other (add `61000 standard only=6` for the first six alone on their original seeds). `node tests/sim-audit.mjs 4000`: every card across random legal decks.
- Browser checks need Chrome and `puppeteer-core` somewhere on `NODE_PATH`, with the site served locally:
  `node tests/<name>.mjs http://127.0.0.1:8765/ 390 844` for `browser`, `table-browser`, `decks-browser`, `presentation-browser`, `lifecycle-browser`, `feel-browser`, `depth-browser`, `juice-browser`, `salvage-browser`, `slipstream-browser` and `recipe-duel-browser`.

### Status and limits

Round 10 is in: the Slipstream keyword, three new cards (Squall Skiff, Furnace Soloist, Rainwake Conductor), two lists built on them and a Combos section in the deck advice; 54 collectible cards, seven keywords and ten ready-made lists in all. Round 9 added the Salvage keyword, three new cards (Quay Scavenger, Cinder Net, Breakwater Keeper) and two lists built on them. Round 8 added interaction particles in three crew families, drag trails, charge and refusal feedback, and Replace a card for full decks in the editor. Before it, iteration 7 (review prompt 3, strategic depth): three opponent levels, eight challenges, four recipe lists with a matchup matrix, deck advice in the editor and a simulated audit of the 48 cards of that time. One card differs from the original brief as a result (Skyvault Roc is 7/7 and deals 1; it was 8/8 dealing 2), and the two starter lists differ from it since round 4. The full log, measurements and known limits are in [docs/progress.md](docs/progress.md).

Known limits in short: no person has play-tested or listened to this build (all checks are automated, touch is emulated); the Tide board lists lose heavily to Kiln sweeps in bot play; matches between slow lists run long; Classic mode (seven slots, 30 cards) from the review was not built; no screen-reader pass.

All art is generated SVG written for this project and all sound is synthesized at run time; there are no third-party assets.
