import type { SoundPlayer } from '../audio/sounds';
import type { RandomSource } from '../core/random';
import {
  clearGame,
  loadGame,
  loadPrefs,
  saveGame,
  savePrefs,
  type KeyValueStore,
  type Prefs,
  type SavedGame,
} from '../core/storage';
import type { Color, GameConfig } from '../core/types';
import type { EngineClient } from '../engine/worker-client';
import type { ArtSource } from '../ui/board/tokens';
import { showDialog, type DialogAction } from '../ui/parts/dialogs';
import { mount as mountGame, type SoundControl } from '../ui/screens/game';
import { mount as mountHome } from '../ui/screens/home';
import { mount as mountSetupComputer } from '../ui/screens/setup-computer';
import { mount as mountSetupLocal } from '../ui/screens/setup-local';
import type { EngineHost } from './engine-host';
import { GameSession, type GamePersistence } from './session';

export type ScreenName = 'home' | 'setup-local' | 'setup-computer' | 'game';

export interface AppDeps {
  root: HTMLElement;
  store: KeyValueStore;
  now: () => number;
  random: RandomSource;
  art: ArtSource;
  engineHost: EngineHost;
  /** Page URL without query string (PGN Site tag). */
  site: string;
  sound: SoundPlayer;
}

export const ENGINE_FAILED_MESSAGE = "The computer opponent couldn't load on this device.";

/** In-memory screen switching (02 §8.1) and game lifecycle. */
export class App {
  private session: GameSession | null = null;
  private unmount: (() => void) | null = null;
  private prefs: Prefs;
  private storageWarned = false;
  private engine: EngineClient | null = null;
  private readonly soundControl: SoundControl;
  screen: ScreenName = 'home';

  constructor(private readonly deps: AppDeps) {
    this.prefs = loadPrefs(deps.store);
    const sound = deps.sound;
    sound.muted = this.prefs.muted;
    this.soundControl = {
      get muted() {
        return sound.muted;
      },
      setMuted: (muted) => {
        sound.muted = muted;
        this.updatePrefs({ ...this.prefs, muted });
      },
      play: (event) => sound.play(event),
    };
  }

  get currentSession(): GameSession | null {
    return this.session;
  }

  showHome(): void {
    this.endSession();
    this.mount('home', (root) =>
      mountHome(root, {
        hasSavedGame: loadGame(this.deps.store) !== null,
        onResume: () => void this.resumeGame(),
        onAbandon: () => this.abandonFromHome(),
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
          this.confirmAbandon(() =>
            this.startGame({
              mode: 'local',
              timeControl: setup.timeControl,
              local: { orientation: setup.orientation },
            }),
          );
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
          this.confirmAbandon(() => this.startComputerGame(setup));
        },
      }),
    );
  }

  /** FR-33: wait for the engine; offer local play if it could not load. */
  private async openComputer(): Promise<void> {
    if (await this.ensureEngine()) this.showSetupComputer();
  }

  /** Resolves true once the engine is ready; otherwise shows the FR-33 message on Home. */
  private async ensureEngine(resuming = false): Promise<boolean> {
    const engine = await this.deps.engineHost.ready();
    if (this.screen !== 'home') return false;
    if (engine) {
      this.engine = engine;
      return true;
    }
    this.showEngineFailed(resuming);
    return false;
  }

  /** When a saved computer game can't resume, it can also be abandoned from here. */
  private showEngineFailed(resuming: boolean): void {
    const abandon: DialogAction[] = resuming
      ? [
          {
            id: 'abandon',
            label: 'Abandon game',
            onSelect: () => {
              handle.close();
              this.abandonFromHome();
            },
          },
        ]
      : [];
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
        ...abandon,
        { id: 'close', label: 'Close', onSelect: () => handle.close() },
      ],
    });
  }

  /** FR-25: resume the saved game in the paused state. */
  private async resumeGame(): Promise<void> {
    const saved = loadGame(this.deps.store);
    if (!saved) {
      this.showHome();
      return;
    }
    if (saved.config.mode === 'computer' && !(await this.ensureEngine(true))) return;
    this.startGame(saved.config, saved);
  }

  /** Discards the saved game from Home, after confirmation. */
  private abandonFromHome(): void {
    const handle = showDialog({
      host: this.deps.root,
      title: 'Abandon the current game?',
      message: 'The saved game will be discarded.',
      className: 'dialog--abandon',
      onDismiss: () => {},
      actions: [
        {
          id: 'abandon',
          label: 'Abandon',
          primary: true,
          onSelect: () => {
            handle.close();
            clearGame(this.deps.store);
            this.showHome();
          },
        },
        { id: 'cancel', label: 'Cancel', onSelect: () => handle.close() },
      ],
    });
  }

  /** FR-6: starting a new game while one is saved asks first. */
  private confirmAbandon(start: () => void): void {
    if (!loadGame(this.deps.store)) {
      start();
      return;
    }
    const handle = showDialog({
      host: this.deps.root,
      title: 'Abandon the current game?',
      className: 'dialog--abandon',
      actions: [
        {
          id: 'abandon',
          label: 'Abandon',
          primary: true,
          onSelect: () => {
            handle.close();
            clearGame(this.deps.store);
            start();
          },
        },
        {
          id: 'cancel',
          label: 'Cancel',
          onSelect: () => {
            handle.close();
            this.showHome();
          },
        },
      ],
    });
  }

  private readonly persistence: GamePersistence = {
    save: (game) => {
      if (!saveGame(this.deps.store, game, new Date())) this.warnStorage();
    },
    clear: () => clearGame(this.deps.store),
  };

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

  startGame(config: GameConfig, restore?: SavedGame): void {
    this.endSession();
    const session = new GameSession(
      config,
      {
        now: this.deps.now,
        random: this.deps.random,
        engine: config.mode === 'computer' ? this.engine : null,
        persist: this.persistence,
        site: this.deps.site,
      },
      restore,
    );
    this.session = session;
    const computer = config.computer;
    this.mount('game', (root) =>
      mountGame(root, {
        session,
        art: this.deps.art,
        sound: this.soundControl,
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
    if (!savePrefs(this.deps.store, prefs)) this.warnStorage();
  }

  private warnStorage(): void {
    if (this.storageWarned) return;
    this.storageWarned = true;
    console.warn('Local storage is unavailable; settings and games will not be saved.');
  }

  private mount(screen: ScreenName, mountFn: (root: HTMLElement) => () => void): void {
    this.unmount?.();
    this.screen = screen;
    this.deps.root.dataset['screen'] = screen;
    this.unmount = mountFn(this.deps.root);
    window.scrollTo(0, 0);
  }

  /** Leaving a game pauses it first, so the saved clocks are current. */
  private endSession(): void {
    this.session?.pause();
    this.session?.dispose();
    this.session = null;
  }
}
