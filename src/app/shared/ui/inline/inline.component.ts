import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type InlineGap = 'micro' | 'tight' | 'comfort' | 'base' | 'flow';

@Component({
  selector: 'ds-inline',
  standalone: true,
  templateUrl: './inline.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
    '[attr.align]': 'null',
  },
})
export class InlineComponent {
  readonly gap = input<InlineGap>('base');
  readonly align = input<'start' | 'center' | 'end' | 'baseline'>('center');
  readonly justify = input<'start' | 'center' | 'end' | 'between' | 'around' | 'evenly'>('start');
  readonly wrap = input<boolean>(false);

  readonly inlineClasses = computed(() => {
    const gapClass = this.getGapClass();
    const alignClass = this.getAlignClass();
    const justifyClass = this.getJustifyClass();
    const wrapClass = this.wrap() ? 'flex-wrap' : '';
    return `flex ${alignClass} ${justifyClass} ${gapClass} ${wrapClass}`;
  });

  private getAlignClass(): string {
    switch (this.align()) {
      case 'start':
        return 'items-start';
      case 'end':
        return 'items-end';
      case 'baseline':
        return 'items-baseline';
      case 'center':
      default:
        return 'items-center';
    }
  }

  private getJustifyClass(): string {
    switch (this.justify()) {
      case 'center':
        return 'justify-center';
      case 'end':
        return 'justify-end';
      case 'between':
        return 'justify-between';
      case 'around':
        return 'justify-around';
      case 'evenly':
        return 'justify-evenly';
      case 'start':
      default:
        return 'justify-start';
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
      case 'base':
      default:
        return 'gap-4';
    }
  }
}
