import { DEFAULT_DUELLISTS, type DuellistChoice, type DuellistId } from './duellists';
import { Game } from './game';
import { detectBoardOutcome } from './outcome';
import { DEFAULT_RANK, isRankId } from './ranks';
import { DEFAULT_TIME_CONTROL, isClockSetting } from './time-control';
import type {
  ClockSetting,
  ClockSnapshot,
  Color,
  ColourChoice,
  GameConfig,
  Orientation,
  RankId,
  UciMove,
} from './types';

/** The subset of the Web Storage API we use; injected so this module stays pure. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const PREFS_KEY = 'millennium-chess/v1/prefs';

export interface Prefs {
  muted: boolean;
  /** FR-40: the opening trainer panel is shown. */
  openingTrainer: boolean;
  /** FR-46: captures play a short battle animation. */
  captureAnimations: boolean;
  computerSetup: {
    rank: RankId;
    colourChoice: ColourChoice;
    timeControl: ClockSetting;
    you: DuellistChoice;
    opponent: DuellistChoice;
  };
  localSetup: {
    orientation: Orientation;
    timeControl: ClockSetting;
    white: DuellistChoice;
    black: DuellistChoice;
  };
}

export function defaultPrefs(): Prefs {
  return {
    muted: false,
    openingTrainer: false,
    captureAnimations: true,
    computerSetup: {
      rank: DEFAULT_RANK,
      colourChoice: 'w',
      timeControl: { ...DEFAULT_TIME_CONTROL },
      you: DEFAULT_DUELLISTS.first,
      opponent: DEFAULT_DUELLISTS.second,
    },
    localSetup: {
      orientation: 'pass-and-play',
      timeControl: { ...DEFAULT_TIME_CONTROL },
      white: DEFAULT_DUELLISTS.first,
      black: DEFAULT_DUELLISTS.second,
    },
  };
}

const DUELLIST_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Shape only; whether the id exists is checked against the roster by the caller. */
export function isDuellistChoice(value: unknown): value is DuellistChoice {
  return typeof value === 'string' && DUELLIST_ID.test(value);
}

export function isDuellistId(value: unknown): value is DuellistId {
  return isDuellistChoice(value) && value !== 'random';
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isColourChoice(value: unknown): value is ColourChoice {
  return value === 'w' || value === 'b' || value === 'random';
}

export function isOrientation(value: unknown): value is Orientation {
  return value === 'pass-and-play' || value === 'face-to-face';
}

/** Reads a value, returning null when storage is unavailable or the key is missing. */
export function readJson(store: KeyValueStore, key: string): unknown {
  let raw: string | null;
  try {
    raw = store.getItem(key);
  } catch {
    return null;
  }
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

/** Writes a value; returns false when storage is unavailable or full. */
export function writeJson(store: KeyValueStore, key: string, value: unknown): boolean {
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeKey(store: KeyValueStore, key: string): void {
  try {
    store.removeItem(key);
  } catch {
    // Storage unavailable: nothing to remove.
  }
}

function copySetting(setting: ClockSetting): ClockSetting {
  return setting === 'unlimited' ? setting : { ...setting };
}

/** Loads prefs, falling back to defaults field by field for anything missing or invalid. */
export function loadPrefs(store: KeyValueStore): Prefs {
  const prefs = defaultPrefs();
  const data = readJson(store, PREFS_KEY);
  if (!isRecord(data)) return prefs;

  if (typeof data['muted'] === 'boolean') prefs.muted = data['muted'];
  if (typeof data['openingTrainer'] === 'boolean') prefs.openingTrainer = data['openingTrainer'];
  if (typeof data['captureAnimations'] === 'boolean') {
    prefs.captureAnimations = data['captureAnimations'];
  }

  const computer = data['computerSetup'];
  if (isRecord(computer)) {
    if (isRankId(computer['rank'])) prefs.computerSetup.rank = computer['rank'];
    if (isColourChoice(computer['colourChoice'])) {
      prefs.computerSetup.colourChoice = computer['colourChoice'];
    }
    if (isClockSetting(computer['timeControl'])) {
      prefs.computerSetup.timeControl = copySetting(computer['timeControl']);
    }
    if (isDuellistChoice(computer['you'])) prefs.computerSetup.you = computer['you'];
    if (isDuellistChoice(computer['opponent'])) prefs.computerSetup.opponent = computer['opponent'];
  }

  const local = data['localSetup'];
  if (isRecord(local)) {
    if (isOrientation(local['orientation'])) prefs.localSetup.orientation = local['orientation'];
    if (isClockSetting(local['timeControl'])) {
      prefs.localSetup.timeControl = copySetting(local['timeControl']);
    }
    if (isDuellistChoice(local['white'])) prefs.localSetup.white = local['white'];
    if (isDuellistChoice(local['black'])) prefs.localSetup.black = local['black'];
  }
  return prefs;
}

export function savePrefs(store: KeyValueStore, prefs: Prefs): boolean {
  return writeJson(store, PREFS_KEY, prefs);
}

export const GAME_KEY = 'millennium-chess/v1/game';

export interface SavedGame {
  /** 2 since duellists and unlimited time; version 1 saves are discarded (D-37). */
  schemaVersion: 2;
  /** humanColor is already resolved when the colour choice was Random. */
  config: GameConfig;
  movesUci: UciMove[];
  /** Clock values just after each ply; index 0 is the starting base time. */
  clockSnapshots: ClockSnapshot[];
  /** Live values at save time, with the running side's elapsed time deducted. */
  currentClock: ClockSnapshot;
  /** False until White's first move. */
  clockStarted: boolean;
  lowTimeWarned: { w: boolean; b: boolean };
  flipped: boolean;
  drawOfferBlocked: { w: boolean; b: boolean };
  /** ISO 8601. */
  savedAt: string;
}

function isBoolPair(value: unknown): value is { w: boolean; b: boolean } {
  return isRecord(value) && typeof value['w'] === 'boolean' && typeof value['b'] === 'boolean';
}

function isClockSnapshot(value: unknown): value is ClockSnapshot {
  return (
    isRecord(value) &&
    typeof value['wMs'] === 'number' &&
    typeof value['bMs'] === 'number' &&
    Number.isFinite(value['wMs']) &&
    Number.isFinite(value['bMs']) &&
    value['wMs'] >= 0 &&
    value['bMs'] >= 0
  );
}

function isColor(value: unknown): value is Color {
  return value === 'w' || value === 'b';
}

export function isGameConfig(value: unknown): value is GameConfig {
  if (!isRecord(value) || !isClockSetting(value['timeControl'])) return false;
  const duellists = value['duellists'];
  const choices = value['duellistChoices'];
  if (!isRecord(duellists) || !isDuellistId(duellists['w']) || !isDuellistId(duellists['b'])) {
    return false;
  }
  if (!isRecord(choices) || !isDuellistChoice(choices['w']) || !isDuellistChoice(choices['b'])) {
    return false;
  }
  if (value['mode'] === 'computer') {
    const computer = value['computer'];
    return (
      isRecord(computer) &&
      isRankId(computer['rank']) &&
      isColor(computer['humanColor']) &&
      isColourChoice(computer['colourChoice'])
    );
  }
  if (value['mode'] === 'local') {
    const local = value['local'];
    return isRecord(local) && isOrientation(local['orientation']);
  }
  return false;
}

export function isSavedGameShape(value: unknown): value is SavedGame {
  if (!isRecord(value)) return false;
  const moves = value['movesUci'];
  const snapshots = value['clockSnapshots'];
  return (
    value['schemaVersion'] === 2 &&
    isGameConfig(value['config']) &&
    Array.isArray(moves) &&
    moves.every((m) => typeof m === 'string') &&
    Array.isArray(snapshots) &&
    snapshots.length === moves.length + 1 &&
    snapshots.every(isClockSnapshot) &&
    isClockSnapshot(value['currentClock']) &&
    typeof value['clockStarted'] === 'boolean' &&
    isBoolPair(value['lowTimeWarned']) &&
    typeof value['flipped'] === 'boolean' &&
    isBoolPair(value['drawOfferBlocked']) &&
    typeof value['savedAt'] === 'string'
  );
}

/**
 * Loads the in-progress game. With `knownDuellists`, a save naming a duellist that is no longer in
 * the roster is discarded too. Anything unreadable, of another schema version, containing an
 * illegal move, or already finished is removed and null returned (FR-25).
 */
export function loadGame(
  store: KeyValueStore,
  knownDuellists?: readonly DuellistId[],
): SavedGame | null {
  const data = readJson(store, GAME_KEY);
  if (data === null) return null;
  const unknownDuellist =
    isSavedGameShape(data) &&
    knownDuellists !== undefined &&
    !(['w', 'b'] as const).every((c) => knownDuellists.includes(data.config.duellists[c]));
  if (!isSavedGameShape(data) || unknownDuellist) {
    removeKey(store, GAME_KEY);
    return null;
  }
  const game = Game.fromMoves(data.movesUci);
  if (!game || detectBoardOutcome(game) !== null) {
    removeKey(store, GAME_KEY);
    return null;
  }
  return data;
}

export function saveGame(
  store: KeyValueStore,
  game: Omit<SavedGame, 'savedAt'>,
  savedAt: Date,
): boolean {
  return writeJson(store, GAME_KEY, { ...game, savedAt: savedAt.toISOString() });
}

export function clearGame(store: KeyValueStore): void {
  removeKey(store, GAME_KEY);
}
