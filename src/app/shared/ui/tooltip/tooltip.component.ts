import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'ds-tooltip',
  standalone: true,
  templateUrl: './tooltip.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TooltipComponent {
  readonly content = input<string | undefined>(undefined);
}
