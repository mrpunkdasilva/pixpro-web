import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'ds-grid',
  standalone: true,
  templateUrl: './grid.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
})
export class GridComponent {
  readonly cols = input<number>(2);
  readonly gap = input<'micro' | 'tight' | 'comfort' | 'base' | 'flow' | 'group'>('base');

  readonly gridClasses = computed(() => {
    const colsClass = this.getColsClass();
    const gapClass = this.getGapClass();
    return `grid ${colsClass} ${gapClass}`;
  });

  private getColsClass(): string {
    switch (this.cols()) {
      case 1:
        return 'grid-cols-1';
      case 3:
        return 'grid-cols-3';
      case 4:
        return 'grid-cols-4';
      case 5:
        return 'grid-cols-5';
      case 6:
        return 'grid-cols-6';
      case 12:
        return 'grid-cols-12';
      case 2:
      default:
        return 'grid-cols-2';
    }
  }

  private getGapClass(): string {
    switch (this.gap()) {
      case 'micro':
        return 'gap-1';
      case 'tight':
        return 'gap-2';
      case 'comfort':
        return 'gap-3';
      case 'flow':
        return 'gap-6';
      case 'group':
        return 'gap-8';
      case 'base':
      default:
        return 'gap-4';
    }
  }
}
