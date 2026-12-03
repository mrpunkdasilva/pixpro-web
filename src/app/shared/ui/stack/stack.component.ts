import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type StackGap = 'micro' | 'tight' | 'comfort' | 'base' | 'flow' | 'group' | 'section';

@Component({
  selector: 'ds-stack',
  standalone: true,
  templateUrl: './stack.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
    '[attr.align]': 'null',
  },
})
export class StackComponent {
  readonly gap = input<StackGap>('base');
  readonly align = input<'start' | 'center' | 'end' | 'stretch'>('stretch');

  readonly stackClasses = computed(() => {
    const gapClass = this.getGapClass();
    const alignClass = this.getAlignClass();
    return `flex flex-col ${alignClass} ${gapClass}`;
  });

  private getAlignClass(): string {
    switch (this.align()) {
      case 'start':
        return 'items-start';
      case 'center':
        return 'items-center';
      case 'end':
        return 'items-end';
      case 'stretch':
      default:
        return 'items-stretch';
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
      case 'section':
        return 'gap-12';
      case 'base':
      default:
        return 'gap-4';
    }
  }
}
