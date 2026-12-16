import type { GameSession, SessionState } from '../../app/session';
import { soundForMove, type SoundEvent } from '../../audio/sounds';
import type { OpeningBookLoader } from '../../app/opening-book';
import { START_FEN } from '../../core/game';
import { capturedPieces, materialLead } from '../../core/material';
import { describe as describeOpening, lastNamedOpening } from '../../core/openings';
import { getRank } from '../../core/ranks';
import { ROSTER } from '../../core/roster';
import { opposite, type Color, type Outcome, type Square } from '../../core/types';
import { BoardView } from '../board/board';
import { BoardInput } from '../board/input';
import { NO_ART, type ArtSource } from '../board/tokens';
import { ActionBar } from '../parts/action-bar';
import {
  showDialog,
  showMenu,
  showPromotionPicker,
  type DialogAction,
  type DialogHandle,
  type DialogPlacement,
  type PromotionPicker,
} from '../parts/dialogs';
import { MoveList } from '../parts/move-list';
import { describeOutcome, sideNames } from '../parts/outcome-text';
import { showExportDialog } from '../parts/pgn-export';
import { CaptureBattle } from '../parts/capture-battle';
import { addGameOverPortraits } from '../parts/game-over-portraits';
import { OpeningPanel } from '../parts/opening-panel';
import { PlayerArea } from '../parts/player-area';

/** Sound playback plus the remembered mute choice (FR-30). */
export interface SoundControl {
  readonly muted: boolean;
  setMuted(muted: boolean): void;
  play(event: SoundEvent): void;
}

export interface GameScreenDeps {
  session: GameSession;
  art?: ArtSource;
  /** Duellist names per colour (FR-35); defaults to Yugi and Marik. */
  names?: Record<Color, string>;
  sound?: SoundControl;
  trainer?: TrainerControl;
  animations?: AnimationsControl;
  onRematch: () => void;
  onNewGame: () => void;
  onHome: () => void;
}

/** The remembered on/off choice for capture animations (FR-46). */
export interface AnimationsControl {
  readonly enabled: boolean;
  setEnabled(enabled: boolean): void;
}

/** The opening trainer's remembered on/off choice and its book (FR-40, FR-44). */
export interface TrainerControl {
  readonly enabled: boolean;
  setEnabled(enabled: boolean): void;
  readonly loader: OpeningBookLoader;
}

/** Duration of a piece move animation; the turn toward the next player waits for it. */
const MOVE_ANIMATION_MS = 150;

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function iconButton(id: string, label: string, icon: string, onClick: () => void): HTMLElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn--icon';
  button.dataset['action'] = id;
  button.setAttribute('aria-label', label);
  button.title = label;
  button.textContent = icon;
  button.addEventListener('click', onClick);
  return button;
}

function textButton(id: string, label: string, onClick: () => void, primary = false): HTMLElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `btn btn--small${primary ? ' btn--primary' : ''}`;
  button.dataset['action'] = id;
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}

/** Mounts the game screen for a session. Returns an unmount function. */
export function mount(root: HTMLElement, deps: GameScreenDeps): () => void {
  const { session } = deps;
  const art = deps.art ?? NO_ART;
  const config = session.config;
  const local = config.mode === 'local';
  const faceToFace = local && config.local?.orientation === 'face-to-face';
  const passAndPlay = local && config.local?.orientation === 'pass-and-play';
  const computer = config.mode === 'computer' ? config.computer : undefined;

  const screen = document.createElement('div');
  screen.className = 'game';
  screen.dataset['mode'] = config.mode;
  if (config.local) screen.dataset['orientation'] = config.local.orientation;

  /** FR-35: "Yugi"/"Marik" locally; "You" and e.g. "Marik · Duelist (900)" vs Computer. */
  const names = sideNames(deps.names);

  /** FR-35: duellist names locally; "You" and "<duellist> · <rank>" vs the computer. */
  function labelFor(color: Color): string {
    if (!computer) return names[color];
    if (color === computer.humanColor) return 'You';
    const rank = getRank(computer.rank);
    return `${deps.names?.[color] ?? ROSTER[color].k} \u00B7 ${rank.name} (${rank.rating})`;
  }

  const areas: Record<Color, PlayerArea> = {
    w: new PlayerArea('w', labelFor('w'), art),
    b: new PlayerArea('b', labelFor('b'), art),
  };
  if (faceToFace) areas.b.element.classList.add('player--rotated');
  if (!session.timed) {
    areas.w.setUnlimited();
    areas.b.setUnlimited();
  }

  // FR-24: a Pause button next to each player's clock.
  const pauseButtons = {} as Record<Color, HTMLButtonElement>;
  for (const color of ['w', 'b'] as const) {
    const button = iconButton('pause', 'Pause', '\u275A\u275A', () => session.pause());
    pauseButtons[color] = button as HTMLButtonElement;
    areas[color].clockControls.append(button);
  }

  const topSlot = document.createElement('div');
  topSlot.className = 'game__slot game__slot--top';
  const bottomSlot = document.createElement('div');
  bottomSlot.className = 'game__slot game__slot--bottom';

  const board = new BoardView(art);
  const boardWrap = document.createElement('div');
  boardWrap.className = 'game__board';
  boardWrap.append(board.element);

  const moveList = new MoveList();
  const actionBar = new ActionBar([
    { id: 'undo', label: 'Undo', icon: '\u21B6', onClick: () => session.undo() },
    ...(computer
      ? [{ id: 'flip', label: 'Flip board', icon: '\u21C5', onClick: () => session.flip() }]
      : []),
    ...(deps.animations
      ? [
          {
            id: 'animations',
            label: 'Capture animations',
            icon: '\u2694',
            onClick: () => toggleAnimations(),
          },
        ]
      : []),
    { id: 'sound', label: 'Sound', icon: '\u266A', onClick: () => toggleMute() },
    ...(deps.trainer
      ? [
          {
            id: 'trainer',
            label: 'Opening trainer',
            icon: '\u{1F4D6}',
            onClick: () => toggleTrainer(),
          },
        ]
      : []),
    { id: 'menu', label: 'Menu', icon: '\u22EF', onClick: () => openMainMenu() },
  ]);

  screen.append(topSlot, boardWrap, bottomSlot, moveList.element, actionBar.element);
  root.replaceChildren(screen);

  /** Colour at the bottom of the screen, before any manual flip. */
  function baseBottomColor(): Color {
    if (computer)
      return session.state.flipped ? opposite(computer.humanColor) : computer.humanColor;
    return passAndPlay ? session.state.turn : 'w';
  }

  let bottomColor: Color = baseBottomColor();
  /** Face-to-face (FR-27): the colour all pieces face, following the side to move. */
  let piecesFacing: Color = session.state.turn;
  let picker: PromotionPicker | null = null;
  let gameOverDialog: DialogHandle | null = null;
  let pauseDialog: DialogHandle | null = null;
  let banner: HTMLElement | null = null;
  let frame = 0;
  let turnTimer: ReturnType<typeof setTimeout> | null = null;
  let extrasKey = '';
  const transient = new Set<DialogHandle>();

  /** Where a dialog aimed at `color` appears (FR-27: Black's half, rotated). */
  function placementFor(color: Color): { placement: DialogPlacement; rotated: boolean } {
    if (faceToFace && color === 'b') return { placement: 'top', rotated: true };
    return { placement: 'center', rotated: false };
  }

  function track(handle: DialogHandle): DialogHandle {
    transient.add(handle);
    const close = handle.close;
    return {
      element: handle.element,
      close: () => {
        transient.delete(handle);
        close();
      },
    };
  }

  function closeTransient(): void {
    for (const handle of transient) handle.close();
    transient.clear();
  }

  function placeAreas(): void {
    const topColor = opposite(bottomColor);
    topSlot.replaceChildren(areas[topColor].element);
    bottomSlot.replaceChildren(areas[bottomColor].element);
    areas[topColor].element.classList.add('player--top');
    areas[topColor].element.classList.remove('player--bottom');
    areas[bottomColor].element.classList.add('player--bottom');
    areas[bottomColor].element.classList.remove('player--top');
  }

  const input = new BoardInput(board, {
    canSelect: (square) => {
      if (picker || !session.canHumanMove()) return false;
      const piece = session.position.pieceAt(square);
      return piece !== undefined && piece.color === session.state.turn;
    },
    targetsFrom: (square) => session.position.legalTargets(square),
    onMove: (from, to) => handleMove(from, to),
    onSelectionChange: () => renderBoard(session.state),
  });

  function handleMove(from: Square, to: Square): void {
    if (!session.position.isPromotion(from, to)) {
      session.submitHumanMove(`${from}${to}`);
      return;
    }
    const color = session.state.turn;
    const opened = showPromotionPicker({ host: screen, color, art, ...placementFor(color) });
    picker = opened;
    void opened.choice.then((piece) => {
      if (picker === opened) picker = null;
      if (piece) session.submitHumanMove(`${from}${to}${piece}`);
      else renderBoard(session.state);
    });
  }

  function confirmResign(color: Color): void {
    const handle = track(
      showDialog({
        host: screen,
        title: 'Resign?',
        message: computer ? 'You resign the game.' : `${names[color]} resigns the game.`,
        ...placementFor(color),
        onDismiss: () => {},
        actions: [
          {
            id: 'confirm-resign',
            label: 'Resign',
            primary: true,
            onSelect: () => {
              handle.close();
              session.resign(color);
            },
          },
          { id: 'cancel', label: 'Cancel', onSelect: () => handle.close() },
        ],
      }),
    );
  }

  function openPlayerMenu(color: Color): void {
    track(
      showMenu({
        host: screen,
        title: names[color],
        ...placementFor(color),
        items: [
          // Face-to-face, Black's Undo lives here; White's is on the action bar (D-50).
          ...(faceToFace && color === 'b'
            ? [
                {
                  id: 'undo',
                  label: 'Undo',
                  disabled: !session.canUndo(),
                  onSelect: () => session.undo(),
                },
              ]
            : []),
          {
            id: 'resign',
            label: 'Resign',
            disabled: !session.canResign(color),
            onSelect: () => confirmResign(color),
          },
          {
            id: 'offer-draw',
            label: 'Offer draw',
            disabled: !session.canOfferDraw(color),
            onSelect: () => session.offerDraw(color),
          },
        ],
      }),
    );
  }

  function isMuted(): boolean {
    return deps.sound?.muted ?? true;
  }

  function toggleMute(): void {
    deps.sound?.setMuted(!isMuted());
    extrasKey = '';
    render(session.state);
  }

  /** Longest wait for the opening book before exporting without the ECO/Opening tags. */
  const EXPORT_BOOK_WAIT_MS = 3000;

  /** FR-29: the ECO/Opening tags need the book; exporting waits for it (briefly). */
  function openExport(): void {
    const ready = deps.trainer
      ? Promise.race([
          deps.trainer.loader.load(),
          new Promise((done) => setTimeout(done, EXPORT_BOOK_WAIT_MS)),
        ])
      : undefined;
    const opening = (): ReturnType<typeof lastNamedOpening> => {
      const book = deps.trainer?.loader.current;
      if (!book || session.position.startFen !== START_FEN) return null;
      return lastNamedOpening(session.position.movesUci, book);
    };
    track(
      showExportDialog({
        host: screen,
        getPgn: () => session.exportPgn(new Date(), opening()),
        ...(ready ? { ready } : {}),
      }),
    );
  }

  // --- Capture animations (FR-45, FR-46) ---
  const battle = new CaptureBattle(boardWrap, art);

  function toggleAnimations(): void {
    if (!deps.animations) return;
    deps.animations.setEnabled(!deps.animations.enabled);
    if (!deps.animations.enabled) battle.stop();
    render(session.state);
  }

  // --- Opening trainer (FR-40 … FR-44) ---
  let panel: OpeningPanel | null = null;
  let trainerFailed = false;
  /** The ply whose explanation is shown, or null to follow the latest move (FR-41). */
  let trainerPly: number | null = null;

  function browseExplanations(direction: -1 | 1): void {
    const total = session.position.plyCount;
    const next = Math.min(total, Math.max(0, (trainerPly ?? total) + direction));
    trainerPly = next >= total ? null : next;
    renderTrainer();
  }

  function toggleTrainer(): void {
    if (!deps.trainer) return;
    deps.trainer.setEnabled(!deps.trainer.enabled);
    trainerFailed = false;
    renderTrainer();
  }

  function renderTrainer(): void {
    const trainer = deps.trainer;
    const enabled = trainer?.enabled ?? false;
    actionBar.setPressed(
      'trainer',
      enabled,
      enabled ? 'Opening trainer on' : 'Opening trainer off',
    );
    screen.classList.toggle('game--trainer', enabled);
    if (!trainer || !enabled) {
      panel?.dispose();
      panel = null;
      return;
    }
    if (!panel) {
      panel = new OpeningPanel(screen, () => placementFor(session.state.turn), browseExplanations);
      moveList.element.before(panel.element);
    }
    panel.setFlipped(faceToFace && piecesFacing === 'b');
    const book = trainer.loader.current;
    const moves = session.position.movesUci;
    // An undo that removes the viewed move returns to following the game.
    if (trainerPly !== null && trainerPly >= moves.length) trainerPly = null;
    const viewed = trainerPly ?? moves.length;
    panel.setNavigation(book !== null && viewed > 0, book !== null && viewed < moves.length);
    if (session.position.startFen !== START_FEN) {
      panel.update({ kind: 'custom-start' });
    } else if (book) {
      panel.update(describeOpening(moves.slice(0, viewed), book));
    } else if (trainerFailed) {
      panel.update({ kind: 'error' });
    } else {
      panel.update({ kind: 'loading' });
      void trainer.loader.load().then((loaded) => {
        if (!loaded) trainerFailed = true;
        renderTrainer();
      });
    }
  }

  function openMainMenu(): void {
    track(
      showMenu({
        host: screen,
        title: 'Menu',
        items: [
          ...(computer
            ? [
                {
                  id: 'resign',
                  label: 'Resign',
                  disabled: !session.canResign(computer.humanColor),
                  onSelect: () => confirmResign(computer.humanColor),
                },
              ]
            : []),
          { id: 'export-pgn', label: 'Export PGN', onSelect: () => openExport() },
          { id: 'new-game', label: 'New game', onSelect: () => deps.onNewGame() },
          { id: 'home', label: 'Home', onSelect: () => deps.onHome() },
        ],
      }),
    );
  }

  function renderExtras(state: SessionState): void {
    if (!local) return;
    const key = `${state.status}|${state.drawOffer ?? ''}|${session.canUndo()}|${session.canPause()}`;
    if (key === extrasKey) return;
    extrasKey = key;
    for (const color of ['w', 'b'] as const) {
      const area = areas[color];
      const answering = state.status === 'playing' && state.drawOffer === opposite(color);
      area.setNotice(answering ? 'Draw offered' : null);
      area.element.classList.toggle('player--answering', answering);
      if (answering) {
        area.extra.replaceChildren(
          textButton('accept-draw', 'Accept', () => session.respondDraw(true), true),
          textButton('decline-draw', 'Decline', () => session.respondDraw(false)),
        );
      } else {
        const controls: HTMLElement[] = [];
        // FR-27: each player's ⋯ menu (Resign, Offer draw; face-to-face, Black's Undo too).
        controls.push(
          iconButton('player-menu', `${names[color]} menu`, '\u22EF', () => openPlayerMenu(color)),
        );
        area.extra.replaceChildren(...controls);
      }
    }
  }

  function renderBoard(state: SessionState): void {
    const lastMove = state.lastMove;
    board.render({
      pieces: session.position.pieces(),
      lastMove: lastMove ? { from: lastMove.from, to: lastMove.to } : undefined,
      checkSquare: state.inCheck ? session.position.kingSquare(state.turn) : undefined,
      selected: input.selected,
      targets: input.targets,
      turned: bottomColor === 'b',
      piecesFlipped: faceToFace && piecesFacing === 'b',
    });
    panel?.setFlipped(faceToFace && piecesFacing === 'b');
  }

  function renderPlayers(state: SessionState): void {
    const captures = capturedPieces(state.history);
    const lead = materialLead(session.position.pieces());
    for (const color of ['w', 'b'] as const) {
      areas[color].update({
        clockMs: color === 'w' ? state.clock.wMs : state.clock.bMs,
        running: state.runningClock === color,
        captured: captures[color],
        lead: lead?.color === color ? lead.amount : 0,
      });
    }
  }

  function render(state: SessionState): void {
    if (
      input.selected &&
      (!session.canHumanMove() || state.turn !== session.position.pieceAt(input.selected)?.color)
    ) {
      input.clear();
    }
    if (computer && baseBottomColor() !== bottomColor) {
      bottomColor = baseBottomColor();
      placeAreas();
    }
    const facing = passAndPlay ? bottomColor : faceToFace ? piecesFacing : state.turn;
    if (state.turn !== facing && turnTimer === null) scheduleTurn();
    renderBoard(state);
    renderPlayers(state);
    renderExtras(state);
    actionBar.setDisabled('undo', !session.canUndo());
    for (const button of Object.values(pauseButtons)) button.disabled = !session.canPause();
    const animationsOn = deps.animations?.enabled ?? false;
    actionBar.setPressed(
      'animations',
      animationsOn,
      animationsOn ? 'Capture animations on' : 'Capture animations off',
    );
    actionBar.setPressed('sound', !isMuted(), isMuted() ? 'Sound off' : 'Sound on');
    renderPause(state);
    moveList.update(state.history);
    renderTrainer();
    if (state.runningClock !== null) startClockLoop();
  }

  /** FR-24: while paused, an overlay hides the board so it can't be studied for free. */
  function renderPause(state: SessionState): void {
    const paused = state.paused && state.status === 'playing';
    screen.classList.toggle('game--paused', paused);
    if (paused && !pauseDialog) {
      picker?.close();
      picker = null;
      closeTransient();
      input.clear();
      pauseDialog = showDialog({
        host: screen,
        title: 'Paused',
        message: 'The clocks are stopped.',
        mirrored: faceToFace,
        className: 'dialog--pause',
        actions: [
          { id: 'resume', label: 'Resume', primary: true, onSelect: () => session.resume() },
        ],
      });
    } else if (!paused && pauseDialog) {
      pauseDialog.close();
      pauseDialog = null;
    }
  }

  /**
   * After a move's animation, turn toward the side to move: the whole board in pass-and-play
   * (FR-28), only the pieces in face-to-face (FR-27).
   */
  function scheduleTurn(): void {
    if (!passAndPlay && !faceToFace) return;
    if (turnTimer !== null) clearTimeout(turnTimer);
    turnTimer = setTimeout(
      () => {
        turnTimer = null;
        const next = session.state.turn;
        if (faceToFace) {
          piecesFacing = next;
        } else if (next !== bottomColor) {
          bottomColor = next;
          placeAreas();
        }
        renderBoard(session.state);
      },
      prefersReducedMotion() ? 0 : MOVE_ANIMATION_MS,
    );
  }

  function startClockLoop(): void {
    if (frame !== 0) return;
    const tick = (): void => {
      frame = 0;
      session.checkTime();
      const state = session.state;
      areas.w.updateClock(state.clock.wMs, state.runningClock === 'w');
      areas.b.updateClock(state.clock.bMs, state.runningClock === 'b');
      if (state.runningClock !== null) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  function endActions(onViewBoard?: () => void): DialogAction[] {
    const actions: DialogAction[] = [
      { id: 'rematch', label: 'Rematch', primary: true, onSelect: () => deps.onRematch() },
      { id: 'new-game', label: 'New game', onSelect: () => deps.onNewGame() },
      { id: 'export-pgn', label: 'Export PGN', onSelect: () => openExport() },
    ];
    if (onViewBoard) actions.push({ id: 'view-board', label: 'View board', onSelect: onViewBoard });
    return actions;
  }

  function showGameOver(outcome: Outcome): void {
    picker?.close();
    picker = null;
    closeTransient();
    input.clear();
    const text = describeOutcome(outcome, config, deps.names);
    gameOverDialog = showDialog({
      host: screen,
      title: text.headline,
      message: text.reason,
      mirrored: faceToFace,
      className: 'dialog--game-over',
      actions: endActions(() => {
        gameOverDialog?.close();
        gameOverDialog = null;
        showBanner();
      }),
    });
    addGameOverPortraits(gameOverDialog.element, outcome, art, names, faceToFace);
  }

  function showBanner(): void {
    banner = document.createElement('div');
    banner.className = 'game-over-banner';
    const label = document.createElement('span');
    label.className = 'game-over-banner__label';
    label.textContent = 'Game over';
    banner.append(label);
    for (const action of endActions()) {
      const button = textButton(action.id ?? '', action.label, action.onSelect);
      (button as HTMLButtonElement).disabled = action.disabled ?? false;
      banner.append(button);
    }
    actionBar.element.replaceWith(banner);
  }

  placeAreas();
  const unsubscribers = [
    session.on('change', render),
    session.on('gameOver', showGameOver),
    session.on('move', (move) => {
      const event = soundForMove(move);
      if (event) deps.sound?.play(event);
      // FR-45: a short battle for every capture, unless turned off or motion is reduced.
      if (move.isCapture && deps.animations?.enabled && !prefersReducedMotion()) {
        battle.play(
          { color: move.color, type: move.piece },
          { color: opposite(move.color), type: move.captured ?? 'p' },
          faceToFace && session.state.turn === 'b',
        );
      }
    }),
    session.on('gameOver', () => deps.sound?.play('gameEnd')),
    session.on('lowTime', () => deps.sound?.play('lowTime')),
  ];

  // FR-24: pause when the page is hidden (screen locked, tab switched, app backgrounded).
  const pauseIfHidden = (): void => {
    if (document.visibilityState === 'hidden') session.pause();
  };
  const pauseOnHide = (): void => session.pause();
  document.addEventListener('visibilitychange', pauseIfHidden);
  window.addEventListener('pagehide', pauseOnHide);

  render(session.state);
  const initialOutcome = session.state.outcome;
  if (initialOutcome) showGameOver(initialOutcome);

  return () => {
    battle.stop();
    panel?.dispose();
    for (const off of unsubscribers) off();
    document.removeEventListener('visibilitychange', pauseIfHidden);
    window.removeEventListener('pagehide', pauseOnHide);
    if (frame !== 0) cancelAnimationFrame(frame);
    if (turnTimer !== null) clearTimeout(turnTimer);
    picker?.close();
    closeTransient();
    gameOverDialog?.close();
    pauseDialog?.close();
    input.dispose();
    screen.remove();
  };
}
