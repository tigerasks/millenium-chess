import './ui/styles/tokens.css';
import './ui/styles/base.css';
import './ui/styles/board.css';
import './ui/styles/screens.css';
import { App } from './app/router';
import type { RandomSource } from './core/random';
import type { KeyValueStore } from './core/storage';
import { NO_ART } from './ui/board/tokens';

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app root element');

let random: RandomSource = Math.random;

/** localStorage when the browser allows it; a no-op store otherwise. */
function browserStore(): KeyValueStore {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  }
}

const app = new App({
  root,
  store: browserStore(),
  now: () => performance.now(),
  random: () => random(),
  art: NO_ART,
});
app.showHome();

if (import.meta.env.VITE_TEST_HOOKS === '1') {
  void import('./app/test-hooks').then(({ installTestHooks }) =>
    installTestHooks({
      getSession: () => app.currentSession,
      setRandom: (next) => {
        random = next;
      },
    }),
  );
}
