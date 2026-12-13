export interface ActionButtonSpec {
  id: string;
  label: string;
  icon: string;
  onClick: () => void;
}

/** A row of icon buttons (Undo, Flip, Pause, Sound, Menu). */
export class ActionBar {
  readonly element: HTMLElement;
  private readonly buttons = new Map<string, HTMLButtonElement>();

  constructor(specs: readonly ActionButtonSpec[], className = '') {
    this.element = document.createElement('div');
    this.element.className = `actions ${className}`.trim();
    this.element.setAttribute('role', 'toolbar');
    for (const spec of specs) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn--icon actions__button';
      button.dataset['action'] = spec.id;
      button.setAttribute('aria-label', spec.label);
      button.title = spec.label;
      button.textContent = spec.icon;
      button.addEventListener('click', spec.onClick);
      this.buttons.set(spec.id, button);
      this.element.append(button);
    }
  }

  setDisabled(id: string, disabled: boolean): void {
    const button = this.buttons.get(id);
    if (button) button.disabled = disabled;
  }

  setPressed(id: string, pressed: boolean, label?: string, icon?: string): void {
    const button = this.buttons.get(id);
    if (!button) return;
    button.setAttribute('aria-pressed', String(pressed));
    if (label) {
      button.setAttribute('aria-label', label);
      button.title = label;
    }
    if (icon) button.textContent = icon;
  }
}
