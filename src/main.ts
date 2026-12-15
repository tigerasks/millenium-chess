import '@fontsource/cinzel/latin-400.css';
import '@fontsource/cinzel/latin-700.css';
import './ui/styles/tokens.css';
import './ui/styles/base.css';
import './ui/styles/board.css';
import './ui/styles/screens.css';
import './ui/styles/ornaments.css';
import { EngineHost } from './app/engine-host';
import { App } from './app/router';
import { SoundPlayer } from './audio/sounds';
import type { RandomSource } from './core/random';
import type { KeyValueStore } from './core/storage';
import { loadRoster } from './ui/board/art';

const found = document.getElementById('app');
if (!found) throw new Error('Missing #app root element');
const root: HTMLElement = found;

let random: RandomSource = Math.random;

/** localStorage when the browser allows it; a no-op store otherwise. */
function browserStore(): KeyValueStore {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  }
}

const engineHost = new EngineHost(import.meta.env.BASE_URL);
engineHost.start();

// FR-30: one AudioContext, created and resumed on the first user gesture.
const sound = new SoundPlayer(false);
const unlockAudio = (): void => sound.unlock();
document.addEventListener('pointerdown', unlockAudio, { once: true, capture: true });
document.addEventListener('keydown', unlockAudio, { once: true, capture: true });

async function boot(): Promise<void> {
  const { duellists } = await loadRoster(import.meta.env.BASE_URL);
  const app = new App({
    root,
    store: browserStore(),
    now: () => performance.now(),
    random: () => random(),
    roster: duellists,
    baseUrl: import.meta.env.BASE_URL,
    engineHost,
    site: `${window.location.origin}${window.location.pathname}`,
    sound,
  });
  app.showHome();

  if (import.meta.env.VITE_TEST_HOOKS === '1') {
    const { installTestHooks } = await import('./app/test-hooks');
    installTestHooks({
      getSession: () => app.currentSession,
      setRandom: (next) => {
        random = next;
      },
      failEngine: () => engineHost.start('missing-engine.js'),
    });
  }
}

void boot();
