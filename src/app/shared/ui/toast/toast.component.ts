import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgClass } from '@angular/common';

export type ToastVariant = 'info' | 'success' | 'warning' | 'danger';

@Component({
  selector: 'ds-toast',
  standalone: true,
  imports: [NgClass],
  templateUrl: './toast.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastComponent {
  readonly variant = input<ToastVariant>('info');

  readonly toastClasses = computed(() => {
    const base = 'bg-[color:var(--color-surface)] text-[color:var(--color-text)] border-[color:var(--color-border)]';
    const variant = this.getVariant();
    return `${base} ${variant}`;
  });

  private getVariant(): string {
    switch (this.variant()) {
      case 'success':
        return 'border-[color:var(--success)]/40';
      case 'warning':
        return 'border-[color:var(--warning)]/40';
      case 'danger':
        return 'border-[color:var(--danger)]/40';
      default:
        return 'border-[color:var(--info)]/40';
    }
  }
}
