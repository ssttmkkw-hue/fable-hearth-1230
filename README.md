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
- **Challenges** (home screen): fifteen one-turn puzzles on the normal rules: win this turn, clear the board, or survive the reply. Four teach Salvage, Slipstream, Flotilla and Resound: the same cards win in one order and fail in another. Keep the Lamps teaches Vigil: the turn is survived only by not attacking. Struck Thrice chains three keywords on one spell (Grit, Resound, Slipstream). The last, Mind the Boar, is Grit from the other side: an enemy minion that pays each time you hurt it without killing it. Reset and Hint are on the table.
- **Recipes** (Decks): eighteen sample lists beside the two starters, nine more ways to play each crew, including the two Salvage lists (Ash Exchange, Wrecklight Watch), the two Slipstream lists (Bellstorm, Rainwake Choir) the two Flotilla lists (Lantern Parade, Pennant Fleet), the two Resound lists (Anvil Chorus, Reedsong), the two Vigil lists (Banked Fire, Still Water) the two Grit lists (Clinker Line, Saltback Wall) and two lists that join two keywords each (Struck Bell: Grit and Resound; Moored Fleet: Vigil and Flotilla). Play one as it is or copy it. The editor's **Deck advice** names a list's plan, points out gaps and, under **Combos**, shows up to three concrete two-card plays in the list or one card away from it; tap a name to open the card.
- **How to play** (home screen and battle menu) explains the rules, keywords and controls. Short tips appear in the status ribbon during your first duel and retire as you do each thing once.
- Keyboard: arrows move, Enter selects, Esc cancels, `E` ends the turn, `L` opens the ledger, `M` mutes.
- Menu (top left in a match): ledger, sound, **pace** (normal or quick playback), concede, leave.
- Keywords: **Guard** must be attacked first. **Shell** blocks the next damage. **Surge** may attack minions the turn it is played. **Arrival** triggers when played from hand. **Last Light** triggers on death. **Salvage** gives a bonus if one of your minions died earlier this turn: the round marker on the card in your hand lights up when it is on. **Slipstream** gives a bonus if you played a spell earlier this turn: a diamond marker, and a ribbon of light when it switches on. **Flotilla** gives a bonus if you already have three or more minions in play: a pennant marker, and three pennants rising when it switches on. **Resound** is on a minion and happens each time you play a spell while it is in play: two rose sound arcs on the minion, and the same mark on spells in your hand while it is there. **Vigil** is on a minion and happens at the end of your turn if it did not attack that turn (the turn it is played counts): a small lantern on the minion, lit until it attacks, and the same lantern on End Turn while one is still due to pay. The third and every later card you play in one turn is counted over the table as a **Chain**; it is a display only and changes no rule. **Grit** is on a minion and happens each time it takes damage and survives: three ember-red scratch marks on the minion, and a spark-star when it pays. While you aim an attack, a spell or your power, an enemy Grit minion that would survive the blow wears a red "Grit!" tag.

### Tests

- `npm test`: rules, cards, decks, storage, opponent fixtures, opponent levels, challenges, deck advice, Salvage, Slipstream, Flotilla, Resound, Vigil, Grit, the two-keyword lists and combos (Node, no browser).
- `node tests/sim.mjs 1000`: seeded starter duels between two bots, by deck and seat. `node tests/sim-custom.mjs 300`: random legal decks. `node tests/sim-matrix.mjs 400`: cross matchup, mirrors, search with and without the reply pass, plays per card. `node tests/sim-levels.mjs 150`: the three opponent levels against each other. `node tests/sim-archetypes.mjs 100`: the twenty sample lists against each other (add `61000 standard only=6` for the first six alone on their original seeds). `node tests/sim-audit.mjs 4000`: every card across random legal decks.
- Browser checks need Chrome and `puppeteer-core` somewhere on `NODE_PATH`, with the site served locally:
  `node tests/<name>.mjs http://127.0.0.1:8765/ 390 844` for `browser`, `table-browser`, `decks-browser`, `presentation-browser`, `lifecycle-browser`, `feel-browser`, `depth-browser`, `juice-browser`, `salvage-browser`, `slipstream-browser`, `flotilla-browser`, `resound-browser`, `vigil-browser`, `grit-browser`, `finish-browser` and `recipe-duel-browser`.

### Status and limits

Round 15 is in: no new keyword; two lists that join two keywords each (Struck Bell, Moored Fleet), four older lists changed by one card each to bring the weakest and strongest closer, the Mind the Boar challenge, a red tag that warns before a blow sets off an enemy Grit minion, a minion's death shown as a cut token with a rising wisp, and lanterns or ash behind the result sheet; 66 collectible cards, eleven keywords, twenty ready-made lists and fifteen challenges in all. Round 14 added the Grit keyword (a minion that pays each time it takes damage and survives), three new cards (Flint Urchin, Clinker Boar, Saltback Tortoise), two lists built on them, the Struck Thrice challenge that chains three keywords, and richer effects for a breaking Shell, fatigue and armor. Round 13 added the Vigil keyword (a minion that pays at the end of each turn it does not attack), three new cards (Nightlamp Heron, Banked Salamander, Stillwater Scribe), two lists built on them, the Keep the Lamps challenge, and richer effects for draws, healing and Last Light. Round 12 added the Resound keyword (a minion that answers every spell you play), three new cards (Tuning Crab, Anvil Chorister, Reed Piper), two lists built on them, the Ring Twice challenge, a sigil over the table for every spell, a band of light for row-wide buffs and press flecks on menu buttons. Round 11 added the Flotilla keyword, three new cards (Pennant Runner, Slag Drummer, Tidewall Cantor), two lists built on them, three challenges for the conditional keywords, a chain counter for turns of three or more cards and a larger finishing blow. Round 10 added the Slipstream keyword, three new cards (Squall Skiff, Furnace Soloist, Rainwake Conductor), two lists built on them and a Combos section in the deck advice. Round 9 added the Salvage keyword, three new cards (Quay Scavenger, Cinder Net, Breakwater Keeper) and two lists built on them. Round 8 added interaction particles in three crew families, drag trails, charge and refusal feedback, and Replace a card for full decks in the editor. Before it, iteration 7 (review prompt 3, strategic depth): three opponent levels, eight challenges, four recipe lists with a matchup matrix, deck advice in the editor and a simulated audit of the 48 cards of that time. One card differs from the original brief as a result (Skyvault Roc is 7/7 and deals 1; it was 8/8 dealing 2), and the two starter lists differ from it since round 4. The full log, measurements and known limits are in [docs/progress.md](docs/progress.md).

Known limits in short: no person has play-tested or listened to this build (all checks are automated, touch is emulated); the Tide board lists lose heavily to Kiln sweeps in bot play; matches between slow lists run long; Classic mode (seven slots, 30 cards) from the review was not built; no screen-reader pass.

All art is generated SVG written for this project and all sound is synthesized at run time; there are no third-party assets.
