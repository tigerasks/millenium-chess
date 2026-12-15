import type { Duellist } from '../../core/duellists';
import type { Prefs } from '../../core/storage';
import type { Orientation } from '../../core/types';
import { ChoiceGroup } from '../parts/choice-group';
import { DuellistPicker } from '../parts/duellist-picker';
import { ornament } from '../parts/ornaments';
import { TimeControlPicker } from '../parts/time-control-picker';

export interface SetupLocalDeps {
  initial: Prefs['localSetup'];
  roster: readonly Duellist[];
  baseUrl: string;
  onPlay: (setup: Prefs['localSetup']) => void;
  onBack: () => void;
}

/** FR-3: duellists, orientation and time control for a game on one device. */
export function mount(root: HTMLElement, deps: SetupLocalDeps): () => void {
  const screen = document.createElement('main');
  screen.className = 'screen setup';

  const header = document.createElement('header');
  header.className = 'setup__header';
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'btn btn--icon';
  back.setAttribute('aria-label', 'Back');
  back.textContent = '‹';
  back.addEventListener('click', deps.onBack);
  const title = document.createElement('h1');
  title.textContent = 'Play a Friend';
  header.append(back, title);

  const picker = (legend: string, value: string): DuellistPicker =>
    new DuellistPicker({ legend, value, roster: deps.roster, baseUrl: deps.baseUrl, host: root });
  const white = picker('White', deps.initial.white);
  const black = picker('Black', deps.initial.black);

  const orientation = new ChoiceGroup<Orientation>({
    legend: 'Seating',
    value: deps.initial.orientation,
    choices: [
      {
        value: 'pass-and-play',
        label: 'Pass-and-play',
        description: 'Hand the device over; the board turns to face whoever is to move.',
      },
      {
        value: 'face-to-face',
        label: 'Face-to-face',
        description: 'Lay the device flat between you; the pieces turn to face whoever is to move.',
      },
    ],
  });
  const timeControl = new TimeControlPicker(deps.initial.timeControl);

  const play = document.createElement('button');
  play.type = 'button';
  play.className = 'btn btn--primary btn--large setup__play';
  play.textContent = 'Play';
  play.addEventListener('click', () =>
    deps.onPlay({
      white: white.value,
      black: black.value,
      orientation: orientation.value,
      timeControl: timeControl.timeControl,
    }),
  );

  screen.append(
    header,
    ornament('papyrus'),
    white.element,
    black.element,
    orientation.element,
    timeControl.element,
    play,
  );
  root.replaceChildren(screen);
  return () => screen.remove();
}
