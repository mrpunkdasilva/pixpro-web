import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'ds-footer',
  standalone: true,
  templateUrl: './footer.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class FooterComponent {}
