import type { GameSession, SessionState } from '../../app/session';
import { capturedPieces, materialLead } from '../../core/material';
import { SIDE_NAMES } from '../../core/roster';
import type { Color, Outcome, Square } from '../../core/types';
import { BoardView } from '../board/board';
import { BoardInput } from '../board/input';
import { NO_ART, type ArtSource } from '../board/tokens';
import {
  showDialog,
  showPromotionPicker,
  type DialogAction,
  type DialogHandle,
  type PromotionPicker,
} from '../parts/dialogs';
import { MoveList } from '../parts/move-list';
import { describeOutcome } from '../parts/outcome-text';
import { PlayerArea } from '../parts/player-area';

export interface GameScreenDeps {
  session: GameSession;
  art?: ArtSource;
  onRematch: () => void;
  onNewGame: () => void;
}

/** Mounts the game screen for a started session. Returns an unmount function. */
export function mount(root: HTMLElement, deps: GameScreenDeps): () => void {
  const { session } = deps;
  const art = deps.art ?? NO_ART;
  const bottomColor: Color = 'w';
  const topColor: Color = 'b';

  const screen = document.createElement('div');
  screen.className = 'game';

  const areas: Record<Color, PlayerArea> = {
    w: new PlayerArea('w', SIDE_NAMES.w, art),
    b: new PlayerArea('b', SIDE_NAMES.b, art),
  };
  areas[topColor].element.classList.add('player--top');
  areas[bottomColor].element.classList.add('player--bottom');

  const board = new BoardView(art);
  const boardWrap = document.createElement('div');
  boardWrap.className = 'game__board';
  boardWrap.append(board.element);

  const moveList = new MoveList();

  screen.append(areas[topColor].element, boardWrap, areas[bottomColor].element, moveList.element);
  root.replaceChildren(screen);

  let picker: PromotionPicker | null = null;
  let gameOverDialog: DialogHandle | null = null;
  let banner: HTMLElement | null = null;
  let frame = 0;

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
    const opened = showPromotionPicker({ host: screen, color, art });
    picker = opened;
    void opened.choice.then((piece) => {
      if (picker === opened) picker = null;
      if (piece) session.submitHumanMove(`${from}${to}${piece}`);
      else renderBoard(session.state);
    });
  }

  function renderBoard(state: SessionState): void {
    const lastMove = state.lastMove;
    board.render({
      pieces: session.position.pieces(),
      lastMove: lastMove ? { from: lastMove.from, to: lastMove.to } : undefined,
      checkSquare: state.inCheck ? session.position.kingSquare(state.turn) : undefined,
      selected: input.selected,
      targets: input.targets,
      turned: false,
    });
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
    renderBoard(state);
    renderPlayers(state);
    moveList.update(state.history);
    if (state.runningClock !== null) startClockLoop();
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
      { id: 'export-pgn', label: 'Export PGN', disabled: true, onSelect: () => {} },
    ];
    if (onViewBoard) actions.push({ id: 'view-board', label: 'View board', onSelect: onViewBoard });
    return actions;
  }

  function showGameOver(outcome: Outcome): void {
    picker?.close();
    picker = null;
    input.clear();
    const text = describeOutcome(outcome, session.config);
    gameOverDialog = showDialog({
      host: screen,
      title: text.headline,
      message: text.reason,
      className: 'dialog--game-over',
      actions: endActions(() => {
        gameOverDialog?.close();
        gameOverDialog = null;
        showBanner();
      }),
    });
  }

  function showBanner(): void {
    banner = document.createElement('div');
    banner.className = 'game-over-banner';
    const label = document.createElement('span');
    label.className = 'game-over-banner__label';
    label.textContent = 'Game over';
    banner.append(label);
    for (const action of endActions()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn';
      button.textContent = action.label;
      button.disabled = action.disabled ?? false;
      if (action.id) button.dataset['action'] = action.id;
      button.addEventListener('click', action.onSelect);
      banner.append(button);
    }
    moveList.element.after(banner);
  }

  const unsubscribers = [session.on('change', render), session.on('gameOver', showGameOver)];

  render(session.state);
  const initialOutcome = session.state.outcome;
  if (initialOutcome) showGameOver(initialOutcome);

  return () => {
    for (const off of unsubscribers) off();
    if (frame !== 0) cancelAnimationFrame(frame);
    picker?.close();
    gameOverDialog?.close();
    banner?.remove();
    input.dispose();
    screen.remove();
  };
}
