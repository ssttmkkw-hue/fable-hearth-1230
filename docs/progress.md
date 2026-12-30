# Windharbor Keepers · progress log

## Round 1 of 5 · Playable rules slice · 2026-12-30

### Completed

- **Static entry**: `index.html` at the root, ES modules and one stylesheet with relative URLs. No build step, no external requests, no fonts or images fetched (all art is inline SVG authored in `js/art.js`).
- **Engine** (`js/engine.js`, no DOM): seeded mulberry32 stream stored on the match, independent deck shuffles, fair seeded first seat, 3/4 opening hands, per-seat secret mulligan (replacements drawn before the set-aside cards are shuffled back), Reserve Bell for the second seat, turn start (crystal +1 to cap 10, refill, power refresh, ready, draw), bonus mana tracked separately and discarded at End Turn, hand limit 10 with revealed burn, escalating per-player fatigue through armor, five ordered slots with insertion index, Guard, Surge, Shell, Arrival, Last Light, simultaneous combat damage, temporary attack, permanent buffs, healing caps, armor, concede, terminal freeze.
- **Resolution order**: each instruction applies together, then heroes are checked, all dead minions leave together, Last Lights queue active side left to right then the other side, new deaths join the same FIFO queue, and the queue drains before the next instruction.
- **Single entry point** `apply(state, action)`: validates first and returns `{ok:false, error}` with no mutation, otherwise an ordered event list (each event carries a snapshot for playback). `legalActions`, `playInfo`, `attackInfo` and `powerInfo` are shared by the UI, the bot and the tests.
- **Cards** (`js/cards.js`): all 48 collectible definitions plus Wickling and Reserve Bell are already data-driven through a small op list, so round 2 only needs to verify them one by one rather than write them. Both keepers, both powers and both immutable starter lists are in.
- **Bot** (`js/ai.js`): legal-only baseline. Works on a determinized copy (opposing hand and both deck orders anonymised/scrambled), scores each legal action with a two-step lookahead, plays Reserve Bell only when it unlocks something, has a per-turn action cap and always falls back to End Turn. Mulligan replaces 4+ cost cards and 3-cost duplicates.
- **UI** (`js/ui.js`, `css/style.css`, `js/strings.js`): home with keeper choice (remembered in `windharbor.settings.v1`), mulligan sheet with Replace stamps and seat/Bell explanation, battle table (opponent strip, both keepers with shield-shaped health and ring armor, powers, two five-slot rows across a channel ribbon, numeric mana plus crystals and separate bonus gem, deck/hand/fatigue chips, End Turn), tap-to-inspect with full rules, keyword glossary, disabled reasons and Play, insertion-gap placement, target selection with dashed reticles and dimmed illegal targets, Guard blocker explanation, Cancel/Escape, long-press inspect for any unit, keeper info, turn banner, AI card reveal and attack intent line, lunge, damage/heal/armor/buff pops, Shell break, death, projectiles, ledger, menu with confirmed concede/leave, result sheet with Rematch / Review ledger / Home. Portrait, short-landscape (side rails) and wide layouts all keep End Turn on screen.
- Playback is driven by the event list; the rules state is already final before any animation starts. Leaving, conceding or starting a rematch bumps a match token that cancels every pending bot step and playback loop.

### Rule interpretations recorded

- **Targeted Arrival with no legal target** (Banner Tailor, Moonpool Mason on an empty row): the minion may still be played and the Arrival does nothing. When a legal target exists, choosing one is required. Targeted *spells* with no legal target are disabled with a reason. The brief's sentence could be read as disabling the minion too; that felt like a bug in play. Revisit if the stricter reading is wanted.
- Bonus mana is spent before regular crystals (no gameplay difference; both expire/refill).
- A draw is only possible when both heroes drop in one damage batch; no current card does that, so it is covered by engine logic but not reachable in normal play.

### Tests run and observed results

- `npm test` (`node --test tests/*.test.mjs`): **25 passed, 0 failed**. Covers catalog and preset integrity, both seat orders, seeded determinism, mulligan isolation and positions, Reserve Bell and bonus expiry, crystal cap, hand burn, fatigue through armor and lethal fatigue stopping further draws, the Shell example from the brief, Guard illegality without mutation, simultaneous retaliation, heroes not retaliating, one attack per turn, summoning rest and Surge, spells/powers ignoring Guard, power once per turn, Catch Rain targeting and heal cap, armor absorption, full board, summon overflow, slot insertion, temporary vs permanent buffs, targeted Arrival rules, area damage death order, chained Last Lights, terminal freeze, concede, a generic resolve of every card (cost and removal from hand), AI information hiding, three AI fixtures (lethal from power alone, hero behind Guard, no moves) and complete seeded bot duels from each seat and each keeper.
- `npm run sim` / `node tests/sim.mjs 200` (seeds 1000–1199, Iva in seat 0, starting seat alternates): 200 finished, **0 illegal actions, 0 stalls**. Iva 10, Oru 190, draws 0. First seat won 108. Median 22 turns (11 each), range 13–35, all by damage.
- Mirror check, 200 games each: Iva mirror first seat won 118/200 (median 17 turns); Oru mirror first seat won 89/200 (median 34 turns).
- Browser (headless Chrome 157 through puppeteer-core, `tests/browser.mjs`, real pointer clicks, 8x speed). Per viewport the script picks each keeper, replaces a mulligan card, plays a full match to the result sheet through the UI, reviews the ledger, presses Rematch (verifies fresh state: no log, actions, tokens, effects or darkened hero), concedes with confirmation (Defeat, reason concede), returns Home (keeper remembered), then checks that three rapid End Turn clicks pass exactly one turn, Escape closes inspect without spending, and Leave ends the match. Final code: **0 problems at 320×568, 390×844, 844×390, 768×1024 and 1440×900**, with no page errors, console errors or external requests.
  - One earlier 768×1024 run stalled for 60 s mid-match (turn never unlocked). I could not reproduce it with diagnostics on. The playback at that time awaited Web Animations `finished` promises for projectiles; pacing now uses timers only, and the two later 768×1024 runs passed. The cause is therefore probable, not proven. If it recurs, the test now prints seed, phase and last actions on a stall.
  - One 320×568 run aborted on a Chrome screenshot capture error while another Chrome job was running; rerun alone it passed.
- Nested URL and reduced motion: served the parent folder and opened `/repo/?auto=1` with `prefers-reduced-motion: reduce`; a bot-driven match reached the result sheet with no failed, 4xx or out-of-folder requests.
- Crowded fixture (two full rows, 10-card hand, armor on both heroes, bonus mana, empty enemy deck) captured and reviewed at 320×568, 390×844, 844×390, 768×1024 and 1440×900: every token, hero, power, hand card and End Turn inside the viewport, no page scroll. Token widths 54 / 66 / 66 / 106 / 99 px.

### Defects found and fixed during self-test

- A drawn card flying into the hand could intercept a tap on End Turn at 320×568. In-flight cards no longer take pointer input.
- Bold keywords split the rules text into columns on full cards. Fixed with an inner wrapper.
- Home keeper portraits overlapped their text. Fixed.
- Long empty-deck chip pushed the menu and ledger buttons off a 390 px strip. Now a short "Fatigue N" chip with the long form in keeper info.
- Short landscape: the hand overlapped the friendly row. Rebalanced sizes and row tracks.

### Known issues and limits

- **Bot-vs-bot balance is heavily skewed to Oru (about 95%).** The skew stayed between 1.5% and 8% Iva wins across 18 different bot weightings, so it is not just one bad parameter, but this bot is a shallow baseline that cannot plan Chime Captain turns or hold burn for lethal. No card numbers were changed. Judge it again in round 4 with the real search, then tune with before/after numbers if it persists. Human difficulty has not been measured.
- Oru mirror matches are long (median 34 turns). Watch game length once the AI improves.
- With 7+ cards in hand on a phone, each card shows a 26–40 px sliver (26 px at 320 px wide with 10 cards). Taps work but miss the 44 px target; the expanded hand picker is round 3.
- No drag-to-play, aiming tether or keyboard shortcuts beyond native button focus, Enter and Escape yet (round 3). No sound (round 4). Card art is a shared set of about 20 silhouettes in crew palettes, not yet one unique illustration per card (round 4).
- No deck editor, custom decks or matchup sheet yet (round 2). The opponent is always the other keeper's starter.
- Touch was exercised only through emulated pointer clicks in headless Chrome, not on a physical phone. Motion timing and frame rate were not profiled.
- Reduced motion shortens playback and removes shake/projectiles. It completes a match, but has not been reviewed visually.

### How to run

- Play: serve the repository root with any static server, e.g. `python3 -m http.server 8765`, and open `http://127.0.0.1:8765/`. Optional `?seed=123` fixes the first match's shuffle, `?speed=4` speeds playback.
- Rule tests: `npm test`. Simulation: `node tests/sim.mjs 200`.
- Browser test (development only, nothing is installed in the repo): `NODE_PATH=<dir with puppeteer-core>/node_modules node tests/browser.mjs http://127.0.0.1:8765/ 390 844 [screenshot dir]`.
- Diagnostics in the console: `__wh.seed`, `__wh.actions`, `__wh.state`, `__wh.log`.

### Next concrete task (round 2)

Build deck ownership: storage module for `windharbor.decks.v1` with validation and corrupt/blocked-write recovery, the deck shelf and editor (filters, search, histogram, copy limits, draft badge), the Play matchup sheet with opponent choice and mirror matches, and launching a match from a custom deck. Add one focused rule test per card (the definitions exist; N06–N24, K02, K05, K08, K10, K11 and T01–T12 outside the starters have only the generic resolve test so far).
