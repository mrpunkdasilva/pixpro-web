import { ChangeDetectionStrategy, Component, computed, forwardRef, input, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export type SelectState = 'default' | 'error' | 'success';

@Component({
  selector: 'ds-select',
  host: { '[attr.id]': 'null' },
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SelectComponent), multi: true }],
  standalone: true,
  imports: [NgClass],
  templateUrl: './select.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectComponent implements ControlValueAccessor {
  readonly id = input<string>('ds-select-' + Math.random().toString(36).slice(2));
  readonly label = input<string | undefined>(undefined);
  readonly placeholder = input<string | undefined>(undefined);
  readonly disabled = input<boolean>(false);
  readonly state = input<SelectState>('default');
  readonly helperText = input<string | undefined>(undefined);
  readonly errorText = input<string | undefined>(undefined);
  readonly successText = input<string | undefined>(undefined);
  readonly ariaDescribedby = input<string | undefined>(undefined);

  readonly innerValue = signal('');

  private readonly cvaDisabled = signal(false);

  readonly isDisabled = computed(() => this.disabled() || this.cvaDisabled());

  onChange: (value: string) => void = () => {};
  onTouched: () => void = () => {};

  writeValue(value: string | null): void {
    this.innerValue.set(value ?? '');
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.cvaDisabled.set(isDisabled);
  }

  readonly selectClasses = computed(() => {
    const base = 'bg-[color:var(--color-surface)] text-[color:var(--color-text)]';
    const state = this.getStateClasses();
    return `${base} ${state}`;
  });

  private getStateClasses(): string {
    switch (this.state()) {
      case 'error':
        return 'border-[color:var(--danger)] focus-visible:ring-[color:var(--danger)]';
      case 'success':
        return 'border-[color:var(--success)] focus-visible:ring-[color:var(--success)]';
      default:
        return 'border-[color:var(--color-border)]';
    }
  }
}
