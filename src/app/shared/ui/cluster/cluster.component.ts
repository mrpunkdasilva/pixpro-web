import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type ClusterGap = 'micro' | 'tight' | 'comfort' | 'base' | 'flow' | 'group';

@Component({
  selector: 'ds-cluster',
  standalone: true,
  templateUrl: './cluster.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
})
export class ClusterComponent {
  readonly gap = input<ClusterGap>('base');
  readonly align = input<'start' | 'center' | 'end' | 'baseline'>('center');
  readonly justify = input<'start' | 'center' | 'end' | 'between' | 'around' | 'evenly'>('start');

  readonly clusterClasses = computed(() => {
    const gapClass = this.getGapClass();
    const alignClass = this.getAlignClass();
    const justifyClass = this.getJustifyClass();
    return `flex flex-wrap ${alignClass} ${justifyClass} ${gapClass}`;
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
      case 'group':
        return 'gap-8';
      case 'base':
      default:
        return 'gap-4';
    }
  }
}
