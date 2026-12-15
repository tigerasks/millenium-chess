# 04 — Duellists

**Status: draft for the owner's review.** Rosters marked *(to confirm)* are educated guesses;
every card name below exists in the card database (checked against the YGOPRODeck API on
15 Dec 2026). Requirements are in `01-product-spec.md` (FR-36 … FR-38); the art pipeline is in
`02-technical-design.md` §9.

## 1. Who is in

Duellists from the Battle City arc, following the opponents of *Yu-Gi-Oh! The Sacred Cards*
(GBA), plus Pegasus, Mokuba and Sugoroku (Yugi's grandfather) at the owner's request. Pegasus is
only mentioned in that game, Sugoroku appears but doesn't duel, and Mokuba's game deck (plants
and reptiles) doesn't suit him, so their rosters draw on the anime, the Capsule Monsters arc and
other games instead.

### 1.1 Order in the picker

The picker lists **Random** first, then the duellists in this order (most popular first). The
order is data (`popularity` in the roster file), so it can be changed without code changes.

| # | Id | On-screen name | Other names |
|---|---|---|---|
| — | `random` | Random | |
| 1 | `yami-yugi` | Yami Yugi | Atem, the Pharaoh |
| 2 | `kaiba` | Kaiba | Seto Kaiba |
| 3 | `jonouchi` | Jonouchi | Katsuya Jonouchi, Joey Wheeler |
| 4 | `marik` | Marik | Yami Marik, Dark Marik |
| 5 | `yami-bakura` | Yami Bakura | |
| 6 | `mai` | Mai | Mai Kujaku, Mai Valentine |
| 7 | `pegasus` | Pegasus | Pegasus J. Crawford, Maximillion Pegasus |
| 8 | `anzu` | Anzu | Anzu Mazaki, Téa Gardner |
| 9 | `ishizu` | Ishizu | Ishizu Ishtar |
| 10 | `mokuba` | Mokuba | Mokuba Kaiba |
| 11 | `sugoroku` | Sugoroku | Sugoroku Mutou, Solomon Muto, Grandpa |
| 12 | `odion` | Odion | Rishid |
| 13 | `weevil` | Weevil | Insector Haga, Weevil Underwood |
| 14 | `rex-raptor` | Rex Raptor | Dinosaur Ryuzaki |
| 15 | `bandit-keith` | Bandit Keith | Keith Howard |
| 16 | `mako` | Mako Tsunami | Kajiki Ryota |
| 17 | `bonz` | Bonz | Ghost Kotsuzuka |
| 18 | `espa-roba` | Espa Roba | Esper Roba |

**Naming:** the main cast use the names the owner uses (Japanese for Jonouchi and Anzu); minor
duellists use their English names, as the owner does for Weevil. See `decisions.md` O-2.

### 1.2 Left out (candidates)

From the game's cast, these are not included in v1: Honda/Tristan (no distinctive Battle City
deck), Strings (a puppet that plays Slifer, which Yami Yugi already
uses), Lumis & Umbra (a tag team, not one duellist), Arkana (his ace is Dark Magician, already
Yami Yugi's), Rare Hunter
(an all-Exodia deck; Sugoroku takes Exodia as his queen instead) and Jean-Claude Magnum
(anime-original). Any of them can be added later as data.

## 2. Rosters

Every duellist fields the same piece types. Following D-3, pieces that come in pairs or eights
are monsters or faceless groups, never named people.

- **King:** the duellist (character portrait, not a card). The same picture is the duellist's
  avatar in the picker and in the player area.
- **Queen:** the duellist's ace (for god-card holders, their Egyptian God).
- **Rook, bishop, knight:** signature monsters.
- **Pawn:** a low-level monster the duellist fields in numbers.

| Duellist | Queen | Rook | Bishop | Knight | Pawn |
|---|---|---|---|---|---|
| Yami Yugi | Slifer the Sky Dragon | Dark Magician | Dark Magician Girl | Gaia The Fierce Knight | Kuriboh |
| Kaiba | Obelisk the Tormentor | Blue-Eyes White Dragon | Lord of D. | Vorse Raider | Saggi the Dark Clown |
| Jonouchi | Red-Eyes Black Dragon | Jinzo | Time Wizard | Gearfried the Iron Knight | Swordsman of Landstar |
| Marik | The Winged Dragon of Ra | Lava Golem | Helpoemer | Viser Des | Ghoul¹ |
| Yami Bakura | Dark Necrofear | Earthbound Spirit | The Earl of Demise | Headless Knight | Morphing Jar |
| Mai | Harpie's Pet Dragon | Harpie Lady Sisters | Cyber Harpie Lady | Harpie Queen | Harpie Lady |
| Pegasus | Thousand-Eyes Restrict | Blue-Eyes Toon Dragon | Toon Mermaid | Toon Summoned Skull | Illusionist Faceless Mage |
| Anzu *(to confirm)* | Dunames Dark Witch | Shining Friendship | Magician of Faith | Spirit of the Harp | Happy Lover |
| Ishizu | Exodia Necross | Mudora | Kelbek | Keldo | Agido |
| Mokuba | Blue-Eyes Ultimate Dragon | Cyber-Stein | Man-Eating Plant | Kanan the Swordmistress | Krokodilus |
| Sugoroku | Exodia the Forbidden One | Summoned Skull | Curse of Dragon | Celtic Guardian | Beaver Warrior |
| Odion *(to confirm)* | Mystical Beast of Serket | Embodiment of Apophis | Dark Jeroid | Mystical Knight of Jackal | Dummy Golem |
| Weevil | Perfectly Ultimate Great Moth | Insect Queen | Great Moth | Killer Needle | Petit Moth |
| Rex Raptor | Two-Headed King Rex | Serpent Night Dragon | Sword Arm of Dragon | Megazowler | Uraby |
| Bandit Keith | Barrel Dragon | Blowback Dragon | Slot Machine | Launcher Spider | Robotic Knight |
| Mako Tsunami | The Legendary Fisherman | Fortress Whale | Kairyu-Shin | Fiend Kraken | Jellyfish |
| Bonz | Dragon Zombie | Clown Zombie | Armored Zombie | Ryu-Kishin | Skull Servant |
| Espa Roba *(to confirm)* | Jinzo | Steel Scorpion | Thunder Kid | Swordsman from a Distant Land | Zone Eater |

¹ Marik's pawns stay the hooded Ghouls (a faceless group, so a character image rather than a
card). The card alternative is Revival Jam. See `decisions.md` O-3.

Where the rosters come from, for the less obvious ones:

- **Mokuba:** Krokodilus and Man-Eating Plant are the cards seen in the deck he steals in
  Duelist Kingdom; Cyber-Stein and Blue-Eyes Ultimate Dragon are his combo in *Worldwide
  Edition*; Kanan the Swordmistress is from the same deck.
- **Sugoroku:** his old deck, given to Yugi (Exodia, Celtic Guardian, Beaver Warrior), plus the
  two capsules he uses in the Capsule Monsters arc (Summoned Skull, Curse of Dragon).
- **Espa Roba:** Jinzo, then monsters from his *Sacred Cards* deck. In that game Steel Scorpion,
  Thunder Kid and Swordsman from a Distant Land are called Steel Scorpion, Kaminarikozou and
  Swordsman from a Foreign Land.

Cards appearing in two rosters (Jinzo for Jonouchi and Espa Roba) are allowed; each roster is
independent.

## 3. Art

- **Monster pieces:** the Japanese (OCG) card artwork, art only, no card frame. Where the
  OCG and TCG artwork differ, the OCG version is used.
- **Kings (and Marik's Ghouls):** character images, cropped to the face or head.
- Every image is cropped square and stored at 320×320; a 96×96 thumbnail of each king doubles as
  the picker avatar.

Sources and processing are in `02-technical-design.md` §9.
