# 03 — Implementation Plan

Work through the milestones in order. Each one lists the requirements (`01-product-spec.md`) and design sections (`02-technical-design.md`) it implements, followed by its acceptance criteria.

**Don't start the next milestone until every acceptance criterion passes.** "Gates" means `npm run lint && npm run typecheck && npm test` all pass. From M3 onward it also means `npm run test:e2e` passes.

If something isn't covered by the documents and would change the architecture, ask before deciding. Smaller choices may be made in the spirit of the docs; note them in the README's "Implementation notes" section.

---

## M1 — Scaffold, tooling, deploy pipeline

**Implements:** 02 §1, §2, §3, §12, §14

1. Initialise a Vite + TypeScript (strict) project with the directory layout from 02 §3 (empty modules are fine).
2. Add ESLint, Prettier, Vitest and Playwright configs, plus the npm scripts from 02 §12.
3. Add `scripts/copy-engine.mjs`, and add `public/engine/` to `.gitignore`.
4. Add `LICENSE` (GPL-3.0), a README skeleton (commands, disclaimer, credits), `public/pieces/manifest.json` (02 §9, every `file` null) and the deploy workflow.
5. `index.html` shows a placeholder "Millennium Chess" heading.

**Acceptance criteria**
- `npm ci && npm run build` succeeds, and `dist/` contains `engine/engine.json` plus the Stockfish `.js` and `.wasm` it names.
- `VITE_BASE=/test-repo/ npm run build` produces asset URLs prefixed with `/test-repo/`.
- Gates pass (a trivial unit test and one trivial Playwright test that loads the page are enough).
- The workflow file has the steps from 02 §12 in that order; `deploy-pages` runs only on `main`.

## M2 — Core game model

**Implements:** FR-7, FR-13 (calculation), FR-17 (rule), FR-19 (board outcomes); 02 §5 (types, Outcome), §5.3 (Clock), `core/ranks.ts`

1. `core/types.ts`, `game.ts` (wrapping chess.js: legal moves from a square, apply UCI, undo, SAN/UCI history, FEN, side to move), `outcome.ts`, `clock.ts`, `material.ts`, `ranks.ts`.

**Acceptance criteria**
- The unit tests listed in 02 §13 for `game`, `outcome`, `clock`, `material` and `ranks` all pass.
- Nothing in `src/core/` refers to `window`, `document`, `localStorage`, `setTimeout`, `Date.now`, `performance` or `Math.random` (check with a grep in a unit test).

## M3 — Board and basic local play

**Implements:** FR-8, FR-9, FR-10, FR-11 (placeholder tokens only), FR-12, FR-13 (display), FR-14, FR-15, FR-16, FR-17, FR-20 (dialog with New game / View board); 02 §5.1, §5.2 (HumanController), §8.3, §8.5 (placeholders)

1. `GameSession` with two `HumanController`s and the clock wired in.
2. Game screen in portrait layout (02 §8.2), White at the bottom, no rotation yet. Temporary entry: the page boots straight into a local 10+0 game.

**Acceptance criteria** (Playwright at 390×844 unless stated)
- Tapping e2 shows exactly 2 legal-move dots; tapping e4 moves the pawn; the last-move squares are tinted.
- Dragging g1 to f3 moves the knight; dragging a knight to an illegal square returns it, and the move list stays empty.
- Fool's Mate by taps leads to a game-over dialog that says "Marik wins by checkmate".
- Promotion: from a test-hook position, pushing a pawn to the 8th rank opens the picker; choosing knight places a knight; dismissing the picker leaves the pawn unmoved.
- Clocks: no clock runs before White's first move. With `setClock(12000, 600000)`, White's clock shows `9.x` and turns red within 3 s. A white flag ends the game "Marik wins on time".
- A position where Black has K+N and White flags gives "Draw — timeout vs insufficient material" (unit test).
- At 360×640 there's no horizontal scroll, and the board width is ≥ 344 px.

## M4 — Home, setup and local modes

**Implements:** FR-1 (without Resume), FR-3, FR-4, FR-5 (local part + prefs storage), FR-21, FR-22, FR-27, FR-28, FR-35 (local labels); 02 §6 (Prefs), §8.1, §8.2

**Acceptance criteria**
- Home → Play a Friend → choose orientation and time control → Play starts a game with those settings. The choices are pre-selected on the next visit (check after a reload).
- Custom time control: entering `500` minutes clamps to `180`, and `-3` seconds clamps to `0`.
- Increment: in a 1+2 game, after White's first move White's clock reads `1:02`.
- **Pass-and-play:** after 1. e4, the Black pieces are at the bottom, upright, and the bottom player area reads "Marik". With `prefers-reduced-motion: reduce` emulated, the turn is instant.
- **Face-to-face:** after 1. e4, White is still at the bottom. Black's pieces and the top player area have a computed 180° rotation. Black's promotion picker appears on the top half, rotated.
- **Resign:** Black resigns from the top/Black menu, confirms, and the dialog reads "Yugi wins by resignation".
- **Draw offer:** White offers; Black's area shows Accept/Decline. Decline withdraws it. White can't offer again until White moves. A new offer that Black accepts gives "Draw by agreement". An offer is withdrawn automatically when Black moves instead of answering.
- The game-over dialog has Rematch, New game, Export PGN (disabled until M7) and View board. Rematch starts a fresh game with the same settings.

## M5 — Computer opponent

**Implements:** FR-2, FR-5 (computer part), FR-18, FR-26, FR-33, FR-34, FR-35 (computer labels); 02 §5.2 (EngineController), §7

**Acceptance criteria**
- Unit: the `uci` parser and `select` fixtures pass (02 §13), and a seeded run gives the same move twice.
- Unit: with a mocked engine client, each rank sends exactly the `setoption`/`go` commands from 02 §7.2–7.3, and the budget formula is respected.
- e2e: the setup screen lists 10 ranks with the correct names and ratings, Duelist is pre-selected, and Yugi (White) is selected.
- e2e: as Yugi vs Hobbyist, after 1. e4 the computer replies with a legal move within 5 s, and its clock ran while it thought.
- e2e: choosing Marik (Black) puts Black at the bottom, and the computer (White) moves first.
- e2e: Random, run with two different seeds, produces both colours.
- e2e: Flip turns the board while pieces stay upright; the Flip button is absent in local modes.
- e2e: Pharaoh (rank 10) replies within its 2 s cap + 1 s.
- Engine failure: with the engine script URL pointing to a missing file (test hook), Play vs Computer shows the FR-33 message, and Play a Friend still works.
- Undo isn't required yet. The game must still finish cleanly (checkmate or resign) against the computer.

## M6 — Undo, pause, persistence

**Implements:** FR-1 (Resume), FR-6, FR-23, FR-24, FR-25; 02 §6 (SavedGame), §11

**Acceptance criteria**
- Vs Computer: after 1. e4 e5, Undo returns to the start position with White to move and no clock running. After 1. e4 e5 2. Nf3 (computer thinking), Undo takes back Nf3 only and cancels the search.
- Local: Undo takes back one move. Clocks equal their values at that earlier position (within 100 ms).
- Undo is disabled at the start position and after the game ends.
- Pause hides the board behind an overlay and freezes both clocks for 2 s (values unchanged).
- Emulating a hidden page (`visibilitychange`) pauses automatically.
- After 4 moves, reload: Home shows Resume game. Resuming restores the position, move list, clocks (within 200 ms of the values at reload), mode, colour/rank and flip, in the paused state.
- Corrupting the saved JSON (or setting `schemaVersion: 2`) and reloading means Resume isn't shown and the key is removed.
- Starting a new game while one is saved asks for Abandon/Cancel confirmation.
- A finished game isn't resumable.
- Unit tests for `storage` pass (02 §13).

## M7 — PGN export and sound

**Implements:** FR-29, FR-30; 02 §10

**Acceptance criteria**
- Unit: the Fool's Mate PGN matches exactly (02 §13), including tag order (Event, Site, Date, Round, White, Black, Result, TimeControl, Termination).
- Vs Computer PGN names: `Player`, and `Computer (Duelist 900)` on the correct side.
- In-progress export has `Result "*"` and `Termination "unterminated"`. A timeout has `Termination "time forfeit"`.
- e2e (Chromium desktop, no file-share support): Export downloads `millennium-chess-YYYYMMDD-HHMM.pgn`, and Copy PGN puts the same text on the clipboard.
- Unit (mocked `AudioContext`): each event triggers its sound; capture+check plays only check; muted plays nothing.
- The mute state survives a reload.

## M8 — Theme, piece art, responsive polish

**Implements:** FR-11 (art + badge), FR-31, FR-32; 02 §8.2 (landscape), §8.4, §8.5, §9

**Acceptance criteria**
- Every colour in the CSS comes from `tokens.css` (grep: no hex colours outside `tokens.css` and the SVG favicon).
- Cinzel is loaded from the bundle, and no request goes to any other origin (Playwright network log).
- With a test image placed in `public/pieces/` and its name added to `manifest.json` for `wQ`, the white queen token shows the image with a gold ring and a ♛ badge. Every other piece shows the placeholder glyph.
- A manifest entry pointing to a missing file falls back to the placeholder with one console warning.
- Screenshots at 360×640, 390×844, 844×390 and 1280×800 show no horizontal overflow and no clipped controls. At 1280×800 the board is on the left and the panel on the right.
- All interactive elements are at least 44×44 px (automated check over buttons and squares).
- The favicon is the Eye of Wdjat SVG, and the Home screen shows the emblem and the title in Cinzel.
- Body text and clock digits meet WCAG AA contrast (automated check with computed colours).

## M9 — Release readiness

**Implements:** everything (final check)

1. README completed:
   - setup and development commands;
   - deploying to GitHub Pages (Settings → Pages → Source: GitHub Actions);
   - **how to add piece art** (02 §9);
   - credits (Stockfish GPL-3.0 with source link, Cinzel OFL);
   - the fan-project disclaimer;
   - "Implementation notes" listing any choices made during the build.
2. Optional script `npm run ladder-check`, which plays rank N vs rank N+2 in Node for 10 games per pair at 1 s/move and prints scores, for later tuning. It isn't part of CI.
3. A real-device checklist in the README for the owner to tick:
   - iPhone Safari and Android Chrome;
   - portrait, plus landscape on a tablet;
   - drag and tap;
   - face-to-face on a table;
   - pass-and-play;
   - locking the screen pauses the game;
   - reloading resumes it;
   - PGN share sheet;
   - sounds after the first tap.

**Acceptance criteria**
- Gates pass, the GitHub Actions workflow passes on a clean clone, and the deployed site loads under the repository sub-path.
- There are no console errors during the M3–M8 e2e suites.
- `grep -ri "TODO\|FIXME" src/` returns nothing.

---

## M10 — Home "New game" and unlimited time

**Implements:** FR-1 (New game link), FR-4, FR-39; 02 §5 (`ClockSetting`), §7.3 (budget); D-31, D-33

**Acceptance criteria**
- With a saved game, Home shows **Resume game** and, under it, **New game**. New game → Abandon clears the save and leaves only Play vs Computer and Play a Friend; Cancel changes nothing.
- The time-control picker offers **Unlimited**; choosing it hides the custom inputs and is remembered like any other choice.
- In an Unlimited game both player areas show `∞`, nothing counts down for 30 s of play, no low-time sound plays and the game can't end on time.
- Undo, pause/resume, resume after reload and draw offers work in Unlimited games.
- Vs Computer with Unlimited, the engine's `go movetime` equals the rank's cap (unit test with the mocked engine).
- PGN export of an Unlimited game has `[TimeControl "-"]` (unit test).

## M11 — Duellist data and art

**Implements:** FR-37 (rules), FR-38; 02 §5 (types), §6 (schema 2), §9; `04-duellists.md`; D-32, D-34, D-37

1. `public/duellists/roster.json` with every duellist and piece from `04-duellists.md`, each with its `source`.
2. `scripts/fetch-art.mjs` (throttled, skips existing files), then run it and commit the images.
3. `core/duellists.ts`: types, validation, popularity order, Random resolution (seeded `random()`).
4. Session, storage (schema 2), labels, outcome headlines and PGN names use the resolved duellists. The game screen loads art for the two duellists in play.

**Acceptance criteria**
- Unit: the roster file is valid, has 18 duellists with unique ids and popularity values, and every piece's `file` exists in `public/duellists/`.
- Unit: Random never returns the other side's duellist; with both sides Random the two differ; results are deterministic for a seed.
- Unit: a version-1 save is discarded; a version-2 save round-trips with its duellists.
- e2e: a Kaiba vs Mai game (local) shows Kaiba's six images on White and Mai's on Black, labels "Kaiba" / "Mai", headline "Kaiba wins" after Black resigns, and PGN `[White "Kaiba"]`.
- e2e: Kaiba vs Kaiba labels the areas "Kaiba (White)" and "Kaiba (Black)".
- Every image is 320×320 (avatars 96×96); no request goes to another origin during play.
- The README lists the art sources and credits.

## M12 — Duellist picker and setup screens

**Implements:** FR-2, FR-3, FR-5, FR-35, FR-36; 02 §8.6; D-35, D-36

**Acceptance criteria**
- Both setup screens show two duellist pickers (computer: **You play as** / **Opponent**; local: **White** / **Black**), defaulting to Yami Yugi and Marik on a first visit, and remembered after a reload.
- Each picker shows a portrait and the name; Random shows the Random picture and is first.
- The arrows and a sideways swipe step through Random, then the 18 duellists in popularity order, wrapping at both ends; Left/Right keys do the same when focused.
- Tapping the portrait opens the grid with all 19 options in the same order; tapping Mai selects Mai and closes the grid; tapping outside closes it without a change.
- With Random for both sides and a fixed seed, the game starts with two different duellists, shown on the game screen; Rematch draws again.
- The colour selector reads **White**, **Random**, **Black**.
- At 360×640 the pickers fit without horizontal scrolling, and every arrow, portrait and grid item is at least 44×44 px.
- Under `prefers-reduced-motion`, stepping is instant.

## M13 — Opening book and trainer

**Implements:** FR-29 (`ECO`/`Opening` tags), FR-40, FR-41, FR-42, FR-43 (family notes, and move notes for the first three plies), FR-44; 02 §6 (`openingTrainer`), §8.2, §8.7, §9a; D-42 … D-46

1. Vendor the Lichess dataset into `data/openings/lichess/` with its source commit.
2. `scripts/build-openings.mjs` (in `predev`/`prebuild`, plus `--worklist`) and `core/openings.ts`.
3. Opening panel, toggle and prefs.
4. Notes: the 149 family notes, and move notes for the 445 moves in the first three plies (so the trainer is useful from the first move while M14 fills in the rest).

**Acceptance criteria**
- Unit: the build covers all 3,865 lines, 7,982 positions and 8,192 moves, rejects a note whose key isn't a canonical path or family, and reports coverage.
- Unit: transposed move orders reach the same move key (1. Nf3 d5 2. d4 and 1. d4 d5 2. Nf3 reach the same position; the next move from there has one note).
- Unit: `describe` names 1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 as "B90 · Sicilian Defense: Najdorf Variation"; reports out of book with the leaving move; resumes on a transposition back.
- Unit: every family has a family note; every move in the first three plies has a move note.
- e2e: the trainer is off by default; turning it on shows "White chooses an opening…"; after 1. e4 the panel names the King's Pawn Game and shows 1. e4's note; after a non-book move it reads "Out of book"; undo restores the previous text; the toggle is remembered after a reload.
- e2e: vs Computer, the computer's reply is explained too.
- e2e: after 1. e4 the panel shows **Book moves (n)** but no move names; tapping it lists the book replies (1…c5 among them) with their notes; tapping a listed move plays nothing; the list is hidden again after the next move.
- e2e: face-to-face, the panel is rotated 180° while Black is to move, and the book-moves dialog opens on Black's half.
- Unit: a Najdorf game's PGN has `[ECO "B90"]` and `[Opening "Sicilian Defense: Najdorf Variation"]` after `Termination`; a game that never reached a named opening has neither tag.
- e2e: exporting a PGN with the trainer off still includes the tags (the book loads for the export).
- e2e: no request for `book.json` is made until the trainer is turned on.
- At 360×640 with the trainer on, nothing scrolls sideways, the board stays at least 300 px, and the panel and toggle meet 44×44 px targets.

## M14 — A note for every book move

**Implements:** FR-43 (all move notes)

1. Generate the worklist and write move notes family by family (149 families, about 7,750 moves after M13), one commit per family or per variation group for the big families.

**Acceptance criteria**
- Unit: all 8,192 book moves have a move note; the build reports 100 % coverage.
- e2e: after 1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 the panel shows 5…a6's own note (not the fallback).

## M15 — Browsing trainer explanations

**Implements:** FR-41 (browsing explanations); 02 §8.7; D-47

**Acceptance criteria**
- e2e: at the start both arrows are disabled; after 1. e4 c5, ‹ shows 1. e4's explanation and › is enabled; ‹ again reaches the start and is then disabled; › twice returns to 1…c5 and › is disabled.
- e2e: after stepping back to 1. e4, playing 2. Nf3 keeps the panel on 1. e4; › then shows 1…c5, then 2. Nf3, and the panel follows the next move again.
- e2e: undoing the move being viewed returns the panel to the latest move.
- At 360×640 the arrows are at least 44×44 px and nothing scrolls sideways.

## M16 — Capture animations

**Implements:** FR-24 (pause beside the clocks), FR-45, FR-46; 02 §8.2, §8.8; D-49, D-50

**Acceptance criteria**
- e2e: a capture shows the battle with both pieces' art and names (e.g. 2. exd5 shows Kuriboh against Ghoul); it is gone after about 1.5 s; tapping it removes it at once.
- e2e: with the ⚔ toggle off no battle appears; the choice survives a reload; with reduced motion emulated no battle appears.
- e2e: each player area has a Pause button next to its clock, the action bar has none, and pausing from either works; face-to-face, Black's ⋯ menu offers Undo.
- The board and clocks keep updating during the battle (the computer's reply arrives underneath).

## M17 — Game-over portraits

**Implements:** FR-20 (duellist portraits); 02 §8.9; D-51

**Acceptance criteria**
- e2e: after a checkmate the winner's portrait shows `happy.jpg` and the loser's `upset.jpg`; after a draw both show `upset.jpg`; both names are shown.
- e2e: at 360×640 both portraits sit above the dialog; face-to-face, Black's is above and rotated and White's below; at 1024×768 they flank the dialog. Nothing scrolls, and the dialog's buttons stay visible.
- Unit: `parseRoster` keeps valid moods and drops invalid ones; every roster duellist has both mood files.

