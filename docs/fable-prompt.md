# Windharbor Keepers · Implementation brief for Claude Fable 5.2

Build a finished, mobile-first collectible card battler in five successive rounds. You own design, implementation, testing and visual refinement. A player should be able to open the site, recognize two distinct play styles, start a duel in two taps, understand why each hit happened, then change a deck and see the difference in a rematch. Aim for 6–12 minute games. Use the legibility, tactile feedback and strategic depth of Hearthstone as a quality benchmark. Invent the world, composition, silhouettes, terminology, iconography, sounds and interactions here. Use no Blizzard assets, character or card names, artwork, logos, audio, copied layouts or traced frames.

## Delivery contract

- Deliver a static site with `index.html` at repository root. Serve the checked-in files directly over HTTP(S), including from a repository subpath. Use relative asset URLs. No runtime build step, backend, external APIs, CDNs, analytics, accounts, keys or secrets. Bundle original or appropriately licensed local assets and record provenance. Prefer lightweight HTML, CSS, JavaScript and SVG. Development tests may use local tooling.
- Single human against a local AI only. No matchmaking, online multiplayer, monetization, packs or unlock grind. All 48 designs are available immediately. Use concise English UI copy and keep strings centralized.
- Read the repository and any existing `docs/progress.md` before each round. Work on `main` directly. Follow the five checkpoints at the end, in order. Keep a playable build at every checkpoint. If asked to run one round, finish that checkpoint and leave a precise handoff. Otherwise complete all five.
- Treat the following rules and catalog as the initial source of truth. Fix demonstrable balance or usability problems with measured changes. Record the evidence, before/after values and any corresponding changes to this brief. Avoid adding unrelated systems.

## 1 · A duel at the storm gates

Two keepers defend floating harbors above an ink-blue cloud sea. The Kiln crew builds pressure with small craft and sudden bursts. The Tide crew repairs defenses and outlasts attacks. Each keeper is a hero with 30 maximum health, zero starting armor and a once-per-own-turn power costing 2 mana, available from turn one if affordable.

| Crew | Keeper | Power | Legal target and effect |
|---|---|---|---|
| Kiln | Iva, Bell Founder | Hot Rivet | Deal 1 damage to any enemy character. |
| Tide | Oru, Rain Archivist | Catch Rain | Restore 2 health to a damaged friendly character. |

A character is a hero or a minion. Friendly and enemy are relative to the effect's controller. Armor persists and absorbs damage before hero health, one for one. Healing never exceeds maximum health or restores armor. Heroes cannot attack. Omit weapons for this edition.

### Setup and turn loop

1. Choose a legal 24-card deck and an opposing starter or an automatic opponent. Randomize first player fairly. Shuffle independent decks with a seedable random source. First seat draws three and second draws four. Both secretly mark any number for replacement once. Draw replacements from the remaining deck before shuffling the set-aside instances back. Other copies may appear. Confirming zero keeps all.
2. After mulligan give the second seat a generated **Reserve Bell**, a 0-cost spell that grants 1 spendable mana this turn only. It occupies a hand slot, cannot be collected and does not increase maximum crystals.
3. At the start of every turn, including the first, increase the active player's maximum crystals by one up to 10, refill to that maximum, refresh power and ready surviving friendly minions, then draw one. Resolve lethal before offering input. A bonus may temporarily raise available mana above 10. Show it separately and discard unused mana at end turn.
4. In the main phase interleave plays, attacks and the power in any order. Pay only on legal confirmation. No responses during resolution, opposing-turn actions or timers. End Turn clears temporary modifiers and passes control. Confirm concession and score it as a loss.
5. Hand limit 10. Drawing into a full hand removes and reveals the excess card in the log without triggering its effect. Each attempted empty-deck draw deals escalating damage to that hero, starting at 1, then 2, 3 and so on, independently per player. Armor applies. Resolve multiple draws one at a time and stop on game over.
6. A hero at zero or less loses. If both fall in the same damage batch, draw. Freeze all actions immediately on terminal state, finish the decisive visual sequence and show the result. Never allow a later heal or queued AI move to reverse a result.

### Board and resolution

- Each side has five ordered slots. Choose an insertion gap or default to the right. Minions stay until destroyed, retain damage and normally wait until their controller's next turn to attack. No movement or positional restrictions on targets. A full row prevents playing a minion. Generated minions enter on the right up to free space. Excess summons vanish. A pure summon spell requires at least one free slot.
- An attack requires an active, ready minion with positive attack that has not attacked this turn. Declare one enemy character. If any enemy has **Guard**, attacks must select a Guard. Spells and powers ignore Guard. Both minions deal their current attack simultaneously, including lethal retaliation. Heroes deal no retaliation. Spend the attack even if damage is prevented.
- **Surge** permits an immediate attack against a minion only on the turn played. **Shell** prevents the next positive damage instance to this minion, then breaks. It does not stack. **Arrival** resolves once after playing the card from hand. **Last Light** resolves once on death, including simultaneous deaths. Generated units do not trigger Arrival. Keywords need plain-language tooltips.
- Choose required targets before paying, from the pre-play board. A targeted Arrival cannot target its own source. If no legal target exists, disable that play and say why. “Other” excludes the source. Untargeted effects may have no beneficiaries. Permanent +A/+H increases attack, maximum health and current health by the stated amounts. Temporary attack expires at end of the current turn.
- Resolve text left to right. For “all”, snapshot recipients, apply damage together, check heroes, remove all dead minions together, then process their Last Lights in active-side left-to-right order followed by the other side. Append new death triggers to the same FIFO queue. Drain it before the next instruction. Newly summoned units miss the original batch. Stop on a terminal result. Draw and fatigue follow the same checks.
- Example test: a 3/2 attacks a 2/3 with Shell. The defender loses Shell and remains 2/3, the attacker dies. A 2/2 with Guard elsewhere on that defending side would have made the declaration illegal.

## 2 · Launch collection

Use stable IDs for rules, storage and tests. The table gives mana, attack/health or S for spell, and complete mechanical text. A dash means no ability. “Draw” always refers to the controller. A **Wickling** is a generated 1/1 minion with no abilities. Neither generated design counts toward the 48. Use separate instance IDs even for identical copies.

### Harbor commons · available to either keeper

| ID | Name | Mana | Body | Text |
|---|---|---:|---|---|
| N01 | Knotmouse | 1 | 1/2 | Guard. |
| N02 | Brasswing Finch | 1 | 2/1 | Surge. |
| N03 | Wick Basket | 1 | S | Summon two Wicklings. |
| N04 | Sailmaker's Chalk | 1 | S | Give a friendly minion +1/+2. |
| N05 | Ferry Beetle | 2 | 2/3 | — |
| N06 | Waxcap Runner | 2 | 2/1 | Shell. |
| N07 | Lantern Tender | 2 | 1/2 | Arrival: Summon a Wickling. |
| N08 | Signal Needle | 2 | S | Deal 3 damage to an enemy minion. |
| N09 | Parcel Gull | 2 | 1/1 | Last Light: Draw one. |
| N10 | Anchor Pup | 3 | 2/4 | Guard. |
| N11 | Chart Diver | 3 | 2/2 | Arrival: Draw one. |
| N12 | Hookline Skater | 3 | 3/2 | Surge. |
| N13 | Cloudglass Lens | 3 | S | Draw two. |
| N14 | Banner Tailor | 3 | 2/3 | Arrival: Give another friendly minion +2 attack this turn. |
| N15 | Mooring Ox | 4 | 3/5 | Guard. |
| N16 | Paperwork Drake | 4 | 4/3 | Last Light: Summon two Wicklings. |
| N17 | Gale Scissors | 4 | S | Deal 5 damage to an enemy minion. |
| N18 | Pearl Diver's Rig | 4 | 3/3 | Shell. |
| N19 | Breakwater Ram | 5 | 5/4 | Surge. |
| N20 | Night Ferry | 5 | 3/5 | Arrival: Summon two Wicklings. |
| N21 | Copperback Whale | 6 | 5/7 | Guard. |
| N22 | Highwind Muster | 6 | S | Give all friendly minions +2/+2. |
| N23 | Lighthouse Walker | 7 | 6/6 | Guard. Shell. |
| N24 | Skyvault Roc | 8 | 8/8 | Arrival: Deal 2 damage to all enemy minions. |

### Kiln · Iva only

| ID | Name | Mana | Body | Text |
|---|---|---:|---|---|
| K01 | Coalfoot Kit | 1 | 2/1 | Last Light: Deal 1 damage to the enemy hero. |
| K02 | Quick Temper | 1 | S | Give a friendly minion +3 attack this turn. |
| K03 | Bellows Moth | 2 | 3/2 | Arrival: Deal 1 damage to the enemy hero. |
| K04 | Spark Tongs | 2 | S | Deal 2 damage to an enemy character. |
| K05 | Tin Parade | 2 | S | Summon three Wicklings. |
| K06 | Furnace Courier | 3 | 3/3 | Surge. |
| K07 | Chime Captain | 3 | 2/3 | Arrival: Give all other friendly minions +1 attack this turn. |
| K08 | Kiln Spill | 3 | S | Deal 2 damage to all minions. |
| K09 | Embercoil Lynx | 4 | 4/3 | Arrival: Deal 2 damage to an enemy character. |
| K10 | Redshift Gong | 4 | S | Give all friendly minions +2 attack this turn. Draw one. |
| K11 | Ash Sail Barge | 5 | 5/4 | Last Light: Deal 2 damage to all enemy minions. |
| K12 | Foundry Comet | 6 | S | Deal 6 damage to an enemy character. |

### Tide · Oru only

| ID | Name | Mana | Body | Text |
|---|---|---:|---|---|
| T01 | Dew Collector | 1 | 1/3 | — |
| T02 | Mending Mist | 1 | S | Restore 4 health to a damaged friendly character. |
| T03 | Tidal Locksmith | 2 | 1/3 | Guard. Arrival: Gain 2 armor. |
| T04 | Glass Buoy | 2 | S | Give a friendly minion Shell and Guard. |
| T05 | Rain Ledger | 2 | S | Gain 3 armor. Draw one. |
| T06 | Brine Librarian | 3 | 2/4 | Arrival: Restore 3 health to your hero. |
| T07 | Foam Fencer | 3 | 2/2 | Surge. Shell. |
| T08 | Sluice Gate | 4 | S | Deal 2 damage to all enemy minions. |
| T09 | Moonpool Mason | 4 | 3/4 | Arrival: Give another friendly minion +1/+2. |
| T10 | Cathedral Ray | 5 | 4/5 | Guard. Last Light: Restore 4 health to your hero. |
| T11 | Deepwater Writ | 6 | S | Deal 7 damage to an enemy minion. Draw one. |
| T12 | Monsoon Engine | 7 | 5/7 | Arrival: Gain 5 armor. Guard. |

### First-run decks

Seed these immutable presets. Each listed ID appears **twice**. Display the mana histogram in buckets 0, 1, 2, 3, 4, 5, 6, 7+. The early curve should let players contest the board before expensive cards matter.

- **Iva · Festival Rush** — N02 N03 N05 N11 N16 K01 K03 K04 K06 K07 K09 K12. Establish a crowd, use Chime Captain before attacking and save direct damage for the finish.
- **Oru · Long Watch** — N01 N05 N08 N11 N15 N21 N24 T03 T05 T07 T08 T10. Trade behind Guards, refill with Rain Ledger and stabilize with the Roc.

## 3 · From home to a saved deck

- Open on a living harbor scene with the title, selected keeper, deck name and prominent Play and Decks buttons. Default to a starter and an automatic opposing crew. Play opens a compact matchup sheet with Change Deck, opponent choice, first-player explanation and Start. Remember the last valid selection. Allow mirror matches when explicitly selected.
- Decks opens a shelf with both presets, saved lists, Duplicate, Rename, Delete with confirmation and New Deck. Editing a preset creates a copy. Pick a keeper before building. Explain the crew restriction. Show invalidated cards before confirming a keeper change and remove them only on confirmation.
- On desktop, use a responsive card grid beside a persistent deck column. On phones, use two readable columns, a sticky search/filter bar and a bottom drawer labeled with deck count and curve. Preserve scroll and filters when inspecting a card or closing the drawer. Search name, keyword and rules text case-insensitively. Combine mana buckets, crew/common, type and keyword filters. Show active filters, result count, clear-all and a helpful zero-results state. Sort by cost then name.
- Tap a card to inspect with explicit Add and Remove controls. Provide a quick + on tiles and −/+ on deck rows. Show copies, disabled reasons, live count, cost histogram and minion/spell totals. Combine duplicates into one row. A legal deck contains exactly 24 cards, at most two of each ID, commons and own crew only. Block overflow and generated cards. Allow saving incomplete drafts with a visible Draft badge. Disable Start until valid and explain the remaining count or errors.
- Store versioned JSON under `windharbor.decks.v1` with unique deck IDs, names, keeper IDs, card ID counts and last selection. Store settings separately. Validate on load and before every match, including unknown IDs, malformed counts and stale selection. Render names as text. Recover presets if data is missing or corrupt, preserve recoverable drafts and show a concise warning. If writes fail, retain the current session in memory and clearly say changes will not persist. Confirm discarding dirty edits. Verify a reload restores edits, deletions, selected deck and mute preference.

## 4 · The table and its controls

Design for 390 × 844 CSS pixels first. Test down to 320 × 568, landscape, tablet and 1440 × 900 desktop. Use dynamic viewport units and safe-area insets. Keep critical controls in view without page scrolling. Scroll within drawers and sheets. Do not require rotation, hover, dragging or precise taps on a sliver of card.

- **Portrait, top to bottom:** compact opponent strip with face-down fan/count, deck count and mana, enemy portrait with health/armor and power, five enemy slots, a narrow turn ribbon, five friendly slots, own portrait and power, mana and End Turn, then hand fan. Keep the two rows visually aligned across a luminous channel. Place End Turn at the right thumb edge away from hand release targets. On short screens collapse opponent backs to a count, reduce ornamental margins and switch the hand to a horizontally scrollable strip. Preserve readable combat stats and at least 44 × 44 px actionable targets, using an expanded hand picker when cards overlap.
- **Desktop:** center a bounded wide playmat between a collapsible event ledger and a right rail for phase, End Turn and deck counts. Keep opposing portraits on the vertical centerline, hands at the edges and the local fan clear of the hero power. Use spare width for an inspection panel. In landscape move status and controls into side rails before shrinking units.
- **Status:** distinguish Your Turn, Opponent Thinking, Resolving and Choose Target with words and icons. Show current/max mana numerically and filled/empty crystals, separate bonus mana, health in a shield-shaped badge and armor in a metal ring. Mark ready attackers, sleeping units, spent power, damage, buffs, Guard and Shell with distinct shapes plus accessible labels. Show both deck counts, hand counts and next fatigue damage on empty decks.
- **Mulligan:** present enlarged cards, seating and Reserve Bell explanation. Toggle Replace marks without moving cards. Confirm with a count. Animate only marked cards away and reveal replacements before the opening draw.
- **Play:** hover or focus lifts one card above its neighbors. Tap selects and enlarges it with cost, full rules, keyword definitions, changed stats and Play. Provide long-press or an info button for units on either side. Support tap-source then tap-destination and pointer drag with capture. Offer an explicit Play button for untargeted spells and a board drop zone for minions. For targeted minions choose placement, then target. Show a ghost slot while aiming.
- **Aim:** draw a curved tether from source to pointer or focused target with a clear arrowhead. Outline legal destinations, dim invalid ones and explain blockers such as Guard. Release outside, pointer cancellation, Escape or Cancel restores the prior state without spending resources. Suppress accidental clicks after drag. Keep targeting usable with keyboard selection, Enter and Escape. Never rely on color alone.
- **Ledger and result:** timestamp entries by turn and side, naming public plays, targets, damage, armor, healing, deaths, burns and fatigue. Conceal opposing draws and choices. Let players review the last decisive exchange after victory, defeat or draw. Show reason, turns, both keepers and Rematch, Edit Deck and Home. Rematch resets all match state with a fresh shuffle. Confirm leaving a live game. Clean up AI timers and effects on exit.

## 5 · Art direction, motion and sound

Make the table read as the deck of a weather station at dusk. Carved midnight timber frames a turquoise channel. Brass tide gauges and kiln vents occupy corners. Cloud layers drift under glass insets. Use small pools of warm light against indigo shadows, leaving the central lanes quiet. The two keepers should read in silhouette at 56 px: Iva with a forked brass crown and furnace visor, Oru beneath a broad translucent rain hood. Let vents breathe and rain collect in the gauges. Keep ornament away from stats.

Give every card an original illustration with a distinctive large silhouette, a focal light and two or three depth planes. Local handcrafted SVG is suitable. Avoid repeated placeholder icons. Use hammered copper and triangular cuts for Kiln, sea glass and scalloped rims for Tide, ivory cord and wood for commons. Minions have arched windows and attack/health corners, spells a circular aperture and no combat badges. Put cost top left, name on a high-contrast plate and rules on pale stock. Reuse the art as a cropped board token, preserving the face or action. Check the longest names and rules at actual inspection size. Use a characterful display face for titles and a clear sans with tabular digits for numbers.

Animate from measured source to destination, including after resize. Use transform and opacity where possible. Default ease-out is cubic-bezier(.2,.8,.2,1), travel uses ease-in-out and impacts settle with a small overshoot. These are starting timings, in milliseconds.

| Beat | Timing and choreography |
|---|---|
| Select / press | Lift 10–16 px over 120, brighten rim. Press to 96% over 65, release over 110. Keep hit boxes stable. |
| Draw | Fly from deck over 300, flip the local face midway, settle the fan over 140. Opponent cards stay backed. Burn with a brief paper flare. |
| Play | Spread adjacent units over 140. Carry the card over 240, compress into its token over 120, then emit a short brass or water ripple. Show opposing plays face-up long enough to read, with full text in the ledger. |
| Attack | Pull back 65, lunge 105, hold contact 45, return 155. Flash both recipients at contact. Keep the defender anchored. |
| Damage / heal | Pop signed numbers at impact, rise and fade over 550. Stagger repeated hits by 70. Show Shell fracture and armor absorption separately. |
| Death | Desaturate, split into paper sparks over 260, then close gaps over 150. Keep Last Light origin visible until its cue fires. |
| Spells | Send a coal arc or traveling wave over 220–350, then a 160 impact. Area effects sweep one row with simultaneous stat updates. Avoid opaque full-screen flashes. |
| Turn / ending | Sweep light across crystals over 220 and show a 450 turn banner without obscuring units. Allow 650 for the final beacon to light or go dark before the result sheet. |

Drive visuals from ordered rule events. Never make game correctness depend on an animation callback. Prevent duplicate input during resolution and keep passive inspection available. Coalesce simultaneous events and overlap cosmetic tails. Limit shake to 2–3 px for major impacts. Respect reduced motion with instant placement, short fades, no shake or ambient drift and persistent textual feedback. Maintain strong contrast, visible focus, labeled controls and a polite live region for turn and outcome changes.

If supported, initialize Web Audio after a user gesture. Synthesize original short cues for paper, brass taps, water, impact, Shell break, low mana and the closing beacon. Use a master gain, cap overlapping voices and suspend on backgrounding. Provide a persistent mute toggle on home and in battle. Silent play must convey every rule and work if audio initialization fails.

## 6 · Engine and opponent

Separate immutable card definitions, match state, legal-action generation, action resolution, AI, presentation and storage. Keep the rules usable without a DOM. Represent actions with source, target and slot IDs. Validate again on submission, reject illegal actions without mutation and emit an ordered event list for accepted actions. Seed randomness for reproducible tests. Store the seed and action sequence in development diagnostics. Hide private state from the opponent's decision function and public log.

Use the same legal actions for human, AI and tests. Include End Turn. During mulligan keep a useful 1–3 curve and replace expensive duplicates. On each decision:

1. Search for lethal first, including Guard removal, Surge restrictions, buffs before attacks, power, Reserve Bell and direct damage. Simulate legal sequences on copies. Never inspect the human hand or future draws. Treat unknown draws as unknown and replan after an actual draw.
2. Compare short sequences with a bounded beam search, initially width 10 and depth 4 with a longer cheap lethal pass. Deduplicate equivalent states and prune equivalent slot placements. Score terminal wins highest, then survival against visible counterdamage, favorable trades, surviving attack/health, Guard, Shell, cards and hero pressure. Penalize wasted healing, overkill, burning cards and exposing lethal. Use remaining mana only as a tiebreaker. Allow passing when further plays make the position worse.
3. Give Iva a modest bias toward pressure and Oru toward stabilization. Choose consistently among strong lines with seeded tie breaking. Keep normal difficulty beatable through limited foresight. Never grant hidden resources. Recompute after every resolved action. Yield to rendering, cap search time per decision and fall back to a legal scored action or pass. Guard against repeated states and stale callbacks.
4. Pace visible moves around 350–650 ms apart, allowing the preceding impact to read. Show an intent line before attacks. Cancel remaining work as soon as the match ends or the player leaves.

## 7 · Release checks

Use repeatable rule tests plus real browser interaction. Record actual results, viewport sizes, seeds for failures and outstanding limits. A code review alone cannot certify touch or motion quality.

- Verify both seating orders, mulligan isolation, first draw, bonus mana expiry, crystal cap, hand burn, increasing fatigue through armor, simultaneous lethal, healing caps, full board, summon overflow, Guard bypass by spells, Shell, Surge, retaliation, temporary buffs, once-per-turn power and death queue order. Exercise every card's cost, targeting and effect, including no-target cases.
- Test an AI with lethal from power alone, a blocked hero behind Guard, a profitable Shell trade, a board clear that would kill its own army, no moves and lethal fatigue. Run at least 100 seeded automated starter duels swapping seats. Report outcomes by deck and seat, median turns, failures and stalls. Investigate any illegal move, repeated lockup or extreme win skew. Distinguish simulated balance from human difficulty.
- Play a full human duel with each starter, including a rematch. Confirm that new matches have no lingering modifiers, callbacks or log entries. Verify victory, defeat, draw and concession with controlled positions. Confirm invalid drops, rapid taps, resizing mid-selection and background/resume cannot duplicate plays or strand a turn.
- Create a custom deck, filter, inspect, add and remove, try a third copy and a 25th card, save an incomplete draft, finish it, reload, start with it, duplicate and delete it. Test corrupt storage and blocked writes. Check preset integrity and crew limits.
- Inspect full hands and two full rows at 320 × 568, 390 × 844, 844 × 390, 768 × 1024 and 1440 × 900. Check pointer, touch and keyboard, reduced motion and sound off. No clipped essential text, hidden End Turn, stuck overlays, unintended page scrolling, missing art, uncaught errors or external requests. Verify a clean static checkout at a nested URL. Target smooth 60 fps on a typical phone, profile busy turns and report what was actually measured.

## 8 · Five delivery rounds

**Every round, including round five:** read the prior handoff, implement the scoped milestone, run its self-tests and earlier regressions, inspect the working build, fix failures and update `docs/progress.md`. Create that file in round one. Append a dated entry with completed work, test commands and observed results, browser checks, balance decisions, known issues and the next concrete task. Review the diff, stage only intended changes including progress, make a descriptive commit on `main`, run `git push origin main` and verify the remote tip. Do this separately at each checkpoint. Never force-push. Report a failed push accurately and preserve local work.

1. **Playable rules slice.** Build the root entry, deterministic engine, both powers, both complete starter lists, basic mulligan, playable board, legal baseline bot, fatigue, results and restart. Self-test a complete seeded duel from each seat plus combat and resource edge cases. A human must be able to finish a game without developer controls.
2. **Collection and ownership of decks.** Finish all 48 cards, both generated designs, home flow, deck editor, persistence, validation and custom-deck match launch. Test every definition and the full save/reload/edit loop, including invalid storage. Confirm both starter curves and counts.
3. **Responsive table and interaction.** Complete portrait, landscape and desktop layouts, final frame system, keeper portraits, hand picker, targeting, inspection, ledger, accessibility and result navigation. Capture and review crowded-board screenshots at the specified sizes. Test touch cancellation and keyboard-only play.
4. **Opponent and presentation.** Finish search, archetype tuning, readable AI pacing, unique illustrations, board scenery, all motion sequences, reduced motion and optional audio. Run tactical fixtures and the seeded duel suite. Profile a busy turn, review impact timing and play both sides against the bot.
5. **Release pass.** Run the entire acceptance matrix against a fresh static serve. Resolve remaining defects, tune based on evidence, check asset licenses and network requests, and document launch, controls, tests and known limitations in the project README. Preserve the prompt and its Chinese introduction. Finish the progress log, commit and push as above. Summarize the five commits and verified results without claiming untested coverage.
