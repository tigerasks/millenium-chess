# Millennium Chess

A fan-made, Yu-Gi-Oh!-themed chess game for the browser: Yugi's side (White) vs Marik's side
(Black), standard FIDE rules, built phone-first. Play the computer at one of ten ranks, from
Hobbyist (≈100) to Pharaoh (≈3200), or play a friend on the same device, face-to-face or
pass-and-play. Includes a chess clock, undo, pause, resume after reload, PGN export,
synthesised sounds, an opening trainer and Sacred Cards-style capture battles (⚔ turns them off).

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

## Duellists and piece art

Each side plays as one of 18 duellists (see `docs/04-duellists.md`). A duellist's pieces are
their portrait (king) and five of their monsters. Every piece is a round medallion with a gold
(White) or bronze (Black) ring and a small chess-glyph badge.

Everything lives in `public/duellists/`:

- `roster.json` lists the duellists in popularity order, their pieces' names and image files, and
  where each image came from (`source`).
- `<duellist-id>/k.jpg … p.jpg` are the pieces (320×320) and `avatar.jpg` the 96×96 portrait.
- `<duellist-id>/happy.png` and `upset.png` are the game-over portraits (192×192, transparent),
  listed under `moods`, with their sources under `moodSources`.

The images come from [Yugipedia](https://yugipedia.com/): for monsters the card's original
(Japanese/OCG) artwork without the card frame, or Master Duel's artwork where Yugipedia has no
original-artwork file; for duellists (and Marik's Ghouls) an anime still, cropped to the face;
for the game-over portraits, Duel Links' expression art (`<Name>-DULI-Expression-<n>.png`).

**Changing a roster or an image:**

1. Edit `public/duellists/roster.json`: a piece's `name`, and its `source.file` (a Yugipedia file
   name) with an optional `source.crop` (`{ "x", "y", "size" }` in source pixels) for subjects
   that aren't centred. Or put your own square image at the piece's `file` path.
2. On a Mac, run `node scripts/fetch-art.mjs --force --only <duellist-id>`. It downloads from
   Yugipedia one request at a time (originals are cached in `.cache/art/`), crops and resizes
   with `sips`, and writes the JPEGs. Without `--force` it only fills in missing images.
3. Commit the images. The site never loads images from Yugipedia at runtime.

Set a piece's `file` to `null` to use the built-in placeholder token (a large chess glyph). A file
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
- [ ] PGN export downloads the file (Download) and Copy PGN works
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
- **Pause beside the clocks.** Each player area has its own Pause next to its clock, which
  frees the action-bar slot for the ⚔ capture-animation toggle. Face-to-face, Black's Undo is
  in Black's ⋯ menu so Black's name still fits on a 360 px phone.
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
- **Strength heading.** On the computer setup screen the rank list is headed "Strength", so it
  isn't confused with the **Opponent** duellist picker above it.
- **Random duellist picture** is `public/duellists/random.svg` (the Eye of Wdjat with a "?"),
  drawn for this project.
- **Engine.** Each computer player keeps one listener on the engine, so output from a search
  that was cancelled (undo, pause, new game) is discarded even if it arrives between moves.
- **Engine failure** shows the FR-33 message with Play a Friend and a Close button.
- **PGN export** always downloads the file; the share sheet was dropped at the owner's request.
- **Test hooks.** Games started with the `loadPosition` hook can't be resumed after a reload:
  saves replay moves from the standard start position.

## Credits

- [Stockfish](https://github.com/official-stockfish/Stockfish) chess engine, GPL-3.0, via the
  [stockfish.js](https://github.com/nmrugg/stockfish.js) WebAssembly build by Nathan Rugg.
- [chess.js](https://github.com/jhlywa/chess.js), BSD-2-Clause.
- [Cinzel](https://github.com/NDISCOVER/Cinzel-Font) font by Natanael Gama, SIL Open Font
  License 1.1, bundled via `@fontsource/cinzel`.
- Card artwork: Yu-Gi-Oh! © Kazuki Takahashi / Konami; character images from the Yu-Gi-Oh!
  anime © Kazuki Takahashi / Studio Dice / Konami. All taken from
  [Yugipedia](https://yugipedia.com/); each image's file name is in `public/duellists/roster.json`.
- The Eye of Wdjat emblem, ornaments and sounds were made for this project.

## License

GPL-3.0; see `LICENSE`. The app ships Stockfish, which is GPL-3.0.

## Disclaimer

This is an unofficial, non-commercial fan project. It is not affiliated with, endorsed by or
sponsored by Konami, Kazuki Takahashi, Shueisha or any other rights holder. Yu-Gi-Oh! and all
related names, characters and artwork belong to their respective owners. Piece art supplied for
this project remains the property of its owners.
