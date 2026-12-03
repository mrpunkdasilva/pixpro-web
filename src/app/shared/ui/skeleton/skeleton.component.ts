import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgClass } from '@angular/common';

export type SkeletonShape = 'line' | 'circle' | 'rect';

@Component({
  selector: 'ds-skeleton',
  standalone: true,
  imports: [NgClass],
  templateUrl: './skeleton.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SkeletonComponent {
  readonly shape = input<SkeletonShape>('line');
  readonly width = input<string>('100%');
  readonly height = input<string>('1rem');
  readonly rounded = input<boolean>(true);

  readonly skeletonClasses = computed(() => {
    const shape = this.getShape();
    const rounded = this.rounded() ? 'rounded' : '';
    return `${shape} ${rounded}`;
  });

  private getShape(): string {
    switch (this.shape()) {
      case 'circle':
        return 'rounded-full';
      case 'rect':
        return 'rounded-md';
      default:
        return 'rounded';
    }
  }
}
