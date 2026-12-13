import type { RandomSource } from '../core/random';
import { loadPrefs, savePrefs, type KeyValueStore, type Prefs } from '../core/storage';
import type { GameConfig } from '../core/types';
import type { ArtSource } from '../ui/board/tokens';
import { mount as mountGame } from '../ui/screens/game';
import { mount as mountHome } from '../ui/screens/home';
import { mount as mountSetupLocal } from '../ui/screens/setup-local';
import { GameSession } from './session';

export type ScreenName = 'home' | 'setup-local' | 'game';

export interface AppDeps {
  root: HTMLElement;
  store: KeyValueStore;
  now: () => number;
  random: RandomSource;
  art: ArtSource;
}

/** In-memory screen switching (02 §8.1) and game lifecycle. */
export class App {
  private session: GameSession | null = null;
  private unmount: (() => void) | null = null;
  private prefs: Prefs;
  private storageWarned = false;
  screen: ScreenName = 'home';

  constructor(private readonly deps: AppDeps) {
    this.prefs = loadPrefs(deps.store);
  }

  get currentSession(): GameSession | null {
    return this.session;
  }

  showHome(): void {
    this.endSession();
    this.mount('home', (root) =>
      mountHome(root, {
        hasSavedGame: false,
        onResume: () => {},
        onPlayComputer: null,
        onPlayFriend: () => this.showSetupLocal(),
      }),
    );
  }

  showSetupLocal(): void {
    this.endSession();
    this.mount('setup-local', (root) =>
      mountSetupLocal(root, {
        initial: this.prefs.localSetup,
        onBack: () => this.showHome(),
        onPlay: (setup) => {
          this.updatePrefs({ ...this.prefs, localSetup: setup });
          this.startGame({
            mode: 'local',
            timeControl: setup.timeControl,
            local: { orientation: setup.orientation },
          });
        },
      }),
    );
  }

  startGame(config: GameConfig): void {
    this.endSession();
    const session = new GameSession(config, { now: this.deps.now, random: this.deps.random });
    this.session = session;
    this.mount('game', (root) =>
      mountGame(root, {
        session,
        art: this.deps.art,
        onRematch: () => this.startGame(config),
        onNewGame: () => this.showSetupLocal(),
        onHome: () => this.showHome(),
      }),
    );
    session.start();
  }

  private updatePrefs(prefs: Prefs): void {
    this.prefs = prefs;
    if (!savePrefs(this.deps.store, prefs) && !this.storageWarned) {
      this.storageWarned = true;
      console.warn('Local storage is unavailable; settings and games will not be saved.');
    }
  }

  private mount(screen: ScreenName, mountFn: (root: HTMLElement) => () => void): void {
    this.unmount?.();
    this.screen = screen;
    this.deps.root.dataset['screen'] = screen;
    this.unmount = mountFn(this.deps.root);
    window.scrollTo(0, 0);
  }

  private endSession(): void {
    this.session?.dispose();
    this.session = null;
  }
}
