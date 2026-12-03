import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgClass } from '@angular/common';

export type SheetSide = 'left' | 'right' | 'top' | 'bottom';

@Component({
  selector: 'ds-sheet',
  standalone: true,
  imports: [NgClass],
  templateUrl: './sheet.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SheetComponent {
  readonly open = input<boolean>(false);
  readonly side = input<SheetSide>('right');
  readonly ariaLabelledby = input<string | undefined>(undefined);

  readonly sheetClasses = computed(() => {
    switch (this.side()) {
      case 'left':
        return 'h-full w-full max-w-sm';
      case 'right':
        return 'ml-auto h-full w-full max-w-sm';
      case 'top':
        return 'w-full h-[50vh]';
      case 'bottom':
        return 'mt-auto w-full h-[50vh]';
      default:
        return 'ml-auto h-full w-full max-w-sm';
    }
  });
}
