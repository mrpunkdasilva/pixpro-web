import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgClass } from '@angular/common';

import { SpinnerComponent } from '../spinner';

export type ButtonVariant = 'primary' | 'secondary' | 'highlight' | 'text';
export type ButtonSize = 'sm' | 'md' | 'lg';

@Component({
  selector: 'ds-button',
  standalone: true,
  imports: [NgClass, SpinnerComponent],
  templateUrl: './button.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ButtonComponent {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<ButtonSize>('md');
  readonly disabled = input<boolean>(false);
  readonly loading = input<boolean>(false);
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly fullWidth = input<boolean>(false);
  readonly ariaLabel = input<string | undefined>(undefined);

  readonly buttonClasses = computed(() => {
    const baseSize =
      this.size() === 'sm' ? 'h-9 px-4 text-sm' : this.size() === 'lg' ? 'h-14 px-8 text-lg' : 'h-12 px-6 text-base';
    const width = this.fullWidth() ? 'w-full' : 'inline-flex';
    const variantClass = this.getVariantClass();
    return `${baseSize} ${width} ${variantClass}`;
  });

  private getVariantClass(): string {
    switch (this.variant()) {
      case 'primary':
        return 'bg-brand-indigo text-neutral-0 hover:bg-brand-indigo/90';
      case 'highlight':
        return 'bg-brand-rose text-neutral-0 hover:bg-brand-rose/90 text-lg font-medium';
      case 'secondary':
        return 'bg-transparent border border-neutral-200 text-accent hover:bg-neutral-50/60 dark:hover:bg-neutral-900/40';
      case 'text':
        return 'bg-transparent text-accent hover:underline';
      default:
        return 'bg-brand-indigo text-neutral-0 hover:bg-brand-indigo/90';
    }
  }
}
