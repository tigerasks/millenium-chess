# Millennium Chess

A fan-made, Yu-Gi-Oh!-themed chess game for the browser: Yugi's side vs Marik's side, standard
chess rules, phone-first. Play the computer (10 ranks, Hobbyist to Pharaoh) or a friend on the
same device.

## Development

Requires Node.js 22 or newer.

| Command                                                 | Does                                    |
| ------------------------------------------------------- | --------------------------------------- |
| `npm ci`                                                | install dependencies                    |
| `npm run dev`                                           | start the dev server                    |
| `npm run build`                                         | type-check and build into `dist/`       |
| `npm run preview`                                       | serve `dist/`                           |
| `npm test`                                              | unit tests (Vitest)                     |
| `npm run test:e2e`                                      | end-to-end tests (Playwright, Chromium) |
| `npm run lint` / `npm run format` / `npm run typecheck` | as named                                |

`dev` and `build` first run `scripts/copy-engine.mjs`, which copies the Stockfish lite
single-threaded build into `public/engine/` (not committed).

## Credits

- [Stockfish](https://github.com/official-stockfish/Stockfish), GPL-3.0, via the
  [stockfish.js](https://github.com/nmrugg/stockfish.js) WebAssembly build.
- [chess.js](https://github.com/jhlywa/chess.js), BSD-2-Clause.
- [Cinzel](https://fonts.google.com/specimen/Cinzel) font, SIL Open Font License.

## License

GPL-3.0; see `LICENSE`. The app ships Stockfish, which is GPL-3.0.

## Disclaimer

This is an unofficial, non-commercial fan project. It is not affiliated with, endorsed by or
sponsored by Konami, Kazuki Takahashi, Shueisha or any other rights holder. Yu-Gi-Oh! and all
related names and artwork belong to their respective owners.
