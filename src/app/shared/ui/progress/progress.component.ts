import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgClass } from '@angular/common';

@Component({
  selector: 'ds-progress',
  standalone: true,
  imports: [NgClass],
  templateUrl: './progress.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProgressComponent {
  readonly value = input<number>(0);
  readonly min = input<number>(0);
  readonly max = input<number>(100);
  readonly indeterminate = input<boolean>(false);
  readonly ariaLabel = input<string | undefined>(undefined);

  readonly percentage = computed(() => {
    const v = Math.min(Math.max(this.value(), this.min()), this.max());
    const range = this.max() - this.min() || 100;
    return ((v - this.min()) / range) * 100;
  });

  readonly barClasses = computed(() => {
    const base = 'bg-[color:var(--brand-indigo)]';
    const ind = this.indeterminate() ? 'animate-pulse' : '';
    return `${base} ${ind}`;
  });
}
