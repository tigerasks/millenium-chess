export interface Choice<T> {
  value: T;
  label: string;
  description?: string;
}

let groupId = 0;

/** A set of radio buttons drawn as selectable cards. */
export class ChoiceGroup<T extends string | number> {
  readonly element: HTMLFieldSetElement;
  private selected: T;
  private readonly inputs: { input: HTMLInputElement; value: T }[] = [];

  constructor(options: {
    legend: string;
    choices: readonly Choice<T>[];
    value: T;
    className?: string;
    onChange?: (value: T) => void;
  }) {
    this.selected = options.value;
    const name = `choice-${++groupId}`;
    this.element = document.createElement('fieldset');
    this.element.className = `field choices ${options.className ?? ''}`.trim();
    const legend = document.createElement('legend');
    legend.className = 'field__legend';
    legend.textContent = options.legend;
    this.element.append(legend);

    for (const choice of options.choices) {
      const label = document.createElement('label');
      label.className = 'choice';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = name;
      input.value = String(choice.value);
      input.className = 'choice__input';
      input.checked = choice.value === options.value;
      input.addEventListener('change', () => {
        if (!input.checked) return;
        this.selected = choice.value;
        options.onChange?.(choice.value);
      });
      const text = document.createElement('span');
      text.className = 'choice__text';
      const title = document.createElement('span');
      title.className = 'choice__label';
      title.textContent = choice.label;
      text.append(title);
      if (choice.description) {
        const description = document.createElement('span');
        description.className = 'choice__description';
        description.textContent = choice.description;
        text.append(description);
      }
      label.append(input, text);
      this.element.append(label);
      this.inputs.push({ input, value: choice.value });
    }
  }

  get value(): T {
    return this.selected;
  }
}
