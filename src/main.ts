import './ui/styles/tokens.css';
import './ui/styles/base.css';
import './ui/styles/board.css';
import './ui/styles/screens.css';
import { GameSession } from './app/session';
import type { RandomSource } from './core/random';
import type { GameConfig } from './core/types';
import { mount as mountGame } from './ui/screens/game';

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app root element');
const appRoot: HTMLElement = root;

let random: RandomSource = Math.random;
const sessionRandom: RandomSource = () => random();

const DEFAULT_LOCAL: GameConfig = {
  mode: 'local',
  timeControl: { baseMinutes: 10, incrementSeconds: 0 },
  local: { orientation: 'pass-and-play' },
};

let session: GameSession | null = null;
let unmount: (() => void) | null = null;

function startGame(config: GameConfig): void {
  unmount?.();
  session?.dispose();
  session = new GameSession(config, { now: () => performance.now(), random: sessionRandom });
  const current = session;
  unmount = mountGame(appRoot, {
    session: current,
    onRematch: () => startGame(current.config),
    onNewGame: () => startGame(current.config),
    onHome: () => startGame(current.config),
  });
  current.start();
}

startGame(DEFAULT_LOCAL);

if (import.meta.env.VITE_TEST_HOOKS === '1') {
  void import('./app/test-hooks').then(({ installTestHooks }) =>
    installTestHooks({
      getSession: () => session,
      setRandom: (next) => {
        random = next;
      },
    }),
  );
}
