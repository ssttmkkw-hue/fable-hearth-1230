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

---

## Round 2 of 5 · Collection and ownership of decks · 2026-12-30

### Completed

- **Deck model and storage** (`js/decks.js`, no DOM, storage injected): legality (exactly 24, at most 2 per ID, commons plus own crew, no generated cards), add/remove with reason codes, histogram in buckets 0–7+, minion/spell totals, keeper-change impact list, name cleaning, collection search and filters. Library saved as versioned JSON under `windharbor.decks.v1` (`{version, decks:[{id, name, keeper, cards:{ID:count}}], selection:{deck, opponent}}`); settings separately under `windharbor.settings.v1` (`{muted}`).
- **Recovery**: presets are rebuilt from card data on every load and are never read from or written to disk. Unreadable JSON restores the presets, keeps the raw text under `windharbor.decks.v1.unreadable` and warns once. Damaged decks are repaired (unknown IDs, other-crew cards and bad counts dropped, counts clamped to 2, lists over 24 trimmed from the expensive end, duplicate or reserved IDs reassigned) and recoverable drafts are kept. A stale or illegal selection falls back to a starter. If reads or writes throw, the session continues in memory and a notice says changes will not persist. The round 1 keeper choice migrates to the matching starter.
- **Home**: harbor scene with lighthouse, the selected keeper and deck (portrait, mini curve, blurb, power) facing the opponent, and prominent **Play** and **Decks**. Play opens the matchup sheet: your deck with Change Deck, opponent list (Automatic = opposing crew starter, or any legal deck including an explicit mirror, labelled), the first-player explanation and Start. A duel from a fresh load is two taps (Play, Start duel). The last valid selection is remembered.
- **Deck shelf**: both starters and saved lists with curve, totals, Starter / Draft n/24 / Selected badges, and Play, Edit (Edit a copy for starters), Duplicate, Rename and Delete with confirmation. New Deck asks for a keeper first and explains the crew restriction.
- **Editor**: two-column card grid on phones (auto-fill on wider screens, persistent 350 px deck column from 900 px), sticky search and filter bar, bottom drawer labelled with deck count and curve. Search covers name, keyword and rules text; filters combine mana buckets, crew, type and keyword (OR inside a group, AND across groups) with removable active chips, result count, Clear all and a zero-results state that says when the match is hidden in the other crew. The other crew can be browsed through the crew filter but is locked with a reason. Tiles show copy pips and a 46×44 quick +; tapping a card opens inspection with explicit Add and Remove, copies and the disabled reason. Deck rows combine duplicates with −/+. Live count, histogram, minion/spell totals, Draft/Ready/Unsaved badges, remaining-count or error text, Save / Save draft, Play this deck (disabled until legal), Change keeper (lists the cards it would remove and removes them only on confirmation), rename, and a discard confirmation for dirty edits. Scroll position and filters survive inspection and the drawer.
- **Match launch**: decks are validated again in `startMatch`; the result sheet gained **Edit Deck**. Deck names are escaped wherever they reach markup.
- **Refactor**: shared DOM helpers, card rendering, sheets and toasts moved to `js/dom.js`; collection screens live in `js/deckui.js`; `js/ui.js` keeps the battle.
- **All 48 definitions verified** one by one (they were written in round 1). No card data changed this round.

### Tests run and observed results

- `npm test`: **88 passed, 0 failed** (25 engine tests from round 1, 50 in `tests/cards.test.mjs`, 13 in `tests/decks.test.mjs`).
  - Cards: every ID's name, cost, body, text, crew and keyword flags compared against the brief's table, plus one behaviour test per design (targets accepted and refused without mutation, no-target cases, overflow, expiry of temporary attack, Last Lights, Shell, Surge, Guard).
  - Decks: both starter curves and counts (Festival Rush 0/6/6/6/4/0/2/0, 18 minions, 6 spells; Long Watch 0/2/8/4/4/2/2/2, 18 minions, 6 spells), third copy, 25th card, crew and generated cards, every validation code, keeper-change list, names, filters, first run, save/edit/rename/duplicate/delete/selection across reloads, preset immutability, six kinds of corrupt text, repaired decks, blocked writes and reads, mute preference and migration.
- `node tests/sim.mjs 100` (starters): 100 finished, 0 illegal, 0 stalls, Iva 6, Oru 94, median 22 turns. Unchanged from round 1, as expected (no rule, card or bot change).
- `node tests/sim-custom.mjs 200` (new: random legal 24-card decks, all four keeper pairings): 200 finished, **0 illegal actions, 0 stalls**, all 48 designs were played at least once, wins Iva 99 / Oru 101, median 24 turns, 191 by damage and 9 by fatigue.
- `tests/decks-browser.mjs` (new; headless Chrome through puppeteer-core, real pointer clicks that fail if another element covers the target): **0 problems at 320×568, 390×844, 844×390, 768×1024 and 1440×900**, and once more at a nested URL (`/repo/`). No page errors, console errors or external requests. One run covers: clean first run, shelf, New Deck keeper pick, 36 eligible tiles, search, combined filters, zero state, clearing filters, locked crew reason, inspect Add/Remove with scroll and filters preserved, third copy refused in both places, saving a 2-card draft, Draft badge, draft refused at Play with the remaining count, filling to 24 with quick adds, 25th card refused, deck rows −/+, totals and histogram, Escape closing the drawer, renaming to `<img src=x onerror=…>` (stored and shown as text, nothing executed), reload restoring the deck, starting a mirror match with the custom list (the match's 24 cards equal the saved list), leaving, reload restoring deck and opponent selection, duplicating, editing a starter as an unsaved copy, dirty-discard confirmation, keeper change listing 13 Kiln cards then cancel and confirm, delete with confirmation and fallback selection after reload, preset integrity, repaired storage, corrupt storage with notice and an immediate playable match, and blocked `setItem` with notice and a playable session-only deck.
  - Measured tile sizes: card 145 px wide with 11.6 px rules text at 320 px (two columns), 180 px / 14.4 px at 390 px (two columns), five columns at 844×390 and 1440×900, four at 768×1024.
- `tests/browser.mjs` (round 1 battle regression, updated for the new home flow): **0 problems at the same five viewports**; each plays a full match per starter through the UI, reviews the ledger, rematches, concedes and returns home.
- Screenshots reviewed by eye: home, matchup, shelf, editor, filters, inspection, deck drawer, keeper change, storage notices and the result sheet at 320×568 and 390×844; editor and deck list at 844×390 and 1440×900.

### Defects found and fixed during self-test

- The histogram bars reused the class names `bar` and `zero`, which also style the screen header and the empty-results box, so curves rendered as stray boxes. Renamed.
- With the filter panel open at 320×568 the sticky bar covered most of the grid. The panel now scrolls with the page on short screens.
- At 320 px: opponent names wrapped letter by letter beside the Mirror badge, the drawer totals were squeezed into a narrow column, and the editor header clipped its badges. All three reflowed.
- Toasts sat in the middle of the editor (they were positioned for the battle hand). They now appear under the header outside battle.
- Deleting the selected deck fell back to Iva's starter regardless of keeper; it now falls back to the same keeper's starter.

### Balance notes

- No balance change. New evidence for round 4: with random legal decks the same bot is even between keepers (99 to 101 over 200 games), so the 94% Oru result is specific to the two starter lists under this shallow bot, not to the keepers or powers.

### Known issues and limits

- **Mute**: the preference is stored, validated and restored (unit tested), but there is no toggle on screen because there is no audio until round 4.
- Reloading or closing the tab with unsaved editor changes loses them without a prompt; only the in-app Back asks.
- The editor was driven with emulated pointer and keyboard events in headless Chrome, not on a physical phone. All controls are native buttons and inputs, but a full keyboard-only pass of the editor was not run.
- In short landscape (844×390) the open deck drawer shows about three rows at a time above its buttons; it scrolls, but it is tight.
- Up to 40 saved decks; the opponent list and shelf are plain scrolling lists with no search.
- Card art is still the shared round 1 silhouette set (unique art is round 4). Hand picker, drag, aiming tether and wider keyboard support in battle are round 3.
- Earlier limits still apply: bot is the round 1 baseline; starter balance under that bot is skewed to Oru.

### How to run

- As before. Additional commands: `node tests/sim-custom.mjs 200`, and `NODE_PATH=<dir with puppeteer-core>/node_modules node tests/decks-browser.mjs http://127.0.0.1:8765/ 390 844 [screenshot dir]`.
- Diagnostics: `__wh.lib` exposes the deck library (`saved`, `selection`, `persistent`, `warning`).

### Next concrete task (round 3)

Responsive table and interaction: the expanded hand picker for crowded hands (the 26–40 px slivers at 7+ cards), pointer drag with capture and a curved aiming tether, ghost slot while placing, keyboard selection with Enter/Escape across hand, board and targets, desktop side rails (collapsible ledger, phase and deck counts, inspection panel), the final card frame system and keeper portraits, then crowded-board screenshots at all five sizes with touch-cancel and keyboard-only tests.
