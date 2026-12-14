import { ornament } from '../parts/ornaments';

export interface HomeScreenDeps {
  hasSavedGame: boolean;
  onResume: () => void;
  /** Discard the saved game (asks for confirmation). */
  onAbandon: () => void;
  onPlayComputer: (() => void) | null;
  onPlayFriend: () => void;
}

function button(label: string, onClick: () => void, primary = false): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `btn btn--large${primary ? ' btn--primary' : ''}`;
  el.textContent = label;
  el.addEventListener('click', onClick);
  return el;
}

/** FR-1: title, emblem and the main menu. */
export function mount(root: HTMLElement, deps: HomeScreenDeps): () => void {
  const screen = document.createElement('main');
  screen.className = 'screen home';

  const emblem = document.createElement('img');
  emblem.className = 'home__emblem';
  emblem.src = `${import.meta.env.BASE_URL}favicon.svg`;
  emblem.alt = '';
  emblem.width = 120;
  emblem.height = 120;

  const title = document.createElement('h1');
  title.className = 'home__title';
  title.textContent = 'Millennium Chess';

  const subtitle = document.createElement('p');
  subtitle.className = 'home__subtitle';
  subtitle.textContent = 'Yugi vs Marik';

  const menu = document.createElement('nav');
  menu.className = 'home__menu';
  if (deps.hasSavedGame) {
    menu.append(button('Resume game', deps.onResume, true));
    const abandon = document.createElement('button');
    abandon.type = 'button';
    abandon.className = 'btn btn--quiet home__abandon';
    abandon.textContent = 'Abandon saved game';
    abandon.addEventListener('click', deps.onAbandon);
    menu.append(abandon);
  }
  if (deps.onPlayComputer) {
    menu.append(button('Play vs Computer', deps.onPlayComputer, !deps.hasSavedGame));
  }
  menu.append(button('Play a Friend', deps.onPlayFriend));

  screen.append(
    emblem,
    ornament('zigzag', 'home__ornament'),
    title,
    subtitle,
    ornament('lotus', 'home__ornament'),
    menu,
  );
  root.replaceChildren(screen);
  return () => screen.remove();
}
