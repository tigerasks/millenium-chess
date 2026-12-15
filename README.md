# Millennium Chess

A fan-made, Yu-Gi-Oh!-themed chess game for the browser: Yugi's side (White) vs Marik's side
(Black), standard FIDE rules, built phone-first. Play the computer at one of ten ranks, from
Hobbyist (≈100) to Pharaoh (≈3200), or play a friend on the same device, face-to-face or
pass-and-play. Includes a chess clock, undo, pause, resume after reload, PGN export and
synthesised sounds.

The design documents are in [`docs/`](docs/00-overview.md).

## Development

Requires Node.js 22 or newer.

| Command                | Does                                                         |
| ---------------------- | ------------------------------------------------------------ |
| `npm ci`               | install dependencies                                         |
| `npm run dev`          | start the dev server                                         |
| `npm run build`        | type-check and build into `dist/`                            |
| `npm run preview`      | serve `dist/`                                                |
| `npm test`             | unit tests (Vitest)                                          |
| `npm run test:e2e`     | end-to-end tests (Playwright, Chromium; builds with hooks)   |
| `npm run lint`         | ESLint plus a Prettier check                                 |
| `npm run format`       | format everything with Prettier                              |
| `npm run typecheck`    | TypeScript for the app, tests and scripts                    |
| `npm run ladder-check` | strength ladder for tuning (slow; not part of CI, see below) |

Before the first e2e run, install the browser: `npx playwright install chromium`.

`dev` and `build` first run `scripts/copy-engine.mjs`, which copies the Stockfish lite
single-threaded build from `node_modules/stockfish` into `public/engine/` (not committed).

`npm run ladder-check -- [--games 10] [--from 1] [--to 8] [--plies 200]` plays rank N against
rank N+2 in Node at about one second per move, alternating colours, and prints the scores.
Unfinished games after `--plies` half-moves count as draws. A full run takes hours.

## Deploying to GitHub Pages

The workflow in `.github/workflows/deploy.yml` lints, type-checks and tests every push and pull
request. Pushes to `main` also build the site and deploy it.

1. In the repository on GitHub, open **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Push to `main`. The site is served at `https://<user>.github.io/<repository>/`.

The build reads the sub-path from `VITE_BASE`, which the workflow sets to `/<repository>/`. To
try it locally: `VITE_BASE=/millenium-chess/ npm run build && npm run preview`.

## Piece art

Every piece shows art in a round medallion, with a gold (White) or bronze (Black) ring and a
small chess-glyph badge. The default images in `public/pieces/` are cropped square and resized to
320×320 JPEG:

- **Monsters:** the art-only ("cropped") card images from the
  [YGOPRODeck API](https://ygoprodeck.com/api-guide/).
- **Characters** (the kings and Black's pawns): anime images from the character pages on
  [Yugipedia](https://yugipedia.com/), cropped to the face or head.

| Piece  | White                  | Black                   |
| ------ | ---------------------- | ----------------------- |
| King   | Yami Yugi¹             | Yami Marik¹             |
| Queen  | Slifer the Sky Dragon  | The Winged Dragon of Ra |
| Rook   | Dark Magician          | Lava Golem              |
| Bishop | Dark Magician Girl     | Helpoemer               |
| Knight | Gaia The Fierce Knight | Viser Des               |
| Pawn   | Kuriboh                | Ghoul (Rare Hunter)¹    |

¹ From Yugipedia's "Yami Yugi", "Yami Marik" and "Rare Hunters" pages. Black's king shows Yami
Marik (Dark Marik), matching Black's Dark Marik card roster.

To replace an image:

1. Put a square image (at least 256×256 px; PNG, WebP or JPEG) in `public/pieces/`. File names
   may contain only letters, digits, `.`, `-` and `_`.
2. In `public/pieces/manifest.json`, set `file` for the piece to its file name. The keys are
   `w`/`b` (White/Black) followed by `K Q R B N P`:

   ```json
   "wQ": { "name": "Slifer the Sky Dragon", "file": "slifer.webp" },
   ```

3. Rebuild (or reload the dev server) and deploy.

Set `file` to `null` to use the built-in placeholder token (a large chess glyph) instead. A file
that is missing or fails to load also falls back to the placeholder and logs one console warning
per piece.

## Real-device checklist

For the owner to tick on real hardware:

- [ ] iPhone Safari
- [ ] Android Chrome
- [ ] Portrait on a phone; landscape on a tablet
- [ ] Moving pieces by tap-tap and by drag-and-drop
- [ ] Face-to-face with the phone flat on a table
- [ ] Pass-and-play (the board turns after each move)
- [ ] Locking the screen pauses the game
- [ ] Reloading offers Resume game and restores the game paused
- [ ] PGN export opens the share sheet
- [ ] Sounds play after the first tap; mute is remembered

## Implementation notes

Choices made during the build that the documents left open:

- **npm configuration.** The project `.npmrc` pins the public npm registry and sets
  `userconfig=/dev/null`, so a developer's personal npm settings (private registries, tokens)
  never affect this project or its lockfile.
- **TypeScript 5.9.** The spec asks for 5.x; TypeScript 7 exists but the lint tooling targets 5.
- **Menus in local games.** Each player area has its own ⋯ menu with Resign and Offer draw for
  that side, so a side can act when it isn't its turn. The action bar's ⋯ menu holds Export
  PGN, New game and Home, plus Resign in games against the computer.
- **Face-to-face controls.** Black's compact controls (Undo, Pause, ⋯) sit inside its rotated
  player area at the top. Sound is device-wide, so its toggle is only on the main action bar;
  with it there, Black's label no longer fits on a phone.
- **Landscape layout from 600 px.** The board-left, panel-right layout applies whenever the
  viewport is wider than it is tall and at least 600 px wide, not only from 900 px. Phones held
  sideways (e.g. 844×390) would otherwise get a 150 px board.
- **Square size at 360 px.** FR-31 fixes the board at viewport width − 16 px, so squares are
  43 px on a 360 px screen, 1 px under the 44 px touch target. From 390 px wide they exceed
  44 px.
- **Saving.** A game is saved as soon as it starts, so a game with no moves yet can be resumed.
  Leaving a game through Home or New game pauses it first, so the saved clocks are exact. The
  page also pauses (and saves) on `pagehide`.
- **Abandon → Cancel** returns to Home, where Resume game is offered.
- **Sounds.** Checkmate plays only the game-end gong, not the check sound.
- **Clock display** rounds down: `9.4` shows from 9.4 s until just above 9.3 s.
- **Random colour** gives White when the random draw is below 0.5.
- **Engine.** Each computer player keeps one listener on the engine, so output from a search
  that was cancelled (undo, pause, new game) is discarded even if it arrives between moves.
- **Engine failure** shows the FR-33 message with Play a Friend and a Close button.
- **PGN sharing** uses the share sheet only where the browser accepts `.pgn` files; otherwise
  the file downloads. Copy PGN is always offered.
- **Test hooks.** Games started with the `loadPosition` hook can't be resumed after a reload:
  saves replay moves from the standard start position.

## Credits

- [Stockfish](https://github.com/official-stockfish/Stockfish) chess engine, GPL-3.0, via the
  [stockfish.js](https://github.com/nmrugg/stockfish.js) WebAssembly build by Nathan Rugg.
- [chess.js](https://github.com/jhlywa/chess.js), BSD-2-Clause.
- [Cinzel](https://github.com/NDISCOVER/Cinzel-Font) font by Natanael Gama, SIL Open Font
  License 1.1, bundled via `@fontsource/cinzel`.
- Card art: Yu-Gi-Oh! artwork © Kazuki Takahashi / Konami, art-only images obtained through the
  [YGOPRODeck API](https://ygoprodeck.com/api-guide/).
- Character images (Yami Yugi, Yami Marik, Ghoul): Yu-Gi-Oh! anime © Kazuki Takahashi / Studio
  Dice / Konami, taken from [Yugipedia](https://yugipedia.com/).
- The Eye of Wdjat emblem, ornaments and sounds were made for this project.

## License

GPL-3.0; see `LICENSE`. The app ships Stockfish, which is GPL-3.0.

## Disclaimer

This is an unofficial, non-commercial fan project. It is not affiliated with, endorsed by or
sponsored by Konami, Kazuki Takahashi, Shueisha or any other rights holder. Yu-Gi-Oh! and all
related names, characters and artwork belong to their respective owners. Piece art supplied for
this project remains the property of its owners.
