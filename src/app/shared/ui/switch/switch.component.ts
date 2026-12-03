import { ChangeDetectionStrategy, Component, computed, forwardRef, input, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

@Component({
  selector: 'ds-switch',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SwitchComponent), multi: true }],
  standalone: true,
  imports: [NgClass],
  templateUrl: './switch.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SwitchComponent implements ControlValueAccessor {
  readonly id = input<string>('ds-switch-' + Math.random().toString(36).slice(2));
  readonly checked = input<boolean>(false);
  readonly disabled = input<boolean>(false);
  readonly label = input<string | undefined>(undefined);
  readonly ariaDescribedby = input<string | undefined>(undefined);

  private readonly cvaChecked = signal<boolean | null>(null);
  private readonly cvaDisabled = signal(false);

  readonly isChecked = computed(() => this.cvaChecked() ?? this.checked());
  readonly isDisabled = computed(() => this.disabled() || this.cvaDisabled());

  onChange: (value: boolean) => void = () => {};
  onTouched: () => void = () => {};

  writeValue(value: boolean | null): void {
    this.cvaChecked.set(value === null || value === undefined ? null : Boolean(value));
  }

  registerOnChange(fn: (value: boolean) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.cvaDisabled.set(isDisabled);
  }

  toggle(): void {
    if (this.isDisabled()) {
      return;
    }
    const next = !this.isChecked();
    this.cvaChecked.set(next);
    this.onChange(next);
    this.onTouched();
  }

  readonly switchClasses = computed(() => {
    return this.isChecked() ? 'bg-[color:var(--brand-indigo)]' : 'bg-[color:var(--color-border)] dark:bg-neutral-700';
  });

  readonly thumbClasses = computed(() => {
    return this.isChecked() ? 'translate-x-5' : 'translate-x-0';
  });
}
