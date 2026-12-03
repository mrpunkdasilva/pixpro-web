import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'ds-header',
  standalone: true,
  templateUrl: './header.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class HeaderComponent {}
