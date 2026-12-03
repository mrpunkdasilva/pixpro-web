import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'ds-slider',
  standalone: true,
  templateUrl: './slider.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SliderComponent {
  readonly min = input<number>(0);
  readonly max = input<number>(100);
  readonly step = input<number>(1);
  readonly value = input<number>(0);
  readonly showValue = input<boolean>(true);
  readonly disabled = input<boolean>(false);

  readonly percentage = computed(() => {
    const minVal = this.min();
    const maxVal = this.max();
    const val = this.value();
    const range = maxVal - minVal;
    if (range === 0) return 0;
    return ((val - minVal) / range) * 100;
  });
}
