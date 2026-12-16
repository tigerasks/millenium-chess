# Decisions log

This is the source of truth for what's settled and why. The details live in the spec documents; each entry points to them rather than repeating them.

## Resolved

| ID | Decision | Rationale | Details in |
|---|---|---|---|
| D-1 | Standard FIDE chess; pieces are themed visuals with no special abilities | Keeps scope small; the engine works unchanged | 01 §2–3 |
| D-2 | Piece roster: Yugi's side vs Marik's side (Battle City). Black uses Dark Marik's manga cards (Viser Des, Helpoemer, Lava Golem). Since D-34 this is the default match | Most iconic manga picks; master/apprentice pairing on White (Dark Magician rook > Dark Magician Girl bishop) | 01 §5.1 |
| D-3 | Pieces that come in pairs or eights are monsters or faceless groups, never named people | Avoids two copies of one character on the board | 01 §5.1 |
| D-4 | Static site on GitHub Pages; fully client-side | Free and simple to share. No custom headers, so single-threaded engine only | 02 §1, §12 |
| D-5 | Mobile-first; also works on desktop | Owner's main device is a phone | FR-31 |
| D-6 | Clock for both sides, including the computer. Default 10+0, configurable, optional increment | Owner's request | FR-4, FR-15–18 |
| D-7 | 10 strength levels modelled on chess.com's "Play Coach" ladder (100 → 3200; owner's screenshots, Dec 2026) | Named levels are easier to choose than a raw rating | 01 §5.2, 02 §7 |
| D-8 | Official card art, supplied by the owner as files. The agent never downloads art. Placeholders as fallback (download rule superseded by D-30) | Owner's choice. Known risk: a takedown notice; keeping the art swappable limits the damage | FR-11, 02 §9 |
| D-9 | Modes: vs Computer, and Local two-player (Face-to-face or Pass-and-play) | Owner's request | FR-3, FR-27, FR-28 |
| D-10 | Colour vs Computer: White / Black / Random | Owner's request | FR-2 |
| D-11 | In scope: undo, move list, PGN export, sounds, board flip, resume. Hints out of scope | Owner's choice | 01 §3, §6 |
| D-12 | Undo takes back to the human's turn vs Computer, one move in local games; clocks restored | Simple and fair; can't be used to gain time | FR-23 |
| D-13 | Pause button, plus automatic pause when the page is hidden; resumed games start paused | Locking a phone shouldn't lose a game on time | FR-24, FR-25 |
| D-14 | Sounds are synthesised in code; no audio files | No assets to source and no further IP questions | FR-30, 02 §10 |
| D-15 | Manual flip only vs Computer | Local orientation is set by the mode | FR-26 |
| D-16 | PGN export: standard tags, share sheet → download fallback, plus copy | Works on phones and desktop | FR-29 |
| D-17 | Face-to-face: the far player's clock, buttons and dialogs are rotated too | Like a physical clock between two players | FR-27 |
| D-18 | Resign in all modes; draw offers only in local games; automatic draws always apply | The computer can't negotiate | FR-19, FR-21, FR-22 |
| D-19 | Egyptian / Millennium visual theme | Fits the Battle City / Egyptian Gods setting | FR-32 |
| D-20 | Theme details: sandstone/lapis board, gold highlights, Eye of Wdjat icon; no Yu-Gi-Oh! logo or font | Owner approved the proposal | 02 §8.4 |
| D-21 | Themed rank names: Hobbyist, Ghoul, Rare Hunter, **Duelist (default)**, Finalist, Tomb Keeper, Millennium Bearer, High Priest, King of Games, Pharaoh | Owner wanted "Duelist" as the default and "Hobbyist" at the bottom | 01 §5.2 |
| D-22 | Working title "Millennium Chess" (used in the title, PGN Event tag and filenames) | Placeholder; can be changed with a find-and-replace before handoff | 01, 02 |
| D-23 | Stack: Vite + TypeScript, chess.js, Stockfish lite single-threaded WASM, no UI framework. Online play out of v1, with a PlayerController seam for it | Light, static-host friendly; online play can be added later without a rewrite | 02 §1, §4 |
| D-24 | Repository licensed GPL-3.0 | Required because the app ships Stockfish (GPL-3.0) | 02 §2 |
| D-25 | Pieces are medallion tokens with a small chess-glyph badge | Card art alone doesn't show piece type; the badge keeps the game playable | FR-11, 02 §8.5 |
| D-26 | No clock runs before White's first move | Lets players set the phone down and get ready | FR-15 |
| D-27 | Pausing hides the board | Stops pause being used as free thinking time | FR-24 |
| D-28 | Captured pieces and material lead shown next to each clock | Standard in chess apps; cheap to build | FR-13 |
| D-29 | Weakened ranks (1–5) use depth limits plus random choice among top engine lines, with a human-feel delay; ranks 6–9 use UCI_Elo; Pharaoh plays at full strength | Stockfish can't limit itself below ≈1320 | 02 §7 |
| D-30 | Default piece art is the art-only ("cropped") card images from the YGOPRODeck API, downloaded once, cropped square and committed to `public/pieces/`. The kings and Black's pawns aren't cards; they use anime images from Yugipedia's character pages (Yami Yugi, Yami Marik, a hooded Ghoul), cropped to the face. Supersedes the download ban in D-8 | Owner's request (13 Dec 2026); card stand-ins for the characters didn't work, so the owner asked for other sources (15 Dec 2026). The owner can still replace any image through the manifest | 02 §9, README |
| D-31 | Home: when a game is saved, the link under **Resume game** reads **New game** (was "Abandon saved game"); it still asks before discarding | Owner's request (15 Dec 2026) | FR-1 |
| D-32 | All monster pieces use the Japanese (OCG) card artwork, art only, from Yugipedia's official-artwork files (`<Card>-OW.png`); the YGOPRODeck (TCG) images are replaced. Kings and faceless groups use character images | Owner's request (15 Dec 2026). Amends D-30 | FR-38, 02 §9, 04 §3 |
| D-33 | **Unlimited** time: no clock, no timeouts; the computer thinks for its rank's cap; PGN `TimeControl "-"` | Owner's request | FR-39, 02 §7.3 |
| D-34 | Each side picks a duellist (with Random); default Yami Yugi vs Marik. Duellists are cosmetic (art, names, labels). Same duellist on both sides is allowed; Random never repeats the other side's pick | Owner's request; mirror matches are harmless because rings show the colour | FR-36, FR-37, 04 |
| D-35 | Duellist list follows the Battle City opponents of *The Sacred Cards* plus Pegasus, ordered by popularity with Random first. The picker steps through options with arrows or swipes, or opens a grid to pick directly, and shows portraits, not just text | Owner's request (15 Dec 2026) | FR-36, 02 §8.6, 04 §1 |
| D-36 | Colour choice labels become **White / Random / Black** (were "Yugi (White)" / "Marik (Black)"), since sides are no longer fixed to Yugi and Marik | Follows from D-34 | FR-2 |
| D-37 | Saved-game schema goes to version 2; version 1 saves are discarded rather than migrated | Simplest; loses at most one in-progress game once | 02 §6 |
| D-38 | Rosters in `04-duellists.md` approved, with changes: Espa Roba keeps only one Jinzo; Rare Hunter is replaced by Sugoroku (Yugi's grandfather) with Exodia as his queen only; Mokuba is added. Rosters for Pegasus, Mokuba and Sugoroku draw on the anime, the Capsule Monsters arc and other games | Owner's review (15 Dec 2026): too many Jinzo variants, and five Exodia pieces is too much Exodia | 04 §1–2 |
| D-39 | Names: Japanese for the main cast (Jonouchi, Anzu, Sugoroku), English for minor duellists (Weevil, Rex Raptor) | Owner approved | 04 §1.1 |
| D-40 | Marik's pawns stay the hooded Ghouls (character image), not a card | Owner's choice | 04 §2 |
| D-41 | Face-to-face: the board stays still and all pieces turn to face the player to move (was: Black's pieces permanently rotated). Black's player area and Black-facing dialogs stay rotated | Owner's clarification (15 Dec 2026) of the original request | FR-27, 02 §8.2 |
| D-42 | Opening trainer: toggleable panel above the move list naming the opening and explaining the last move. Book from the Lichess chess-openings dataset (CC0), compiled at build time and loaded only when the trainer is on. Explanations layered: move notes for the first three plies, variation notes, family notes | Owner's request (15 Dec 2026). 8,192 distinct book moves are too many to explain one by one, so deeper moves share their variation's or family's note | FR-40 … FR-44, 02 §9a |
| D-43 | Every one of the 8,192 book moves gets its own note about its motivation; variation notes are dropped; family notes stay as "About this opening" context. Notes are pre-written data, keyed by (position before, move) so transpositions share one note, and written family by family from a build-generated worklist | Owner's request (15 Dec 2026): knowing a move belongs to an opening isn't enough; the point is to understand why it's played. Amends D-42 | FR-43, 02 §9a, M13–M14 |
| D-44 | The book moves available next are revealable: hidden behind a "Book moves (n)" button that opens a display-only list with each move's note, most common first | Owner's choice (15 Dec 2026): useful for learning, but not shown unasked so it doesn't become a constant hint | FR-41, 02 §8.7 |
| D-45 | Face-to-face: the opening panel turns to face the player to move, like the pieces | Owner's choice | FR-41 |
| D-46 | PGN exports carry `ECO` and `Opening` tags for the last named opening reached, whether or not the trainer is on; export loads the book if needed and omits the tags if it can't | Owner's choice | FR-29, FR-44 |
| D-47 | The opening panel can step back and forward through the explanations of moves already played; once stepped back it stays put while the game continues | Owner's request (16 Dec 2026): a quick reply shouldn't stop a player reading the note on their own move | FR-41, 02 §8.7 |
| D-48 | PGN export: the save button reads **Download** and always downloads the file; the share sheet is dropped. Amends D-16 | Owner's request (16 Dec 2026) | FR-29 |
| D-49 | Capture animations: a short Sacred Cards-style battle over the board for every capture; non-blocking, skippable, toggleable (remembered, on by default), never with reduced motion | Owner's request (16 Dec 2026) | FR-45, FR-46, 02 §8.8 |
| D-50 | Pause moves next to each player's clock; its action-bar slot goes to the animation toggle. In face-to-face, Black's Undo moves into Black's ⋯ menu so Black's name still fits | Owner's suggestion (16 Dec 2026) | FR-24, FR-27, 02 §8.2 |
| D-51 | Game-over portraits: each duellist shown happy (winner) or unhappy (loser, and both after a draw), from the Duel Links expression art for one consistent style | Owner's request (16 Dec 2026); Duel Links has expression sets for all 18 duellists, anime stills don't | FR-20, 02 §8.9 |
| D-52 | Home shows only **Resume game** (when a game is saved), **Play vs Computer** and **Play a Friend**; the **New game** link is dropped, since starting a game already asks before discarding the saved one (FR-6). Supersedes D-31 | Owner's request (17 Dec 2026) | FR-1 |

## Open questions

None.
