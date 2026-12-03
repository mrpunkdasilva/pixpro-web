import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgClass } from '@angular/common';

export type AlertVariant = 'info' | 'success' | 'warning' | 'danger';

@Component({
  selector: 'ds-alert',
  standalone: true,
  imports: [NgClass],
  templateUrl: './alert.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertComponent {
  readonly variant = input<AlertVariant>('info');
  readonly title = input<string | undefined>(undefined);

  readonly alertClasses = computed(() => {
    const base = 'border-[color:var(--color-border)] bg-[color:var(--color-surface)] text-[color:var(--color-text)]';
    const variant = this.getVariant();
    return `${base} ${variant}`;
  });

  private getVariant(): string {
    switch (this.variant()) {
      case 'success':
        return 'border-[color:var(--success)]/30 bg-[color:var(--success)]/10';
      case 'warning':
        return 'border-[color:var(--warning)]/30 bg-[color:var(--warning)]/10';
      case 'danger':
        return 'border-[color:var(--danger)]/30 bg-[color:var(--danger)]/10';
      default:
        return 'border-[color:var(--info)]/30 bg-[color:var(--info)]/10';
    }
  }
}
