import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'ds-container',
  standalone: true,
  templateUrl: './container.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class ContainerComponent {}
