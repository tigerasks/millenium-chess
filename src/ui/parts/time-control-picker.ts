import {
  BASE_MINUTES_RANGE,
  DEFAULT_TIME_CONTROL,
  INCREMENT_SECONDS_RANGE,
  TIME_PRESETS,
  clampBaseMinutes,
  clampIncrementSeconds,
  isPreset,
  sameTimeControl,
  timeControlLabel,
} from '../../core/time-control';
import type { ClockSetting, TimeControl } from '../../core/types';

let pickerId = 0;

/** FR-4: preset chips, Unlimited (FR-39), and Custom, which reveals minute and increment inputs. */
export class TimeControlPicker {
  readonly element: HTMLElement;
  private value: TimeControl;
  private custom: boolean;
  private unlimited: boolean;
  private readonly chips: HTMLButtonElement[] = [];
  private readonly unlimitedChip: HTMLButtonElement;
  private readonly customChip: HTMLButtonElement;
  private readonly customFields: HTMLElement;
  private readonly baseInput: HTMLInputElement;
  private readonly incInput: HTMLInputElement;

  constructor(initial: ClockSetting) {
    this.unlimited = initial === 'unlimited';
    this.value = initial === 'unlimited' ? { ...DEFAULT_TIME_CONTROL } : { ...initial };
    this.custom = !this.unlimited && !isPreset(this.value);
    const id = ++pickerId;

    this.element = document.createElement('fieldset');
    this.element.className = 'field time-control';
    const legend = document.createElement('legend');
    legend.className = 'field__legend';
    legend.textContent = 'Time control';
    this.element.append(legend);

    const chips = document.createElement('div');
    chips.className = 'chips';
    for (const preset of TIME_PRESETS) {
      const chip = this.chip(timeControlLabel(preset), () => {
        this.custom = false;
        this.unlimited = false;
        this.value = { ...preset };
        this.render();
      });
      chip.dataset['timeControl'] = timeControlLabel(preset);
      this.chips.push(chip);
      chips.append(chip);
    }
    this.unlimitedChip = this.chip('Unlimited', () => {
      this.custom = false;
      this.unlimited = true;
      this.render();
    });
    this.unlimitedChip.dataset['timeControl'] = 'unlimited';
    chips.append(this.unlimitedChip);
    this.customChip = this.chip('Custom', () => {
      this.custom = true;
      this.unlimited = false;
      this.syncInputs();
      this.render();
    });
    this.customChip.dataset['timeControl'] = 'custom';
    chips.append(this.customChip);
    this.element.append(chips);

    this.customFields = document.createElement('div');
    this.customFields.className = 'time-control__custom';
    this.baseInput = this.numberInput(`tc-base-${id}`, 'Minutes', BASE_MINUTES_RANGE);
    this.incInput = this.numberInput(`tc-inc-${id}`, 'Increment (s)', INCREMENT_SECONDS_RANGE);
    this.baseInput.addEventListener('blur', () => this.commitInputs());
    this.incInput.addEventListener('blur', () => this.commitInputs());
    this.baseInput.addEventListener('change', () => this.commitInputs());
    this.incInput.addEventListener('change', () => this.commitInputs());
    this.element.append(this.customFields);

    this.syncInputs();
    this.render();
  }

  /** The chosen time control, with custom inputs clamped. */
  get timeControl(): ClockSetting {
    if (this.unlimited) return 'unlimited';
    if (this.custom) this.commitInputs();
    return { ...this.value };
  }

  private chip(label: string, onSelect: () => void): HTMLButtonElement {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.textContent = label;
    chip.addEventListener('click', onSelect);
    return chip;
  }

  private numberInput(
    id: string,
    label: string,
    range: { min: number; max: number },
  ): HTMLInputElement {
    const wrap = document.createElement('label');
    wrap.className = 'number-field';
    wrap.htmlFor = id;
    const text = document.createElement('span');
    text.textContent = label;
    const input = document.createElement('input');
    input.id = id;
    input.type = 'number';
    input.inputMode = 'numeric';
    input.step = '1';
    input.min = String(range.min);
    input.max = String(range.max);
    wrap.append(text, input);
    this.customFields.append(wrap);
    return input;
  }

  private syncInputs(): void {
    this.baseInput.value = String(this.value.baseMinutes);
    this.incInput.value = String(this.value.incrementSeconds);
  }

  private commitInputs(): void {
    const base = clampBaseMinutes(this.baseInput.valueAsNumber);
    const inc = clampIncrementSeconds(this.incInput.valueAsNumber);
    this.value = { baseMinutes: base, incrementSeconds: inc };
    this.syncInputs();
  }

  private render(): void {
    TIME_PRESETS.forEach((preset, i) => {
      const selected = !this.custom && !this.unlimited && sameTimeControl(preset, this.value);
      this.chips[i]?.setAttribute('aria-pressed', String(selected));
    });
    this.unlimitedChip.setAttribute('aria-pressed', String(this.unlimited));
    this.customChip.setAttribute('aria-pressed', String(this.custom));
    this.customFields.hidden = !this.custom;
  }
}
