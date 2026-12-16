import { pickRandom, type RandomSource } from './random';
import type { PieceType } from './types';

/** e.g. "yami-yugi"; see docs/04-duellists.md. */
export type DuellistId = string;
export type DuellistChoice = DuellistId | 'random';

export const PIECE_TYPES: readonly PieceType[] = ['k', 'q', 'r', 'b', 'n', 'p'];

export interface DuellistPiece {
  /** Shown in labels and read by screen readers, e.g. "Dark Magician". */
  name: string;
  /** Image path under public/duellists/, or null for the placeholder token. */
  file: string | null;
}

/** FR-20: the game-over portraits; a loser and both sides of a draw are upset. */
export type Mood = 'happy' | 'upset';

export interface Duellist {
  id: DuellistId;
  name: string;
  /** 1 = most popular; the picker lists duellists in this order (FR-36). */
  popularity: number;
  /** Small portrait under public/duellists/, or null. */
  avatar: string | null;
  /** Game-over portraits under public/duellists/, or null (FR-20). */
  moods: Readonly<Record<Mood, string>> | null;
  pieces: Readonly<Record<PieceType, DuellistPiece>>;
}

/** FR-5 defaults: Yami Yugi (White / the player) against Marik. */
export const DEFAULT_DUELLISTS = { first: 'yami-yugi', second: 'marik' } as const;

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FILE = /^[a-z0-9-]+\/[\w.-]+\.(?:png|webp|jpe?g)$/i;

function placeholderPieces(king: string): Record<PieceType, DuellistPiece> {
  const pieces = {} as Record<PieceType, DuellistPiece>;
  for (const type of PIECE_TYPES) pieces[type] = { name: type === 'k' ? king : '', file: null };
  return pieces;
}

/** Used when the roster file can't be loaded: the default match, on placeholder tokens. */
export const FALLBACK_ROSTER: readonly Duellist[] = [
  {
    id: 'yami-yugi',
    name: 'Yami Yugi',
    popularity: 1,
    avatar: null,
    moods: null,
    pieces: placeholderPieces('Yami Yugi'),
  },
  {
    id: 'marik',
    name: 'Marik',
    popularity: 2,
    avatar: null,
    moods: null,
    pieces: placeholderPieces('Marik'),
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseFile(value: unknown): string | null {
  return typeof value === 'string' && FILE.test(value) && !value.includes('..') ? value : null;
}

/** Both mood portraits, or null when either is missing or unsafe. */
function parseMoods(value: unknown): Record<Mood, string> | null {
  if (!isRecord(value)) return null;
  const happy = parseFile(value['happy']);
  const upset = parseFile(value['upset']);
  return happy && upset ? { happy, upset } : null;
}

function parseDuellist(value: unknown): Duellist | null {
  if (!isRecord(value)) return null;
  const { id, name, popularity, avatar, moods, pieces } = value;
  if (typeof id !== 'string' || !ID.test(id) || id === 'random') return null;
  if (typeof name !== 'string' || name.trim() === '') return null;
  if (typeof popularity !== 'number' || !Number.isFinite(popularity)) return null;
  if (!isRecord(pieces)) return null;
  const parsed = {} as Record<PieceType, DuellistPiece>;
  for (const type of PIECE_TYPES) {
    const piece = pieces[type];
    if (!isRecord(piece) || typeof piece['name'] !== 'string') return null;
    parsed[type] = { name: piece['name'], file: parseFile(piece['file']) };
  }
  return {
    id,
    name,
    popularity,
    avatar: parseFile(avatar),
    moods: parseMoods(moods),
    pieces: parsed,
  };
}

export interface ParsedRoster {
  /** Valid duellists, most popular first. */
  duellists: Duellist[];
  /** Entries dropped because they were malformed or repeated an id. */
  skipped: number;
}

/** Validates `public/duellists/roster.json` (02 §9). Falls back if fewer than two are valid. */
export function parseRoster(data: unknown): ParsedRoster {
  const entries = isRecord(data) && Array.isArray(data['duellists']) ? data['duellists'] : [];
  const duellists: Duellist[] = [];
  let skipped = 0;
  for (const entry of entries) {
    const duellist = parseDuellist(entry);
    if (!duellist || duellists.some((d) => d.id === duellist.id)) skipped++;
    else duellists.push(duellist);
  }
  if (duellists.length < 2) return { duellists: [...FALLBACK_ROSTER], skipped: entries.length };
  duellists.sort((a, b) => a.popularity - b.popularity);
  return { duellists, skipped };
}

/**
 * FR-37: resolves two choices. Random never picks the other side's duellist; with both Random,
 * the first is drawn from everyone and the second from the rest. Unknown ids count as Random.
 */
export function resolveDuellists(
  first: DuellistChoice,
  second: DuellistChoice,
  ids: readonly DuellistId[],
  random: RandomSource,
): [DuellistId, DuellistId] {
  const known = (choice: DuellistChoice): DuellistId | null =>
    choice !== 'random' && ids.includes(choice) ? choice : null;
  const draw = (exclude: DuellistId | null): DuellistId =>
    pickRandom(
      random,
      ids.filter((id) => id !== exclude),
    ) ??
    ids[0] ??
    DEFAULT_DUELLISTS.first;
  const a = known(first) ?? draw(known(second));
  const b = known(second) ?? draw(a);
  return [a, b];
}
