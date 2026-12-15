# 00 — Overview: Millennium Chess

*(Working title — see `decisions.md` D-22.)*

**What:** a fan-made, Yu-Gi-Oh!-themed chess game that runs in the browser and is hosted on GitHub Pages. It uses standard chess rules. Each side plays as a duellist from the Battle City era (Yami Yugi vs Marik by default; 18 to choose from), in an Egyptian / Millennium visual theme. It's built to be played on a phone first.

**Why:** a fun way to play themed chess, either against a computer whose strength you can adjust or against a friend on the same device.

**v1 features**
- **Play vs Computer:** 10 themed ranks, from Hobbyist (≈100) to Pharaoh (≈3200). The player chooses White, Black or Random.
- **Play a Friend on one device:** face-to-face (the phone lies on the table between the players) or pass-and-play (the board turns to face the player whose move it is).
- **Duellists:** pick who you play as and against (or Random); each duellist's pieces show their monsters' Japanese card art.
- **Chess clock:** 10+0 by default; base time and increment are configurable, or Unlimited for no clock.
- Undo, pause (automatic when the screen locks), resume after reload, move list, PGN export, synthesised sounds.
- **Opening trainer** (toggle): names the opening and explains the motivation behind every book move (8,192 of them), above the move list.

**Not in v1:** online multiplayer (the architecture leaves room for it), hints or analysis, accounts. The full list is in `01-product-spec.md` §3.

**Piece art** ships as art-only card images from the YGOPRODeck API (`decisions.md` D-30); the owner can replace any of them. Pieces without art fall back to built-in placeholder tokens (`02-technical-design.md` §9).

## Documents — read in this order

| # | File | Contents |
|---|---|---|
| 1 | `00-overview.md` | This page |
| 2 | `01-product-spec.md` | What and why: goals, non-goals, reference tables, functional requirements (FR-1 … FR-44) |
| 3 | `02-technical-design.md` | How: stack and prohibitions, architecture, file layout, interfaces, storage, engine strength table, UI and theme tokens, art pipeline, sounds, edge cases, build/deploy, testing, conventions |
| 4 | `03-implementation-plan.md` | Build order: milestones M1–M14, each with acceptance criteria. Work through them in order |
| 4a | `04-duellists.md` | Duellist list, picker order and every duellist's piece roster |
| 5 | `decisions.md` | Why things are the way they are: resolved decisions with rationale, and open questions (currently none) |

**Status (13 Dec 2026):** spec complete; ready for review before handoff.
