import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgClass } from '@angular/common';

export type DividerOrientation = 'horizontal' | 'vertical';

@Component({
  selector: 'ds-divider',
  standalone: true,
  imports: [NgClass],
  templateUrl: './divider.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class DividerComponent {
  readonly orientation = input<DividerOrientation>('horizontal');
  readonly thickness = input<string>('1px');
  readonly spacing = input<string | undefined>(undefined);

  readonly dividerClasses = computed(() => {
    const orient = this.orientation() === 'vertical' ? 'h-full w-[var(--thickness)]' : 'h-[var(--thickness)] w-full';
    const spacing = this.spacing() ? this.spacing() : this.orientation() === 'vertical' ? 'mx-2' : 'my-4';
    return `${orient} ${spacing}`;
  });
}
