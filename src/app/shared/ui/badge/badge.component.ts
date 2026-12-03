import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgClass } from '@angular/common';

export type BadgeVariant = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';
export type BadgeShape = 'default' | 'pill';

@Component({
  selector: 'ds-badge',
  standalone: true,
  imports: [NgClass],
  templateUrl: './badge.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BadgeComponent {
  readonly variant = input<BadgeVariant>('neutral');
  readonly shape = input<BadgeShape>('pill');
  readonly ariaLabel = input<string | undefined>(undefined);

  readonly badgeClasses = computed(() => {
    const shape = this.shape() === 'pill' ? 'rounded-full' : 'rounded-md';
    const variant = this.getVariant();
    return `${shape} ${variant}`;
  });

  private getVariant(): string {
    switch (this.variant()) {
      case 'primary':
        return 'bg-[color-mix(in_srgb,var(--brand-indigo)_10%,transparent)] text-accent ring-[color-mix(in_srgb,var(--brand-indigo)_25%,transparent)]';
      case 'success':
        return 'bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-[color:var(--success)] ring-[color-mix(in_srgb,var(--success)_28%,transparent)]';
      case 'warning':
        return 'bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] text-[color:var(--warning)] ring-[color-mix(in_srgb,var(--warning)_28%,transparent)]';
      case 'danger':
        return 'bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[color:var(--danger)] ring-[color-mix(in_srgb,var(--danger)_28%,transparent)]';
      case 'info':
        return 'bg-[color-mix(in_srgb,var(--info)_12%,transparent)] text-[color:var(--info)] ring-[color-mix(in_srgb,var(--info)_28%,transparent)]';
      default:
        return 'bg-[color-mix(in_srgb,var(--color-text-muted)_18%,transparent)] text-[color:var(--color-text-muted)] ring-[color-mix(in_srgb,var(--color-text-muted)_32%,transparent)]';
    }
  }
}
