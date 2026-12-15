import type { Prefs } from '../../core/storage';
import type { Orientation } from '../../core/types';
import { ChoiceGroup } from '../parts/choice-group';
import { ornament } from '../parts/ornaments';
import { TimeControlPicker } from '../parts/time-control-picker';

export interface SetupLocalDeps {
  initial: Prefs['localSetup'];
  onPlay: (setup: Prefs['localSetup']) => void;
  onBack: () => void;
}

/** FR-3: orientation and time control for a game on one device. */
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
        description: 'Lay the device flat between you; each player reads their own side.',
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
      ...deps.initial,
      orientation: orientation.value,
      timeControl: timeControl.timeControl,
    }),
  );

  screen.append(header, ornament('papyrus'), orientation.element, timeControl.element, play);
  root.replaceChildren(screen);
  return () => screen.remove();
}
