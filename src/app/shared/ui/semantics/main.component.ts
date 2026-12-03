import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'ds-main',
  standalone: true,
  templateUrl: './main.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class MainComponent {}
