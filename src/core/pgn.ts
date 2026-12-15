import { getRank } from './ranks';
import { SIDE_NAMES } from './roster';
import type { Color, GameConfig, Outcome } from './types';

export const PGN_EVENT = 'Millennium Chess';
const MAX_LINE = 80;

export interface PgnInput {
  config: GameConfig;
  /** Moves in SAN, in order. */
  sans: readonly string[];
  outcome?: Outcome | undefined;
  /** Page URL without query string. */
  site: string;
  /** The last named opening reached, for the ECO and Opening tags (FR-29). */
  opening?: { eco: string; name: string } | null | undefined;
  /** Duellist names per colour, used for local games. */
  names?: Readonly<Record<Color, string>> | undefined;
  date: Date;
}

function pad(n: number, width = 2): string {
  return String(n).padStart(width, '0');
}

function escapeTag(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/** FR-29 player names: duellist names locally; Player and Computer (rank) vs the computer. */
export function playerName(
  config: GameConfig,
  color: Color,
  names?: Readonly<Record<Color, string>>,
): string {
  const computer = config.mode === 'computer' ? config.computer : undefined;
  if (!computer) return names?.[color] ?? SIDE_NAMES[color];
  if (color === computer.humanColor) return 'Player';
  const rank = getRank(computer.rank);
  return `Computer (${rank.name} ${rank.rating})`;
}

function termination(outcome: Outcome | undefined): string {
  if (!outcome) return 'unterminated';
  return outcome.reason === 'timeout' || outcome.reason === 'timeout-vs-insufficient'
    ? 'time forfeit'
    : 'normal';
}

/** Numbered SAN movetext followed by the result, wrapped at 80 characters. */
export function movetext(sans: readonly string[], result: string): string {
  const tokens: string[] = [];
  sans.forEach((san, i) => {
    tokens.push(i % 2 === 0 ? `${i / 2 + 1}. ${san}` : san);
  });
  tokens.push(result);
  const lines: string[] = [];
  let line = '';
  for (const token of tokens) {
    if (line && line.length + 1 + token.length > MAX_LINE) {
      lines.push(line);
      line = token;
    } else {
      line = line ? `${line} ${token}` : token;
    }
  }
  lines.push(line);
  return lines.join('\n');
}

/** Builds the PGN with the tags and order from FR-29. */
export function buildPgn(input: PgnInput): string {
  const { config, date } = input;
  const result = input.outcome?.result ?? '*';
  const tags: [string, string][] = [
    ['Event', PGN_EVENT],
    ['Site', input.site],
    ['Date', `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`],
    ['Round', '-'],
    ['White', playerName(config, 'w', input.names)],
    ['Black', playerName(config, 'b', input.names)],
    ['Result', result],
    [
      'TimeControl',
      config.timeControl === 'unlimited'
        ? '-'
        : `${config.timeControl.baseMinutes * 60}+${config.timeControl.incrementSeconds}`,
    ],
    ['Termination', termination(input.outcome)],
  ];
  if (input.opening) tags.push(['ECO', input.opening.eco], ['Opening', input.opening.name]);
  const header = tags.map(([key, value]) => `[${key} "${escapeTag(value)}"]`).join('\n');
  return `${header}\n\n${movetext(input.sans, result)}\n`;
}

/** `millennium-chess-YYYYMMDD-HHMM.pgn` in local time. */
export function pgnFilename(date: Date): string {
  const day = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}`;
  return `millennium-chess-${day}-${time}.pgn`;
}
