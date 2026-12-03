import { ChangeDetectionStrategy, Component, computed, forwardRef, input, signal } from '@angular/core';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

@Component({
  selector: 'ds-radio',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => RadioComponent), multi: true }],
  standalone: true,
  templateUrl: './radio.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RadioComponent implements ControlValueAccessor {
  readonly id = input<string>('ds-radio-' + Math.random().toString(36).slice(2));
  readonly name = input<string>('ds-radio-group');
  readonly label = input<string | undefined>(undefined);
  readonly disabled = input<boolean>(false);
  readonly ariaDescribedby = input<string | undefined>(undefined);
  /** Value this option represents when selected (for reactive forms binding). */
  readonly value = input<unknown>(undefined);

  private readonly innerValue = signal<unknown>(undefined);
  private readonly cvaDisabled = signal(false);

  readonly isDisabled = computed(() => this.disabled() || this.cvaDisabled());
  readonly isChecked = computed(() => this.innerValue() !== undefined && this.innerValue() === this.value());

  onChange: (value: unknown) => void = () => {};
  onTouched: () => void = () => {};

  writeValue(value: unknown): void {
    this.innerValue.set(value);
  }

  registerOnChange(fn: (value: unknown) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.cvaDisabled.set(isDisabled);
  }

  onRadioChange(): void {
    this.innerValue.set(this.value());
    this.onChange(this.value());
  }
}
