import type { GameConfig } from '../../../src/core/types';

/** The default match (FR-5) as GameConfig fields, for test configs. */
export const DEFAULT_MATCH: Pick<GameConfig, 'duellists' | 'duellistChoices'> = {
  duellists: { w: 'yami-yugi', b: 'marik' },
  duellistChoices: { w: 'yami-yugi', b: 'marik' },
};
