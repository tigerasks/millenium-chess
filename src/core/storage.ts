import { DEFAULT_RANK, isRankId } from './ranks';
import { DEFAULT_TIME_CONTROL, isTimeControl } from './time-control';
import type { ColourChoice, Orientation, RankId, TimeControl } from './types';

/** The subset of the Web Storage API we use; injected so this module stays pure. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const PREFS_KEY = 'millennium-chess/v1/prefs';

export interface Prefs {
  muted: boolean;
  computerSetup: { rank: RankId; colourChoice: ColourChoice; timeControl: TimeControl };
  localSetup: { orientation: Orientation; timeControl: TimeControl };
}

export function defaultPrefs(): Prefs {
  return {
    muted: false,
    computerSetup: {
      rank: DEFAULT_RANK,
      colourChoice: 'w',
      timeControl: { ...DEFAULT_TIME_CONTROL },
    },
    localSetup: { orientation: 'pass-and-play', timeControl: { ...DEFAULT_TIME_CONTROL } },
  };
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

/** Loads prefs, falling back to defaults field by field for anything missing or invalid. */
export function loadPrefs(store: KeyValueStore): Prefs {
  const prefs = defaultPrefs();
  const data = readJson(store, PREFS_KEY);
  if (!isRecord(data)) return prefs;

  if (typeof data['muted'] === 'boolean') prefs.muted = data['muted'];

  const computer = data['computerSetup'];
  if (isRecord(computer)) {
    if (isRankId(computer['rank'])) prefs.computerSetup.rank = computer['rank'];
    if (isColourChoice(computer['colourChoice'])) {
      prefs.computerSetup.colourChoice = computer['colourChoice'];
    }
    if (isTimeControl(computer['timeControl'])) {
      prefs.computerSetup.timeControl = { ...computer['timeControl'] };
    }
  }

  const local = data['localSetup'];
  if (isRecord(local)) {
    if (isOrientation(local['orientation'])) prefs.localSetup.orientation = local['orientation'];
    if (isTimeControl(local['timeControl'])) {
      prefs.localSetup.timeControl = { ...local['timeControl'] };
    }
  }
  return prefs;
}

export function savePrefs(store: KeyValueStore, prefs: Prefs): boolean {
  return writeJson(store, PREFS_KEY, prefs);
}
