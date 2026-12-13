import type { RandomSource } from '../core/random';
import { loadPrefs, savePrefs, type KeyValueStore, type Prefs } from '../core/storage';
import type { Color, GameConfig } from '../core/types';
import type { EngineClient } from '../engine/worker-client';
import type { ArtSource } from '../ui/board/tokens';
import { showDialog } from '../ui/parts/dialogs';
import { mount as mountGame } from '../ui/screens/game';
import { mount as mountHome } from '../ui/screens/home';
import { mount as mountSetupComputer } from '../ui/screens/setup-computer';
import { mount as mountSetupLocal } from '../ui/screens/setup-local';
import type { EngineHost } from './engine-host';
import { GameSession } from './session';

export type ScreenName = 'home' | 'setup-local' | 'setup-computer' | 'game';

export interface AppDeps {
  root: HTMLElement;
  store: KeyValueStore;
  now: () => number;
  random: RandomSource;
  art: ArtSource;
  engineHost: EngineHost;
}

export const ENGINE_FAILED_MESSAGE = "The computer opponent couldn't load on this device.";

/** In-memory screen switching (02 §8.1) and game lifecycle. */
export class App {
  private session: GameSession | null = null;
  private unmount: (() => void) | null = null;
  private prefs: Prefs;
  private storageWarned = false;
  private engine: EngineClient | null = null;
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
        onPlayComputer: () => void this.openComputer(),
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

  showSetupComputer(): void {
    this.endSession();
    this.mount('setup-computer', (root) =>
      mountSetupComputer(root, {
        initial: this.prefs.computerSetup,
        onBack: () => this.showHome(),
        onPlay: (setup) => {
          this.updatePrefs({ ...this.prefs, computerSetup: setup });
          this.startComputerGame(setup);
        },
      }),
    );
  }

  /** FR-33: wait for the engine; offer local play if it could not load. */
  private async openComputer(): Promise<void> {
    const engine = await this.deps.engineHost.ready();
    if (this.screen !== 'home') return;
    if (engine) {
      this.engine = engine;
      this.showSetupComputer();
      return;
    }
    const handle = showDialog({
      host: this.deps.root,
      title: 'Computer unavailable',
      message: ENGINE_FAILED_MESSAGE,
      className: 'dialog--engine-failed',
      onDismiss: () => {},
      actions: [
        {
          id: 'play-friend',
          label: 'Play a Friend',
          primary: true,
          onSelect: () => {
            handle.close();
            this.showSetupLocal();
          },
        },
        { id: 'close', label: 'Close', onSelect: () => handle.close() },
      ],
    });
  }

  /** Resolves a Random colour choice afresh for every game, including rematches. */
  private startComputerGame(setup: Prefs['computerSetup']): void {
    const humanColor: Color =
      setup.colourChoice === 'random' ? (this.deps.random() < 0.5 ? 'w' : 'b') : setup.colourChoice;
    this.startGame({
      mode: 'computer',
      timeControl: setup.timeControl,
      computer: { rank: setup.rank, humanColor, colourChoice: setup.colourChoice },
    });
  }

  startGame(config: GameConfig): void {
    this.endSession();
    const session = new GameSession(config, {
      now: this.deps.now,
      random: this.deps.random,
      engine: config.mode === 'computer' ? this.engine : null,
    });
    this.session = session;
    const computer = config.computer;
    this.mount('game', (root) =>
      mountGame(root, {
        session,
        art: this.deps.art,
        onRematch: () =>
          computer
            ? this.startComputerGame({
                rank: computer.rank,
                colourChoice: computer.colourChoice,
                timeControl: config.timeControl,
              })
            : this.startGame(config),
        onNewGame: () => (computer ? this.showSetupComputer() : this.showSetupLocal()),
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
