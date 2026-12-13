import type { MoveRecord } from '../../core/game';

/** Display-only SAN move list on one sideways-scrolling line (FR-14). */
export class MoveList {
  readonly element: HTMLElement;
  private readonly list: HTMLOListElement;
  private renderedKey = '';

  constructor() {
    this.element = document.createElement('div');
    this.element.className = 'moves';
    this.element.setAttribute('aria-label', 'Moves');
    this.list = document.createElement('ol');
    this.list.className = 'moves__list';
    this.element.append(this.list);
  }

  update(history: readonly MoveRecord[]): void {
    const key = history.map((m) => m.uci).join(' ');
    if (key === this.renderedKey) return;
    this.renderedKey = key;

    const items: HTMLElement[] = [];
    for (let i = 0; i < history.length; i += 2) {
      const item = document.createElement('li');
      item.className = 'moves__pair';
      const number = document.createElement('span');
      number.className = 'moves__number';
      number.textContent = `${i / 2 + 1}.`;
      item.append(number);
      for (const move of history.slice(i, i + 2)) {
        const san = document.createElement('span');
        san.className = 'moves__san';
        san.textContent = move.san;
        item.append(san);
      }
      items.push(item);
    }
    this.list.replaceChildren(...items);
    // Newest move into view: sideways in portrait, downwards in the landscape panel.
    this.element.scrollLeft = this.element.scrollWidth;
    this.element.scrollTop = this.element.scrollHeight;
  }
}
