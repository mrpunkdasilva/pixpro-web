import { ChangeDetectionStrategy, Component, computed, forwardRef, input, signal } from '@angular/core';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

@Component({
  selector: 'ds-checkbox',
  host: { '[attr.id]': 'null' },
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => CheckboxComponent), multi: true }],
  standalone: true,
  templateUrl: './checkbox.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CheckboxComponent implements ControlValueAccessor {
  readonly id = input<string>('ds-checkbox-' + Math.random().toString(36).slice(2));
  readonly label = input<string | undefined>(undefined);
  readonly disabled = input<boolean>(false);
  readonly ariaDescribedby = input<string | undefined>(undefined);

  readonly innerValue = signal(false);

  private readonly cvaDisabled = signal(false);

  readonly isDisabled = computed(() => this.disabled() || this.cvaDisabled());

  onChange: (value: boolean) => void = () => {};
  onTouched: () => void = () => {};

  writeValue(value: boolean | null): void {
    this.innerValue.set(Boolean(value));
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

  onCheckboxChange(event: Event): void {
    if (this.isDisabled()) {
      return;
    }
    const checked = (event.target as HTMLInputElement).checked;
    this.innerValue.set(checked);
    this.onChange(checked);
  }
}
