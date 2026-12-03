import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { NgClass } from '@angular/common';
import { Router } from '@angular/router';

export type LinkVariant = 'default' | 'muted';

@Component({
  selector: 'ds-link',
  standalone: true,
  imports: [NgClass],
  templateUrl: './link.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LinkComponent {
  private readonly router = inject(Router);

  /** Rota interna (SPA). Navega via Router. */
  readonly to = input<string | undefined>(undefined);
  /** URL externa ou âncora. Navega nativamente. */
  readonly href = input<string | undefined>(undefined);
  readonly external = input(false);
  readonly variant = input<LinkVariant>('default');
  readonly ariaLabel = input<string | undefined>(undefined);

  readonly linkHref = computed(() => this.to() ?? this.href() ?? null);

  readonly linkClass = computed(() => {
    const variant = this.variant() === 'muted' ? 'text-text-muted hover:text-text' : 'text-accent hover:underline';
    return `transition-colors ${variant}`;
  });

  readonly target = computed(() => (this.external() ? '_blank' : null));
  readonly rel = computed(() => (this.external() ? 'noopener noreferrer' : null));

  onClick(event: MouseEvent): void {
    const to = this.to();
    if (!to) {
      return;
    }
    event.preventDefault();
    void this.router.navigateByUrl(to);
  }
}
