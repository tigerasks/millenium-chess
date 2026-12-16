# 01 — Product Specification

**Product:** Millennium Chess (working title — see `decisions.md` D-22)
**Reader:** the implementing agent. This document says *what* to build and *why*. *How* is in `02-technical-design.md`. Build order is in `03-implementation-plan.md`.

---

## 1. Problem statement

A fan-made, Yu-Gi-Oh!-themed chess game in the browser. It plays like standard chess, but each side's pieces belong to a duellist from the Battle City era (Yami Yugi vs Marik by default; the players can pick others), set in an Egyptian / Millennium theme. It must be fun on a phone. You can play a computer opponent with adjustable strength, or play a friend on the same device.

## 2. Goals

- Standard chess (FIDE rules) with themed pieces. The themed pieces have no special abilities.
- Comfortable to play on a phone in portrait; also works on desktop.
- A computer opponent with 10 named strength ranks, modelled on chess.com's "Play Coach" ladder.
- Two people can play on one device: sitting face-to-face, or passing the device.
- A choice of duellists for each side, with their own piece art.
- A chess clock with a configurable base time and increment, or no clock at all.
- Quality-of-life features: undo, pause, resume after reload, move list, PGN export, sound.
- An optional opening trainer that names the opening being played and explains what each book move is trying to achieve.
- Static hosting on GitHub Pages; no backend.

## 3. Non-goals (v1)

The agent must **not** build these:

- Online multiplayer. The architecture must leave room for it (see 02 §4), but no networking code.
- Accounts, ratings, statistics, game history beyond the one in-progress game.
- Hints, engine evaluation bar, analysis, or post-game review. (The opening trainer, FR-40 … FR-44, explains moves already played; the book moves available next stay hidden unless the player chooses to reveal them, and the engine never suggests a move.)
- Navigating history by tapping moves (the move list is display-only).
- Premoves.
- Chess variants or special piece abilities.
- Offline/installable PWA or service worker.
- Uploading piece art in the app. Art is supplied by the owner as files (02 §9).
- Languages other than English.

## 4. Users and key use cases

**Users:** the owner and friends; casual players from complete beginners to club strength; mostly on phones.

- **UC-1 Solo practice:** pick a rank and a colour, play a 10-minute game against the computer, undo a blunder, export the game afterwards.
- **UC-2 Table game:** two friends put the phone flat between them and play face-to-face, each reading their own clock.
- **UC-3 Couch game:** two friends pass the phone back and forth; the board turns to face whoever is to move.
- **UC-4 Interrupted game:** the phone locks or the tab is closed mid-game; later the game resumes where it left off without anyone losing on time.

## 5. Reference tables

### 5.1 Duellists and piece roster

Each side plays as a duellist (FR-36). A duellist's pieces are their king (the duellist
themself) and five signature monsters for queen, rook, bishop, knight and pawn. The duellist list,
their order and every roster are in `04-duellists.md`.

**Default match:** Yami Yugi vs Marik (FR-5).

| Piece  | Yami Yugi (default for White / the player) | Marik (default for Black / the opponent) |
|--------|-------------------------|--------------------------------|
| King   | Yami Yugi               | Marik                          |
| Queen  | Slifer the Sky Dragon   | The Winged Dragon of Ra        |
| Rook   | Dark Magician           | Lava Golem                     |
| Bishop | Dark Magician Girl      | Helpoemer                      |
| Knight | Gaia the Fierce Knight  | Viser Des                      |
| Pawn   | Kuriboh                 | Ghoul                          |

**Side names** in on-screen text are the duellists' names from `04-duellists.md` (FR-35).

### 5.2 Computer ranks

| # | Rank              | Rating shown |
|---|-------------------|--------------|
| 1 | Hobbyist          | 100          |
| 2 | Ghoul             | 400          |
| 3 | Rare Hunter       | 600          |
| 4 | **Duelist** (default) | 900      |
| 5 | Finalist          | 1200         |
| 6 | Tomb Keeper       | 1600         |
| 7 | Millennium Bearer | 2000         |
| 8 | High Priest       | 2400         |
| 9 | King of Games     | 2800         |
| 10| Pharaoh           | 3200         |

Ratings are labels shown to the player. How each rank maps to engine settings is in 02 §7.

### 5.3 Time-control presets

`1+0`, `3+0`, `3+2`, `5+0`, **`10+0` (default)**, `15+10`, `30+0`, **Unlimited** (no clock, FR-39), and **Custom**. The format is minutes + increment in seconds.

---

## 6. Functional requirements

Each requirement has a stable ID. Other documents refer to these IDs; they do not restate them.

### Setup and navigation

- **FR-1 Home screen.** Shows the app title with the subtitle "It's time to duel!" (it names no duellists, since players pick their own) and the buttons **Play vs Computer** and **Play a Friend**. When a saved in-progress game exists (FR-25), it also shows **Resume game**, listed first, with a smaller **New game** link under it. **New game** asks "Abandon the current game?" (**Abandon** / **Cancel**); Abandon discards the saved game and leaves Home showing only **Play vs Computer** and **Play a Friend**, Cancel just closes the question.
- **FR-2 Computer setup screen.** Shows:
  - a **You play as** duellist picker and an **Opponent** duellist picker (FR-36);
  - the 10 ranks from §5.2 as a selectable list, each row showing the rank name and its rating in brackets;
  - a colour selector with three options: **White**, **Random**, **Black**;
  - the time-control picker (FR-4);
  - a **Play** button.
  When Random is chosen (colour or duellist), it is decided when the game starts and shown on the game screen. The opponent's duellist only changes the pieces and labels; its strength comes from the rank alone.
- **FR-3 Local setup screen.** Shows:
  - a **White** duellist picker and a **Black** duellist picker (FR-36);
  - an orientation choice: **Pass-and-play** or **Face-to-face**, each with a one-line explanation;
  - the time-control picker (FR-4);
  - a **Play** button.
  Orientation can't be changed after the game starts.
- **FR-4 Time-control picker.** Shows the presets from §5.3. **Unlimited** turns the clock off (FR-39). **Custom** reveals two whole-number inputs: base minutes (1–180) and increment seconds (0–60). Values outside those ranges are clamped to the nearest limit when the input loses focus.
- **FR-5 Remembered setup.** The last choices on each setup screen (duellists, rank, colour, time control, orientation) are remembered across visits. On a first visit the defaults are: you play as Yami Yugi against Marik (computer) or White Yami Yugi vs Black Marik (local), rank Duelist, colour White, time control 10+0, orientation Pass-and-play.
- **FR-6 Abandon confirmation.** Starting a new game while a saved in-progress game exists asks "Abandon the current game?" with **Abandon** and **Cancel**. Abandon discards the saved game; Cancel returns to the previous screen.

### Board and input

- **FR-7 Rules.** Every FIDE-legal move is allowed, including castling, en passant, and promotion to queen, rook, bishop or knight. Illegal moves are never applied.
- **FR-8 Move input.** The player can either tap a piece and then tap a destination, or drag a piece and drop it.
  - Selecting a piece marks every legal destination: a gold dot on empty squares, a gold ring on captures.
  - Tapping another of your own pieces switches the selection. Tapping the selected piece again, or a square that isn't a legal destination, clears the selection.
  - Dropping a piece on an illegal square returns it to where it started; no move is made.
  - A piece can be selected only when all of these are true: it belongs to the side to move, that side is human, the game is in progress, and the game isn't paused.
- **FR-9 Highlights.** The from-square and to-square of the last move are tinted gold. A king in check gets a red glow.
- **FR-10 Promotion.** When a pawn reaches the last rank, a picker shows queen, rook, bishop and knight in that side's art. Picking one completes the move. Dismissing the picker (tapping outside it) puts the pawn back; no move is made, and the clock keeps running.
- **FR-11 Piece appearance.**
  - Each piece is drawn as a round medallion token showing the art of that side's duellist (§5.1, `04-duellists.md`): a gold ring for White, a dark bronze ring for Black.
  - A small chess-glyph badge in the token's corner shows the piece type, so pieces are readable even when the player doesn't know the card art.
  - When a piece's art file is missing, the token shows a large chess glyph in its place.
- **FR-12 Coordinates.** Files a–h and ranks 1–8 are labelled along the board edges and follow the current orientation.
- **FR-13 Captured pieces.** Next to each side's clock, a row shows the pieces that side has captured, as small tokens. The side ahead also shows its material lead as `+N`, counting pawn 1, knight 3, bishop 3, rook 5, queen 9.
- **FR-14 Move list.** Moves are shown in SAN, numbered in pairs (`1. e4 e5 2. Nf3 …`). The newest move is always scrolled into view. The list is display-only.

### Clock

- **FR-15 Clock running rules.**
  - Each side's clock starts at the base time, and no clock runs before White's first move.
  - After every completed move, the mover's clock stops, the increment is added to the mover's time, and the opponent's clock starts.
  - Only one clock runs at a time, and no clock runs while the game is paused or over.
- **FR-16 Clock display.**
  - At 10 seconds or more, the clock shows `m:ss`. Below 10 seconds it shows seconds with tenths (`9.4`).
  - The running clock is visually emphasised.
  - Below 10 seconds the clock turns red, and the low-time sound (FR-30) plays once per side per game, at the moment that side's clock crosses 10 seconds.
- **FR-17 Timeout.** When a clock reaches 0:00, that side loses on time. The exception is when the opponent has only one of these: a bare king, king + one bishop, or king + one knight (nothing else). Then the game is a draw.
- **FR-18 Computer clock.** The computer's clock runs while it thinks, exactly like a human's. Think-time rules are in 02 §7.

### Game end

- **FR-19 End detection.** The game ends automatically on checkmate, stalemate, threefold repetition, the fifty-move rule, insufficient material (as defined by chess.js), timeout (FR-17), resignation (FR-21), or draw by agreement (FR-22).
- **FR-20 Game-over dialog.**
  - When the game ends, the clocks stop, input is disabled, and the saved game is cleared (FR-25).
  - A dialog shows the result headline and the reason. Headlines: "<duellist> wins" (e.g. "Kaiba wins"), "Draw", or, vs Computer, "You win" / "You lose" / "Draw". Reasons: "by checkmate", "on time", "by resignation", "by stalemate", "by repetition", "by the fifty-move rule", "by insufficient material", "by agreement", "timeout vs insufficient material".
  - Buttons: **Rematch** (same settings; a Random colour or duellist is re-drawn), **New game** (to that mode's setup screen), **Export PGN** (FR-29), **View board**.
  - **View board** closes the dialog and leaves a small "Game over" banner with the same buttons.
  - **Duellist portraits:** both duellists appear beside the dialog, each with their name: the winner happy, the loser sad or angry; after a draw both look unhappy.
    - Phone, portrait: both side by side above the dialog, White's on the left. Face-to-face: each player's portrait on their own side of the dialog, Black's turned to face Black. From 600 px wide: one on each side of the dialog.
    - The portraits are decorative (the headline already says who won). A duellist without mood portraits shows their king token instead.
- **FR-21 Resign.** Available in both modes; always asks for confirmation.
  - Vs Computer: one Resign action for the human.
  - Local: each side's own menu has Resign for that side only.
- **FR-22 Draw offer (local only).**
  - A side offers a draw from its own menu. The opponent's area then shows **Accept** and **Decline**.
  - Accepting ends the game as a draw by agreement.
  - The offer is withdrawn when it's declined or when the opponent makes a move.
  - Only one offer can be pending at a time. After an offer is withdrawn, the side that made it can't offer again until it has made another move.
  - Clocks keep running during an offer. Vs Computer there is no draw offer.

### Undo, pause, persistence

- **FR-23 Undo.** Only available while the game is in progress.
  - **Vs Computer:** if the computer is to move or thinking, its search is cancelled and the human's last move is taken back. Otherwise, the computer's last move and the human's last move before it are both taken back. Either way, the human is to move afterwards. Undo is disabled until the human has made a move.
  - **Local:** takes back exactly one move. Disabled when no moves have been made.
  - **Clocks:** both clocks go back to the values they showed when the restored position was reached. If the restored position is the starting position, no clock runs. Otherwise the side to move's clock runs (unless the game is paused).
  - Any pending draw offer is withdrawn.
- **FR-24 Pause.**
  - A **Pause** button next to each player's clock (in both player areas, in every mode) freezes both clocks, cancels any computer search, disables input, and covers the board with an overlay so the position can't be studied for free. The overlay has a **Resume** button.
  - The game pauses automatically when the page becomes hidden (screen locked, tab switched, app backgrounded).
  - On resume, the side to move's clock continues. If the computer is to move, it starts a fresh search.
- **FR-25 Persistence.**
  - The in-progress game is saved locally after every move, undo, pause, flip, and resign/draw outcome.
  - After a reload or a later visit, Home offers **Resume game** (FR-1). Resuming restores the mode, settings, colours, orientation, flip, position, move list and both clocks, and starts in the paused state (FR-24).
  - Finished games are not resumable.
  - If the saved data is unreadable, from another schema version, or contains an illegal move, it is discarded and Resume isn't offered.

### Orientation

- **FR-26 Manual flip (vs Computer only).** A **Flip** button turns the board 180° with pieces kept upright. The flip state is kept for the game. The game starts with the human's colour at the bottom. There is no Flip button in local modes.
- **FR-27 Face-to-face mode.**
  - The board never turns: White is at the bottom for the whole game.
  - All pieces, of both colours, turn to face the player whose move it is: upright on White's turn, rotated 180° on Black's turn. They turn after each move (once its animation has finished), taking about 400 ms; instantly when `prefers-reduced-motion` is set.
  - Black's player area (name, clock, captured pieces, menu) is at the top, rotated 180°.
  - Dialogs aimed at Black (Black's promotion picker, Black's resign confirmation, the draw-offer response when Black must answer) appear on Black's half, rotated 180°.
  - Shared overlays (pause, game over) show their main text twice, once each way up.
  - Coordinates are labelled from White's side.
- **FR-28 Pass-and-play mode.**
  - After each move (once its animation has finished), the board turns 180° so the side to move is at the bottom. The turn takes about 400 ms, and pieces stay upright throughout.
  - The player areas swap with the board, and coordinates follow.
  - When the user has reduced motion enabled (`prefers-reduced-motion`), the turn is instant.

### Export, sound, presentation

- **FR-29 PGN export.**
  - Available from the game menu at any time and from the game-over dialog.
  - Tags:
    - `Event "Millennium Chess"`
    - `Site "<page URL without query string>"`
    - `Date "YYYY.MM.DD"`
    - `Round "-"`
    - `White`
    - `Black`
    - `Result` — `1-0`, `0-1`, `1/2-1/2`, or `*` while in progress
    - `TimeControl "<base seconds>+<increment seconds>"`, or `"-"` for Unlimited
    - `Termination` — `normal`, `time forfeit`, or `unterminated`
    - `ECO` and `Opening` — the code and full name of the last named opening the game reached (FR-42), e.g. `ECO "B90"`, `Opening "Sicilian Defense: Najdorf Variation"`. Omitted when the game never reached a named opening (or started from a test-hook position), or when the opening book can't be loaded (FR-44).
  - Player names: in local games, each side's duellist name (e.g. `Yami Yugi`, `Marik`). Vs Computer, the human is `Player` and the computer is `Computer (<Rank> <rating>)`, e.g. `Computer (Duelist 900)`.
  - Delivery: **Download** saves the file (on every device; there is no share sheet). A **Copy PGN** option is always offered as well.
  - Filename: `millennium-chess-YYYYMMDD-HHMM.pgn` (local time).
- **FR-30 Sound.**
  - Sounds play for: move, capture, check, castling, promotion, game end, and low time (FR-16).
  - There is a mute toggle on the game screen. Sound is on by default, and the mute choice is remembered.
- **FR-31 Layout.**
  - Portrait: works from 360×640 CSS px upward with no horizontal scrolling. The board is the viewport width minus at most 16 px. Both player areas, the move list and the action bar fit on screen without scrolling at 360×640.
  - Wide landscape (width ≥ 900 px and width > height): the board is on the left, sized to the viewport height, with the side panel on the right.
  - All touch targets are at least 44×44 CSS px.
  - Dragging a piece never scrolls or zooms the page.
- **FR-32 Theme.**
  - Egyptian / Millennium style throughout, using the tokens in 02 §8.4.
  - The Eye of Wdjat is the favicon and the home-screen emblem.
  - The Yu-Gi-Oh! logo and its font are not used.
- **FR-33 Engine failure.**
  - If the computer engine fails to load or initialise within 10 s, tapping **Play vs Computer** shows "The computer opponent couldn't load on this device." with a **Play a Friend** button. Local play still works.
  - If, during a game, the engine doesn't return a move within its time budget plus 5 s, the computer plays a random legal move, logs a console warning, and the game continues.
- **FR-34 Computer strength.** The computer plays using the settings for the selected rank in 02 §7. Higher ranks are stronger. Pharaoh plays at full engine strength.
- **FR-35 Player labels.**
  - Local: each player area is labelled with its duellist's name, e.g. "Yami Yugi" and "Marik". When both sides play the same duellist, the colour is added: "Kaiba (White)", "Kaiba (Black)".
  - Vs Computer: the human's area is labelled "You". The computer's area is labelled with its duellist's name and rank, e.g. "Marik · Duelist (900)".
  - Each player area also shows that side's duellist portrait (the king art) as a small avatar (placeholder glyph if the art is missing).

### Duellists and unlimited time

- **FR-36 Duellist picker.** Used for every duellist choice (FR-2, FR-3).
  - It shows the current choice as one item: the duellist's portrait (a small round picture) with their name underneath. **Random** has its own picture (the Eye of Wdjat with a question mark) and is always the first option.
  - Arrow buttons on either side step to the previous or next option; swiping the item sideways does the same. The list wraps around at both ends. Each step animates the item sliding in the direction of travel (instant under `prefers-reduced-motion`).
  - Tapping the item opens a panel showing every option at once as a grid of portraits with names, in the same order; tapping one selects it and closes the panel. Tapping outside closes it without a change.
  - Order: Random first, then the duellists by popularity (`04-duellists.md` §1.1).
  - Keyboard: Left/Right arrows step when the picker has focus; Enter opens the panel.
  - The name of the current choice is announced to screen readers when it changes.
- **FR-37 Duellist choice rules.**
  - Both sides may pick the same duellist (the gold and bronze rings tell the sides apart; labels follow FR-35).
  - **Random** picks uniformly among all duellists except the one chosen for the other side. When both sides are Random, the first is drawn from all duellists and the second from the rest.
  - Duellists are cosmetic: they change piece art, names and labels, never the rules or the computer's strength.
  - The resolved duellists are part of the saved game (FR-25), so a resumed game keeps them.
- **FR-38 Duellist art.** Monster pieces show the Japanese (OCG) card artwork, art only, without the card frame. Kings show the duellist's portrait. Sources and processing are in 02 §9.
- **FR-39 Unlimited time.**
  - With **Unlimited**, no clock is shown or runs: each player area shows `∞` where the clock would be.
  - There are no timeouts and no low-time sound. Undo, pause, resume, draw offers and everything else work as usual.
  - Vs Computer, the computer thinks for its rank's move-time cap (02 §7.3).
  - The PGN `TimeControl` tag is `"-"` (FR-29).

### Opening trainer

- **FR-40 Trainer toggle.**
  - A toggle on the game screen turns the opening trainer on or off at any time during a game, in every mode (vs Computer, pass-and-play, face-to-face). It is off by default.
  - The choice is remembered across games and visits, like mute (FR-30).
  - Turning it on mid-game immediately shows the panel for the current position; turning it off hides the panel.
- **FR-41 Opening panel.**
  - While the trainer is on, a panel sits directly above the move list.
  - **Heading:** the ECO code and full name of the opening reached, e.g. "B90 · Sicilian Defense: Najdorf Variation".
  - **Body:** what the last move played is trying to achieve (FR-43). At the start position: "White chooses an opening. Tap a piece to begin."
  - Both sides' moves are explained, including the computer's.
  - Undo updates the panel to the new last move; a resumed game shows the panel for its current position.
  - **Browsing explanations:** **‹** and **›** arrows on either side of the explanation step back and forward through the explanations of the moves played so far, from the starting position to the latest move, so a player can finish reading a note even if the opponent replies quickly. Each arrow is greyed out (disabled) when there is nothing further in its direction.
    - At the latest move the panel follows the game. After stepping back it stays on the chosen move while further moves are played; stepping forward to the latest move makes it follow the game again.
    - Only the panel changes: heading, explanation, full-text dialog and **Book moves (n)** all describe the move being viewed. The board and move list stay on the current position.
    - If an undo removes the move being viewed, the panel returns to the latest move.
  - The body shows at most three lines (two on short screens); longer text ends with "…" and tapping the panel opens the full text in a dialog.
  - Face-to-face: the panel turns to face the player to move, like the pieces (FR-27).
  - **Book moves (revealable):** when the current position is in the book and has book continuations, the panel shows a small **Book moves (n)** button. The moves themselves are hidden until it is tapped; tapping opens a dialog listing every book move for the side to move, each in SAN with its move note, most common first (by the number of named lines passing through it). The list is display-only: tapping a move doesn't play it. It closes with a tap outside or after the next move, and stays hidden by default in every new position. In face-to-face the dialog appears on the half of the player to move (FR-27).
  - Screen readers hear the heading and body when they change (polite announcement).
- **FR-42 Book matching.**
  - The book is the opening tree of the Lichess opening-names dataset (02 §9a): 3,865 named lines covering 7,982 positions.
  - Positions are matched by placement, side to move, castling rights and en passant square, so transpositions are recognised.
  - The heading names the deepest named line that matches the current position; positions inside a line but before its name is reached show the nearest named ancestor.
  - **Out of book:** once a move leaves the book, the heading reads "Out of book" and the body "Left the book with <move>, after <last book opening>." It stays out of book unless a later position is in the book again (a transposition back), which resumes normal display.
  - Games started from a test-hook position (not the standard start) are always out of book.
- **FR-43 Explanations.**
  - **Every book move has its own move note** (8,192 moves): the motivation behind that move in that position, i.e. what it is trying to achieve and why now, not merely that it belongs to an opening.
  - A move is identified by the position before it and the move itself, so the same move reached by different move orders (a transposition) shares one note.
  - Each of the 149 opening **families** (e.g. "Sicilian Defense") also has a family note describing the opening's overall plan. It is shown in the full-text dialog (FR-41) under "About this opening", not in the panel body.
  - Notes are short plain English for casual players (one to three sentences): what the move fights for (centre, development, king safety, a pawn break, a gambit's compensation), the threat or plan behind it, and what it allows. No engine evaluations, no move suggestions.
  - While notes are still being written (M13 → M14), a book move without one shows "A book move in the <opening name>." followed by the family note.
  - The notes are written for this project and stored as editable data (02 §9a), so the owner can correct or extend them.
- **FR-44 Opening data loading.**
  - The book loads only when the trainer is first turned on, or when the PGN export dialog opens (for the `ECO`/`Opening` tags, FR-29); it never delays starting the app or a game, and is loaded at most once per visit.
  - While loading, the panel shows "Loading openings…". If loading fails, it shows "The opening book couldn't load." and the game is unaffected; toggling the trainer off and on retries.

### Capture animations

- **FR-45 Capture animation.**
  - When a piece is captured (including en passant and capturing while promoting), a short battle plays over the board, in the spirit of the GBA *Sacred Cards* duels: the capturing piece's art and the captured piece's art slide in from opposite sides with their names; the attacker lunges, there is an impact flash and shake, and the captured piece shatters and fades. About 1.4 s in all.
  - The move has already been made: the game, the clocks and the computer carry on underneath. Tapping the animation skips it; a new capture replaces one still playing.
  - Face-to-face, the battle faces the player to move, like the pieces (FR-27).
  - Pieces without art fall back to their placeholder tokens, which shrink and fade instead of shattering.
- **FR-46 Animation toggle.**
  - A **⚔** button in the action bar turns capture animations on or off at any time; the choice is remembered. On by default.
  - With `prefers-reduced-motion` set, capture animations never play.

