import { ChangeDetectionStrategy, Component, computed, forwardRef, input, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export type InputState = 'default' | 'error' | 'success';

@Component({
  selector: 'ds-input',
  host: { '[attr.id]': 'null' },
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => InputComponent), multi: true }],
  standalone: true,
  imports: [NgClass],
  templateUrl: './input.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InputComponent implements ControlValueAccessor {
  readonly id = input<string>('ds-input-' + Math.random().toString(36).slice(2));
  readonly label = input<string | undefined>(undefined);
  readonly placeholder = input<string>('');
  readonly type = input<string>('text');
  readonly disabled = input<boolean>(false);
  readonly readonly = input<boolean>(false);
  readonly state = input<InputState>('default');
  readonly helperText = input<string | undefined>(undefined);
  readonly errorText = input<string | undefined>(undefined);
  readonly successText = input<string | undefined>(undefined);
  readonly ariaDescribedby = input<string | undefined>(undefined);
  readonly autocomplete = input<string | undefined>(undefined);
  readonly min = input<number | undefined>(undefined);
  readonly max = input<number | undefined>(undefined);
  readonly step = input<number | undefined>(undefined);
  readonly showPasswordLabel = input<string>('Mostrar senha');
  readonly hidePasswordLabel = input<string>('Ocultar senha');

  readonly innerValue = signal('');
  readonly reveal = signal(false);

  private readonly cvaDisabled = signal(false);

  readonly isDisabled = computed(() => this.disabled() || this.cvaDisabled());
  readonly isPassword = computed(() => this.type() === 'password');
  readonly effectiveType = computed(() => (this.isPassword() && this.reveal() ? 'text' : this.type()));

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

  onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.innerValue.set(value);
    this.onChange(value);
  }

  toggleReveal(): void {
    this.reveal.update((visible) => !visible);
  }

  readonly inputClasses = computed(() => {
    const base = 'bg-[color:var(--color-surface)] text-[color:var(--color-text)]';
    const paddingRight = this.isPassword() ? 'pr-11' : '';
    return `${base} ${this.getStateClasses()} ${paddingRight}`.trim();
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
