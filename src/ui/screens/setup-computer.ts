import { RANKS } from '../../core/ranks';
import type { Duellist } from '../../core/duellists';
import type { Prefs } from '../../core/storage';
import type { ColourChoice, RankId } from '../../core/types';
import { ChoiceGroup } from '../parts/choice-group';
import { DuellistPicker } from '../parts/duellist-picker';
import { ornament } from '../parts/ornaments';
import { TimeControlPicker } from '../parts/time-control-picker';

export interface SetupComputerDeps {
  initial: Prefs['computerSetup'];
  roster: readonly Duellist[];
  baseUrl: string;
  onPlay: (setup: Prefs['computerSetup']) => void;
  onBack: () => void;
}

/** FR-2: duellists, rank, colour and time control for a game against the computer. */
export function mount(root: HTMLElement, deps: SetupComputerDeps): () => void {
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
  title.textContent = 'Play vs Computer';
  header.append(back, title);

  const picker = (legend: string, value: string): DuellistPicker =>
    new DuellistPicker({ legend, value, roster: deps.roster, baseUrl: deps.baseUrl, host: root });
  const you = picker('You play as', deps.initial.you);
  const opponent = picker('Opponent', deps.initial.opponent);

  const rank = new ChoiceGroup<RankId>({
    legend: 'Opponent',
    value: deps.initial.rank,
    className: 'choices--ranks',
    choices: RANKS.map((r) => ({ value: r.id, label: `${r.name} (${r.rating})` })),
  });
  const colour = new ChoiceGroup<ColourChoice>({
    legend: 'Play as',
    value: deps.initial.colourChoice,
    className: 'choices--row',
    choices: [
      { value: 'w', label: 'Yugi (White)' },
      { value: 'random', label: 'Random' },
      { value: 'b', label: 'Marik (Black)' },
    ],
  });
  const timeControl = new TimeControlPicker(deps.initial.timeControl);

  const play = document.createElement('button');
  play.type = 'button';
  play.className = 'btn btn--primary btn--large setup__play';
  play.textContent = 'Play';
  play.addEventListener('click', () =>
    deps.onPlay({
      you: you.value,
      opponent: opponent.value,
      rank: rank.value,
      colourChoice: colour.value,
      timeControl: timeControl.timeControl,
    }),
  );

  screen.append(
    header,
    ornament('papyrus'),
    you.element,
    opponent.element,
    rank.element,
    colour.element,
    timeControl.element,
    play,
  );
  root.replaceChildren(screen);
  return () => screen.remove();
}
