import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'ds-nav',
  standalone: true,
  templateUrl: './nav.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavComponent {
  readonly ariaLabel = input<string | undefined>(undefined);
}
